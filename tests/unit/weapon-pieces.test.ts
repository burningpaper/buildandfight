/**
 * Weapons built from pieces (Stages 101 and 133): what a purple chest gives,
 * when it fills again, and that a full set makes its weapon exactly once.
 */
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { CACHES } from '../../shared/level/caches.ts';
import { LEVELS } from '../../shared/level/levels.ts';
import { chestById } from '../../shared/level/chests.ts';
import { PARTS } from '../../shared/parts.ts';
import { PIECE_IDS, PIECE_NAMES, WEAPONS, WEAPON_IDS, weaponOf, type PieceId, type WeaponId } from '../../shared/pieces.ts';
import type { ProfileId } from '../../shared/profile.ts';
import { buildWeapon, canBuild, emptyCollection, goalOf, openCache, ownedParts, pieceToFind, refillCaches, sanitiseCollection, type Collection } from '../../shared/rules/collection.ts';
import { ProfileStore } from '../../server/profileStore.ts';
import { makeServer, tempDir } from '../support/fakeServer.ts';

const having = (pieces: readonly PieceId[], goal: WeaponId | null = null): Collection => ({ ...emptyCollection(), foundPieces: [...pieces], goal });
const allBut = (...missing: PieceId[]) => PIECE_IDS.filter((piece) => !missing.includes(piece));

/** The caches pieces come from. */
const PURPLE = CACHES.filter((cache) => cache.holds === 'pieces');

/** Random numbers decided beforehand, one after another. */
const rolls = (...numbers: number[]) => () => numbers.shift()!;
const GOAL = 0.1;
const OTHER = 0.9;

describe('the pieces', () => {
  it('each belong to one weapon, and have a short name', () => {
    expect(WEAPON_IDS.flatMap((weapon) => WEAPONS[weapon]).sort()).toEqual([...PIECE_IDS].sort());
    for (const id of PIECE_IDS) expect(PIECE_NAMES[id].length, id).toBeLessThanOrEqual(13);
  });

  it('are the only way to a weapon: it is no starter part, and in no chest', () => {
    for (const weapon of WEAPON_IDS) {
      expect(PARTS[weapon].source).toBe('built');
      expect(ownedParts(emptyCollection()).has(weapon)).toBe(false);
    }
  });
});

describe('finding and building (pure rules)', () => {
  it('works towards the weapon picked, for as long as pieces of it are missing', () => {
    expect(goalOf(having(['laser-1'], 'launcher'))).toBe('launcher');
    expect(goalOf(having([...WEAPONS.launcher, 'laser-1'], 'launcher'))).toBe('laser');
  });

  it('works towards the one with the largest share found when none was picked, the first if they tie', () => {
    expect(goalOf(emptyCollection())).toBe(WEAPON_IDS[0]);
    // Two of four is more than two of five.
    expect(goalOf(having(['launcher-1', 'launcher-2', 'laser-1', 'laser-2']))).toBe('laser');
    expect(goalOf(having(['launcher-1', 'launcher-2', 'launcher-3', 'laser-1', 'laser-2']))).toBe('launcher');
    const [, second, third] = WEAPON_IDS;
    expect(goalOf(having([WEAPONS[third!][0]!, WEAPONS[second!][0]!].filter((piece) => weaponOf(piece) !== 'launcher')))).not.toBe(WEAPON_IDS[0]);
    expect(goalOf(having(PIECE_IDS, 'laser'))).toBeNull();
  });

  it('gives a missing piece of that weapon half the time, and of any other the rest', () => {
    const some = having(['laser-1', 'launcher-1'], 'laser');
    expect(pieceToFind(some, rolls(GOAL, 0))).toBe('laser-2');
    expect(pieceToFind(some, rolls(GOAL, 0.999))).toBe('laser-4');
    const others = PIECE_IDS.filter((piece) => weaponOf(piece) !== 'laser' && piece !== 'launcher-1');
    others.forEach((piece, i) => expect(pieceToFind(some, rolls(OTHER, (i + 0.5) / others.length))).toBe(piece));
    expect(weaponOf(pieceToFind(some, rolls(0.499, 0))!)).toBe('laser');
    expect(weaponOf(pieceToFind(some, rolls(0.5, 0))!)).not.toBe('laser');
  });

  it('leans to the two weapons a World 2 level names, until they are all found, and never in place of the one picked', () => {
    const some = having(['banana-1'], 'laser');
    for (const roll of [0, 0.5, 0.99]) expect(['banana', 'popcorn']).toContain(weaponOf(pieceToFind(some, rolls(OTHER, roll), ['banana', 'popcorn'])!));
    expect(weaponOf(pieceToFind(some, rolls(GOAL, 0.5), ['banana', 'popcorn'])!)).toBe('laser');
    const done = having([...WEAPONS.banana, ...WEAPONS.popcorn], 'laser');
    expect(['laser', 'banana', 'popcorn']).not.toContain(weaponOf(pieceToFind(done, rolls(OTHER, 0), ['banana', 'popcorn'])!));
  });

  it('has every World 2 level lean to two weapons, and every weapon leaned to somewhere', () => {
    const leans = LEVELS.filter(({ world }) => world === 2).map((level) => level.leans!);
    for (const two of leans) expect(new Set(two).size).toBe(2);
    expect(new Set(leans.flat())).toEqual(new Set(WEAPON_IDS));
    expect(LEVELS.filter(({ world, leans: some }) => world === 1 && some)).toEqual([]);
  });

  it('gives from the one side when nothing is missing on the other', () => {
    for (const roll of [GOAL, OTHER]) {
      expect(pieceToFind(having(allBut('laser-3'), 'laser'), () => roll)).toBe('laser-3');
      expect(pieceToFind(having(allBut('launcher-2'), 'laser'), () => roll)).toBe('launcher-2');
    }
  });

  it('never gives one they have: as many finds as pieces, and it has given every one', () => {
    let seed = 1;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let mine = emptyCollection();
    for (let i = 0; i < PIECE_IDS.length; i++) {
      const opened = openCache({ ...mine, openedCaches: [] }, PURPLE[i % PURPLE.length]!.id, random);
      expect(opened.kind).toBe('found');
      mine = opened.collection;
    }
    expect([...mine.foundPieces].sort()).toEqual([...PIECE_IDS].sort());
    // And then it mends the vehicle. It's never empty.
    const more = openCache({ ...mine, openedCaches: [] }, 'under-the-road', random);
    expect(more.kind).toBe('repaired');
    expect(more.collection).toEqual({ ...mine, openedCaches: ['under-the-road'] });
  });

  it('gives once, until the level is finished', () => {
    const once = openCache(emptyCollection(), 'under-the-road', () => 0);
    expect(once).toMatchObject({ kind: 'found', piece: 'laser-1', collection: { openedCaches: ['under-the-road'] } });
    const twice = openCache(once.collection, 'under-the-road', () => 0);
    expect(twice.kind).toBe('alreadyOpen');
    expect(twice.collection).toBe(once.collection);
    expect(openCache(once.collection, 'nowhere', () => 0).kind).toBe('noSuchCache');

    const both = openCache(once.collection, 'desert-shelf', () => 0).collection;
    expect(refillCaches(both, 'frozen-peak')).toEqual(both);
    const refilled = refillCaches(both, 'green-hills');
    expect(refilled).toEqual({ ...both, openedCaches: ['desert-shelf'] });
    expect(openCache(refilled, 'under-the-road', () => 0)).toMatchObject({ kind: 'found', piece: 'laser-3' });
  });

  it.each(WEAPON_IDS)('makes a %s from a full set, once, and not a piece sooner', (weapon) => {
    for (const missing of WEAPONS[weapon]) {
      const short = having(WEAPONS[weapon].filter((piece) => piece !== missing));
      expect(canBuild(short, weapon)).toBe(false);
      expect(buildWeapon(short, weapon)).toEqual({ built: false, collection: short });
    }
    const full = having(WEAPONS[weapon]);
    const made = buildWeapon(full, weapon);
    expect(made).toEqual({ built: true, collection: { ...full, foundParts: [weapon], ammo: { [weapon]: { made: 1, reloads: 0, left: 1 } } } });
    expect(buildWeapon(made.collection, weapon)).toEqual({ built: false, collection: made.collection });
  });

  it('loads a save from before there were pieces, and cleans one edited by hand', () => {
    const old = { foundParts: ['drill'], openedChests: ['hilltop'], finishedLevels: ['green-hills'] };
    expect(sanitiseCollection(old)).toEqual({ ...old, foundPieces: [], openedCaches: [], goal: null, ammoParts: {}, charges: {}, ammo: {} });
    expect(sanitiseCollection({ foundParts: ['laser'], foundPieces: ['laser-1', 'laser-1', 'laser-9', 7] })).toMatchObject({ foundParts: [], foundPieces: ['laser-1'] });
    expect(sanitiseCollection({ foundPieces: 'laser-1' }).foundPieces).toEqual([]);
    const built = { ...buildWeapon(having(WEAPONS.laser, 'launcher'), 'laser').collection, openedCaches: ['under-the-road'] };
    expect(sanitiseCollection(JSON.parse(JSON.stringify(built)))).toEqual(built);
    expect(sanitiseCollection({ openedCaches: ['under-the-road', 'under-the-road', 'under-the-sofa', 7], goal: 'drill' })).toMatchObject({ openedCaches: ['under-the-road'], goal: null });
    expect(sanitiseCollection({ openedCaches: 'under-the-road', goal: 3 })).toMatchObject({ openedCaches: [], goal: null });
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

  it('gives one piece to someone who sends the same find twice, together or after losing the Wi-Fi', async () => {
    const { ipad, device, dir } = await playing('p1');
    const open = { t: 'openCache', cacheId: 'under-the-road' } as const;
    await Promise.all([ipad.say(open), ipad.say(open)]);
    const back = device();
    await back.say({ t: 'hello', profile: 'p1', device: 'ipad' });
    await back.say(open);
    expect(back.last('collection')).toMatchObject({ foundPiece: null, cacheId: 'under-the-road' });
    expect(await new ProfileStore(dir).load('p1')).toMatchObject({ foundPieces: ['laser-1'], openedCaches: ['under-the-road'] });
  });

  it('fills a level again for the one who finished it: that level, and nobody else', async () => {
    const { ipad, device, dir } = await playing('p1');
    const other = device();
    await other.say({ t: 'hello', profile: 'p2', device: 'phone' });
    for (const one of [ipad, other]) for (const cacheId of ['under-the-road', 'desert-shelf']) await one.say({ t: 'openCache', cacheId });
    await ipad.say({ t: 'finishLevel', level: 'green-hills' });
    expect(ipad.last('collection')!.collection.openedCaches).toEqual(['desert-shelf']);
    expect((await new ProfileStore(dir).load('p2')).openedCaches).toEqual(['under-the-road', 'desert-shelf']);
    await ipad.say({ t: 'openCache', cacheId: 'under-the-road' });
    expect(ipad.last('collection')).toMatchObject({ foundPiece: 'laser-3', collection: { openedCaches: ['desert-shelf', 'under-the-road'] } });
  });

  it("doesn't fill a level that wasn't open to finish, nor one from an older game", async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { ipad, dir } = await playing('p1');
    for (const cacheId of ['under-the-road', 'desert-shelf']) await ipad.say({ t: 'openCache', cacheId });
    await ipad.say({ t: 'finishLevel', level: 'dusty-dunes' });
    await ipad.say({ t: 'finishLevel', level: 'green-hills', startedAt: 12345 });
    expect((await new ProfileStore(dir).load('p1')).openedCaches).toEqual(['under-the-road', 'desert-shelf']);
    warn.mockRestore();
  });

  it('remembers the weapon to work towards, and the caches give its pieces', async () => {
    const { ipad, dir } = await playing('p1');
    await ipad.say({ t: 'setGoal', goal: 'launcher' });
    expect(ipad.last('profile')?.profile.goal).toBe('launcher');
    await ipad.say({ t: 'openCache', cacheId: 'under-the-road' });
    expect(ipad.last('collection')).toMatchObject({ foundPiece: 'launcher-1', collection: { goal: 'launcher' } });
    // One picked in a game since started again is no use.
    await ipad.say({ t: 'setGoal', goal: 'laser', startedAt: 12345 });
    await ipad.say(JSON.stringify({ t: 'setGoal', goal: 'drill' }));
    expect((await new ProfileStore(dir).load('p1')).goal).toBe('launcher');
    await ipad.say({ t: 'setGoal', goal: null });
    expect((await new ProfileStore(dir).load('p1')).goal).toBeNull();
  });

  it('mends the vehicle of someone who has every piece and has built nothing with them', async () => {
    const dir = await tempDir();
    await writeFile(path.join(dir, 'p1.json'), JSON.stringify({ name: 'Sam', foundParts: [], foundPieces: PIECE_IDS }));
    const { ipad } = await playing('p1', dir);
    await ipad.say({ t: 'openCache', cacheId: 'under-the-road' });
    expect(ipad.last('collection')).toMatchObject({ foundPiece: null, repaired: true, cacheId: 'under-the-road', collection: { openedCaches: ['under-the-road'] } });
    await ipad.say({ t: 'openCache', cacheId: 'under-the-road' });
    expect(ipad.last('collection')!.repaired).toBeUndefined();
  });

  it('builds only with every piece, once, and remembers it after a restart', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { ipad, dir } = await playing('p1');
    const [last, ...rest] = PURPLE.slice(0, WEAPONS.laser.length).map((cache) => cache.id);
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
    expect(again.ipad.last('profile')?.profile).toMatchObject({ foundParts: ['laser'], foundPieces: [...WEAPONS.laser] });
  });

  it('lets a laser onto a vehicle only once it is built', async () => {
    const { ipad, dir } = await playing('p1');
    const build = { parts: { middle: 'laser', rearAxle: 'wheel', frontAxle: 'wheel' }, springs: {} } as const;
    const fitted = async () => {
      await ipad.say({ t: 'build', build });
      return (await new ProfileStore(dir).load('p1')).build.parts.middle;
    };
    expect(await fitted()).not.toBe('laser');
    for (const { id } of PURPLE.slice(0, WEAPONS.laser.length)) await ipad.say({ t: 'openCache', cacheId: id });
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

  it('keeps everything in a save from before the caches filled again', async () => {
    const car = { parts: { middle: 'cabin', rearAxle: 'wheel', frontAxle: 'wheel', bonnet: 'launcher', cabinRoof: 'laser' }, springs: {} };
    const old = {
      id: 'p1', name: 'Sam', colour: '#3d8bff', difficulty: 'easy', startedAt: 1_700_000_000_000,
      foundParts: ['drill', 'monster', 'laser', 'launcher'], openedChests: ['hilltop'], foundPieces: [...WEAPONS.launcher, ...WEAPONS.laser],
      finishedLevels: ['green-hills', 'whispering-woods'], build: car, builds: { car, helicopter: null },
    };
    const dir = await tempDir();
    await writeFile(path.join(dir, 'p1.json'), JSON.stringify(old));
    const { ipad } = await playing('p1', dir);
    const { name, colour, difficulty, startedAt, foundParts, openedChests, foundPieces, finishedLevels, build } = ipad.last('profile')!.profile;
    expect({ name, colour, difficulty, startedAt, foundParts, openedChests, foundPieces, finishedLevels }).toEqual({
      name: old.name, colour: old.colour, difficulty: old.difficulty, startedAt: old.startedAt, foundParts: old.foundParts, openedChests: old.openedChests, foundPieces: old.foundPieces, finishedLevels: old.finishedLevels,
    });
    expect(build.parts).toEqual(car.parts);
    expect(ipad.last('profile')!.profile).toMatchObject({ openedCaches: [], goal: null });
    // Every cache is shut again, even the ones those pieces came from, and there's something new in them.
    await ipad.say({ t: 'openCache', cacheId: 'under-the-road' });
    const { foundPiece } = ipad.last('collection')!;
    expect(old.foundPieces).not.toContain(foundPiece);
    expect(ipad.last('collection')!.collection.foundPieces).toEqual([...old.foundPieces, foundPiece]);
    expect(ipad.last('collection')!.collection.foundParts).toEqual(old.foundParts);
  });

  it('starting the whole game again empties the lot', async () => {
    const { ipad, dir } = await playing('p1');
    await ipad.say({ t: 'setGoal', goal: 'launcher' });
    await ipad.say({ t: 'openCache', cacheId: 'under-the-road' });
    await ipad.say({ t: 'startOver', players: ['p1'] });
    expect(await new ProfileStore(dir).load('p1')).toMatchObject({ foundPieces: [], openedCaches: [], goal: null });
  });
});
