/** The Boat hull (sim/gadgets/hull.ts): it floats a car across deep water, and never leaves it there. */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { LevelBuilder } from '../../shared/level/builder.ts';
import { levelData } from '../../shared/level/registry.ts';
import { sailAcross } from '../../shared/level/sections/ships.ts';
import { bridge, leap } from '../../shared/level/sections/woods.ts';
import type { LevelId } from '../../shared/level/levels.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { ExploreRun, type ExploreEvent } from '../../shared/sim/exploreRun.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { starterFull } from '../support/physicsHarness.ts';
import { play } from '../support/play.ts';
import { ALL_SORTS } from '../support/twistRun.ts';

const hulled = (build: Build): Build => ({ ...build, parts: { ...build.parts, belly: 'hull' } });
const CARS = Object.entries(ALL_SORTS).filter(([, { body }]) => body !== 'helicopter' && body !== 'walker');
const count = (events: ExploreEvent[], type: ExploreEvent['type']) => events.filter((e) => e.type === type).length;
const afloat = (events: ExploreEvent[]) => events.filter((e) => e.type === 'gadget' && e.what === 'afloat').length;
const drive = (way: 1 | -1) => () => ({ ...NO_CONTROLS, right: way > 0, left: way < 0 });

function track(id: LevelId, middle: (b: LevelBuilder) => unknown): LevelData {
  const b = new LevelBuilder(id, -20, 0, 'grass').road([[30, 0]]).flag('start', 0);
  middle(b);
  return b.road([[b.x + 30, b.y]]).endWall(12).build();
}

const openSea = track('pirate-cove', (b) => sailAcross(b, { id: 'sea', ships: [], lastGap: 40 }));
const river = track('whispering-woods', (b) => leap(b, { id: 'river', width: 14 }));

function inWater(build: Build, level: LevelData, way: 1 | -1 = 1, over = 0.5) {
  const pool = level.water![0]!;
  const run = new ExploreRun(build, level, defaultTuning(), 'me');
  run.car.placeAt({ x: way > 0 ? pool.from + 4 : pool.to - 4, y: pool.y + over });
  return { run, pool };
}

describe('the boat hull', () => {
  it.each(CARS)('takes %s over the sea and up the beach, and over a river with steep banks, both ways', (_name, build) => {
    for (const level of [openSea, river]) for (const way of [1, -1] as const) {
      const { run, pool } = inWater(hulled(build), level, way);
      const out = () => (way > 0 ? run.car.at().x > pool.to + 3 : run.car.at().x < pool.from - 3);
      const { events } = play(run, drive(way), 30, out);
      expect(out(), `${level.id} ${way}`).toBe(true);
      expect(afloat(events)).toBeGreaterThan(0);
      expect(count(events, 'splashed')).toBe(0);
    }
  }, 60_000);

  it('holds a parked car up, bobbing', () => {
    const { run, pool } = inWater(hulled(starterFull), openSea);
    play(run, () => NO_CONTROLS, 3);
    const heights: number[] = [];
    const { events } = play(run, () => NO_CONTROLS, 15, () => {
      heights.push(run.car.at().y - pool.y);
      return false;
    });
    expect(count(events, 'splashed')).toBe(0);
    expect(Math.min(...heights)).toBeGreaterThan(0);
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(0.1);
    expect(Math.max(...heights)).toBeLessThan(0.8);
  });

  it('is no help to a car without one', () => {
    const { run } = inWater(starterFull, openSea);
    expect(count(play(run, drive(1), 3).events, 'splashed')).toBe(1);
  });

  it('sinks, and is put back unharmed, when there is a bridge on top of it', () => {
    const { run } = inWater(hulled(starterFull), track('whispering-woods', (b) => bridge(b, { id: 'bridge', width: 24 })), 1, -0.6);
    expect(count(play(run, drive(1), 15, (seen) => count(seen, 'respawned') > 0).events, 'splashed')).toBe(1);
    expect(run.car.at().x).toBeCloseTo(0, 0);
    expect(run.health.value).toBe(100);
  });

  it('is stopped by an energy fence over the water', () => {
    const b = new LevelBuilder('pirate-cove', -20, 0, 'grass').road([[30, 0]]).flag('start', 0);
    const { beach } = sailAcross(b, { id: 'sea', ships: [], lastGap: 40 });
    b.road([[b.x + 60, b.y]]).robot('zipbug', beach.end + 30);
    const level = b.endWall(12).build();
    const fence = beach.foot - 12;
    const { run } = inWater(hulled(starterFull), { ...level, fights: [{ id: 'gate', x: fence, y: 0, robots: ['zipbug-1'], back: 0 }] });
    play(run, drive(1), 20);
    expect(run.car.at().x).toBeLessThan(fence + 1);
  });

  it('does nothing in Deep Sea', () => {
    const run = new ExploreRun(hulled(starterFull), { ...levelData('deep-sea'), robots: [], fights: undefined }, defaultTuning(), 'me');
    expect(afloat(play(run, drive(1), 20).events)).toBe(0);
    expect(run.car.at().x).toBeGreaterThan(20);
  });
});
