/** A build changed while the Wi-Fi is off, and what happens when it comes back. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Connection } from '../../client/src/net/connection.ts';
import { ProfileClient } from '../../client/src/net/profileClient.ts';
import { RoomClient } from '../../client/src/net/roomClient.ts';
import type { Build } from '../../shared/build.ts';
import type { Difficulty } from '../../shared/difficulty.ts';
import { defaultProfile } from '../../shared/profile.ts';
import { buildFor, firstBuild, withBuild } from '../../shared/rules/builds.ts';
import { fit } from '../../shared/rules/build.ts';
import type { ServerMessage } from '../../shared/protocol.ts';
import { WEAPONS, type PieceId } from '../../shared/pieces.ts';
import { emptyCollection, type Collection } from '../../shared/rules/collection.ts';
import { FakeSocket } from '../support/fakeSocket.ts';

const saved = defaultProfile('p1');
const mine: Build = { parts: { middle: 'cabin', rearAxle: 'wheel', frontAxle: 'wheel', nose: 'armour' }, springs: {} };
const theirs: Build = { parts: { middle: 'cabin', rearAxle: 'wheel', frontAxle: 'wheel' }, springs: {} };
const heli = fit(firstBuild('helicopter'), 'wing', 'bonnet');
const buildsSent = () => FakeSocket.newest.sent.filter((m) => m.t === 'build').map((m) => m.build);

let connection: Connection;
let room: RoomClient;
let player: ProfileClient;

/** The server has every build it was sent. */
function serverSaves(): void {
  for (const m of [...FakeSocket.newest.sent]) if (m.t === 'build') FakeSocket.newest.says({ t: 'buildSaved', n: m.n! });
}

/** Safari notices the Wi-Fi is back: a new socket, and the server answers hello with what it has saved. */
function reconnect(build: Build = saved.build): void {
  vi.advanceTimersByTime(500);
  FakeSocket.newest.open();
  FakeSocket.newest.says({ t: 'profile', profile: withBuild(saved, build) });
}

beforeEach(() => {
  vi.useFakeTimers();
  const store = new Map<string, string>();
  vi.stubGlobal('WebSocket', FakeSocket);
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('localStorage', { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => store.set(key, value) });
  connection = new Connection('ws://test');
  room = new RoomClient(connection);
  connection.start();
  FakeSocket.newest.open();
  player = new ProfileClient(connection, 'p1');
  FakeSocket.newest.says({ t: 'profile', profile: saved });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("a boss's prize", () => {
  const collection = { foundParts: ['monster'], openedChests: [], foundPieces: [], finishedLevels: ['big-grudge'], ammoParts: {}, charges: {}, ammo: {} } as const;
  const says = (extra: object) => FakeSocket.newest.says({ t: 'collection', collection, found: null, chestId: null, ...extra } as unknown as ServerMessage);

  it('waits to be told once, and is owned at once', () => {
    says({ found: 'monster', wonIn: 'big-grudge' });
    expect(player.owned().has('monster')).toBe(true);
    expect(player.takeUntoldPrize()).toBe('monster');
    expect(player.takeUntoldPrize()).toBeNull();
  });

  it("isn't told again for beating him again, nor for a weapon just built", () => {
    says({});
    says({ found: 'laser' });
    expect(player.takeUntoldPrize()).toBeNull();
  });

  it('is forgotten when the whole game is started again', () => {
    says({ found: 'monster', wonIn: 'big-grudge' });
    FakeSocket.newest.says({ t: 'profile', profile: { ...saved, startedAt: 1_700_000_000_000 } });
    expect(player.takeUntoldPrize()).toBeNull();
    expect(player.owned().has('monster')).toBe(false);
  });
});

describe('a build', () => {
  it('is sent once, a moment after the last change', () => {
    player.saveBuild(theirs);
    player.saveBuild(mine);
    vi.advanceTimersByTime(300);
    expect(buildsSent()).toEqual([mine]);
  });

  it('changed while the connection is down is kept, and sent when it comes back', () => {
    FakeSocket.newest.drop();
    player.saveBuild(mine);
    vi.advanceTimersByTime(300);
    reconnect();
    expect(player.profile.build).toEqual(mine);
    expect(buildsSent()).toEqual([mine]);
  });

  it('goes after rejoining the room, or the other player would not hear of it', () => {
    const me = { profile: 'p1', name: 'A', colour: '#fff', build: saved.build, connected: true, difficulty: 'hard', ready: false, place: 'garage', level: null, finishedLevels: [] } as const;
    FakeSocket.newest.says({ t: 'room', you: 'p1', now: 0, room: { code: 'KQXF', host: 'p1', members: [{ ...me, finishedLevels: [] }], smashedRocks: [], pick: null, runners: {}, difficulties: {} } });
    expect(room.code).toBe('KQXF');
    FakeSocket.newest.drop();
    player.saveBuild(mine);
    reconnect();
    const order = FakeSocket.newest.sent.map((m) => m.t);
    expect(order.lastIndexOf('build')).toBeGreaterThan(order.indexOf('join'));
    expect(order).toContain('join');
  });

  it('changed on another device still arrives when nothing here is waiting', () => {
    player.saveBuild(mine);
    vi.advanceTimersByTime(300);
    serverSaves();
    FakeSocket.newest.drop();
    reconnect(theirs);
    expect(player.profile.build).toEqual(theirs);
    expect(buildsSent()).toEqual([]);
  });

  it('is kept only once: later news from the server wins again', () => {
    FakeSocket.newest.drop();
    player.saveBuild(mine);
    reconnect();
    serverSaves();
    FakeSocket.newest.says({ t: 'profile', profile: withBuild(saved, theirs) });
    expect(player.profile.build).toEqual(theirs);
  });

  it('never ends up on the other player, if you switch while the connection is down', () => {
    FakeSocket.newest.drop();
    player.saveBuild(mine);
    player.dispose();
    new ProfileClient(connection, 'p2');
    vi.advanceTimersByTime(500);
    FakeSocket.newest.open();
    expect(buildsSent()).toEqual([]);
  });
});

describe('a difficulty', () => {
  const sent = () => FakeSocket.newest.sent.filter((m) => m.t === 'setDifficulty').map((m) => m.difficulty);
  const serverHas = (difficulty: Difficulty, extra: object = {}) => FakeSocket.newest.says({ t: 'profile', profile: { ...saved, difficulty, ...extra } });

  it('changes here at once, and is sent', () => {
    const heard = vi.fn();
    player.onChange(heard);
    player.setDifficulty('easy');
    expect(player.profile.difficulty).toBe('easy');
    expect(heard).toHaveBeenCalledOnce();
    expect(sent()).toEqual(['easy']);
  });

  it('that is the same as before says nothing', () => {
    player.setDifficulty(saved.difficulty);
    expect(sent()).toEqual([]);
  });

  it("doesn't jump back while the answers to quick changes come in", () => {
    player.setDifficulty('easy');
    player.setDifficulty('hard');
    serverHas('easy');
    expect(player.profile.difficulty).toBe('hard');
    serverHas('hard');
    // Settled: later news from the server wins again.
    serverHas('medium');
    expect(player.profile.difficulty).toBe('medium');
    expect(sent()).toEqual(['easy', 'hard']);
  });

  it('changed while the connection is down is kept, and sent once when it comes back', () => {
    FakeSocket.newest.drop();
    player.setDifficulty('easy');
    reconnect();
    expect(player.profile.difficulty).toBe('easy');
    expect(sent()).toEqual(['easy']);
  });

  it('that never arrived is sent again after the next hello', () => {
    player.setDifficulty('easy');
    FakeSocket.newest.drop();
    reconnect();
    expect(player.profile.difficulty).toBe('easy');
    expect(sent()).toEqual(['easy']);
  });

  it('waiting to be sent is forgotten if the whole game was started again', () => {
    FakeSocket.newest.drop();
    player.setDifficulty('easy');
    vi.advanceTimersByTime(500);
    FakeSocket.newest.open();
    serverHas('hard', { startedAt: 5000 });
    expect(player.profile.difficulty).toBe('hard');
    expect(sent()).toEqual([]);
  });
});

describe('two vehicles changed in a hurry', () => {
  it('both reach the server, the one in use last', () => {
    player.saveBuild(mine);
    player.saveBuild(heli);
    vi.advanceTimersByTime(300);
    expect(buildsSent()).toEqual([mine, heli]);
    expect(player.profile.build).toEqual(heli);
    expect(buildFor(player.profile, 'car')).toEqual(mine);
  });

  it('both survive the Wi-Fi being off', () => {
    FakeSocket.newest.drop();
    player.saveBuild(mine);
    vi.advanceTimersByTime(300);
    player.saveBuild(heli);
    reconnect();
    expect(buildsSent()).toEqual([mine, heli]);
    expect(player.profile.builds).toEqual({ car: mine, helicopter: heli });
    expect(player.profile.build).toEqual(heli);
  });

  it('never leaves the server thinking the other one is in use', () => {
    player.saveBuild(mine);
    vi.advanceTimersByTime(300);
    player.saveBuild(heli);
    vi.advanceTimersByTime(300);
    // The car's never got there, and the helicopter's did.
    const n = FakeSocket.newest.sent.filter((m) => m.t === 'build').at(-1)!.n!;
    FakeSocket.newest.says({ t: 'buildSaved', n });
    FakeSocket.newest.drop();
    vi.advanceTimersByTime(500);
    FakeSocket.newest.open();
    FakeSocket.newest.says({ t: 'profile', profile: withBuild(saved, heli) });
    expect(buildsSent()).toEqual([mine, heli]);
    expect(player.profile.build).toEqual(heli);
  });
});

/** What's in a save once these caches have given these pieces. */
const having = (openedCaches: string[], foundPieces: PieceId[], extra: Partial<Collection> = {}): Collection => ({ ...emptyCollection(), foundPieces, openedCaches, ...extra });

describe('the weapon to work towards', () => {
  const sent = () => FakeSocket.newest.sent.filter((m) => m.t === 'setGoal').map((m) => m.goal);

  it('shows at once, and older news on its way does not undo it', () => {
    player.setGoal('launcher');
    expect(player.profile.goal).toBe('launcher');
    expect(sent()).toEqual(['launcher']);
    FakeSocket.newest.says({ t: 'profile', profile: { ...saved, name: 'Sam' } });
    FakeSocket.newest.says({ t: 'collection', collection: having([], []), found: null, chestId: null });
    expect(player.profile).toMatchObject({ name: 'Sam', goal: 'launcher' });
    FakeSocket.newest.says({ t: 'profile', profile: { ...saved, goal: 'launcher' } });
    // The server has it, so what it says from here on counts.
    FakeSocket.newest.says({ t: 'profile', profile: { ...saved, goal: 'laser' } });
    expect(player.profile.goal).toBe('laser');
  });

  it('picked with the Wi-Fi off is sent, once, when it is back', () => {
    FakeSocket.newest.drop();
    player.setGoal('laser');
    player.setGoal('launcher');
    reconnect();
    expect(player.profile.goal).toBe('launcher');
    expect(sent()).toEqual(['launcher']);
  });

  it('goes with the old game', () => {
    FakeSocket.newest.drop();
    player.setGoal('laser');
    vi.advanceTimersByTime(500);
    FakeSocket.newest.open();
    FakeSocket.newest.says({ t: 'profile', profile: { ...saved, startedAt: 1_700_000_000_000 } });
    expect(player.profile.goal).toBeNull();
    expect(sent()).toEqual([]);
  });
});

describe('a purple chest', () => {
  const asked = () => FakeSocket.newest.sent.filter((m) => m.t === 'openCache').map((m) => m.cacheId);
  let heard: object[];

  beforeEach(() => {
    heard = [];
    player.onCacheOpened((opened) => heard.push(opened));
  });

  /** The Wi-Fi is back, and this is what the server has. */
  function backTo(collection: object): void {
    vi.advanceTimersByTime(500);
    FakeSocket.newest.open();
    FakeSocket.newest.says({ t: 'profile', profile: { ...saved, ...collection } });
  }

  it('holds what the server says', () => {
    player.openCache('under-the-road');
    FakeSocket.newest.says({ t: 'collection', collection: having(['under-the-road'], ['laser-1']), found: null, chestId: null, foundPiece: 'laser-1', cacheId: 'under-the-road' });
    player.openCache('desert-shelf');
    FakeSocket.newest.says({ t: 'collection', collection: having(['under-the-road', 'desert-shelf'], ['laser-1']), found: null, chestId: null, foundPiece: null, cacheId: 'desert-shelf', repaired: true });
    expect(heard).toEqual([{ cacheId: 'under-the-road', piece: 'laser-1' }, { cacheId: 'desert-shelf', piece: null, repaired: true }]);
    FakeSocket.newest.drop();
    backTo(having(['under-the-road', 'desert-shelf'], ['laser-1']));
    expect(asked()).toEqual([]);
    expect(heard).toHaveLength(2);
  });

  it('opened with the Wi-Fi off is asked about once, when it is back', () => {
    FakeSocket.newest.drop();
    player.openCache('under-the-road');
    backTo({});
    expect(asked()).toEqual(['under-the-road']);
  });

  it('is asked about again if the asking was lost', () => {
    player.openCache('under-the-road');
    FakeSocket.newest.drop();
    backTo({});
    expect(asked()).toEqual(['under-the-road']);
    expect(heard).toEqual([]);
  });

  it('still says what it held if only the answer was lost, and is not opened twice', () => {
    player.openCache('under-the-road');
    player.openCache('desert-shelf');
    player.openCache('ruler-shelf');
    FakeSocket.newest.drop();
    backTo(having(['under-the-road', 'desert-shelf'], ['laser-1', 'launcher-2']));
    expect(heard).toEqual([{ cacheId: 'under-the-road', piece: 'laser-1' }, { cacheId: 'desert-shelf', piece: 'launcher-2' }]);
    expect(asked()).toEqual(['ruler-shelf']);
  });

  it('opened with the Wi-Fi off has nothing to do with a piece found meanwhile on another device', () => {
    FakeSocket.newest.drop();
    player.openCache('under-the-road');
    backTo(having(['desert-shelf'], ['laser-1']));
    expect(heard).toEqual([]);
    expect(player.profile.foundPieces).toEqual(['laser-1']);
  });

  it('is forgotten with the old game', () => {
    player.openCache('under-the-road');
    FakeSocket.newest.drop();
    backTo({ startedAt: 1_700_000_000_000 });
    expect(asked()).toEqual([]);
    expect(heard).toEqual([]);
  });
});

describe('ammunition', () => {
  const slime = (left: number, reloads = 0, made = 1) => ({ slime: { made, reloads, left } });
  const built: Partial<Collection> = { foundParts: ['slime'], foundPieces: [...WEAPONS.slime] };
  const sent = () => FakeSocket.newest.sent.filter((m) => m.t === 'ammoLeft').map((m) => m.weapons);
  const serverSays = (ammo: Collection['ammo'], extra: object = {}) => FakeSocket.newest.says({ t: 'profile', profile: { ...saved, ...built, ammo, ...extra } });
  function backTo(ammo: Collection['ammo'], extra: object = {}): void {
    vi.advanceTimersByTime(500);
    FakeSocket.newest.open();
    serverSays(ammo, extra);
  }

  beforeEach(() => serverSays(slime(1)));

  it('is told once a second however fast they fire, and at once when it is gone', () => {
    for (let i = 1; i <= 10; i++) player.firedDownTo('slime', 1 - i / 20);
    expect(sent()).toEqual([]);
    vi.advanceTimersByTime(1000);
    expect(sent()).toEqual([[{ weapon: 'slime', ...slime(0.5).slime }]]);
    vi.advanceTimersByTime(5000);
    expect(sent()).toHaveLength(1);
    player.firedDownTo('slime', 0);
    expect(sent()).toHaveLength(2);
  });

  it('is never given back by older news on its way', () => {
    player.firedDownTo('slime', 0.5);
    FakeSocket.newest.says({ t: 'collection', collection: { ...emptyCollection(), ...built, ammo: slime(1) }, found: null, chestId: null });
    serverSays(slime(1));
    expect(player.profile.ammo.slime!.left).toBe(0.5);
  });

  it('fired with the Wi-Fi off is told when it is back', () => {
    FakeSocket.newest.drop();
    player.firedDownTo('slime', 0.5);
    vi.advanceTimersByTime(1000);
    FakeSocket.newest.open();
    serverSays(slime(1));
    expect(sent()).toEqual([[{ weapon: 'slime', ...slime(0.5).slime }]]);
    expect(player.profile.ammo.slime!.left).toBe(0.5);
  });

  it('is told again if the telling was lost, even by a page opened since', () => {
    player.firedDownTo('slime', 0.5);
    window.dispatchEvent(new Event('pagehide'));
    player.dispose();
    player = new ProfileClient(connection, 'p1');
    expect(player.profile.ammo.slime!.left).toBe(0.5);
    FakeSocket.newest.sent.length = 0;
    serverSays(slime(1));
    expect(sent()).toEqual([[{ weapon: 'slime', ...slime(0.5).slime }]]);
  });

  it('is told before a reload, so nothing is gained by being quick', () => {
    player.firedDownTo('slime', 0.5);
    expect(player.reload('slime')).toBe(true);
    expect(FakeSocket.newest.sent.slice(-2).map((m) => m.t)).toEqual(['ammoLeft', 'reload']);
    FakeSocket.newest.says({ t: 'collection', collection: { ...emptyCollection(), ...built, ammo: slime(1.5, 1) }, found: null, chestId: null });
    expect(player.profile.ammo.slime).toEqual({ made: 1, reloads: 1, left: 1.5 });
  });

  it('cannot be loaded or made with the Wi-Fi off, nor later by surprise', () => {
    FakeSocket.newest.drop();
    expect(player.reload('slime')).toBe(false);
    expect(player.makeCharge('slime')).toBe(false);
    backTo(slime(1));
    expect(FakeSocket.newest.sent.map((m) => m.t)).not.toContain('reload');
    expect(FakeSocket.newest.sent.map((m) => m.t)).not.toContain('makeCharge');
  });

  it('a ruined weapon comes off, even a vehicle changed here and not saved yet', () => {
    const heard: string[][] = [];
    player.onRuined((weapons) => heard.push(weapons));
    player.saveBuild(fit(saved.build, 'slime', 'nose'));
    const gone = { ...emptyCollection(), ammo: slime(0, 5) };
    FakeSocket.newest.says({ t: 'profile', profile: { ...saved, ...gone } });
    FakeSocket.newest.says({ t: 'collection', collection: gone, found: null, chestId: null, ruined: ['slime'] });
    expect(heard).toEqual([['slime']]);
    expect(Object.values(player.profile.build.parts)).not.toContain('slime');
    expect(player.owned().has('slime')).toBe(false);
  });

  it('goes with the old game', () => {
    player.firedDownTo('slime', 0.5);
    serverSays({}, { foundParts: [], foundPieces: [], startedAt: 1_700_000_000_000 });
    expect(player.profile.ammo).toEqual({});
    vi.advanceTimersByTime(2000);
    expect(sent()).toEqual([]);
  });

  it('in a chest whose answer was lost is still told', () => {
    const heard: object[] = [];
    player.onCacheOpened((opened) => heard.push(opened));
    player.openCache('under-the-road');
    FakeSocket.newest.drop();
    backTo(slime(1), { openedCaches: ['under-the-road'], ammoParts: { 'slime-ammo-2': 1 } });
    expect(heard).toEqual([{ cacheId: 'under-the-road', piece: null, ammo: 'slime-ammo-2' }]);
  });
});

describe('a build that never arrived', () => {
  const again = () => (player = new ProfileClient(connection, 'p1'));

  it('is sent again when the connection turns out to have been dead', () => {
    player.saveBuild(mine);
    vi.advanceTimersByTime(300);
    FakeSocket.newest.drop();
    reconnect();
    expect(player.profile.build).toEqual(mine);
    expect(buildsSent()).toEqual([mine]);
  });

  it('is still here, and sent, after choosing another player or closing the page', () => {
    FakeSocket.newest.drop();
    player.saveBuild(mine);
    player.dispose();
    again();
    expect(player.profile.build).toEqual(mine);
    reconnect();
    expect(player.profile.build).toEqual(mine);
    expect(buildsSent()).toEqual([mine]);
  });

  it('gives way after that to one built since on another device', () => {
    FakeSocket.newest.drop();
    player.saveBuild(mine);
    player.dispose();
    again();
    reconnect(theirs);
    expect(player.profile.build).toEqual(theirs);
    expect(buildsSent()).toEqual([]);
  });

  it('is the last change, even if the one before it was saved', () => {
    player.saveBuild(theirs);
    vi.advanceTimersByTime(300);
    player.saveBuild(mine);
    serverSaves();
    FakeSocket.newest.drop();
    player.dispose();
    again();
    reconnect(theirs);
    expect(player.profile.build).toEqual(mine);
  });

  it('is not undone by older news that was already on its way', () => {
    player.saveBuild(mine);
    vi.advanceTimersByTime(300);
    FakeSocket.newest.says({ t: 'profile', profile: { ...saved, name: 'Sam' } });
    expect(player.profile.name).toBe('Sam');
    expect(player.profile.build).toEqual(mine);
  });

  it('is forgotten once it is saved', () => {
    player.saveBuild(mine);
    vi.advanceTimersByTime(300);
    serverSaves();
    player.dispose();
    again();
    FakeSocket.newest.says({ t: 'profile', profile: withBuild(saved, theirs) });
    expect(player.profile.build).toEqual(theirs);
  });

  it('is nothing to worry about if the note of it is damaged', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    player.saveBuild(mine);
    vi.advanceTimersByTime(300);
    player.dispose();
    localStorage.setItem('bnf.unsaved.p1', '{ junk');
    again();
    FakeSocket.newest.says({ t: 'profile', profile: withBuild(saved, theirs) });
    expect(player.profile.build).toEqual(theirs);
    warn.mockRestore();
  });
});

describe('starting the whole game again', () => {
  const NEW_GAME = 1000;
  let told: ReturnType<typeof vi.fn<() => void>>;
  const chest = () => FakeSocket.newest.sent.filter((m) => m.t === 'openChest');

  beforeEach(() => {
    player.dispose();
    told = vi.fn<() => void>();
    player = new ProfileClient(connection, 'p1', told);
    FakeSocket.newest.says({ t: 'profile', profile: saved });
  });

  it('on another device is news here, and a build from the old game is forgotten', () => {
    player.saveBuild(mine);
    FakeSocket.newest.says({ t: 'profile', profile: { ...saved, startedAt: NEW_GAME } });
    vi.advanceTimersByTime(1000);
    expect(told).toHaveBeenCalledOnce();
    expect(player.profile.build).toEqual(saved.build);
    expect(buildsSent()).toEqual([]);
  });

  it('while this device was offline is found out when it comes back', () => {
    FakeSocket.newest.drop();
    player.saveBuild(mine);
    player.openChest('hilltop');
    vi.advanceTimersByTime(500);
    FakeSocket.newest.open();
    FakeSocket.newest.says({ t: 'profile', profile: { ...saved, startedAt: NEW_GAME } });
    vi.advanceTimersByTime(1000);
    expect(told).toHaveBeenCalledOnce();
    expect(player.profile.build).toEqual(saved.build);
    expect(buildsSent()).toEqual([]);
    // The chest was opened in the old game, and says so.
    expect(chest()).toEqual([{ t: 'openChest', chestId: 'hilltop', startedAt: 0 }]);
  });

  it('is told once, and everything after belongs to the new game', () => {
    for (let i = 0; i < 2; i++) FakeSocket.newest.says({ t: 'profile', profile: { ...saved, startedAt: NEW_GAME } });
    player.openChest('hilltop');
    player.saveBuild(theirs);
    vi.advanceTimersByTime(300);
    expect(told).toHaveBeenCalledOnce();
    expect(chest()[0]).toMatchObject({ startedAt: NEW_GAME });
    expect(FakeSocket.newest.sent.at(-1)).toMatchObject({ t: 'build', build: theirs, startedAt: NEW_GAME });
  });

  it('is no news to a device that has never seen this player', () => {
    const stranger = vi.fn<() => void>();
    new ProfileClient(connection, 'p2', stranger);
    FakeSocket.newest.says({ t: 'profile', profile: { ...defaultProfile('p2'), startedAt: NEW_GAME } });
    expect(stranger).not.toHaveBeenCalled();
  });
});
