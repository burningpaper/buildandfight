/**
 * Crushing presses (Robot Factory), coming down on a steady beat.
 *
 * They play fair: a lamp, a hiss and a growing shadow come first, and the
 * warning is long enough for the slowest vehicle to get out from under. Being
 * under one is a hit, never more, and whoever has just been hit is left alone
 * by every press for a while.
 *
 * While it's down, a press is a wall to whoever wasn't under it, for about
 * half a second. Whoever was, it lets go by: nobody is ever held or wedged.
 *
 * What a press is doing depends on the shared clock alone. Each device
 * decides whether its own car was hit; robots under it are squashed by the
 * device that runs them.
 */
import { Box, Vec2, type Body, type World } from 'planck';
import type { LevelPress } from '../../../level/sections/factory.ts';
import { CATEGORY, type FixtureTag } from '../../physicsWorld.ts';
import { ROBOTS, type Robot } from '../../robots/index.ts';
import type { Prey } from '../../robots/types.ts';
import type { TwistContext } from '../twist.ts';

export const PRESS = {
  /** From one thump to the next, seconds. */
  every: 5.5,
  /** The lamp, the hiss and the shadow; coming down; staying down; going up again. The rest of the beat it waits at the top. */
  warning: 1.3,
  falling: 0.16,
  down: 0.5,
  rising: 1,
  /** Half its width, how tall its head is, and how far it's lifted, metres. */
  half: 1.5,
  head: 2.2,
  lift: 7,
  /** A vehicle whose middle is this close to the press's is under it: its very nose isn't, to be kind. */
  hitWithin: 2.4,
  /** One this close has something under it, and isn't walled out. */
  letsByWithin: 4.2,
  damage: 14,
  shove: 4,
  shoveUp: 2.5,
  /** No press hits anyone again for this long, seconds: longer than a beat. */
  spares: 7,
  /** It takes this share of a robot's health, and the whole of a Zipbug's. */
  robotShare: 0.55,
  /** How long a squashed vehicle stays flat, seconds; the last part of it, it pops back up. */
  flatFor: 1.6,
  popsBackIn: 0.35,
  /** Nobody is told of one further off than this, metres. */
  earshot: 18,
} as const;

/** `done` goes from 0 to 1. */
export interface PressState {
  doing: 'waiting' | 'warning' | 'falling' | 'down' | 'rising';
  done: number;
}

const STAGES = [['warning', PRESS.warning], ['falling', PRESS.falling], ['down', PRESS.down], ['rising', PRESS.rising]] as const;

export function pressAt({ every, start }: LevelPress, time: number): PressState {
  let t = (((time + start) % every) + every) % every;
  for (const [doing, seconds] of STAGES) {
    if (t < seconds) return { doing, done: t / seconds };
    t -= seconds;
  }
  return { doing: 'waiting', done: t / (every - PRESS.warning - PRESS.falling - PRESS.down - PRESS.rising) };
}

/** How high the underside of its head is over the floor, metres. */
export function pressHeight({ doing, done }: PressState): number {
  if (doing === 'down') return 0;
  if (doing === 'falling') return PRESS.lift * (1 - done * done);
  if (doing === 'rising') return PRESS.lift * done * done * (3 - 2 * done);
  return PRESS.lift;
}

interface Standing {
  def: LevelPress;
  /** Its head, where it lands. Only there while it's down. */
  wall: Body;
  was: PressState['doing'] | null;
}

export class Presses {
  private readonly presses: Standing[];
  /** When each player was last squashed, by their id. */
  private readonly squashedAt = new Map<string, number>();
  private now = 0;

  constructor(world: World, defs: readonly LevelPress[]) {
    this.presses = defs.map((def) => ({ def, wall: addWall(world, def), was: null }));
  }

  after(ctx: TwistContext): void {
    this.now = ctx.time;
    for (const press of this.presses) {
      const { def } = press;
      const { doing } = pressAt(def, ctx.time);
      const before = press.was;
      press.was = doing;
      if (before === null || before === doing) continue;
      if (doing === 'down' && before === 'falling') this.land(press, ctx);
      else if (doing !== 'down') press.wall.setActive(false);
      if (doing === 'warning' && Math.abs(ctx.me.x - def.x) < PRESS.earshot) ctx.tell('pressWarning', def.x, def.y + PRESS.lift, def.id);
    }
  }

  /** How flat this player is just now, 0 to 1. */
  flatness(player: string): number {
    const since = this.now - (this.squashedAt.get(player) ?? -Infinity);
    if (since < 0 || since > PRESS.flatFor) return 0;
    return Math.min(1, (PRESS.flatFor - since) / PRESS.popsBackIn);
  }

  /** Comes back at a flag in one piece, and ready to be squashed again. */
  forget(player: string): void {
    this.squashedAt.delete(player);
  }

  private land({ def, wall }: Standing, { me, others, robots, leads, crush, tell }: TwistContext): void {
    if (!me.alive() || Math.abs(me.x - def.x) > PRESS.letsByWithin) wall.setActive(true);
    // A friend's own device hurts them. Here they're only seen to go flat.
    for (const other of others) if (this.isUnder(other, def)) this.squashedAt.set(other.id, this.now);
    if (this.isUnder(me, def)) {
      this.squashedAt.set(me.id, this.now);
      tell('squashed', me.x, def.y, def.id);
      me.hurt({ amount: PRESS.damage, from: { x: def.x, y: def.y + PRESS.lift }, shieldBlocks: false });
      me.shove(wayOut(me, def) * PRESS.shove, PRESS.shoveUp);
    }
    if (leads) for (const robot of robots) if (robotUnder(robot, def)) crush(robot.id, squashing(robot), def.x, def.y + PRESS.head);
    if (Math.abs(me.x - def.x) < PRESS.earshot) tell('pressLanded', def.x, def.y, def.id);
  }

  private isUnder(player: Prey, { x, y }: LevelPress): boolean {
    const spared = this.now - (this.squashedAt.get(player.id) ?? -Infinity) < PRESS.spares;
    return player.alive() && !spared && Math.abs(player.x - x) < PRESS.hitWithin && player.y > y - 1 && player.y < y + PRESS.lift + PRESS.head;
  }
}

/** On the way it's steering, or else out at the nearer side. */
const wayOut = ({ x, steer }: Prey, press: LevelPress): number => steer || (x < press.x ? -1 : 1);

function robotUnder({ state, x, y, kind }: Robot, press: LevelPress): boolean {
  if (state === 'destroyed' || state === 'away') return false;
  return Math.abs(x - press.x) < PRESS.half + ROBOTS[kind].radius / 2 && y > press.y - 1 && y < press.y + PRESS.lift;
}

const squashing = ({ kind, maxHealth }: Robot): number => maxHealth * (kind === 'zipbug' ? 1 : PRESS.robotShare);

/** Only vehicles feel it, like an energy fence: shells fly through, and nothing tries to stand on it. */
function addWall(world: World, { id, x, y }: LevelPress): Body {
  const body = world.createBody({ type: 'static', position: new Vec2(x, y + PRESS.head / 2) });
  body.createFixture(new Box(PRESS.half, PRESS.head / 2), {
    friction: 0,
    filterCategoryBits: CATEGORY.boss,
    filterMaskBits: CATEGORY.car,
    userData: { kind: 'boss', id } satisfies FixtureTag,
  });
  body.setActive(false);
  return body;
}
