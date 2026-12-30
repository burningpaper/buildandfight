/** Someone who waits for the train, gets on, and rides it: how Train Yard asks to be played. */
import { YARD } from '../../shared/level/trainYard.ts';
import type { ExploreRun, RunControls } from '../../shared/sim/exploreRun.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { fly } from './pilots.ts';

/** Slows down this far before the edge, and stops this close to it, metres. */
const SLOW_FROM_M = 26;
const WAIT_FROM_M = 6;
const ON_BOARD_M = 4.5;
const DRIVE_OFF_M = 1;

const lines = Object.values(YARD.lines).flatMap((line) => ('parts' in line ? line.parts : [line]));

/** Whether there's a wagon at the edge now, with room for a car on it. */
function trainIsIn(run: ExploreRun, edge: number, y: number): boolean {
  const covers = (x: number) => run.movers.movers.some((mover) => {
    const [first, last] = [mover.def.top[0]!, mover.def.top.at(-1)!];
    return x > mover.x + first[0] && x < mover.x + last[0] && Math.abs(mover.y + first[1] - y) < 0.6;
  });
  return covers(edge + 0.2) && covers(edge - 2.5);
}

const onHighBridge = (x: number, y: number) => x < YARD.lines.bridge.express.from && y > YARD.lines.bridge.top - 0.5 && x > YARD.lines.bridge.liftX;

/** Goes at about this speed. */
function at(run: ExploreRun, speed: number): RunControls {
  const { vx } = run.car.pose();
  return { ...NO_CONTROLS, right: vx < speed, left: vx > speed + 2 };
}

export function patient(run: ExploreRun): RunControls {
  const { x, y } = run.car.pose();
  // The train up on the high bridge stands still: drive over it.
  if (onHighBridge(x, y)) return { ...NO_CONTROLS, right: true };
  const line = lines.find((l) => x > l.from - SLOW_FROM_M && x < l.to + 2);
  if (!line) return { ...NO_CONTROLS, right: true };
  if (x < line.from - WAIT_FROM_M) return at(run, 5);
  if (x < line.from + ON_BOARD_M) {
    if (x < line.from - 2 && !trainIsIn(run, line.from, line.y)) return at(run, 0);
    return at(run, line.speed + 4);
  }
  // Coming in: drive off.
  if (x > line.to - DRIVE_OFF_M) return { ...NO_CONTROLS, right: true };
  // On board: let the train do it.
  return NO_CONTROLS;
}

/** Waits on the lift, rides up to the high bridge, and drives over the train with the chest. Start it at the flag before the lift. */
export function chestSeeker(run: ExploreRun): RunControls {
  const { liftX, top } = YARD.lines.bridge;
  const { x, y } = run.car.pose();
  const lift = run.movers.movers.find((mover) => mover.def.id.endsWith('-lift'))!;
  const low = (speed: number) => ({ ...at(run, speed), ...fly(run.car.rotor ? run.car.rotor.heightAboveGround() < 1.2 : false) });
  if (y > top - 0.5) return low(x < liftX + 3.5 && lift.y < top - 0.15 ? 0 : 7);
  if (x < liftX - 5.5) return low(4);
  if (x < liftX - 3.9) return low(lift.y < top - 5.8 ? 6 : 0);
  if (x < liftX + 4) return low(Math.max(0, Math.min(4, (liftX + 0.5 - x) * 2)));
  return low(9);
}
