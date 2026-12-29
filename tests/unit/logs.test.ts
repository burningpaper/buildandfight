/**
 * Rolling logs (Stage 62): they warn first, and there is always an answer to
 * one: shoot it, hop it, or take it on the nose and keep going.
 */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { LevelBuilder } from '../../shared/level/builder.ts';
import { climb } from '../../shared/level/sections/hills.ts';
import { ExploreRun, type ExploreEvent, type RunControls } from '../../shared/sim/exploreRun.ts';
import { LOG } from '../../shared/sim/hazards.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { bare, starterFull } from '../support/physicsHarness.ts';

const STEP = 1 / 60;
const right: RunControls = { ...NO_CONTROLS, right: true };

const { level, top } = (() => {
  const b = new LevelBuilder('whispering-woods', -12, 0, 'grass');
  b.road([[30, 0]]).flag('start', 0);
  const up = climb(b, { height: 5, top: 30 });
  b.log({ trigger: 24, from: up.topStart + 3, to: 14 });
  b.finish(6);
  return { level: b.build(), top: up.topStart + 3 };
})();

const newRun = (build: Build = bare) => new ExploreRun(build, level, defaultTuning(), 'me');
const theLog = (run: ExploreRun) => run.hazards.logs[0]!;

function play(run: ExploreRun, controls: (run: ExploreRun) => RunControls, seconds: number, until: (events: ExploreEvent[]) => boolean = () => false) {
  const events: ExploreEvent[] = [];
  let t = 0;
  for (; t < seconds && !run.finished && !until(events); t += STEP) events.push(...run.step(controls(run), STEP));
  return { events, seconds: t };
}
const seen = (type: ExploreEvent['type']) => (events: ExploreEvent[]) => events.some((e) => e.type === type);

function standingAt(x: number, build: Build = bare): ExploreRun {
  const run = newRun(build);
  run.car.placeAt({ x, y: 1 });
  return run;
}

describe('a rolling log', () => {
  it('waits until somebody comes, rumbles for over a second, then rolls down at them', () => {
    const run = newRun();
    play(run, () => NO_CONTROLS, 3);
    expect(theLog(run)).toMatchObject({ state: 'waiting', x: top });
    run.car.placeAt({ x: 25, y: 1 });
    play(run, () => NO_CONTROLS, 1, seen('logRumble'));
    const { seconds } = play(run, () => NO_CONTROLS, 5, () => theLog(run).state === 'rolling');
    expect(seconds).toBeCloseTo(LOG.rumbleSeconds, 1);
    expect(LOG.rumbleSeconds).toBeGreaterThan(1);
    play(run, () => NO_CONTROLS, 0.5);
    expect(theLog(run).x).toBeLessThan(top);
  });

  it('hurts and pushes a car it hits, once, without wrecking it', () => {
    const run = standingAt(25);
    const { events } = play(run, () => NO_CONTROLS, 12);
    expect(events.filter((e) => e.type === 'hurt')).toHaveLength(1);
    expect(events.find((e) => e.type === 'logBroken')).toMatchObject({ hit: true });
    expect(run.health.value).toBeCloseTo(100 - LOG.damage, 5);
    expect(run.car.pose().x).toBeLessThan(25);
  });

  it('is broken by one shell from the starter cannon', () => {
    const run = standingAt(25, starterFull);
    const { events } = play(run, () => ({ ...NO_CONTROLS, fire: true }), 12);
    expect(events.find((e) => e.type === 'logBroken')).toMatchObject({ hit: false });
    expect(events.filter((e) => e.type === 'shellHit')).toHaveLength(1);
    expect(events.some((e) => e.type === 'hurt')).toBe(false);
  });

  it.each([['standing', false, 3.6], ['standing', false, 5.2], ['driving', true, 5], ['driving', true, 7]])('can be hopped on springs, %s (%s, from %f m)', (_name, drive, hopAt) => {
    const run = standingAt(25, { ...bare, springs: { rearAxle: true, frontAxle: true } });
    const { events } = play(run, (r) => {
      const log = theLog(r);
      const near = log.x - r.car.pose().x;
      return { ...NO_CONTROLS, right: drive && log.state === 'rolling', hop: near > 0 && near < hopAt };
    }, 12);
    expect(events.some((e) => e.type === 'hurt')).toBe(false);
    expect(events.find((e) => e.type === 'logBroken')).toMatchObject({ hit: false });
  });

  it('falls to bits at the end of its roll', () => {
    const run = standingAt(25);
    play(run, () => NO_CONTROLS, 1.4);
    run.car.placeAt({ x: 5, y: 1 });
    const { events } = play(run, () => NO_CONTROLS, 12);
    expect(events.find((e) => e.type === 'logBroken')).toMatchObject({ hit: false });
    expect(theLog(run).x).toBeCloseTo(14, 0);
    expect(events.some((e) => e.type === 'hurt')).toBe(false);
  });

  it('is back in its place after a respawn', () => {
    const run = standingAt(25);
    play(run, () => NO_CONTROLS, 12);
    expect(theLog(run).state).toBe('gone');
    run.backToCheckpoint();
    expect(theLog(run)).toMatchObject({ state: 'waiting', x: top });
  });

  it('never stops a bare starter car getting past', () => {
    const run = newRun();
    play(run, () => right, 40);
    expect(run.finished).toBe(true);
  });
});
