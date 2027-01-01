/** What Easy and Medium change, and what they leave alone (Stages 122 and 124). */
import { describe, expect, it } from 'vitest';
import { DIFFICULTIES, easiest } from '../../shared/difficulty.ts';
import { CLANKOSAURUS_ARENA } from '../../shared/level/clankosaurus.ts';
import { LEVELS } from '../../shared/level/levels.ts';
import { LONG_LEVELS, isBuilt, levelData } from '../../shared/level/registry.ts';
import { SMALLEST_PACK, thinned } from '../../shared/level/thinned.ts';
import { BOSS, STOMP } from '../../shared/sim/boss/index.ts';
import { ROBOTS } from '../../shared/sim/robots/index.ts';
import { STRENGTH, strengthOf } from '../../shared/sim/strength.ts';
import { Party } from '../support/pair.ts';
import { driver } from '../support/pilots.ts';
import { bare, starterFull } from '../support/physicsHarness.ts';

const GENTLER = ['medium', 'easy'] as const;

describe('strength', () => {
  it('on Hard alone is the game as it was', () => {
    expect(strengthOf('hard', 1)).toEqual({ damage: 1, pause: 1, health: 1, bossDamage: 1 });
  });

  it.each(DIFFICULTIES)('on %s goes up with each player', (difficulty) => {
    const [alone, two, three] = STRENGTH[difficulty];
    for (const [fewer, more] of [[alone, two], [two, three]] as const) {
      expect(more.damage).toBeGreaterThan(fewer.damage);
      expect(more.health).toBeGreaterThan(fewer.health);
      expect(more.bossDamage).toBeGreaterThan(fewer.bossDamage);
      expect(more.pause).toBeLessThan(fewer.pause);
    }
  });

  it('has an answer for an odd number of players', () => {
    expect(strengthOf('easy', 0)).toBe(STRENGTH.easy[0]);
    expect(strengthOf('easy', 9)).toBe(STRENGTH.easy[2]);
  });

  it('for a team is the easiest of theirs', () => {
    expect(easiest(['hard', 'easy', 'medium'])).toBe('easy');
    expect(easiest(['hard', 'medium'])).toBe('medium');
    expect(easiest(['hard'])).toBe('hard');
  });
});

describe.each(LEVELS.map(({ id }) => id).filter(isBuilt))('who turns up on %s', (id) => {
  const level = levelData(id);

  it('is everyone on Hard', () => {
    expect(thinned(level, 'hard')).toBe(level);
  });

  it('is fewer on Medium, fewer still on Easy, and the same ones every time', () => {
    const [medium, easy] = GENTLER.map((difficulty) => thinned(level, difficulty).robots.length) as [number, number];
    expect(medium).toBeLessThanOrEqual(level.robots.length);
    expect(easy).toBeLessThanOrEqual(medium);
    if (level.robots.length > 10) {
      expect(medium).toBeLessThan(level.robots.length * 0.85);
      expect(easy).toBeLessThan(level.robots.length * 0.65);
    }
    for (const difficulty of GENTLER) expect(thinned(level, difficulty)).toEqual(thinned(level, difficulty));
  });

  it.each(GENTLER)('on %s still guards every fence, and Snapjaw the gate', (difficulty) => {
    const left = thinned(level, difficulty);
    const here = new Set(left.robots.map((robot) => robot.id));
    expect(left.fights?.length).toBe(level.fights?.length);
    for (const [i, fight] of (left.fights ?? []).entries()) {
      const usual = level.fights![i]!;
      expect(fight.robots.length).toBeGreaterThanOrEqual(Math.min(SMALLEST_PACK, usual.robots.length));
      for (const robot of fight.robots) {
        expect(usual.robots).toContain(robot);
        expect(here).toContain(robot);
      }
    }
    const snapjaws = (robots: typeof level.robots) => robots.filter(({ kind }) => kind === 'snapjaw').map((robot) => robot.id);
    expect(snapjaws(left.robots)).toEqual(snapjaws(level.robots));
  });

  it.each(GENTLER)('on %s changes nothing else', (difficulty) => {
    const apartFromRobots = (data: typeof level) => ({ ...data, robots: [], fights: data.fights?.map((fight) => ({ ...fight, robots: [] })) });
    expect(apartFromRobots(thinned(level, difficulty))).toEqual(apartFromRobots(level));
  });
});

describe('a boss', () => {
  it.each(DIFFICULTIES)('on %s has as much health as that, and hits as hard as that, on both screens', (difficulty) => {
    const share = { hard: 1, medium: 0.75, easy: 0.5 }[difficulty];
    const party = new Party(CLANKOSAURUS_ARENA, [bare, bare], [0, 1], difficulty);
    party.play(0.5);
    const [one, two] = party.devices.map(({ run }) => run.boss!);
    for (const boss of [one!, two!]) expect(boss.state.maxHealth).toBeCloseTo(BOSS.health * share * BOSS.togetherHealth[1]);
    const { x } = party.devices[1]!.run.car.pose();
    Object.assign(one!.state, { x: x + 3, facing: -1, phase: 'warning', attack: 'stomp', timer: 0 });
    party.play(3);
    expect(party.devices[1]!.saw('hurt')[0]?.amount).toBeCloseTo(STOMP.damage * strengthOf(difficulty, 2).bossDamage);
  });
});

describe('a robot', () => {
  it.each(DIFFICULTIES)('on %s is as tough as that, alone and with friends', (difficulty) => {
    for (const players of [1, 2, 3]) {
      const party = new Party(LONG_LEVELS[0]!, Array.from({ length: players }, () => bare), [], difficulty);
      party.play(0.5);
      const small = party.devices[0]!.run.robots.robots.find(({ kind }) => kind === 'zipbug')!;
      expect(small.maxHealth).toBeCloseTo(ROBOTS.zipbug.health * strengthOf(difficulty, players).health);
    }
  });
});

describe.each(LONG_LEVELS.map((level) => [level.id, level] as const))('on Easy, %s', (_id, level) => {
  it('still has to be fought through: just driving never gets there', () => {
    const party = new Party(level, [starterFull], [], 'easy');
    party.devices[0]!.play = driver;
    for (let t = 0; t < 180; t++) party.play(1);
    expect(party.devices[0]!.saw('levelFinished')).toHaveLength(0);
  }, 60_000);
});
