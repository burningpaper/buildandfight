/** Funfair Frenzy (level 18), checked without a screen: everybody gets round its loops and to the gate, and its rides are fair. */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { levelData } from '../../shared/level/registry.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { FUNFAIR } from '../../shared/level/world2/funfairFrenzy.ts';
import { ExploreRun, type ExploreEvent } from '../../shared/sim/exploreRun.ts';
import { HAMMER } from '../../shared/sim/twists/funfair/hammers.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { heli } from '../support/pilots.ts';
import { play } from '../support/play.ts';
import { ALL_SORTS } from '../support/twistRun.ts';

const LEVEL = levelData('funfair-frenzy');
const QUIET: LevelData = { ...LEVEL, robots: [], fights: undefined };
const fair = LEVEL.funfair!;
const loops = LEVEL.loops!;

/** Right all the way, and a helicopter skims along low enough to ride the loops. */
const right = (run: ExploreRun) => {
  const height = run.car.rotor?.heightAboveGround() ?? 1;
  return { ...NO_CONTROLS, right: true, lift: height < 0.9, down: height > 1.8 };
};
const start = (build: Build, flag?: number) => new ExploreRun(build, QUIET, defaultTuning(), 'me', flag);
const told = (events: readonly ExploreEvent[], what: string) => events.flatMap((e) => (e.type === 'twist' && e.what === what ? [e.id] : []));

describe('getting through the fair', () => {
  it.each(Object.entries(ALL_SORTS))('%s that just holds right loops every loop and reaches the gate', (_name, build) => {
    const run = start(build);
    let stuck = false;
    const { events } = play(run, (r) => {
      stuck ||= r.stuck;
      return right(r);
    }, 400);
    expect(run.finished).toBe(true);
    expect(stuck).toBe(false);
    expect(events.filter((e) => e.type === 'wrecked')).toHaveLength(0);
    expect(new Set(told(events, 'loopRound'))).toEqual(new Set(loops.map(({ id }) => id)));
    // A miss makes the next go easier, so nobody tries for long.
    expect(told(events, 'loopMissed').length).toBeLessThanOrEqual(5);
    if (build.body !== 'helicopter') expect(events.some((e) => e.type === 'chestTouched')).toBe(true);
  });

  it.each(['the lightest car', 'the starter car', 'the starter walker', 'a heavy, tall car on monster'])('%s, from a standstill at any flag, gets to the next', (name) => {
    for (let flag = 0; flag < QUIET.checkpoints.length - 1; flag++) {
      const { events } = play(start(ALL_SORTS[name]!, flag), right, 60, (seen) => seen.some((e) => e.type === 'checkpoint'));
      expect(events.some((e) => e.type === 'checkpoint'), QUIET.checkpoints[flag]!.id).toBe(true);
    }
  });

  it('a helicopter flying high misses the loops, and has robots and hammers to think about instead', () => {
    const run = start(heli);
    const { events } = play(run, (r) => ({ ...NO_CONTROLS, right: true, lift: r.car.rotor!.heightAboveGround() < 3.8 }), 200);
    expect(run.finished).toBe(true);
    expect(told(events, 'slam').length).toBeGreaterThan(0);
  });
});

describe('the words on first seeing a ride', () => {
  it.each(['loopAhead', 'bumpersAhead', 'hammerAhead', 'wheelAhead'])('%s comes once, and "Checkpoint!" leaves it time to be read', (what) => {
    const run = start(ALL_SORTS['the starter car']!);
    const at: Record<string, number[]> = { checkpoint: [], [what]: [] };
    let time = 0;
    play(run, (r) => {
      time = r.movers.time;
      return right(r);
    }, 120, (seen) => {
      for (const e of seen.splice(0)) at[e.type === 'twist' ? e.what : e.type]?.push(time);
      return false;
    });
    expect(at[what]).toHaveLength(1);
    const said = at[what]![0]!;
    expect(at.checkpoint!.filter((t) => t >= said && t < said + 2)).toEqual([]);
  });
});

describe('the loops', () => {
  it('grow, and the first is the easiest', () => {
    const { loops: [small, rolling, giant] } = FUNFAIR;
    expect(small!.radius).toBeLessThan(rolling!.radius);
    expect(rolling!.radius).toBeLessThan(giant!.radius);
    for (const { id, need } of loops) if (id !== 'small') expect(need ?? 0.75).toBeGreaterThan(small!.need!);
  });

  it('stand clear of everything else', () => {
    const things = [
      ...LEVEL.checkpoints, ...LEVEL.chests, ...LEVEL.caches, ...LEVEL.robots, ...LEVEL.fights!,
      ...fair.hammers.flatMap(({ id, x, pad }) => [{ id, x }, { id, x: pad }]), ...fair.rinks.flatMap(({ from, to }) => [{ id: 'rink', x: from }, { id: 'rink', x: to }]),
    ];
    for (const { id, x, radius } of loops) for (const thing of things) expect(Math.abs(thing.x - x), `${thing.id} near ${id}`).toBeGreaterThan(radius + 1);
  });
});

it('nothing comes down on, or bumps, anyone waiting at a flag, a chest or a fence', () => {
  const quiet = [...LEVEL.checkpoints, ...LEVEL.chests, ...LEVEL.fights!];
  for (const { id, x } of quiet) {
    for (const { from, to } of fair.rinks) expect(x > from - 3 && x < to + 3, `${id} by a rink`).toBe(false);
    for (const hammer of fair.hammers) expect(Math.abs(x - hammer.x), `${id} by ${hammer.id}`).toBeGreaterThan(HAMMER.halfWidth + 4);
  }
});

it('the first of each ride is met with no fight on', () => {
  const fights = LEVEL.fights!.map(({ x, robots }) => ({ from: Math.min(...LEVEL.robots.filter((r) => robots.includes(r.id)).map((r) => r.x)), to: x }));
  for (const x of [loops[0]!.x, fair.hammers[0]!.x, fair.rinks[0]!.from, fair.rinks[0]!.to, fair.wheels[0]!.x]) {
    for (const { from, to } of fights) expect(x > from && x < to).toBe(false);
  }
});
