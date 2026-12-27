/**
 * The driving numbers from spec §5, checked without a screen.
 * Each test drives a real Planck car on real ground with a fixed 1/60 s step.
 */
import { describe, expect, it } from 'vitest';
import { JUMP, ramp } from '../../shared/level/features.ts';
import { addGround, createPhysicsWorld, stepWorld } from '../../shared/sim/physicsWorld.ts';
import { NO_CONTROLS, Vehicle } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import type { Build } from '../../shared/build.ts';
import {
  bare,
  flatGround,
  heavyOneEngine,
  makeRig,
  slopeGround,
  starterFull,
  withEngine,
  type Point,
} from '../support/physicsHarness.ts';

describe('driving on the flat', () => {
  it('reaches about 14 m/s', () => {
    const rig = makeRig(starterFull, flatGround());
    rig.run(1);
    rig.run(8, { right: true });
    expect(rig.car.pose().vx).toBeGreaterThan(13);
    expect(rig.car.pose().vx).toBeLessThan(15);
  });

  it('drives left too', () => {
    const rig = makeRig(bare, flatGround());
    rig.run(1);
    rig.run(3, { left: true });
    expect(rig.car.pose().vx).toBeLessThan(-5);
  });

  it('holds still with no buttons pressed', () => {
    const rig = makeRig(starterFull, flatGround());
    rig.run(3);
    expect(Math.abs(rig.car.pose().vx)).toBeLessThan(0.05);
  });

  it('has the real mass of its parts', () => {
    // chassis 100 + cabin 20 + 2 wheels 16
    expect(makeRig(bare, flatGround()).car.totalMass()).toBeCloseTo(136, 0);
  });
});

describe('climbing', () => {
  function climbedAfter(build: Build, degrees: number, seconds: number): number {
    const rig = makeRig(build, slopeGround(degrees, 2));
    rig.run(1);
    const startY = rig.car.pose().y;
    rig.run(seconds, { right: true });
    return rig.car.pose().y - startY;
  }

  it('climbs 25° with a cabin and wheels but no engine', () => {
    expect(climbedAfter(bare, 25, 10)).toBeGreaterThan(10);
  });

  it.each([
    ['one engine', withEngine],
    ['the heaviest one-engine build', heavyOneEngine],
  ])('climbs 25° with %s', (_name, build) => {
    expect(climbedAfter(build, 25, 10)).toBeGreaterThan(10);
  });

  it('climbs clearly faster with an engine', () => {
    const without = climbedAfter(bare, 25, 3);
    const withOne = climbedAfter(withEngine, 25, 3);
    expect(withOne).toBeGreaterThan(without * 1.3);
  });

  it('holds still on a 20° hill with no buttons pressed', () => {
    const rig = makeRig(starterFull, slopeGround(20, -1), { x: 4, y: 3 });
    rig.run(2);
    const x = rig.car.pose().x;
    rig.run(3);
    expect(Math.abs(rig.car.pose().x - x)).toBeLessThan(0.2);
  });
});

describe('the booster', () => {
  it('pushes the car past its normal top speed', () => {
    const rig = makeRig(starterFull, flatGround());
    rig.run(1);
    rig.run(6, { right: true });
    rig.run(1, { right: true, boost: true });
    expect(rig.car.isBoosting()).toBe(true);
    expect(rig.car.pose().vx).toBeGreaterThan(16);
  });

  it('runs for 1.2 s and then recharges for 3 s', () => {
    const rig = makeRig(starterFull, flatGround());
    rig.run(0.5);
    rig.run(1.25, { boost: true });
    expect(rig.car.isBoosting()).toBe(false);
    expect(rig.car.boostCharge()).toBeLessThan(0.1);
    rig.run(3.1);
    expect(rig.car.boostCharge()).toBe(1);
  });

  it('does nothing without a booster fitted', () => {
    const rig = makeRig(bare, flatGround());
    rig.run(1);
    rig.run(0.5, { boost: true });
    expect(rig.car.isBoosting()).toBe(false);
  });
});

describe('the booster gap', () => {
  type Strategy = 'hold' | 'release' | 'leanBack' | 'boostOnRamp' | 'boostAtLip';

  function gapTrack(runUp: number): { points: Point[]; lipX: number; lipY: number } {
    const { points, lip } = ramp(runUp, 0);
    const [lipX, lipY] = lip;
    const far = lipX + JUMP.gapWidth;
    return {
      points: [[-40, 0], [runUp, 0], ...points, [lipX, lipY - JUMP.lowerRoadDrop], [far, lipY - JUMP.lowerRoadDrop], [far, lipY], [far + 400, lipY]],
      lipX,
      lipY,
    };
  }

  function crossesGap(build: Build, runUp: number, strategy: Strategy): boolean {
    const { points, lipX, lipY } = gapTrack(runUp);
    const rig = makeRig(build, points);
    rig.run(1);
    let crossed = false;
    rig.run(12, { right: true }, () => {
      const p = rig.car.pose();
      if (p.x > lipX + 1 && p.y < lipY - 1) return true;
      if (p.x > lipX + JUMP.gapWidth + 8) {
        crossed = true;
        return true;
      }
      const past = p.x > lipX;
      rig.car.setControls({
        ...NO_CONTROLS,
        right: !(past && (strategy === 'release' || strategy === 'leanBack')),
        left: past && strategy === 'leanBack',
        boost:
          (strategy === 'boostOnRamp' && p.x > lipX - 5) ||
          (strategy === 'boostAtLip' && p.x > lipX - 0.5),
      });
    });
    return crossed;
  }

  it.each([
    ['one engine', withEngine],
    ['the starter build', starterFull],
    ['the heaviest one-engine build', heavyOneEngine],
  ])('is never cleared without the booster: %s', (_name, build) => {
    for (const runUp of [15, 30]) {
      for (const strategy of ['hold', 'release', 'leanBack'] as const) {
        expect(crossesGap(build, runUp, strategy), `${strategy} from ${runUp} m`).toBe(false);
      }
    }
  });

  // Boosting once already in the air (boostLate) falls short at 17 m, which is
  // fair: the lesson is "boost on the ramp".
  it('is cleared with the booster', () => {
    for (const runUp of [JUMP.minRunUp, 30]) {
      for (const strategy of ['boostOnRamp', 'boostAtLip'] as const) {
        expect(crossesGap(starterFull, runUp, strategy), `${strategy} from ${runUp} m`).toBe(true);
      }
    }
  });
});

describe('in the air and upside down', () => {
  it('turns itself back over when upside down and still', () => {
    const rig = makeRig(bare, flatGround(), { x: 0, y: 1 });
    rig.car.chassis.setTransform(rig.car.chassis.getPosition(), Math.PI);
    let rightedAt = Infinity;
    rig.run(4, {}, (t) => {
      if (t > 0.5 && Math.abs(rig.car.pose().angle) < 0.3) {
        rightedAt = t;
        return true;
      }
    });
    expect(rightedAt).toBeGreaterThanOrEqual(2);
    expect(rightedAt).toBeLessThan(3);
  });

  it('never flips from holding "right" through a jump', () => {
    const rig = makeRig(starterFull, [[-40, 0], [10, 0], ...ramp(10, 0).points, [40, -30], [400, -30]]);
    rig.run(1);
    let worst = 0;
    rig.run(4, { right: true }, () => {
      worst = Math.max(worst, Math.abs(rig.car.pose().angle));
    });
    expect(worst).toBeLessThan(Math.PI / 2);
  });

  it('a heavy part up high raises the centre of mass', () => {
    const low = makeRig({ parts: { ...bare.parts, rearDeck: 'engine' }, springs: {} }, flatGround()).car;
    const high = makeRig({ parts: { ...bare.parts, cabinRoof: 'engine' }, springs: {} }, flatGround()).car;
    expect(high.localCentreOfMass().y).toBeGreaterThan(low.localCentreOfMass().y + 0.05);
  });
});

describe('hop', () => {
  it('jumps when a spring is fitted', () => {
    const build: Build = { parts: bare.parts, springs: { rearAxle: true } };
    const rig = makeRig(build, flatGround());
    rig.run(1.5);
    const y = rig.car.pose().y;
    let peak = y;
    rig.run(1, { hop: true }, () => {
      peak = Math.max(peak, rig.car.pose().y);
    });
    // v²/2g at 6 m/s is 1.8 m.
    expect(peak - y).toBeGreaterThan(1.4);
    expect(peak - y).toBeLessThan(2);
  });

  it('does nothing without a spring', () => {
    const rig = makeRig(bare, flatGround());
    rig.run(1.5);
    const y = rig.car.pose().y;
    let peak = y;
    rig.run(1, { hop: true }, () => {
      peak = Math.max(peak, rig.car.pose().y);
    });
    expect(peak - y).toBeLessThan(0.1);
  });
});

describe('two cars', () => {
  it('pass through each other', () => {
    const tuning = defaultTuning();
    const world = createPhysicsWorld(tuning);
    addGround(world, flatGround());
    const a = new Vehicle(world, bare, { x: 0, y: 1.2 }, tuning, 'p1', -1);
    const b = new Vehicle(world, bare, { x: 0.5, y: 1.2 }, tuning, 'p2', -2);
    for (let i = 0; i < 120; i++) {
      a.update(tuning.step);
      b.update(tuning.step);
      stepWorld(world, tuning);
    }
    expect(Math.abs(a.pose().x)).toBeLessThan(0.05);
    expect(Math.abs(b.pose().x - 0.5)).toBeLessThan(0.05);
  });
});
