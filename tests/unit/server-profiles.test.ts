import { readFile, readdir, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { GameServer } from '../../server/gameServer.ts';
import { ProfileStore } from '../../server/profileStore.ts';
import { defaultProfile } from '../../shared/profile.ts';
import { deviceOn, fullDisk, makeServer, tempDir } from '../support/fakeServer.ts';

describe('ProfileStore', () => {
  it('starts new players with a default profile', async () => {
    const store = new ProfileStore(await tempDir());
    expect(await store.load('p2')).toEqual(defaultProfile('p2'));
  });

  it('saves and reads back, even from a fresh store (a server restart)', async () => {
    const dir = await tempDir();
    await new ProfileStore(dir).update('p1', (p) => ({ ...p, name: 'Sam', foundParts: ['drill'] }));
    const again = await new ProfileStore(dir).load('p1');
    expect(again.name).toBe('Sam');
    expect(again.foundParts).toEqual(['drill']);
  });

  it('keeps the old save if the computer crashes before the rename', async () => {
    const dir = await tempDir();
    await new ProfileStore(dir).update('p1', (p) => ({ ...p, name: 'Before' }));
    const crashing = new ProfileStore(dir, { rename: () => Promise.reject(new Error('power cut')) });
    await expect(crashing.update('p1', (p) => ({ ...p, name: 'After' }))).rejects.toThrow('power cut');
    expect((await new ProfileStore(dir).load('p1')).name).toBe('Before');
  });

  it('queues quick changes so none are lost', async () => {
    const store = new ProfileStore(await tempDir());
    await Promise.all(
      (['drill', 'spring', 'shield'] as const).map((part) =>
        store.update('p1', (p) => ({ ...p, foundParts: [...p.foundParts, part] })),
      ),
    );
    expect((await store.load('p1')).foundParts).toEqual(['drill', 'spring', 'shield']);
  });

  it('keeps an unreadable save aside instead of deleting it', async () => {
    const dir = await tempDir();
    await writeFile(path.join(dir, 'p1.json'), '{ this is not json');
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await new ProfileStore(dir).load('p1')).toEqual(defaultProfile('p1'));
    expect((await readdir(dir)).some((f) => f.startsWith('p1.unreadable-'))).toBe(true);
    errors.mockRestore();
  });

  it('cleans saves that were edited by hand', async () => {
    const dir = await tempDir();
    const hacked = { name: '<b>Sam</b>', foundParts: ['drill', 'laser', 'cabin'], openedChests: ['hilltop', 'nope'] };
    await writeFile(path.join(dir, 'p1.json'), JSON.stringify(hacked));
    const profile = await new ProfileStore(dir).load('p1');
    expect(profile.name).toBe('bSam/b');
    expect(profile.foundParts).toEqual(['drill']);
    expect(profile.openedChests).toEqual(['hilltop']);
  });
});

describe('damaged saves and copies', () => {
  const BROKEN = '{ this is not json';
  let errors: MockInstance;
  beforeEach(() => {
    errors = vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => errors.mockRestore());

  const read = (dir: string, file: string) => readFile(path.join(dir, file), 'utf8');

  it('copies each save when the game starts, and does without the ones not made yet', async () => {
    const dir = await tempDir();
    await new ProfileStore(dir).update('p1', (p) => ({ ...p, name: 'Sam' }));
    await new ProfileStore(dir).backUp();
    expect(await read(dir, 'p1.json.bak')).toBe(await read(dir, 'p1.json'));
    expect((await readdir(dir)).sort()).toEqual(['p1.json', 'p1.json.bak']);
    expect(errors).not.toHaveBeenCalled();
  });

  it.each([BROKEN, '', 'null', '[]'])('never replaces a good copy with a damaged save: %j', async (damaged) => {
    const dir = await tempDir();
    await new ProfileStore(dir).update('p1', (p) => ({ ...p, name: 'Sam' }));
    await new ProfileStore(dir).backUp();
    const good = await read(dir, 'p1.json.bak');
    await writeFile(path.join(dir, 'p1.json'), damaged);
    await new ProfileStore(dir).backUp();
    expect(await read(dir, 'p1.json.bak')).toBe(good);
    // And the damaged one isn't taken for a brand-new player's.
    await new ProfileStore(dir).load('p1');
    expect((await readdir(dir)).some((f) => f.startsWith('p1.unreadable-'))).toBe(true);
  });

  it("won't write over a damaged save it can't move aside, but still lets them play", async () => {
    const dir = await tempDir();
    await writeFile(path.join(dir, 'p1.json'), BROKEN);
    let canMove = false;
    const store = new ProfileStore(dir, { rename: (from, to) => (canMove ? rename(from, to) : Promise.reject(new Error('stuck'))) });
    expect(await store.load('p1')).toEqual(defaultProfile('p1'));
    await expect(store.update('p1', (p) => ({ ...p, name: 'Sam' }))).rejects.toThrow('stuck');
    expect(await read(dir, 'p1.json')).toBe(BROKEN);

    canMove = true;
    await store.update('p1', (p) => ({ ...p, name: 'Sam' }));
    expect((await new ProfileStore(dir).load('p1')).name).toBe('Sam');
    const kept = (await readdir(dir)).find((f) => f.startsWith('p1.unreadable-'))!;
    expect(await read(dir, kept)).toBe(BROKEN);
  });
});

describe('a full disk', () => {
  let errors: MockInstance;
  beforeEach(() => {
    errors = vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => errors.mockRestore());

  it('damages nothing, leaves no half-written files, and saves again once there is room', async () => {
    const dir = await tempDir();
    const disk = fullDisk();
    const store = new ProfileStore(dir, { write: disk.write });
    await store.update('p1', (p) => ({ ...p, name: 'Before' }));
    const before = await readFile(path.join(dir, 'p1.json'), 'utf8');

    disk.full = true;
    await expect(store.update('p1', (p) => ({ ...p, name: 'After' }))).rejects.toThrow('ENOSPC');
    expect(await readFile(path.join(dir, 'p1.json'), 'utf8')).toBe(before);
    expect(await readdir(dir)).toEqual(['p1.json']);
    // What never reached the disk isn't taken for saved.
    expect((await store.load('p1')).name).toBe('Before');

    disk.full = false;
    await store.update('p1', (p) => ({ ...p, foundParts: ['drill'] }));
    expect(await new ProfileStore(dir).load('p1')).toMatchObject({ name: 'Before', foundParts: ['drill'] });
  });

  it('keeps the older spare copy', async () => {
    const dir = await tempDir();
    const disk = fullDisk();
    const store = new ProfileStore(dir, { write: disk.write });
    await store.update('p1', (p) => ({ ...p, name: 'Sam' }));
    await store.backUp();
    const spare = await readFile(path.join(dir, 'p1.json.bak'), 'utf8');
    await store.update('p1', (p) => ({ ...p, name: 'Max' }));
    disk.full = true;
    await store.backUp();
    expect(await readFile(path.join(dir, 'p1.json.bak'), 'utf8')).toBe(spare);
    expect(errors).toHaveBeenCalledWith(expect.stringContaining('could not back up the save for p1'), expect.anything());
  });

  it('is written in the log, and the player is told instead of being shown a prize', async () => {
    const disk = fullDisk();
    const store = new ProfileStore(await tempDir(), { write: disk.write });
    await store.update('p1', (p) => p);
    const ipad = deviceOn(new GameServer(store));
    await ipad.say({ t: 'hello', profile: 'p1', device: 'ipad' });
    disk.full = true;
    await ipad.say({ t: 'openChest', chestId: 'hilltop' });
    expect(ipad.last('error')?.message).toContain('went wrong saving');
    expect(ipad.last('collection')).toBeUndefined();
    expect(errors).toHaveBeenCalledWith(expect.stringContaining('openChest'), expect.objectContaining({ code: 'ENOSPC' }));

    disk.full = false;
    await ipad.say({ t: 'openChest', chestId: 'hilltop' });
    expect(ipad.last('collection')?.found).toBe('drill');
  });
});

describe('waiting for saves to finish', () => {
  it('waits for everything queued, and for what is asked for meanwhile', async () => {
    const dir = await tempDir();
    const store = new ProfileStore(dir);
    await store.settled(); // nothing to wait for
    const first = store.update('p1', (p) => ({ ...p, name: 'One' }));
    void first.then(() => store.update('p2', (p) => ({ ...p, name: 'Two' })));
    void store.update('p1', (p) => ({ ...p, foundParts: ['drill'] }));
    await store.settled();
    const again = new ProfileStore(dir);
    expect(await again.load('p1')).toMatchObject({ name: 'One', foundParts: ['drill'] });
    expect((await again.load('p2')).name).toBe('Two');
  });

  it("isn't put off by a save that failed", async () => {
    const store = new ProfileStore(await tempDir(), { rename: () => Promise.reject(new Error('stuck')) });
    const failed = expect(store.update('p1', (p) => p)).rejects.toThrow('stuck');
    await store.settled();
    await failed;
  });

  it('a server waits for what a device asked for, even one that has gone', async () => {
    const { server, device, dir } = await makeServer();
    const ipad = device();
    void ipad.say({ t: 'hello', profile: 'p1', device: 'ipad' });
    void ipad.say({ t: 'openChest', chestId: 'hilltop' });
    void server.disconnect(ipad.session);
    await server.settled();
    expect((await new ProfileStore(dir).load('p1')).openedChests).toEqual(['hilltop']);
  });
});

describe('GameServer saving', () => {
  it('sends the profile after hello', async () => {
    const { device } = await makeServer();
    const ipad = device();
    await ipad.say({ t: 'hello', profile: 'p1', device: 'ipad' });
    expect(ipad.last('profile')?.profile.id).toBe('p1');
  });

  it('refuses everything else before hello', async () => {
    const { device } = await makeServer();
    const ipad = device();
    await ipad.say({ t: 'openChest', chestId: 'hilltop' });
    expect(ipad.last('error')).toBeDefined();
  });

  it('ignores malformed messages without crashing', async () => {
    const { device } = await makeServer();
    const ipad = device();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    for (const junk of ['', 'not json', '[]', '{"t":"build"}', '{"t":"hitRobot","hit":{"level":"clankosaurus","id":"boss-core","damage":1e9,"shell":null}}']) {
      await ipad.say(junk);
    }
    expect(ipad.inbox).toEqual([]);
    warn.mockRestore();
  });

  it('saves the build, cleaned to parts the player owns', async () => {
    const { device, dir } = await makeServer();
    const ipad = device();
    await ipad.say({ t: 'hello', profile: 'p1', device: 'ipad' });
    await ipad.say({ t: 'build', build: { parts: { middle: 'cabin', nose: 'drill', rearAxle: 'wheel' }, springs: {} } });
    const saved = JSON.parse(await readFile(path.join(dir, 'p1.json'), 'utf8'));
    expect(saved.build.parts).toEqual({ middle: 'cabin', rearAxle: 'wheel' });
  });

  it('renames, keeping names short and plain', async () => {
    const { device } = await makeServer();
    const ipad = device();
    await ipad.say({ t: 'hello', profile: 'p2', device: 'ipad' });
    await ipad.say({ t: 'rename', profile: 'p2', name: '   Captain   Wonderful Pants  ' });
    expect(ipad.last('profile')?.profile.name).toBe('Captain Wonderfu');
    await ipad.say({ t: 'listPlayers' });
    expect(ipad.last('players')?.players.find((p) => p.id === 'p2')?.name).toBe('Captain Wonderfu');
  });

  it('saves a finished level, which survives a server restart', async () => {
    const { device, dir } = await makeServer();
    const ipad = device();
    await ipad.say({ t: 'hello', profile: 'p1', device: 'ipad' });
    await ipad.say({ t: 'finishLevel', level: 'green-hills' });
    await ipad.say({ t: 'finishLevel', level: 'green-hills' });
    expect(ipad.last('collection')?.collection.finishedLevels).toEqual(['green-hills']);
    expect(ipad.last('collection')?.chestId).toBeNull();
    const fresh = await new ProfileStore(dir).load('p1');
    expect(fresh.finishedLevels).toEqual(['green-hills']);
  });

  it("won't finish a level that isn't open, or doesn't exist yet", async () => {
    const { device } = await makeServer();
    const ipad = device();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await ipad.say({ t: 'hello', profile: 'p1', device: 'ipad' });
    await ipad.say({ t: 'finishLevel', level: 'dino-volcano' });
    await ipad.say(JSON.stringify({ t: 'finishLevel', level: 'atlantis' }));
    expect(ipad.last('collection')).toBeUndefined();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('keeps finished levels when a chest is opened later', async () => {
    const { device } = await makeServer();
    const ipad = device();
    await ipad.say({ t: 'hello', profile: 'p1', device: 'ipad' });
    await ipad.say({ t: 'finishLevel', level: 'green-hills' });
    await ipad.say({ t: 'openChest', chestId: 'hilltop' });
    expect(ipad.last('collection')?.collection).toEqual({ foundParts: ['drill'], openedChests: ['hilltop'], foundPieces: [], openedCaches: [], goal: null, finishedLevels: ['green-hills'], ammoParts: {}, charges: {}, ammo: {} });
  });

  it('says so when a page asks for a chest it has never heard of, and saves nothing', async () => {
    const { device } = await makeServer();
    const ipad = device();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await ipad.say({ t: 'hello', profile: 'p1', device: 'ipad' });
    await ipad.say({ t: 'openChest', chestId: 'from-a-newer-page' });
    expect(ipad.last('unknownChest')).toEqual({ t: 'unknownChest', chestId: 'from-a-newer-page' });
    expect(ipad.last('collection')).toBeUndefined();
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });

  it('lists every player before anyone says hello', async () => {
    const { device } = await makeServer();
    const ipad = device();
    await ipad.say({ t: 'listPlayers' });
    expect(ipad.last('players')?.players.map((p) => p.name)).toEqual(['Player 1', 'Player 2', 'Player 3']);
  });
});
