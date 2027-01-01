/**
 * Nowhere behind a flag is a safe place to win a fight from (Stage 120). A
 * pack chases back past its flag as far as the road goes, and whoever it
 * can't get at, it hides from.
 */
import type { World } from 'planck';
import { describe, expect, it } from 'vitest';
import { LONG_LEVELS } from '../../shared/level/registry.ts';
import type { GroundPoint } from '../../shared/level/features.ts';
import { sameStorey } from '../../shared/level/tower.ts';
import type { LevelData, LevelFight } from '../../shared/level/types.ts';
import { ExploreRun, type RunControls } from '../../shared/sim/exploreRun.ts';
import { LASER } from '../../shared/sim/laser.ts';
import { groundBelow } from '../../shared/sim/physicsWorld.ts';
import { FIGHTING, type RobotKind } from '../../shared/sim/robots/index.ts';
import { Road } from '../../shared/sim/robots/road.ts';
import { AIM_RANGE_M } from '../../shared/sim/turrets.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { starterFull } from '../support/physicsHarness.ts';
import { P1_SAW_CAR } from '../support/pilots.ts';
import { STEP } from '../support/play.ts';

const FLAG_X = 30;
const GAP: GroundPoint[][] = [[[-100, 12], [-100, 0], [10, 0], [10, -30]], [[20, -30], [20, 0], [400, 0], [400, 12]]];
const FLAT: GroundPoint[][] = [[[-100, 12], [-100, 0], [400, 0], [400, 12]]];
const LEDGE: GroundPoint[][] = [[[-100, 12], [-100, 3], [20, 3], [20, 0], [400, 0], [400, 12]]];
const HIDERS: RobotKind[] = ['zipbug', 'boingo', 'rumbleball'];
/** These go anywhere after you, over a gap as well. */
const FLYERS: RobotKind[] = ['buzzbolt', 'saucerer'];

/** A fence at 90 held by these robots, from x = 60 on, and a flag at 30. */
function road(kinds: RobotKind[], ground: GroundPoint[][]): LevelData {
  const robots = kinds.map((kind, i) => ({ id: `${kind}-${i}`, kind, x: 60 + i * 3, y: 0.3 }));
  return {
    id: 'green-hills',
    chains: ground.map((points, i) => ({ id: `ground-${i}`, points })),
    strokes: [], earth: [], caves: [], rocks: [], chests: [], caches: [], trees: [], walls: [],
    checkpoints: [{ id: 'start', x: 0, y: 0 }, { id: 'before', x: FLAG_X, y: 0 }],
    robots,
    fights: [{ id: 'fence', x: 90, y: 0, robots: robots.map((r) => r.id), back: FLAG_X }],
    gate: null,
    bounds: { left: -100, right: 400, bottom: -40 },
  };
}

const start = (level: LevelData, flag = 1) => new ExploreRun(starterFull, level, defaultTuning(), 'me', flag);

/** Parked at `x`, never wrecked, with the pack awake. Returns the damage taken. */
function park(run: ExploreRun, x: number, y: number, seconds: number, controls: Partial<RunControls> = {}, each: () => void = () => {}): number {
  run.car.placeAt({ x, y: y + 0.7 });
  let hurt = 0;
  for (let t = 0; t < seconds; t += STEP) {
    for (const event of run.step({ ...NO_CONTROLS, ...controls }, STEP)) if (event.type === 'hurt') hurt += event.amount;
    run.health.reset();
    each();
  }
  return hurt;
}
const wakeAll = (run: ExploreRun) => run.robots.hit(run.data.robots[0]!.id, 1);
const nearest = (run: ExploreRun) => Math.min(...run.robots.robots.filter((r) => r.state !== 'destroyed').map((r) => Math.abs(r.x - run.car.pose().x)));

describe('a pack and its flag', () => {
  it('robots hide out of reach of every gun', () => {
    expect(FIGHTING.hideM).toBeGreaterThan(Math.max(AIM_RANGE_M, LASER.rangeM) + 2);
  });

  it.each(['zipbug', 'buzzbolt', 'boingo', 'rumbleball', 'blockhead'] as const)('a %s gets a car standing 25 m behind the flag', (kind) => {
    const run = start(road([kind], FLAT));
    wakeAll(run);
    // A Blockhead keeps to its post, so stand where a gun can just reach it.
    const x = kind === 'blockhead' ? 60 - FIGHTING.blockheadPost - AIM_RANGE_M : FLAG_X - 25;
    expect(park(run, x, 0, 20)).toBeGreaterThan(0);
  });

  it.each(HIDERS)('a %s hides from a car over a gap, and comes back once it can get at it', (kind) => {
    const run = start(road([kind], GAP));
    wakeAll(run);
    const id = run.data.robots[0]!.id;
    park(run, 5, 0, 6);
    park(run, 5, 0, 8, {}, () => expect(nearest(run)).toBeGreaterThan(LASER.rangeM));
    // It isn't hiding from someone who came across.
    run.robots.hit(id, 1);
    expect(park(run, 45, 0, 14)).toBeGreaterThan(0);
  });

  it.each(HIDERS)('a %s hides from a car up on a ledge', (kind) => {
    const run = start(road([kind], LEDGE));
    wakeAll(run);
    park(run, 14, 3, 8);
    expect(nearest(run)).toBeGreaterThan(AIM_RANGE_M);
  });

  it.each(HIDERS)('a %s stays put while it hides: no dithering', (kind) => {
    const run = start(road([kind], GAP));
    wakeAll(run);
    park(run, 5, 0, 8);
    const from = run.robots.robots[0]!.x;
    park(run, 5, 0, 6, {}, () => expect(run.robots.robots[0]!.x).toBeCloseTo(from, 5));
  });

  it('Buzzbolts and Blockheads fight on over a gap: they can still hit', () => {
    for (const kind of ['buzzbolt', 'blockhead'] as const) {
      const run = start(road([kind], GAP));
      wakeAll(run);
      expect(park(run, kind === 'blockhead' ? 8 : -10, 0, 15), kind).toBeGreaterThan(0);
    }
  });

  it('a Buzzbolt that follows a car up a ledge flies over it, not inside the rock', () => {
    const run = start(road(['buzzbolt'], LEDGE));
    wakeAll(run);
    const hurt = park(run, 0, 3, 10);
    const buzzbolt = run.robots.robots[0]!;
    expect(Math.abs(buzzbolt.x)).toBeLessThan(5);
    expect(buzzbolt.y).toBeCloseTo(3, 1);
    expect(hurt).toBeGreaterThan(0);
  });

  it('goes for the player it can reach, not the nearer one it cannot', () => {
    const run = start(road(['zipbug'], GAP));
    wakeAll(run);
    const here = { x: 60, y: 0.7 };
    let hurt = 0;
    const friend = { id: 'friend', vx: 0, steer: 0 as const, alive: () => true, drillBox: null, hurt: () => void hurt++, heal: () => {}, shove: () => {}, hold: () => {} };
    park(run, 8, 0, 0.1);
    for (let t = 0; t < 8; t += STEP) {
      const me = { ...friend, id: 'me', x: 8, y: 0.7, hurt: () => {} };
      run.robots.step(STEP, [me, { ...friend, ...here }]);
    }
    expect(hurt).toBeGreaterThan(0);
  });

  it('is at home and asleep when you come back at the flag', () => {
    const run = start(road(['zipbug', 'boingo', 'rumbleball', 'buzzbolt'], FLAT));
    wakeAll(run);
    park(run, -10, 0, 6);
    expect(nearest(run)).toBeLessThan(15);
    run.backToCheckpoint();
    for (const robot of run.robots.robots) expect(robot).toMatchObject({ x: robot.homeX, state: 'asleep' });
  });
});

describe.each(LONG_LEVELS.map((level) => [level.id, level] as const))('behind the flags of %s', (_id, level) => {
  /** Where a car can stand to shoot from behind this flag: just behind it, and further back. */
  function spots(world: World, fight: LevelFight): { x: number; y: number }[] {
    return [4, 14, 24].flatMap((behind) => {
      const x = fight.back - behind + 0.01;
      // In the Mothership, from under the ceiling.
      const y = groundBelow(world, x, fight.y + (level.upsideDowns ? 6 : 9), 24);
      return y === null || !sameStorey(level.tower, y, fight.y) || x < level.bounds.left + 3 ? [] : [{ x, y }];
    });
  }

  it('a pack gets whoever it can reach, and hides from whoever it cannot', () => {
    for (const fight of level.fights ?? []) {
      const alone = { ...level, robots: level.robots.filter((r) => fight.robots.includes(r.id)), fights: [fight] };
      const { world } = new ExploreRun(P1_SAW_CAR, alone, defaultTuning(), 'me');
      const back = new Road(world, fight, level.lava).left;
      for (const spot of spots(world, fight)) {
        const run = new ExploreRun(P1_SAW_CAR, alone, defaultTuning(), 'me');
        const pack = run.robots.robots;
        run.robots.hit(pack[0]!.id, 1);
        // One step first: robots' health depends on how many are playing.
        run.step(NO_CONTROLS, STEP);
        // Whoever flies never hides.
        const health = () => pack.filter((r) => !FLYERS.includes(r.kind)).reduce((sum, r) => sum + r.health, 0);
        const whole = health();
        const hurt = park(run, spot.x, spot.y, 20, { fire: true });
        const where = `${fight.id}, from ${Math.round(fight.back - spot.x)} m behind the flag`;
        if (spot.x < back) expect(whole - health(), `robots shot in safety at ${where}`).toBeLessThanOrEqual(whole * 0.1);
        else if (pack.every((r) => r.state === 'destroyed')) expect(hurt, `an easy win at ${where}`).toBeGreaterThan(0);
        for (const robot of pack.filter((r) => r.state !== 'destroyed' && !FLYERS.includes(r.kind))) {
          expect(robot.x, `${robot.id} at ${where}`).toBeGreaterThan(Math.min(fight.back, back) - 0.01);
          expect(robot.x, `${robot.id} at ${where}`).toBeLessThan(fight.x);
        }
      }
    }
  }, 120_000);
});
