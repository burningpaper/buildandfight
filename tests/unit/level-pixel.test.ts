/**
 * Pixel Planet (level 19), checked without a screen: spring blocks that get
 * every kind of vehicle from platform to platform and up to the boxes, and
 * what the boxes do. The twist is tried on a test track, the level as it is.
 */
import { describe, expect, it } from 'vitest';
import { twistWords } from '../../client/src/game/twistWords/index.ts';
import type { Build } from '../../shared/build.ts';
import { LevelBuilder } from '../../shared/level/builder.ts';
import { hops, noPixels, springInTheRoad, type Boxes, type Power } from '../../shared/level/sections/pixels.ts';
import { flat } from '../../shared/level/sections/sweets.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { PIXEL_PLACES, PIXEL_PLANET } from '../../shared/level/world2/pixelPlanet.ts';
import { MAX_HEALTH } from '../../shared/sim/health.ts';
import { ExploreRun, type ExploreEvent, type RunControls } from '../../shared/sim/exploreRun.ts';
import { PixelPlanet, POWERS } from '../../shared/sim/twists/pixelPlanet.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { bare, starterFull } from '../support/physicsHarness.ts';
import { heli, walker } from '../support/pilots.ts';
import { STEP, play } from '../support/play.ts';
import { ALL_SORTS, runWithTwist, toldIn } from '../support/twistRun.ts';

const SORTS = Object.entries(ALL_SORTS);
const DRIVERS = SORTS.filter(([, build]) => build.body !== 'helicopter');
const FLYERS = SORTS.filter(([, build]) => build.body === 'helicopter');

const still = (): RunControls => NO_CONTROLS;
const right = (): RunControls => ({ ...NO_CONTROLS, right: true });
const count = (events: readonly ExploreEvent[], type: ExploreEvent['type']) => events.filter((e) => e.type === type).length;
const tilt = (run: ExploreRun) => (Math.abs(run.car.lean()) * 180) / Math.PI;
const twistIn = (run: ExploreRun) => run.twist as PixelPlanet;

function track(lay: (b: LevelBuilder, pixels: ReturnType<typeof noPixels>) => void): LevelData {
  const b = new LevelBuilder('pixel-planet', -12, 0, 'grass');
  const pixels = noPixels();
  flat(b, 34);
  b.flag('start', 0);
  lay(b, pixels);
  flat(b, 40);
  b.finish(5);
  return { ...b.build(), pixels };
}
const startOn = (build: Build, level: LevelData) => runWithTwist(build, level, new PixelPlanet(level.pixels!));

/** One spring in the road, at x = 22. */
const withSpring = (boxes: Boxes) => track((b, pixels) => springInTheRoad(b, pixels, 'one', boxes));

const UP_AND_DOWN = track((b, pixels) => {
  hops(b, pixels, {
    id: 'track',
    hops: [
      { gap: 4, width: 10, step: 0, ahead: 'coins' },
      { gap: 4, width: 10, step: 2.4, ahead: 'heart' },
      { gap: 7, width: 10, step: -3, ahead: 'bolt' },
      { gap: 5, width: 10, step: 1.2 },
    ],
    last: { gap: 5, step: 1.2, ahead: 'star' },
  });
});

describe('hopping from platform to platform', () => {
  it.each(DRIVERS)('%s that keeps going gets across, never tips, and bumps every box on the way', (_name, build) => {
    const run = startOn(build, UP_AND_DOWN);
    let steepest = 0;
    const { events } = play(run, (r) => {
      steepest = Math.max(steepest, tilt(r));
      return right();
    }, 60);
    expect(run.finished).toBe(true);
    expect(count(events, 'dropped')).toBe(0);
    expect(steepest).toBeLessThan(45);
    expect(toldIn(events).filter((what) => ['coins', 'heart', 'bolt', 'star'].includes(what))).toHaveLength(4);
  });

  it.each(DRIVERS)('%s can stop on every platform, and go on', (_name, build) => {
    const run = startOn(build, UP_AND_DOWN);
    // Two seconds of driving, two of nothing held, over and over.
    let steps = 0;
    const { events } = play(run, () => (steps++ % 240 < 120 ? right() : still()), 90);
    expect(run.finished).toBe(true);
    expect(count(events, 'dropped')).toBe(0);
  });

  it.each(FLYERS)('%s flies over, and up into the boxes', (_name, build) => {
    const run = startOn(build, UP_AND_DOWN);
    const { events } = play(run, () => ({ ...right(), lift: true }), 60);
    expect(run.finished).toBe(true);
    expect(count(events, 'dropped')).toBe(0);
    expect(toldIn(events)).toContain('coins');
  });

  it('puts whoever misses back at the flag, unharmed', () => {
    const run = startOn(starterFull, UP_AND_DOWN);
    const pit = UP_AND_DOWN.pixels!.pits[0]!;
    run.health.hurt(20);
    run.car.placeAt({ x: pit.from + 2, y: 0 });
    const { events } = play(run, still, 5, (seen) => count(seen, 'respawned') > 0);
    expect(count(events, 'dropped')).toBe(1);
    expect(count(events, 'wrecked')).toBe(0);
    expect(run.health.value).toBe(MAX_HEALTH);
    expect(run.car.at().x).toBeCloseTo(0, 0);
  });
});

describe('a spring in the road', () => {
  const level = withSpring({ above: 'star' });
  const spring = level.pixels!.springs[0]!;
  const parked = (build: Build) => {
    const run = startOn(build, level);
    run.car.placeAt({ x: (spring.from + spring.to) / 2, y: spring.y + 1.3 });
    return run;
  };

  it.each(DRIVERS)('throws %s up into the box once, and then lets it stand there until it goes on', (_name, build) => {
    const run = parked(build);
    const { events } = play(run, still, 6);
    expect(toldIn(events).filter((what) => what === 'spring')).toHaveLength(1);
    expect(toldIn(events)).toContain('star');
    expect(run.car.at().x).toBeGreaterThan(spring.from);
    expect(run.car.at().x).toBeLessThan(spring.to);
    play(run, right, 3);
    expect(run.car.at().x).toBeGreaterThan(spring.to + 5);
  });

  it('throws whoever steers back the way they came', () => {
    const run = parked(starterFull);
    play(run, () => ({ ...NO_CONTROLS, left: true }), 1.5);
    expect(run.car.at().x).toBeLessThan(spring.from - 4);
  });
});

describe('a box', () => {
  /** Under a box with this in it, as it's bumped. */
  function bumped(power: Power, build: Build = starterFull) {
    const level = withSpring({ above: power });
    const run = startOn(build, level);
    const { above } = level.pixels!.springs[0]!;
    const box = level.pixels!.boxes.find(({ id }) => id === above)!;
    const bump = () => {
      run.car.placeAt({ x: box.x, y: box.y - 1 });
      return toldIn(run.step(NO_CONTROLS, STEP));
    };
    return { run, box, bump };
  }

  it.each(SORTS)('hangs too high for %s to touch from the road', (_name, build) => {
    const { run, box } = bumped('star', build);
    run.car.placeAt({ x: box.x, y: box.y - 4.7 + 1.3 });
    run.car.throwUp = () => {};
    const { events } = play(run, still, 2);
    expect(toldIn(events)).not.toContain('star');
  });

  it('can be used once, and is back when you are', () => {
    const { run, bump } = bumped('coins');
    expect(bump()).toContain('coins');
    expect(bump()).not.toContain('coins');
    run.backToCheckpoint();
    expect(bump()).toContain('coins');
  });

  it('mends you with a heart', () => {
    const { run, bump } = bumped('heart');
    run.health.hurt(50);
    bump();
    expect(run.health.value).toBeCloseTo(MAX_HEALTH - 50 + POWERS.heartMends);
  });

  it('keeps you safe for a few seconds with a star', () => {
    const { run, bump } = bumped('star');
    const blow = { amount: 20, from: { x: 30, y: 1 }, shieldBlocks: false };
    bump();
    run.hurt(blow);
    expect(run.health.value).toBe(MAX_HEALTH);
    expect(run.asSeen().twist![1]).toBeGreaterThan(0.9);
    play(run, still, POWERS.starSeconds);
    run.hurt(blow);
    expect(run.health.value).toBeLessThan(MAX_HEALTH);
    expect(run.asSeen().twist).toEqual([]);
  });

  it('hurries your guns with a bolt, for a few seconds', () => {
    const shots = (seconds: number, quick: boolean) => {
      const { run, bump } = bumped('bolt');
      if (quick) bump();
      run.car.placeAt({ x: 5, y: 1.3 });
      return count(play(run, () => ({ ...NO_CONTROLS, fire: true }), seconds).events, 'fired');
    };
    expect(shots(POWERS.boltSeconds, true)).toBeGreaterThanOrEqual(shots(POWERS.boltSeconds, false) * 1.8);
    expect(shots(17, true) - shots(5, true)).toBeLessThanOrEqual(shots(12, false) + 1);
  });

  it('has a heart in it instead of a bolt for a vehicle with no guns', () => {
    const { run, bump } = bumped('bolt', bare);
    run.health.hurt(50);
    expect(bump()).toContain('heart');
    expect(run.health.value).toBeGreaterThan(MAX_HEALTH - 50);
  });

  it('is there for a friend after I have used mine', () => {
    const mine = bumped('star');
    const friends = bumped('star', walker);
    mine.bump();
    expect(twistIn(mine.run).used.size).toBe(1);
    expect(friends.bump()).toContain('star');
  });
});

it('says what is coming before you get there', () => {
  const { events } = play(startOn(heli, UP_AND_DOWN), () => ({ ...right(), lift: true }), 20);
  expect(toldIn(events)).toEqual(expect.arrayContaining(['boxAhead', 'pitAhead']));
});

describe('Pixel Planet', () => {
  const QUIET: LevelData = { ...PIXEL_PLANET!, robots: [], fights: undefined };
  const startAt = (build: Build, flag = 0) => new ExploreRun(build, QUIET, defaultTuning(), 'me', flag);
  /** Holds right, and a helicopter skims along low enough to touch the chest. */
  const onwards = (run: ExploreRun): RunControls => {
    const low = run.car.rotor !== null && run.car.rotor.heightAboveGround() < 1.8;
    return { ...right(), lift: low, down: !low };
  };

  it.each(SORTS)('lets %s that keeps going reach the gate and the chest, without tipping or falling', (_name, build) => {
    const run = startAt(build);
    let steepest = 0;
    const { events } = play(run, (r) => {
      steepest = Math.max(steepest, tilt(r));
      return onwards(r);
    }, 240);
    expect(run.finished).toBe(true);
    expect(count(events, 'dropped')).toBe(0);
    expect(count(events, 'chestTouched')).toBe(1);
    expect(steepest).toBeLessThan(50);
  });

  it.each(SORTS)('gets %s from a standstill at any flag to the next', (_name, build) => {
    for (let flag = 0; flag < QUIET.checkpoints.length - 1; flag++) {
      const { events } = play(startAt(build, flag), onwards, 40, (seen) => count(seen, 'checkpoint') > 0);
      expect(count(events, 'checkpoint'), QUIET.checkpoints[flag]!.id).toBe(1);
      expect(count(events, 'dropped'), QUIET.checkpoints[flag]!.id).toBe(0);
    }
  });

  it('puts the chest about two thirds along, on top of the tower', () => {
    const { chest } = PIXEL_PLACES;
    const share = chest.x / QUIET.gate!.x;
    expect(share).toBeGreaterThan(0.55);
    expect(share).toBeLessThan(0.75);
    expect(QUIET.chests[0]!.part).toBe('rewind');
    expect(chest.y).toBeGreaterThan(QUIET.pixels!.platforms.at(-1)!.y + 4);
  });

  it('has every kind of box, and about half its robots are flyers', () => {
    expect(new Set(QUIET.pixels!.boxes.map(({ power }) => power))).toEqual(new Set(['coins', 'heart', 'bolt', 'star']));
    const flyers = PIXEL_PLANET!.robots.filter(({ kind }) => kind === 'saucerer' || kind === 'buzzbolt').length;
    expect(flyers / PIXEL_PLANET!.robots.length).toBeGreaterThan(0.45);
  });

  it('has a box over the ramp for whoever is quick, and not for whoever is slow', () => {
    const jump = PIXEL_PLACES.jump.lip[0];
    const gotIt = (from: number) => {
      const run = startAt(starterFull);
      run.car.placeAt({ x: from, y: 8 });
      return toldIn(play(run, right, 12, () => run.car.at().x > jump + 12).events).includes('bolt');
    };
    expect(gotIt(jump - 40)).toBe(true);
    expect(gotIt(jump - 9)).toBe(false);
  });
});

it('has something to say or a sound for everything it tells', () => {
  const words = twistWords('pixel-planet');
  for (const what of ['boxAhead', 'pitAhead', 'spring', 'heart', 'bolt', 'star', 'coins']) expect(words[what], what).toBeDefined();
});
