/** Pirate Cove's ships, cannons and barrels (sim/twists/pirate), on short test tracks. */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { LevelBuilder } from '../../shared/level/builder.ts';
import { aboard, barrel, mooredShip, sailAcross, shipCannon } from '../../shared/level/sections/ships.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { ExploreRun } from '../../shared/sim/exploreRun.ts';
import { BARREL, barrelAt } from '../../shared/sim/twists/pirate/barrels.ts';
import { CANNON, cannonAt } from '../../shared/sim/twists/pirate/cannons.ts';
import { deckHeight, endsOf, footingAt, tiltAt } from '../../shared/sim/twists/pirate/decks.ts';
import { PirateCove } from '../../shared/sim/twists/pirateCove.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { starterFull } from '../support/physicsHarness.ts';
import { heli } from '../support/pilots.ts';
import { play } from '../support/play.ts';
import { ALL_SORTS, toldIn } from '../support/twistRun.ts';

const start = (build: Build, level: LevelData) => new ExploreRun(build, level, defaultTuning(), 'me');
const quay = () => new LevelBuilder('pirate-cove', -20, 0, 'sand').road([[30, 0]]).flag('start', 0);
const finish = (b: LevelBuilder) => b.road([[b.x + 40, b.y]]).endWall(12).build();
const still = () => NO_CONTROLS;
/** Right, all the way. A helicopter keeps clear of the deck. */
const onwards = (run: ExploreRun) => ({ ...NO_CONTROLS, right: true, lift: run.car.rotor !== null && run.car.rotor.heightAboveGround() < 1.5 });

function moored(degrees: number, dress: (b: LevelBuilder, ship: ReturnType<typeof mooredShip>) => void = () => {}) {
  const b = quay();
  const ship = mooredShip(b, { id: 'ship', width: 50, degrees });
  dress(b, ship);
  return { ship, level: finish(b) };
}

describe('a tilting deck', () => {
  it.each(Object.entries(ALL_SORTS).filter(([, { body }]) => body !== 'helicopter'))('carries %s, parked, with no jolts and nobody overboard', (_name, build) => {
    const { ship, level } = moored(5);
    const run = start(build, level);
    run.car.placeAt({ x: ship.middle + 8, y: 2.2 });
    play(run, still, 3);
    let last: number | null = null;
    play(run, still, 24, () => {
      const { x, y, grounded } = run.car.pose();
      const over = y - deckHeight(ship.deck, x, run.movers.time)!;
      if (last !== null) expect(Math.abs(over - last)).toBeLessThan(0.02);
      last = over;
      expect(grounded).toBe(true);
      expect(Math.abs(x - ship.middle)).toBeLessThan(18);
      return false;
    });
    expect(run.health.value).toBe(100);
  });

  it('rolls a parked car downhill, far enough to feel', () => {
    const { ship, level } = moored(5);
    const run = start(starterFull, level);
    run.car.placeAt({ x: ship.middle, y: 1.5 });
    let [left, right] = [Infinity, -Infinity];
    play(run, still, 20, () => {
      left = Math.min(left, run.car.at().x);
      right = Math.max(right, run.car.at().x);
      return false;
    });
    expect(right - left).toBeGreaterThan(0.8);
  });

  it('keeps robots on it, and lets them fight there', () => {
    const { ship, level } = moored(6, (b, { deck }) => {
      (['rivetron', 'blockhead', 'zipbug', 'rumbleball', 'boingo', 'moltworm'] as const).forEach((kind, i) => aboard(b, deck, kind, 18 + i * 2.5));
    });
    const run = start(starterFull, level);
    run.car.placeAt({ x: ship.left + 6, y: 2 });
    const { events } = play(run, still, 20, () => {
      for (const robot of run.robots.robots) {
        const under = footingAt(ship.deck, robot.x, run.movers.time);
        if (under !== null) expect(robot.y, robot.id).toBeCloseTo(under, 1);
      }
      return false;
    });
    expect(events.some((e) => e.type === 'robotAttacked')).toBe(true);
  });

  it('is at the same tilt on every device, whenever each joined', () => {
    const { ship, level } = moored(5);
    const [early, late] = [start(starterFull, level), start(starterFull, level)];
    play(early, still, 7);
    late.keepTime(early.movers.time);
    play(early, still, 1);
    play(late, still, 1);
    expect(tiltAt(ship.deck, late.movers.time)).toBeCloseTo(tiltAt(ship.deck, early.movers.time), 6);
    for (const run of [early, late]) {
      const angles = [...bodiesOf(run)].map((body) => body.getAngle());
      expect(angles.some((angle) => Math.abs(angle - tiltAt(ship.deck, run.movers.time)) < 1e-4)).toBe(true);
    }
  });

  it('sets down a car gently when the clock jumps', () => {
    const { ship, level } = moored(6);
    const run = start(starterFull, level);
    run.car.placeAt({ x: ship.middle + 15, y: 1.5 });
    play(run, still, 2);
    run.keepTime(run.movers.time + 4);
    play(run, still, 2);
    expect(run.car.at().y).toBeGreaterThan(deckHeight(ship.deck, run.car.at().x, run.movers.time)!);
    expect(run.health.value).toBe(100);
  });
});

function* bodiesOf({ world }: ExploreRun) {
  for (let body = world.getBodyList(); body; body = body.getNext()) yield body;
}

describe('a row of ships', () => {
  const sea = () => {
    const b = quay();
    const crossing = sailAcross(b, { id: 'sea', ships: [{ width: 20, look: 'sloop', degrees: 5.5 }, { width: 20, look: 'barge', degrees: 5.5, behind: 145 }] });
    return { crossing, level: finish(b) };
  };

  it.each(Object.entries(ALL_SORTS))('lets %s across, whenever it sets out', (_name, build) => {
    const { level, crossing } = sea();
    for (const wait of [0, 3, 6]) {
      const run = start(build, level);
      play(run, still, wait);
      play(run, onwards, 60, () => run.car.at().x > crossing.beach.end || run.stuck);
      expect(run.car.at().x, `after ${wait} s`).toBeGreaterThan(crossing.beach.end);
    }
  }, 60_000);

  it('puts back whoever falls in, unharmed', () => {
    const { level, crossing } = sea();
    const run = start(starterFull, level);
    run.car.placeAt({ x: crossing.ships[0]!.right + 1.2, y: -2 });
    const { events } = play(run, still, 8);
    expect(events.filter((e) => e.type === 'splashed').length).toBe(1);
    expect(run.car.at().x).toBeCloseTo(0, 0);
    expect(run.health.value).toBe(100);
  });
});

describe('a cannon', () => {
  const armed = () => moored(4, (b, ship) => shipCannon(b, { x: ship.middle + 20, y: 5 }, ship.left + 15, ship.deck));
  const told = (run: ExploreRun, seconds: number) => toldIn(play(run, still, seconds).events);

  it('glows, fires and lands, in that order, with time to get away', () => {
    const { ship, level } = armed();
    const run = start(starterFull, level);
    run.car.placeAt({ x: ship.left + 30, y: 2 });
    const order = told(run, CANNON.every * 2).filter((what) => what.startsWith('cannon'));
    expect(order.slice(0, 4)).toEqual(['cannonFired', 'cannonLanded', 'cannonGlow', 'cannonFired']);
    expect(CANNON.warning + CANNON.flight).toBeGreaterThan(2.5);
    expect(run.health.value).toBe(100);
  });

  it('hurts whoever stays on the cross, once a shot, and never wrecks a fresh car', () => {
    const { ship, level } = armed();
    const run = start(starterFull, level);
    run.car.placeAt({ x: ship.left + 15, y: 2 });
    const { events } = play(run, still, CANNON.every - 0.5);
    expect(events.filter((e) => e.type === 'hurt').length).toBe(1);
    expect(run.health.value).toBeGreaterThan(70);
  });

  it('can be met in the air by a helicopter', () => {
    const { level } = armed();
    const [cannon] = level.pirates!.cannons;
    const ball = cannonAt(cannon!, CANNON.warning + CANNON.flight / 2, () => 0);
    if (ball.doing !== 'flying') throw new Error('it should be on its way');
    const run = start(heli, level);
    const { events } = play(run, () => NO_CONTROLS, CANNON.warning + CANNON.flight, () => {
      run.car.placeAt({ x: ball.x, y: ball.y });
      return false;
    });
    expect(events.some((e) => e.type === 'hurt')).toBe(true);
  });

  it('lands on the deck wherever the deck has got to', () => {
    const { ship, level } = armed();
    const [cannon] = level.pirates!.cannons;
    const justBefore = CANNON.warning + CANNON.flight - 0.001;
    const ball = cannonAt(cannon!, justBefore, (_, x, time) => deckHeight(ship.deck, x, time)!);
    if (ball.doing !== 'flying') throw new Error('it should be about to land');
    expect(ball.y).toBeCloseTo(deckHeight(ship.deck, ship.left + 15, justBefore)!, 1);
  });
});

describe('a barrel', () => {
  const rolling = () => moored(5, (b, { deck }) => barrel(b, deck, 20));

  it('rolls to and fro, always on the deck', () => {
    const { ship, level } = rolling();
    const [one] = level.pirates!.barrels;
    const xs: number[] = [];
    for (let time = 0; time < ship.deck.period; time += 0.1) {
      const { x, y } = barrelAt(one!, ship.deck, time);
      xs.push(x);
      expect(y - BARREL.radius).toBeCloseTo(deckHeight(ship.deck, x, time)!, 5);
      expect(x).toBeGreaterThan(endsOf(ship.deck)[0]);
    }
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(BARREL.roll * 1.9);
  });

  it('bursts on a car for a small hit, is gone a while, and comes back', () => {
    const { ship, level } = rolling();
    const run = start(starterFull, level);
    const { barrels } = run.twist as PirateCove;
    run.car.placeAt({ x: ship.left + 20, y: 1.5 });
    const { events } = play(run, still, 4, (seen) => toldIn(seen).includes('barrelBurst'));
    expect(toldIn(events)).toContain('barrelBurst');
    expect(run.health.value).toBeGreaterThanOrEqual(100 - BARREL.damage);
    expect(barrels.isGone('barrel-1')).toBe(true);
    run.car.placeAt({ x: 0, y: 1.5 });
    play(run, still, BARREL.gone + 1);
    expect(barrels.isGone('barrel-1')).toBe(false);
  });

  it('bursts when it is shot, and only once', () => {
    const { level } = rolling();
    const { twist } = start(starterFull, level);
    expect(twist!.hit!('barrel-1', 10)).toMatchObject([{ what: 'barrelShot', id: 'barrel-1' }]);
    expect(twist!.hit!('barrel-1', 10)).toEqual([]);
    expect(twist!.hit!('zipbug-1', 10)).toBeNull();
  });
});
