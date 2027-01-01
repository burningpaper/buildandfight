/** Robots and ceilings (sim/robots/ceiling.ts): they fight up there just as they do on the floor, and nobody is safe from them by changing sides. */
import { describe, expect, it } from 'vitest';
import { LevelBuilder } from '../../shared/level/builder.ts';
import { upsideDownHall } from '../../shared/level/sections/ceilings.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { isRobotsUpdate } from '../../shared/robotMessages.ts';
import { switchBody } from '../../shared/rules/build.ts';
import type { ExploreEvent, ExploreRun } from '../../shared/sim/exploreRun.ts';
import { ROBOTS, middleOf, wayOf, type RobotKind } from '../../shared/sim/robots/index.ts';
import { UpsideDown } from '../../shared/sim/upsideDown.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { bare, starterFull } from '../support/physicsHarness.ts';
import { STEP } from '../support/play.ts';
import { runWithTwist } from '../support/twistRun.ts';

const HEIGHT = 8;
/** Snapjaw guards a gate, and nothing else does. */
const KINDS = (Object.keys(ROBOTS) as RobotKind[]).filter((kind) => kind !== 'snapjaw');
const FLYERS: RobotKind[] = ['buzzbolt', 'stormpuff', 'saucerer'];
const WALKERS = KINDS.filter((kind) => !FLYERS.includes(kind));

/** A hall 60 m long with one robot 12 m along it, on either side. */
function hallWith(kind: RobotKind, ceiling: boolean): LevelData {
  const b = new LevelBuilder('mothership', -20, 0, 'rock').road([[-10, 0]]).flag('start', -15);
  upsideDownHall(b, { id: 'hall', length: 60, height: HEIGHT, floorPads: [2] });
  if (ceiling) b.ceilingRobot(kind, 12);
  else b.robot(kind, 12);
  b.fight('hall-fight', -5, 45);
  return b.road([[b.x + 20, 0]]).endWall(20).build();
}

/** A car that stays where it is, on the floor or the ceiling, with nothing to fight back with. */
class Parked {
  readonly run: ExploreRun;
  readonly events: ExploreEvent[] = [];

  constructor(kind: RobotKind, robotOn: 'floor' | 'ceiling', carOn: 'floor' | 'ceiling', build = bare) {
    const level = hallWith(kind, robotOn === 'ceiling');
    const gravity = new UpsideDown(level.upsideDowns);
    this.run = runWithTwist(build, level, { before: (ctx) => gravity.before(ctx) });
    this.run.car.placeAt({ x: 5, y: 1 });
    if (carOn === 'ceiling') this.run.car.turnOver(-1);
  }

  get robot() {
    return this.run.robots.robots[0]!;
  }

  wait(seconds: number, until: () => boolean = () => false): this {
    for (let t = 0; t < seconds && !until(); t += STEP) this.events.push(...this.run.step(NO_CONTROLS, STEP));
    return this;
  }

  get hurt(): boolean {
    return this.run.health.value < 100;
  }
}

describe('robots on a ceiling', () => {
  // A Blockhead's rockets go up before they come down, so it needs more room than a hall has.
  it.each(KINDS.filter((kind) => kind !== 'blockhead'))('%s hurts a car up there with it', (kind) => {
    const parked = new Parked(kind, 'ceiling', 'ceiling');
    expect(parked.wait(20, () => parked.hurt).hurt).toBe(true);
  });

  it.each(KINDS)('%s hurts a car on the floor below it', (kind) => {
    const parked = new Parked(kind, 'ceiling', 'floor');
    expect(parked.wait(25, () => parked.hurt).hurt).toBe(true);
  });

  it.each(KINDS)('and from the floor, %s hurts a car on the ceiling', (kind) => {
    const parked = new Parked(kind, 'floor', 'ceiling');
    expect(parked.wait(25, () => parked.hurt).hurt).toBe(true);
  });

  it.each(KINDS)('%s stays in the hall, out of the rock, wherever the car is', (kind) => {
    for (const robotOn of ['floor', 'ceiling'] as const) {
      for (const carOn of ['floor', 'ceiling'] as const) {
        const parked = new Parked(kind, robotOn, carOn);
        parked.wait(12, () => {
          const y = middleOf(parked.robot);
          expect(y).toBeGreaterThan(-0.1);
          expect(y).toBeLessThan(HEIGHT + 0.1);
          return false;
        });
      }
    }
  });

  it.each(WALKERS)('%s stays on its own side', (kind) => {
    expect(wayOf(new Parked(kind, 'ceiling', 'floor').wait(6).robot)).toBe(-1);
    expect(wayOf(new Parked(kind, 'floor', 'ceiling').wait(6).robot)).toBe(1);
  });

  it.each(FLYERS)('%s goes over to the side its prey is on, without a jump', (kind) => {
    const parked = new Parked(kind, 'floor', 'ceiling');
    let before = middleOf(parked.robot);
    parked.wait(6, () => {
      const now = middleOf(parked.robot);
      expect(Math.abs(now - before)).toBeLessThan(0.4);
      before = now;
      return false;
    });
    expect(wayOf(parked.robot)).toBe(-1);
    expect(parked.robot.y).toBeCloseTo(HEIGHT, 1);
  });

  it.each(['zipbug', 'buzzbolt'] as const)('a shell hits %s where it is drawn', (kind) => {
    const { run } = new Parked(kind, 'ceiling', 'ceiling').wait(4);
    const [target] = run.robots.targets();
    expect(target!.y).toBeCloseTo(middleOf(run.robots.robots[0]!));
    expect(target!.y).toBeGreaterThan(HEIGHT / 2);
  });

  it("a Saucerer's beam pulls a car down from the ceiling, and lets go of it", () => {
    const parked = new Parked('saucerer', 'ceiling', 'ceiling');
    const slammed = () => parked.events.some((e) => e.type === 'robotAttacked' && e.attack === 'slam');
    let lowest = HEIGHT;
    parked.wait(3).wait(20, () => {
      lowest = Math.min(lowest, parked.run.car.at().y);
      return slammed();
    });
    expect(slammed()).toBe(true);
    expect(lowest).toBeLessThan(HEIGHT - 2);
    parked.wait(2);
    expect(parked.run.car.down).toBe(-1);
    expect(parked.run.car.at().y).toBeGreaterThan(HEIGHT - 1.2);
  });

  it('a beam takes the car away from the ceiling, never through it', () => {
    const parked = new Parked('saucerer', 'ceiling', 'ceiling');
    parked.wait(20, () => {
      expect(parked.run.car.at().y).toBeLessThan(HEIGHT);
      return false;
    });
  });

  it('what it leaves behind falls to the floor, where anybody can get it', () => {
    const { run } = new Parked('rivetron', 'ceiling', 'floor');
    const robot = run.robots.robots[0]!;
    run.robots.hit(robot.id, 10000);
    for (const pickup of run.robots.pickups) expect(pickup.y).toBeCloseTo(0, 1);
    expect(robot.state).toBe('destroyed');
  });

  it('goes home to its ceiling, and one that went over goes back to the floor', () => {
    for (const [kind, on, way] of [['zipbug', 'ceiling', -1], ['saucerer', 'floor', 1]] as const) {
      const { run, robot } = new Parked(kind, on, 'ceiling').wait(5);
      run.backToCheckpoint();
      expect(wayOf(robot)).toBe(way);
      expect(robot.y).toBeCloseTo(way === 1 ? 0 : HEIGHT, 1);
    }
  });

  it('a helicopter under the ceiling is never out of reach', () => {
    for (const kind of FLYERS) {
      const parked = new Parked(kind, 'floor', 'floor', switchBody(starterFull, 'helicopter'));
      for (let t = 0; t < 25 && !parked.hurt; t += STEP) {
        // Right up against it.
        parked.run.step({ ...NO_CONTROLS, lift: true, right: parked.run.car.at().x < 5 }, STEP);
        expect(middleOf(parked.robot)).toBeLessThan(HEIGHT);
      }
      expect(parked.hurt, kind).toBe(true);
    }
  });
});

describe('between devices', () => {
  const copy = (way: unknown) => ({ level: 'mothership', robots: [{ ...new Parked('zipbug', 'ceiling', 'floor').robot, way }], pickups: [], sentAt: 0 });

  it('which way up a robot is goes across, and nothing else does for it', () => {
    expect(isRobotsUpdate(copy(-1))).toBe(true);
    expect(isRobotsUpdate(copy(undefined))).toBe(true);
    expect(isRobotsUpdate(copy('up'))).toBe(false);
  });

  it('a robot that went over on one screen is put straight on the other side on the rest', () => {
    const { run: runner, robot } = new Parked('saucerer', 'floor', 'ceiling').wait(4);
    const { run: other, robot: theirs } = new Parked('saucerer', 'floor', 'floor');
    other.robots.follow([robot]);
    expect(wayOf(theirs)).toBe(-1);
    expect(middleOf(theirs)).toBeCloseTo(middleOf(runner.robots.robots[0]!));
  });
});
