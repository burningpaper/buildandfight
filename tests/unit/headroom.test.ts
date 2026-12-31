/**
 * Every vehicle fits everywhere (Stage 112): the tallest cars, walking robots
 * and helicopters get through every low place, both ways. The arches in Green
 * Hills and Frozen Peak once stopped every walking robot dead.
 */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { levelData, LONG_LEVELS } from '../../shared/level/registry.ts';
import type { LevelData } from '../../shared/level/types.ts';
import type { PartId } from '../../shared/parts.ts';
import { switchBody } from '../../shared/rules/build.ts';
import { ExploreRun } from '../../shared/sim/exploreRun.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { fly, heli, walker } from '../support/pilots.ts';
import { STEP } from '../support/play.ts';

const tall = (wheel: 'wheel' | 'spikes' | 'monster', cabinRoof: PartId = 'engine'): Build => ({
  parts: { middle: 'cabin', cabinRoof, rearDeck: 'engine', bonnet: 'cannon', nose: 'armour', rearAxle: wheel, frontAxle: wheel },
  springs: { rearAxle: true, frontAxle: true },
});

const TALL: Record<string, Build> = {
  'a car with spikes': tall('spikes'),
  'a car with monster wheels': tall('monster'),
  'a car with monster wheels and a launcher': tall('monster', 'launcher'),
  // As tall as the silly weapons get (art/mounts.json).
  'a car with monster wheels and a banana': tall('monster', 'banana'),
  'a car with monster wheels and popcorn': tall('monster', 'popcorn'),
  'a walking robot with a pie': switchBody(tall('wheel', 'pie'), 'walker'),
  'a helicopter with a boom box': switchBody(tall('wheel', 'boombox'), 'helicopter'),
  'the starter walking robot': walker,
  'a tall walking robot': switchBody(tall('wheel'), 'walker'),
  'the starter helicopter': heli,
  'a tall helicopter': switchBody(tall('wheel'), 'helicopter'),
};

interface LowPlace { name: string; level: LevelData; from: number; to: number; y: number }

/** The low road under each arch, from just inside one end to past the other. */
const ARCHES: LowPlace[] = LONG_LEVELS.flatMap((level) =>
  level.chains.filter((chain) => /^arch(-\d+)?$/.test(chain.id)).map((chain) => {
    const xs = chain.points.map(([x]) => x);
    return { name: `${level.id} ${chain.id}`, level, from: Math.min(...xs) - 4, to: Math.max(...xs) + 1.5, y: Math.min(...chain.points.map(([, y]) => y)) - 3.4 };
  }));

const roof = levelData('skyscraper-site');
const PLACES: LowPlace[] = [
  ...ARCHES,
  { name: 'skyscraper-site, under the high girder', level: roof, from: 81, to: 97, y: 96 },
];

/** How long the build takes to drive from `from` to `to`, or null if it gets stuck. */
function driveThrough(build: Build, place: LowPlace, from: number, to: number): number | null {
  const level = { ...place.level, robots: [], fights: [], checkpoints: [{ id: 'here', x: from, y: place.y + 0.05 }] };
  const run = new ExploreRun(build, level, defaultTuning(), 'me');
  const right = to > from;
  for (let t = 0; t < 25; t += STEP) {
    const up = run.car.rotor !== null && run.car.rotor.heightAboveGround() < 0.5;
    run.step({ ...NO_CONTROLS, right, left: !right, ...fly(up) }, STEP);
    const { x } = run.car.pose();
    if (right ? x > to : x < to) return t;
  }
  return null;
}

describe('headroom', () => {
  it('knows about all four arches', () => expect(ARCHES).toHaveLength(4));

  describe.each(PLACES)('$name', (place) => {
    it.each(Object.entries(TALL))('lets %s through, both ways', (_, build) => {
      expect(driveThrough(build, place, place.from, place.to)).not.toBeNull();
      expect(driveThrough(build, place, place.to, place.from)).not.toBeNull();
    });
  });
});
