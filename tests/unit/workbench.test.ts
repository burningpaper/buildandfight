/** What the workbench, its button in the garage and the map say about weapon pieces (Stages 101 and 104). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { benchNews, benchWeapon, chestsLeftIn, newPieces, pagesWithNews, pieceCount, piecesLeft, weaponToShow, whereToStart } from '../../client/src/ui/workbenchView.ts';
import { markPiecesSeen, seenPieces } from '../../client/src/ui/seenPieces.ts';
import { RELOADS } from '../../shared/ammo.ts';
import { LEVELS } from '../../shared/level/levels.ts';
import { LONG_LEVELS } from '../../shared/level/registry.ts';
import { WEAPONS, WEAPON_IDS, type PieceId } from '../../shared/pieces.ts';
import { useAmmo } from '../../shared/rules/ammo.ts';
import { buildWeapon, emptyCollection, type Collection } from '../../shared/rules/collection.ts';

const isLong = (id: string) => LONG_LEVELS.some((level) => level.id === id);
const having = (...foundPieces: PieceId[]): Collection => ({ ...emptyCollection(), foundPieces });

describe('a weapon on the workbench', () => {
  it('names its pieces, found or not', () => {
    const laser = benchWeapon(having('laser-2', 'launcher-1'), 'laser');
    expect(laser).toMatchObject({ name: 'Laser cannon', state: 'collecting', found: 1 });
    expect(laser.pieces.map(({ name, found }) => [name, found])).toEqual([['Battery', false], ['Mirror', true], ['Lens', false], ['Barrel', false]]);
    expect(pieceCount(laser)).toBe('1 of 4');
    expect(piecesLeft(laser)).toBe('3 more pieces to find');
    expect(piecesLeft(benchWeapon(having('laser-1', 'laser-2', 'laser-3'), 'laser'))).toBe('1 more piece to find');
  });

  it('is next when it was picked, and only one ever is', () => {
    const next = (collection: Collection) => WEAPON_IDS.filter((id) => benchWeapon(collection, id).isNext);
    expect(next({ ...having('laser-1'), goal: 'launcher' })).toEqual(['launcher']);
    expect(next(having('launcher-1'))).toEqual(['launcher']);
  });

  it('is shown first if it can be built, then if a piece is new, then if it is next', () => {
    const goal = 'launcher' as const;
    expect(weaponToShow({ ...having(...WEAPONS.laser), goal }, [])).toBe('laser');
    expect(weaponToShow({ ...having('laser-1'), goal }, ['laser-1'])).toBe('laser');
    expect(weaponToShow({ ...having('laser-1'), goal }, [])).toBe('launcher');
    const everything = { ...having(...WEAPON_IDS.flatMap((id) => WEAPONS[id])), foundParts: [...WEAPON_IDS] };
    expect(weaponToShow(everything, [])).toBe(WEAPON_IDS[0]);
  });

  it('is ready with a full set, and then built', () => {
    const full = having(...WEAPONS.launcher);
    expect(benchWeapon(full, 'launcher').state).toBe('ready');
    const { collection } = buildWeapon(full, 'launcher');
    expect(benchWeapon(collection, 'launcher')).toMatchObject({ state: 'built', found: 5 });
    expect(benchWeapon(collection, 'laser').state).toBe('collecting');
  });
});

describe('the Workbench button', () => {
  it('counts pieces not looked at yet, and only those', () => {
    expect(benchNews(emptyCollection(), [])).toEqual({ badge: '', label: 'Workbench' });
    expect(benchNews(having('laser-1'), [])).toEqual({ badge: '1', label: 'Workbench. 1 new piece!' });
    expect(benchNews(having('laser-1', 'laser-2', 'launcher-1'), ['laser-1'])).toEqual({ badge: '2', label: 'Workbench. 2 new pieces!' });
    expect(benchNews(having('laser-1'), ['laser-1']).badge).toBe('');
    expect(newPieces(['laser-1', 'laser-2'], ['laser-2'])).toEqual(['laser-1']);
  });

  it('says a weapon can be built, seen or not, until it is', () => {
    const full = having(...WEAPONS.laser);
    expect(benchNews(full, WEAPONS.laser)).toEqual({ badge: 'Build!', label: 'Workbench. You can build the laser cannon!' });
    expect(benchNews(having(...WEAPONS.laser, ...WEAPONS.launcher), []).label).toBe('Workbench. You can build the laser cannon and the rocket launcher!');
    expect(benchNews(buildWeapon(full, 'laser').collection, WEAPONS.laser).badge).toBe('');
  });
});

describe('ammunition on the Workbench button', () => {
  const laser = buildWeapon(having(...WEAPONS.laser), 'laser').collection;
  const seen = WEAPONS.laser;
  const empty: Collection = { ...laser, ammo: { laser: { made: 1, reloads: 1, left: 0 } } };

  it('says when a weapon can be reloaded, and when ammunition can be made', () => {
    expect(benchNews({ ...empty, charges: { laser: 1 } }, seen)).toEqual({ badge: 'Reload!', label: 'Workbench. You can reload the laser cannon!' });
    expect(benchNews({ ...laser, ammoParts: { 'laser-ammo-1': 1, 'laser-ammo-2': 1 } }, [])).toEqual({ badge: 'Ammo!', label: 'Workbench. You can make ammo for the laser cannon!' });
    expect(benchNews({ ...laser, ammoParts: { 'laser-ammo-1': 3 } }, seen).badge).toBe('');
    // A full weapon has no room for it.
    expect(benchNews({ ...laser, charges: { laser: 1 } }, seen).badge).toBe('');
  });

  it('comes after a weapon to build, and the bench opens where the news is', () => {
    const both: Collection = { ...empty, foundPieces: [...laser.foundPieces, ...WEAPONS.pie], charges: { laser: 1 } };
    expect(benchNews(both, []).badge).toBe('Build!');
    expect(pagesWithNews(both)).toEqual({ weapons: true, ammo: true });
    expect(whereToStart(both, [])).toBe('weapons');
    expect(whereToStart({ ...empty, charges: { laser: 1 } }, [])).toBe('ammo');
    expect(whereToStart(laser, ['laser'])).toBe('weapons');
  });

  it('opens at Ammo for an empty weapon on the vehicle, whatever else there is', () => {
    expect(whereToStart(empty, ['cannon', 'laser'])).toBe('ammo');
    expect(whereToStart(empty, ['cannon'])).toBe('weapons');
  });
});

describe('the map', () => {
  it('counts the purple chests still shut in every long level, and says nothing of the others', () => {
    for (const { id } of LEVELS) expect(chestsLeftIn(id, []), id).toEqual(isLong(id) ? { left: 3, all: 3 } : null);
    expect(chestsLeftIn('green-hills', ['under-the-road', 'dune-lookout'])).toEqual({ left: 2, all: 3 });
    expect(chestsLeftIn('green-hills', ['under-the-road', 'meadow-lookout', 'valley-lookout'])).toEqual({ left: 0, all: 3 });
  });
});

describe('remembering which pieces were seen', () => {
  const player = { ...having('laser-1'), id: 'p1' as const, startedAt: 5 };
  beforeEach(() => {
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('is for one player, in one game', () => {
    expect(seenPieces(player)).toEqual([]);
    markPiecesSeen(player);
    expect(seenPieces(player)).toEqual(['laser-1']);
    expect(seenPieces({ ...player, id: 'p2' })).toEqual([]);
    expect(seenPieces({ ...player, startedAt: 6 })).toEqual([]);
  });

  it('has them new again once the weapon has been ruined', () => {
    const built = { ...player, ...buildWeapon(having(...WEAPONS.laser, 'launcher-1'), 'laser').collection };
    markPiecesSeen(built);
    expect(seenPieces(built)).toEqual([...WEAPONS.laser, 'launcher-1']);
    // Fired down to nothing on its last reload, and then the first piece is found again.
    const last = { ...built, ammo: { laser: { made: 1, reloads: RELOADS, left: 0.1 } } };
    const { ruined, owner } = useAmmo(last, { weapon: 'laser', made: 1, reloads: RELOADS, left: 0 });
    expect(ruined).toBe(true);
    const again = { ...owner, foundPieces: [...owner.foundPieces, 'laser-1' as const] };
    expect(seenPieces(again)).toEqual(['launcher-1']);
    expect(newPieces(again.foundPieces, seenPieces(again))).toEqual(['laser-1']);
    markPiecesSeen(again);
    expect(seenPieces(again)).toEqual(['launcher-1', 'laser-1']);
  });

  it('still knows what was seen before weapons could be ruined', () => {
    localStorage.setItem('bnf.seenPieces.p1', JSON.stringify({ startedAt: 5, pieces: ['laser-1'] }));
    expect(seenPieces(player)).toEqual(['laser-1']);
  });

  it('does without storage, and with rubbish in it', () => {
    localStorage.setItem('bnf.seenPieces.p1', '{ not json');
    expect(seenPieces(player)).toEqual([]);
    localStorage.setItem('bnf.seenPieces.p1', JSON.stringify({ startedAt: 5, pieces: ['laser-1', 'banana'] }));
    expect(seenPieces(player)).toEqual(['laser-1']);
    vi.stubGlobal('localStorage', undefined);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(seenPieces(player)).toEqual([]);
    markPiecesSeen(player);
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });
});
