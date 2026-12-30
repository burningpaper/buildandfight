/** Starting the whole game again: what goes, what's kept, and what an old device can't put back. */
import { mkdir, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GameServer } from '../../server/gameServer.ts';
import { ProfileStore } from '../../server/profileStore.ts';
import { CACHES } from '../../shared/level/caches.ts';
import { demoBuild, type Build } from '../../shared/build.ts';
import { defaultProfile, sanitiseProfile, startedOver, type Profile } from '../../shared/profile.ts';
import { parseClient, type ServerMessage } from '../../shared/protocol.ts';
import { makeServer, tempDir, type FakeDevice } from '../support/fakeServer.ts';

const DRILLED: Build = { ...demoBuild(), parts: { ...demoBuild().parts, nose: 'drill' } };

async function played(device: FakeDevice, profile: 'p1' | 'p2'): Promise<void> {
  await device.say({ t: 'hello', profile, device: profile });
  await device.say({ t: 'rename', profile, name: `Kid ${profile}` });
  await device.say({ t: 'openChest', chestId: 'hilltop' });
  await device.say({ t: 'openCache', cacheId: CACHES[0]!.id });
  await device.say({ t: 'finishLevel', level: 'green-hills' });
  await device.say({ t: 'build', build: DRILLED });
}
const profileOf = (device: FakeDevice): Profile => device.last('profile')!.profile;
const copies = async (dir: string) => (await readdir(dir)).filter((f) => f.includes('before-starting-over'));

afterEach(() => vi.restoreAllMocks());

describe('starting the whole game again', () => {
  it('puts one player back to the beginning, name kept, and leaves the other alone', async () => {
    const { dir, device } = await makeServer();
    const [one, two] = [device(), device()];
    await played(one, 'p1');
    await played(two, 'p2');
    await two.say({ t: 'startOver', players: ['p1'] });
    expect(two.last('startOverDone')).toEqual({ t: 'startOverDone', ok: true });
    const fresh = profileOf(one);
    expect(fresh.startedAt).toBeGreaterThan(0);
    expect(fresh).toEqual({ ...defaultProfile('p1'), name: 'Kid p1', startedAt: fresh.startedAt });
    expect((await new ProfileStore(dir).load('p1'))).toEqual(fresh);
    const other = await new ProfileStore(dir).load('p2');
    expect(other.foundParts).toEqual(['drill']);
    expect(other.foundPieces).toEqual([CACHES[0]!.piece]);
    expect(other.finishedLevels).toEqual(['green-hills']);
  });

  it('keeps each old save, to the letter, under a name nothing replaces', async () => {
    const { dir, device } = await makeServer();
    const one = device();
    await played(one, 'p1');
    const before = await readFile(path.join(dir, 'p1.json'), 'utf8');
    await one.say({ t: 'startOver', players: ['p1', 'pnobody'] }); // who doesn't exist, and still won't
    expect(one.last('startOverDone')!.ok).toBe(true);
    const kept = await copies(dir);
    expect(kept).toHaveLength(1);
    expect(kept[0]).toMatch(/^p1\./);
    expect(await readdir(dir)).not.toContain('pnobody.json');
    expect(await readFile(path.join(dir, kept[0]!), 'utf8')).toBe(before);
    await new ProfileStore(dir).backUp();
    expect(await copies(dir)).toEqual(kept);
  });

  it("changes nobody if anyone's copy can't be made", async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const dir = await tempDir();
    await mkdir(dir, { recursive: true });
    const first = await makeServer(dir);
    await played(first.device(), 'p1');
    await played(first.device(), 'p2');
    const store = new ProfileStore(dir, {
      rename: (_from, to) => Promise.reject(new Error(to.includes('p2.before') ? 'disk full' : 'should not get this far')),
    });
    const server = new GameServer(store);
    const inbox: ServerMessage[] = [];
    const session = server.connect({ send: (text) => inbox.push(JSON.parse(text) as ServerMessage), close: () => {} });
    await server.receive(session, JSON.stringify({ t: 'startOver', players: ['p2'] }));
    expect(inbox).toEqual([{ t: 'startOverDone', ok: false }]);
    expect((await store.load('p2')).foundParts).toEqual(['drill']);
    expect((await new ProfileStore(dir).load('p1')).foundParts).toEqual(['drill']);
  });

  it('ignores whatever a device still had to say about the old game', async () => {
    const { device } = await makeServer();
    const [one, late] = [device(), device()];
    await played(one, 'p1');
    const { startedAt } = profileOf(one);
    await one.say({ t: 'startOver', players: ['p1'] });
    await late.say({ t: 'hello', profile: 'p1', device: 'p1' });
    const fresh = profileOf(late);
    await late.say({ t: 'openChest', chestId: 'hilltop', startedAt });
    await late.say({ t: 'openCache', cacheId: CACHES[0]!.id, startedAt });
    await late.say({ t: 'buildWeapon', weapon: 'laser', startedAt });
    await late.say({ t: 'finishLevel', level: 'green-hills', startedAt });
    await late.say({ t: 'build', build: { parts: {}, springs: {} }, startedAt });
    await late.say({ t: 'hello', profile: 'p1', device: 'p1' });
    expect(profileOf(late)).toEqual(fresh);
    // And the new game goes on as usual.
    await late.say({ t: 'openChest', chestId: 'hilltop', startedAt: fresh.startedAt });
    expect(late.last('collection')!.collection.foundParts).toEqual(['drill']);
  });

  it('gives every new game a later number than the last, whatever the clock says', () => {
    const once = startedOver({ ...defaultProfile('p1'), startedAt: 5000 }, 10);
    expect(once.startedAt).toBe(5001);
    expect(sanitiseProfile({ startedAt: 'soon' }, 'p1').startedAt).toBe(0);
    expect(sanitiseProfile(once, 'p1')).toEqual(once);
  });

  it('only listens to a list of real players', () => {
    expect(parseClient('{"t":"startOver","players":["p1","p1"]}')).toEqual({ t: 'startOver', players: ['p1'] });
    for (const players of ['[]', '["p1/../../x"]', '"p1"', 'null']) expect(parseClient(`{"t":"startOver","players":${players}}`)).toBeNull();
    expect(parseClient('{"t":"openChest","chestId":"hilltop","startedAt":"x"}')).toBeNull();
  });
});
