/**
 * Ammunition (Stage 147): finding parts, making charges, reloading, running
 * out, and the day a weapon is ruined. First the rules alone, then the server,
 * which is the only one that decides.
 */
import { describe, expect, it } from 'vitest';
import { AMMO_PART_IDS, AMMO_PART_NAMES, CHARGE_NAMES, CHARGE_SHOTS, RELOADS, ammoPartsOf, freshAmmo, isAmmoPartId, isLastCharge, shotsLeft, weaponOfAmmo } from '../../shared/ammo.ts';
import type { Build } from '../../shared/build.ts';
import { CACHES } from '../../shared/level/caches.ts';
import { PIECE_IDS, PIECE_NAMES, WEAPONS, WEAPON_IDS, type WeaponId } from '../../shared/pieces.ts';
import { defaultProfile, sanitiseProfile, type Profile } from '../../shared/profile.ts';
import { parseClient } from '../../shared/protocol.ts';
import { addAmmoPart, ammoPartToFind, canMakeCharge, lowerAmmo, makeCharge, reloadWeapon, sanitiseArsenal, useAmmo, whyNoReload } from '../../shared/rules/ammo.ts';
import { fit } from '../../shared/rules/build.ts';
import { withBuild } from '../../shared/rules/builds.ts';
import { buildWeapon, canBuild, emptyCollection, openCache, pieceToFind, sanitiseCollection, type Collection } from '../../shared/rules/collection.ts';
import { ProfileStore } from '../../server/profileStore.ts';
import { Rooms } from '../../server/rooms.ts';
import { makeServer, tempDir } from '../support/fakeServer.ts';

/** Somebody who has built these, and has had the pieces of nothing else. */
function owning(...weapons: WeaponId[]): Collection {
  let collection: Collection = { ...emptyCollection(), foundPieces: weapons.flatMap((weapon) => [...WEAPONS[weapon]]) };
  for (const weapon of weapons) collection = buildWeapon(collection, weapon).collection;
  return collection;
}

const withCharges = (collection: Collection, weapon: WeaponId, n: number): Collection => ({ ...collection, charges: { ...collection.charges, [weapon]: n } });
const worn = (collection: Collection, weapon: WeaponId, left = 1): Collection => ({ ...collection, ammo: { ...collection.ammo, [weapon]: { made: 1, reloads: RELOADS, left } } });
const rolls = (...numbers: number[]) => () => numbers.shift()!;
const PURPLE = CACHES.find((cache) => cache.holds === 'pieces')!.id;

describe('the ammunition parts', () => {
  it('are two to a weapon, with short names that are no other thing in the game', () => {
    expect(AMMO_PART_IDS).toHaveLength(2 * WEAPON_IDS.length);
    const names = AMMO_PART_IDS.map((part) => AMMO_PART_NAMES[part]);
    expect(new Set(names).size).toBe(names.length);
    const pieces = new Set(PIECE_IDS.map((piece) => PIECE_NAMES[piece].toLowerCase()));
    for (const name of names) {
      expect(name.length, name).toBeLessThanOrEqual(14);
      expect(pieces.has(name.toLowerCase()), name).toBe(false);
    }
    for (const weapon of WEAPON_IDS) {
      for (const part of ammoPartsOf(weapon)) expect(weaponOfAmmo(part)).toBe(weapon);
      expect(CHARGE_NAMES[weapon]).toBeTruthy();
      expect(CHARGE_SHOTS[weapon]).toBeGreaterThan(0);
    }
    expect(isAmmoPartId('laser-1')).toBe(false);
  });
});

describe('finding ammunition', () => {
  it('is only ever for a weapon they have built', () => {
    expect(ammoPartToFind(emptyCollection(), Math.random)).toBeNull();
    const two = owning('slime', 'pie');
    for (let i = 0; i < 200; i++) expect(['slime', 'pie']).toContain(weaponOfAmmo(ammoPartToFind(two, Math.random, ['laser'])!));
  });

  it('leans to what is on the vehicle', () => {
    const all = owning(...WEAPON_IDS);
    expect(weaponOfAmmo(ammoPartToFind(all, rolls(0.1, 0, 0), ['quack'])!)).toBe('quack');
    expect(weaponOfAmmo(ammoPartToFind(all, rolls(0.9, 0, 0), ['quack'])!)).toBe('laser');
  });

  it('gives the part they have fewer of, so two finds for one weapon always make a charge', () => {
    let one = owning('slime');
    for (let i = 0; i < 6; i++) one = addAmmoPart(one, ammoPartToFind(one, Math.random)!);
    expect(one.ammoParts).toEqual({ 'slime-ammo-1': 3, 'slime-ammo-2': 3 });
  });

  it('is what a purple chest holds only when there is no piece left to find', () => {
    const some = openCache(owning('slime'), PURPLE, () => 0);
    expect(some.kind).toBe('found');
    const all = openCache(owning(...WEAPON_IDS), PURPLE, () => 0);
    expect(all.kind).toBe('foundAmmo');
    expect(all.collection.ammoParts).toEqual({ 'laser-ammo-1': 1 });
    expect(openCache(all.collection, PURPLE, () => 0).kind).toBe('alreadyOpen');
  });

  it("is nothing for somebody with every piece and no weapon: it mends their vehicle", () => {
    expect(openCache({ ...emptyCollection(), foundPieces: [...PIECE_IDS] }, PURPLE, () => 0).kind).toBe('repaired');
  });
});

describe('making a charge and loading it', () => {
  it('takes one of each part', () => {
    const start = addAmmoPart(addAmmoPart(owning('slime'), 'slime-ammo-1'), 'slime-ammo-1');
    expect(canMakeCharge(start, 'slime')).toBe(false);
    expect(makeCharge(start, 'slime')).toEqual({ done: false, owner: start });
    const made = makeCharge(addAmmoPart(start, 'slime-ammo-2'), 'slime');
    expect(made.done).toBe(true);
    expect(made.owner.ammoParts).toEqual({ 'slime-ammo-1': 1, 'slime-ammo-2': 0 });
    expect(made.owner.charges).toEqual({ slime: 1 });
  });

  it('goes on top of what is left, and wastes none', () => {
    const half = useAmmo(withCharges(owning('slime'), 'slime', 2), { weapon: 'slime', made: 1, reloads: 0, left: 0.25 }).owner;
    const loaded = reloadWeapon(half, 'slime', 0);
    expect(loaded.owner.ammo.slime).toEqual({ made: 1, reloads: 1, left: 1.25 });
    expect(loaded.owner.charges.slime).toBe(1);
    // The same tap again.
    expect(reloadWeapon(loaded.owner, 'slime', 0).done).toBe(false);
  });

  it('says why not', () => {
    const slime = owning('slime');
    const low = { ...slime, ammo: { slime: { made: 1, reloads: 0, left: 0.5 } } };
    expect(whyNoReload(slime, 'pie')).toBe('notBuilt');
    expect(whyNoReload(withCharges(slime, 'slime', 1), 'slime')).toBe('full');
    expect(whyNoReload(low, 'slime')).toBe('noCharge');
    expect(whyNoReload(withCharges(low, 'slime', 1), 'slime')).toBeNull();
    expect(whyNoReload(withCharges(worn(slime, 'slime', 0.5), 'slime', 1), 'slime')).toBe('wornOut');
  });
});

describe('running out', () => {
  it('only ever goes down, and only for the charge that was fired', () => {
    const slime = owning('slime');
    const say = (owner: Collection, left: number, made = 1, reloads = 0) => useAmmo(owner, { weapon: 'slime', made, reloads, left }).owner;
    const used = say(slime, 0.4);
    expect(used.ammo.slime!.left).toBe(0.4);
    expect(say(used, 0.4)).toBe(used);
    expect(say(used, 0.9)).toBe(used);
    expect(say(used, 0.1, 2)).toBe(used);
    expect(say(used, 0.1, 1, 1)).toBe(used);
  });

  it('leaves the weapon empty, not ruined, until the last reload', () => {
    let slime = withCharges(owning('slime'), 'slime', RELOADS);
    for (let reloads = 0; reloads < RELOADS; reloads++) {
      const empty = useAmmo(slime, { weapon: 'slime', made: 1, reloads, left: 0 });
      expect(empty.ruined).toBe(false);
      expect(empty.owner.foundParts).toContain('slime');
      slime = reloadWeapon(empty.owner, 'slime', reloads).owner;
    }
    expect(isLastCharge(slime.ammo.slime!)).toBe(true);
    const almost = useAmmo(slime, { weapon: 'slime', made: 1, reloads: RELOADS, left: 0.01 });
    expect(almost.ruined).toBe(false);
    expect(useAmmo(almost.owner, { weapon: 'slime', made: 1, reloads: RELOADS, left: 0 }).ruined).toBe(true);
  });

  it('then it is unbuilt, its pieces are out there again, and nothing else is touched', () => {
    const before = withCharges(worn(owning('slime', 'pie'), 'slime'), 'slime', 1);
    const { owner, ruined } = useAmmo(addAmmoPart(before, 'slime-ammo-1'), { weapon: 'slime', made: 1, reloads: RELOADS, left: 0 });
    expect(ruined).toBe(true);
    expect(owner.foundParts).toEqual(['pie']);
    expect(owner.foundPieces).toEqual([...WEAPONS.pie]);
    expect(canBuild(owner, 'slime')).toBe(false);
    expect(pieceToFind({ ...owner, goal: 'slime' }, () => 0)).toBe('slime-1');
    // Kept for the next one.
    expect(owner.charges.slime).toBe(1);
    expect(owner.ammoParts['slime-ammo-1']).toBe(1);
  });

  it('and the next one starts full, out of reach of news about the last', () => {
    const ruined = useAmmo(worn(owning('slime'), 'slime'), { weapon: 'slime', made: 1, reloads: RELOADS, left: 0 }).owner;
    const again = buildWeapon({ ...ruined, foundPieces: [...WEAPONS.slime] }, 'slime').collection;
    expect(again.ammo.slime).toEqual({ made: 2, reloads: 0, left: 1 });
    expect(useAmmo(again, { weapon: 'slime', made: 1, reloads: 0, left: 0 }).owner).toBe(again);
  });

  it('never shows nothing while there is something', () => {
    expect(shotsLeft('slime', freshAmmo())).toBe(CHARGE_SHOTS.slime);
    expect(shotsLeft('slime', { ...freshAmmo(), left: 0.0001 })).toBe(1);
    expect(shotsLeft('slime', { ...freshAmmo(), left: 0 })).toBe(0);
  });
});

describe('two copies of the same weapon', () => {
  it('agree on the lower, for the same charge only', () => {
    const at = (left: number, reloads = 0) => ({ slime: { made: 1, reloads, left } });
    expect(lowerAmmo(at(0.9), at(0.5))).toEqual(at(0.5));
    expect(lowerAmmo(at(0.5), at(0.9))).toEqual(at(0.5));
    expect(lowerAmmo(at(1.2, 1), at(0.1))).toEqual(at(1.2, 1));
    expect(lowerAmmo({}, at(0.1))).toEqual({});
  });
});

describe('saves', () => {
  it('from before there was ammunition lose nothing, and every weapon in them is full', () => {
    const old = { foundParts: ['drill', 'slime'], foundPieces: [...WEAPONS.slime, 'pie-1'] };
    const now = sanitiseCollection(old);
    expect(now.foundParts).toEqual(['drill', 'slime']);
    expect(now.foundPieces).toEqual(old.foundPieces);
    expect(now.ammo).toEqual({ slime: { made: 1, reloads: 0, left: 1 } });
    expect(now.ammoParts).toEqual({});
    expect(now.charges).toEqual({});
  });

  it('come back as they were', () => {
    const now = withCharges(addAmmoPart(worn(owning('slime', 'pie'), 'pie', 0.3333), 'pie-ammo-2'), 'slime', 3);
    expect(sanitiseCollection(JSON.parse(JSON.stringify(now)))).toEqual(now);
  });

  it('keep only what makes sense', () => {
    const odd = sanitiseArsenal(
      { ammoParts: { 'slime-ammo-1': -1, 'pie-ammo-1': 2, sand: 4, 'pie-ammo-2': 1.5 }, charges: { slime: '3', pie: 1, cannon: 2 }, ammo: { slime: { made: 1, reloads: 99, left: 1 }, pie: 'full' } },
      ['slime'],
    );
    expect(odd).toEqual({ ammoParts: { 'pie-ammo-1': 2 }, charges: { pie: 1 }, ammo: { slime: freshAmmo() } });
    expect(sanitiseArsenal({ ammoParts: [], charges: null, ammo: 3 }, [])).toEqual({ ammoParts: {}, charges: {}, ammo: {} });
  });
});

describe('messages', () => {
  const parse = (message: object) => parseClient(JSON.stringify(message));
  const used = { weapon: 'slime', made: 1, reloads: 0, left: 0.5 };

  it('are read when they make sense', () => {
    expect(parse({ t: 'makeCharge', weapon: 'slime', startedAt: 4 })).toEqual({ t: 'makeCharge', weapon: 'slime', startedAt: 4 });
    expect(parse({ t: 'reload', weapon: 'slime', reloads: 2 })).toEqual({ t: 'reload', weapon: 'slime', reloads: 2 });
    expect(parse({ t: 'ammoLeft', weapons: [{ ...used, extra: 1 }] })).toEqual({ t: 'ammoLeft', weapons: [used] });
  });

  it.each([
    { t: 'makeCharge', weapon: 'cannon' },
    { t: 'reload', weapon: 'slime' },
    { t: 'reload', weapon: 'slime', reloads: -1 },
    { t: 'ammoLeft', weapons: [] },
    { t: 'ammoLeft', weapons: 'all' },
    { t: 'ammoLeft', weapons: [used, { ...used, left: -1 }] },
    { t: 'ammoLeft', weapons: [{ ...used, weapon: 'cannon' }] },
    { t: 'ammoLeft', weapons: Array(13).fill(used) },
  ])('and dropped when they don’t: %j', (message) => expect(parse(message)).toBeNull());
});

describe('the server', () => {
  const armed: Build = fit(defaultProfile('p1').build, 'slime', 'nose');

  async function playing(change: (p: Profile) => Profile) {
    const dir = await tempDir();
    await new ProfileStore(dir).update('p1', change);
    const { server, device } = await makeServer(dir);
    server.rooms = new Rooms({ loadProfile: (id) => server['profiles'].load(id) });
    const me = device();
    await me.say({ t: 'hello', profile: 'p1', device: 'ipad' });
    /** What's really on the disk. */
    const save = () => new ProfileStore(dir).load('p1');
    return { server, me, device, save };
  }
  const withSlime = (p: Profile): Profile => withBuild({ ...p, ...owning('slime') }, armed);

  it('makes a charge, loads it, and a repeated reload changes nothing', async () => {
    const { me, save } = await playing((p) => ({ ...withSlime(p), ammoParts: { 'slime-ammo-1': 2, 'slime-ammo-2': 2 } }));
    await me.say({ t: 'ammoLeft', weapons: [{ weapon: 'slime', made: 1, reloads: 0, left: 0 }] });
    await me.say({ t: 'makeCharge', weapon: 'slime' });
    await me.say({ t: 'makeCharge', weapon: 'slime' });
    await me.say({ t: 'reload', weapon: 'slime', reloads: 0 });
    await me.say({ t: 'reload', weapon: 'slime', reloads: 0 });
    expect(me.last('collection')!.collection).toMatchObject({ charges: { slime: 1 }, ammo: { slime: { made: 1, reloads: 1, left: 1 } }, ammoParts: { 'slime-ammo-1': 0, 'slime-ammo-2': 0 } });
    expect((await save()).ammo.slime).toEqual({ made: 1, reloads: 1, left: 1 });
  });

  it('keeps what is left when a weapon comes off and goes back on', async () => {
    const { me, save } = await playing(withSlime);
    await me.say({ t: 'ammoLeft', weapons: [{ weapon: 'slime', made: 1, reloads: 0, left: 0.3 }] });
    await me.say({ t: 'build', build: defaultProfile('p1').build });
    await me.say({ t: 'build', build: armed });
    expect((await save()).ammo.slime!.left).toBe(0.3);
  });

  it('takes a ruined weapon off every vehicle, and says so', async () => {
    const heli = fit({ ...defaultProfile('p1').build, body: 'helicopter', parts: {}, springs: {} } as Build, 'slime', 'nose');
    const { me, device, save } = await playing((p) => withBuild(withBuild({ ...p, ...worn(owning('slime', 'pie'), 'slime') }, heli), armed));
    const other = device();
    await other.say({ t: 'hello', profile: 'p2', device: 'phone' });
    await me.say({ t: 'createRoom' });
    await other.say({ t: 'join', code: me.last('room')!.room.code });
    await me.say({ t: 'ammoLeft', weapons: [{ weapon: 'slime', made: 1, reloads: RELOADS, left: 0 }] });
    expect(me.last('collection')).toMatchObject({ ruined: ['slime'], found: null, collection: { foundParts: ['pie'] } });
    expect(JSON.stringify(me.last('profile')!.profile.builds)).not.toContain('"slime"');
    const saved = await save();
    expect(Object.values(saved.builds).flatMap((build) => Object.values(build.parts))).not.toContain('slime');
    expect(Object.keys(saved.builds).sort()).toEqual(['car', 'helicopter']);
    expect(other.last('room')!.room.members.find((m) => m.profile === 'p1')!.build.parts).not.toHaveProperty('nose');
    // The same news again: it's gone already.
    me.inbox.length = 0;
    await me.say({ t: 'ammoLeft', weapons: [{ weapon: 'slime', made: 1, reloads: RELOADS, left: 0 }] });
    expect(me.inbox).toEqual([]);
  });

  it('believes nothing from a game that was started again', async () => {
    const { me, save } = await playing((p) => ({ ...withSlime(p), startedAt: 50, charges: { slime: 1 } }));
    await me.say({ t: 'ammoLeft', weapons: [{ weapon: 'slime', made: 1, reloads: 0, left: 0 }], startedAt: 40 });
    await me.say({ t: 'reload', weapon: 'slime', reloads: 0, startedAt: 40 });
    expect(await save()).toMatchObject({ ammo: { slime: { left: 1, reloads: 0 } }, charges: { slime: 1 } });
  });

  it('puts ammunition in a purple chest once every weapon is built, for one on the vehicle more often than not', async () => {
    const { me } = await playing((p) => withBuild({ ...p, ...owning(...WEAPON_IDS) }, armed));
    await me.say({ t: 'openCache', cacheId: PURPLE });
    expect(me.last('collection')).toMatchObject({ foundPiece: null, foundAmmo: 'slime-ammo-1', cacheId: PURPLE });
    expect(me.last('collection')).not.toHaveProperty('repaired');
  });

  it('starting the whole game again clears it all', async () => {
    const { me, save } = await playing((p) => ({ ...withSlime(p), charges: { slime: 2 } }));
    await me.say({ t: 'startOver', players: ['p1'] });
    expect(await save()).toMatchObject({ ammo: {}, charges: {}, ammoParts: {} });
  });

  it('never saves anything a save can’t hold', () => {
    const p = { ...defaultProfile('p1'), ...worn(owning('slime'), 'slime', 0.5) };
    expect(sanitiseProfile(JSON.parse(JSON.stringify(p)), 'p1')).toEqual(p);
  });
});
