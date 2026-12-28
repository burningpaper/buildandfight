/**
 * Smooths the other player's car (spec §9: "draws that vehicle about 100 ms
 * behind and smooths between updates").
 *
 * Updates arrive 20 times a second, give or take Wi-Fi hiccups. Drawing the
 * car a little in the past means there is nearly always an update on either
 * side of "now - 100 ms" to blend between, so it glides instead of jumping.
 *
 * The two devices' clocks don't agree, so each update is placed on our clock
 * using the sender's own spacing (`sentAt`) plus the smallest delay seen so
 * far. A late packet then lands where it belongs instead of bunching up.
 */
import type { MoveState } from '../../../shared/protocol.ts';
import { blendPose } from '../../../shared/sim/poseBlend.ts';

export const REMOTE_DELAY_MS = 100;
/** Older updates than this are dropped. */
const KEEP_MS = 1000;
/** With no update for this long, the car is treated as gone (closed tab, garage). */
export const REMOTE_STALE_MS = 3000;

interface Snapshot {
  at: number;
  state: MoveState;
}

export class RemoteTrack {
  private snapshots: Snapshot[] = [];
  private offset = Infinity;
  private lastSentAt = -Infinity;
  private lastHeard = -Infinity;

  /** An update from the other device, received at `now` on our clock (ms). */
  push(state: MoveState, now: number): void {
    if (state.sentAt < this.lastSentAt) this.reset(); // their page reloaded: new clock
    this.lastSentAt = state.sentAt;
    this.lastHeard = now;
    this.offset = Math.min(this.offset, now - state.sentAt);
    this.snapshots.push({ at: state.sentAt + this.offset, state });
    const cutoff = now - KEEP_MS;
    while (this.snapshots.length > 2 && this.snapshots[1]!.at < cutoff) this.snapshots.shift();
  }

  /** Where to draw the car at `now`, or null if there is nothing fresh to draw. */
  sample(now: number): MoveState | null {
    const newest = this.snapshots.at(-1);
    if (!newest || now - this.lastHeard > REMOTE_STALE_MS) return null;
    const time = now - REMOTE_DELAY_MS;
    if (time >= newest.at) return newest.state;
    for (let i = this.snapshots.length - 1; i > 0; i--) {
      const a = this.snapshots[i - 1]!;
      const b = this.snapshots[i]!;
      if (time >= a.at) {
        const t = b.at > a.at ? (time - a.at) / (b.at - a.at) : 1;
        return { ...b.state, ...blendPose(a.state, b.state, t) };
      }
    }
    return this.snapshots[0]!.state;
  }

  /** The newest update, for things that don't need smoothing (their health). */
  latest(): MoveState | null {
    return this.snapshots.at(-1)?.state ?? null;
  }

  reset(): void {
    this.snapshots = [];
    this.offset = Infinity;
    this.lastSentAt = -Infinity;
  }
}
