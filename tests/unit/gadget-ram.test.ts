/** The Battering ram (sim/gadgets/ram.ts): a big knock after a run-up, and no way to win by leaning on things. */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { LevelBuilder } from '../../shared/level/builder.ts';
import { CLANKOSAURUS_ARENA } from '../../shared/level/clankosaurus.ts';
import { LONG_LEVELS } from '../../shared/level/registry.ts';
import { fit, switchBody } from '../../shared/rules/build.ts';
import { ExploreRun, type ExploreEvent } from '../../shared/sim/exploreRun.ts';
import { BATTERING_RAM } from '../../shared/sim/gadgets/ram.ts';
import { RAM, ROBOTS, type RobotKind } from '../../shared/sim/robots/kinds.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { starterFull } from '../support/physicsHarness.ts';
import { LOW_M, P1_SAW_CAR, P2_SAW_FLYER, pilot, rusher } from '../support/pilots.ts';
import { play, playLevel, type Player } from '../support/play.ts';

const withRam = (build: Build): Build => fit(build, 'ram', 'nose');
const KNOCK = BATTERING_RAM.shells * 10;
const AT = 40;

const road = (kind: RobotKind) =>
  new LevelBuilder('castle-siege', -20, 0, 'grass').road([[120, 0]]).flag('start', 0).robot(kind, AT, 0, 'robot').endWall(12).build();
const facing = (kind: RobotKind, build: Build) => new ExploreRun(build, road(kind), defaultTuning(), 'me');
/** Along the road, and low if it flies. */
const charge: Player = (run) => {
  const up = run.car.rotor !== null && run.car.rotor.heightAboveGround() < 0.8;
  return { ...NO_CONTROLS, right: true, lift: up, down: run.car.rotor !== null && !up };
};
const knocks = (events: ExploreEvent[]) => events.filter((e) => e.type === 'gadget' && e.what === 'rammed');
const health = (run: ExploreRun) => run.robots.robots.find(({ id }) => id === 'robot')!.health;
const untilKnocked = (run: ExploreRun) => play(run, charge, 10, (seen) => knocks(seen).length > 0).events;

describe('the battering ram', () => {
  it.each([['car', starterFull], ['walker', switchBody(starterFull, 'walker')], ['helicopter', switchBody(starterFull, 'helicopter')]])('on a %s, gives a robot a big knock at speed, shield or no shield', (_name, build) => {
    for (const kind of ['blockhead', 'rivetron'] as const) {
      const run = facing(kind, withRam(build));
      expect(knocks(untilKnocked(run)), kind).toHaveLength(1);
      // A Rivetron with its hatch open takes twice as much from anything.
      expect([KNOCK, 2 * KNOCK], kind).toContain(ROBOTS[kind].health - health(run));
    }
  });

  it('shows that it is ready, and then the knock', () => {
    const run = facing('blockhead', withRam(starterFull));
    expect(run.gadgetsShown().ram).toEqual([0, 0]);
    play(run, charge, 2.6);
    expect(run.gadgetsShown().ram).toEqual([1, 0]);
    untilKnocked(run);
    expect(run.gadgetsShown().ram![1]).toBeCloseTo(1);
  });

  it('breaks little ones and drives on', () => {
    const run = facing('zipbug', withRam(starterFull));
    untilKnocked(run);
    expect(run.robots.robots[0]!.state).toBe('destroyed');
    expect(run.car.chassis.getLinearVelocity().x).toBeGreaterThan(10);
  });

  it('does nothing without a run-up', () => {
    const run = facing('blockhead', withRam(starterFull));
    run.car.placeAt({ x: AT - 5, y: 1 });
    expect(knocks(play(run, charge, 1.2).events)).toEqual([]);
    expect(health(run)).toBe(ROBOTS.blockhead.health);
  });

  it('knocks nobody again until they have had a rest, and wants another run-up', () => {
    const run = facing('blockhead', withRam(starterFull));
    untilKnocked(run);
    play(run, charge, BATTERING_RAM.rest - 0.5);
    expect(health(run)).toBe(ROBOTS.blockhead.health - KNOCK);
  });

  it('takes the sting out of a bump from in front, at speed only', () => {
    const bump = { amount: RAM.damage, from: { x: 2, y: 1 }, shieldBlocks: false };
    const lost = (seconds: number, build: Build, behind = false) => {
      const run = facing('zipbug', build);
      play(run, charge, seconds);
      const { x } = run.car.at();
      const before = run.health.value;
      run.hurt({ ...bump, from: { x: x + (behind ? -2 : 2), y: 1 } });
      return before - run.health.value;
    };
    const ram = withRam(starterFull);
    const full = lost(2.4, fit(starterFull, 'magnet', 'nose'));
    expect(lost(2.4, ram)).toBeCloseTo(full * BATTERING_RAM.takes);
    expect(lost(2.4, ram, true)).toBeCloseTo(full);
    expect(lost(0.3, ram)).toBeCloseTo(full);
  });
});

/** Runs at the boss from `far` metres away, over and over. */
function charger(far: number): Player {
  const away = new WeakMap<ExploreRun, boolean>();
  return (run) => {
    const apart = Math.abs(run.boss!.state.x - run.car.at().x);
    const back = away.get(run) ? apart < far : apart < 4;
    away.set(run, back);
    return { ...NO_CONTROLS, left: back, right: !back };
  };
}

it.each([1, 8, 20])('a boss takes no more from it than from a shell a time, run at from %i m', (far) => {
  const run = new ExploreRun(withRam(P1_SAW_CAR), CLANKOSAURUS_ARENA, defaultTuning(), 'me');
  const { events } = play(run, charger(far), 90);
  const hits = events.filter((e) => e.type === 'shellHit');
  for (const { damage } of hits) expect(damage).toBeLessThanOrEqual(10);
  expect(hits.length).toBeLessThanOrEqual(90 / BATTERING_RAM.rest);
  expect(run.finished).toBe(false);
});

/** How long nobody may take to drive through a level. With a saw, or with plain armour, this car needs about 170 s for Frozen Peak. */
const rushSeconds = (id: string) => (id === 'deep-sea' ? 110 : 165);

describe.each(LONG_LEVELS.map((level) => [level.id, level] as const))('%s', (_id, level) => {
  it("isn't won by driving on with a battering ram", () => {
    const low: Player = (run) => ({ ...pilot(LOW_M, true)(run), boost: true });
    for (const [build, player] of [[P1_SAW_CAR, rusher], [switchBody(P1_SAW_CAR, 'walker'), rusher], [P2_SAW_FLYER, low]] as const) {
      expect(playLevel(withRam(build), level, player, rushSeconds(level.id)).run.finished).toBe(false);
    }
  }, 120_000);
});
