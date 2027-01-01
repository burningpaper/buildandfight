/** The Gravity flipper: light for two seconds, for floaty jumps, in every level, and no way round a fight. */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { LEVEL_DATA, LONG_LEVELS, levelData } from '../../shared/level/registry.ts';
import { sameStorey, alongTheWay } from '../../shared/level/tower.ts';
import { fit, switchBody } from '../../shared/rules/build.ts';
import { ExploreRun, type RunControls } from '../../shared/sim/exploreRun.ts';
import { FLIP } from '../../shared/sim/gadgets/flip.ts';
import { LEAP } from '../../shared/sim/robots/index.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { starterFull } from '../support/physicsHarness.ts';
import { play } from '../support/play.ts';
import { fly, rusher } from '../support/pilots.ts';
import { climbs } from '../support/towerPilots.ts';

const car = fit(starterFull, 'flip', 'cabinRoof');
const helicopter = switchBody(car, 'helicopter');
const walker = switchBody(car, 'walker');

const start = (build: Build = car, id: Parameters<typeof levelData>[0] = 'green-hills') =>
  new ExploreRun(build, { ...levelData(id), robots: [], fights: undefined }, defaultTuning(), 'me');
const wait = (run: ExploreRun, seconds: number, controls: Partial<RunControls> = {}) => play(run, () => ({ ...NO_CONTROLS, ...controls }), seconds).events;
const shown = (run: ExploreRun) => run.gadgetsShown().flip!;
const height = (run: ExploreRun) => run.car.at().y;

/** The highest it gets over the next `seconds`, above where it is now, and how long it's off the ground. */
function jump(run: ExploreRun, seconds: number, controls: Partial<RunControls>) {
  const from = height(run);
  let [highest, inAir] = [0, 0];
  play(run, () => {
    highest = Math.max(highest, height(run) - from);
    if (!run.car.isGrounded()) inAir += 1 / 60;
    return { ...NO_CONTROLS, ...controls };
  }, seconds);
  return { highest, inAir };
}

describe('the gravity flipper', () => {
  it.each(Object.entries({ car, walker }))('a %s on the level floats up a little, and comes down by itself', (_name, build) => {
    const run = start(build);
    wait(run, 1);
    const { highest, inAir } = jump(run, 4, { flip: true });
    expect(highest).toBeGreaterThan(1);
    expect(highest).toBeLessThan(2.5);
    expect(inAir).toBeGreaterThan(1.2);
    expect(run.car.isGrounded()).toBe(true);
    expect(Math.abs(run.car.lean())).toBeLessThan(0.2);
  });

  it('makes a jump off a ramp a huge one', () => {
    const flying = (flip: boolean) => {
      const run = start();
      let [most, now] = [0, 0];
      play(run, () => {
        now = run.car.isGrounded() ? 0 : now + 1 / 60;
        most = Math.max(most, now);
        // Pressed as the wheels leave the big ramp.
        return { ...NO_CONTROLS, right: true, flip: flip && now > 0 && run.car.at().x > 90 };
      }, 20);
      return most;
    };
    expect(flying(true)).toBeGreaterThan(flying(false) * 2);
  });

  it('a helicopter shoots up, no higher than it may ever fly', () => {
    const climbed = (flip: boolean, seconds: number) => {
      const run = start(helicopter);
      wait(run, 1);
      wait(run, seconds, { lift: true, flip });
      return run.car.rotor!.heightAboveGround();
    };
    expect(climbed(true, 0.7)).toBeGreaterThan(climbed(false, 0.7) * 1.5);
    for (const seconds of [1.2, 1.5, 2, 6]) expect(climbed(true, seconds), `${seconds} s`).toBeLessThan(climbed(false, 6) + 0.6);
  });

  it('works for two seconds, then rests, and holding the button down does nothing more', () => {
    const run = start();
    wait(run, 1);
    expect(shown(run)).toEqual([0, 1]);
    const events = wait(run, 1, { flip: true });
    expect(events.filter((e) => e.type === 'gadget')).toMatchObject([{ gadget: 'flip', what: 'light' }]);
    expect(shown(run)[0]).toBeCloseTo(0.5, 1);
    expect(shown(run)[1]).toBe(0);
    const more = wait(run, FLIP.rest + 2, { flip: true });
    expect(more.filter((e) => e.type === 'gadget')).toEqual([]);
    expect(shown(run)).toEqual([0, 1]);
    wait(run, 0.1);
    expect(wait(run, 0.1, { flip: true }).filter((e) => e.type === 'gadget')).toHaveLength(1);
  });

  it('is rested again back at a flag', () => {
    const run = start();
    wait(run, 1, { flip: true });
    run.backToCheckpoint();
    expect(shown(run)).toEqual([0, 1]);
  });

  it('works upside down too, away from the ceiling and back to it', () => {
    const run = new ExploreRun(car, { ...levelData('mothership'), robots: [], fights: undefined }, defaultTuning(), 'me');
    const [hall] = run.data.upsideDowns!;
    run.car.placeAt({ x: hall!.pads[0]!.x - 1, y: 1 });
    wait(run, 4);
    expect(run.car.down).toBe(-1);
    const from = height(run);
    let lowest = from;
    play(run, () => {
      lowest = Math.min(lowest, height(run));
      return { ...NO_CONTROLS, flip: true };
    }, 4);
    expect(from - lowest).toBeGreaterThan(1);
    expect(height(run)).toBeCloseTo(from, 1);
  });

  it('never takes anybody out of a robot\'s reach', () => {
    expect(FLIP.highestM).toBeLessThan(LEAP.reachM / 2);
  });
});

describe('in every level', () => {
  /** Someone who never stops, and presses the button twice a second. */
  const floater = () => {
    let steps = 0;
    return (run: ExploreRun): RunControls => ({
      ...rusher(run), ...(run.car.rotor ? fly(climbs(run, 2)) : {}), flip: Math.floor(steps++ / 15) % 2 === 0,
    });
  };

  it.each([...LEVEL_DATA.values()].map((level) => [level.id, level] as const))('%s keeps whoever uses it inside, and out of trouble', (_id, level) => {
    for (const build of [car, helicopter]) {
      const run = new ExploreRun(build, { ...level, robots: [], fights: undefined, boss: undefined }, defaultTuning(), 'me');
      const drive = floater();
      play(run, (r) => {
        const { x, y } = r.car.at();
        expect(x).toBeGreaterThan(level.bounds.left - 1);
        expect(x).toBeLessThan(level.bounds.right + 1);
        expect(Number.isFinite(y)).toBe(true);
        return drive(r);
      }, 60);
    }
  });

  it.each(LONG_LEVELS.map((level) => [level.id, level] as const))('%s lets nobody float past a fight', (_id, level) => {
    const run = new ExploreRun(car, level, defaultTuning(), 'me');
    const drive = floater();
    play(run, (r) => {
      const at = alongTheWay(level.tower, r.car.pose());
      for (const { open, fight } of r.fences.fences) {
        if (!open && sameStorey(level.tower, r.car.pose().y, fight.y)) expect(at, fight.id).toBeLessThan(alongTheWay(level.tower, fight) + 0.5);
      }
      return drive(r);
    }, 60);
  }, 60_000);
});
