/**
 * Strong-man hammers. A giant hammer goes up, shakes, and comes down with a
 * bang, over and over, always to the same beat.
 *
 * Under it, that's one hit and a shove. But the see-saw it lands on has
 * another end: whoever is on that as it comes down is thrown right up to the
 * bell. Ding!
 *
 *   raised ──▶ shaking (your warning) ──▶ falling ──▶ down ──▶ rising ──▶ raised
 */
import type { LevelHammer } from '../../../level/sections/funfair.ts';
import { carBox, overlaps } from '../../robots/boxes.ts';
import type { Prey } from '../../robots/index.ts';
import type { TwistContext } from '../twist.ts';

export const HAMMER = {
  /** Seconds of each part of its beat. */
  raised: 1.6,
  shaking: 0.9,
  falling: 0.16,
  down: 0.5,
  rising: 1.1,
  /** Half the width of its head, and how high its bottom is when it's up, metres. */
  halfWidth: 1.3,
  lift: 5,
  /** How thick the head is. */
  head: 1.8,
  damage: 20,
  shove: 7,
  shoveUp: 3,
  /** Your middle this near the end of the see-saw, and this close to the road, gets you thrown. */
  padReach: 1.9,
  padHeight: 1.6,
  /** The bell hangs this high over the road, and you're thrown just past it, metres. */
  bell: 6.2,
  throwM: 6,
  heals: 15,
  /** How near the bell your middle has to come. */
  ringsAt: 1.3,
  /** A hammer further off than this is somebody else's: no need to hear it. */
  heardM: 26,
} as const;

export const HAMMER_BEAT = HAMMER.raised + HAMMER.shaking + HAMMER.falling + HAMMER.down + HAMMER.rising;

export type HammerPhase = 'raised' | 'shaking' | 'falling' | 'down' | 'rising';

export interface HammerNow {
  phase: HammerPhase;
  /** How far through that it is, 0 to 1. */
  share: number;
  /** How high the bottom of its head is over the road, metres. */
  up: number;
  /** Which beat this is, counting from the beginning. */
  beat: number;
}

export function hammerAt({ start = 0 }: LevelHammer, time: number): HammerNow {
  const t = time + start;
  const beat = Math.floor(t / HAMMER_BEAT);
  let left = t - beat * HAMMER_BEAT;
  for (const phase of ['raised', 'shaking', 'falling', 'down'] as const) {
    if (left < HAMMER[phase]) return { phase, share: left / HAMMER[phase], up: heightIn(phase, left / HAMMER[phase]), beat };
    left -= HAMMER[phase];
  }
  const share = Math.min(1, left / HAMMER.rising);
  return { phase: 'rising', share, up: heightIn('rising', share), beat };
}

function heightIn(phase: HammerPhase, share: number): number {
  if (phase === 'falling') return HAMMER.lift * (1 - share * share);
  if (phase === 'down') return 0;
  return phase === 'rising' ? HAMMER.lift * share : HAMMER.lift;
}

export class Hammers {
  /** The last beat of each whose bang has been dealt with. */
  private readonly landed = new Map<string, number>();
  /** The last beat of each that hit me. */
  private readonly hitMe = new Map<string, number>();
  /** On my way up to this one's bell. */
  private flying: LevelHammer | null = null;

  constructor(readonly hammers: readonly LevelHammer[]) {}

  after(ctx: TwistContext): void {
    for (const hammer of this.hammers) {
      const now = hammerAt(hammer, ctx.time);
      if (now.phase === 'falling') this.squash(hammer, now, ctx);
      else if (now.phase === 'down') this.land(hammer, now, ctx);
    }
    if (this.flying) this.ring(this.flying, ctx);
  }

  reset(): void {
    this.flying = null;
  }

  /** The moment it lands: the bang, and whoever is on the other end goes up. */
  private land(hammer: LevelHammer, now: HammerNow, ctx: TwistContext): void {
    this.squash(hammer, now, ctx);
    if (this.landed.get(hammer.id) === now.beat) return;
    this.landed.set(hammer.id, now.beat);
    const { me, car, tuning, tell } = ctx;
    if (Math.abs(me.x - hammer.x) < HAMMER.heardM) tell('slam', hammer.x, hammer.y, hammer.id);
    if (!me.alive() || !onPad(hammer, me)) return;
    car.throwUp(Math.sqrt(2 * tuning.gravity * HAMMER.throwM));
    this.flying = hammer;
    tell('whee', me.x, me.y, hammer.id);
  }

  private squash(hammer: LevelHammer, { up, beat }: HammerNow, { me }: TwistContext): void {
    if (!me.alive() || this.hitMe.get(hammer.id) === beat) return;
    const head = { minX: hammer.x - HAMMER.halfWidth, maxX: hammer.x + HAMMER.halfWidth, minY: hammer.y + up, maxY: hammer.y + up + HAMMER.head };
    if (!overlaps(head, carBox(me))) return;
    this.hitMe.set(hammer.id, beat);
    // On, for whoever was driving, and off the nearer side for whoever stood still.
    const way = Math.sign(Math.abs(me.vx) > 1 ? me.vx : me.x - hammer.x) || 1;
    me.shove(way * HAMMER.shove, HAMMER.shoveUp);
    me.hurt({ amount: HAMMER.damage, from: { x: hammer.x, y: hammer.y + HAMMER.head }, shieldBlocks: false });
  }

  private ring(hammer: LevelHammer, { me, car, tell }: TwistContext): void {
    if (me.y > hammer.y + HAMMER.bell - HAMMER.ringsAt) {
      this.flying = null;
      me.heal(HAMMER.heals);
      tell('ding', hammer.pad, hammer.y + HAMMER.bell, hammer.id);
    } else if (car.chassis.getLinearVelocity().y < 0) this.flying = null;
  }
}

function onPad(hammer: LevelHammer, { x, y }: Pick<Prey, 'x' | 'y'>): boolean {
  return Math.abs(x - hammer.pad) < HAMMER.padReach && y - hammer.y < HAMMER.padHeight;
}
