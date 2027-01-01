/** The Crystal lamp: a soft flash every few seconds, and robots in front can't aim for a moment. */
import { describe, expect, it } from 'vitest';
import { levelData } from '../../shared/level/registry.ts';
import type { RobotPlacement } from '../../shared/sim/robots/index.ts';
import { TRICK_SECONDS } from '../../shared/sim/robots/index.ts';
import { fit } from '../../shared/rules/build.ts';
import { ExploreRun } from '../../shared/sim/exploreRun.ts';
import { LAMP } from '../../shared/sim/gadgets/lamp.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { isRobotHit } from '../../shared/robotMessages.ts';
import { bare } from '../support/physicsHarness.ts';
import { play } from '../support/play.ts';

const withLamp = fit(bare, 'lamp', 'cabinRoof');
const level = levelData('green-hills');
const START = level.checkpoints[0]!;

function meet(kind: RobotPlacement['kind'], ahead: number, build = withLamp) {
  const robot: RobotPlacement = { id: 'r', kind, x: START.x + ahead, y: START.y + 0.2 };
  const run = new ExploreRun(build, { ...level, robots: [robot], fights: undefined }, defaultTuning(), 'me');
  const wait = (seconds: number) => play(run, () => NO_CONTROLS, seconds).events;
  return { run, wait, robot: run.robots.robots[0]! };
}
const flashes = (events: readonly { type: string }[]) => events.filter((e) => e.type === 'gadget').length;

describe('the crystal lamp', () => {
  it('dazzles a robot in front, for a moment, and then charges up', () => {
    const { run, wait, robot } = meet('rivetron', 9);
    const events = wait(1);
    expect(events).toContainEqual({ type: 'robotTricked', id: 'r', trick: 'dazzled' });
    expect(flashes(events)).toBe(1);
    expect(run.gadgetsShown().lamp![1]).toBeLessThan(0.3);
    wait(TRICK_SECONDS.dazzled);
    expect(robot.trick).toBeNull();
    expect(flashes(wait(LAMP.charge - TRICK_SECONDS.dazzled - 1.5))).toBe(0);
  });

  it('never flashes for nobody: asleep, behind or too far off', () => {
    for (const ahead of [-8, LAMP.reach + 12]) {
      const { run, wait } = meet('zipbug', ahead);
      expect(flashes(wait(1))).toBe(0);
      expect(run.gadgetsShown().lamp).toEqual([0, 1]);
    }
  });

  it('does nothing to Snapjaw', () => {
    const { wait, robot } = meet('snapjaw', 9);
    expect(flashes(wait(2))).toBe(0);
    expect(robot.trick).toBeNull();
  });

  it('does nothing at all without the lamp', () => {
    expect(meet('rivetron', 9, bare).wait(3).some((e) => e.type === 'robotTricked')).toBe(false);
  });

  it('makes rivets miss', () => {
    const hurt = (build: typeof bare) => {
      const { run, wait } = meet('rivetron', 10, build);
      wait(4);
      return 100 - run.health.value;
    };
    expect(hurt(withLamp)).toBeLessThan(hurt(bare));
  });

  it('tells whoever runs the robots, and waits to hear', () => {
    const { run, robot } = meet('rivetron', 9);
    run.robots.follow([{ ...robot, state: 'awake' }]);
    play(run, () => NO_CONTROLS, 0.5);
    expect(robot.trick).toBeNull();
    const flash = run.robots.claims.filter((claim) => claim.flash);
    expect(flash).toHaveLength(1);
    expect(isRobotHit({ level: 'green-hills', ...flash[0]! })).toBe(true);
    expect(isRobotHit({ level: 'green-hills', ...flash[0]!, flash: 'yes' })).toBe(false);
  });
});
