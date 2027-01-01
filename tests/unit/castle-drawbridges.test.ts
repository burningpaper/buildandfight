/** Castle Siege's drawbridges, gatehouses and catapults (sim/twists/castle), on short test tracks. */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { LevelBuilder } from '../../shared/level/builder.ts';
import { Castle, MOAT, type MoatOptions } from '../../shared/level/sections/castle.ts';
import { ExploreRun, type ExploreEvent, type RunControls } from '../../shared/sim/exploreRun.ts';
import { CATAPULT } from '../../shared/sim/twists/castle/catapults.ts';
import { DRAWBRIDGE, bridgeAt, roundOf, steepness } from '../../shared/sim/twists/castle/drawbridges.ts';
import { GATEHOUSE } from '../../shared/sim/twists/castle/gatehouses.ts';
import { lobAt } from '../../shared/sim/twists/lobs.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { starterFull } from '../support/physicsHarness.ts';
import { fly, heli } from '../support/pilots.ts';
import { play } from '../support/play.ts';
import { ALL_SORTS, toldIn } from '../support/twistRun.ts';

const HINGED = ['far', 'near'] as const;
const EVERYONE = HINGED.flatMap((hinged) => Object.entries(ALL_SORTS).map(([name, build]) => [hinged, name, build] as const));

/** One moat from x = 30, with a flag at 0. */
function track(hinged: MoatOptions['hinged'], options: Partial<MoatOptions> = {}, dress: (castle: Castle) => void = () => {}) {
  const b = new LevelBuilder('castle-siege', -20, 0, 'grass').road([[30, 0]]).flag('start', 0);
  const castle = new Castle(b);
  dress(castle);
  const moat = castle.moat({ id: 'moat', hinged, ...options });
  b.road([[b.x + 40, b.y]]).endWall(12);
  return { moat, level: { ...b.build(), castle: castle.parts } };
}

const start = (build: Build, { level }: ReturnType<typeof track>) => new ExploreRun(build, level, defaultTuning(), 'me');
const still = () => NO_CONTROLS;
/** Right, all the way. A helicopter keeps about 1.5 m up. */
const onwards = (run: ExploreRun): RunControls => ({ ...NO_CONTROLS, right: true, ...(run.car.rotor ? fly(run.car.rotor.heightAboveGround() < 1.5) : {}) });
const splashes = (events: readonly ExploreEvent[]) => events.filter((e) => e.type === 'splashed').length;

describe('a drawbridge', () => {
  it.each(EVERYONE)('hinged on the %s bank lets %s across before long, whenever it sets out, by driving on and on', (hinged, _name, build) => {
    for (let wait = 0; wait < 12; wait += 1.5) {
      const here = track(hinged, { start: wait });
      const run = start(build, here);
      const { events } = play(run, onwards, 40, () => run.car.at().x > here.moat.far + 12);
      expect(run.car.at().x, `${wait} s into its round`).toBeGreaterThan(here.moat.far + 12);
      expect(splashes(events)).toBeLessThanOrEqual(2);
      expect(run.health.value).toBe(100);
    }
  });

  it.each(EVERYONE)('hinged on the %s bank puts off %s, parked anywhere on it: on its wheels, on the road, unharmed', (hinged, _name, build) => {
    for (let at = -1.5; at <= MOAT.width + 1.5; at += 1) {
      const here = track(hinged);
      const run = start(build, here);
      run.car.placeAt({ x: here.moat.near + at, y: 1.2 });
      let highest = 0;
      const { events } = play(run, still, roundOf(here.moat.bridge) - 0.5, () => {
        highest = Math.max(highest, run.car.at().y);
        return false;
      });
      const { x, angle } = run.car.pose();
      const where = `parked ${at} m from the near bank`;
      expect(splashes(events), where).toBe(0);
      expect(x < here.moat.near + 0.5 || x > here.moat.far - 0.5, `${where}, now at ${x.toFixed(1)}`).toBe(true);
      expect(Math.abs(angle), where).toBeLessThan(1);
      expect(highest, where).toBeLessThan(4.5);
      expect(run.health.value).toBe(100);
    }
  });

  it('is never up for long, and rings before it goes', () => {
    const { bridge } = track('far').moat;
    let away = 0;
    let longest = 0;
    for (let time = 0; time < roundOf(bridge) * 3; time += 0.05) {
      const { doing, raised } = bridgeAt(bridge, time);
      if (doing === 'down' || doing === 'bell') expect(raised).toBe(0);
      away = raised > 0 ? away + 0.05 : 0;
      longest = Math.max(longest, away);
    }
    expect(longest).toBeLessThan(6.5);
    expect(DRAWBRIDGE.bell).toBeGreaterThan(1);
  });

  it('coming down on a car passes through it', () => {
    const here = track('far', { start: 6 });
    const run = start(starterFull, here);
    run.car.placeAt({ x: here.moat.near - 1, y: 0.8 });
    play(run, still, 7, () => {
      expect(run.car.at().y).toBeGreaterThan(0.4);
      expect(Math.abs(run.car.pose().angle)).toBeLessThan(0.3);
      return false;
    });
    expect(bridgeAt(here.moat.bridge, run.movers.time).doing).toBe('down');
    expect(run.health.value).toBe(100);
  });

  it('puts whoever drives into the moat back at the flag, unharmed', () => {
    const here = track('far', { start: 8.4 });
    const run = start(starterFull, here);
    run.car.placeAt({ x: here.moat.near - 4, y: 0.8 });
    const { events } = play(run, onwards, 3, (seen) => splashes(seen) > 0);
    expect(splashes(events)).toBe(1);
    expect(run.car.at().x).toBeCloseTo(0, 0);
    expect(run.health.value).toBe(100);
  });

  it('is a ramp to fly off as it goes up, hinged on the near bank', () => {
    const here = track('near', { start: 3.3 });
    const run = start(starterFull, here);
    let highest = 0;
    const { events } = play(run, onwards, 12, () => {
      highest = Math.max(highest, run.car.at().y);
      return run.car.at().x > here.moat.far + 3;
    });
    expect(highest).toBeGreaterThan(4);
    expect(splashes(events)).toBe(0);
  });

  it('is at the same angle on every device, whenever each joined, and lets down a car it has moved under', () => {
    const here = track('far');
    const [early, late] = [start(starterFull, here), start(starterFull, here)];
    play(early, still, 6.8);
    late.car.placeAt({ x: here.moat.near + 4, y: 0.8 });
    play(late, still, 0.5);
    late.keepTime(early.movers.time);
    play(early, still, 1 / 60);
    play(late, still, 1 / 60);
    for (const run of [early, late]) expect(run.movers.time).toBeCloseTo(early.movers.time, 6);
    expect(steepness(here.moat.bridge, late.movers.time)).toBeGreaterThan(0.2);
    play(late, still, 1);
    expect(late.car.at().x).toBeGreaterThan(here.moat.far);
    expect(late.health.value).toBe(100);
  });

  it('tells of its bell, its fall and its landing, in turn, to whoever is near', () => {
    const here = track('far');
    const run = start(starterFull, here);
    run.car.placeAt({ x: here.moat.near - 8, y: 0.8 });
    const near = toldIn(play(run, still, roundOf(here.moat.bridge) + 0.1).events);
    expect(near.filter((what) => what !== 'bridgeAhead')).toEqual(['bridgeBell', 'bridgeFalling', 'bridgeDown']);
    const far = start(starterFull, here);
    far.car.placeAt({ x: -15, y: 0.8 });
    expect(toldIn(play(far, still, roundOf(here.moat.bridge)).events)).toEqual([]);
  });
});

describe('a helicopter in the castle', () => {
  it('has to wait for the bridge as well, and is never forced down into the water', () => {
    const here = track('far', { start: 6.4 });
    const run = start(heli, here);
    run.car.placeAt({ x: here.moat.near - 8, y: 3 });
    let held = 0;
    const { events } = play(run, onwards, 12, () => {
      const { x } = run.car.at();
      if (bridgeAt(here.moat.bridge, run.movers.time).raised > 0.9) {
        held = Math.max(held, x);
        expect(x).toBeLessThan(here.moat.far);
      }
      return x > here.moat.far + 8;
    });
    expect(held).toBeGreaterThan(here.moat.near);
    expect(run.car.at().x).toBeGreaterThan(here.moat.far + 8);
    expect(splashes(events)).toBe(0);
  });

  it('has to come down to get through a gatehouse, and is told so', () => {
    const here = track('far');
    const run = start(heli, here);
    const high = (r: ExploreRun): RunControls => ({ ...onwards(r), ...fly(true) });
    const { events } = play(run, high, 5);
    expect(run.car.at().x).toBeLessThan(here.moat.far);
    expect(toldIn(events)).toContain('tooHigh');
    play(run, onwards, 12, () => run.car.at().x > here.moat.far + 8);
    expect(run.car.at().x).toBeGreaterThan(here.moat.far + 8);
  });

  it('fits through the gate, however tall', () => {
    expect(GATEHOUSE.gate).toBeGreaterThanOrEqual(4);
  });
});

describe('a catapult', () => {
  const armed = () => track('far', {}, (castle) => castle.catapult(25, 10));

  it('loads, throws and lands, in that order, with time to get away', () => {
    const run = start(starterFull, armed());
    const told = toldIn(play(run, still, CATAPULT.every * 2).events).filter((what) => /catapult|fireball/.test(what));
    expect(told.slice(0, 4)).toEqual(['fireballThrown', 'fireballLanded', 'catapultLoads', 'fireballThrown']);
    expect(CATAPULT.warning + CATAPULT.flight).toBeGreaterThan(2.5);
    expect(run.health.value).toBe(100);
  });

  it('hits whoever stays on the mark, once a shot, and never wrecks a fresh car', () => {
    const run = start(starterFull, armed());
    run.car.placeAt({ x: 10, y: 0.8 });
    const { events } = play(run, still, CATAPULT.every - 0.5);
    expect(events.filter((e) => e.type === 'hurt')).toHaveLength(1);
    expect(run.health.value).toBeGreaterThan(70);
  });

  it('can be met in the air by a helicopter', () => {
    const here = armed();
    const ball = lobAt(here.level.castle.catapults[0]!, CATAPULT, CATAPULT.warning + CATAPULT.flight / 2);
    if (ball.doing !== 'flying') throw new Error('it should be on its way');
    const run = start(heli, here);
    const { events } = play(run, still, CATAPULT.warning + CATAPULT.flight, () => {
      run.car.placeAt({ x: ball.x, y: ball.y });
      return false;
    });
    expect(events.some((e) => e.type === 'hurt')).toBe(true);
  });
});
