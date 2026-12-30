/** Moon Base's meteors (shared/sim/hazards.ts): always a shadow first, never at a flag, and a knock when they hit. */
import { describe, expect, it } from 'vitest';
import { MOON_BASE } from '../../shared/level/moonBase.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { ExploreRun, type RunControls } from '../../shared/sim/exploreRun.ts';
import { METEOR, meteorAt } from '../../shared/sim/hazards.ts';
import { groundBelow } from '../../shared/sim/physicsWorld.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { starterFull } from '../support/physicsHarness.ts';
import { STEP } from '../support/play.ts';

const METEORS = MOON_BASE.hazards!.meteors!;
const PLAIN = MOON_BASE.checkpoints.findIndex((c) => c.id === 'meteor-plain');
const first = METEORS.find((m) => m.x > MOON_BASE.checkpoints[PLAIN]!.x)!;
/** The plain, with no robots and only its first meteor. */
const ONE: LevelData = { ...MOON_BASE, robots: [], hazards: { snowballs: [], icicles: [], meteors: [first] } };

const right: RunControls = { ...NO_CONTROLS, right: true };
const start = (level = ONE) => new ExploreRun(starterFull, level, defaultTuning(), 'me', PLAIN);

/** A car parked `gap` metres before the meteor's spot. */
const parked = (gap: number) => {
  const x = first.x - gap;
  const flag = { id: 'here', x, y: groundBelow(new ExploreRun(starterFull, ONE, defaultTuning(), 'me').world, x, 50, 100)! };
  return new ExploreRun(starterFull, { ...ONE, checkpoints: [flag] }, defaultTuning(), 'me');
};
const still = () => NO_CONTROLS;

function play(run: ExploreRun, seconds: number, controls: (run: ExploreRun) => RunControls) {
  const seen: { t: number; type: string; hit?: unknown; amount?: number }[] = [];
  for (let t = 0; t < seconds; t += STEP) {
    for (const e of run.step(controls(run), STEP)) seen.push({ t, ...e });
  }
  return seen;
}

describe('where meteors fall', () => {
  it('is well clear of every flag, the chest and Snapjaw', () => {
    expect(METEORS.length).toBeGreaterThanOrEqual(8);
    const safe = [...MOON_BASE.checkpoints, ...MOON_BASE.chests, ...MOON_BASE.robots.filter((r) => r.kind === 'snapjaw')];
    for (const meteor of METEORS) for (const { x } of safe) expect(Math.abs(meteor.x - x), meteor.id).toBeGreaterThan(8);
  });
});

describe('a meteor', () => {
  it('shows its shadow for more than a second before anything falls', () => {
    const seen = play(parked(10), 6, still);
    const warned = seen.find((e) => e.type === 'meteorWarning')!;
    const landed = seen.find((e) => e.type === 'meteorLanded')!;
    expect(METEOR.shadowSeconds).toBeGreaterThanOrEqual(1);
    expect(landed.t - warned.t).toBeCloseTo(METEOR.shadowSeconds + METEOR.fallSeconds, 1);
  });

  it('misses a car that waits outside the ring, and falls again after a rest', () => {
    const seen = play(parked(6), 14, still);
    const landings = seen.filter((e) => e.type === 'meteorLanded');
    expect(landings.length).toBeGreaterThanOrEqual(2);
    expect(landings.every((e) => e.hit === false)).toBe(true);
    expect(landings[1]!.t - landings[0]!.t).toBeGreaterThan(METEOR.restSeconds);
    expect(seen.some((e) => e.type === 'hurt')).toBe(false);
  });

  it('hurts a car parked on its shadow, and knocks it into the air', () => {
    const run = parked(0.5);
    let highest = -Infinity;
    let hitAt: number | null = null;
    let amount = 0;
    for (let t = 0; t < 5; t += STEP) {
      for (const e of run.step(NO_CONTROLS, STEP)) {
        if (e.type === 'meteorLanded' && e.hit) hitAt ??= run.car.pose().y;
        if (e.type === 'hurt') amount = Math.max(amount, e.amount);
      }
      if (hitAt !== null) highest = Math.max(highest, run.car.pose().y);
    }
    expect(amount).toBeGreaterThan(0);
    expect(amount).toBeLessThanOrEqual(METEOR.damage);
    expect(hitAt).not.toBeNull();
    expect(highest - hitAt!).toBeGreaterThan(0.4);
  });

  it('comes in from the upper right and ends on its shadow', () => {
    const meteor = { id: 'm', x: 50, groundY: 2, lavaBomb: false, state: 'falling' as const, timer: 0 };
    expect(meteorAt(meteor)).toEqual({ x: 50 + METEOR.fromX, y: 2 + METEOR.fromY });
    expect(meteorAt({ ...meteor, timer: METEOR.fallSeconds })).toEqual({ x: 50, y: 2 });
  });

  it('leaves you alone once you are past, and starts afresh after a respawn', () => {
    const run = start();
    play(run, 3, () => right);
    expect(run.hazards.meteors[0]!.state).not.toBe('waiting');
    run.backToCheckpoint();
    expect(run.hazards.meteors[0]!.state).toBe('waiting');
  });
});
