/**
 * Making sounds sit together. Two sounds can have the same peak and one still
 * drown the other, so each is measured the way an iPad's small speaker plays
 * it (hardly any bass) and set to the same loudness. How loud each should be
 * in the game is then one number in `recipes.ts`, and it means something.
 *
 * A recording gets the same treatment, so a Voice Memo can go straight in.
 */

/** Small speakers play very little below this, Hz. */
const SPEAKER_FROM_HZ = 250;
/** Loudness is judged by the loudest moment this long, seconds. */
const MOMENT_S = 0.05;
/** Every sound is set to this loudness... */
export const LOUDNESS = 0.22;
/** ...and never goes above this. */
export const PEAK = 0.95;
/** Peaks are rounded off gently from here up. */
const SOFT_FROM = 0.6;
/** Quieter than this share of a recording's peak is silence. */
const SILENCE_SHARE = 0.06;
/** Kept before the first sound in a recording, and its fade at the end, seconds. */
const LEAD_IN_S = 0.005;
const FADE_OUT_S = 0.03;
/** A recording longer than this is cut short: these are all quick noises. */
export const LONGEST_RECORDING_S = 4;

type Samples = Float32Array<ArrayBuffer>;

/** How loud the loudest moment is, on a small speaker. */
export function loudness(samples: Samples, rate: number): number {
  const open = 1 - Math.exp((-2 * Math.PI * SPEAKER_FROM_HZ) / rate);
  const moment = Math.max(1, Math.round(MOMENT_S * rate));
  let lowOne = 0;
  let lowTwo = 0;
  let sum = 0;
  let loudest = 0;
  for (let i = 0; i < samples.length; i++) {
    lowOne += (samples[i]! - lowOne) * open;
    const high = samples[i]! - lowOne;
    lowTwo += (high - lowTwo) * open;
    sum += (high - lowTwo) ** 2;
    if ((i + 1) % moment === 0 || i === samples.length - 1) {
      loudest = Math.max(loudest, sum / moment);
      sum = 0;
    }
  }
  return Math.sqrt(loudest);
}

/** Sets a sound to the common loudness, rounding off peaks, and fades its last moment so it can't click. */
export function level(samples: Samples, rate: number): Samples {
  const now = loudness(samples, rate);
  if (!(now > 1e-6)) return samples;
  const gain = LOUDNESS / now;
  const fade = Math.min(samples.length, Math.round(FADE_OUT_S * rate));
  return samples.map((value, i) => soften(value * gain) * Math.min(1, (samples.length - 1 - i) / fade));
}

function soften(value: number): number {
  const size = Math.abs(value);
  if (size <= SOFT_FROM) return value;
  const room = PEAK - SOFT_FROM;
  return Math.sign(value) * (SOFT_FROM + room * Math.tanh((size - SOFT_FROM) / room));
}

/** A recording made ready: the silence before and after cut off, then set to the common loudness. Null if there's nothing in it. */
export function tidyRecording(channels: readonly Float32Array[], rate: number): Samples | null {
  const mono = mixDown(channels);
  const peak = mono.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
  if (peak < 1e-4) return null;
  const heard = (value: number) => Math.abs(value) > peak * SILENCE_SHARE;
  let last = mono.length - 1;
  while (!heard(mono[last]!)) last--;
  const start = Math.max(0, mono.findIndex(heard) - Math.round(LEAD_IN_S * rate));
  const end = Math.min(mono.length, last + Math.round(FADE_OUT_S * 2 * rate), start + LONGEST_RECORDING_S * rate);
  return level(mono.slice(start, end), rate);
}

function mixDown(channels: readonly Float32Array[]): Samples {
  const mono = new Float32Array(channels[0]?.length ?? 0);
  for (const channel of channels) for (let i = 0; i < mono.length; i++) mono[i] = mono[i]! + channel[i]! / channels.length;
  return mono;
}
