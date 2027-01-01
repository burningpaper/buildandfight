/** Upside-down gravity (sim/upsideDown.ts), in a test hall with a ceiling to drive on. */
import { describe, expect, it } from 'vitest';
import { footTilt } from '../../client/src/render/walkerLegs.ts';
import type { Build } from '../../shared/build.ts';
import { LevelBuilder } from '../../shared/level/builder.ts';
import type { GroundPoint } from '../../shared/level/features.ts';
import { upsideDownHall, type HallOptions } from '../../shared/level/sections/ceilings.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { switchBody } from '../../shared/rules/build.ts';
import type { ExploreRun, RunControls } from '../../shared/sim/exploreRun.ts';
import { UpsideDown } from '../../shared/sim/upsideDown.ts';
import { NO_CONTROLS, type Vehicle } from '../../shared/sim/vehicle.ts';
import { bare, makeRig, starterFull, type Point } from '../support/physicsHarness.ts';
import { STEP } from '../support/play.ts';
import { ALL_SORTS, runWithTwist, toldIn } from '../support/twistRun.ts';

const HEIGHT = 8;
const PAD_X = 16;
const onWheels = (build: Build, wheel: 'ball' | 'toffee' | 'hover'): Build => ({ ...build, parts: { ...build.parts, rearAxle: wheel, frontAxle: wheel } });
const helicopter = switchBody(starterFull, 'helicopter');
const walker = switchBody(starterFull, 'walker');

function hall(options: Partial<HallOptions> = {}): LevelData {
  const b = new LevelBuilder('mothership', -10, 0, 'rock').road([[10, 0]]).flag('start', 0);
  upsideDownHall(b, { id: 'hall', length: 90, height: HEIGHT, floorPads: [PAD_X - 10], ...options });
  return b.road([[b.x + 50, 0]]).endWall(20).build();
}

class Trip {
  readonly told: string[] = [];
  readonly run: ExploreRun;

  constructor(build: Build, level: LevelData) {
    const gravity = new UpsideDown(level.upsideDowns);
    this.run = runWithTwist(build, level, { before: (ctx) => gravity.before(ctx), reset: () => gravity.reset() });
  }

  get car() {
    return this.run.car;
  }

  /** Holds these until `until`, or for so many seconds. A helicopter keeps near whatever it stands on, unless told otherwise. */
  hold(controls: Partial<RunControls>, seconds: number, until: (car: Vehicle) => boolean = () => false): this {
    for (let t = 0; t < seconds && !until(this.car); t += STEP) {
      const low = this.car.rotor !== null && (this.car.rotor.groundClearance() ?? 9) < 0.6;
      const off = { lift: low && this.car.down === 1, down: low && this.car.down === -1 };
      this.told.push(...toldIn(this.run.step({ ...NO_CONTROLS, ...off, ...controls }, STEP)));
    }
    return this;
  }

  /** On to the pad, and across to the ceiling. */
  up(): this {
    this.hold({ right: true }, 15, () => this.car.down === -1).hold({}, 3);
    expect(this.car.down).toBe(-1);
    expect(this.car.floating).toBe(false);
    return this;
  }
}

describe('a gravity pad', () => {
  it.each(Object.entries(ALL_SORTS))('takes %s up to the ceiling to drive there, and another brings it back', (_, build) => {
    const trip = new Trip(build, hall({ ceilingPads: [60] }));
    trip.hold({ right: true }, 30, () => {
      if (!trip.car.floating) expect(Math.abs(trip.car.lean())).toBeLessThan(1);
      return trip.car.at().x > 95;
    });
    expect(trip.told).toEqual(['gravityUp', 'gravityDown']);
    expect(trip.car.at().x).toBeGreaterThan(95);
    expect(trip.car.at().y).toBeLessThan(build.body === 'helicopter' ? 3 : 1.5);
    expect(trip.run.health.value).toBe(100);
  });

  it('floats you across gently, turned over on to your wheels', () => {
    const trip = new Trip(starterFull, hall()).hold({ right: true }, 15, (car) => car.floating);
    let fastest = 0;
    trip.hold({}, 3, () => {
      fastest = Math.max(fastest, trip.car.pose().vy);
      return false;
    });
    expect(fastest).toBeLessThan(7);
    const { y, angle, roll, wheels } = trip.car.pose();
    expect(HEIGHT - y).toBeLessThan(0.75);
    expect(Math.abs(angle)).toBeLessThan(0.05);
    expect(roll).toBe(-1);
    for (const wheel of wheels) expect(wheel.y).toBeGreaterThan(y);
  });

  it('works once: it has to be driven on to again', () => {
    const trip = new Trip(starterFull, hall({ ceilingPads: [14] }));
    trip.hold({ right: true }, 15, (car) => car.down === -1).hold({}, 6);
    expect(trip.told).toEqual(['gravityUp']);
  });

  it('does nothing to anyone else: shells still fall down, and so does a car that never met one', () => {
    const trip = new Trip(starterFull, hall()).up();
    trip.hold({ fire: true }, 0.05);
    const shell = trip.run.shells[0]!;
    const before = shell.vy;
    trip.hold({}, 0.1);
    expect(shell.vy).toBeLessThan(before);
    const other = new Trip(starterFull, hall()).hold({}, 2);
    expect(other.car.down).toBe(1);
    expect(other.car.at().y).toBeLessThan(0.7);
  });
});

describe('on the ceiling', () => {
  it.each([['the starter car', starterFull], ['a light car', bare], ['a walker', walker], ['a helicopter', helicopter]] as const)(
    'left and right are left and right for %s, and as fast as on the floor', (_, build) => {
      const trip = new Trip(build, hall()).up();
      const from = trip.car.at().x;
      trip.hold({ right: true }, 2.5);
      expect(trip.car.at().x).toBeGreaterThan(from + 8);
      expect(trip.car.pose().vx).toBeGreaterThan(trip.car.topSpeed() * 0.85);
      trip.hold({ left: true }, 4);
      expect(trip.car.pose().vx).toBeLessThan(-3);
      expect(trip.car.down).toBe(-1);
    });

  it('a booster pushes right, out of its back', () => {
    const trip = new Trip(starterFull, hall()).up().hold({ boost: true }, 0.5);
    expect(trip.car.pose().boosting).toBe(true);
    expect(trip.car.pose().boostingLeft).toBeUndefined();
    expect(trip.car.pose().vx).toBeGreaterThan(3);
  });

  it('a hop goes down the screen and comes back', () => {
    const trip = new Trip({ ...starterFull, springs: { rearAxle: true, frontAxle: true } }, hall()).up();
    const { y } = trip.car.at();
    let lowest = y;
    trip.hold({ hop: true }, 2, () => {
      lowest = Math.min(lowest, trip.car.at().y);
      return false;
    });
    expect(y - lowest).toBeGreaterThan(1.3);
    expect(trip.car.at().y).toBeCloseTo(y, 1);
  });

  it('bouncy wheels bounce off it', () => {
    const trip = new Trip(onWheels(starterFull, 'ball'), hall()).hold({ right: true }, 15, (car) => car.down === -1);
    trip.hold({}, 4, (car) => !car.floating && car.isGrounded());
    let lowest = Infinity;
    trip.hold({}, 1.5, () => {
      lowest = Math.min(lowest, trip.car.at().y);
      return false;
    });
    expect(HEIGHT - lowest).toBeGreaterThan(1);
  });

  /** Seconds to get over a 5 m hill from a standing start, or null. */
  function climbs(build: Build, degrees: number, down: 1 | -1, way: 1 | -1): number | null {
    const width = 5 / Math.tan((degrees * Math.PI) / 180);
    const line = ([[-30, 0], [6, 0], [6 + width, 5], [100, 5]] as Point[]).map(([x, y]): Point => [x * way, y * down]);
    const rig = makeRig(build, way === 1 ? line : line.reverse(), { x: 0, y: down === 1 ? 1.6 : -7 });
    rig.car.turnOver(down);
    rig.run(4);
    let time: number | null = null;
    rig.run(12, { right: way === 1, left: way === -1 }, (t) => {
      if (rig.car.at().x * way > 12 + width) time = t - 4;
      return time !== null;
    });
    return time;
  }

  it.each([
    ['the starter car', starterFull, 30], ['a walker', walker, 30], ['toffee tyres', onWheels(starterFull, 'toffee'), 30],
    ['hover pads', onWheels(starterFull, 'hover'), 30], ['bouncy wheels', onWheels(starterFull, 'ball'), 30],
  ] as const)('hills that hang from it are climbed as well as hills on a floor by %s', (_, build, degrees) => {
    for (const way of [1, -1] as const) {
      const onFloor = climbs(build, degrees, 1, way);
      const onCeiling = climbs(build, degrees, -1, way);
      expect(onFloor).not.toBeNull();
      expect(onCeiling).not.toBeNull();
      expect(Math.abs(onCeiling! - onFloor!)).toBeLessThan(0.3);
    }
  });

  it('a walker steps over what hangs in its way', () => {
    const step: GroundPoint[] = [[0, 0], [40, 0], [40, 0.8], [44, 0.8], [44, 0], [90, 0]];
    const trip = new Trip(walker, hall({ ceilings: [step] })).up();
    trip.hold({ right: true }, 10, (car) => car.at().x > 65);
    expect(trip.car.at().x).toBeGreaterThan(65);
    for (const foot of trip.car.pose().feet!) expect(foot.y).toBeGreaterThan(HEIGHT - 0.6);
  });

  it('hover pads and wheels cross a small gap in it', () => {
    const gap: GroundPoint[][] = [[[0, 0], [40, 0]], [[42.5, 0], [90, 0]]];
    for (const build of [onWheels(starterFull, 'hover'), starterFull, walker]) {
      const trip = new Trip(build, hall({ ceilings: gap })).up().hold({ right: true }, 8, (car) => car.at().x > 65);
      expect(trip.car.at().x).toBeGreaterThan(65);
      expect(trip.told).toEqual(['gravityUp']);
    }
  });

  it('a propeller slows the fall towards it', () => {
    const build: Build = { ...starterFull, parts: { ...starterFull.parts, bonnet: 'propeller' } };
    const fastest = (lift: boolean) => {
      const trip = new Trip({ ...build, springs: { rearAxle: true, frontAxle: true } }, hall()).up();
      let most = 0;
      trip.hold({ hop: true, lift }, 2, () => {
        most = Math.max(most, trip.car.pose().vy);
        return false;
      });
      return most;
    };
    expect(fastest(true)).toBeLessThan(fastest(false) - 1);
  });

  it('Lift still takes a helicopter up the screen, and Down down it', () => {
    const trip = new Trip(helicopter, hall()).up().hold({ lift: false, down: true }, 1);
    const low = trip.car.at().y;
    expect(low).toBeLessThan(HEIGHT - 2);
    trip.hold({ lift: false, down: false }, 2);
    expect(Math.abs(trip.car.at().y - low)).toBeLessThan(0.8);
    trip.hold({ lift: true, down: false }, 1);
    expect(trip.car.at().y).toBeGreaterThan(low + 1);
  });

  it('a car turned on to its roof is set back on its wheels', () => {
    const trip = new Trip(starterFull, hall()).up();
    trip.car.flipUpright();
    trip.hold({}, 2);
    expect(Math.abs(trip.car.lean())).toBeLessThan(0.05);
    trip.car.chassis.setAngle(Math.PI);
    trip.hold({}, 5);
    expect(trip.car.down).toBe(-1);
    expect(Math.abs(trip.car.lean())).toBeLessThan(0.1);
    expect(HEIGHT - trip.car.at().y).toBeLessThan(0.75);
  });

  it.each([['a car', starterFull], ['a helicopter', helicopter]] as const)('the guns of %s hit robots on the floor', (_, build) => {
    const trip = new Trip(build, hall()).up();
    const { x } = trip.car.at();
    trip.run.practiceTargets = [{ id: 'dummy', x: x + 4, y: 0.8, radius: 0.8, shellDamage: 1 }];
    const hits: string[] = [];
    for (let t = 0; t < 4; t += STEP) for (const e of trip.run.step({ ...NO_CONTROLS, fire: true }, STEP)) if (e.type === 'shellHit') hits.push(e.targetId);
    expect(hits).toContain('dummy');
  });

  it('counts as flying for the robots below', () => {
    const trip = new Trip(starterFull, hall());
    expect(trip.run.asSeen().height).toBe(0);
    expect(trip.up().run.asSeen().height).toBeGreaterThan(6);
  });
});

it('throws a vehicle off its own ground, whichever way up it is', () => {
  for (const down of [1, -1] as const) {
    const { car } = makeRig(starterFull, [[-50, 0], [50, 0]]);
    car.turnOver(down);
    car.throwUp(5);
    expect(car.chassis.getLinearVelocity().y).toBeCloseTo(5 * down);
  }
});

describe('facing the way it goes', () => {
  const armed: Build = { ...starterFull, parts: { ...starterFull.parts, nose: 'drill', cabinRoof: 'cannon' } };
  const middle = ({ minX, maxX }: { minX: number; maxX: number }) => (minX + maxX) / 2;

  it('hangs from a ceiling with its nose still on the right, and its guns underneath', () => {
    const trip = new Trip(armed, hall());
    const ahead = middle(trip.car.drillBox()!) - trip.car.at().x;
    trip.up();
    expect(middle(trip.car.drillBox()!) - trip.car.at().x).toBeCloseTo(ahead, 1);
    trip.run.practiceTargets = [{ id: 'dummy', x: trip.car.at().x + 15, y: HEIGHT - 1, radius: 0.1, shellDamage: 1 }];
    const fired = trip.run.step({ ...NO_CONTROLS, fire: true }, STEP).find((e) => e.type === 'fired')!;
    expect(fired).toBeDefined();
    if (fired.type !== 'fired') return;
    expect(fired.x).toBeGreaterThan(trip.car.at().x);
    expect(fired.y).toBeLessThan(trip.car.at().y - 0.5);
  });

  it('a shield on the nose still faces what is ahead', () => {
    const trip = new Trip({ ...starterFull, parts: { ...starterFull.parts, nose: 'shield' } }, hall()).up();
    const { x, y } = trip.car.at();
    trip.run.hurt({ amount: 20, from: { x: x + 5, y }, shieldBlocks: true });
    expect(trip.run.health.value).toBe(100);
    trip.run.hurt({ amount: 20, from: { x: x - 5, y }, shieldBlocks: true });
    expect(trip.run.health.value).toBeLessThan(100);
  });

  it('weighs the same, and has every piece, both ways up', () => {
    for (const build of Object.values(ALL_SORTS)) {
      const trip = new Trip(build, hall());
      const pieces = () => {
        let count = 0;
        for (let fixture = trip.car.chassis.getFixtureList(); fixture; fixture = fixture.getNext()) count++;
        return count;
      };
      const before = { mass: trip.car.totalMass(), pieces: pieces() };
      trip.car.turnOver(-1);
      trip.hold({}, 3);
      expect(trip.car.totalMass()).toBeCloseTo(before.mass, 6);
      expect(pieces()).toBe(before.pieces);
      trip.run.backToCheckpoint();
      expect(trip.car.pose().roll).toBeUndefined();
      expect(pieces()).toBe(before.pieces);
    }
  });

  it.each(Object.entries(ALL_SORTS))('rolls over smoothly: nothing of %s ever jumps on the screen', (_, build) => {
    const trip = new Trip(build, hall()).hold({ right: true }, 15, (car) => car.floating);
    const points = () => {
      const { x, y, wheels, feet = [] } = trip.car.pose();
      return [{ x, y }, ...wheels, ...feet];
    };
    // Feet go from standing to dangling.
    const most = build.body === 'walker' ? 0.7 : 0.35;
    let before = points();
    trip.hold({}, 2.5, () => {
      const now = points();
      now.forEach((point, i) => expect(Math.hypot(point.x - before[i]!.x, point.y - before[i]!.y)).toBeLessThan(most));
      before = now;
      return false;
    });
  });
});

describe('coming down again', () => {
  const short = hall({ ceilings: [[[0, 0], [40, 0]]] });

  it.each(Object.entries(ALL_SORTS))('off the edge of the ceiling, %s floats down and lands safely', (_, build) => {
    const trip = new Trip(build, short).up().hold({ right: true }, 15, (car) => car.down === 1).hold({}, 4);
    expect(trip.told).toEqual(['gravityUp', 'gravityLost']);
    expect(Math.abs(trip.car.lean())).toBeLessThan(0.2);
    expect(trip.car.at().y).toBeLessThan(build.body === 'helicopter' ? HEIGHT : 1.2);
    expect(trip.run.health.value).toBe(100);
  });

  it('past the end of the zone, the same, ceiling or not', () => {
    const level = hall();
    level.upsideDowns![0]!.to = 60;
    const trip = new Trip(starterFull, level).up().hold({ right: true }, 15, (car) => car.down === 1);
    expect(trip.car.at().x).toBeCloseTo(60, 0);
  });

  it('back at a flag, it is always the right way up, even from half way across', () => {
    for (const seconds of [0.5, 3]) {
      const trip = new Trip(starterFull, hall()).hold({ right: true }, 15, (car) => car.down === -1).hold({}, seconds);
      trip.run.backToCheckpoint();
      expect(trip.car.down).toBe(1);
      expect(trip.car.pose().angle).toBe(0);
      trip.hold({}, 2);
      expect(trip.car.at().x).toBeCloseTo(0, 0);
      expect(trip.car.at().y).toBeLessThan(0.7);
      // And the pad works again.
      trip.up();
    }
  });
});

describe('both ways up', () => {
  it('goes the same on every device, whatever its clock says', () => {
    const poses = [0, 1234.5].map((clock) => {
      const trip = new Trip(starterFull, hall({ ceilingPads: [60] }));
      trip.hold({ right: true }, 14, () => {
        trip.run.keepTime(clock);
        return false;
      });
      return trip.car.pose();
    });
    expect(poses[0]).toEqual(poses[1]);
  });

  it("draws a walker's feet flat on its ground, and with its body when it's upside down", () => {
    expect(footTilt(0.2)).toBeCloseTo(0.2);
    expect(footTilt(Math.PI / 2)).toBe(0);
  });
});
