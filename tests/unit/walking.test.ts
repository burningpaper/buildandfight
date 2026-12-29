/** How the walking robot walks (Stage 54, shared/sim/legs.ts). */
import { describe, expect, it } from 'vitest';
import { remove, switchBody } from '../../shared/rules/build.ts';
import { LEGS, STANDING_M } from '../../shared/sim/legs.ts';
import { blendPose } from '../../shared/sim/poseBlend.ts';
import { flatGround, makeRig, slopeGround, starterFull, type Point } from '../support/physicsHarness.ts';
import { heli, walker } from '../support/pilots.ts';

const step = (height: number): Point[] => [[-30, 0], [10, 0], [10, height], [80, height]];
/** How far it gets in some seconds of holding right. */
function walks(ground: Point[], seconds: number, build = walker, surface?: 'sand' | 'ice' | 'sinking') {
  const rig = makeRig(build, ground, undefined, undefined, surface);
  rig.run(1);
  rig.run(seconds, { right: true });
  return rig.car.pose();
}

describe('standing', () => {
  it('rests as high as a car, level and still', () => {
    const rig = makeRig(walker, flatGround());
    rig.run(3);
    const pose = rig.car.pose();
    expect(pose.y).toBeCloseTo(STANDING_M, 1);
    expect(Math.abs(pose.angle)).toBeLessThan(0.02);
    expect(Math.hypot(pose.vx, pose.vy)).toBeLessThan(0.05);
    expect(pose.grounded).toBe(true);
    for (const foot of pose.feet!) expect(foot.y).toBeCloseTo(0);
  });

  it('stays put on a hill', () => {
    const rig = makeRig(walker, slopeGround(20, 0), { x: 12, y: 6 });
    rig.run(2);
    const { x } = rig.car.pose();
    rig.run(3);
    expect(rig.car.pose().x).toBeCloseTo(x, 1);
  });
});

describe('steps', () => {
  it.each([0.3, 0.6, 1])('climbs a %s m step', (height) => {
    const pose = walks(step(height), 4);
    expect(pose.x).toBeGreaterThan(14);
    expect(pose.y).toBeCloseTo(height + STANDING_M, 1);
  });

  it.each([1.2, 1.6, 3])('is stopped by a %s m wall', (height) => {
    const pose = walks(step(height), 5);
    expect(pose.x).toBeLessThan(10);
    expect(pose.y).toBeLessThan(height + 0.5);
  });

  it('climbs a staircase of 1 m steps', () => {
    const stairs: Point[] = [[-30, 0], [10, 0], [10, 1], [14, 1], [14, 2], [18, 2], [18, 3], [60, 3]];
    expect(walks(stairs, 5).y).toBeCloseTo(3 + STANDING_M, 1);
  });

  it('gets up a step that stops a car', () => {
    expect(walks(step(1), 5, starterFull).x).toBeLessThan(10);
  });

  it('strides over a small gap, and falls into a wide one', () => {
    const gap = (width: number): Point[] => [[-30, 0], [10, 0], [10, -20], [10 + width, -20], [10 + width, 0], [90, 0]];
    expect(walks(gap(2), 4).y).toBeGreaterThan(0.5);
    expect(walks(gap(12), 4).y).toBeLessThan(-10);
  });
});

describe('missing a jump by a little', () => {
  /** A cliff to run off, and a far side lower down. */
  const jump = (farY: number): Point[] => [[-30, 0], [10, 0], [10, -20], [16, -20], [16, farY], [90, farY]];

  it('catches the far edge and climbs on when it is less than a step away', () => {
    const rig = makeRig(walker, jump(-0.6));
    rig.run(1);
    let lowest = Infinity;
    rig.run(5, { right: true }, () => void (lowest = Math.min(lowest, rig.car.pose().y - STANDING_M)));
    expect(lowest).toBeLessThan(-0.65);
    expect(rig.car.pose().x).toBeGreaterThan(20);
  });

  it('falls when it is further than that', () => {
    expect(walks(jump(3), 5).y).toBeLessThan(-10);
  });
});

describe('getting about', () => {
  it('is slower than a car or a helicopter on the flat', () => {
    const speed = walks(flatGround(), 6).vx;
    expect(speed).toBeGreaterThan(7);
    expect(speed).toBeLessThan(walks(flatGround(), 6, starterFull).vx * 0.75);
    expect(speed).toBeLessThan(makeRig(heli, flatGround()).car.rotor!.topSpeed());
  });

  it.each(['sand', 'ice', 'sinking'] as const)('is not slowed by %s', (surface) => {
    expect(walks(flatGround(), 4, walker, surface).x).toBeCloseTo(walks(flatGround(), 4).x, 1);
  });

  it('walks up a 30° hill', () => {
    expect(walks(slopeGround(30), 5).y).toBeGreaterThan(8);
  });

  it('goes nowhere without an engine', () => {
    expect(walks(flatGround(), 3, remove(walker, 'rearDeck')).x).toBeCloseTo(0, 1);
  });

  it('goes faster with its booster', () => {
    const rig = makeRig(walker, flatGround());
    rig.run(1);
    rig.run(2, { right: true });
    const before = rig.car.pose().vx;
    rig.run(0.8, { right: true, boost: true });
    expect(rig.car.pose().vx).toBeGreaterThan(before + 2);
  });

  it('lands on its feet after a fall', () => {
    const rig = makeRig(walker, flatGround(), { x: 0, y: 9 });
    rig.run(3);
    expect(rig.car.pose().y).toBeCloseTo(STANDING_M, 1);
    expect(Math.abs(rig.car.pose().angle)).toBeLessThan(0.05);
  });
});

describe('its feet', () => {
  it('take turns, stay put while they are down, and keep up with the robot', () => {
    const rig = makeRig(walker, flatGround());
    rig.run(1);
    rig.run(1, { right: true });
    const lifted = [0, 0];
    let still = 0;
    let before = rig.car.pose().feet!;
    let bothUp = 0;
    rig.run(3, { right: true }, () => {
      const { x, feet } = rig.car.pose();
      feet!.forEach((foot, i) => {
        if (foot.y > 0.1) lifted[i]!++;
        if (Math.abs(foot.y) < 1e-6 && foot.x === before[i]!.x) still++;
        expect(Math.abs(foot.x - x)).toBeLessThan(2.4);
        expect(foot.y).toBeGreaterThanOrEqual(-0.01);
      });
      if (feet!.every((f) => f.y > 0.1)) bothUp++;
      before = feet!;
    });
    expect(Math.min(...lifted)).toBeGreaterThan(20);
    expect(still).toBeGreaterThan(60);
    expect(bothUp).toBeLessThan(60);
  });

  it('are drawn smoothly between two updates, and only for a walker', () => {
    const a = makeRig(walker, flatGround()).car.pose();
    const b = { ...a, feet: a.feet!.map((f) => ({ x: f.x + 1, y: f.y })) };
    expect(blendPose(a, b, 0.5).feet![0]!.x).toBeCloseTo(a.feet![0]!.x + 0.5);
    expect(makeRig(starterFull, flatGround()).car.pose().feet).toBeUndefined();
    expect(switchBody(walker, 'car').body).toBeUndefined();
    expect(LEGS.stepUp).toBe(1);
  });
});
