/**
 * Weapons built from pieces (Stage 101): each player finds their own, a piece
 * counts once, and a full set makes its weapon exactly once.
 */
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { CACHES } from '../../shared/level/caches.ts';
import { chestById } from '../../shared/level/chests.ts';
import { PARTS } from '../../shared/parts.ts';
import { PIECE_IDS, PIECE_NAMES, WEAPONS, WEAPON_IDS, weaponOf, type WeaponId } from '../../shared/pieces.ts';
import type { ProfileId } from '../../shared/profile.ts';
import { buildWeapon, canBuild, emptyCollection, openCache, openedCaches, ownedParts, sanitiseCollection, type Collection } from '../../shared/rules/collection.ts';
import { ProfileStore } from '../../server/profileStore.ts';
import { makeServer, tempDir } from '../support/fakeServer.ts';

const cachesOf = (weapon: WeaponId) => CACHES.filter((cache) => weaponOf(cache.piece) === weapon).map((cache) => cache.id);
const openAll = (weapon: WeaponId, from: Collection = emptyCollection()) => cachesOf(weapon).reduce((c, id) => openCache(c, id).collection, from);

describe('the pieces', () => {
  it('each belong to one weapon, and have a short name', () => {
    expect(WEAPON_IDS.flatMap((weapon) => WEAPONS[weapon]).sort()).toEqual([...PIECE_IDS].sort());
    for (const id of PIECE_IDS) expect(PIECE_NAMES[id].length, id).toBeLessThanOrEqual(12);
  });

  it('are the only way to a weapon: it is no starter part, and in no chest', () => {
    for (const weapon of WEAPON_IDS) {
      expect(PARTS[weapon].source).toBe('built');
      expect(ownedParts(emptyCollection()).has(weapon)).toBe(false);
    }
  });
});

describe('finding and building (pure rules)', () => {
  it('counts a piece once', () => {
    const once = openCache(emptyCollection(), 'under-the-road');
    expect(once).toMatchObject({ kind: 'found', piece: 'laser-1' });
    const twice = openCache(once.collection, 'under-the-road');
    expect(twice.kind).toBe('alreadyOpen');
    expect(twice.collection).toBe(once.collection);
    expect(openedCaches(once.collection)).toEqual(['under-the-road']);
    expect(openCache(once.collection, 'nowhere').kind).toBe('noSuchCache');
  });

  it.each(WEAPON_IDS)('makes a %s from a full set, once, and not a piece sooner', (weapon) => {
    for (const missing of cachesOf(weapon)) {
      const short = cachesOf(weapon).filter((id) => id !== missing).reduce((c, id) => openCache(c, id).collection, emptyCollection());
      expect(canBuild(short, weapon)).toBe(false);
      expect(buildWeapon(short, weapon)).toEqual({ built: false, collection: short });
    }
    const full = openAll(weapon);
    const made = buildWeapon(full, weapon);
    expect(made.built).toBe(true);
    expect(made.collection.foundParts).toEqual([weapon]);
    // The caches stay open: building doesn't put the pieces back.
    expect(openedCaches(made.collection)).toEqual(openedCaches(full));
    expect(buildWeapon(made.collection, weapon)).toEqual({ built: false, collection: made.collection });
  });

  it('loads a save from before there were pieces, and cleans one edited by hand', () => {
    const old = { foundParts: ['drill'], openedChests: ['hilltop'], finishedLevels: ['green-hills'] };
    expect(sanitiseCollection(old)).toEqual({ ...old, foundPieces: [] });
    expect(sanitiseCollection({ foundParts: ['laser'], foundPieces: ['laser-1', 'laser-1', 'laser-9', 7] })).toMatchObject({ foundParts: [], foundPieces: ['laser-1'] });
    expect(sanitiseCollection({ foundPieces: 'laser-1' }).foundPieces).toEqual([]);
    const built = buildWeapon(openAll('laser'), 'laser').collection;
    expect(sanitiseCollection(JSON.parse(JSON.stringify(built)))).toEqual(built);
  });
});

describe('the server', () => {
  async function playing(profile: ProfileId, dir?: string) {
    const game = await makeServer(dir);
    const ipad = game.device();
    await ipad.say({ t: 'hello', profile, device: 'ipad' });
    return { ...game, ipad };
  }

  it('gives a piece to whoever opened the cache, and to nobody else', async () => {
    const { ipad, device, dir } = await playing('p1');
    const other = device();
    await other.say({ t: 'hello', profile: 'p2', device: 'phone' });
    await ipad.say({ t: 'openCache', cacheId: 'under-the-road' });
    expect(ipad.last('collection')).toMatchObject({ found: null, foundPiece: 'laser-1', cacheId: 'under-the-road', collection: { foundPieces: ['laser-1'] } });
    expect(other.last('collection')).toBeUndefined();
    expect((await new ProfileStore(dir).load('p2')).foundPieces).toEqual([]);
    // The other one finds their own.
    await other.say({ t: 'openCache', cacheId: 'under-the-road' });
    expect(other.last('collection')).toMatchObject({ foundPiece: 'laser-1' });
    // Again, and there's nothing more in it.
    await ipad.say({ t: 'openCache', cacheId: 'under-the-road' });
    expect(ipad.last('collection')).toMatchObject({ foundPiece: null, collection: { foundPieces: ['laser-1'] } });
  });

  it('builds only with every piece, once, and remembers it after a restart', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { ipad, dir } = await playing('p1');
    const [last, ...rest] = cachesOf('laser');
    for (const cacheId of rest) await ipad.say({ t: 'openCache', cacheId });
    await ipad.say({ t: 'buildWeapon', weapon: 'laser' });
    expect(ipad.last('collection')).toMatchObject({ found: null, collection: { foundParts: [] } });
    await ipad.say({ t: 'openCache', cacheId: last! });
    await ipad.say({ t: 'buildWeapon', weapon: 'laser' });
    expect(ipad.last('collection')).toMatchObject({ found: 'laser', collection: { foundParts: ['laser'] } });
    await ipad.say({ t: 'buildWeapon', weapon: 'laser' });
    expect(ipad.last('collection')).toMatchObject({ found: null, collection: { foundParts: ['laser'] } });
    warn.mockRestore();
    const again = await playing('p1', dir);
    expect(again.ipad.last('profile')?.profile).toMatchObject({ foundParts: ['laser'], foundPieces: expect.arrayContaining([...WEAPONS.laser]) as unknown });
  });

  it('lets a laser onto a vehicle only once it is built', async () => {
    const { ipad, dir } = await playing('p1');
    const build = { parts: { middle: 'laser', rearAxle: 'wheel', frontAxle: 'wheel' }, springs: {} } as const;
    const fitted = async () => {
      await ipad.say({ t: 'build', build });
      return (await new ProfileStore(dir).load('p1')).build.parts.middle;
    };
    expect(await fitted()).not.toBe('laser');
    for (const cacheId of cachesOf('laser')) await ipad.say({ t: 'openCache', cacheId });
    await ipad.say({ t: 'buildWeapon', weapon: 'laser' });
    expect(await fitted()).toBe('laser');
  });

  it("says so when a page asks for a cache it doesn't know, and saves nothing", async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { ipad, dir } = await playing('p1');
    await ipad.say({ t: 'openCache', cacheId: 'under-the-sofa' });
    expect(ipad.last('unknownChest')).toEqual({ t: 'unknownChest', chestId: 'under-the-sofa' });
    expect((await new ProfileStore(dir).load('p1')).foundPieces).toEqual([]);
    warn.mockRestore();
  });

  it('loads a player saved before there were pieces', async () => {
    const dir = await tempDir();
    await writeFile(path.join(dir, 'p1.json'), JSON.stringify({ name: 'Sam', foundParts: ['drill'], openedChests: ['hilltop'], finishedLevels: ['green-hills'] }));
    expect(chestById('hilltop')).toBeDefined();
    const { ipad } = await playing('p1', dir);
    expect(ipad.last('profile')?.profile).toMatchObject({ name: 'Sam', foundParts: ['drill'], foundPieces: [] });
  });
});
