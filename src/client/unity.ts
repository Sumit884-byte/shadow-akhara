// Loads the Unity v2 web build from public/unity-v2 into the Reddit post.
// The Phaser game (game.html) is unchanged and still built as the "game" entrypoint.

import {
  downloadSummary,
  formatMegabytes,
  formatSeconds,
  formatSpeed,
  loadStats,
  watchDownloads,
} from './loadStats';
import { hasServer } from './game/platform';
import { note, sendReport, watchErrors } from './loadReport';
import { unityFiles } from './unityBuild';

type UnityConfig = {
  dataUrl: string;
  frameworkUrl: string;
  codeUrl: string;
  streamingAssetsUrl: string;
  companyName: string;
  productName: string;
  productVersion: string;
  devicePixelRatio?: number;
};

type UnityInstance = {
  SendMessage: (objectName: string, methodName: string, value?: string | number) => void;
};

type CreateUnityInstance = (
  canvas: HTMLCanvasElement,
  config: UnityConfig,
  onProgress?: (progress: number) => void
) => Promise<UnityInstance>;

declare global {
  interface Window {
    /** Defined by the Unity loader script once it has loaded. */
    createUnityInstance?: CreateUnityInstance;
    /** Read by the game's RedditBridge.jslib. False in the web version, which has no server. */
    shadowAkharaHasServer?: boolean;
  }
}

const canvas = document.getElementById('unity-canvas');
const loading = document.getElementById('unity-loading');
const statusText = document.getElementById('unity-status');
const statsText = document.getElementById('unity-stats');
const timeText = document.getElementById('unity-time');
const loadedBadge = document.getElementById('unity-loaded');
const barFill = document.getElementById('unity-bar-fill');

/** How long the "Loaded in…" message stays over the game. */
const LOADED_BADGE_MS = 4000;
const REFRESH_MS = 250;

type Phase = 'downloading' | 'starting' | 'done' | 'failed';
/** Starting for longer than this is reported as stuck. */
const STUCK_MS = 15_000;
let phase: Phase = 'downloading';

const setText = (element: HTMLElement | null, text: string) => {
  if (element) element.textContent = text;
};

const fail = (text: string, error?: unknown) => {
  if (error) console.error(text, error);
  phase = 'failed';
  note(`failed: ${text}`);
  sendReport('failed');
  setText(statusText, text);
  setText(statsText, '');
  if (barFill) barFill.style.width = '0%';
};

/** Shows the download size, speed and time left, and how long loading has taken so far. */
const showProgress = () => {
  if (phase === 'failed') return;
  const stats = loadStats();
  setText(timeText, `Loading for ${formatSeconds(stats.elapsedMs)}`);
  if (phase === 'starting') {
    setText(statusText, 'Starting…');
    setText(statsText, `Downloaded ${formatMegabytes(stats.loaded)}`);
    return;
  }
  setText(statusText, 'Downloading…');
  const parts = [
    stats.total === null
      ? formatMegabytes(stats.loaded)
      : `${formatMegabytes(stats.loaded)} of ${formatMegabytes(stats.total)}`,
  ];
  if (stats.bytesPerSecond !== null && stats.bytesPerSecond > 0) {
    parts.push(formatSpeed(stats.bytesPerSecond));
    if (stats.total !== null) {
      const leftMs = ((stats.total - stats.loaded) / stats.bytesPerSecond) * 1000;
      parts.push(`about ${formatSeconds(leftMs)} left`);
    }
  }
  setText(statsText, parts.join(' · '));
};

/** Briefly shows how long the game took to load, over the game itself. */
const showLoadedBadge = () => {
  const summary = downloadSummary();
  const time = `Loaded in ${formatSeconds(performance.now())}`;
  setText(
    loadedBadge,
    summary.bytesPerSecond === null
      ? `${time} · game files were already on this device`
      : `${time} · ${formatMegabytes(summary.bytes)} at ${formatSpeed(summary.bytesPerSecond)}`
  );
  loadedBadge?.classList.add('shown');
  window.setTimeout(() => loadedBadge?.classList.remove('shown'), LOADED_BADGE_MS);
};

const loadScript = (src: string) =>
  new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Could not load ${src}`));
    document.body.appendChild(script);
  });

const gameFiles = [unityFiles.code, unityFiles.data, unityFiles.framework];

async function start() {
  if (!(canvas instanceof HTMLCanvasElement)) {
    fail('The game could not start.');
    return;
  }
  if (typeof WebAssembly !== 'object') {
    fail(
      'This browser cannot run the game. Try the latest Reddit app or a desktop browser.'
    );
    return;
  }

  // Phones get a lower resolution so the game stays smooth.
  const isPhone = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  const config: UnityConfig = {
    dataUrl: unityFiles.data,
    frameworkUrl: unityFiles.framework,
    codeUrl: unityFiles.code,
    streamingAssetsUrl: 'unity-v2/StreamingAssets',
    companyName: 'DefaultCompany',
    productName: 'Shadow Akhara',
    productVersion: '2',
    devicePixelRatio: isPhone
      ? Math.min(window.devicePixelRatio, 1.5)
      : window.devicePixelRatio,
  };

  // Without a server, the game keeps the daily streak on this device and says the leaderboard is on Reddit.
  window.shadowAkharaHasServer = hasServer;
  watchErrors();
  watchDownloads((url) => gameFiles.some((file) => url.endsWith(file)));
  const refresh = window.setInterval(showProgress, REFRESH_MS);
  showProgress();

  note('loading the Unity loader');
  try {
    await loadScript(unityFiles.loader);
  } catch (error) {
    window.clearInterval(refresh);
    fail(
      'The game files could not be loaded. Check your connection and reopen the post.',
      error
    );
    return;
  }

  const create = window.createUnityInstance;
  if (!create) {
    window.clearInterval(refresh);
    fail('The game could not start.');
    return;
  }

  try {
    const instance = await create(canvas, config, (progress) => {
      if (barFill) barFill.style.width = `${Math.round(progress * 100)}%`;
      // Unity reports 90% when the files have downloaded. The rest is the browser preparing the game.
      if (progress >= 0.9 && phase === 'downloading') {
        phase = 'starting';
        note(`downloaded ${formatMegabytes(loadStats().loaded)}, starting`);
        // A start this slow is probably stuck, so this sends what has happened so far.
        window.setTimeout(() => {
          if (phase === 'starting') sendReport('stuck starting');
        }, STUCK_MS);
      }
      showProgress();
    });
    window.clearInterval(refresh);
    phase = 'done';
    // Unity can't tell CSS pixels from screen pixels, or a phone from a desktop, so the page tells it. The game
    // uses this to size its touch controls in real screen pixels.
    const touch = window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
    instance.SendMessage('GameUi', 'SetDevice', `${config.devicePixelRatio ?? 1}|${touch ? 1 : 0}`);
    loading?.classList.add('hidden');
    showLoadedBadge();
    note('started');
    sendReport('started');
    canvas.focus();
  } catch (error) {
    window.clearInterval(refresh);
    fail('The game could not start on this device.', error);
  }
}

void start();

