/**
 * Cloud Islands (level 9), checked without a screen: islands with a gust over
 * every gap, falling into the clouds, chests in the sky, and both a car and a
 * helicopter getting to the gate.
 */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { CLOUD_ISLANDS, CLOUDS } from '../../shared/level/cloudIslands.ts';
import { levelInfo } from '../../shared/level/levels.ts';
import type { LevelData, LevelGust } from '../../shared/level/types.ts';
import { switchBody } from '../../shared/rules/build.ts';
import { ExploreRun, type ExploreEvent, type RunControls } from '../../shared/sim/exploreRun.ts';
import { GUST, Gusts, pathAt } from '../../shared/sim/gusts.ts';
import { groundBelow } from '../../shared/sim/physicsWorld.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { bare, starterFull } from '../support/physicsHarness.ts';
import { STEP } from '../support/play.ts';
import { fly } from '../support/pilots.ts';

const QUIET: LevelData = { ...CLOUD_ISLANDS, robots: [] };
const heli = switchBody(starterFull, 'helicopter');
const right = (): RunControls => ({ ...NO_CONTROLS, right: true, fire: true });

function drive(run: ExploreRun, controls: (run: ExploreRun) => RunControls, seconds: number, until: (run: ExploreRun) => boolean = () => false) {
  const events: ExploreEvent[] = [];
  for (let t = 0; t < seconds && !run.finished && !until(run); t += STEP) {
    if (run.stuck) run.backToCheckpoint();
    events.push(...run.step(controls(run), STEP));
  }
  return events;
}

const count = (events: ExploreEvent[], type: ExploreEvent['type']) => events.filter((e) => e.type === type).length;

/** A run with the car already standing somewhere. */
function startAt(build: Build, x: number, y: number, level = QUIET): ExploreRun {
  const run = new ExploreRun(build, level, defaultTuning(), 'me');
  run.car.placeAt({ x, y });
  return run;
}

describe('the shape of Cloud Islands', () => {
  it('promises what its chest holds', () => {
    expect(levelInfo('cloud-islands').prize).toBe('Turbo rotor');
    expect(CLOUD_ISLANDS.chests.map((c) => c.part)).toContain('turbo');
  });

  it('is islands: nothing under any gap, and a gust over every one', () => {
    const run = new ExploreRun(bare, QUIET, defaultTuning(), 'me');
    expect(CLOUDS.crossings.length).toBeGreaterThanOrEqual(8);
    for (const { id, lip, farLip, lipY } of CLOUDS.crossings) {
      for (let x = lip + 0.5; x < farLip; x += 1) expect(groundBelow(run.world, x, lipY + 5, 60), `${id} at ${x}`).toBeNull();
      const gust = CLOUD_ISLANDS.gusts!.find((g) => g.id === id)!;
      expect(gust.path[0]![0]).toBeLessThan(lip);
      expect(gust.path[gust.path.length - 1]![0]).toBeGreaterThan(farLip);
    }
  });

  it('has a chest any car can drive to, near the start, and at least three in the sky', () => {
    const ground = CLOUD_ISLANDS.chests.filter((c) => !c.sky);
    expect(ground.map((c) => c.id)).toEqual(['first-island']);
    expect(CLOUD_ISLANDS.chests.filter((c) => c.sky).length).toBeGreaterThanOrEqual(3);
  });
});

describe('the fights', () => {
  it('are each on one island, with room behind the flag to back away', () => {
    for (const fight of CLOUD_ISLANDS.fights!) {
      const before = CLOUDS.crossings.filter((c) => c.farLip < fight.back).at(-1);
      const after = CLOUDS.crossings.find((c) => c.lip > fight.back)!;
      if (before) expect(fight.back - before.farLip, fight.id).toBeGreaterThan(15);
      expect(after.lip - fight.x, fight.id).toBeGreaterThan(10);
    }
  });
});

describe('gusts', () => {
  const steady: LevelGust = { id: 'steady', path: [[0, 1], [10, 5], [20, 1]] };
  const puffing: LevelGust = { ...steady, id: 'puffing', puffs: { blow: 2, rest: 1 } };

  it('follow their path, and only blow near it', () => {
    expect(pathAt(steady, 5)).toEqual({ height: 3, slope: 0.4 });
    const gusts = new Gusts([steady]);
    expect(gusts.step(STEP, 5, 3)).toEqual({ vx: GUST.speed, vy: GUST.speed * 0.4 });
    expect(gusts.step(STEP, -1, 1)).toBeNull();
    expect(gusts.step(STEP, 5, 3 - GUST.reachBelow - 0.1)).toBeNull();
  });

  it('that puff leave you alone while resting, but never drop you half way', () => {
    const resting = new Gusts([puffing]);
    resting.step(2.5, -5, 0);
    expect(resting.step(STEP, 1, 1)).toBeNull();
    const caught = new Gusts([puffing]);
    expect(caught.step(1.9, 1, 1)).not.toBeNull();
    expect(caught.step(0.5, 5, 3)).not.toBeNull();
  });

  it.each(CLOUDS.crossings.filter((c) => !CLOUD_ISLANDS.gusts!.find((g) => g.id === c.id)!.puffs))(
    'carry a car that only rolls to the edge over $id',
    ({ lip, lipY, farLip, farY }) => {
      const run = startAt(bare, lip - 5, lipY + 1);
      const events = drive(run, (r) => ({ ...NO_CONTROLS, right: r.car.pose().x < lip - 3 }), 8);
      expect(count(events, 'fell')).toBe(0);
      expect(run.car.pose().x).toBeGreaterThan(farLip);
      expect(run.car.pose().y).toBeGreaterThan(farY);
    },
  );
});

describe('the sea of cloud', () => {
  it('puts a car that falls straight back at its last flag, without wrecking it', () => {
    const still: LevelData = { ...QUIET, gusts: [] };
    const run = new ExploreRun(starterFull, still, defaultTuning(), 'me');
    const events = drive(run, right, 20, (r) => r.car.pose().x > CLOUDS.crossings[0]!.lip);
    events.push(...drive(run, () => NO_CONTROLS, 4));
    expect(count(events, 'fell')).toBe(1);
    expect(count(events, 'wrecked')).toBe(0);
    expect(run.car.pose().x).toBeCloseTo(0, 0);
  });

  it('never traps a car that keeps missing the same puff', () => {
    for (const build of [bare, starterFull]) {
      const run = new ExploreRun(build, QUIET, defaultTuning(), 'me');
      const events = drive(run, right, 300);
      expect(run.finished).toBe(true);
      expect(count(events, 'fell')).toBeLessThan(10);
    }
  });
});

describe('chests in the sky', () => {
  it.each(CLOUD_ISLANDS.chests.filter((c) => c.sky))('a helicopter can reach $id', (chest) => {
    const run = startAt(heli, chest.x - 12, chest.y - 3);
    const events = drive(run, (r) => ({ ...NO_CONTROLS, right: true, ...fly(r.car.pose().y < chest.y + 0.6) }), 6, (r) => r.isChestOpen(chest.id));
    expect(count(events, 'chestTouched')).toBe(1);
  });

  it('a car sails through the turbo rotor chest on the big gust', () => {
    const run = new ExploreRun(starterFull, QUIET, defaultTuning(), 'me');
    drive(run, right, 300);
    expect(run.isChestOpen('first-island')).toBe(true);
    expect(run.isChestOpen('top-of-the-gust')).toBe(true);
    expect(run.isChestOpen('over-the-hill')).toBe(false);
  });
});

it('a helicopter flown low and firing gets to the gate through the robots', () => {
  const run = new ExploreRun(heli, CLOUD_ISLANDS, defaultTuning(), 'me');
  drive(run, (r) => ({ ...right(), ...fly((r.car.rotor!.groundClearance() ?? 0) < 2.5) }), 600);
  expect(run.finished).toBe(true);
}, 120_000);
