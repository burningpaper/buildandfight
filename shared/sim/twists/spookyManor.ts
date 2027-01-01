/**
 * What's special about Spooky Manor: floorboards that give way a moment after
 * somebody gets on them, lamps that light as somebody passes, and lightning.
 * The dark itself is only drawn (client/src/render/darkness.ts).
 *
 * A board plays fair: it creaks the moment it's touched, holds long enough to
 * drive over but not to stop on, and comes back. Once my car is down in a
 * pit, the boards over it stay out of the way until it has driven out, so
 * nobody ever bumps their head on the floor they fell through.
 *
 * Boards creak under any player. Each device works that out for itself, from
 * where it sees all of them, as with Dino Volcano's pillars.
 */
import { Chain, Vec2, type Body, type World } from 'planck';
import type { LevelBoard, LevelCreakyFloor, LevelLamp } from '../../level/sections/manor.ts';
import { CATEGORY, GROUND_FRICTION, type FixtureTag } from '../physicsWorld.ts';
import type { MakeTwist, Twist, TwistContext } from './twist.ts';

export const BOARDS = {
  /** How long one is gone before it comes back, seconds. */
  goneSeconds: 2.5,
  thick: 0.25,
  /** A vehicle whose middle is this close above a board is standing on it, metres. */
  touchHeight: 1.9,
  /** Half a vehicle: its front wheels are on a board before its middle is. */
  halfCar: 1.5,
  /** A pit is announced this far before its edge. */
  noticeM: 16,
} as const;

/** A lamp lights when somebody is this close. */
const LAMP_REACH_M = 5;

/** Lightning: how often, and how long the light takes to fade. One flash, never a flicker. */
export const LIGHTNING = { every: 11, first: 6, seconds: 1.5 } as const;

/** How much lightning there is in the sky, 0 to 1. It depends on the shared clock alone. */
export function lightningAt(time: number): number {
  const since = (((time - LIGHTNING.first) % LIGHTNING.every) + LIGHTNING.every) % LIGHTNING.every;
  if (since >= LIGHTNING.seconds) return 0;
  const risen = Math.min(1, since / 0.12);
  return risen * (1 - since / LIGHTNING.seconds);
}

const flashesBy = (time: number) => Math.floor((time - LIGHTNING.first) / LIGHTNING.every);

interface Spot {
  x: number;
  y: number;
}

interface Board {
  readonly def: LevelBoard;
  readonly floor: LevelCreakyFloor;
  readonly body: Body;
  state: 'sound' | 'creaking' | 'gone';
  timer: number;
}

const over = (car: Spot, from: number, to: number) => car.x > from - BOARDS.halfCar && car.x < to + BOARDS.halfCar;
const down = (car: Spot, floor: LevelCreakyFloor) => car.y < floor.y && car.y > floor.bottom - 1 && over(car, floor.from, floor.to);

class SpookyManorTwist implements Twist {
  private readonly boards: Board[];
  private readonly lamps: LevelLamp[];
  private readonly lit = new Set<string>();
  private readonly noticed = new Set<string>();
  /** The pit my car is down in. */
  private downIn: LevelCreakyFloor | null = null;
  private flashes: number | null = null;
  /** Mended between steps, when there's nobody to tell. */
  private readonly untold: Board[] = [];

  constructor(
    world: World,
    private readonly floors: readonly LevelCreakyFloor[],
    lamps: readonly LevelLamp[],
  ) {
    this.boards = floors.flatMap((floor) => floor.boards.map((def): Board => ({ def, floor, body: addBoard(world, floor, def), state: 'sound', timer: 0 })));
    this.lamps = lamps.filter((lamp) => lamp.kind !== 'pumpkin');
  }

  after(ctx: TwistContext): void {
    const me = ctx.car.at();
    const everybody: Spot[] = [me, ...ctx.others.filter((other) => other.alive())];
    for (const board of this.untold.splice(0)) this.tellMended(board, ctx);
    this.findPit(me, ctx);
    for (const board of this.boards) this.stepBoard(board, everybody, ctx);
    this.lightLamps(everybody, ctx);
    this.thunder(ctx);
  }

  /** Every board whole again. Lamps stay lit: they show how far you've been. */
  reset(): void {
    this.downIn = null;
    for (const board of this.boards) {
      if (board.state !== 'sound') this.untold.push(board);
      enter(board, 'sound');
    }
  }

  /** Notices a floor ahead, and a fall into the cellar under one. */
  private findPit(me: Spot, ctx: TwistContext): void {
    if (this.downIn && !over(me, this.downIn.from, this.downIn.to)) this.downIn = null;
    for (const floor of this.floors) {
      if (!this.noticed.has(floor.id) && me.x > floor.from - BOARDS.noticeM && me.x < floor.from) {
        this.noticed.add(floor.id);
        ctx.tell('floorAhead', floor.from, floor.y, floor.id);
      }
      if (this.downIn || !down(me, floor)) continue;
      this.downIn = floor;
      if (floor.bog === undefined) ctx.tell('fellIn', me.x, me.y, floor.id);
    }
  }

  private stepBoard(board: Board, everybody: readonly Spot[], ctx: TwistContext): void {
    const { def, floor } = board;
    const middle = (def.from + def.to) / 2;
    board.timer += ctx.dt;
    if (this.downIn === floor) {
      if (board.state !== 'gone') this.drop(board, ctx);
      board.timer = 0;
    } else if (board.state === 'sound' && everybody.some((car) => over(car, def.from, def.to) && car.y > floor.y && car.y < floor.y + BOARDS.touchHeight)) {
      enter(board, 'creaking');
      ctx.tell('creak', middle, floor.y, def.id);
    } else if (board.state === 'creaking' && board.timer >= floor.holds) {
      this.drop(board, ctx);
    } else if (board.state === 'gone' && board.timer >= BOARDS.goneSeconds && !everybody.some((car) => over(car, def.from, def.to) && car.y < floor.y + 1)) {
      enter(board, 'sound');
      this.tellMended(board, ctx);
    }
  }

  private tellMended({ def, floor }: Board, ctx: TwistContext): void {
    ctx.tell('mended', (def.from + def.to) / 2, floor.y, def.id);
  }

  private drop(board: Board, ctx: TwistContext): void {
    enter(board, 'gone');
    ctx.tell('gaveWay', (board.def.from + board.def.to) / 2, board.floor.y, board.def.id);
  }

  private lightLamps(everybody: readonly Spot[], ctx: TwistContext): void {
    for (const { id, x, y } of this.lamps) {
      if (this.lit.has(id) || !everybody.some((car) => Math.abs(car.x - x) < LAMP_REACH_M && Math.abs(car.y - y) < LAMP_REACH_M)) continue;
      this.lit.add(id);
      ctx.tell('lampLit', x, y, id);
    }
  }

  private thunder(ctx: TwistContext): void {
    const now = flashesBy(ctx.time);
    const { x, y } = ctx.car.at();
    if (this.flashes !== null && now > this.flashes) ctx.tell('thunder', x, y);
    this.flashes = now;
  }
}

function enter(board: Board, state: Board['state']): void {
  board.state = state;
  board.timer = 0;
  board.body.setActive(state !== 'gone');
}

function addBoard(world: World, { y }: LevelCreakyFloor, { id, from, to }: LevelBoard): Body {
  const body = world.createBody({ type: 'static' });
  const ring = [[from, y], [to, y], [to, y - BOARDS.thick], [from, y - BOARDS.thick]] as const;
  body.createFixture(new Chain(ring.map(([px, py]) => new Vec2(px, py)), true), {
    friction: GROUND_FRICTION,
    filterCategoryBits: CATEGORY.ground,
    userData: { kind: 'ground', id } satisfies FixtureTag,
  });
  return body;
}

export const spookyManorTwist: MakeTwist | null = (world, { manor }) => new SpookyManorTwist(world, manor?.floors ?? [], manor?.lamps ?? []);
