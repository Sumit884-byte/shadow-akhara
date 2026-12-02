// Records what happens while v2 loads, so a start that fails or hangs inside Reddit can be diagnosed from the
// app's logs (`npx devvit logs`). It keeps the most recent lines and sends them once per stage.

import { hasServer } from './game/platform';

const MAX_LINES = 40;
const lines: string[] = [];
const sent = new Set<string>();

const seconds = () => (performance.now() / 1000).toFixed(1);

const describe = (value: unknown): string => {
  if (value instanceof Error) return `${value.name}: ${value.message}`;
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
};

export const note = (text: string) => {
  lines.push(`${seconds()}s ${text}`);
  if (lines.length > MAX_LINES) lines.shift();
};

/** Records console errors and warnings, uncaught errors and rejected promises, as well as passing them on. */
export const watchErrors = () => {
  const originalError = console.error.bind(console);
  const originalWarn = console.warn.bind(console);
  console.error = (...args: unknown[]) => {
    note(`error: ${args.map(describe).join(' ')}`);
    originalError(...args);
  };
  console.warn = (...args: unknown[]) => {
    note(`warn: ${args.map(describe).join(' ')}`);
    originalWarn(...args);
  };
  window.addEventListener('error', (event) => note(`uncaught: ${event.message} at ${event.filename}:${event.lineno}`));
  window.addEventListener('unhandledrejection', (event) => note(`rejected: ${describe(event.reason)}`));

  note(`browser: ${navigator.userAgent}`);
  note(
    `page: ${location.origin} isolated=${String(window.crossOriginIsolated)} indexedDB=${String('indexedDB' in window)}`
  );
};

/** Sends what has been recorded, once for each stage name. */
export const sendReport = (stage: string) => {
  // The web version has no server to send it to.
  if (!hasServer || sent.has(stage)) return;
  sent.add(stage);
  note(`report: ${stage}`);
  void fetch('/api/v2/load-report', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ lines }),
  }).catch(() => undefined);
};
