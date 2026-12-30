/**
 * A helicopter has it about as hard as a car, however high it flies
 * (anti-air, Stage 49). The car's half is in balance.test.ts.
 */
import { describe, expect, it } from 'vitest';
import { DINO_VOLCANO } from '../../shared/level/dinoVolcano.ts';
import { LONG_LEVELS } from '../../shared/level/registry.ts';
import { FENCED, HIGH_M, LOW_M, SHIELD_FLYER, TWO_CANNON_FLYER, flyingBrawler, heli, pilot } from '../support/pilots.ts';
import { playLevel } from '../support/play.ts';

describe.each(LONG_LEVELS)('$id', (level) => {
  const most = level.fights ? FENCED.wrecks : 6;

  it('a helicopter flying as high as it can is still wrecked at least once, but gets to the gate', () => {
    const { run, wrecks } = playLevel(heli, level, flyingBrawler(HIGH_M), FENCED.seconds);
    expect(run.finished).toBe(true);
    expect(wrecks).toBeGreaterThanOrEqual(1);
    expect(wrecks).toBeLessThanOrEqual(most);
  }, 120_000);

  it('a helicopter flying low gets to the gate, wrecked a few times at most', () => {
    const { run, wrecks } = playLevel(heli, level, flyingBrawler(LOW_M), FENCED.seconds);
    expect(run.finished).toBe(true);
    expect(wrecks).toBeLessThanOrEqual(most);
  }, 120_000);

  it('a helicopter that never fires never gets to the gate', () => {
    expect(playLevel(heli, level, pilot(HIGH_M, false), FENCED.seconds).run.finished).toBe(false);
  }, 120_000);
});

it.each([['a shield', SHIELD_FLYER], ['two cannons', TWO_CANNON_FLYER]])("the players' own helicopter with %s gets across Dino Volcano, but not for free", (_name, build) => {
  const { run, wrecks } = playLevel(build, DINO_VOLCANO, flyingBrawler(LOW_M), FENCED.seconds);
  expect(run.finished).toBe(true);
  expect(wrecks).toBeGreaterThanOrEqual(1);
  expect(wrecks).toBeLessThanOrEqual(12);
}, 120_000);
