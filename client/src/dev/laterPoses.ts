/**
 * How the five robots of the later levels are posed in the robot gallery.
 * Each function sets the fields the simulation would, on a loop, so that a
 * warning is seen filling up and an attack is seen from start to finish.
 */
import { CHATTERBOX, MOLTWORM, RIVETRON, SAUCERER, STORMPUFF, type Robot, type RobotKind } from '../../../shared/sim/robots/index.ts';

type Pose = (robot: Robot) => void;
interface Poses {
  warning: Pose;
  attack: Pose;
  /** When to aim for it. */
  weak: Pose;
}

/** A warning that fills, holds a moment, and starts again. */
function warn(seconds: number): Pose {
  return (robot) => {
    robot.state = 'warning';
    if (robot.timer > seconds + 0.4) robot.timer = 0;
  };
}

function stun(seconds: number): Pose {
  return (robot) => {
    robot.state = 'stunned';
    if (robot.timer > seconds) robot.timer = 0;
    robot.open = seconds - robot.timer;
  };
}

/** Clattering back and forth, with a mouthful at each end. */
function clatter(robot: Robot): void {
  robot.state = 'busy';
  const lap = robot.timer % 2.4;
  const chewing = lap % 1.2 > 0.8;
  const run = Math.min(1, (lap % 1.2) / 0.8);
  robot.facing = lap < 1.2 ? -1 : 1;
  robot.x = robot.homeX + robot.facing * (run * 2 - 1) * 1.1;
  robot.recoil = chewing ? 0.3 : 0;
}

/** Three rivets, then a reload. */
function rivets(robot: Robot): void {
  const lap = robot.timer % 2.4;
  const firing = lap < RIVETRON.rivets * RIVETRON.rivetGap;
  robot.state = firing ? 'busy' : 'awake';
  robot.shots = firing ? 1 + Math.floor(lap / RIVETRON.rivetGap) : 0;
  robot.open = firing ? 0 : 2.4 - lap;
}

function strike(robot: Robot): void {
  if (robot.timer > 1.5) robot.timer = 0;
  robot.state = robot.timer < STORMPUFF.flashSeconds ? 'busy' : 'awake';
}

function hold(robot: Robot): void {
  Object.assign(robot, { state: 'busy', holding: true, open: 0.2 });
}

/** Out of the ground, over, and flat out on the other side. */
function erupt(robot: Robot): void {
  const lying = 1.6;
  if (robot.timer > MOLTWORM.airSeconds + lying) robot.timer = 0;
  if (robot.state === 'stunned' && robot.timer < MOLTWORM.airSeconds) robot.state = 'busy';
  const across = robot.facing * 2.5;
  Object.assign(robot, { fromX: robot.homeX - across, toX: robot.homeX + across, leapHeight: MOLTWORM.height });
  // The gallery's clock runs on through the landing; the simulation's starts again.
  const t = Math.min(1, robot.timer / MOLTWORM.airSeconds);
  robot.x = robot.fromX + (robot.toX - robot.fromX) * t;
  robot.lift = 4 * robot.leapHeight * t * (1 - t);
  robot.state = t < 1 ? 'busy' : 'stunned';
  robot.open = t < 1 ? 0 : MOLTWORM.airSeconds + lying - robot.timer;
}

function outOfBreath(robot: Robot): void {
  stun(MOLTWORM.dizzySeconds)(robot);
  Object.assign(robot, { x: robot.homeX + robot.facing * 2.5, fromX: robot.homeX - robot.facing * 2.5, toX: robot.homeX + robot.facing * 2.5, leapHeight: MOLTWORM.height });
}

function bare(robot: Robot): void {
  robot.open = 1;
}

export const LATER_POSES: Partial<Record<RobotKind, Poses>> = {
  chatterbox: { warning: warn(CHATTERBOX.warning), attack: clatter, weak: stun(CHATTERBOX.dizzySeconds) },
  rivetron: { warning: warn(RIVETRON.warning), attack: rivets, weak: (robot) => (robot.open = 1) },
  stormpuff: { warning: warn(STORMPUFF.warning), attack: strike, weak: bare },
  saucerer: {
    warning: (robot) => {
      warn(SAUCERER.warning)(robot);
      robot.open = 1;
    },
    attack: hold,
    weak: stun(SAUCERER.dizzySeconds),
  },
  moltworm: { warning: warn(MOLTWORM.warning), attack: erupt, weak: outOfBreath },
};
