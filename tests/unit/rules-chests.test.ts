/**
 * Spec §7 "Chest rules": the most important rules in the game.
 */
import { describe, expect, it } from 'vitest';
import { CHESTS } from '../../shared/level/chests.ts';
import { emptyCollection, openChest, ownedParts } from '../../shared/rules/collection.ts';
import { ProfileStore } from '../../server/profileStore.ts';
import { makeServer } from '../support/fakeServer.ts';

describe('openChest (pure rules)', () => {
  it('gives the part and remembers the chest', () => {
    const result = openChest(emptyCollection(), 'hilltop');
    expect(result.kind).toBe('found');
    expect(result.collection).toEqual({ foundParts: ['drill'], openedChests: ['hilltop'], foundPieces: [], openedCaches: [], goal: null, finishedLevels: [], ammoParts: {}, charges: {}, ammo: {} });
  });

  it('gives one part when opened twice', () => {
    const once = openChest(emptyCollection(), 'hilltop').collection;
    const twice = openChest(once, 'hilltop');
    expect(twice.kind).toBe('alreadyOpen');
    expect(twice.collection.foundParts).toEqual(['drill']);
  });

  it('ignores chests that do not exist', () => {
    expect(openChest(emptyCollection(), 'secret').kind).toBe('noSuchChest');
  });

  it('has three chests holding the three chest parts', () => {
    expect(CHESTS.filter((c) => c.level === 'green-hills').map((c) => c.part).sort()).toEqual(['drill', 'shield', 'spring']);
  });

  it('owns starter parts from the start', () => {
    expect([...ownedParts(emptyCollection())].sort()).toEqual(
      ['armour', 'booster', 'cabin', 'cannon', 'engine', 'wheel', 'wing'],
    );
  });
});

describe('chests on the server, two players', () => {
  async function twoPlayers() {
    const harness = await makeServer();
    const p1 = harness.device();
    const p2 = harness.device();
    await p1.say({ t: 'hello', profile: 'p1', device: 'ipad' });
    await p2.say({ t: 'hello', profile: 'p2', device: 'iphone' });
    return { ...harness, p1, p2 };
  }

  it('Player 1 opening a chest changes nothing in Player 2\'s collection', async () => {
    const { p1, p2, dir } = await twoPlayers();
    await p1.say({ t: 'openChest', chestId: 'hilltop' });
    expect(p1.last('collection')).toMatchObject({ found: 'drill', collection: { foundParts: ['drill'] } });
    expect(p2.last('collection')).toBeUndefined();
    const p2Saved = await new ProfileStore(dir).load('p2');
    expect(p2Saved.foundParts).toEqual([]);
    expect(p2Saved.openedChests).toEqual([]);
  });

  it('opening the same chest twice gives one part', async () => {
    const { p1 } = await twoPlayers();
    await p1.say({ t: 'openChest', chestId: 'cave-step' });
    await p1.say({ t: 'openChest', chestId: 'cave-step' });
    const last = p1.last('collection');
    expect(last?.found).toBeNull();
    expect(last?.collection.foundParts).toEqual(['shield']);
  });

  it('both players can open the same chest, each for themselves', async () => {
    const { p1, p2 } = await twoPlayers();
    await p1.say({ t: 'openChest', chestId: 'over-the-gap' });
    await p2.say({ t: 'openChest', chestId: 'over-the-gap' });
    expect(p1.last('collection')?.found).toBe('spring');
    expect(p2.last('collection')?.found).toBe('spring');
  });

  it('keeps found parts across a server restart', async () => {
    const { p1, dir } = await twoPlayers();
    await p1.say({ t: 'openChest', chestId: 'hilltop' });
    const restarted = await makeServer(dir);
    const again = restarted.device();
    await again.say({ t: 'hello', profile: 'p1', device: 'ipad' });
    expect(again.last('profile')?.profile.foundParts).toEqual(['drill']);
  });
});
