/**
 * Moon Base (LEVELS.md, level 10), checked without a screen: low gravity, the
 * craters, and the hover pads beside the rocket.
 */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { levelInfo } from '../../shared/level/levels.ts';
import { MOON, MOON_BASE } from '../../shared/level/moonBase.ts';
import { isBuilt } from '../../shared/level/registry.ts';
import { WIDEST_CRATER_M } from '../../shared/level/sections/moon.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { nextLevel } from '../../shared/rules/levels.ts';
import { ExploreRun } from '../../shared/sim/exploreRun.ts';
import { ROBOTS, RobotSquad, BOINGO } from '../../shared/sim/robots/index.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { bare, starterFull } from '../support/physicsHarness.ts';
import { STEP } from '../support/play.ts';

const QUIET: LevelData = { ...MOON_BASE, robots: [], hazards: undefined };

describe('the shape of Moon Base', () => {
  it('is on the map as level 10, built, and opened by Cloud Islands', () => {
    expect(levelInfo('moon-base').number).toBe(10);
    expect(isBuilt('moon-base')).toBe(true);
    expect(nextLevel('cloud-islands')).toBe('moon-base');
  });

  it('has craters up to 25 m wide, wider only where you jump off higher ground, and one giant', () => {
    expect(MOON.craters.length).toBeGreaterThanOrEqual(8);
    for (const c of MOON.craters) if (c.farX - c.lipX > WIDEST_CRATER_M + 0.01) expect(c.lipY - c.farY).toBeGreaterThan(5);
    expect(MOON.giant.farX - MOON.giant.lipX).toBeGreaterThan(30);
    expect(MOON.giant.lipY - MOON.giant.farY).toBeGreaterThan(6);
  });

  it('keeps the hover pads across the giant crater, beside the rocket', () => {
    expect(MOON_BASE.chests).toEqual([expect.objectContaining({ id: 'beside-the-rocket', part: 'hover' })]);
    const chest = MOON_BASE.chests[0]!;
    const rocket = MOON_BASE.scenery!.find((s) => s.kind === 'rocket')!;
    expect(chest.x).toBeGreaterThan(MOON.giant.farX);
    expect(Math.abs(rocket.x - chest.x)).toBeLessThan(8);
  });
});

describe('gravity on the moon', () => {
  it('is a third of the usual, and leaves every other level alone', () => {
    const tuning = defaultTuning();
    expect(new ExploreRun(bare, MOON_BASE, tuning, 'me').tuning.gravity).toBe(3.5);
    expect(tuning.gravity).toBe(10);
  });

  it('slows shells and leaping robots too', () => {
    const run = new ExploreRun(starterFull, QUIET, defaultTuning(), 'me');
    for (let t = 0; t < 1; t += STEP) run.step({ ...NO_CONTROLS, fire: true }, STEP);
    const shell = run.shells.at(-1)!;
    const before = shell.vy;
    run.step(NO_CONTROLS, STEP);
    expect((before - shell.vy) / STEP).toBeCloseTo(4 * 0.35, 1);

    const leapSeconds = (share: number) => {
      const squad = new RobotSquad(run.world, [{ id: 'b', kind: 'boingo', x: 5, y: 0.5 }], share);
      const prey = { id: 'me', x: 3, y: 0.7, vx: 0, steer: 0, drillBox: null, alive: () => true, hurt() {}, heal() {}, shove() {}, hold() {} } as const;
      let inAir = 0;
      for (let t = 0; t < 8 && !(inAir && squad.robots[0]!.state === 'stunned'); t += STEP) {
        squad.step(STEP, [prey as never]);
        if (squad.robots[0]!.state === 'busy') inAir += STEP;
      }
      return inAir;
    };
    expect(leapSeconds(1)).toBeCloseTo(BOINGO.airSeconds, 1);
    expect(leapSeconds(0.35)).toBeCloseTo(BOINGO.airSeconds / Math.sqrt(0.35), 1);
    expect(ROBOTS.boingo.health).toBeGreaterThan(0);
  });
});

/** Drives the empty moon flat out. Notes each crater cleared in the air, how the car lands, and the time to the gate. */
function cross(build: Build, boost: boolean) {
  const run = new ExploreRun(build, QUIET, defaultTuning(), 'me');
  const lowest = MOON.craters.map(() => Infinity);
  let worstLanding = 0;
  let wasAirborne = 0;
  let t = 0;
  for (; t < 240 && !run.finished; t += STEP) {
    const { x, y, angle, grounded } = run.car.pose();
    MOON.craters.forEach((c, i) => {
      if (x > c.lipX && x < c.farX) lowest[i] = Math.min(lowest[i]!, y - c.farY);
    });
    if (grounded && wasAirborne > 0.8) worstLanding = Math.max(worstLanding, Math.abs(angle));
    wasAirborne = grounded ? 0 : wasAirborne + STEP;
    const nearRim = MOON.craters.some((c) => x > c.start - 4 && x < c.lipX + 2);
    run.step({ ...NO_CONTROLS, right: true, boost: boost && nearRim }, STEP);
  }
  return { t, finished: run.finished, lowest, worstLanding: (worstLanding * 180) / Math.PI, chest: run.isChestOpen('beside-the-rocket') };
}

describe('driving Moon Base', () => {
  it.each([
    ['the starter build', starterFull],
    ['a bare car', bare],
  ])('%s sails over every crater without a booster', (_name, build) => {
    const { finished, lowest } = cross(build, false);
    expect(finished).toBe(true);
    lowest.forEach((low, i) => expect(low, `crater ${i + 1}`).toBeGreaterThan(0));
  });

  it.each([
    ['the starter build', starterFull],
    ['a bare car', bare],
  ])('%s clears the next crater from a standing start at a fence', (_name, build) => {
    for (const fight of MOON_BASE.fights!) {
      const next = MOON.craters.find((c) => c.lipX > fight.x);
      if (!next) continue;
      const run = new ExploreRun(build, { ...QUIET, fights: undefined }, defaultTuning(), 'me');
      run.car.placeAt({ x: fight.x - 2.5, y: fight.y + 1.2 });
      for (let t = 0; t < 1.5; t += STEP) run.step(NO_CONTROLS, STEP);
      let lowest = Infinity;
      for (let t = 0; t < 30 && run.car.pose().x < next.farX; t += STEP) {
        run.step({ ...NO_CONTROLS, right: true }, STEP);
        const { x, y } = run.car.pose();
        if (x > next.lipX) lowest = Math.min(lowest, y - next.farY);
      }
      expect(run.car.pose().x, fight.id).toBeGreaterThan(next.farX);
      expect(lowest, fight.id).toBeGreaterThan(0);
    }
  });

  it('lands boosted jumps on its wheels', () => {
    const { finished, worstLanding } = cross(starterFull, true);
    expect(finished).toBe(true);
    expect(worstLanding).toBeLessThan(35);
  });

  it('a car that rolls into any crater can drive out', () => {
    for (const [i, c] of MOON.craters.entries()) {
      const flag = { id: 'in', x: (c.floorStart + c.floorEnd) / 2, y: c.floorY };
      const run = new ExploreRun(bare, { ...QUIET, checkpoints: [flag] }, defaultTuning(), 'me');
      for (let t = 0; t < 15 && run.car.pose().x < c.farX + 5; t += STEP) run.step({ ...NO_CONTROLS, right: true }, STEP);
      expect(run.car.pose().x, `crater ${i + 1}`).toBeGreaterThan(c.farX + 4);
    }
  });

  it('opens the hover pads on the way past', () => {
    expect(cross(starterFull, false).chest).toBe(true);
  });
});
