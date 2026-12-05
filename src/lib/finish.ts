import { revealInFolder } from './api';
import type { AfterFinish } from './settings';

let shared: AudioContext | null = null;
const sharedContext = (): AudioContext | null => {
  if (typeof AudioContext === 'undefined') return null;
  try {
    shared ??= new AudioContext();
    void shared.resume().catch(() => undefined);
    return shared;
  } catch {
    return null;
  }
};

/** Call from a user gesture (e.g. "Create book") so the chime may play after a long conversion. */
export function unlockAudio(): void {
  sharedContext();
}

/** Short soft two-note chime, synthesized (no audio files). Silent where Web Audio is missing. */
export function playDoneSound(): void {
  const ctx = sharedContext();
  if (!ctx) return;
  try {
    const t0 = ctx.currentTime;
    [660, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = t0 + i * 0.2;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.15, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.3);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.32);
    });
  } catch {
    // A missing sound is not an error.
  }
}

/** The "After finish" setting. Failures are ignored: the done screen has its own button. */
export function runAfterFinish(mode: AfterFinish, outputPath: string): void {
  if (mode === 'openFolder') revealInFolder(outputPath).catch(() => undefined);
  else if (mode === 'sound') playDoneSound();
}
