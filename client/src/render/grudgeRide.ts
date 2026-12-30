/** How the squashed cars lift and tip Big Grudge as he drives over them. Only for show: he's hit where he always was, give or take half a metre. */
import { wreckHeightAt } from '../../../shared/level/bigGrudge.ts';
import { GRUDGE_WHEEL, type BossState } from '../../../shared/sim/boss/index.ts';

/** `up`, metres, and `roll`, radians: positive lifts his nose. */
export function grudgeRide({ x, y, facing }: Pick<BossState, 'x' | 'y' | 'facing'>): { up: number; roll: number } {
  // In the air he only meets them as he comes down.
  const lift = (ahead: number) => Math.max(0, wreckHeightAt(x + facing * ahead) - y);
  const front = lift(GRUDGE_WHEEL.front.ahead);
  const back = lift(GRUDGE_WHEEL.back.ahead);
  return { up: (front + back) / 2, roll: Math.atan((front - back) / (GRUDGE_WHEEL.front.ahead - GRUDGE_WHEEL.back.ahead)) };
}
