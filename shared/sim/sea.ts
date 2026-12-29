/**
 * Deep Sea's water: bubble jets that lift you, currents that push you along,
 * and jellyfish that drift about, glow, then zap (LEVELS.md §3).
 *
 * How slow and floaty driving is comes from the level's own numbers
 * (LevelPhysics), and how the water pushes a vehicle from water.ts: this is
 * only what's in the water, and where. Everything keeps to the shared clock
 * (movers.ts), so both players see the same jellyfish and the same bubbles.
 */
import type { LevelCurrent, LevelData, LevelJelly, LevelJet } from '../level/types.ts';
import { motionAt } from './movers.ts';
import type { Prey } from './robots/index.ts';
import type { WaterPush } from './water.ts';

export const JET = {
  /** How fast bubbles carry you up, m/s. */
  rise: 5,
  /** Near the top they slow down (m/s for each metre left), and hold you there. */
  settle: 2.5,
  /** Thrown over the top, you come back down to it no faster than this, m/s. */
  sink: 2,
  /** Small bubbles say a resting jet is about to blow, this long before, seconds. */
  warning: 0.8,
} as const;

export const JELLY = {
  /** From one zap to the next, seconds. */
  every: 5,
  /** It glows this long, then zaps this long, seconds. */
  glow: 1.6,
  zap: 0.45,
  /** It hurts a vehicle whose middle is this close to its own, metres. */
  reach: 2.1,
  damage: 12,
  /** After one zap, no other jellyfish can hurt you for this long, seconds. */
  mercy: 2,
  /** Someone this close is told it's glowing, metres. */
  noticedFrom: 14,
} as const;

/** Bubbles you have to stop in are pointed out this far before them, metres. */
const RIDE_NOTICED_M = 12;

export type SeaEvent =
  /** A jet that only takes those who stop in it is coming up. Once for each. */
  | { type: 'rideAhead'; id: string }
  /** Caught by a jet's bubbles. */
  | { type: 'jetCaught'; id: string }
  /** A jellyfish near someone has begun to glow: it zaps next. */
  | { type: 'jellyWarning'; id: string; x: number; y: number }
  | { type: 'jellyZapped'; id: string; x: number; y: number; hit: boolean };

/** What a jellyfish is doing. `progress` runs from 0 to 1 through each. */
export interface JellyState {
  x: number;
  y: number;
  phase: 'calm' | 'glowing' | 'zapping';
  progress: number;
}

const wrap = (value: number, length: number): number => ((value % length) + length) % length;

export function jellyAt(jelly: LevelJelly, time: number): JellyState {
  const at = motionAt(jelly.motion, time);
  const t = wrap(time + (jelly.start ?? 0), JELLY.every);
  const calm = JELLY.every - JELLY.glow - JELLY.zap;
  if (t < calm) return { ...at, phase: 'calm', progress: t / calm };
  if (t < calm + JELLY.glow) return { ...at, phase: 'glowing', progress: (t - calm) / JELLY.glow };
  return { ...at, phase: 'zapping', progress: (t - calm - JELLY.glow) / JELLY.zap };
}

/** Seconds into a jet's puff, or how long until the next one, negative. A steady jet has always been blowing. */
function sinceBlowing({ puffs }: LevelJet, time: number): number {
  if (!puffs) return Infinity;
  const t = wrap(time + (puffs.start ?? 0), puffs.blow + puffs.rest);
  return t < puffs.blow ? t : t - puffs.blow - puffs.rest;
}

export const isBlowing = (jet: LevelJet, time: number): boolean => sinceBlowing(jet, time) >= 0;

/** 0 (resting) to 1 (blowing), stirring just before it blows and dying away at the end: for drawing. */
export function jetStrength(jet: LevelJet, time: number): number {
  const t = sinceBlowing(jet, time);
  if (t < 0) return Math.max(0, 0.35 * (1 + t / JET.warning));
  return jet.puffs ? Math.min(1, 0.35 + t / 0.4, (jet.puffs.blow - t) / 0.4) : 1;
}

export class Sea {
  /** The jet carrying the car now: it holds on until the car leaves, even once it stops blowing. */
  private riding: string | null = null;
  private caught: LevelJet | null = null;
  private carried = false;
  private readonly phases = new Map<string, JellyState['phase']>();
  /** Jellyfish whose zap, still going on, has already hurt the car. */
  private readonly stung = new Set<string>();
  private mercyLeft = 0;
  /** Jets already pointed out. */
  private readonly pointedOut = new Set<string>();

  constructor(readonly water: LevelData['sea']) {}

  /** What the water does to a vehicle with its middle at (x, y), or null in still water. */
  push(time: number, x: number, y: number, steering: boolean): WaterPush | null {
    if (!this.water) return null;
    const catches = (j: LevelJet) => this.riding === j.id || (isBlowing(j, time) && !(j.stopToRide && steering));
    const jet = this.water.jets.find((j) => inJet(j, x, y, this.riding === j.id && this.carried ? HOLD_M : 0) && catches(j)) ?? null;
    if (jet && this.riding !== jet.id) this.caught = jet;
    this.riding = jet?.id ?? null;
    this.carried = jet !== null && jet.stopToRide === true && y < jet.top - SPILL_M;
    const along = this.water.currents.filter((c) => inCurrent(c, x, y)).reduce((sum, c) => sum + c.push, 0);
    if (!jet && along === 0) return null;
    const up = jet && Math.max(-JET.sink, Math.min(JET.rise, JET.settle * (jet.top - y)));
    return jet && this.carried ? { up, along, toMiddle: jet.x - x } : { up, along };
  }

  /** On the way up to something with road underneath it. Steering waits until the top, or a car would catch on the edge from below. */
  get carrying(): boolean {
    return this.carried;
  }

  /** The car has been put back at a flag: nothing is carrying it now. */
  letGo(): void {
    this.riding = null;
    this.carried = false;
    this.stung.clear();
  }

  /** `time` is the shared clock's. */
  step(dt: number, time: number, prey: Prey): SeaEvent[] {
    const events: SeaEvent[] = [];
    if (this.caught) events.push({ type: 'jetCaught', id: this.caught.id });
    this.caught = null;
    for (const jet of this.water?.jets ?? []) if (this.isNews(jet, prey)) events.push({ type: 'rideAhead', id: jet.id });
    this.mercyLeft = Math.max(0, this.mercyLeft - dt);
    for (const jelly of this.water?.jellies ?? []) this.meet(jelly, time, prey, events);
    return events;
  }

  private isNews({ id, x, y, top, stopToRide }: LevelJet, prey: Prey): boolean {
    const near = prey.x > x - RIDE_NOTICED_M && prey.x < x && prey.y > y && prey.y < top;
    if (!stopToRide || !near || this.pointedOut.has(id)) return false;
    this.pointedOut.add(id);
    return true;
  }

  private meet(jelly: LevelJelly, time: number, prey: Prey, events: SeaEvent[]): void {
    const { id } = jelly;
    const { x, y, phase } = jellyAt(jelly, time);
    const apart = Math.hypot(prey.x - x, prey.y - y);
    const begins = this.phases.get(id) !== phase;
    this.phases.set(id, phase);
    if (phase !== 'zapping') this.stung.delete(id);
    if (apart > JELLY.noticedFrom || !prey.alive()) return;
    if (phase === 'glowing' && begins) events.push({ type: 'jellyWarning', id, x, y });
    if (phase !== 'zapping') return;
    const hit = apart < JELLY.reach && !this.stung.has(id) && this.mercyLeft === 0;
    if (hit) {
      this.stung.add(id);
      this.mercyLeft = JELLY.mercy;
      prey.hurt({ amount: JELLY.damage, from: { x, y }, shieldBlocks: false });
    }
    if (hit || begins) events.push({ type: 'jellyZapped', id, x, y, hit });
  }
}

/** Bubbles still hold up something this far over the top of their jet, metres. */
const ABOVE_JET_M = 1;
/** A jet that spills over does it this far below its top, and up, metres. */
export const SPILL_M = 2.2;

/** Bubbles carrying someone all the way up keep hold this far outside, metres, so nobody coasts out of them. */
const HOLD_M = 3;

function inJet({ x: middle, y: vent, top, width, spill = 0 }: LevelJet, x: number, y: number, hold: number): boolean {
  const right = middle + width / 2 + Math.max(hold, y > top - SPILL_M ? spill : 0);
  return x > middle - width / 2 - hold && x < right && y > vent && y < top + ABOVE_JET_M;
}

const inCurrent = ({ from, to, low, high }: LevelCurrent, x: number, y: number): boolean => x > from && x < to && y > low && y < high;
