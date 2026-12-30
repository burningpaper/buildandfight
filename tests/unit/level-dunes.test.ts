/**
 * Dusty Dunes (LEVELS.md, level 3), checked without a screen: the sand, the
 * sinking pits, the paddle-wheel chest, and a simple player who holds right
 * and Fire getting from the start to the gate.
 */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { DUNES, DUSTY_DUNES } from '../../shared/level/dustyDunes.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { ExploreRun, SINK_SECONDS, type ExploreEvent, type RunControls } from '../../shared/sim/exploreRun.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { bare, starterFull } from '../support/physicsHarness.ts';
import { FENCED, brawler } from '../support/pilots.ts';
import { STEP } from '../support/play.ts';

const QUIET: LevelData = { ...DUSTY_DUNES, robots: [] };
const withPaddles = (build: Build): Build => ({ parts: { ...build.parts, rearAxle: 'paddle', frontAxle: 'paddle' }, springs: {} });

type Player = (run: ExploreRun) => RunControls;
const holdRight: Player = () => ({ ...NO_CONTROLS, right: true, fire: true });

interface Play {
  run: ExploreRun;
  events: { t: number; e: ExploreEvent }[];
  seconds: number;
}

/** Plays until the level is finished, `until` says stop, or time runs out. */
function play(level: LevelData, build: Build, seconds: number, player: Player = holdRight, from = 0, until?: (run: ExploreRun) => boolean): Play {
  const run = new ExploreRun(build, level, defaultTuning(), 'me', from);
  const events: Play['events'] = [];
  let t = 0;
  for (; t < seconds && !run.finished && !until?.(run); t += STEP) for (const e of run.step(player(run), STEP)) events.push({ t, e });
  return { run, events, seconds: t };
}

const happened = (p: Play, type: ExploreEvent['type']) => p.events.filter(({ e }) => e.type === type);

describe('the shape of Dusty Dunes', () => {
  it('is mostly sand, with rock stretches and plenty of sinking pits', () => {
    const surfaces = DUSTY_DUNES.chains.map((c) => c.surface ?? 'rock');
    expect(surfaces).toContain('sand');
    expect(surfaces).toContain('rock');
    expect(surfaces.filter((s) => s === 'sinking').length).toBeGreaterThanOrEqual(6);
    expect(DUNES.pits).toHaveLength(surfaces.filter((s) => s === 'sinking').length);
  });

  it('keeps every pit fair: at most 8 m across, no steeper than 18°, and 18 m from the next', () => {
    const pitChains = DUSTY_DUNES.chains.filter((c) => c.surface === 'sinking');
    for (const chain of pitChains) {
      const width = chain.points[chain.points.length - 1]![0] - chain.points[0]![0];
      expect(width, chain.id).toBeLessThanOrEqual(8);
      for (let i = 1; i < chain.points.length; i++) {
        const [ax, ay] = chain.points[i - 1]!;
        const [bx, by] = chain.points[i]!;
        expect((Math.atan2(Math.abs(by - ay), bx - ax) * 180) / Math.PI, chain.id).toBeLessThanOrEqual(18);
      }
    }
    for (let i = 1; i < DUNES.pits.length; i++) expect(DUNES.pits[i]![0] - DUNES.pits[i - 1]![1]).toBeGreaterThanOrEqual(18);
  });

  it('climbs to the skeleton on a long sandy slope no steeper than about 10°', () => {
    expect(DUNES.climb.steepest).toBeLessThanOrEqual(10);
    expect(DUNES.x.chest).toBeGreaterThan(DUNES.climb.end);
  });

  it('hides paddle wheels in the skeleton chest', () => {
    expect(DUSTY_DUNES.chests).toEqual([expect.objectContaining({ id: 'skeleton', part: 'paddle' })]);
  });

  it('has the desert robots: Zipbugs, Buzzbolts, a Rumbleball, a Blockhead, then Snapjaw', () => {
    const kinds = new Set(DUSTY_DUNES.robots.map((r) => r.kind));
    expect([...kinds].sort()).toEqual(['blockhead', 'buzzbolt', 'rumbleball', 'snapjaw', 'zipbug']);
  });
});

describe('sinking pits', () => {
  const [pitLeft, pitRight] = DUNES.x.pit1;
  const pitMiddle = (pitLeft + pitRight) / 2;
  /** Drives into the first pit and lets go of everything in the middle. */
  const stopInPit: Player = (run) => ({ ...NO_CONTROLS, right: run.car.pose().x < pitMiddle });

  it('swallows a car that stops in one, and puts it back at the last flag', () => {
    const run = new ExploreRun(starterFull, QUIET, defaultTuning(), 'me', 1);
    const events: ExploreEvent[] = [];
    for (let t = 0; t < 30 && !events.some((e) => e.type === 'sunk'); t += STEP) events.push(...run.step(stopInPit(run), STEP));
    expect(events.map((e) => e.type)).toEqual(expect.arrayContaining(['sunk', 'respawned']));
    expect(events.some((e) => e.type === 'wrecked')).toBe(false);
    expect(run.car.pose().x).toBeLessThan(pitLeft);
    expect(run.lastCheckpoint).toBe(1);
    expect(run.sinkDepth).toBe(0);
  });

  it('takes about 4 s of standing still, and the car can see it coming', () => {
    const p = play(QUIET, starterFull, 30, stopInPit, 1, (run) => run.sinkDepth > 0.5);
    expect(p.run.sinkDepth).toBeGreaterThan(0.5);
    const entered = play(QUIET, starterFull, 30, stopInPit, 1, (run) => run.car.inSinkingSand()).seconds;
    const swallowed = play(QUIET, starterFull, 30, stopInPit, 1, (run) => run.sinkDepth >= 1).seconds;
    expect(swallowed - entered).toBeGreaterThan(SINK_SECONDS - 0.5);
  });

  it("doesn't swallow a car that keeps driving", () => {
    for (const build of [starterFull, bare]) {
      const p = play(QUIET, build, 20, holdRight, 1, (run) => run.car.pose().x > pitRight + 4);
      expect(happened(p, 'sunk')).toHaveLength(0);
      expect(p.run.car.pose().x).toBeGreaterThan(pitRight);
    }
  });

  it('holds cars to a crawl; boosting or paddle wheels get through faster', () => {
    const crossing = (build: Build, boost: boolean) => {
      const player: Player = (run) => ({ ...NO_CONTROLS, right: true, boost: boost && run.car.inSinkingSand() });
      const start = play(QUIET, build, 20, player, 1, (run) => run.car.inSinkingSand()).seconds;
      return play(QUIET, build, 20, player, 1, (run) => run.car.pose().x > pitRight).seconds - start;
    };
    const plain = crossing(starterFull, false);
    expect(plain).toBeGreaterThan(1.5);
    expect(crossing(starterFull, true)).toBeLessThan(plain);
    expect(crossing(withPaddles(starterFull), false)).toBeLessThan(plain);
  });
});

describe('playing Dusty Dunes through', () => {
  // A few wrecks on the way are expected: see balance.test.ts. Since Stage 71
  // fences hold the road, so it stops to fight instead of holding right and Fire.
  it('the starter build fights its way from the start to the gate', () => {
    const p = play(DUSTY_DUNES, starterFull, FENCED.seconds, brawler);
    expect(happened(p, 'levelFinished')).toHaveLength(1);
    expect(happened(p, 'chestTouched').map(({ e }) => (e.type === 'chestTouched' ? e.id : ''))).toEqual(['skeleton']);
    // About seven and a half minutes for a player who never dodges.
    expect(p.seconds).toBeLessThan(600);
  });

  it('a bare car with no engine or booster still drives the whole road, and never sinks', () => {
    const p = play(QUIET, bare, 300);
    expect(happened(p, 'levelFinished')).toHaveLength(1);
    expect(happened(p, 'sunk')).toHaveLength(0);
  });

  it('the starter build drives straight through every pit without sinking', () => {
    const p = play(QUIET, starterFull, 300);
    expect(happened(p, 'levelFinished')).toHaveLength(1);
    expect(happened(p, 'sunk')).toHaveLength(0);
  });

  it('paddle wheels are clearly quicker over the whole level, and up the long climb', () => {
    const whole = (build: Build) => play(QUIET, build, 300).seconds;
    expect(whole(withPaddles(bare))).toBeLessThan(whole(bare) * 0.92);
    expect(whole(withPaddles(starterFull))).toBeLessThan(whole(starterFull));
    const climb = (build: Build) => {
      const reached = (x: number) => play(QUIET, build, 300, holdRight, 0, (run) => run.car.pose().x > x).seconds;
      return reached(DUNES.climb.end) - reached(DUNES.climb.start);
    };
    expect(climb(withPaddles(bare))).toBeLessThan(climb(bare));
  });

  it('a car with no cannon and no drill cannot get past Snapjaw', () => {
    // Without the fences, which would stop it long before the gate.
    const p = play({ ...DUSTY_DUNES, fights: undefined }, bare, 120);
    expect(happened(p, 'levelFinished')).toHaveLength(0);
  });
});
