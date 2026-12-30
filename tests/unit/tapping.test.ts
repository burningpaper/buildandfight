/** Tapping Fire (Stage 108): every tap is a shot at once, as strong as the gun has recharged. */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { cuesFor, shotSound } from '../../client/src/audio/cues.ts';
import type { GunId } from '../../shared/parts.ts';
import { ExploreRun, type ExploreEvent, type RunControls } from '../../shared/sim/exploreRun.ts';
import { LAUNCHER, blastReach } from '../../shared/sim/launcher.ts';
import { LEAST_POWER, ifQuick, powerAfter } from '../../shared/sim/turrets.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { QUIET_HILLS, bare } from '../support/physicsHarness.ts';
import { STEP } from '../support/play.ts';

const GUNS = ['cannon', 'laser', 'launcher'] as const;
const SHOTS = new Set<ExploreEvent['type']>(['fired', 'beamFired', 'rocketLaunched']);
const armed = (gun: GunId, second?: GunId): Build => ({ parts: { ...bare.parts, middle: 'cabin', bonnet: gun, ...(second ? { cabinRoof: second } : {}) }, springs: {} });

/** Plays these controls and says when each shot was fired, in steps, and how strong. */
function shotsFrom(build: Build, controls: (step: number) => Partial<RunControls>, steps: number) {
  const run = new ExploreRun(build, { ...QUIET_HILLS, robots: [], fights: undefined }, defaultTuning(), 'me');
  // Everything recharged first.
  for (let i = 0; i < 60 * 4; i++) run.step(NO_CONTROLS, STEP);
  const shots: { step: number; type: string; power: number }[] = [];
  for (let step = 0; step < steps; step++) {
    for (const event of run.step({ ...NO_CONTROLS, ...controls(step) }, STEP)) {
      if (SHOTS.has(event.type)) shots.push({ step, type: event.type, power: ('power' in event && event.power) || 1 });
    }
  }
  return shots;
}
const tapEvery = (steps: number) => (step: number) => ({ fire: step % steps < 2, fireTapped: step % steps === 0 });
const strength = (shots: { power: number }[]) => shots.reduce((sum, { power }) => sum + power, 0);

describe.each(GUNS)('tapping a %s', (gun) => {
  it('fires on every tap, that very step: a full shot, then quick ones', () => {
    const shots = shotsFrom(armed(gun), tapEvery(9), 45);
    expect(shots.map((shot) => shot.step)).toEqual([0, 9, 18, 27, 36]);
    expect(shots[0]!.power).toBe(1);
    for (const { power } of shots.slice(1)) {
      expect(power).toBeGreaterThanOrEqual(LEAST_POWER);
      expect(power).toBeLessThan(0.5);
    }
  });

  it('fires a tap too short to be seen as held', () => {
    expect(shotsFrom(armed(gun), (step) => ({ fireTapped: step === 5 }), 20).map((shot) => shot.step)).toEqual([5]);
  });

  it('is full strength again after a rest', () => {
    expect(shotsFrom(armed(gun), (step) => ({ fireTapped: step % 200 === 0 }), 401).map((shot) => shot.power)).toEqual([1, 1, 1]);
  });

  it('still pulses when held, at full strength', () => {
    const shots = shotsFrom(armed(gun), (step) => ({ fire: true, fireTapped: step === 0 }), 600);
    expect(shots.length).toBeGreaterThan(2);
    const gaps = shots.slice(1).map((shot, i) => shot.step - shots[i]!.step);
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThanOrEqual(1);
    expect(shots.every((shot) => shot.power === 1)).toBe(true);
  });

  it('gains little by a faster thumb', () => {
    const steady = strength(shotsFrom(armed(gun), tapEvery(12), 1200));
    const frantic = strength(shotsFrom(armed(gun), tapEvery(6), 1200));
    // The least a shot is worth lifts the slowest gun, the launcher, a little.
    expect(frantic / steady).toBeLessThan(gun === 'launcher' ? 2.1 : 1.15);
  });
});

it('two guns take turns, whatever they are', () => {
  const shots = shotsFrom(armed('laser', 'launcher'), (step) => ({ fireTapped: step === 0 || step === 6 }), 10);
  expect(new Set(shots.map((shot) => shot.type))).toEqual(new Set(['beamFired', 'rocketLaunched']));
});

it('nothing to fire is no trouble', () => {
  expect(shotsFrom(bare, tapEvery(6), 30)).toEqual([]);
});

describe('how strong a shot is', () => {
  it('goes by the charge, never above full nor below the least', () => {
    expect(powerAfter(1, 1)).toBe(1);
    expect(powerAfter(0.5, 1.2)).toBe(0.6);
    expect(powerAfter(0.9, 1.2)).toBe(1);
    expect(powerAfter(0, 1.2)).toBe(LEAST_POWER);
  });

  it('is only sent and told when it is not full', () => {
    expect(ifQuick(1)).toEqual({});
    expect(ifQuick(undefined)).toEqual({});
    expect(ifQuick(0.3)).toEqual({ power: 0.3 });
  });

  it('sets how far a blast reaches, and how a shot sounds', () => {
    expect(blastReach()).toBeCloseTo(LAUNCHER.blastM);
    expect(blastReach(0.2)).toBeLessThan(LAUNCHER.blastM * 0.6);
    expect(shotSound()).toEqual({});
    const [cue] = cuesFor([{ type: 'fired', x: 0, y: 0, power: 0.3 }], () => undefined);
    expect(cue!.pitch).toBeGreaterThan(1);
    expect(cue!.gain).toBeLessThan(1);
  });
});
