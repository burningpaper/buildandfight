import { describe, expect, it } from 'vitest';
import { FENCED, fighter } from '../support/pilots.ts';
import type { Build } from '../../shared/build.ts';
import { GREEN_HILLS, HILLS } from '../../shared/level/greenHills.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { ExploreRun, WRECK_SECONDS, type ExploreEvent, type RunControls } from '../../shared/sim/exploreRun.ts';
import { MAX_HEALTH } from '../../shared/sim/health.ts';
import { groundBelow } from '../../shared/sim/physicsWorld.ts';
import {
  BLOCKHEAD,
  BOINGO,
  BUZZBOLT,
  CHECKPOINT_MARGIN,
  DRILL_DPS_ON_ROBOTS,
  GIVE_UP_DISTANCE,
  PICKUP_HEAL,
  RAM,
  ROBOTS,
  RUMBLEBALL,
  SHELL_DAMAGE_ON_ROBOTS,
  SNAPJAW,
  ZIPBUG,
  chanceRoll,
  makeBullet,
  launchRocket,
  ROCKET,
  steerRocket,
  type RobotPlacement,
} from '../../shared/sim/robots/index.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { bare, starterFull } from '../support/physicsHarness.ts';
import { STEP } from '../support/play.ts';

const withDrill: Build = { parts: { ...bare.parts, nose: 'drill' }, springs: {} };
const withSpring: Build = { parts: { ...bare.parts }, springs: { rearAxle: true, frontAxle: true } };
const withShield: Build = { parts: { ...bare.parts, nose: 'shield' }, springs: {} };
const withCannon: Build = { parts: { ...bare.parts, cabinRoof: 'cannon' }, springs: {} };

/** A long flat test ground with the given robots on it; the car starts at x = 0. */
function flatLevel(robots: RobotPlacement[], chain?: [number, number][]): LevelData {
  return {
    id: 'green-hills',
    chains: [{ id: 'main', points: chain ?? [[-60, 10], [-60, 0], [300, 0], [300, 10]] }],
    strokes: [],
    earth: [],
    caves: [],
    rocks: [],
    chests: [], caches: [],
    checkpoints: [{ id: 'start', x: 0, y: 0 }],
    robots,
    gate: { x: 290, y: 0 },
    trees: [],
    walls: [],
    bounds: { left: -60, right: 300, bottom: -20 },
  };
}

function one(kind: RobotPlacement['kind'], x: number, y = 0.5): RobotPlacement[] {
  return [{ id: kind, kind, x, y }];
}

type Controller = RunControls | ((r: ExploreRun, t: number) => RunControls);

function controlsAt(controls: Controller, r: ExploreRun, t: number): RunControls {
  return typeof controls === 'function' ? controls(r, t) : controls;
}

/** Runs for `seconds`, collecting events. Controls can depend on the run. */
function play(r: ExploreRun, seconds: number, controls: Controller = NO_CONTROLS): ExploreEvent[] {
  const events: ExploreEvent[] = [];
  for (let t = 0; t < seconds; t += STEP) events.push(...r.step(controlsAt(controls, r, t), STEP));
  return events;
}

/** The same, with the time of each event, in seconds from the start. */
function timeline(r: ExploreRun, seconds: number, controls: Controller = NO_CONTROLS): { t: number; e: ExploreEvent }[] {
  const out: { t: number; e: ExploreEvent }[] = [];
  for (let t = 0; t < seconds; t += STEP) for (const e of r.step(controlsAt(controls, r, t), STEP)) out.push({ t, e });
  return out;
}

function runOn(level: LevelData, build: Build = bare): ExploreRun {
  return new ExploreRun(build, level, defaultTuning(), 'me');
}

const robot = (r: ExploreRun, id: string) => r.robots.robots.find((x) => x.id === id)!;
const hurts = (events: ExploreEvent[]) => events.filter((e) => e.type === 'hurt');
const destroyed = (events: ExploreEvent[]) => events.some((e) => e.type === 'robotDestroyed');
const right: RunControls = { ...NO_CONTROLS, right: true };

/** Checks every warned attack came at least `minimum` seconds after its warning; returns how many there were. */
function warningsBeforeAttacks(events: { t: number; e: ExploreEvent }[], minimum: number): number {
  let warnedAt = -Infinity;
  let attacks = 0;
  for (const { t, e } of events) {
    if (e.type === 'robotWarning') warnedAt = t;
    if (e.type === 'robotAttacked' && e.attack !== 'bite') {
      attacks++;
      expect(t - warnedAt).toBeGreaterThanOrEqual(minimum - 0.02);
    }
  }
  return attacks;
}

describe('tough robots (Stage 33b)', () => {
  it('no robot is ever destroyed by a single shell', () => {
    for (const kind of Object.keys(ROBOTS) as RobotPlacement['kind'][]) {
      expect(ROBOTS[kind].health, kind).toBeGreaterThan(SHELL_DAMAGE_ON_ROBOTS);
    }
  });

  it('the drill grinds a robot down over time: it never smashes one in a single touch', () => {
    const r = runOn(flatLevel(one('blockhead', 4)), withDrill);
    let firstHurt = Infinity;
    let gone = Infinity;
    for (let t = 0; t < 15 && gone === Infinity; t += STEP) {
      const events = r.step(right, STEP);
      if (firstHurt === Infinity && robot(r, 'blockhead').health < ROBOTS.blockhead.health) firstHurt = t;
      if (destroyed(events)) gone = t;
    }
    expect(gone).toBeLessThan(Infinity);
    // Grinding through a Blockhead takes about its health over the drill's rate.
    expect(gone - firstHurt).toBeGreaterThanOrEqual(ROBOTS.blockhead.health / DRILL_DPS_ON_ROBOTS - 0.5);
  });

  it('touching a big robot hurts, but only once each re-arm', () => {
    const r = runOn(flatLevel(one('blockhead', 4)), bare);
    const rams = timeline(r, 6, right).filter(({ e }) => e.type === 'robotAttacked' && e.attack === 'bump');
    expect(rams.length).toBeGreaterThanOrEqual(2);
    for (let i = 1; i < rams.length; i++) expect(rams[i]!.t - rams[i - 1]!.t).toBeGreaterThanOrEqual(RAM.rearm - 0.01);
  });
});

describe('placing robots in Green Hills', () => {
  it('has the guide’s small and medium robots, with Snapjaw last before the gate', () => {
    const kinds = new Set(GREEN_HILLS.robots.map((r) => r.kind));
    expect([...kinds].sort()).toEqual(['blockhead', 'boingo', 'buzzbolt', 'rumbleball', 'snapjaw', 'zipbug']);
    const snapjaw = GREEN_HILLS.robots.find((r) => r.kind === 'snapjaw')!;
    expect(snapjaw.x + SNAPJAW.halfWidth).toBeLessThan(GREEN_HILLS.gate!.x);
    expect(Math.max(...GREEN_HILLS.robots.map((r) => r.x))).toBe(snapjaw.x);
  });

  it('keeps every robot out of reach of every checkpoint, so nobody respawns into a fight', () => {
    for (const placement of GREEN_HILLS.robots) {
      for (const checkpoint of GREEN_HILLS.checkpoints) {
        if (Math.abs(placement.y - checkpoint.y) >= 4) continue;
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

describe('Zipbug', () => {
  it('sleeps until a car comes close', () => {
    const r = runOn(flatLevel(one('zipbug', 30)));
    play(r, 1);
    expect(robot(r, 'zipbug').state).toBe('asleep');
  });

  it('a car driving at it squashes it, but takes a bite doing it', () => {
    const r = runOn(flatLevel(one('zipbug', 12)), starterFull);
    const events = play(r, 4, right);
    expect(events.some((e) => e.type === 'robotAttacked' && e.attack === 'squash')).toBe(true);
    expect(destroyed(events)).toBe(true);
    expect(hurts(events)).toHaveLength(1);
  });

  it('bites a car that’s standing still, at most once a second', () => {
    const r = runOn(flatLevel(one('zipbug', 6)));
    const bites = timeline(r, 5).filter(({ e }) => e.type === 'robotAttacked' && e.attack === 'bite');
    expect(bites.length).toBeGreaterThanOrEqual(2);
    for (let i = 1; i < bites.length; i++) expect(bites[i]!.t - bites[i - 1]!.t).toBeGreaterThanOrEqual(ZIPBUG.cooldown - 0.01);
    expect(r.health.value).toBeLessThan(MAX_HEALTH);
  });

  it('takes a few shells: one is never enough', () => {
    const r = runOn(flatLevel(one('zipbug', 10)), withCannon);
    const events = play(r, 5, { ...NO_CONTROLS, fire: true });
    expect(destroyed(events)).toBe(true);
    expect(events.filter((e) => e.type === 'shellHit').length).toBeGreaterThanOrEqual(ROBOTS.zipbug.health / SHELL_DAMAGE_ON_ROBOTS);
  });

  it("won't follow a car off a cliff", () => {
    const level = flatLevel(one('zipbug', 9), [[-60, 10], [-60, -5], [4, -5], [4, 0], [300, 0], [300, 10]]);
    level.checkpoints = [{ id: 'start', x: -6, y: -5 }];
    const r = runOn(level);
    play(r, 4);
    expect(robot(r, 'zipbug').x).toBeGreaterThan(4);
  });
});

describe('Buzzbolt', () => {
  it('glows for at least 0.8 s before every burst', () => {
    const r = runOn(flatLevel(one('buzzbolt', 9)));
    expect(warningsBeforeAttacks(timeline(r, 8), BUZZBOLT.warning)).toBeGreaterThanOrEqual(2);
  });

  it('fires a burst of quick shots, and most of them land on a car standing still', () => {
    const r = runOn(flatLevel(one('buzzbolt', 6)));
    const events = timeline(r, 6);
    const burstAt = events.find(({ e }) => e.type === 'robotAttacked' && e.attack === 'burst')!.t;
    const firstBurst = events.filter(({ t, e }) => e.type === 'hurt' && t >= burstAt && t < burstAt + 1);
    expect(firstBurst.length).toBeGreaterThanOrEqual(BUZZBOLT.shots - 1);
    for (const { e } of firstBurst) expect(e).toMatchObject({ amount: BUZZBOLT.shotDamage });
  });

  it('leads a moving car, so driving along doesn’t dodge the shots', () => {
    const r = runOn(flatLevel(one('buzzbolt', 9)));
    const events = play(r, 8, (run) => ({ ...NO_CONTROLS, right: run.car.pose().x < 60 }));
    expect(hurts(events).length).toBeGreaterThanOrEqual(BUZZBOLT.shots);
  });

  it('its shots stop at the ground', () => {
    const r = runOn(flatLevel([]));
    r.step(NO_CONTROLS, STEP);
    r.robots.bullets.push(makeBullet({ from: { x: 20, y: 3 }, at: { x: 22, y: -5 }, speed: 14, damage: 4, robotId: 'test' }));
    play(r, 0.5);
    expect(r.robots.bullets).toHaveLength(0);
  });

  it('a shield stops its shots from the front, but not from behind', () => {
    const shot = (r: ExploreRun, dx: number) => {
      const { x, y } = r.car.pose();
      r.robots.bullets.push(makeBullet({ from: { x: x + dx, y: y + 2.5 }, at: { x, y }, speed: 14, damage: 4, robotId: 'test' }));
      return hurts(play(r, 0.4)).filter((e) => e.type === 'hurt' && e.amount > 0);
    };
    const shielded = runOn(flatLevel([]), withShield);
    shielded.step(NO_CONTROLS, STEP);
    expect(shot(shielded, 1)).toHaveLength(0);
    expect(shot(shielded, -1)).toHaveLength(1);
    const plain = runOn(flatLevel([]));
    plain.step(NO_CONTROLS, STEP);
    expect(shot(plain, 1)).toHaveLength(1);
  });

  it('follows the car, a long way from home', () => {
    const r = runOn(flatLevel(one('buzzbolt', 9)));
    play(r, 6, (run) => ({ ...NO_CONTROLS, right: run.car.pose().x < 30 }));
    expect(robot(r, 'buzzbolt').x).toBeGreaterThan(25);
    expect(robot(r, 'buzzbolt').state).not.toBe('asleep');
  });

  it('a cannon brings it down, given time', () => {
    const r = runOn(flatLevel(one('buzzbolt', 9)), withCannon);
    expect(destroyed(play(r, 12, { ...NO_CONTROLS, fire: true }))).toBe(true);
  });

  it('hopping into it knocks it out of the sky', () => {
    const r = runOn(flatLevel(one('buzzbolt', 6)), withSpring);
    const events = play(r, 5, (run) => ({ ...NO_CONTROLS, hop: Math.abs(robot(run, 'buzzbolt').x - run.car.pose().x) < 1 }));
    expect(destroyed(events)).toBe(true);
  });
});

describe('Boingo', () => {
  it('crouches for at least 0.8 s, then lands on a car that stays put', () => {
    const r = runOn(flatLevel(one('boingo', 5)));
    const events = timeline(r, 4);
    expect(warningsBeforeAttacks(events, BOINGO.warning)).toBeGreaterThanOrEqual(1);
    expect(hurts(events.map(({ e }) => e)).some((e) => e.type === 'hurt' && e.amount === BOINGO.damage)).toBe(true);
  });

  it('can’t be hurt in the air, but takes damage when it lands, dizzy and glowing red', () => {
    const r = runOn(flatLevel(one('boingo', 30)));
    const boingo = robot(r, 'boingo');
    boingo.state = 'busy';
    boingo.fromX = 30;
    boingo.toX = 30;
    play(r, 0.5);
    expect(boingo.lift).toBeGreaterThan(1);
    r.robots.hit('boingo', 10);
    expect(boingo.health).toBe(ROBOTS.boingo.health);
    play(r, 0.7);
    expect(boingo.lift).toBe(0);
    expect(boingo.open).toBeGreaterThan(0);
    r.robots.hit('boingo', 10);
    expect(boingo.health).toBe(ROBOTS.boingo.health - 10);
  });

  it('driving on under it dodges the squash', () => {
    const r = runOn(flatLevel(one('boingo', 7)), starterFull);
    const events = timeline(r, 3, (run) => ({ ...NO_CONTROLS, right: robot(run, 'boingo').state !== 'asleep' }));
    const squash = events.find(({ e }) => e.type === 'robotAttacked' && e.attack === 'squash');
    expect(squash).toBeDefined();
    // Nothing hurts as it lands (it may bump the car later, hopping after it).
    expect(events.some(({ t, e }) => e.type === 'hurt' && Math.abs(t - squash!.t) < 0.02)).toBe(false);
  });
});

describe('Rumbleball', () => {
  it('spins up for at least 0.8 s, then rams a car in its way', () => {
    const r = runOn(flatLevel(one('rumbleball', 8)));
    const events = timeline(r, 4);
    expect(warningsBeforeAttacks(events, 0.8)).toBeGreaterThanOrEqual(1);
    expect(hurts(events.map(({ e }) => e))[0]).toMatchObject({ amount: RUMBLEBALL.damage });
  });

  it('shells bounce off while it rolls', () => {
    const r = runOn(flatLevel(one('rumbleball', 30)));
    const ball = robot(r, 'rumbleball');
    ball.state = 'busy';
    r.robots.hit('rumbleball', 10);
    expect(ball.health).toBe(ROBOTS.rumbleball.health);
  });

  it('hopped over, it crashes into the wall behind: half its health gone, stunned, double damage', () => {
    // A wall 4 m behind the car, which hops as the ball comes (a hop takes
    // about 0.4 s to rise, so it goes when the ball is still 7 m away).
    const level = flatLevel(one('rumbleball', 8), [[-60, 10], [-4, 10], [-4, 0], [300, 0], [300, 10]]);
    const r = runOn(level, withSpring);
    const ball = robot(r, 'rumbleball');
    const events = play(r, 3, (run) => ({ ...NO_CONTROLS, hop: ball.state === 'busy' && Math.abs(ball.x - run.car.pose().x) < 7 }));
    expect(events.some((e) => e.type === 'robotStunned')).toBe(true);
    expect(hurts(events)).toHaveLength(0);
    expect(ball.health).toBe(ROBOTS.rumbleball.health - RUMBLEBALL.wallDamage);
    expect(ball.state).toBe('stunned');
    r.robots.hit('rumbleball', 10);
    expect(ball.health).toBe(ROBOTS.rumbleball.health - RUMBLEBALL.wallDamage - 20);
  });
});

describe('Blockhead', () => {
  it('its launcher glows for at least 0.8 s before each salvo', () => {
    const r = runOn(flatLevel(one('blockhead', 10)));
    expect(warningsBeforeAttacks(timeline(r, 8), BLOCKHEAD.warning)).toBeGreaterThanOrEqual(2);
  });

  it('its shield stops shells from the front, but not from above, and not while it peeks', () => {
    const r = runOn(flatLevel(one('blockhead', 30)));
    const head = robot(r, 'blockhead');
    head.state = 'awake';
    const events = r.robots.hit('blockhead', 10, { vx: 20, vy: 0, x: 29, y: 1 });
    expect(events.some((e) => e.type === 'robotBlocked')).toBe(true);
    expect(head.health).toBe(ROBOTS.blockhead.health);
    r.robots.hit('blockhead', 10, { vx: 12, vy: -12, x: 29, y: 2 });
    expect(head.health).toBe(ROBOTS.blockhead.health - 10);
    head.open = 0.5;
    r.robots.hit('blockhead', 10, { vx: 20, vy: 0, x: 29, y: 1 });
    expect(head.health).toBe(ROBOTS.blockhead.health - 20);
  });

  it('a cannon fired at it wins, through the gaps after each salvo', () => {
    const r = runOn(flatLevel(one('blockhead', 11)), starterFull);
    expect(destroyed(play(r, 90, { ...NO_CONTROLS, fire: true }))).toBe(true);
  });

  it('the drill goes straight through the shield', () => {
    const r = runOn(flatLevel(one('blockhead', 9)), withDrill);
    expect(destroyed(play(r, 15, right))).toBe(true);
  });
});

describe('homing rockets', () => {
  /** A rocket heading right, `behind` metres behind the car and a little above it. */
  function rocketBehind(r: ExploreRun, behind: number): void {
    const { x, y } = r.car.pose();
    r.robots.rockets.push(launchRocket('test-rocket', { x: x - behind, y: y + 1 }, 0, 'test', 'me'));
  }

  const rocketHurts = (events: ExploreEvent[]) => hurts(events).filter((e) => e.type === 'hurt' && e.amount > 0);

  it('turns towards its target, no faster than its turn rate', () => {
    const rocket = launchRocket('r', { x: 0, y: 0 }, 0, 'test', 'me');
    steerRocket(rocket, { x: 0, y: 10 }, 0.1);
    const heading = Math.atan2(rocket.vy, rocket.vx);
    expect(heading).toBeCloseTo(ROCKET.turnRate * 0.1, 5);
    expect(Math.hypot(rocket.vx, rocket.vy)).toBeCloseTo(ROCKET.speed, 5);
  });

  it('a Blockhead fires two, and they chase down a car driving away', () => {
    const r = runOn(flatLevel(one('blockhead', 12)));
    const events = play(r, 6, (run) => ({ ...NO_CONTROLS, right: run.car.pose().x > 2 && run.car.pose().x < 40 }));
    const salvo = events.filter((e) => e.type === 'robotAttacked' && e.attack === 'salvo');
    expect(salvo.length).toBeGreaterThanOrEqual(1);
    expect(events.filter((e) => e.type === 'rocketExploded').length).toBeGreaterThanOrEqual(2);
    expect(rocketHurts(events).length).toBeGreaterThanOrEqual(1);
  });

  it('curves after a car driving at full speed and catches it', () => {
    const r = runOn(flatLevel([]), bare);
    play(r, 4, right);
    rocketBehind(r, 6);
    const events = play(r, 3, right);
    expect(rocketHurts(events)).toHaveLength(1);
  });

  it('boosting away outruns it, and it burns out', () => {
    const r = runOn(flatLevel([]), starterFull);
    play(r, 4, right);
    rocketBehind(r, 6);
    const events = play(r, ROCKET.lifeSeconds + 0.5, (_run, t) => ({ ...right, boost: t < 0.1 }));
    expect(rocketHurts(events)).toHaveLength(0);
    expect(events.some((e) => e.type === 'rocketExploded' && !e.shotDown)).toBe(true);
    expect(r.robots.rockets).toHaveLength(0);
  });

  it('the cannon shoots rockets down before they arrive', () => {
    const r = runOn(flatLevel(one('blockhead', 16)), starterFull);
    const events = play(r, 10, { ...NO_CONTROLS, fire: true });
    expect(events.some((e) => e.type === 'rocketExploded' && e.shotDown)).toBe(true);
  });
});

describe('Snapjaw', () => {
  it('blocks the road: no car gets past while it stands', () => {
    const r = runOn(flatLevel(one('snapjaw', 15)));
    play(r, 20, right);
    expect(r.car.pose().x).toBeLessThan(15);
  });

  it('opens its claws for at least 1 s, then grabs and shakes a car in reach', () => {
    const r = runOn(flatLevel(one('snapjaw', 6)));
    const events = timeline(r, 4, right);
    expect(warningsBeforeAttacks(events, SNAPJAW.warning)).toBeGreaterThanOrEqual(1);
    expect(events.some(({ e }) => e.type === 'robotAttacked' && e.attack === 'grab')).toBe(true);
    expect(hurts(events.map(({ e }) => e)).length).toBeGreaterThan(0);
  });

  it('a car held in its claws can’t drive away', () => {
    const r = runOn(flatLevel(one('snapjaw', 6)));
    let heldAt: number | null = null;
    for (let t = 0; t < 6 && heldAt === null; t += STEP) {
      r.step(right, STEP);
      if (r.robots.holding('me')) heldAt = r.car.pose().x;
    }
    expect(heldAt).not.toBeNull();
    play(r, 0.8, { ...NO_CONTROLS, left: true });
    expect(Math.abs(r.car.pose().x - heldAt!)).toBeLessThan(0.6);
  });

  it('wiggling left and right sets you free in about half a second', () => {
    const r = runOn(flatLevel(one('snapjaw', 6)));
    const wiggle = (run: ExploreRun, t: number): RunControls =>
      !run.robots.holding('me') ? right : Math.floor(t * 10) % 2 === 0 ? { ...NO_CONTROLS, left: true } : right;
    const events = timeline(r, 4, wiggle);
    const grab = events.find(({ e }) => e.type === 'robotAttacked' && e.attack === 'grab')!;
    const letGo = events.find(({ e }) => e.type === 'robotLetGo')!;
    expect(letGo.t - grab.t).toBeLessThan(1);
  });

  it('never holds on longer than 4 s, even if you do nothing', () => {
    const r = runOn(flatLevel(one('snapjaw', 6)));
    const events = timeline(r, 10, right);
    const grab = events.find(({ e }) => e.type === 'robotAttacked' && e.attack === 'grab')!;
    const letGo = events.find(({ e }) => e.type === 'robotLetGo')!;
    expect(letGo.t - grab.t).toBeLessThanOrEqual(SNAPJAW.maxHoldSeconds + 0.05);
  });

  it('the drill destroys it, and then the road is open', () => {
    const r = runOn(flatLevel(one('snapjaw', 12)), withDrill);
    const events = play(r, 30, right);
    expect(destroyed(events)).toBe(true);
    expect(r.car.pose().x).toBeGreaterThan(15);
  });
});

describe('after a robot is destroyed', () => {
  it('a health pickup as often as its kind says (always for Snapjaw)', () => {
    expect(ROBOTS.snapjaw.dropChance).toBe(1);
    const r = runOn(flatLevel(one('snapjaw', 30)));
    const events = r.robots.hit('snapjaw', ROBOTS.snapjaw.health);
    expect(events.at(-1)).toMatchObject({ type: 'robotDestroyed', drop: true });
    expect(r.robots.pickups).toHaveLength(1);
  });

  it('decides drops the same way every time', () => {
    expect(chanceRoll('zipbug-1')).toBe(chanceRoll('zipbug-1'));
    expect(chanceRoll('a')).not.toBe(chanceRoll('b'));
  });

  it('driving over a pickup heals 25', () => {
    const r = runOn(flatLevel(one('snapjaw', 7)));
    r.robots.hit('snapjaw', ROBOTS.snapjaw.health);
    r.health.hurt(40);
    const events = play(r, 4, right);
    expect(events.some((e) => e.type === 'pickupTaken')).toBe(true);
    expect(r.health.value).toBeGreaterThanOrEqual(MAX_HEALTH - 40 + PICKUP_HEAL - 0.01);
  });

  it('stays destroyed after a wreck, and damage on a living robot stays too', () => {
    const r = runOn(flatLevel([...one('snapjaw', 30), { id: 'other', kind: 'blockhead', x: 45, y: 0.5 }]));
    r.robots.hit('snapjaw', ROBOTS.snapjaw.health);
    r.robots.hit('other', 20);
    r.wreck();
    play(r, WRECK_SECONDS + 0.5);
    expect(robot(r, 'snapjaw').state).toBe('destroyed');
    expect(robot(r, 'other').health).toBe(ROBOTS.blockhead.health - 20);
  });

  it('a fresh run (Start again) brings every robot back', () => {
    const r = runOn(GREEN_HILLS);
    for (const placed of r.robots.robots) r.robots.hit(placed.id, 999);
    const again = runOn(GREEN_HILLS);
    expect(again.robots.robots.every((x) => x.state === 'asleep' && x.health === ROBOTS[x.kind].health)).toBe(true);
  });

  it('a robot you’ve driven past keeps coming, and bites when you stop', () => {
    const r = runOn(flatLevel(one('zipbug', -4)));
    const events = play(r, 6, (run) => ({ ...NO_CONTROLS, right: run.car.pose().x < 12 }));
    expect(events.some((e) => e.type === 'robotWoke')).toBe(true);
    expect(hurts(events).length).toBeGreaterThan(0);
  });

  it('the cannon turns round and shoots a robot chasing from behind', () => {
    const r = runOn(flatLevel(one('rumbleball', -6)), starterFull);
    const events = play(r, 40, { ...NO_CONTROLS, fire: true });
    expect(destroyed(events)).toBe(true);
  });

  it('gives up once the car is more than 40 m away', () => {
    const r = runOn(flatLevel(one('blockhead', 10)), starterFull);
    play(r, 1);
    expect(robot(r, 'blockhead').state).not.toBe('asleep');
    // Blockhead creeps; the car races off to the far end.
    play(r, 15, (run) => ({ ...NO_CONTROLS, right: run.car.pose().x < 120 }));
    expect(r.car.pose().x - robot(r, 'blockhead').x).toBeGreaterThan(GIVE_UP_DISTANCE);
    expect(robot(r, 'blockhead').state).toBe('asleep');
  });

  it('after a wreck, robots go home and fall asleep, still hurt', () => {
    const r = runOn(flatLevel([...one('rumbleball', 15), { id: 'bug', kind: 'buzzbolt', x: 20, y: 0.5 }]), starterFull);
    play(r, 3, (run) => ({ ...NO_CONTROLS, right: run.car.pose().x < 30 }));
    r.robots.hit('rumbleball', 20);
    expect(robot(r, 'rumbleball').state).not.toBe('asleep');
    r.wreck();
    play(r, WRECK_SECONDS + 0.2);
    for (const id of ['rumbleball', 'bug']) {
      const home = id === 'bug' ? 20 : 15;
      // Back home and asleep, unless the respawned car is already close
      // enough to wake it again.
      expect(robot(r, id).x).toBeCloseTo(home, 0);
    }
    expect(robot(r, 'rumbleball').health).toBe(ROBOTS.rumbleball.health - 20);
    expect(r.robots.rockets).toHaveLength(0);
  });
});

describe('fighting through Green Hills', () => {
  /** Holds right and Fire, boosts on every ramp: a simple player who never wiggles. */
  function botControls(run: ExploreRun): RunControls {
    const { x } = run.car.pose();
    return { ...NO_CONTROLS, right: true, fire: true, boost: HILLS.gaps.some((gap) => x > gap.rampStart + 1 && x < gap.lip) };
  }

  // Since Stage 33b a wreck or two on the way is expected: see balance.test.ts.
  it('the starter build fights its way from the start to the gate, and beats Snapjaw', () => {
    const r = runOn(GREEN_HILLS, starterFull);
    const events: ExploreEvent[] = [];
    for (let t = 0; t < FENCED.seconds && !r.finished; t += STEP) {
      if (r.stuck) r.backToCheckpoint();
      events.push(...r.step(fighter(r), STEP));
    }
    expect(events.filter((e) => e.type === 'robotDestroyed').map((e) => (e.type === 'robotDestroyed' ? e.id : ''))).toContain('snapjaw-gate');
    expect(r.car.pose().x).toBeGreaterThan(GREEN_HILLS.gate!.x - 2);
    // Reaching the gate finishes the level, once.
    expect(events.filter((e) => e.type === 'levelFinished')).toHaveLength(1);
    expect(r.finished).toBe(true);
  }, 60_000);

  it('a car with no cannon and no drill cannot get past Snapjaw, so never finishes', () => {
    const r = runOn(GREEN_HILLS, bare);
    const events = play(r, 200, botControls);
    expect(events.some((e) => e.type === 'levelFinished')).toBe(false);
    expect(r.car.pose().x).toBeLessThan(GREEN_HILLS.robots.find((x) => x.kind === 'snapjaw')!.x);
  });
});

describe('a Boingo leaping up a long hill at a helicopter', () => {
  it('lands on the hill, not inside it, where nobody could reach it', () => {
    const slope = flatLevel(one('boingo', 40, 0), [[-100, 20], [-100, 0], [40, 0], [80, 18], [400, 18], [400, 30]]);
    const run = new ExploreRun(bare, slope, defaultTuning(), 'me');
    const robot = run.robots.robots[0]!;
    // Half a leap ahead of a fast helicopter, this is how far it can go.
    Object.assign(robot, { state: 'busy', timer: 0, fromX: 40, toX: 66, leapHeight: 5, leapHit: true });
    for (let t = 0; t < 2; t += STEP) run.step(NO_CONTROLS, STEP);
    expect(robot.x).toBeGreaterThan(60);
    expect(robot.y).toBeCloseTo(groundBelow(run.world, robot.x, 60, 100)!, 1);
  });
});
