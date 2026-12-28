import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { GREEN_HILLS, HILLS, type LevelData } from '../../shared/level/greenHills.ts';
import { ExploreRun, WRECK_SECONDS, type ExploreEvent, type RunControls } from '../../shared/sim/exploreRun.ts';
import { MAX_HEALTH } from '../../shared/sim/health.ts';
import { groundBelow } from '../../shared/sim/physicsWorld.ts';
import { BOLTER, CHECKPOINT_MARGIN, CRUSHER, PICKUP_HEAL, ROBOTS, SCRAPPER } from '../../shared/sim/robotKinds.ts';
import { chanceRoll, type RobotPlacement } from '../../shared/sim/robots.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { bare, starterFull } from '../support/physicsHarness.ts';

const STEP = 1 / 60;
const withShield: Build = { parts: { ...bare.parts, nose: 'shield' }, springs: {} };
const withDrill: Build = { parts: { ...bare.parts, nose: 'drill' }, springs: {} };
const withSpring: Build = { parts: { ...bare.parts }, springs: { rearAxle: true, frontAxle: true } };

/** A long flat test ground with the given robots on it; the car starts at x = 0. */
function flatLevel(robots: RobotPlacement[]): LevelData {
  return {
    chains: [{ id: 'main', points: [[-60, 10], [-60, 0], [300, 0], [300, 10]] }],
    strokes: [],
    earth: [],
    caves: [],
    rocks: [],
    chests: [],
    checkpoints: [{ id: 'start', x: 0, y: 0 }],
    robots,
    gate: { x: 290, y: 0 },
    trees: [],
    walls: [],
    bounds: { left: -60, right: 300, bottom: -20 },
  };
}

function one(kind: RobotPlacement['kind'], x: number): RobotPlacement[] {
  return [{ id: kind, kind, x, y: 0.5 }];
}

/** Runs for `seconds` with fixed controls (or a function of the run), collecting events. */
function play(r: ExploreRun, seconds: number, controls: RunControls | ((r: ExploreRun) => RunControls) = NO_CONTROLS): ExploreEvent[] {
  const events: ExploreEvent[] = [];
  for (let t = 0; t < seconds; t += STEP) events.push(...r.step(typeof controls === 'function' ? controls(r) : controls, STEP));
  return events;
}

function runOn(level: LevelData, build: Build = bare): ExploreRun {
  return new ExploreRun(build, level, defaultTuning(), 'me');
}

const robot = (r: ExploreRun, id: string) => r.robots.robots.find((x) => x.id === id)!;
const hurts = (events: ExploreEvent[]) => events.filter((e) => e.type === 'hurt');

describe('placing robots in Green Hills', () => {
  it('has small, medium and large robots, with the Crusher last before the gate', () => {
    const kinds = GREEN_HILLS.robots.map((r) => r.kind);
    expect(kinds.filter((k) => k === 'scrapper').length).toBeGreaterThanOrEqual(3);
    expect(kinds.filter((k) => k === 'bolter').length).toBeGreaterThanOrEqual(2);
    expect(kinds.filter((k) => k === 'crusher')).toHaveLength(1);
    const crusher = GREEN_HILLS.robots.find((r) => r.kind === 'crusher')!;
    expect(crusher.x).toBeLessThan(GREEN_HILLS.gate.x);
    expect(Math.max(...GREEN_HILLS.robots.map((r) => r.x))).toBe(crusher.x);
  });

  it('keeps every robot out of reach of every checkpoint, so nobody respawns into a fight', () => {
    for (const placement of GREEN_HILLS.robots) {
      for (const checkpoint of GREEN_HILLS.checkpoints) {
        const sameLayer = Math.abs(placement.y - checkpoint.y) < 4;
        if (!sameLayer) continue;
        expect(Math.abs(placement.x - checkpoint.x), `${placement.id} near ${checkpoint.id}`).toBeGreaterThan(
          ROBOTS[placement.kind].dangerRange + CHECKPOINT_MARGIN,
        );
      }
    }
  });

  it('stands every robot on the ground', () => {
    const r = runOn(GREEN_HILLS);
    for (const placed of r.robots.robots) {
      const ground = groundBelow(r.world, placed.x, placed.y + 0.5, 1);
      expect(ground, placed.id).not.toBeNull();
      expect(placed.y).toBeCloseTo(ground!, 2);
    }
  });
});

describe('the Scrapper', () => {
  it('sleeps until a car comes close, then rolls at it and bumps', () => {
    const r = runOn(flatLevel(one('scrapper', 30)));
    play(r, 1);
    expect(robot(r, 'scrapper').state).toBe('asleep');

    const near = runOn(flatLevel(one('scrapper', 9)));
    const events = play(near, 4);
    expect(events.some((e) => e.type === 'robotWoke')).toBe(true);
    expect(events.some((e) => e.type === 'robotAttacked' && e.attack === 'bump')).toBe(true);
    expect(hurts(events)[0]).toMatchObject({ amount: SCRAPPER.damage });
  });

  it('waits at least a second between bumps', () => {
    const r = runOn(flatLevel(one('scrapper', 5)));
    const times: number[] = [];
    for (let t = 0; t < 6; t += STEP) if (r.step(NO_CONTROLS, STEP).some((e) => e.type === 'robotAttacked')) times.push(t);
    expect(times.length).toBeGreaterThanOrEqual(2);
    for (let i = 1; i < times.length; i++) expect(times[i]! - times[i - 1]!).toBeGreaterThanOrEqual(SCRAPPER.cooldown - 0.01);
  });

  it('two cannon shells destroy it before it reaches you', () => {
    const r = runOn(flatLevel(one('scrapper', 11)), starterFull);
    const events = play(r, 4, { ...NO_CONTROLS, fire: true });
    expect(events.some((e) => e.type === 'robotDestroyed')).toBe(true);
    expect(hurts(events)).toHaveLength(0);
  });

  it('gives up once you have driven past it, since the cannon only points forward', () => {
    const r = runOn(flatLevel(one('scrapper', -4)));
    const events = play(r, 6, { ...NO_CONTROLS, right: true });
    expect(events.some((e) => e.type === 'robotWoke')).toBe(false);
    expect(hurts(events)).toHaveLength(0);
    expect(robot(r, 'scrapper').x).toBe(-4);
  });

  it("won't roll off a cliff after you", () => {
    const level = flatLevel(one('scrapper', 9));
    level.chains = [{ id: 'main', points: [[-60, 10], [-60, -5], [4, -5], [4, 0], [300, 0], [300, 10]] }];
    level.checkpoints = [{ id: 'start', x: -8, y: -5 }];
    const r = runOn(level);
    play(r, 6);
    expect(robot(r, 'scrapper').x).toBeGreaterThan(4);
    expect(robot(r, 'scrapper').y).toBeCloseTo(0, 1);
  });
});

describe('the Bolter', () => {
  it('glows for at least 0.8 s before every bolt', () => {
    const r = runOn(flatLevel(one('bolter', 10)));
    let warnedAt = -1;
    let t = 0;
    let bolts = 0;
    for (; t < 10; t += STEP) {
      for (const e of r.step(NO_CONTROLS, STEP)) {
        if (e.type === 'robotWarning') warnedAt = t;
        if (e.type === 'robotAttacked') {
          bolts++;
          expect(t - warnedAt).toBeGreaterThanOrEqual(BOLTER.warning - 0.02);
        }
      }
    }
    expect(bolts).toBeGreaterThanOrEqual(2);
  });

  it('a bolt hits a car on the ground', () => {
    const r = runOn(flatLevel(one('bolter', 10)));
    expect(hurts(play(r, 6))[0]).toMatchObject({ amount: BOLTER.damage });
  });

  it('hopping over a bolt dodges it', () => {
    const r = runOn(flatLevel(one('bolter', 10)), withSpring);
    // Hop whenever a bolt is about to arrive.
    const events = play(r, 9, (run) => {
      const close = run.robots.bolts.some((b) => Math.abs(b.x - run.car.pose().x) < 3.2 && Math.abs(b.x - run.car.pose().x) > 2.4);
      return { ...NO_CONTROLS, hop: close };
    });
    expect(events.some((e) => e.type === 'robotAttacked' && e.attack === 'bolt')).toBe(true);
    expect(hurts(events)).toHaveLength(0);
  });

  it('a shield facing it stops bolts', () => {
    const r = runOn(flatLevel(one('bolter', 10)), withShield);
    play(r, 9);
    expect(r.health.value).toBe(MAX_HEALTH);
  });
});

describe('the Crusher', () => {
  it('blocks the road: no car gets past while it stands', () => {
    const r = runOn(flatLevel(one('crusher', 15)));
    play(r, 20, { ...NO_CONTROLS, right: true });
    expect(r.car.pose().x).toBeLessThan(15);
  });

  it('lifts its foot for 1.5 s, then the shockwave hurts a car on the ground nearby', () => {
    const r = runOn(flatLevel(one('crusher', 5.5)));
    let warnedAt = -1;
    let stompedAt = -1;
    const events: ExploreEvent[] = [];
    for (let t = 0; t < 5; t += STEP) {
      for (const e of r.step(NO_CONTROLS, STEP)) {
        events.push(e);
        if (e.type === 'robotWarning' && warnedAt < 0) warnedAt = t;
        if (e.type === 'robotAttacked' && stompedAt < 0) stompedAt = t;
      }
    }
    expect(stompedAt - warnedAt).toBeGreaterThanOrEqual(CRUSHER.warning - 0.02);
    expect(hurts(events)[0]).toMatchObject({ amount: CRUSHER.damage });
  });

  it('hopping just as it stomps clears the shockwave', () => {
    const r = runOn(flatLevel(one('crusher', 5.5)), withSpring);
    const events = play(r, 2.5, (run) => {
      const crusher = robot(run, 'crusher');
      return { ...NO_CONTROLS, hop: crusher.state === 'warning' && crusher.timer > CRUSHER.warning - 0.25 };
    });
    expect(events.some((e) => e.type === 'robotAttacked' && e.attack === 'stomp')).toBe(true);
    expect(hurts(events)).toHaveLength(0);
  });

  it('a car far enough back is safe', () => {
    const r = runOn(flatLevel(one('crusher', CRUSHER.halfWidth + CRUSHER.waveReach + 3)));
    expect(hurts(play(r, 8))).toHaveLength(0);
  });

  it('the drill destroys it, and then the road is open', () => {
    const r = runOn(flatLevel(one('crusher', 12)), withDrill);
    const events = play(r, 25, { ...NO_CONTROLS, right: true });
    expect(events.some((e) => e.type === 'robotDestroyed')).toBe(true);
    expect(r.car.pose().x).toBeGreaterThan(14);
  });
});

describe('after a robot is destroyed', () => {
  it('a burst, and a health pickup as often as its kind says (always for the Crusher)', () => {
    expect(ROBOTS.crusher.dropChance).toBe(1);
    const r = runOn(flatLevel(one('crusher', 30)));
    const events = r.robots.hit('crusher', ROBOTS.crusher.health);
    expect(events.at(-1)).toMatchObject({ type: 'robotDestroyed', drop: true });
    expect(r.robots.pickups).toHaveLength(1);
  });

  it('decides drops the same way every time', () => {
    expect(chanceRoll('scrapper-start')).toBe(chanceRoll('scrapper-start'));
    expect(chanceRoll('a')).not.toBe(chanceRoll('b'));
  });

  it('driving over a pickup heals 25', () => {
    const r = runOn(flatLevel(one('crusher', 6)));
    r.robots.hit('crusher', ROBOTS.crusher.health);
    r.health.hurt(40);
    const events = play(r, 4, { ...NO_CONTROLS, right: true });
    expect(events.some((e) => e.type === 'pickupTaken')).toBe(true);
    expect(r.health.value).toBeGreaterThanOrEqual(MAX_HEALTH - 40 + PICKUP_HEAL - 0.01);
  });

  it('stays destroyed after a wreck, and damage on a living robot stays too', () => {
    const r = runOn(flatLevel([...one('crusher', 30), { id: 'other', kind: 'bolter', x: 40, y: 0.5 }]));
    r.robots.hit('crusher', ROBOTS.crusher.health);
    r.robots.hit('other', 20);
    r.wreck();
    play(r, WRECK_SECONDS + 0.5);
    expect(robot(r, 'crusher').state).toBe('destroyed');
    expect(robot(r, 'other').health).toBe(ROBOTS.bolter.health - 20);
  });

  it('a fresh run (Start again) brings every robot back', () => {
    const r = runOn(GREEN_HILLS);
    for (const placed of r.robots.robots) r.robots.hit(placed.id, 999);
    const again = runOn(GREEN_HILLS);
    expect(again.robots.robots.every((x) => x.state === 'asleep' && x.health === ROBOTS[x.kind].health)).toBe(true);
  });
});

describe('fighting through Green Hills', () => {
  /** Holds right and Fire, boosts on the ramp, hops at the cave step: a simple player. */
  function botControls(run: ExploreRun): RunControls {
    const { x } = run.car.pose();
    return { ...NO_CONTROLS, right: true, fire: true, boost: x > HILLS.x.rampStart + 1 && x < HILLS.x.lip };
  }

  it('the starter build fights its way from the start to the gate without being wrecked', () => {
    const r = runOn(GREEN_HILLS, starterFull);
    const events = play(r, 90, botControls);
    const destroyed = events.filter((e) => e.type === 'robotDestroyed').map((e) => (e.type === 'robotDestroyed' ? e.id : ''));
    expect(r.car.pose().x).toBeGreaterThan(GREEN_HILLS.gate.x - 2);
    expect(events.some((e) => e.type === 'wrecked')).toBe(false);
    expect(destroyed).toContain('crusher-gate');
  });

  it('a car with no cannon and no drill cannot get past the Crusher', () => {
    const r = runOn(GREEN_HILLS, bare);
    play(r, 90, botControls);
    expect(r.car.pose().x).toBeLessThan(GREEN_HILLS.robots.find((x) => x.kind === 'crusher')!.x);
  });
});
