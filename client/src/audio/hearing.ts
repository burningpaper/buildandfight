/**
 * How a sound reaches the player: how far off it is, and whether there's room
 * for one more. Kept apart from the browser's audio so it can be tested.
 */
import type { Point } from './cues.ts';
import type { SoundName } from './recipes.ts';

/** The middle of the screen, and how far it is from there to the side, metres. */
export interface Ear extends Point {
  reach: number;
}

/** Sounds from the edge of the screen are this loud, and fade to nothing this many screens out. */
const EDGE_GAIN = 0.7;
const SILENT_AT = 2;
/** All the way to one side would be odd on two speakers a hand's width apart. */
const MOST_PAN = 0.6;

export function carried(at: Point | undefined, ear: Ear): { gain: number; pan: number } {
  if (!at) return { gain: 1, pan: 0 };
  const away = Math.hypot(at.x - ear.x, at.y - ear.y) / ear.reach;
  const gain = away <= 1 ? 1 - (1 - EDGE_GAIN) * away : EDGE_GAIN * Math.max(0, (SILENT_AT - away) / (SILENT_AT - 1));
  const side = Math.max(-1, Math.min(1, (at.x - ear.x) / ear.reach));
  return { gain, pan: side * MOST_PAN };
}

/** The most sounds at once, of every kind together. */
export const MOST_VOICES = 20;

/** Says no when a sound was played a moment ago, or too many are still going. */
export class Crowd {
  private readonly lastAt = new Map<SoundName, number>();
  private playing: { sound: SoundName; until: number }[] = [];

  admit(sound: SoundName, now: number, lasts: number, limits: { most: number; gap: number }): boolean {
    this.playing = this.playing.filter((voice) => voice.until > now);
    const same = this.playing.filter((voice) => voice.sound === sound).length;
    const since = now - (this.lastAt.get(sound) ?? -Infinity);
    if (since < limits.gap || same >= limits.most || this.playing.length >= MOST_VOICES) return false;
    this.lastAt.set(sound, now);
    this.playing.push({ sound, until: now + lasts });
    return true;
  }
}
