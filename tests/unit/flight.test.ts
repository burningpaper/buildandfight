/**
 * Flying (Stage 46): the helicopter climbs while Lift is held, sinks gently
 * while Down is, stays at its height with neither (Stage 106), leans into the way it goes
 * without ever flipping, and can't fly above the level's ceiling.
 */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { PARTS } from '../../shared/parts.ts';
import { fit, switchBody } from '../../shared/rules/build.ts';
import { DEFAULT_FLIGHT_CEILING_M, FLIGHT } from '../../shared/sim/flight.ts';
import { FROZEN_PEAK, PEAK } from '../../shared/level/frozenPeak.ts';
import { ExploreRun } from '../../shared/sim/exploreRun.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { flatGround, makeRig, starterFull } from '../support/physicsHarness.ts';

const heli: Build = switchBody(starterFull, 'helicopter');
const twoEngines: Build = fit(heli, 'engine', 'bonnet');
const heavy: Build = fit(fit(fit(heli, 'cannon', 'bonnet'), 'drill', 'nose'), 'shield', 'nose');

function skidsHeight(rig: ReturnType<typeof makeRig>): number {
  return rig.car.rotor!.heightAboveGround();
}

describe('a helicopter on the ground', () => {
  it('stands on its skids and stays put', () => {
    const rig = makeRig(heli, flatGround(), { x: 0, y: 1.5 });
    rig.run(3);
    const pose = rig.car.pose();
    expect(pose.grounded).toBe(true);
    expect(Math.abs(pose.vx)).toBeLessThan(0.1);
    expect(Math.abs(pose.angle)).toBeLessThan(0.05);
    expect(skidsHeight(rig)).toBeLessThan(0.1);
    expect(pose.wheels).toEqual([]);
  });

  it('has a rotor, and a car does not', () => {
    expect(makeRig(heli, flatGround()).car.rotor).not.toBeNull();
    expect(makeRig(starterFull, flatGround()).car.rotor).toBeNull();
  });
});

describe('climbing and sinking', () => {
  it('climbs while Lift is held, and stops at the ceiling', () => {
    const rig = makeRig(heli, flatGround(), { x: 0, y: 1.5 });
    rig.run(1);
    let highest = 0;
    rig.run(1, { lift: true });
    expect(skidsHeight(rig)).toBeGreaterThan(1.5);
    rig.run(6, { lift: true }, () => {
      highest = Math.max(highest, skidsHeight(rig));
      return false;
    });
    expect(highest).toBeGreaterThan(DEFAULT_FLIGHT_CEILING_M - 0.4);
    expect(highest).toBeLessThan(DEFAULT_FLIGHT_CEILING_M + 0.4);
  });

  it('a level can let it fly higher', () => {
    const rig = makeRig(heli, flatGround(), { x: 0, y: 1.5 });
    rig.car.rotor!.ceilingM = 12;
    rig.run(1);
    rig.run(6, { lift: true });
    expect(skidsHeight(rig)).toBeGreaterThan(10);
  });

  it('a turbo rotor climbs faster, and flies about 2 m higher', () => {
    const climb = (build: Build) => {
      const rig = makeRig(build, flatGround(), { x: 0, y: 1.5 });
      rig.run(1);
      rig.run(0.8, { lift: true });
      const early = skidsHeight(rig);
      rig.run(6, { lift: true });
      return { early, top: skidsHeight(rig), weight: rig.car.totalMass() };
    };
    const plain = climb(heli);
    const turbo = climb(fit(heli, 'turbo', 'rotor'));
    expect(turbo.early).toBeGreaterThan(plain.early * 1.2);
    expect(turbo.top - plain.top).toBeCloseTo(FLIGHT.turboCeilingM, 0);
    expect(turbo.weight - plain.weight).toBeCloseTo(PARTS.turbo.massKg, 1);
  });

  it('sinks gently while Down is held, and lands on its skids and stays landed', () => {
    const rig = makeRig(heli, flatGround(), { x: 0, y: 1.5 });
    rig.run(1);
    rig.run(3, { lift: true });
    let fastestFall = 0;
    rig.run(5, { down: true }, () => {
      fastestFall = Math.min(fastestFall, rig.car.pose().vy);
      return false;
    });
    expect(fastestFall).toBeGreaterThan(-FLIGHT.sinkSpeed - 0.5);
    expect(rig.car.pose().grounded).toBe(true);
    rig.run(2);
    expect(rig.car.pose().grounded).toBe(true);
  });

  it('more engines climb harder, a heavy one slower, and every one can climb', () => {
    const rate = (build: Build) => {
      const rig = makeRig(build, flatGround(), { x: 0, y: 1.5 });
      rig.run(1);
      rig.run(0.5, { lift: true });
      return skidsHeight(rig);
    };
    expect(rate(twoEngines)).toBeGreaterThan(rate(heli));
    expect(rate(heavy)).toBeLessThan(rate(heli));
    expect(rate(heavy)).toBeGreaterThan(0.2);
  });
});

describe('left at a height', () => {
  /** Settled, then lifted for a while. */
  const lifted = (build: Build, seconds: number, ground = flatGround(-50, 2000)) => {
    const rig = makeRig(build, ground, { x: 0, y: 1.5 });
    rig.run(1);
    rig.run(seconds, { lift: true });
    return rig;
  };
  const SLOPES: [number, number][] = [[-50, 0], [20, 0], [40, 6], [50, 6], [70, 0], [400, 0]];

  it.each([['the starter helicopter', heli], ['two engines', twoEngines], ['a heavy one', heavy], ['a turbo rotor', fit(heli, 'turbo', 'rotor')]])('%s stays there, still or flying along', (_name, build) => {
    const rig = lifted(build, 0.7);
    rig.run(3);
    const left = skidsHeight(rig);
    expect(left).toBeGreaterThan(0.5);
    rig.run(30);
    expect(skidsHeight(rig)).toBeCloseTo(left, 1);
    rig.run(10, { right: true }, () => void expect(Math.abs(skidsHeight(rig) - left)).toBeLessThan(0.15));
  });

  it('stops soon after either button is let go, without bouncing about', () => {
    const rig = lifted(heli, 3);
    for (const held of [{ down: true }, { lift: true }]) {
      rig.run(0.6, held);
      const before = skidsHeight(rig);
      rig.run(1);
      const settled = skidsHeight(rig);
      expect(Math.abs(settled - before)).toBeLessThan(1);
      rig.run(1, {}, () => void expect(Math.abs(skidsHeight(rig) - settled)).toBeLessThan(0.1));
    }
  });

  it('clears a hill in its way, then goes back down to where it was left', () => {
    const rig = lifted(heli, 0.9, SLOPES);
    rig.run(1);
    const y = rig.car.pose().y;
    let touched = false;
    let highest = 0;
    rig.run(14, { right: true }, () => {
      const pose = rig.car.pose();
      touched ||= pose.grounded;
      highest = Math.max(highest, pose.y);
      return false;
    });
    expect(touched).toBe(false);
    expect(highest).toBeGreaterThan(6.5);
    expect(rig.car.pose().x).toBeGreaterThan(90);
    expect(rig.car.pose().y).toBeCloseTo(y, 0);
  });

  it('does not sink into a gap', () => {
    const rig = lifted(heli, 0.9, [[-50, 0], [20, 0], [20.01, -50], [40, -50], [40.01, 0], [400, 0]]);
    rig.run(1);
    const y = rig.car.pose().y;
    rig.run(8, { right: true });
    expect(rig.car.pose().x).toBeGreaterThan(50);
    expect(rig.car.pose().y).toBeCloseTo(y, 0);
  });

  it('never stays above the ceiling, whatever the ground does', () => {
    const rig = lifted(heli, 5, [[-50, 0], [20, 0], [60, -12], [400, -12]]);
    rig.run(14, { right: true });
    expect(skidsHeight(rig)).toBeLessThan(DEFAULT_FLIGHT_CEILING_M + 0.3);
  });

  it('forgets it when it is put back at a flag', () => {
    const rig = lifted(heli, 2);
    rig.car.placeAt({ x: 0, y: 1.5 });
    rig.run(3);
    expect(rig.car.pose().grounded).toBe(true);
  });
});

describe('flying along', () => {
  it('goes towards a top speed below a car’s, leaning in but never far', () => {
    const rig = makeRig(heli, flatGround(-50, 2000), { x: 0, y: 1.5 });
    rig.run(1);
    let steepest = 0;
    rig.run(8, { right: true, lift: true }, () => {
      steepest = Math.max(steepest, Math.abs(rig.car.pose().angle));
      return false;
    });
    const pose = rig.car.pose();
    expect(pose.vx).toBeGreaterThan(FLIGHT.topSpeed * 0.9);
    expect(pose.vx).toBeLessThan(13);
    expect(steepest).toBeLessThan((20 * Math.PI) / 180);
  });

  it('slows to a hover when nothing is pressed', () => {
    const rig = makeRig(heli, flatGround(-50, 2000), { x: 0, y: 1.5 });
    rig.run(1);
    rig.run(4, { right: true, lift: true });
    rig.run(3, { lift: true });
    expect(Math.abs(rig.car.pose().vx)).toBeLessThan(0.5);
    expect(Math.abs(rig.car.pose().angle)).toBeLessThan(0.05);
  });

  it('over a gap, the ceiling stays at the height of the last ground', () => {
    // Ground stops at x = 20 and the floor of the "gap" is 50 m down.
    const ground: [number, number][] = [...flatGround(-50, 20), [20.01, -50], [400, -50]];
    const rig = makeRig(heli, ground, { x: 0, y: 1.5 });
    rig.run(1);
    rig.run(4, { right: true, lift: true }, () => rig.car.pose().x > 40);
    expect(rig.car.pose().x).toBeGreaterThan(30);
    expect(rig.car.pose().y).toBeLessThan(DEFAULT_FLIGHT_CEILING_M + 2);
  });
});

it('climbs over the end of Frozen Peak’s icicle roof when Right and Lift are held against it', () => {
  const flag = FROZEN_PEAK.checkpoints.findIndex((c) => c.id === 'ice-bridge');
  const run = new ExploreRun(heli, { ...FROZEN_PEAK, robots: [] }, defaultTuning(), 'me', flag);
  const hold = (lift: boolean) => run.step({ ...NO_CONTROLS, right: true, lift, down: !lift, fire: false }, 1 / 60);
  // Fly in 3 m up, which puts its nose against the roof's end...
  for (let t = 0; t < 8; t += 1 / 60) hold(run.car.rotor!.heightAboveGround() < 3);
  expect(run.car.pose().x).toBeLessThan(PEAK.tunnel.start);
  // ...then hold Lift.
  for (let t = 0; t < 8; t += 1 / 60) hold(true);
  expect(run.car.pose().x).toBeGreaterThan(PEAK.tunnel.start + 10.3);
});
