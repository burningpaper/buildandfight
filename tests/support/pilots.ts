/** Simple players for checking how hard the levels are. */
import type { Build } from '../../shared/build.ts';
import { PEAK } from '../../shared/level/frozenPeak.ts';
import { HILLS } from '../../shared/level/greenHills.ts';
import { switchBody } from '../../shared/rules/build.ts';
import type { ExploreRun, RunControls } from '../../shared/sim/exploreRun.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { starterFull } from './physicsHarness.ts';

/** The booster gaps on each level, by where the ramp starts and where its lip is. */
const GAPS: Record<string, readonly { rampStart: number; lip: number }[]> = {
  'green-hills': HILLS.gaps,
  'frozen-peak': PEAK.gaps,
};

/** Boosts over every gap, and through sinking sand. */
function boosting(run: ExploreRun): boolean {
  const { x } = run.car.pose();
  return run.car.inSinkingSand() || (GAPS[run.data.id] ?? []).some((gap) => x > gap.rampStart + 1 && x < gap.lip);
}

export const driver = (run: ExploreRun): RunControls => ({ ...NO_CONTROLS, right: true, boost: boosting(run) });
export const gunner = (run: ExploreRun): RunControls => ({ ...driver(run), fire: true });

export const heli = switchBody(starterFull, 'helicopter');
export const walker = switchBody(starterFull, 'walker');

/**
 * The players' own helicopters, as saved on 2026-12-29. They found holes the
 * simple builds never did, so every new fight is tried with them too.
 */
const flyer = (parts: Build['parts']): Build => ({ parts: { middle: 'cabin', back: 'booster', ...parts }, springs: {}, body: 'helicopter' });
export const SHIELD_FLYER = flyer({ rearDeck: 'engine', bonnet: 'cannon', cabinRoof: 'wing', nose: 'shield', rotor: 'turbo' });
export const TWO_CANNON_FLYER = flyer({ rearDeck: 'cannon', cabinRoof: 'cannon', bonnet: 'engine', nose: 'drill' });

/** The car Player 1 beat Clankosaurus with from the far end of the arena (2026-12-29). */
export const TWO_CANNON_CAR: Build = {
  parts: { middle: 'cabin', bonnet: 'cannon', rearDeck: 'cannon', nose: 'shield', back: 'booster', rearAxle: 'wheel', frontAxle: 'wheel' },
  springs: {},
};

/** Flies this high above the ground, and comes down low to fight Snapjaw. */
export function pilot(height: number, fire: boolean) {
  return (run: ExploreRun): RunControls => {
    const boss = run.robots.robots.find((r) => r.kind === 'snapjaw')!;
    const nearBoss = boss.state !== 'destroyed' && boss.x - run.car.pose().x < 22;
    const wanted = nearBoss ? 1 : height;
    return { ...NO_CONTROLS, right: true, fire, lift: run.car.rotor!.heightAboveGround() < wanted };
  };
}
export const HIGH_M = 20;
export const LOW_M = 2;
