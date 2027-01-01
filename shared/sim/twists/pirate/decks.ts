/**
 * Decks that tilt with the waves (Pirate Cove).
 *
 * - How far a deck is tilted depends on the time and nothing else, so every
 *   device sees every ship at the same tilt.
 * - It's ordinary solid ground to robots, shells and wheels, that happens to
 *   turn. Robots aren't physics bodies, so each step they're stood back on it.
 * - With nobody steering, a car's brakes are let off and it rolls downhill,
 *   a metre or two each way. Water under the keel slows that down, so it
 *   never rolls far: only someone parked at the very edge goes over.
 * - Whoever drops below a deck's edge is overboard: ships let them by from
 *   then on, so nobody is ever wedged between two of them.
 */
import { Chain, Polygon, Vec2, type Body, type Contact, type World } from 'planck';
import type { GroundPoint } from '../../../level/features.ts';
import type { LevelDeck } from '../../../level/sections/ships.ts';
import { CATEGORY, GROUND_FRICTION, type FixtureTag } from '../../physicsWorld.ts';
import { topAt } from '../../pillars.ts';
import type { Robot } from '../../robots/index.ts';
import type { Vehicle } from '../../vehicle.ts';

export const DECK = {
  /** How deep a ship's side goes below its deck, and how far its ends slope in on the way. */
  hull: 4.5,
  hullIn: 2,
  /** How much of its brakes a car keeps on a deck. */
  brakes: 0.02,
  /** What slows its rolling, 1/s. */
  rollDrag: 0.8,
  /** What's this close above a deck is on it, metres. */
  rideHeight: 2.2,
  /** A robot is stood on a deck from no further than this above or below it, metres. */
  robotReach: 4,
  /** One that's asleep with nobody this close waits where it was, out of sight, metres. Every robot that moves has to be told to the other iPads. */
  robotAwayFrom: 32,
  plankThick: 0.15,
  /** A gangplank lies this far over what's at each end, so there's never a crack. */
  plankOver: 0.05,
} as const;

/** More than this in one step isn't a wave: the clock has jumped, radians. */
const JUMP = 0.03;
const OVERBOARD = {
  /** A car's middle this far below a deck's edge isn't coming back up by itself, metres. */
  below: 0.05,
  /** One this close to a deck's end is beside it. */
  beside: 3,
  /** Lower over the deck than any car drives, for this long, it's hung up between two ships, metres and seconds. */
  hungUp: 0.45,
  hungUpS: 1,
} as const;
/** Let down from this far above a deck that the clock has moved. */
const SET_DOWN_M = 1;
/** These fly, and mind their own height. */
const FLIERS: readonly Robot['kind'][] = ['buzzbolt', 'stormpuff', 'saucerer'];

/** How far a deck is tilted at `time`, radians. Positive lifts its right-hand end. */
export function tiltAt({ degrees, period, start }: LevelDeck, time: number): number {
  return ((degrees * Math.PI) / 180) * Math.sin((2 * Math.PI * (start + time)) / period);
}

/** The height of a deck's top at `x`, or null past its ends. */
export function deckHeight(deck: LevelDeck, x: number, time: number): number | null {
  const tilt = tiltAt(deck, time);
  // The tilts are small: `along` is a few centimetres out at most, and its height hardly at all.
  const along = (x - deck.x) / Math.cos(tilt);
  const top = topAt(deck.top, along);
  return top === null ? null : deck.y + along * Math.sin(tilt) + top * Math.cos(tilt);
}

/** How high a robot at `x` stands: on a deck, or on a gangplank. Null if it's on neither. */
export function footingAt(deck: LevelDeck, x: number, time: number): number | null {
  const plank = plankEnds(deck, time).find(({ at, angle, length }) => x >= at[0] && x <= at[0] + length * Math.cos(angle));
  return deckHeight(deck, x, time) ?? (plank ? plank.at[1] + (x - plank.at[0]) * Math.tan(plank.angle) : null);
}

/** The height of a deck at `x`, or at its nearest end. */
function nearHeight(deck: LevelDeck, x: number, time: number): number {
  const [left, right] = endsOf(deck);
  return deckHeight(deck, Math.max(left + 0.1, Math.min(right - 0.1, x)), time)!;
}

/** Its two ends, when level. */
export const endsOf = ({ x, top }: LevelDeck): [number, number] => [x + top[0]![0], x + top[top.length - 1]![0]];

/** A tied-up ship's two gangplanks now, each from its left end to its right. */
export function plankEnds(deck: LevelDeck, time: number): { at: GroundPoint; angle: number; length: number }[] {
  if (!deck.quays) return [];
  const tilt = tiltAt(deck, time);
  return ([['left', 0], ['right', deck.top.length - 1]] as const).map(([side, i]) => {
    const along = deck.top[i]![0];
    const at = deck.quays![side];
    const [dx, dy] = [deck.x + along * Math.cos(tilt) - at[0], deck.y + along * Math.sin(tilt) - at[1]];
    // The right-hand one is measured from its ship end, so that both run left to right.
    return side === 'left'
      ? { at, angle: Math.atan2(dy, dx), length: Math.hypot(dx, dy) }
      : { at: [at[0] + dx, at[1] + dy], angle: Math.atan2(-dy, -dx), length: Math.hypot(dx, dy) };
  });
}

interface Afloat {
  def: LevelDeck;
  body: Body;
  planks: Body[];
}

export class Decks {
  private readonly ships: Afloat[];
  private readonly solid: Map<Body, LevelDeck>;
  private now = 0;
  /** Whose pieces the ships let by. */
  private overboard: ReadonlySet<Body> | null = null;
  private hungUpFor = 0;

  constructor(private readonly world: World, defs: readonly LevelDeck[]) {
    this.ships = defs.map((def) => ({ def, body: addShip(world, def), planks: plankEnds(def, 0).map((end) => addPlank(world, end)) }));
    this.solid = new Map(this.ships.map(({ def, body }) => [body, def]));
    world.on('pre-solve', (contact) => this.letBy(contact));
  }

  /** Before the physics step: sets everything turning to where it will be at `time`. */
  move(time: number, dt: number, car: Vehicle): void {
    const before = this.under(car.at());
    this.now = time;
    let jumped = false;
    for (const { def, body, planks } of this.ships) {
      if (turnTo(body, { at: [def.x, def.y], angle: tiltAt(def, time) }, dt)) jumped = true;
      plankEnds(def, time).forEach((end, i) => turnTo(planks[i]!, end, dt));
    }
    if (jumped && before) car.placeAt({ x: car.at().x, y: nearHeight(before, car.at().x, time) + SET_DOWN_M });
  }

  /** The deck something is on, if it's on one. */
  under({ x, y }: { x: number; y: number }): LevelDeck | null {
    return this.ships.find(({ def }) => {
      const top = deckHeight(def, x, this.now);
      return top !== null && y > top && y < top + DECK.rideHeight;
    })?.def ?? null;
  }

  heightAt(deck: string, x: number, time: number): number {
    return nearHeight(this.ships.find(({ def }) => def.id === deck)!.def, x, time);
  }

  /** Lets a parked car roll, and gives legs and wheels alike the downhill pull. */
  roll(car: Vehicle, steering: boolean, gravity: number): void {
    const deck = car.rotor ? null : this.under(car.at());
    car.brakes = deck ? DECK.brakes : 1;
    if (!deck || steering || !car.isGrounded()) return;
    for (const body of car.bodies()) body.applyForceToCenter(new Vec2(-DECK.rollDrag * body.getMass() * body.getLinearVelocity().x, 0), true);
    if (car.legs) car.chassis.applyForceToCenter(new Vec2(-gravity * Math.sin(tiltAt(deck, this.now)) * car.chassis.getMass(), 0), true);
  }

  /** Whoever has dropped between the ships goes by them from now on, until they're back up. */
  watch(car: Vehicle, dt: number): void {
    // A helicopter that goes down there can fly up again.
    if (car.rotor) return;
    const { x, y } = car.at();
    const beside = this.ships.filter(({ def }) => !def.quays && x > endsOf(def)[0] - OVERBOARD.beside && x < endsOf(def)[1] + OVERBOARD.beside);
    const over = beside.length > 0 ? Math.max(...beside.map(({ def }) => y - nearHeight(def, x, this.now))) : Infinity;
    this.hungUpFor = over < OVERBOARD.hungUp ? this.hungUpFor + dt : 0;
    const below = over < (this.overboard ? OVERBOARD.hungUp : -OVERBOARD.below);
    if (below || this.hungUpFor > OVERBOARD.hungUpS) this.overboard ??= new Set(car.bodies());
    else this.overboard = null;
  }

  forget(): void {
    this.overboard = null;
    this.hungUpFor = 0;
  }

  /** Stands the robots on the decks and gangplanks they're on. */
  carry(robots: readonly Robot[], players: readonly { x: number }[]): void {
    for (const robot of robots) {
      const unseen = robot.state === 'asleep' && !players.some(({ x }) => Math.abs(x - robot.x) < DECK.robotAwayFrom);
      if (unseen || robot.state === 'destroyed' || robot.state === 'away' || FLIERS.includes(robot.kind)) continue;
      for (const { def } of this.ships) {
        const top = footingAt(def, robot.x, this.now);
        if (top !== null && Math.abs(top - robot.y) < DECK.robotReach) robot.y = top;
      }
    }
  }

  private letBy(contact: Contact): void {
    if (!this.overboard) return;
    const [a, b] = [contact.getFixtureA().getBody(), contact.getFixtureB().getBody()];
    if ((this.solid.has(a) && this.overboard.has(b)) || (this.solid.has(b) && this.overboard.has(a))) contact.setEnabled(false);
  }
}

/** Sets a body moving so that it gets there in one step. True if it was too far, and was put there instead. */
function turnTo(body: Body, { at, angle }: { at: GroundPoint; angle: number }, dt: number): boolean {
  const to = new Vec2(at[0], at[1]);
  const turn = angle - body.getAngle();
  if (Math.abs(turn) > JUMP) {
    body.setTransform(to, angle);
    body.setLinearVelocity(new Vec2(0, 0));
    body.setAngularVelocity(0);
    return true;
  }
  body.setLinearVelocity(Vec2.sub(to, body.getPosition()).mul(1 / dt));
  body.setAngularVelocity(turn / dt);
  return false;
}

const tag = (id: string) => ({
  friction: GROUND_FRICTION,
  filterCategoryBits: CATEGORY.ground,
  userData: { kind: 'ground', id } satisfies FixtureTag,
});

function addShip(world: World, deck: LevelDeck): Body {
  const body = world.createBody({ type: 'kinematic', position: new Vec2(deck.x, deck.y), angle: tiltAt(deck, 0) });
  const [left, right] = [deck.top[0]![0], deck.top[deck.top.length - 1]![0]];
  const ring: GroundPoint[] = [[left + DECK.hullIn, -DECK.hull], ...deck.top, [right - DECK.hullIn, -DECK.hull]];
  body.createFixture(new Chain(ring.map(([x, y]) => new Vec2(x, y)), true), tag(deck.id));
  return body;
}

function addPlank(world: World, { at, angle, length }: { at: GroundPoint; angle: number; length: number }): Body {
  const body = world.createBody({ type: 'kinematic', position: new Vec2(at[0], at[1]), angle });
  const [left, right] = [-DECK.plankOver, length + DECK.plankOver];
  body.createFixture(new Polygon(([[left, 0], [right, 0], [right, -DECK.plankThick], [left, -DECK.plankThick]] as const).map(([x, y]) => new Vec2(x, y))), tag('gangplank'));
  return body;
}
