/**
 * Giant's Playroom's marbles (Stage 74): they warn first, there's always an
 * answer to one, robots get flattened too, and nobody is ever trapped.
 */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { LevelBuilder } from '../../shared/level/builder.ts';
import { books, floor, marbleRun } from '../../shared/level/sections/playroom.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { ExploreRun, type ExploreEvent, type RunControls } from '../../shared/sim/exploreRun.ts';
import { MARBLE, MARBLE_DAMAGE, SWITCH, type Marble } from '../../shared/sim/marbles.ts';
import { ROBOTS, TOGETHER_HEALTH, type RobotKind } from '../../shared/sim/robots/index.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { Pair } from '../support/pair.ts';
import { bare, starterFull } from '../support/physicsHarness.ts';
import { heli, walker, fly } from '../support/pilots.ts';
import { STEP, type Player } from '../support/play.ts';

const RIGHT: RunControls = { ...NO_CONTROLS, right: true };
const FIRE: RunControls = { ...NO_CONTROLS, fire: true };
const springy: Build = { ...bare, springs: { rearAxle: true, frontAxle: true } };

const AT = 60;
const ENDS = { leftEnd: 12, rightEnd: 90 };

/** A long flat floor, a flag at 0, and a run whose marbles drop at x = 60. Robots stand where they're put. */
function room(options: { withSwitch?: boolean; robots?: [RobotKind, number][]; fence?: number; every?: number } = {}): LevelData {
  const b = new LevelBuilder('giants-playroom', -30, 0, 'rock');
  floor(b, 180);
  b.flag('start', 0);
  for (const [kind, x] of options.robots ?? []) b.robot(kind, x);
  if (options.fence) b.fight('fence', 5, options.fence);
  marbleRun(b, { id: 'run', at: AT, trigger: 20, until: 100, every: options.every ?? 30, ...ENDS, withSwitch: options.withSwitch });
  b.finish(6);
  return b.build();
}

function newRun(level: LevelData, x = 25, build: Build = bare): ExploreRun {
  const run = new ExploreRun(build, level, defaultTuning(), 'me');
  run.car.placeAt({ x, y: 1 });
  return run;
}

const still: Player = () => NO_CONTROLS;

function play(run: ExploreRun, player: Player, seconds: number, until: (events: ExploreEvent[]) => boolean = () => false): ExploreEvent[] {
  const events: ExploreEvent[] = [];
  for (let t = 0; t < seconds && !run.finished && !until(events); t += STEP) events.push(...run.step(player(run), STEP));
  return events;
}

const of = <T extends ExploreEvent['type']>(events: ExploreEvent[], type: T) => events.filter((e): e is Extract<ExploreEvent, { type: T }> => e.type === type);
const seen = (type: ExploreEvent['type']) => (events: ExploreEvent[]) => events.some((e) => e.type === type);
const theMarble = (run: ExploreRun): Marble | undefined => run.marbles.runs[0]!.marbles[0];

describe('a marble', () => {
  it('stays away until somebody comes, then is seen coming for over a second before it lands', () => {
    const run = newRun(room(), 5);
    expect(play(run, still, 3)).toEqual([]);
    run.car.placeAt({ x: 25, y: 1 });
    expect(of(play(run, still, 1, seen('marbleComing')), 'marbleComing')).toHaveLength(1);
    let warning = 0;
    play(run, () => ((warning += STEP), NO_CONTROLS), 10, seen('marbleLanded'));
    expect(warning).toBeGreaterThan(1.2);
    expect(theMarble(run)).toMatchObject({ state: 'rolling', way: -1 });
    expect(theMarble(run)!.x).toBeCloseTo(AT, 0);
  });

  it('cannot be touched while it is on the track', () => {
    const run = newRun(room(), 60);
    // Held right up against the track, in the marble's way.
    const events = play(run, (r) => (r.car.placeAt({ x: AT + 8, y: 7 }), FIRE), 1.4);
    expect(theMarble(run)!.state).toBe('coming');
    expect(of(events, 'hurt')).toHaveLength(0);
    expect(run.targets()).toHaveLength(0);
  });

  it('sets off again every so often, in a new colour, only while a car is near', () => {
    const run = newRun(room({ every: 4 }), 25, heli);
    const events = play(run, (r) => (r.health.reset(), NO_CONTROLS), 13);
    expect(of(events, 'marbleComing')).toHaveLength(4);
    expect(new Set(of(events, 'marbleBroken').map((e) => e.colour)).size).toBeGreaterThan(1);
    run.car.placeAt({ x: 5, y: 1 });
    expect(of(play(run, still, 10), 'marbleComing')).toHaveLength(0);
  });

  it('follows the ground: up a pencil, along a book, and down off its edge', () => {
    const b = new LevelBuilder('giants-playroom', -30, 0, 'rock');
    floor(b, 60);
    b.flag('start', 0);
    const pile = books(b, { shelves: [{ length: 20, height: 3 }] });
    floor(b, 60);
    const top = pile.tops[0]!;
    marbleRun(b, { id: 'run', at: top.start + 10, trigger: 5, until: 80, every: 60, leftEnd: 15, rightEnd: pile.end + 20 });
    b.finish(6);
    const level = b.build();
    const low = newRun(level, 6);
    const down = play(low, still, 20, seen('marbleBroken'));
    expect(of(down, 'marbleBroken')[0]).toMatchObject({ hit: null, y: expect.closeTo(MARBLE.radius, 1) });
    // Sent back, it goes off the cliff on the right and carries on along the floor.
    const high = newRun(level, 6);
    play(high, still, 10, seen('marbleLanded'));
    high.marbles.hit(theMarble(high)!.id);
    let mostDrop = 0;
    let lastY = theMarble(high)!.y;
    const back = play(high, (r) => {
      const y = theMarble(r)?.y ?? lastY;
      mostDrop = Math.max(mostDrop, lastY - y);
      lastY = y;
      return NO_CONTROLS;
    }, 20, seen('marbleBroken'));
    const end = of(back, 'marbleBroken')[0]!;
    expect(end.x).toBeCloseTo(pile.end + 20, 0);
    expect(end.y).toBeCloseTo(MARBLE.radius, 1);
    // It falls; it doesn't jump from the top to the bottom.
    expect(mostDrop).toBeLessThan(0.5);
  });

  it('stops at the foot of a cliff rather than going through it', () => {
    const b = new LevelBuilder('giants-playroom', -30, 3, 'rock');
    // Off a sheer 3 m edge at x = 40, onto the floor.
    b.road([[40, 3], [40, 0], [110, 0]]);
    b.flag('start', 0);
    marbleRun(b, { id: 'run', at: 65, trigger: 32, until: 80, every: 60, leftEnd: -10, rightEnd: 90 });
    b.finish(6);
    const run = newRun(b.build(), 0);
    run.car.placeAt({ x: 35, y: 4 });
    expect(of(play(run, still, 20, seen('marbleBroken')), 'marbleBroken')[0]).toMatchObject({ x: expect.closeTo(40, 0), hit: null });
  });
});

describe('a marble and a car', () => {
  it.each([['car', bare], ['walker', walker], ['helicopter on the ground', heli]])('hurts and shoves a %s once, and breaks: never a wreck', (_name, build) => {
    const run = newRun(room(), 35, build);
    const events = play(run, still, 14);
    expect(of(events, 'hurt')).toHaveLength(1);
    expect(of(events, 'marbleBroken')).toEqual([expect.objectContaining({ hit: 'car' })]);
    expect(of(events, 'wrecked')).toHaveLength(0);
    expect(run.health.value).toBeGreaterThanOrEqual(100 - MARBLE.damage);
    expect(run.car.pose().x).toBeLessThan(35);
  });

  it.each([['standing, early', false, 4.4], ['standing, late', false, 3.1], ['driving, early', true, 9], ['driving, late', true, 6]])('can be hopped on springs, %s', (_name, drive, hopAt) => {
    const run = newRun(room(), 35, springy);
    const events = play(run, (r) => {
      const marble = theMarble(r);
      const gap = marble?.state === 'rolling' ? marble.x - r.car.pose().x : Infinity;
      return { ...NO_CONTROLS, right: drive && gap < 25, hop: gap > 0 && gap < hopAt };
    }, 14);
    expect(of(events, 'hurt')).toHaveLength(0);
    expect(of(events, 'marbleBroken')).toEqual([expect.objectContaining({ hit: null })]);
  });

  it('is flown over by a helicopter', () => {
    const run = newRun(room(), 35, heli);
    const events = play(run, (r) => ({ ...NO_CONTROLS, ...fly(r.car.rotor!.heightAboveGround() < 2) }), 14);
    expect(of(events, 'hurt')).toHaveLength(0);
  });

  it('is sent back by a shell from the starter cannon, faster, and never hurts whoever sent it', () => {
    const run = newRun(room(), 30, starterFull);
    const events = play(run, () => FIRE, 14, seen('marbleTurned'));
    expect(theMarble(run)).toMatchObject({ way: 1, speed: MARBLE.sentBackSpeed });
    expect(MARBLE.sentBackSpeed).toBeGreaterThan(MARBLE.topSpeed);
    // Put in its way, it rolls straight past.
    run.car.placeAt({ x: theMarble(run)!.x + 6, y: 1 });
    events.push(...play(run, () => FIRE, 14, seen('marbleBroken')));
    expect(of(events, 'hurt')).toHaveLength(0);
    expect(of(events, 'marbleTurned')).toHaveLength(1);
    expect(of(events, 'marbleBroken')[0]).toMatchObject({ x: expect.closeTo(ENDS.rightEnd, 0), hit: null });
  });

  it('is no longer aimed at once it has been sent back, or has gone by', () => {
    const run = newRun(room(), 25);
    play(run, still, 10, seen('marbleLanded'));
    const { id } = theMarble(run)!;
    expect(run.targets().map((t) => t.id)).toEqual([id]);
    run.car.placeAt({ x: 80, y: 1 });
    expect(run.targets()).toHaveLength(0);
    run.car.placeAt({ x: 25, y: 1 });
    run.takeHit(id, 0);
    expect(run.targets()).toHaveLength(0);
    expect(run.takeHit(id, 0)).toEqual([]);
  });

  it('never keeps a bare car from getting past, however many come', () => {
    const run = newRun(room({ every: 4 }), 0);
    play(run, () => RIGHT, 40);
    expect(run.finished).toBe(true);
  });

  it('is gone after coming back at a flag, and its switch is as it was', () => {
    const run = newRun(room({ withSwitch: true }), 25);
    play(run, still, 10, seen('marbleLanded'));
    run.takeHit('run-switch', 0);
    expect(run.marbles.runs[0]!.way).toBe(1);
    run.backToCheckpoint();
    expect(run.marbles.runs[0]).toMatchObject({ marbles: [], way: -1 });
    play(run, still, 5);
    expect(run.marbles.runs[0]!.marbles).toEqual([]);
  });
});

describe('a marble and a robot', () => {
  /** Rolls one left into a robot standing at 50; the car waits at 25. */
  const rollInto = (kind: RobotKind, level = room({ robots: [[kind, 50]] })) => {
    const run = newRun(level);
    const events = play(run, still, 12, seen('marbleBroken'));
    return { events, robot: run.robots.robots[0]! };
  };

  it('flattens a Zipbug and breaks', () => {
    const { events, robot } = rollInto('zipbug');
    expect(robot.state).toBe('destroyed');
    expect(of(events, 'robotDestroyed')).toHaveLength(1);
    expect(of(events, 'marbleBroken')[0]).toMatchObject({ hit: 'robot' });
  });

  it.each(['boingo', 'rumbleball', 'blockhead'] as const)('puts a big dent in a %s, shield or no shield', (kind) => {
    const { events, robot } = rollInto(kind);
    expect(robot.health).toBeCloseTo(robot.maxHealth - MARBLE_DAMAGE[kind], 5);
    expect(of(events, 'robotBlocked')).toHaveLength(0);
    expect(MARBLE_DAMAGE[kind]).toBeGreaterThan(robot.maxHealth * 0.25);
  });

  it('hardly bothers Snapjaw', () => {
    expect(MARBLE_DAMAGE.snapjaw).toBeLessThan(ROBOTS.snapjaw.health * 0.05);
  });

  it('nearly finishes the small ones with two players, and is never more than the server lets through', () => {
    for (const kind of ['zipbug', 'buzzbolt'] as const) expect(MARBLE_DAMAGE[kind]).toBeGreaterThan(ROBOTS[kind].health * TOGETHER_HEALTH[1] * 0.8);
    for (const damage of Object.values(MARBLE_DAMAGE)) expect(damage).toBeLessThanOrEqual(100);
  });

  it('sent back by a shell, flattens one on the other side', () => {
    const run = newRun(room({ robots: [['blockhead', 85]] }), 30, starterFull);
    play(run, still, 10, seen('marbleLanded'));
    run.takeHit(theMarble(run)!.id, 0);
    const events = play(run, still, 6, seen('marbleBroken'));
    expect(of(events, 'marbleBroken')[0]).toMatchObject({ hit: 'robot' });
    expect(run.robots.robots[0]!.health).toBeLessThan(run.robots.robots[0]!.maxHealth);
  });

  it('counts whichever device runs the robots', () => {
    const pair = new Pair(room({ robots: [['zipbug', 50]] }));
    // The second player's marbles, and the first player's robots. The first is far off, so has no marbles.
    pair.play(8, () => {
      pair.two.run.car.placeAt({ x: 25, y: 1 });
      return pair.one.robot('zipbug-1').state === 'destroyed';
    });
    expect(pair.one.saw('marbleComing')).toHaveLength(0);
    expect(pair.two.saw('marbleBroken')).toEqual([expect.objectContaining({ hit: 'robot' })]);
    pair.play(0.5);
    expect(pair.one.robot('zipbug-1').state).toBe('destroyed');
    expect(pair.two.robot('zipbug-1').state).toBe('destroyed');
    // Another device's marble never touches this one's car.
    expect(pair.one.saw('hurt')).toHaveLength(0);
  });
});

describe('a marble and a fence', () => {
  it('breaks on a shut one, and rolls on through an open one', () => {
    const level = room({ robots: [['blockhead', 45]], fence: 75 });
    const send = (open: boolean) => {
      const run = newRun(level);
      if (open) run.robots.hit('blockhead-1', 9999);
      play(run, still, 10, seen('marbleLanded'));
      run.takeHit(theMarble(run)!.id, 0);
      return of(play(run, still, 10, seen('marbleBroken')), 'marbleBroken')[0]!;
    };
    expect(send(false)).toMatchObject({ x: expect.closeTo(75 - MARBLE.radius, 0), hit: null });
    expect(send(true).x).toBeCloseTo(ENDS.rightEnd, 0);
  });
});

describe('a switch', () => {
  const level = room({ withSwitch: true, every: 6 });
  const place = level.marbleRuns![0]!.switch!;

  it('is flipped by a shell, and the marbles after that roll right', () => {
    const run = newRun(level, 45, starterFull);
    const events = play(run, () => FIRE, 5, seen('marbleLanded'));
    expect(of(events, 'marbleSwitched')).toEqual([expect.objectContaining({ id: 'run', way: 1, x: place.x })]);
    expect(theMarble(run)).toMatchObject({ way: 1 });
    // Fire held down doesn't flip it back.
    expect(of(play(run, () => FIRE, 8), 'marbleSwitched')).toHaveLength(0);
  });

  it('is flipped by hopping into it, once a touch, and back again by the next', () => {
    const run = newRun(level, place.x, springy);
    play(run, still, 1);
    const hop = () => play(run, () => ({ ...NO_CONTROLS, hop: true }), 1.4).concat(play(run, still, SWITCH.restSeconds));
    expect(of(hop(), 'marbleSwitched').map((e) => e.way)).toEqual([1]);
    expect(of(hop(), 'marbleSwitched').map((e) => e.way)).toEqual([-1]);
  });

  it('is out of the way of a car just driving by', () => {
    const run = newRun(level, place.x - 12);
    expect(of(play(run, () => RIGHT, 4), 'marbleSwitched')).toHaveLength(0);
    expect(run.car.pose().x).toBeGreaterThan(place.x + 5);
  });

  it('never draws fire from a robot, but does once the robot is beaten', () => {
    const run = newRun(room({ withSwitch: true, robots: [['blockhead', 80]] }), 56);
    const aims = () => run.targets().map((t) => t.id);
    expect(aims()).toEqual(['blockhead-1']);
    run.robots.hit('blockhead-1', 9999);
    expect(aims()).toEqual(['run-switch']);
  });
});
