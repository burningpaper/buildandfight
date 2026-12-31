/** Fights that hold the road (Stages 67 to 69): fences, packs that hunt, and wrecks that cost something. */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { GREEN_HILLS } from '../../shared/level/greenHills.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { ExploreRun, type ExploreEvent, type RunControls } from '../../shared/sim/exploreRun.ts';
import { FIGHTING, ROBOTS, type RobotKind } from '../../shared/sim/robots/index.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { starterFull } from '../support/physicsHarness.ts';
import { P1_SAW_CAR, P2_SAW_FLYER, driver, fighter, flyingFighter, heli, rusher, walker } from '../support/pilots.ts';
import { STEP } from '../support/play.ts';

const GO: RunControls = { ...NO_CONTROLS, right: true, boost: true };

/** A long flat road, a flag at 0 and 30, and a fence at 80 held by these robots, from x = 60 on. */
function road(kinds: RobotKind[]): LevelData {
  const robots = kinds.map((kind, i) => ({ id: `${kind}-${i}`, kind, x: 60 + i * 3, y: 0.3 }));
  return {
    id: 'green-hills',
    chains: [{ id: 'ground', points: [[-100, 12], [-100, 0], [400, 0], [400, 12]] }],
    strokes: [], earth: [], caves: [], rocks: [], chests: [], caches: [], trees: [], walls: [],
    checkpoints: [{ id: 'start', x: 0, y: 0 }, { id: 'before', x: 30, y: 0 }],
    robots,
    fights: [{ id: 'fence', x: 80, y: 0, robots: robots.map((r) => r.id), back: 30 }],
    gate: null,
    bounds: { left: -100, right: 400, bottom: -40 },
  };
}

function play(run: ExploreRun, seconds: number, player: (run: ExploreRun) => RunControls, until?: (run: ExploreRun) => boolean): ExploreEvent[] {
  const events: ExploreEvent[] = [];
  for (let t = 0; t < seconds && !until?.(run); t += STEP) events.push(...run.step(player(run), STEP));
  return events;
}

const start = (build: Build, level: LevelData, flag = 0) => new ExploreRun(build, level, defaultTuning(), 'me', flag);
const beat = (run: ExploreRun) => run.data.robots.flatMap((r) => run.robots.hit(r.id, 9999));

describe('a fence', () => {
  it.each([['car', starterFull], ['walker', walker]])('stops a %s, boosting or not, until the last robot is beaten', (_name, build) => {
    const run = start(build, road(['blockhead', 'zipbug']), 1);
    // Nobody can hurt it while it tries.
    play(run, 8, (r) => (r.health.reset(), GO));
    expect(run.car.pose().x).toBeLessThan(80);
    beat(run);
    expect(play(run, 0.1, () => GO).filter((e) => e.type === 'fenceOpened')).toHaveLength(1);
    play(run, 3, () => GO);
    expect(run.car.pose().x).toBeGreaterThan(82);
  });

  it('is too tall for a helicopter at full lift', () => {
    const level = { ...road(['blockhead']), flightCeilingM: 14 };
    const run = start(heli, level, 1);
    play(run, 10, (r) => (r.health.reset(), { ...GO, lift: true }));
    expect(run.car.pose().y).toBeGreaterThan(8);
    expect(run.car.pose().x).toBeLessThan(80);
  });

  it('is taller than the highest leap on the Moon, nearly 40 m up', () => {
    const run = start(starterFull, road(['blockhead']), 1);
    const wallAt = (y: number) => {
      let hit = false;
      run.world.rayCast({ x: 70, y }, { x: 90, y }, (fixture) => {
        hit ||= (fixture.getUserData() as { id?: string } | null)?.id === 'fence';
        return 1;
      });
      return hit;
    };
    expect(wallAt(1)).toBe(true);
    expect(wallAt(45)).toBe(true);
  });

  it('opens when half the pack is beaten only once the other half is too', () => {
    const run = start(starterFull, road(['zipbug', 'zipbug']));
    run.robots.hit('zipbug-0', 99);
    play(run, 0.1, () => NO_CONTROLS);
    expect(run.fences.fences[0]).toMatchObject({ open: false, left: 1 });
  });

  it('holding a car up is not being stuck', () => {
    const run = start(starterFull, road(['blockhead']), 1);
    play(run, 14, (r) => (r.health.reset(), GO));
    expect(run.fences.holdingUp(run.car.pose().x)).not.toBeNull();
    expect(run.stuck).toBe(false);
  });

  it('lets shells through', () => {
    const run = start(starterFull, { ...road(['zipbug']), fights: [{ id: 'fence', x: 12, y: 0, robots: ['zipbug-0'], back: 0 }], robots: [{ id: 'zipbug-0', kind: 'zipbug', x: 20, y: 0.3 }] });
    const events = play(run, 6, () => ({ ...NO_CONTROLS, fire: true }));
    expect(events.some((e) => e.type === 'shellHit')).toBe(true);
  });
});

describe('a pack', () => {
  it('wakes together', () => {
    const run = start(starterFull, road(['zipbug', 'boingo', 'blockhead']));
    run.robots.hit('blockhead-2', 1);
    const events = play(run, 0.1, () => NO_CONTROLS);
    expect(run.robots.robots.every((r) => r.state !== 'asleep')).toBe(true);
    expect(events.filter((e) => e.type === 'fightStarted')).toHaveLength(1);
  });

  it.each(['zipbug', 'buzzbolt', 'boingo', 'rumbleball'] as const)('a %s cannot be outrun by a car driving off at full speed', (kind) => {
    const level = road([kind]);
    level.chains[0]!.points = [[-400, 12], [-400, 0], [400, 0], [400, 12]];
    const run = start(P1_SAW_CAR, { ...level, fights: [{ ...level.fights![0]!, back: -395 }] }, 1);
    const flee = (r: ExploreRun): RunControls => (r.health.reset(), { ...NO_CONTROLS, left: true });
    // Already away at full speed before the robot sees it.
    play(run, 2, flee);
    run.robots.hit(`${kind}-0`, 1);
    const robot = run.robots.robots[0]!;
    const apart = () => Math.abs(robot.x - run.car.pose().x);
    expect(apart()).toBeGreaterThan(35);
    let closest = Infinity;
    play(run, 16, (r) => ((closest = Math.min(closest, apart())), flee(r)));
    expect(closest).toBeLessThan(15);
  });

  it('never goes through its fence', () => {
    const kinds: RobotKind[] = ['zipbug', 'buzzbolt', 'boingo', 'rumbleball', 'blockhead'];
    const run = start(starterFull, road(kinds), 1);
    let turn = 0;
    play(run, 40, (r) => {
      r.health.reset();
      for (const robot of r.robots.robots) expect(robot.x).toBeLessThan(80);
      return Math.floor(turn++ / 360) % 2 ? { ...NO_CONTROLS, left: true } : GO;
    });
  });

  it('takes turns: never two attacks inside the time between them', () => {
    const run = start(starterFull, road(['buzzbolt', 'boingo', 'rumbleball', 'buzzbolt']), 1);
    const at: number[] = [];
    for (let t = 0; t < 40; t += STEP) {
      run.health.reset();
      const events = run.step(run.car.pose().x < 60 ? { ...NO_CONTROLS, right: true } : NO_CONTROLS, STEP);
      if (events.some((e) => e.type === 'robotWarning')) at.push(t);
    }
    expect(at.length).toBeGreaterThan(4);
    at.slice(1).forEach((time, i) => expect(time - at[i]!).toBeGreaterThanOrEqual(FIGHTING.secondsBetweenAttacks - 2 * STEP));
  });

  it('hits harder than the same robot in a level without fights', () => {
    const hits = (level: LevelData) => play(start(starterFull, level, 1), 14, (r) => (r.health.reset(), r.car.pose().x < 58 ? { ...NO_CONTROLS, right: true } : NO_CONTROLS)).flatMap((e) => (e.type === 'hurt' ? [e.amount] : []));
    const old: LevelData = { ...road(['buzzbolt']), fights: undefined };
    expect(Math.max(...hits(road(['buzzbolt'])))).toBeCloseTo(Math.max(...hits(old)) * FIGHTING.damageTimes, 5);
  });
});

describe('losing a fight', () => {
  /** A Blockhead at a fence has a little less health than one on the open road. */
  const FULL = ROBOTS.blockhead.health * FIGHTING.blockheadHealthTimes;

  const lose = (run: ExploreRun) => {
    run.robots.hit('blockhead-0', 100);
    run.wreck();
    play(run, 3.2, () => NO_CONTROLS);
  };

  it('beaten robots stay beaten, and the rest are whole again', () => {
    const run = start(starterFull, road(['blockhead', 'zipbug']), 1);
    run.robots.hit('zipbug-1', 99);
    lose(run);
    expect(run.robots.robots.map((r) => [r.kind, r.state, r.health])).toEqual([['blockhead', 'asleep', FULL], ['zipbug', 'destroyed', 0]]);
  });

  it('too many times at one fence, and the damage starts to stay: nobody is held there for ever', () => {
    const run = start(starterFull, road(['blockhead']), 1);
    for (let i = 0; i < FIGHTING.healsPerFight; i++) lose(run);
    expect(run.robots.robots[0]!.health).toBe(FULL);
    lose(run);
    expect(run.robots.robots[0]!.health).toBe(FULL - 100);
  });
});

describe('the fights of Green Hills', () => {
  const fights = GREEN_HILLS.fights!;

  it('there are 6 to 8, spread along the road, each with 3 to 7 robots of its own', () => {
    expect(fights.length).toBeGreaterThanOrEqual(6);
    expect(fights.length).toBeLessThanOrEqual(8);
    const everyone = fights.flatMap((f) => f.robots);
    expect(new Set(everyone).size).toBe(everyone.length);
    expect(everyone).not.toContain('snapjaw-gate');
    for (const fight of fights) {
      expect(fight.robots.length, fight.id).toBeGreaterThanOrEqual(3);
      expect(fight.robots.length, fight.id).toBeLessThanOrEqual(7);
    }
  });

  it('every fence has a flag soon after it, so a fight won stays won', () => {
    for (const fight of fights) {
      const next = GREEN_HILLS.checkpoints.find((flag) => flag.x > fight.x)!;
      expect(next.x - fight.x, fight.id).toBeLessThan(70);
    }
  });

  it.each([['the starter car', starterFull, rusher], ["Player 1's car", P1_SAW_CAR, rusher], ['a car that never fires', starterFull, driver]])('%s cannot get through on speed', (_name, build, play1) => {
    const run = start(build, GREEN_HILLS);
    let wrecks = 0;
    for (let t = 0; t < 180 && !run.finished; t += STEP) for (const e of run.step(play1(run), STEP)) if (e.type === 'wrecked') wrecks++;
    expect(run.finished).toBe(false);
    // Whoever is past a fence has beaten everyone who held it.
    const { x } = run.car.pose();
    for (const fight of fights.filter((f) => f.x < x)) for (const id of fight.robots) expect(run.robots.robots.find((r) => r.id === id)!.state).toBe('destroyed');
    expect(wrecks).toBeGreaterThanOrEqual(3);
  }, 120_000);

  it.each([["Player 1's car", P1_SAW_CAR, fighter], ["Player 2's helicopter", P2_SAW_FLYER, flyingFighter]])('%s gets through by stopping to fight', (_name, build, play1) => {
    const run = start(build, GREEN_HILLS);
    let wrecks = 0;
    let hurt = 0;
    for (let t = 0; t < 600 && !run.finished; t += STEP) {
      if (run.stuck) run.backToCheckpoint();
      for (const e of run.step(play1(run), STEP)) {
        if (e.type === 'wrecked') wrecks++;
        if (e.type === 'hurt') hurt += e.amount;
      }
    }
    expect(run.finished).toBe(true);
    // Never for free: at least five health bars' worth. Whether that ends in a wreck is luck (one run got home with 3 health left).
    expect(hurt).toBeGreaterThan(500);
    // The test players never dodge: a real one should do better.
    expect(wrecks).toBeLessThanOrEqual(10);
  }, 120_000);
});
