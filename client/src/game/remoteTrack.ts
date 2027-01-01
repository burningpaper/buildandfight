/**
 * Smooths a friend's car (spec §9: "draws that vehicle about 100 ms
 * behind and smooths between updates").
 *
 * Updates arrive 20 times a second, give or take Wi-Fi hiccups. Drawing the
 * car a little in the past means there is nearly always an update on either
 * side of "now - 100 ms" to blend between, so it glides instead of jumping.
 *
 * Over the internet they wander by more than that, and now and then stop for
 * a quarter of a second and then come all at once. So the 100 ms stretches to
 * what the last few seconds needed, but never past MOST_DELAY_MS: a car that's
 * too far behind no longer fits what's going on around it. When it has fallen
 * behind, it hurries until it's back where it should be, and doesn't jump.
 *
 * The two devices' clocks don't agree, so each update is placed on our clock
 * using the sender's own spacing (`sentAt`) plus the smallest delay seen so
 * far. A late packet then lands where it belongs instead of bunching up.
 */
import type { MoveState } from '../../../shared/protocol.ts';
import type { Ride } from '../../../shared/sim/movers.ts';
import { blendPose } from '../../../shared/sim/poseBlend.ts';

export const REMOTE_DELAY_MS = 100;
/** Updates are sent this far apart. */
const SPACING_MS = 50;
/** It's never drawn further behind than this on purpose. */
export const MOST_DELAY_MS = 300;
/** For this long after an update came late, we expect another to. */
const WARY_MS = 12_000;
/** How much faster than life it catches up, when it's further behind than that. */
const HURRY = 0.5;
/** How much faster it goes to lose a delay that's no longer needed: too little to see. */
const EASE = 0.05;
/** Further behind than this (a tunnel, a sleep), it doesn't play back all it missed. */
const TOO_FAR_MS = 1000;
/** Older updates than this are dropped. */
const KEEP_MS = 2000;
/** With no update for this long, the car is treated as gone (closed tab, garage). */
export const REMOTE_STALE_MS = 3000;

interface Snapshot {
  at: number;
  state: MoveState;
}

interface Drawing {
  at: number;
  now: number;
}

/** From the last moment drawn to this one: forwards, and not so fast that it looks like a jump. */
function onTheWay(last: Drawing, goal: number, now: number): number {
  if (goal - last.at > TOO_FAR_MS) return goal;
  const passed = now - last.now;
  const farBehind = now - (last.at + passed) > MOST_DELAY_MS;
  return Math.max(last.at, Math.min(goal, last.at + passed * (1 + (farBehind ? HURRY : EASE))));
}

/** Somebody driving along a wagon glides along it here too. */
function blendRide(a: Ride | undefined, b: Ride | undefined, t: number): { ride?: Ride } {
  if (!a || !b || a.id !== b.id) return {};
  return { ride: { id: b.id, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t } };
}

export class RemoteTrack {
  private snapshots: Snapshot[] = [];
  private offset = Infinity;
  private lastSentAt = -Infinity;
  private lastHeard = -Infinity;
  /** Updates that needed more than the usual delay, and how much: only those that nothing since has beaten. */
  private late: { heard: number; needed: number }[] = [];
  /** The last moment drawn, on our clock, and when that was. */
  private drawing: Drawing | null = null;

  /** An update from the other device, received at `now` on our clock (ms). */
  push(state: MoveState, now: number): void {
    if (state.sentAt < this.lastSentAt) this.reset(); // their page reloaded: new clock
    this.lastSentAt = state.sentAt;
    this.lastHeard = now;
    this.offset = Math.min(this.offset, now - state.sentAt);
    this.noteLateness(now, state.sentAt + this.offset);
    this.snapshots.push({ at: state.sentAt + this.offset, state });
    const cutoff = now - KEEP_MS;
    while (this.snapshots.length > 2 && this.snapshots[1]!.at < cutoff) this.snapshots.shift();
  }

  /** Until this update came, there was nothing newer to draw than the one before it. */
  private noteLateness(now: number, at: number): void {
    const needed = now - at + SPACING_MS;
    while (this.late.length > 0 && this.late.at(-1)!.needed <= needed) this.late.pop();
    if (needed > REMOTE_DELAY_MS) this.late.push({ heard: now, needed });
  }

  /** How long ago the moment to draw should be, ms. */
  private delay(now: number): number {
    while (this.late[0] && now - this.late[0].heard > WARY_MS) this.late.shift();
    return Math.min(MOST_DELAY_MS, this.late[0]?.needed ?? REMOTE_DELAY_MS);
  }

  /** The moment to draw: `delay` ago, or on its way there from the last one drawn. */
  private moment(now: number): number {
    const goal = now - this.delay(now);
    const at = Math.min(this.snapshots.at(-1)!.at, this.drawing ? onTheWay(this.drawing, goal, now) : goal);
    this.drawing = { at, now };
    return at;
  }

  /** Where to draw the car at `now`, or null if there is nothing fresh to draw. */
  sample(now: number): MoveState | null {
    const newest = this.snapshots.at(-1);
    if (!newest || now - this.lastHeard > REMOTE_STALE_MS) return null;
    const time = this.moment(now);
    if (time >= newest.at) return newest.state;
    for (let i = this.snapshots.length - 1; i > 0; i--) {
      const a = this.snapshots[i - 1]!;
      const b = this.snapshots[i]!;
      if (time >= a.at) {
        const t = b.at > a.at ? (time - a.at) / (b.at - a.at) : 1;
        return { ...b.state, ...blendPose(a.state, b.state, t), ...blendRide(a.state.ride, b.state.ride, t) };
      }
    }
    return this.snapshots[0]!.state;
  }

  /** How long what the newest update says should wait, so that it's seen with the car: not at all, unless the car is further behind than usual. */
  wait(now: number): number {
    const newest = this.snapshots.at(-1);
    if (!newest || !this.drawing) return 0;
    const drawing = this.drawing.at + now - this.drawing.now;
    return Math.max(0, newest.at - REMOTE_DELAY_MS - drawing);
  }

  /** The newest update, for things that don't need smoothing (their health). */
  latest(): MoveState | null {
    return this.snapshots.at(-1)?.state ?? null;
  }

  reset(): void {
    this.snapshots = [];
    this.offset = Infinity;
    this.lastSentAt = -Infinity;
    this.late = [];
    this.drawing = null;
  }
}
