/**
 * The propeller, Deep Sea's prize. Out of the water it slows a fall and does
 * nothing else, so no level can be skipped with it. Under water it swims.
 */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { CLOUD_ISLANDS, CLOUDS } from '../../shared/level/cloudIslands.ts';
import { DEEP_SEA, SEA_PHYSICS } from '../../shared/level/deepSea.ts';
import { VOLCANO } from '../../shared/level/dinoVolcano.ts';
import { GREEN_HILLS, HILLS, flagIndex, spawnAt } from '../../shared/level/greenHills.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { canFit, switchBody } from '../../shared/rules/build.ts';
import { ExploreRun, type ExploreEvent } from '../../shared/sim/exploreRun.ts';
import { PROPELLER } from '../../shared/sim/propeller.ts';
import { NO_CONTROLS, type Controls } from '../../shared/sim/vehicle.ts';
import { defaultTuning, type Tuning } from '../../shared/tuning.ts';
import { bare, flatGround, makeLevelRig, makeRig, starterFull, type Point } from '../support/physicsHarness.ts';
import { walker } from '../support/pilots.ts';
import { STEP } from '../support/play.ts';

const onTop = (build: Build): Build => ({ ...build, parts: { ...build.parts, cabinRoof: 'propeller' } });
const car = onTop(bare);
const legs = onTop(walker);
const two: Build = { ...car, parts: { ...car.parts, bonnet: 'propeller', rearDeck: 'propeller' } };
const noBooster: Build = { ...starterFull, parts: { middle: 'cabin', cabinRoof: 'cannon', rearDeck: 'engine', nose: 'armour', rearAxle: 'wheel', frontAxle: 'wheel' } };
const water: Tuning = { ...defaultTuning(), ...SEA_PHYSICS };

/** Falls from `height`: how fast it's going at the end, and how high it ever got. */
function fall(build: Build, height: number, controls: Partial<Controls>, tuning = defaultTuning()) {
  const rig = makeRig(build, flatGround(), { x: 0, y: height }, tuning);
  let fastest = 0;
  let highest = 0;
  rig.run(12, controls, () => {
    const { y, vy } = rig.car.pose();
    fastest = Math.max(fastest, -vy);
    highest = Math.max(highest, y);
    return y < 1.3;
  });
  return { fastest, highest, landedAt: -rig.car.pose().vy, x: rig.car.pose().x };
}

describe('fitting a propeller', () => {
  it('goes on top of a car or a walker, never on a helicopter', () => {
    expect(canFit('propeller', 'cabinRoof', bare)).toBe(true);
    expect(canFit('propeller', 'cabinRoof', walker)).toBe(true);
    expect(canFit('propeller', 'cabinRoof', switchBody(starterFull, 'helicopter'))).toBe(false);
  });
});

describe('out of the water', () => {
  it.each([['a car', car], ['a walker', legs]])('sets %s down gently', (_name, build) => {
    expect(fall(build, 25, {}).landedAt).toBeGreaterThan(15);
    const held = fall(build, 25, { lift: true });
    expect(held.landedAt).toBeLessThan(PROPELLER.fallSpeed + 0.5);
    expect(held.highest).toBeLessThanOrEqual(25);
  });

  it('catches a car half way through a fall without throwing it up', () => {
    const rig = makeRig(car, flatGround(), { x: 0, y: 40 });
    rig.run(1.2);
    const { y } = rig.car.pose();
    rig.run(4, { lift: true }, () => expect(rig.car.pose().y).toBeLessThanOrEqual(y));
  });

  it('is no stronger with more of them', () => {
    expect(fall(two, 25, { lift: true }).landedAt).toBeCloseTo(fall(car, 25, { lift: true }).landedAt, 0);
  });

  it('never lifts a car off the ground, on the moon either', () => {
    for (const tuning of [defaultTuning(), { ...defaultTuning(), gravity: 3.5 }]) {
      const rig = makeRig(car, flatGround(), undefined, tuning);
      rig.run(2);
      const rest = rig.car.pose().y;
      rig.run(5, { lift: true, right: true }, () => expect(rig.car.pose().y).toBeLessThan(rest + 0.1));
    }
  });

  it('does nothing without one, and nothing until it is held', () => {
    expect(fall(bare, 10, { lift: true })).toEqual(fall(bare, 10, {}));
    expect(makeRig(bare, flatGround()).car.propeller).toBeNull();
  });

  /** Drives at a booster gap with no booster: how far below the road it was when it got to the far side. */
  function heightAcross(gap: (typeof HILLS.gaps)[number], build: Build): number {
    const flag = [...GREEN_HILLS.checkpoints].reverse().find((c) => c.x < gap.runUpStart + 2)!;
    const rig = makeLevelRig(build, GREEN_HILLS, spawnAt(GREEN_HILLS, flagIndex(GREEN_HILLS, flag.id)));
    let height = Infinity;
    rig.run(40, { right: true, lift: true }, () => {
      const { x, y } = rig.car.pose();
      if (Math.abs(x - gap.farX) < 0.5) height = Math.min(height, y - flag.y);
      return x > gap.farX + 1;
    });
    return height;
  }

  it.each(HILLS.gaps)("doesn't carry a car over the booster gap at $lip", (gap) => {
    const without = heightAcross(gap, noBooster);
    expect(without).toBeLessThan(Infinity);
    expect(heightAcross(gap, onTop(noBooster))).toBeLessThan(without + 1);
  });

  /** Drives a level with nobody in it, holding right and Float. */
  function float(level: LevelData, build: Build, from: { x: number; y: number }, seconds: number): { events: ExploreEvent[]; run: ExploreRun } {
    const run = new ExploreRun(build, { ...level, robots: [], fights: undefined }, defaultTuning(), 'me');
    run.car.placeAt(from);
    const events: ExploreEvent[] = [];
    for (let t = 0; t < seconds; t += STEP) events.push(...run.step({ ...NO_CONTROLS, right: true, lift: true }, STEP));
    return { events, run };
  }

  it("doesn't carry a car from one of Cloud Islands' islands to the next without the wind", () => {
    for (const { lip, lipY, farLip } of CLOUDS.crossings) {
      if (farLip - lip < 8) continue;
      const { events } = float({ ...CLOUD_ISLANDS, gusts: [] }, car, { x: lip - 9, y: lipY + 1 }, 8);
      expect(events.some((e) => e.type === 'fell'), `gap at ${lip}`).toBe(true);
    }
  });

  it('glides under three metres along for each metre down, so a valley as wide as the volcano\'s is still a valley', () => {
    const cliff: Point[] = [[-90, 0], [20, 0], [20, -10], [200, -10]];
    const rig = makeRig(onTop(starterFull), cliff, { x: -80, y: 1.2 });
    rig.run(1);
    rig.run(30, { right: true, lift: true }, () => rig.car.pose().y < -8.6);
    expect(rig.car.pose().x - 20).toBeLessThan(30);
    expect(VOLCANO.great.farRim - VOLCANO.great.rim).toBeGreaterThan(30);
  });
});

describe('under water', () => {
  it.each([['a car', car], ['a walker', legs], ['a car with three', two]])('swims %s up, to a height it never passes', (_name, build) => {
    const rig = makeRig(build, flatGround(), undefined, water);
    rig.run(2);
    const rest = rig.car.pose().y;
    let highest = 0;
    rig.run(8, { lift: true, right: true }, () => void (highest = Math.max(highest, rig.car.pose().y - rest)));
    expect(rig.car.pose().y - rest).toBeGreaterThan(PROPELLER.ceilingM - 1);
    expect(highest).toBeLessThan(PROPELLER.ceilingM + 0.5);
    expect(rig.car.pose().x).toBeGreaterThan(20);
    expect(Math.abs(rig.car.pose().angle)).toBeLessThan(0.35);
  });

  it('is no faster along than driving', () => {
    const along = (controls: Partial<Controls>) => {
      const rig = makeRig(car, flatGround(), undefined, water);
      rig.run(15, controls);
      return rig.car.pose().x;
    };
    expect(along({ right: true, lift: true })).toBeLessThan(along({ right: true }) * 1.15);
  });

  it('comes down gently past a cliff, not in mid water', () => {
    const cliff: Point[] = [[-50, 0], [20, 0], [20, -12], [300, -12]];
    const rig = makeRig(car, cliff, { x: 0, y: 1.2 }, water);
    rig.run(20, { right: true, lift: true });
    expect(rig.car.pose().y).toBeLessThan(-12 + PROPELLER.ceilingM + 1.5);
  });

  it("doesn't pass a shut fence", () => {
    const fence = DEEP_SEA.fights![0]!;
    const run = new ExploreRun(car, DEEP_SEA, defaultTuning(), 'me');
    run.car.placeAt({ x: fence.x - 12, y: DEEP_SEA.checkpoints.find((c) => c.id === 'first-bubbles')!.y + 1 });
    for (let t = 0; t < 10; t += STEP) run.step({ ...NO_CONTROLS, right: true, lift: true }, STEP);
    expect(run.car.pose().x).toBeLessThan(fence.x);
  });

  it('says it is spinning, for the other player to see, and robots know how high it is', () => {
    const run = new ExploreRun(car, { ...DEEP_SEA, robots: [], fights: undefined }, defaultTuning(), 'me');
    for (let t = 0; t < 3; t += STEP) run.step(NO_CONTROLS, STEP);
    expect(run.car.pose().lifting).toBe(false);
    expect(run.asSeen().height).toBeLessThan(0.3);
    for (let t = 0; t < 4; t += STEP) run.step({ ...NO_CONTROLS, lift: true }, STEP);
    expect(run.car.pose().lifting).toBe(true);
    expect(run.asSeen().height).toBeGreaterThan(3);
  });
});
