/** Simple players for the Clankosaurus fight: one that just shoots, and one that reads the warnings. */
import { ARENA_DIP } from '../../shared/level/clankosaurus.ts';
import type { ExploreRun, RunControls } from '../../shared/sim/exploreRun.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';

const DIP_MIDDLE = (ARENA_DIP.floor + ARENA_DIP.floorEnd) / 2;

/** Drives towards x and stops about there, braking in time. */
function goTo(run: ExploreRun, x: number, slack = 0.7): Partial<RunControls> {
  const { x: at, vx } = run.car.pose();
  const off = x - (at + vx * 0.35);
  return Math.abs(off) < slack ? {} : off > 0 ? { right: true } : { left: true };
}

/** Holds a height, in a helicopter. */
function flyAt(run: ExploreRun, height: number): Partial<RunControls> {
  return run.car.rotor ? { lift: run.car.rotor.heightAboveGround() < height } : {};
}

/** Parks where it can see the core, and shoots. Never dodges. */
export const stander = (run: ExploreRun): RunControls => ({ ...NO_CONTROLS, fire: true, ...goTo(run, 12.5), ...flyAt(run, 2) });

/** Holds the drill against the boss's leg, and shoots. Never dodges. */
export const driller = (run: ExploreRun): RunControls => ({ ...NO_CONTROLS, fire: true, right: run.car.pose().x < run.boss!.state.x });

/** The nearer way out from under the scrap. */
const clearOf = (x: number) => (x > DIP_MIDDLE ? x - 6 : x + 6);

/** Shoots, and does what each warning says. */
export function dodger(run: ExploreRun): RunControls {
  const boss = run.boss!;
  const { x } = run.car.pose();
  const { phase, attack } = boss.state;
  const busy = phase === 'warning' || phase === 'attacking';
  const base = { ...NO_CONTROLS, fire: true };
  if (busy && attack === 'charge') return { ...base, ...(run.car.rotor ? { lift: true } : goTo(run, DIP_MIDDLE)) };
  if (busy && (attack === 'stomp' || attack === 'sweep')) return { ...base, ...goTo(run, Math.min(x, DIP_MIDDLE)), ...flyAt(run, 6) };
  // Scrap comes down where you were when the jaw opened: be somewhere else.
  if (busy && attack === 'spit') return { ...base, ...goTo(run, clearOf(boss.state.aim!.x), 0.2), ...flyAt(run, 2) };
  if (boss.lumps.length > 0) return { ...base, ...flyAt(run, 2) };
  return { ...base, ...goTo(run, DIP_MIDDLE), ...flyAt(run, 2) };
}

export interface FightResult {
  won: boolean;
  seconds: number;
  wrecks: number;
  hurt: number;
}

/** One player against the boss, until it's beaten or time runs out. */
export function fight(run: ExploreRun, play: (run: ExploreRun) => RunControls, most = 600): FightResult {
  const result = { won: false, seconds: 0, wrecks: 0, hurt: 0 };
  for (; result.seconds < most && !run.finished; result.seconds += 1 / 60) {
    for (const e of run.step(play(run), 1 / 60)) {
      if (e.type === 'wrecked') result.wrecks++;
      if (e.type === 'hurt') result.hurt += e.amount;
    }
  }
  result.won = run.finished;
  return result;
}
