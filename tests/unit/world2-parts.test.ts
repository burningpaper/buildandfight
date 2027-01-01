/** World 2's tyres, tracks and turbo booster: the prizes that roll or push (Stage 140). The gadgets have tests of their own. */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { canLeaveGarage, fit } from '../../shared/rules/build.ts';
import { buildStats } from '../../shared/rules/stats.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { flatGround, makeRig, slopeGround, starterFull, withEngine } from '../support/physicsHarness.ts';

const onWheels = (build: Build, part: 'toffee' | 'tracks'): Build => fit(fit(build, part, 'rearAxle'), part, 'frontAxle');

function climbed(build: Build, degrees: number): number {
  const rig = makeRig(build, slopeGround(degrees, 2));
  rig.run(1);
  const from = rig.car.pose().y;
  rig.run(8, { right: true });
  return rig.car.pose().y - from;
}

function topSpeed(build: Build): number {
  const rig = makeRig(build, flatGround());
  rig.run(1);
  rig.run(8, { right: true });
  return rig.car.pose().vx;
}

/** How much faster a car goes for pressing Boost once, and how far that takes it. */
function boosted(build: Build): number {
  const rig = makeRig(build, flatGround());
  rig.run(1);
  const from = rig.car.pose().x;
  rig.run(2.5, { right: true, boost: true });
  return rig.car.pose().x - from;
}

describe('toffee tyres', () => {
  it('climb a hill plain wheels slide back down', () => {
    expect(climbed(withEngine, 46)).toBeLessThan(2);
    expect(climbed(onWheels(withEngine, 'toffee'), 46)).toBeGreaterThan(6);
  });
});

describe('tank tracks', () => {
  it('are slower, and still climb an ordinary hill', () => {
    const usual = topSpeed(withEngine);
    const tracked = topSpeed(onWheels(withEngine, 'tracks'));
    expect(tracked).toBeLessThan(usual * 0.85);
    expect(tracked).toBeGreaterThan(usual * 0.6);
    expect(climbed(onWheels(withEngine, 'tracks'), 25)).toBeGreaterThan(8);
  });

  it('feel hardly any of a shove, and one of them half', () => {
    const share = (build: Build) => makeRig(build, flatGround()).car.shoveShare;
    expect(share(withEngine)).toBe(1);
    expect(share(fit(withEngine, 'tracks', 'rearAxle'))).toBeCloseTo(0.55);
    expect(share(onWheels(withEngine, 'tracks'))).toBeCloseTo(0.1);
  });
});

describe('the turbo booster', () => {
  it('pushes harder and longer than the booster', () => {
    expect(boosted(fit(starterFull, 'twin', 'back'))).toBeGreaterThan(boosted(starterFull) * 1.15);
  });

  it('charges up again like the booster', () => {
    const rig = makeRig(fit(starterFull, 'twin', 'back'), flatGround());
    const { twinSeconds, boosterRechargeSeconds } = defaultTuning();
    rig.run(0.1, { boost: true });
    expect(rig.car.isBoosting()).toBe(true);
    rig.run(twinSeconds + boosterRechargeSeconds + 0.2);
    expect(rig.car.boostCharge()).toBe(1);
  });
});

describe('the ghost engine', () => {
  it('is an engine: a helicopter can leave with it, and it pulls as hard', () => {
    const ghost = fit(withEngine, 'ghost', 'rearDeck');
    expect(canLeaveGarage(ghost)).toEqual({ ok: true });
    expect(buildStats(ghost, defaultTuning()).speed).toBe(buildStats(withEngine, defaultTuning()).speed);
    expect(makeRig(ghost, flatGround()).car.driveTorque()).toBe(makeRig(withEngine, flatGround()).car.driveTorque());
  });
});
