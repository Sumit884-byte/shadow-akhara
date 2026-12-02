// Measures the game's download as it arrives: bytes so far, the total, the connection speed and the time left.
// Unity's own progress number is weighted by file count, not size, so it can't give a speed.

type Sample = { at: number; bytes: number };

export type LoadStats = {
  /** Bytes downloaded so far. */
  loaded: number;
  /** Total bytes, or null if the server didn't say how big a file is. */
  total: number | null;
  /** Recent download speed in bytes per second, or null before there is enough to measure. */
  bytesPerSecond: number | null;
  /** Milliseconds since the page started loading. */
  elapsedMs: number;
};

/** The speed is averaged over this many recent milliseconds, so it follows changes without jumping about. */
const SPEED_WINDOW_MS = 2000;

let loaded = 0;
let total = 0;
let totalKnown = true;
const samples: Sample[] = [{ at: performance.now(), bytes: 0 }];

let firstByteAt: number | null = null;
let lastByteAt = 0;

const record = (bytes: number) => {
  loaded += bytes;
  const now = performance.now();
  firstByteAt ??= now;
  lastByteAt = now;
  samples.push({ at: now, bytes: loaded });
  while (samples.length > 2 && now - (samples[0]?.at ?? now) > SPEED_WINDOW_MS) samples.shift();
};

/** Reads a copy of the response, counting bytes as they arrive. The game reads the original. */
const countBody = async (response: Response) => {
  const reader = response.body?.getReader();
  if (!reader) return;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      record(value.length);
    }
  } catch {
    // The game reports download failures itself.
  }
};

const urlOf = (input: RequestInfo | URL) =>
  typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;

/** Counts the downloads of every URL that `isGameFile` accepts. Call before the Unity loader runs. */
export const watchDownloads = (isGameFile: (url: string) => boolean) => {
  const originalFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const response = await originalFetch(input, init);
    if (!isGameFile(urlOf(input)) || !response.ok || !response.body) return response;
    const length = Number(response.headers.get('Content-Length'));
    // Without a length, or with a server-compressed body that will be bigger than it, the total is unknown.
    if (length > 0 && !response.headers.get('Content-Encoding')) total += length;
    else totalKnown = false;
    void countBody(response.clone());
    return response;
  };
};

export const loadStats = (): LoadStats => {
  // There is always at least the starting sample.
  const first = samples[0] ?? { at: 0, bytes: 0 };
  const last = samples[samples.length - 1] ?? first;
  const seconds = (last.at - first.at) / 1000;
  return {
    loaded,
    total: totalKnown && total >= loaded && total > 0 ? total : null,
    bytesPerSecond: seconds > 0.3 ? (last.bytes - first.bytes) / seconds : null,
    elapsedMs: performance.now(),
  };
};

/** Below this, the files came from the browser's cache rather than the internet. */
const CACHED_BYTES = 256 * 1024;
/** A download this quick arrived from memory or disk, so its speed says nothing about the connection. */
const INSTANT_MS = 300;

/** The whole download: its size and average speed, or null speed if the files were already on this device. */
export const downloadSummary = () => {
  const ms = firstByteAt === null ? 0 : lastByteAt - firstByteAt;
  const fromCache = loaded < CACHED_BYTES || ms < INSTANT_MS;
  return { bytes: loaded, bytesPerSecond: fromCache ? null : loaded / (ms / 1000) };
};

const MB = 1024 * 1024;

export const formatMegabytes = (bytes: number) => `${(bytes / MB).toFixed(1)} MB`;

/** Internet speeds are usually given in megabits per second. */
export const formatSpeed = (bytesPerSecond: number) => {
  const megabits = (bytesPerSecond * 8) / 1_000_000;
  return `${megabits >= 10 ? Math.round(megabits) : megabits.toFixed(1)} Mbps`;
};

export const formatSeconds = (ms: number) => `${(ms / 1000).toFixed(ms < 10_000 ? 1 : 0)} s`;
