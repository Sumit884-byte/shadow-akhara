import { requestExpandedMode } from '@devvit/web/client';
import { dailyChallenge, toDay } from '../shared/daily';
import { describeDaily } from './game/bouts';
import { unityDownloads } from './unityBuild';

const daily = document.getElementById('daily');
if (daily) {
  const challenge = dailyChallenge(toDay(Date.now()));
  daily.textContent = `Daily #${challenge.number}: ${describeDaily(challenge)}`;
}

type NetworkInformation = { saveData?: boolean; effectiveType?: string };

const isNetworkInformation = (value: unknown): value is NetworkInformation =>
  typeof value === 'object' && value !== null;

/** True on a data-saver or 2G/3G connection, where the game shouldn't download until asked for. */
const onSlowOrMeteredConnection = () => {
  const connection: unknown = Reflect.get(navigator, 'connection');
  if (!isNetworkInformation(connection)) return false;
  return (
    connection.saveData === true ||
    /(^|-)(2g|3g)$/.test(connection.effectiveType ?? '')
  );
};

// Downloads the game in the background once the card has been on screen for a moment, so the
// browser already has the files when the player taps "Enter the Akhara". It runs one file at a
// time at low priority, so it never slows the card itself.
const PREFETCH_DELAY_MS = 1200;
let prefetchStarted = false;
const prefetchGame = async () => {
  if (prefetchStarted || onSlowOrMeteredConnection()) return;
  prefetchStarted = true;
  for (const url of unityDownloads) {
    try {
      const response = await fetch(url, { priority: 'low' });
      await response.arrayBuffer();
    } catch {
      return; // The game page downloads anything missing itself.
    }
  }
};
window.setTimeout(() => void prefetchGame(), PREFETCH_DELAY_MS);

document.getElementById('start-button')?.addEventListener('click', (event) => {
  // Opens Unity v2. Change 'v2' back to 'game' to open the Phaser game again.
  requestExpandedMode(event, 'v2');
});
