/**
 * Whole levels with a silly weapon (Stage 139), for the balance tests. It's
 * asked of ten weapons over eleven levels, so it's shared out between a few
 * test files (balance-silly-*.test.ts) that run side by side.
 */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { CLANKOSAURUS_ARENA } from '../../shared/level/clankosaurus.ts';
import { LONG_LEVELS } from '../../shared/level/registry.ts';
import { BACK_GUNS, NOSE_GUNS, type GunId } from '../../shared/parts.ts';
import { switchBody } from '../../shared/rules/build.ts';
import { ExploreRun } from '../../shared/sim/exploreRun.ts';
import { SILLY, type SillyId } from '../../shared/sim/silly/index.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { closeDodger, fight } from './bossPilots.ts';
import { FENCED, LOW_M, P1_SAW_CAR, P2_SAW_FLYER, TWO_CANNON_CAR, closeFighter, fighter, flying, pilot, rusher } from './pilots.ts';
import { playLevel, type Player } from './play.ts';

/**
 * Levels a weapon may let somebody rush in three minutes with Fire held. Two
 * cannons rush none in three minutes but five in three minutes twenty, so
 * this is about being twenty seconds quicker, not a way round the fights.
 */
const RUSHED_MOST = 3;
/** Any weapon that reaches at least this far can be fought with from the usual distance, metres. */
const USUAL_REACH_M = 11;

/** What the car drives up to when a boss leaves it room, metres. */
const BOSS_FROM_M = 7;
const onNose = (weapon: GunId) => NOSE_GUNS.some((gun) => gun === weapon);
const onBack = (weapon: GunId) => BACK_GUNS.some((gun) => gun === weapon);

/** This weapon where it goes: in place of the cannons, or on the nose or back as well as them. */
export function armedWith(build: Build, weapon: GunId): Build {
  if (onNose(weapon)) return { ...build, parts: { ...build.parts, nose: weapon } };
  if (onBack(weapon)) return { ...build, parts: { ...build.parts, back: weapon } };
  const parts = Object.fromEntries(Object.entries(build.parts).map(([mount, part]) => [mount, part === 'cannon' ? weapon : part]));
  return { ...build, parts } as Build;
}

const lowRusher: Player = (run) => ({ ...pilot(LOW_M, true)(run), boost: true });

export function describeSillyLevels(weapons: readonly SillyId[]): void {
  describe.each(weapons)('a vehicle with the %s', (weapon) => {
    const car = armedWith(P1_SAW_CAR, weapon);
    const flyer = armedWith(P2_SAW_FLYER, weapon);
    const reach = onNose(weapon) ? Infinity : SILLY[weapon].rangeM;
    const fights = reach < USUAL_REACH_M ? closeFighter(reach) : fighter;

    it.each([['car', car, rusher], ['walker', switchBody(car, 'walker'), rusher], ['helicopter', flyer, lowRusher]] as const)('hardly ever wins by just driving: %s', (_name, build, player) => {
      const rushed = LONG_LEVELS.filter((level) => playLevel(build, level, player, level.id === 'deep-sea' ? 120 : 180).run.finished);
      expect(rushed.length, rushed.map((level) => level.id).join()).toBeLessThanOrEqual(RUSHED_MOST);
    }, 240_000);

    it.each([['car', car, fights], ['helicopter', flyer, flying(fights)]] as const)('wins every level by stopping to fight: %s', (_name, build, player) => {
      for (const level of LONG_LEVELS) {
        const { run, wrecks } = playLevel(build, level, player, FENCED.seconds);
        expect(run.finished, level.id).toBe(true);
        expect(wrecks, level.id).toBeLessThanOrEqual(FENCED.wrecks);
      }
    }, 240_000);

    // Popcorn and music are for crowds: neither gets near enough to a boss for long, so they need a cannon along.
    it('beats Clankosaurus, after a fight', () => {
      const armed = armedWith(TWO_CANNON_CAR, weapon);
      const build: Build = reach < USUAL_REACH_M ? { ...armed, parts: { ...armed.parts, bonnet: 'cannon' } } : armed;
      const { won, seconds } = fight(new ExploreRun(build, CLANKOSAURUS_ARENA, defaultTuning(), 'me'), closeDodger(BOSS_FROM_M), 600);
      expect(won).toBe(true);
      expect(seconds).toBeGreaterThan(90);
    }, 100_000);
  });
}
