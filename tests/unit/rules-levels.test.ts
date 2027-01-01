import { describe, expect, it } from 'vitest';
import { LEVELS, LEVEL_IDS, ROAD, isLevelId, levelInfo, type LevelId } from '../../shared/level/levels.ts';
import { LEVEL_DATA, isBuilt } from '../../shared/level/registry.ts';
import { finishLevel, nextLevel, openLevels, openedBy, openersOf, sanitiseFinished } from '../../shared/rules/levels.ts';

/** Pretend these levels are built, to try the rules ahead of the levels themselves. */
const builtOnly = (...ids: LevelId[]) => (id: LevelId) => ids.includes(id);

describe('the level list', () => {
  it('has World 1\'s eleven levels in order, then Clankosaurus and the side stop, then World 2\'s ten; a boss has no number', () => {
    expect(LEVELS.map((l) => l.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, null, null, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21]);
    expect(ROAD.map((l) => l.id)).toEqual(LEVEL_IDS.filter((id) => id !== 'big-grudge'));
    expect(LEVELS.map((l) => l.id)).toEqual([...LEVEL_IDS]);
    expect(levelInfo('dusty-dunes')).toMatchObject({ number: 3, name: 'Dusty Dunes', prize: 'Paddle wheels' });
  });

  it('goes from Moon Base to Dino Volcano, and from there to the boss', () => {
    expect(nextLevel('moon-base')).toBe('dino-volcano');
    expect(nextLevel('dino-volcano')).toBe('clankosaurus');
  });

  it('opens World 2 after Dino Volcano, without having to beat Clankosaurus, and after him too', () => {
    const all = () => true;
    expect(openLevels([['dino-volcano']], all).has('sugar-rush')).toBe(true);
    expect(nextLevel('clankosaurus', all)).toBe('sugar-rush');
    expect(openLevels([['moon-base']], all).has('sugar-rush')).toBe(false);
    expect(nextLevel('sugar-rush', all)).toBe('spooky-manor');
    expect(nextLevel('mothership', all)).toBeNull();
  });

  it('opens both Dino Volcano and the boss after Moon Base, so nobody loses him', () => {
    const open = openLevels([['moon-base']]);
    expect(open.has('dino-volcano')).toBe(true);
    expect(open.has('clankosaurus')).toBe(true);
    expect(openLevels([['cloud-islands']]).has('clankosaurus')).toBe(false);
    expect(openedBy('clankosaurus')).toBe('moon-base');
    expect(openedBy('dino-volcano')).toBe('moon-base');
    expect(openedBy('dusty-dunes')).toBe('green-hills');
    expect(openedBy('green-hills')).toBeNull();
  });

  it("opens Big Grudge after Deep Sea or Giant's Playroom, and he opens nothing more", () => {
    expect(openLevels([['deep-sea']]).has('big-grudge')).toBe(true);
    expect(openLevels([['giants-playroom']]).has('big-grudge')).toBe(true);
    for (const id of LEVEL_IDS.filter((level) => !['deep-sea', 'giants-playroom', 'big-grudge'].includes(level))) {
      expect(openLevels([[id]]).has('big-grudge'), `after ${id}`).toBe(false);
    }
    expect(openersOf('big-grudge')).toEqual(['deep-sea', 'giants-playroom']);
    expect(openedBy('big-grudge')).toBe('deep-sea');
    expect(nextLevel('big-grudge')).toBeNull();
    expect([...openLevels([['big-grudge']])].sort()).toEqual(['big-grudge', 'green-hills']);
  });

  it('names every level that opens another, and agrees with what finishing them does', () => {
    expect(openersOf('green-hills')).toEqual([]);
    for (const id of LEVEL_IDS) for (const before of openersOf(id)) expect(openLevels([[before]]).has(id), `${before} opens ${id}`).toBe(true);
    expect(openersOf('big-grudge', builtOnly('giants-playroom', 'big-grudge'))).toEqual(['giants-playroom']);
  });

  it('opens both Whispering Woods and Dusty Dunes after Green Hills, so nobody loses the desert', () => {
    const open = openLevels([['green-hills']]);
    expect([...open].sort()).toEqual(['dusty-dunes', 'green-hills', 'whispering-woods']);
    expect(openedBy('whispering-woods')).toBe('green-hills');
    expect(nextLevel('whispering-woods')).toBe('dusty-dunes');
  });

  it("opens both Giant's Playroom and Cloud Islands after Frozen Peak, so nobody loses the islands", () => {
    const open = openLevels([['frozen-peak']]);
    expect(open.has('giants-playroom')).toBe(true);
    expect(open.has('cloud-islands')).toBe(true);
    expect(openedBy('giants-playroom')).toBe('frozen-peak');
    expect(nextLevel('giants-playroom')).toBe('skyscraper-site');
    expect(nextLevel('skyscraper-site')).toBe('cloud-islands');
  });

  it('locks nothing that was open before the Playroom and the levels after it were built', () => {
    const newer: readonly LevelId[] = ['giants-playroom', 'train-yard', 'deep-sea', 'skyscraper-site'];
    const before = (id: LevelId) => !newer.includes(id) && isBuilt(id);
    for (const finished of LEVEL_IDS.filter(before)) {
      const now = openLevels([[finished]]);
      for (const id of openLevels([[finished]], before)) expect(now.has(id), `${id} after ${finished}`).toBe(true);
    }
  });

  it('knows a level id when it sees one', () => {
    expect(isLevelId('green-hills')).toBe(true);
    expect(isLevelId('atlantis')).toBe(false);
    expect(isLevelId(3)).toBe(false);
  });

  it('has Green Hills built, with data that knows its own id', () => {
    expect(isBuilt('green-hills')).toBe(true);
    for (const [id, data] of LEVEL_DATA) expect(data.id).toBe(id);
  });
});

describe('which levels are open', () => {
  it('opens level 1 to begin with, and nothing else', () => {
    expect([...openLevels([[]])]).toEqual(['green-hills']);
    expect([...openLevels([])]).toEqual(['green-hills']);
  });

  it('opens the next level when one is finished', () => {
    const built = builtOnly('green-hills', 'dusty-dunes', 'frozen-peak', 'moon-base');
    expect([...openLevels([['dusty-dunes']], built)].sort()).toEqual(['dusty-dunes', 'frozen-peak', 'green-hills']);
  });

  it('skips levels that are not built yet, so the map keeps its numbers', () => {
    const built = builtOnly('green-hills', 'dusty-dunes', 'moon-base');
    expect(nextLevel('green-hills', built)).toBe('dusty-dunes');
    expect(nextLevel('dusty-dunes', built)).toBe('moon-base');
    expect(nextLevel('moon-base', built)).toBeNull();
    expect([...openLevels([['green-hills']], built)].sort()).toEqual(['dusty-dunes', 'green-hills']);
  });

  it('never opens a level that is not built, even if a save says it was finished', () => {
    expect(openLevels([['frozen-peak']], builtOnly('green-hills')).has('frozen-peak')).toBe(false);
  });

  it('will keep everything open once the last three levels are built', () => {
    const everything = () => true;
    const before = (id: LevelId) => !['train-yard', 'deep-sea', 'skyscraper-site'].includes(id);
    for (const id of LEVEL_IDS.filter(before)) {
      const now = openLevels([[id]], everything);
      for (const open of openLevels([[id]], before)) expect(now.has(open), `${id} opened ${open}`).toBe(true);
    }
    expect(openedBy('train-yard', everything)).toBe('frozen-peak');
    expect(openedBy('deep-sea', everything)).toBe('train-yard');
    expect(openedBy('skyscraper-site', everything)).toBe('giants-playroom');
  });

  it('together, opens a level if either player has opened it', () => {
    const built = builtOnly('green-hills', 'dusty-dunes', 'frozen-peak');
    const mine: LevelId[] = [];
    const theirs: LevelId[] = ['green-hills', 'dusty-dunes'];
    expect([...openLevels([mine, theirs], built)].sort()).toEqual(['dusty-dunes', 'frozen-peak', 'green-hills']);
  });

  it('remembers a finished level once, however often it is finished', () => {
    expect(finishLevel(finishLevel([], 'green-hills'), 'green-hills')).toEqual(['green-hills']);
  });

  it('cleans a saved list: no strangers, no repeats', () => {
    expect(sanitiseFinished(['green-hills', 'atlantis', 7, 'green-hills'])).toEqual(['green-hills']);
    expect(sanitiseFinished('green-hills')).toEqual([]);
  });
});

describe('saves from before there were levels', () => {
  it('load with their parts and chests, and no levels finished yet', async () => {
    const { sanitiseProfile } = await import('../../shared/profile.ts');
    const old = { name: 'Sam', foundParts: ['drill'], openedChests: ['hilltop'], build: { parts: { middle: 'cabin', nose: 'drill' }, springs: {} } };
    const profile = sanitiseProfile(old, 'p1');
    expect(profile).toMatchObject({ foundParts: ['drill'], openedChests: ['hilltop'], finishedLevels: [] });
    expect(profile.build.parts.nose).toBe('drill');
  });
});
