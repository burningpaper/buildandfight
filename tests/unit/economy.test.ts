/**
 * Many levels in a row, through the real rules and the real caches: does a new
 * player still finish the collection, is there always something to fire, and is
 * there always something left to build? One level's tests can't see any of it.
 *
 * A level is twenty turns of driving. A weapon fitted twice fires two charges
 * in that time and one fitted once fires one, which is what the players' own
 * fights came to. Whoever plays goes to the workbench when they've run dry.
 */
import { describe, expect, it } from 'vitest';
import { cachesIn } from '../../shared/level/caches.ts';
import { LONG_LEVELS } from '../../shared/level/registry.ts';
import { WEAPON_IDS, WEAPONS, type WeaponId } from '../../shared/pieces.ts';
import { builtWeapons, canMakeCharge, isBuilt, makeCharge, reloadWeapon, useAmmo } from '../../shared/rules/ammo.ts';
import { buildWeapon, emptyCollection, openCache, refillCaches, type Collection } from '../../shared/rules/collection.ts';

const TURNS = 20;
const CAREERS = 30;

interface Player {
  /** The share of a level's caches they open. */
  finds: number;
  /** 1 fires as much as the players do now. */
  fires: number;
}

interface Level {
  built: number;
  /** The share of it with weapons aboard and every one of them empty. */
  dry: number;
  ruined: number;
}

/** The same numbers every time. */
function dice(seed: number): () => number {
  let at = seed;
  return () => (at = (at * 1664525 + 1013904223) >>> 0) / 2 ** 32;
}

function career(first: Collection, { finds, fires }: Player, levels: number, seed: number): Level[] {
  const random = dice(seed);
  let has = first;
  let aboard: WeaponId[] = [];

  /** Builds and makes all they can, fits the two weapons with most in them, and loads them. */
  const garage = () => {
    for (const weapon of WEAPON_IDS) {
      has = buildWeapon(has, weapon).collection;
      while (canMakeCharge(has, weapon)) has = makeCharge(has, weapon).owner;
    }
    const worth = (weapon: WeaponId) => has.ammo[weapon]!.left + (has.charges[weapon] ?? 0);
    aboard = builtWeapons(has).sort((a, b) => worth(b) - worth(a)).slice(0, 2);
    for (const weapon of aboard) if (has.ammo[weapon]!.left < 0.05) has = reloadWeapon(has, weapon, has.ammo[weapon]!.reloads).owner;
  };
  const hasAmmo = (weapon: WeaponId) => isBuilt(has, weapon) && has.ammo[weapon]!.left > 0;

  return Array.from({ length: levels }, (_, n) => {
    const level = LONG_LEVELS[n % LONG_LEVELS.length]!.id;
    const finding = cachesIn(level).filter(() => random() < finds).map(({ id }) => ({ id, turn: Math.floor(random() * TURNS) }));
    let [dry, ruined] = [0, 0];
    garage();
    for (let turn = 0; turn < TURNS; turn++) {
      for (const { id } of finding.filter((one) => one.turn === turn)) has = openCache(has, id, random, aboard).collection;
      if (aboard.length > 0 && !aboard.some(hasAmmo)) garage();
      if (aboard.length > 0 && !aboard.some(hasAmmo)) dry++;
      aboard.filter(hasAmmo).forEach((weapon) => {
        const ammo = has.ammo[weapon]!;
        const used = (fires * (weapon === aboard[0] ? 2 : 1)) / TURNS;
        const after = useAmmo(has, { weapon, ...ammo, left: Math.max(0, ammo.left - used) });
        has = after.owner;
        if (after.ruined) ruined++;
      });
    }
    has = refillCaches(has, level);
    return { built: builtWeapons(has).length, dry: dry / TURNS, ruined };
  });
}

const careers = (first: Collection, player: Player, levels: number) => Array.from({ length: CAREERS }, (_, i) => career(first, player, levels, i * 7919 + 3));
const mean = (numbers: number[]) => numbers.reduce((sum, n) => sum + n, 0) / numbers.length;
const middle = (numbers: number[]) => [...numbers].sort((a, b) => a - b)[Math.floor(numbers.length / 2)]!;
const everything = WEAPON_IDS.reduce((has, weapon) => buildWeapon({ ...has, foundPieces: [...has.foundPieces, ...WEAPONS[weapon]] }, weapon).collection, emptyCollection());

describe('a new player, level after level', () => {
  const thorough = careers(emptyCollection(), { finds: 1, fires: 1 }, 60);

  it('has every weapon at once after about one trip through both worlds', () => {
    const levels = thorough.map((one) => one.findIndex(({ built }) => built === WEAPON_IDS.length) + 1);
    expect(levels).not.toContain(0);
    expect(middle(levels)).toBeGreaterThan(18);
    expect(middle(levels)).toBeLessThan(32);
  });

  it('gets there too when they drive past a third of the caches', () => {
    const levels = careers(emptyCollection(), { finds: 0.7, fires: 1 }, 80).map((one) => one.findIndex(({ built }) => built === WEAPON_IDS.length) + 1);
    expect(levels).not.toContain(0);
  });

  it('can nearly always fire something, in the first twenty levels as later', () => {
    expect(mean(thorough.flatMap((one) => one.slice(0, 20).map(({ dry }) => dry)))).toBeLessThan(0.02);
    expect(mean(thorough.flatMap((one) => one.slice(20).map(({ dry }) => dry)))).toBeLessThan(0.02);
  });
});

describe('a player with everything', () => {
  it('always has something to build again, and never falls far behind', () => {
    const levels = careers(everything, { finds: 1, fires: 1 }, 60).flat();
    expect(mean(levels.map(({ ruined }) => ruined))).toBeGreaterThan(0.2);
    expect(mean(levels.map(({ ruined }) => ruined))).toBeLessThan(0.6);
    expect(mean(levels.map(({ built }) => built))).toBeGreaterThan(10);
  });

  it('who fires half as much again still has something to fire', () => {
    expect(mean(careers(everything, { finds: 1, fires: 1.5 }, 60).flat().map(({ dry }) => dry))).toBeLessThan(0.05);
  });
});
