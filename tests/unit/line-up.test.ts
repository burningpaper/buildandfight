/** Who the map says is waiting in each level, and what the garage says about each weapon. */
import { describe, expect, it } from 'vitest';
import { bossLine, lineUp, lineUpWords } from '../../client/src/ui/lineUp.ts';
import { robotFaceUrl } from '../../client/src/ui/robotFaces.ts';
import { strengthWords } from '../../client/src/ui/robotGroups.ts';
import { DIFFICULTIES } from '../../shared/difficulty.ts';
import { LEVEL_DATA, LONG_LEVELS } from '../../shared/level/registry.ts';
import { thinned } from '../../shared/level/thinned.ts';
import { ROBOTS, type RobotKind } from '../../shared/sim/robots/index.ts';
import { GROUP_OF } from '../../shared/weaponStrengths.ts';

const total = (groups: readonly { count: number }[]) => groups.reduce((sum, { count }) => sum + count, 0);

describe('who is waiting', () => {
  it.each(DIFFICULTIES)('counts every robot that turns up on %s, each in its own group', (difficulty) => {
    for (const level of LEVEL_DATA.values()) {
      const groups = lineUp(level.id, difficulty);
      expect(total(groups), level.id).toBe(thinned(level, difficulty).robots.length);
      for (const { group, kinds, count } of groups) {
        expect(total(kinds)).toBe(count);
        for (const { kind } of kinds) expect(GROUP_OF[kind]).toBe(group);
      }
    }
  });

  it('has fewer on Easy, and the biggest group first', () => {
    for (const { id } of LONG_LEVELS) {
      const hard = lineUp(id, 'hard');
      expect(total(lineUp(id, 'easy')), id).toBeLessThan(total(hard));
      expect(hard.map(({ count }) => count)).toEqual(hard.map(({ count }) => count).sort((a, b) => b - a));
    }
  });

  it('says it in words', () => {
    expect(lineUpWords('green-hills', 'hard')).toBe('Robots: 31 chargers, 15 flyers, 8 jumpers, 4 armoured.');
  });

  it('says a boss takes the same from every weapon, and names its helpers', () => {
    expect(bossLine('green-hills')).toBeNull();
    expect(lineUpWords('big-grudge', 'hard')).toBe('Every weapon hurts Big Grudge the same.');
    expect(lineUpWords('clankosaurus', 'hard')).toBe('Every weapon hurts Clankosaurus the same. Robots: 3 chargers, 2 flyers.');
  });
});

it.each(Object.keys(ROBOTS) as RobotKind[])('has a picture of %s, with no two of its pieces sharing a name', (kind) => {
  const svg = decodeURIComponent(robotFaceUrl(kind));
  const ids = [...svg.matchAll(/\bid="([^"]+)"/g)].map(([, id]) => id!);
  expect(new Set(ids).size).toBe(ids.length);
  for (const [, id] of svg.matchAll(/url\(#([^)]+)\)/g)) expect(ids).toContain(id);
});

it('says what a weapon is good against', () => {
  expect(strengthWords('laser')).toBe('Strong against flyers, weak against armoured robots');
  expect(strengthWords('cannon')).toBe('The same against every robot');
});
