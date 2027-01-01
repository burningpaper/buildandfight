/**
 * Things lobbed at the road: a pirate ship's cannonballs (Pirate Cove), and a
 * catapult's fireballs (Castle Siege). Each thrower aims at one spot, over
 * and over, and plays fair: it glows, and a mark shows on that spot, before
 * anything leaves; and what it throws comes over in an arc slow enough to see
 * and drive away from. Helicopters can meet it on the way.
 *
 * What a thrower is doing depends on the shared clock alone, so the ball is
 * in the same place on every screen. Each device decides whether its own car
 * was hit. It hurts as a meteor does, and never more than once a shot.
 */
import type { LevelLob } from '../../level/types.ts';
import { distanceToCar } from '../hazards.ts';
import type { Prey } from '../robots/index.ts';
import type { TwistContext } from './twist.ts';

/** What a kind of thrower is like. */
export interface LobKind {
  /** The glow before it throws, and the ball's flight, seconds. */
  warning: number;
  flight: number;
  /** How far the ball rises over a straight line from the thrower to the spot, metres. */
  arc: number;
  /** How near the flying ball has to come to hurt. */
  ball: number;
  /** It hurts anyone this close to where it lands. */
  blast: number;
  damage: number;
  shove: number;
  shoveUp: number;
  /** Nobody is told about one further off than this, metres. */
  earshot: number;
  /** What its three moments are called (TwistEvent.what). */
  says: { glow: string; thrown: string; landed: string };
}

export type LobState =
  /** `done` goes from 0 to 1. */
  | { doing: 'resting' | 'glowing'; done: number; shot: number }
  | { doing: 'flying'; done: number; shot: number; x: number; y: number };

/** How high the spot it aims at is, when a ball lands there. */
export type HeightAt = (deck: string, x: number, time: number) => number;

/** For throwers that only aim at solid ground. */
const ON_LAND: HeightAt = (deck) => {
  throw new Error(`no deck called ${deck} here`);
};

export function lobAt(lob: LevelLob, kind: LobKind, time: number, heightAt: HeightAt = ON_LAND): LobState {
  const { warning, flight, arc } = kind;
  const sinceStart = time + lob.start;
  const shot = Math.floor(sinceStart / lob.every);
  const t = sinceStart - shot * lob.every;
  if (t < warning) return { doing: 'glowing', done: t / warning, shot };
  const done = (t - warning) / flight;
  if (done >= 1) return { doing: 'resting', done: (t - warning - flight) / (lob.every - warning - flight), shot };
  const { from, to } = lob;
  const landsAt = time + warning + flight - t;
  const landsY = to.deck ? heightAt(to.deck, to.x, landsAt) : to.y;
  return { doing: 'flying', done, shot, x: from.x + (to.x - from.x) * done, y: from.y + (landsY - from.y) * done + 4 * arc * done * (1 - done) };
}

export class Lobs {
  private readonly was = new Map<string, LobState>();
  /** The last shot of each that hit me. */
  private readonly hitBy = new Map<string, number>();

  constructor(private readonly lobs: readonly LevelLob[], private readonly kind: LobKind, private readonly heightAt: HeightAt = ON_LAND) {}

  after({ time, me, tell }: TwistContext): void {
    const { ball, blast, earshot, says } = this.kind;
    for (const lob of this.lobs) {
      const now = lobAt(lob, this.kind, time, this.heightAt);
      const before = this.was.get(lob.id);
      this.was.set(lob.id, now);
      if (!before || Math.abs(lob.to.x - me.x) > earshot) continue;
      const landed = before.doing === 'flying' && now.doing !== 'flying';
      if (now.doing === 'glowing' && before.doing !== 'glowing') tell(says.glow, lob.from.x, lob.from.y, lob.id);
      if (now.doing === 'flying' && before.doing !== 'flying') tell(says.thrown, lob.from.x, lob.from.y, lob.id);
      if (now.doing === 'flying') this.meet(lob, now.shot, now.x, now.y, ball, me);
      if (!landed) continue;
      const y = lob.to.deck ? this.heightAt(lob.to.deck, lob.to.x, time) : lob.to.y;
      tell(says.landed, lob.to.x, y, lob.id);
      this.meet(lob, before.shot, lob.to.x, y, blast, me);
    }
  }

  private meet({ id }: LevelLob, shot: number, x: number, y: number, reach: number, me: Prey): void {
    if (!me.alive() || this.hitBy.get(id) === shot || distanceToCar(x, y, me) > reach) return;
    const { damage, shove, shoveUp } = this.kind;
    this.hitBy.set(id, shot);
    me.hurt({ amount: damage, from: { x, y }, shieldBlocks: false });
    me.shove(me.x < x ? -shove : shove, shoveUp);
  }
}
