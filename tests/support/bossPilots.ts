/** Simple players for a boss fight: one that just shoots, and one that reads the warnings. */
import { STADIUM_PIT } from '../../shared/level/bigGrudge.ts';
import { ARENA_DIP } from '../../shared/level/clankosaurus.ts';
import { SPIT, type BossKind } from '../../shared/sim/boss/index.ts';
import type { ExploreRun, RunControls } from '../../shared/sim/exploreRun.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { fly } from './pilots.ts';

/** The place to hide in each arena, and how far left and right of it there's room to dodge. */
const HIDING: Record<BossKind, { start: number; middle: number; from: number; to: number }> = {
  clankosaurus: { start: ARENA_DIP.start, middle: (ARENA_DIP.floor + ARENA_DIP.floorEnd) / 2, from: -6, to: 19 },
  'big-grudge': { start: STADIUM_PIT.start, middle: (STADIUM_PIT.floor + STADIUM_PIT.floorEnd) / 2, from: -7, to: 20 },
};
const hiding = (run: ExploreRun) => HIDING[run.boss!.spec.kind];

/** Drives towards x and stops about there, braking in time. */
function goTo(run: ExploreRun, x: number, slack = 0.7): Partial<RunControls> {
  const { x: at, vx } = run.car.pose();
  const off = x - (at + vx * 0.35);
  return Math.abs(off) < slack ? {} : off > 0 ? { right: true } : { left: true };
}

/** Holds a height, in a helicopter. */
function flyAt(run: ExploreRun, height: number): Partial<RunControls> {
  return run.car.rotor ? { ...fly(run.car.rotor.heightAboveGround() < height) } : {};
}

/** Parks where it can see the core, and shoots. Never dodges. */
export const stander = (run: ExploreRun): RunControls => ({ ...NO_CONTROLS, fire: true, ...goTo(run, hiding(run).middle + 1), ...flyAt(run, 2) });

/** Hangs back at the far end, and shoots: how the first players beat it (2026-12-29). */
export const hangBack = (run: ExploreRun): RunControls => ({ ...NO_CONTROLS, fire: true, ...goTo(run, 2), ...flyAt(run, 2) });

/** Holds the drill against the boss's leg, and shoots. Never dodges. */
export const driller = (run: ExploreRun): RunControls => ({ ...NO_CONTROLS, fire: true, right: run.car.pose().x < run.boss!.state.x });

/** Where scrap in the air, and scrap about to be spat, will come down. */
function landings(run: ExploreRun): number[] {
  const boss = run.boss!;
  const spots = boss.lumps.map(({ x, y, vx, vy }) => x + (vx * (vy + Math.sqrt(vy * vy + 2 * SPIT.gravity * Math.max(0, y + 1)))) / SPIT.gravity);
  if (boss.state.attack === 'spit' && boss.state.aim) spots.push(boss.state.aim.x);
  return spots;
}

/** The nearest patch of ground with no scrap coming down on it. */
function clearPatch(run: ExploreRun): number {
  const { x } = run.car.pose();
  const { from, to } = hiding(run);
  const spots = landings(run);
  const worth = (at: number) => Math.min(5, ...spots.map((spot) => Math.abs(spot - at))) * 3 - Math.abs(at - x);
  return Array.from({ length: 25 }, (_, i) => Math.max(from, Math.min(to, x + i - 12))).reduce((best, at) => (worth(at) > worth(best) ? at : best));
}

/** Shoots, and does what each warning says. */
export const dodger = (run: ExploreRun): RunControls => dodge(run);

/** The same, with something that only reaches `reachM`: whenever nothing is coming, it drives up close enough. */
export const closeDodger = (reachM: number) => (run: ExploreRun): RunControls => dodge(run, reachM);

function dodge(run: ExploreRun, reachM = Infinity): RunControls {
  const boss = run.boss!;
  const { x } = run.car.pose();
  const { phase, attack } = boss.state;
  const { start, middle } = hiding(run);
  const busy = phase === 'warning' || phase === 'attacking';
  const base = { ...NO_CONTROLS, fire: true };
  if (busy && attack === 'charge') return { ...base, ...(run.car.rotor ? { lift: true } : goTo(run, middle)) };
  if (busy && (attack === 'stomp' || attack === 'sweep' || attack === 'snap')) return { ...base, ...goTo(run, Math.min(x, middle)), ...flyAt(run, 6) };
  // Out from over its fire, whichever way is shorter.
  if (busy && attack === 'flame') return { ...base, ...goTo(run, x < boss.state.x ? x - 6 : x + 6), ...flyAt(run, 7) };
  if (busy && attack === 'pounce') return { ...base, ...goTo(run, x < start - 6 ? x - 6 : middle), ...flyAt(run, 7) };
  // It aims where you're going until just before it spits. Hold still until then, and go.
  const tracking = attack === 'spit' && boss.spec.warning.spit! - boss.state.timer > SPIT.lockSeconds;
  if (tracking && boss.lumps.length === 0) return { ...base, ...flyAt(run, 2) };
  if (attack === 'spit' || boss.lumps.length > 0) return { ...base, ...goTo(run, clearPatch(run), 0.3), ...flyAt(run, 2) };
  const off = x - boss.state.x;
  if (Math.abs(off) > reachM) return { ...base, ...goTo(run, boss.state.x + Math.sign(off) * (reachM - 1)), ...flyAt(run, 2) };
  return { ...base, ...(Number.isFinite(reachM) ? {} : goTo(run, middle)), ...flyAt(run, 2) };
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
