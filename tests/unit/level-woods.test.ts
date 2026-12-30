/**
 * Whispering Woods (level 2), checked without a screen: bridges and leaps
 * anyone can manage, logs that leave the flags alone, water that takes you
 * back, and a saw blade that earns its keep.
 */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { flagIndex } from '../../shared/level/greenHills.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { WHISPERING_WOODS, WOODS } from '../../shared/level/whisperingWoods.ts';
import { switchBody } from '../../shared/rules/build.ts';
import { ExploreRun, type ExploreEvent, type RunControls } from '../../shared/sim/exploreRun.ts';
import { DRILL_DPS_ON_ROBOTS, SAW_DPS_ON_ROBOTS } from '../../shared/sim/robots/kinds.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { VINE } from '../../shared/sim/vines.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { bare, heavyOneEngine, starterFull } from '../support/physicsHarness.ts';
import { heli, walker, fly } from '../support/pilots.ts';
import { STEP } from '../support/play.ts';

const QUIET: LevelData = { ...WHISPERING_WOODS, robots: [] };
const right: RunControls = { ...NO_CONTROLS, right: true };
const withNose = (nose: 'saw' | 'drill'): Build => ({ ...bare, parts: { ...bare.parts, nose } });
const count = (events: ExploreEvent[], type: ExploreEvent['type']) => events.filter((e) => e.type === type).length;

function runAt(x: number, build: Build = bare, level = QUIET): ExploreRun {
  const run = new ExploreRun(build, level, defaultTuning(), 'me');
  const ground = level.chains.flatMap((c) => c.points).reduce((best, p) => (Math.abs(p[0] - x) < Math.abs(best[0] - x) ? p : best));
  run.car.placeAt({ x, y: ground[1] + 1.2 });
  return run;
}

function play(run: ExploreRun, controls: RunControls, seconds: number, until: (events: ExploreEvent[]) => boolean = () => false) {
  const events: ExploreEvent[] = [];
  for (let t = 0; t < seconds && !run.finished && !until(events); t += STEP) events.push(...run.step(controls, STEP));
  return events;
}

describe('getting across', () => {
  it.each([['bare', bare], ['full', starterFull], ['heaviest', heavyOneEngine], ['walking', walker]] as const)('a %s starter build that keeps going finds the chest and reaches the gate', (_name, build) => {
    const run = new ExploreRun(build, QUIET, defaultTuning(), 'me');
    const events = play(run, right, 260);
    expect(run.finished).toBe(true);
    expect(events.filter((e) => e.type === 'chestTouched')).toEqual([{ type: 'chestTouched', id: 'treehouse' }]);
    expect(count(events, 'splashed')).toBe(0);
  });

  it('a car that starts from a standstill at any flag can still get to the next', () => {
    for (let flag = 0; flag < QUIET.checkpoints.length - 1; flag++) {
      const run = new ExploreRun(starterFull, QUIET, defaultTuning(), 'me', flag);
      const events = play(run, right, 40, (seen) => count(seen, 'checkpoint') > 0);
      expect(count(events, 'checkpoint'), QUIET.checkpoints[flag]!.id).toBeGreaterThan(0);
      expect(count(events, 'splashed'), QUIET.checkpoints[flag]!.id).toBe(0);
    }
  });

  it('a helicopter can fly it and pick up the chest', () => {
    const run = new ExploreRun(heli, QUIET, defaultTuning(), 'me');
    const events: ExploreEvent[] = [];
    for (let t = 0; t < 260 && !run.finished; t += STEP) events.push(...run.step({ ...right, ...fly(run.car.rotor!.heightAboveGround() < 1) }, STEP));
    expect(run.finished).toBe(true);
    expect(count(events, 'chestTouched')).toBe(1);
  });

  it('keeps the prize past the second bridge', () => {
    const chest = QUIET.chests[0]!;
    expect(chest.part).toBe('saw');
    expect(chest.x).toBeGreaterThan(WOODS.bridges[1]!.to);
    expect(chest.x).toBeLessThan(WOODS.leaps[0]!.from);
  });
});

describe('the rivers', () => {
  it('take a car that leaps from too near the edge back to the last flag, unharmed, and never wedge it', () => {
    for (const { from, bank } of WOODS.leaps) {
      const run = runAt(from - 3);
      run.car.placeAt({ x: from - 3, y: bank + 2 });
      const before = run.lastCheckpoint;
      const events = play(run, right, 8, (seen) => count(seen, 'splashed') > 0);
      expect(events.map((e) => e.type).filter((type) => type === 'splashed' || type === 'respawned'), `leap at ${from}`).toEqual(['splashed', 'respawned']);
      expect(run.wrecked).toBe(false);
      expect(run.car.pose().x).toBeCloseTo(QUIET.checkpoints[Math.max(before, run.lastCheckpoint)]!.x, 0);
    }
  });

  it('are easy to leap with a run-up', () => {
    for (const { from, to, bank } of WOODS.leaps) {
      for (const build of [bare, starterFull, heavyOneEngine]) {
        const run = runAt(from - 8, build);
        run.car.placeAt({ x: from - 8, y: bank + 2 });
        const events = play(run, right, 4);
        expect(count(events, 'splashed')).toBe(0);
        expect(run.car.pose().x).toBeGreaterThan(to);
      }
    }
  });

  it('lie under every bridge and leap, and nowhere else', () => {
    expect(QUIET.water).toHaveLength(WOODS.bridges.length + WOODS.leaps.length);
    for (const flag of QUIET.checkpoints) for (const { from, to } of QUIET.water!) expect(flag.x > from && flag.x < to, flag.id).toBe(false);
  });
});

describe('the logs', () => {
  const logs = QUIET.hazards!.logs!;

  it('never reach or wake at a flag', () => {
    expect(logs).toHaveLength(6);
    for (const { id, trigger, to } of logs) {
      const flag = [...QUIET.checkpoints].reverse().find((c) => c.x < trigger)!;
      expect(trigger - flag.x, id).toBeGreaterThan(3);
      expect(to - flag.x, id).toBeGreaterThan(3);
    }
  });

  it('come one after another on the big hill, not all together', () => {
    const run = runAt(WOODS.hills[2]!.foot - 23);
    const at: number[] = [];
    for (let t = 0; t < 12; t += STEP) if (run.step(NO_CONTROLS, STEP).some((e) => e.type === 'logRumble')) at.push(t);
    expect(at).toHaveLength(3);
    for (let i = 1; i < at.length; i++) expect(at[i]! - at[i - 1]!).toBeGreaterThan(1.5);
  });

  it('are cut in half by a saw, and not by a drill', () => {
    const meet = (nose: 'saw' | 'drill') => play(runAt(WOODS.hills[0]!.foot - 1, withNose(nose)), NO_CONTROLS, 9);
    const sawn = meet('saw');
    expect(sawn.find((e) => e.type === 'logBroken')).toMatchObject({ hit: false });
    expect(count(sawn, 'hurt')).toBe(0);
    expect(count(meet('drill'), 'hurt')).toBe(1);
  });
});

describe('the saw blade', () => {
  const vine = QUIET.vines![0]!;

  it('cuts vines down for a little health; without it, you drive through them', () => {
    for (const [build, cuts] of [[withNose('saw'), 1], [withNose('drill'), 0], [bare, 0]] as const) {
      const run = runAt(vine.x - 9, build);
      run.health.hurt(50);
      const events = play(run, right, 4);
      expect(run.car.pose().x).toBeGreaterThan(vine.x + 2);
      expect(count(events, 'vineCut')).toBe(cuts);
      expect(run.health.value).toBe(50 + cuts * VINE.heals);
    }
  });

  it('cuts them from a helicopter and a walking robot too', () => {
    for (const body of ['helicopter', 'walker'] as const) {
      const run = runAt(vine.x - 6, switchBody({ ...starterFull, parts: { ...starterFull.parts, nose: 'saw' } }, body));
      const events: ExploreEvent[] = [];
      for (let t = 0; t < 6; t += STEP) events.push(...run.step({ ...right, ...fly(body === 'helicopter' && run.car.rotor!.heightAboveGround() < 2) }, STEP));
      expect(count(events, 'vineCut'), body).toBe(1);
    }
  });

  it('grinds a robot down faster than the drill does', () => {
    expect(SAW_DPS_ON_ROBOTS).toBeGreaterThan(DRILL_DPS_ON_ROBOTS);
    const after = (nose: 'saw' | 'drill') => {
      const run = runAt(20, withNose(nose), { ...QUIET, robots: [{ id: 'tough', kind: 'blockhead', x: 22.6, y: 0 }] });
      play(run, right, 0.5);
      return run.robots.robots[0]!.health;
    };
    expect(after('saw')).toBeLessThan(after('drill'));
    expect(after('drill')).toBeLessThan(300);
  });
});

it('has a flag right before the treehouse, so the chest is never far', () => {
  const flag = QUIET.checkpoints[flagIndex(QUIET, 'treehouse')]!;
  expect(QUIET.chests[0]!.x - flag.x).toBeLessThan(25);
});
