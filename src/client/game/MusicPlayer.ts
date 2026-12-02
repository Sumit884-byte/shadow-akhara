import type { MusicTrack } from './types';

const STORAGE_KEY = 'shadow-akhara:music';
const VOLUME = 0.55;
const FADE_SECONDS = 0.6;
const RETRY_MS = 5000;
/**
 * Each file repeats 0.2 seconds of its loop at both ends. Looping inside that
 * padding skips the silence that MP3 encoders add, so there is no gap.
 */
const LOOP_START = 0.1;
/** Browsers only allow sound after one of these. */
const UNLOCK_EVENTS = ['pointerup', 'click', 'keydown'] as const;

type Playing = { source: AudioBufferSourceNode; gain: GainNode };

const loadEnabled = () => {
  try {
    return localStorage.getItem(STORAGE_KEY) !== 'off';
  } catch {
    return true;
  }
};

const saveEnabled = (enabled: boolean) => {
  try {
    localStorage.setItem(STORAGE_KEY, enabled ? 'on' : 'off');
  } catch {
    // Storage can be blocked. The choice then lasts until the game closes.
  }
};

/** Loops one track at a time, and only downloads a track when it is needed. */
export class MusicPlayer {
  private enabled = loadEnabled();
  private audio: AudioContext | null = null;
  private track: MusicTrack | null = null;
  private playing: Playing | null = null;
  /** Cancelled when the track changes, so a slow download cannot play late. */
  private loading: AbortController | null = null;
  private retryAt = 0;

  constructor() {
    // Kept for the whole game, because phones can stop audio at any time.
    for (const type of UNLOCK_EVENTS)
      window.addEventListener(type, () => this.unlock(), { capture: true });
    document.addEventListener('visibilitychange', () => this.updateAudio());
  }

  get isEnabled() {
    return this.enabled;
  }

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
    saveEnabled(enabled);
    if (enabled) this.unlock();
    else this.updateAudio();
  }

  /** Switches track. The same track keeps playing, such as after a rematch. */
  play(track: MusicTrack) {
    if (this.track?.file === track.file) return;
    this.track = track;
    this.loading?.abort();
    this.loading = null;
    this.retryAt = 0;
    this.fadeOut();
    this.start();
  }

  private unlock() {
    if (!this.enabled) return;
    try {
      this.audio ??= new AudioContext();
    } catch {
      // The game still works without sound.
      return;
    }
    this.updateAudio();
    this.start();
  }

  private updateAudio() {
    const { audio } = this;
    if (!audio) return;
    const shouldRun = this.enabled && !document.hidden;
    // Called whatever the current state is, because an earlier change may still
    // be in progress. Either can be refused. The next tap or key press tries again.
    const change = shouldRun ? audio.resume() : audio.suspend();
    change.catch(() => undefined);
  }

  private start() {
    const { audio, track } = this;
    if (!audio || !track || !this.enabled) return;
    if (this.playing || this.loading || performance.now() < this.retryAt)
      return;
    const loading = new AbortController();
    this.loading = loading;
    void this.load(audio, track, loading.signal)
      .then((buffer) => {
        if (!loading.signal.aborted) this.loop(audio, track, buffer);
      })
      // After a short wait, the next tap or key press tries again.
      .catch(() => {
        if (!loading.signal.aborted)
          this.retryAt = performance.now() + RETRY_MS;
      })
      .finally(() => {
        if (this.loading === loading) this.loading = null;
      });
  }

  private async load(
    audio: AudioContext,
    { file }: MusicTrack,
    signal: AbortSignal
  ) {
    const response = await fetch(`../assets/music/${file}.mp3`, { signal });
    if (!response.ok) throw new Error(`Could not load ${file}`);
    return audio.decodeAudioData(await response.arrayBuffer());
  }

  private loop(audio: AudioContext, track: MusicTrack, buffer: AudioBuffer) {
    const source = audio.createBufferSource();
    const gain = audio.createGain();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = LOOP_START;
    source.loopEnd = LOOP_START + track.loopSeconds;
    gain.gain.setValueAtTime(0, audio.currentTime);
    gain.gain.linearRampToValueAtTime(VOLUME, audio.currentTime + FADE_SECONDS);
    source.connect(gain).connect(audio.destination);
    source.start(0, LOOP_START);
    this.playing = { source, gain };
  }

  private fadeOut() {
    const { audio, playing } = this;
    if (!audio || !playing) return;
    this.playing = null;
    const { source, gain } = playing;
    const now = audio.currentTime;
    const { value } = gain.gain;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(value, now);
    gain.gain.linearRampToValueAtTime(0, now + FADE_SECONDS);
    source.addEventListener('ended', () => gain.disconnect());
    source.stop(now + FADE_SECONDS);
  }
}
