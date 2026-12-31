/**
 * Easy, Medium and Hard, alone and together: nine steps, each easier than the
 * one before (Stage 122). The order is the family's.
 *
 * Measured on 2026-12-31 over all eleven long levels, wrecks for each player:
 *
 *            three   two   alone
 *   Hard      6.9    5.3    4.4
 *   Medium    3.7    2.0    0.9
 *   Easy      0.8    0.2    0.1
 *
 * That takes minutes, so this plays the two levels that tell the steps apart
 * best. After changing a figure in strength.ts, measure the rest as well.
 */
import { describe, expect, it } from 'vitest';
import type { Difficulty } from '../../shared/difficulty.ts';
import { levelData } from '../../shared/level/registry.ts';
import { Party } from '../support/pair.ts';
import { takingTurns, type Pilot } from '../support/pairGame.ts';
import { starterFull } from '../support/physicsHarness.ts';
import { LOW_M, P1_SAW_CAR, P2_SAW_FLYER, brawler, flyingBrawler } from '../support/pilots.ts';

const LEVELS = [levelData('skyscraper-site'), levelData('train-yard')];
const CREW: Pilot[] = [
  { build: P1_SAW_CAR, play: brawler },
  { build: P2_SAW_FLYER, play: flyingBrawler(LOW_M) },
  { build: starterFull, play: brawler },
];
const TEAMS: Record<number, number[][]> = { 1: [[0], [1], [2]], 2: [[0, 1], [0, 2], [1, 2]], 3: [[0, 1, 2]] };
const LONGEST = 900;
/** A wreck costs a player about as much as this much damage that didn't wreck them. */
const DAMAGE_LIKE_A_WRECK = 200;

/** How hard it was on each player: their wrecks, and the damage they took. */
function hardship(difficulty: Difficulty, players: number): number {
  const each: number[] = [];
  for (const level of LEVELS) {
    for (const team of TEAMS[players]!) {
      const pilots = takingTurns(team.map((who) => CREW[who]!));
      const party = new Party(level, pilots.map(({ build }) => build), [], difficulty);
      party.devices.forEach((device, i) => (device.play = pilots[i]!.play));
      const finished = () => party.devices.every((device) => device.saw('levelFinished').length > 0);
      for (let t = 0; t < LONGEST && !finished(); t++) {
        party.play(1);
        for (const { run } of party.devices) if (run.stuck) run.backToCheckpoint();
      }
      expect(finished(), `${difficulty}, ${players} on ${level.id}`).toBe(true);
      for (const device of party.devices) {
        const damage = device.saw('hurt').reduce((sum, { amount }) => sum + amount, 0);
        each.push(device.saw('wrecked').length + damage / DAMAGE_LIKE_A_WRECK);
      }
    }
  }
  return each.reduce((sum, one) => sum + one, 0) / each.length;
}

describe('the nine steps', () => {
  const steps = (['hard', 'medium', 'easy'] as const).flatMap((difficulty) => [3, 2, 1].map((players) => ({ difficulty, players })));
  let before = Infinity;

  it.each(steps)('$difficulty with $players can be finished, and is easier than the step before', ({ difficulty, players }) => {
    const now = hardship(difficulty, players);
    expect(now).toBeLessThan(before);
    before = now;
  }, 120_000);
});
