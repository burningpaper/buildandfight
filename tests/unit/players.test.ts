/** Players with names (Stages 115 and 116): who there is, and who may play. */
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { ProfileStore } from '../../server/profileStore.ts';
import { Rooms } from '../../server/rooms.ts';
import { PLAYER_COLOURS } from '../../shared/names.ts';
import { MAX_PLAYERS, defaultProfile, isProfileId, sanitiseProfile } from '../../shared/profile.ts';
import { parseClient } from '../../shared/protocol.ts';
import { makeServer, tempDir, type FakeDevice } from '../support/fakeServer.ts';

const GREEN = PLAYER_COLOURS.p3;
const names = (d: FakeDevice) => d.last('players')!.players.map((p) => p.name);

async function make(d: FakeDevice, name: string, colour: string = GREEN): Promise<string> {
  await d.say({ t: 'newPlayer', name, colour });
  return d.last('playerSaved')!.profile;
}

describe('ids', () => {
  it('can only ever name a file in the saves folder', () => {
    expect(['p1', 'p3', 'p0123456789'].every(isProfileId)).toBe(true);
    for (const id of ['', 'p', 'P1', 'x1', 'p1.json', '../p1', 'p/1', 'p1\n', 'p1.bak', `p${'a'.repeat(13)}`, null, 3, ['p1']]) expect(isProfileId(id), String(id)).toBe(false);
  });
});

describe('moving over from three slots', () => {
  const saves = {
    p1: { ...defaultProfile('p1'), name: 'Sam', foundParts: ['drill'], finishedLevels: ['green-hills'] },
    p2: { ...defaultProfile('p2'), name: 'Alex', openedChests: ['hilltop'] },
  };

  it('keeps everything, copies the saves first, and does nothing the second time', async () => {
    const dir = await tempDir();
    for (const [id, save] of Object.entries(saves)) await writeFile(path.join(dir, `${id}.json`), JSON.stringify(save));
    await new ProfileStore(dir).prepare();
    const read = (file: string) => readFile(path.join(dir, file), 'utf8');
    for (const [id, save] of Object.entries(saves)) {
      expect(await read(`${id}.json`)).toBe(JSON.stringify(save));
      expect(await read(`before-named-players/${id}.json`)).toBe(JSON.stringify(save));
    }
    const store = new ProfileStore(dir);
    expect((await store.list()).map((p) => p.name)).toEqual(['Sam', 'Alex', 'Player 3']);
    expect(await store.load('p1')).toMatchObject({ foundParts: ['drill'], finishedLevels: ['green-hills'], colour: PLAYER_COLOURS.p1 });

    await store.delete('p2', 1000);
    const files = (await readdir(dir)).sort();
    await new ProfileStore(dir).prepare();
    expect((await readdir(dir)).sort()).toEqual(files);
  });

  it('starts again if it was stopped half way', async () => {
    const dir = await tempDir();
    await writeFile(path.join(dir, 'p1.json'), JSON.stringify(saves.p1));
    await mkdir(path.join(dir, 'before-named-players.tmp'));
    await new ProfileStore(dir).prepare();
    expect(await readdir(path.join(dir, 'before-named-players'))).toEqual(['p1.json']);
  });
});

describe('the list of players', () => {
  it('adds somebody new, with their name and colour, for every device still choosing', async () => {
    const { device, dir } = await makeServer();
    const [ipad, phone] = [device(), device()];
    await phone.say({ t: 'listPlayers' });
    expect(names(phone)).toEqual(['Player 1', 'Player 2', 'Player 3']);
    const id = await make(ipad, '  Mia  ');
    expect(names(phone)).toEqual(['Player 1', 'Player 2', 'Player 3', 'Mia']);
    const again = await makeServer(dir);
    const later = again.device();
    await later.say({ t: 'hello', profile: id, device: 'ipad' });
    expect(later.last('profile')!.profile).toMatchObject({ id, name: 'Mia', colour: GREEN, foundParts: [] });
  });

  it('never has the same name twice, even asked for at the same moment', async () => {
    const { device } = await makeServer();
    const [a, b] = [device(), device()];
    await Promise.all([a.say({ t: 'newPlayer', name: 'Mia', colour: GREEN }), b.say({ t: 'newPlayer', name: 'mi a', colour: GREEN })]);
    expect([a, b].filter((d) => d.last('playerSaved'))).toHaveLength(1);
    expect([a, b].filter((d) => d.last('playerRefused')?.reason === 'taken')).toHaveLength(1);
    await a.say({ t: 'rename', profile: 'p1', name: 'MIA' });
    expect(a.last('playerRefused')!.reason).toBe('taken');
    // Their own name, written differently, is fine.
    await a.say({ t: 'rename', profile: 'p1', name: 'PLAYER 1', colour: GREEN });
    expect(a.last('playerSaved')!.profile).toBe('p1');
    expect(a.last('players')!.players[0]).toMatchObject({ name: 'PLAYER 1', colour: GREEN });
  });

  it(`stops at ${MAX_PLAYERS}`, async () => {
    const { device } = await makeServer();
    const d = device();
    for (let n = 4; n <= MAX_PLAYERS; n++) await make(d, `Kid ${n}`);
    await d.say({ t: 'newPlayer', name: 'One more', colour: GREEN });
    expect(d.last('playerRefused')!.reason).toBe('full');
    expect(names(d)).toHaveLength(MAX_PLAYERS);
  });

  it('deletes somebody, keeps their save, and nothing brings them back', async () => {
    const { device, dir } = await makeServer();
    const d = device();
    const id = await make(d, 'Mia');
    const save = await readFile(path.join(dir, `${id}.json`), 'utf8');
    await d.say({ t: 'deletePlayer', profile: id });
    expect(d.last('playerDeleted')!.profile).toBe(id);
    const kept = (await readdir(dir)).filter((f) => f.startsWith(id));
    expect(kept).toHaveLength(1);
    expect(kept[0]).toContain('.deleted-');
    expect(await readFile(path.join(dir, kept[0]!), 'utf8')).toBe(save);
    await d.say({ t: 'startOver', players: [id] });
    await d.say({ t: 'rename', profile: id, name: 'Mia' });
    expect(d.last('playerRefused')!.reason).toBe('gone');
    await d.say({ t: 'hello', profile: id, device: 'x' });
    expect(d.last('cantPlay')).toMatchObject({ reason: 'gone' });
    expect((await readdir(dir)).filter((f) => f.startsWith(id))).toEqual(kept);
  });

  it("won't delete somebody who is playing on another device", async () => {
    const { device } = await makeServer();
    const [playing, other] = [device(), device()];
    await playing.say({ t: 'hello', profile: 'p1', device: 'ipad' });
    await other.say({ t: 'deletePlayer', profile: 'p1' });
    expect(other.last('playerRefused')!.reason).toBe('busy');
  });

  it('only listens to a proper name, colour and player', () => {
    for (const message of [
      { t: 'newPlayer', name: '  ', colour: GREEN },
      { t: 'newPlayer', name: 'Mia', colour: 'red" onload="x' },
      { t: 'newPlayer', name: 'x'.repeat(65), colour: GREEN },
      { t: 'rename', profile: 'p1', name: 'Mia', colour: '#000000' },
      { t: 'rename', profile: '../p1', name: 'Mia' },
      { t: 'deletePlayer', profile: '../../x' },
      { t: 'listPlayers', device: 3 },
    ])
      expect(parseClient(JSON.stringify(message)), JSON.stringify(message)).toBeNull();
    expect(sanitiseProfile({ colour: 'url(x)' }, 'p2').colour).toBe(PLAYER_COLOURS.p2);
  });
});

describe('one player, one device', () => {
  it('refuses a second device until the first goes back to the start, or goes away', async () => {
    const { device, server } = await makeServer();
    const [ipad, phone] = [device(), device()];
    await phone.say({ t: 'listPlayers', device: 'phone' });
    await ipad.say({ t: 'hello', profile: 'p1', device: 'ipad' });
    expect(phone.last('players')!.players[0]).toMatchObject({ id: 'p1', playing: true });
    await phone.say({ t: 'hello', profile: 'p1', device: 'phone' });
    expect(phone.last('cantPlay')).toEqual({ t: 'cantPlay', profile: 'p1', name: 'Player 1', reason: 'busy' });
    await phone.say({ t: 'openChest', chestId: 'hilltop' });
    expect((await server['profiles'].load('p1')).openedChests).toEqual([]);

    await ipad.say({ t: 'goodbye' });
    expect(phone.last('players')!.players[0]!.playing).toBe(false);
    await phone.say({ t: 'hello', profile: 'p1', device: 'phone' });
    expect(phone.last('profile')!.profile.id).toBe('p1');

    await server.disconnect(phone.session);
    await ipad.say({ t: 'hello', profile: 'p1', device: 'ipad' });
    expect(ipad.inbox.at(-1)!.t).not.toBe('cantPlay');
  });

  it('lets the same device straight back in, before the old connection is missed', async () => {
    const { device } = await makeServer();
    const [before, after] = [device(), device()];
    await before.say({ t: 'hello', profile: 'p1', device: 'ipad' });
    await after.say({ t: 'listPlayers', device: 'ipad' });
    expect(after.last('players')!.players[0]!.playing).toBe(false);
    await after.say({ t: 'hello', profile: 'p1', device: 'ipad' });
    expect(after.last('profile')!.profile.id).toBe('p1');
  });
});

describe('any three in a game', () => {
  it('gives each a colour of their own: the first to join keeps their favourite', async () => {
    const made = await makeServer();
    made.server.rooms = new Rooms({ loadProfile: (id) => made.server['profiles'].load(id) });
    const devices = [made.device(), made.device(), made.device(), made.device()];
    const ids: string[] = [];
    for (const [i, d] of devices.entries()) {
      const id = await make(d, `Kid ${i}`);
      ids.push(id);
      await d.say({ t: 'hello', profile: id, device: `d${i}` });
    }
    const [one, two, three, four] = devices as [FakeDevice, FakeDevice, FakeDevice, FakeDevice];
    await one.say({ t: 'createRoom' });
    const { code } = one.last('room')!.room;
    // All at once: nobody sits on anybody's lap.
    await Promise.all([two, three, four].map((d) => d.say({ t: 'join', code })));
    const { members } = one.last('room')!.room;
    expect(members).toHaveLength(3);
    expect(members[0]!.colour).toBe(GREEN);
    expect(new Set(members.map((m) => m.colour)).size).toBe(3);
    expect([two, three, four].filter((d) => d.last('roomGone')?.reason === 'full')).toHaveLength(1);
    // Only for this game: what they like best hasn't changed.
    expect((await made.server['profiles'].load(ids[1]!)).colour).toBe(GREEN);
  });
});

it('says so in the log when a player is deleted', async () => {
  const log = vi.spyOn(console, 'log').mockImplementation(() => {});
  const store = new ProfileStore(await tempDir());
  await store.create('Mia', GREEN);
  await store.delete((await store.list())[0]!.id, 1000);
  expect(log.mock.calls.flat().join()).toContain('was deleted');
  log.mockRestore();
});
