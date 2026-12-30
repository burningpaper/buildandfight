/** What the workbench, its button in the garage and the map say about weapon pieces (Stages 101 and 104). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { benchNews, benchWeapon, newPieces, pieceCount, pieceHiddenIn } from '../../client/src/ui/workbenchView.ts';
import { markPiecesSeen, seenPieces } from '../../client/src/ui/seenPieces.ts';
import { CACHES } from '../../shared/level/caches.ts';
import { LEVELS } from '../../shared/level/levels.ts';
import { WEAPONS, type PieceId } from '../../shared/pieces.ts';
import { buildWeapon, emptyCollection, type Collection } from '../../shared/rules/collection.ts';

const having = (...foundPieces: PieceId[]): Collection => ({ ...emptyCollection(), foundPieces });

describe('a weapon on the workbench', () => {
  it('names the pieces found, and the level each of the others hides in', () => {
    const laser = benchWeapon(having('laser-2', 'launcher-1'), 'laser');
    expect(laser).toMatchObject({ name: 'Laser cannon', state: 'collecting', found: 1 });
    expect(laser.pieces.map(({ name, found }) => [name, found])).toEqual([['Battery', false], ['Mirror', true], ['Lens', false], ['Barrel', false]]);
    expect(laser.pieces[0]!.level).toBe('Green Hills');
    expect(pieceCount(laser)).toBe('1 of 4');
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

describe('the map', () => {
  it('marks the levels that hide a piece, and no others', () => {
    const marked = LEVELS.filter((level) => pieceHiddenIn(level.id, []) !== null).map((level) => level.id);
    expect(marked.sort()).toEqual(CACHES.map((cache) => cache.level).sort());
    expect(pieceHiddenIn('green-hills', [])).toBe('hidden');
    expect(pieceHiddenIn('green-hills', ['laser-1'])).toBe('found');
    expect(pieceHiddenIn('clankosaurus', [])).toBeNull();
  });
});

describe('remembering which pieces were seen', () => {
  const player = { id: 'p1' as const, startedAt: 5, foundPieces: ['laser-1'] as PieceId[] };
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
