/**
 * The laser cannon and the rocket launcher (Stages 102, 103): what they hit,
 * what stops them, and what another player's screen sees of them.
 */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { LevelBuilder } from '../../shared/level/builder.ts';
import { CLANKOSAURUS_ARENA } from '../../shared/level/clankosaurus.ts';
import { climb } from '../../shared/level/sections/hills.ts';
import { floor, marbleRun } from '../../shared/level/sections/playroom.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { PARTS, type GunId } from '../../shared/parts.ts';
import { canFit, switchBody } from '../../shared/rules/build.ts';
import { BOSS, SHIELD_ID } from '../../shared/sim/boss/index.ts';
import { ExploreRun, type ExploreEvent } from '../../shared/sim/exploreRun.ts';
import { LASER, rechargeSeconds, shine } from '../../shared/sim/laser.ts';
import { LAUNCHER, flyMissile, type Burst, type Missile } from '../../shared/sim/launcher.ts';
import { addGround, createPhysicsWorld } from '../../shared/sim/physicsWorld.ts';
import { ROBOTS } from '../../shared/sim/robots/index.ts';
import type { Target } from '../../shared/sim/turrets.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { Pair } from '../support/pair.ts';
import { QUIET_HILLS, bare } from '../support/physicsHarness.ts';
import { STEP, play } from '../support/play.ts';

const FIRE = { ...NO_CONTROLS, fire: true };
const armed = (gun: GunId): Build => ({ parts: { ...bare.parts, middle: 'cabin', bonnet: gun }, springs: {} });
const BODIES = ['car', 'helicopter', 'walker'] as const;
const WEAPONS = ['laser', 'launcher'] as const;
const MOST_DAMAGE_PER_HIT = 100;

const of = <T extends ExploreEvent['type']>(events: ExploreEvent[], type: T) => events.filter((e): e is Extract<ExploreEvent, { type: T }> => e.type === type);
const seen = (type: ExploreEvent['type']) => (events: ExploreEvent[]) => events.some((e) => e.type === type);
const target = (id: string, x: number, y: number, more: Partial<Target> = {}): Target => ({ id, x, y, radius: 0.6, shellDamage: 10, ...more });

/** Flat ground with walls at both ends, and robots where they're put. */
function flat(robots: LevelData['robots'] = [], more: Partial<LevelData> = {}): LevelData {
  return {
    ...QUIET_HILLS,
    chains: [{ id: 'main', points: [[-100, 20], [-100, 0], [200, 0], [200, 20]] }],
    strokes: [], earth: [], rocks: [], chests: [], caches: [], trees: [], fights: undefined, gate: null,
    checkpoints: [{ id: 'start', x: 0, y: 0 }],
    bounds: { left: -100, right: 200, bottom: -20 },
    robots,
    ...more,
  };
}

const newRun = (build: Build, level = flat()) => new ExploreRun(build, level, defaultTuning(), 'me');

/** Fires until something tells, at a target 14 m off. */
function shootAt(gun: GunId, body: (typeof BODIES)[number], until: ExploreEvent['type']) {
  const run = newRun(switchBody(armed(gun), body));
  run.practiceTargets = [target('tin', 14, 1.2)];
  return play(run, () => FIRE, 10, seen(until)).events;
}

describe('where they go', () => {
  it('is wherever a cannon goes, on every body', () => {
    for (const weapon of WEAPONS) {
      expect(PARTS[weapon].source).toBe('built');
      for (const body of BODIES) {
        for (const mount of ['rearDeck', 'middle', 'bonnet', 'cabinRoof', 'nose', 'back', 'rearAxle', 'rotor'] as const) {
          const build = switchBody({ ...bare, parts: { ...bare.parts, middle: 'cabin' } }, body);
          expect(canFit(weapon, mount, build), `${weapon} on ${body} ${mount}`).toBe(canFit('cannon', mount, build));
        }
      }
    }
  });

  it('gives an aim for every gun, in the order they are drawn', () => {
    const run = newRun({ parts: { middle: 'cabin', rearDeck: 'laser', bonnet: 'cannon', cabinRoof: 'launcher', rearAxle: 'wheel', frontAxle: 'wheel' }, springs: {} });
    expect(run.guns.aims).toHaveLength(3);
    const { events } = play(run, () => FIRE, 1);
    // One button fires them all.
    for (const type of ['fired', 'beamFired', 'rocketLaunched'] as const) expect(of(events, type).length, type).toBeGreaterThan(0);
  });
});

describe('the laser', () => {
  const world = createPhysicsWorld(defaultTuning());
  addGround(world, [[-10, 0], [15, 0], [15, 5], [60, 5]]);
  const from = { power: 1, x: 0, y: 1, angle: 0 };
  const never = () => false;

  it.each(BODIES)('hits at once from a %s, further off than any shell gets in that time', (body) => {
    const events = shootAt('laser', body, 'beamFired');
    const [beam] = of(events, 'beamFired');
    expect(beam!.hits).toMatchObject([{ targetId: 'tin', damage: 10 * LASER.shells }]);
  });

  it('goes through everyone in line, nearest first, harder on the first', () => {
    const { beam, hits } = shine(from, world, [target('far', 12, 1), target('near', 5, 1.3), target('above', 8, 4)], never);
    expect(hits.map((h) => [h.target.id, h.shells])).toEqual([['near', LASER.shells], ['far', LASER.shellsBeyond]]);
    expect(beam.toX).toBeCloseTo(15, 1);
  });

  it('stops at the ground, and at its own reach', () => {
    expect(shine(from, world, [target('behind-the-wall', 18, 1)], never).hits).toEqual([]);
    const over = shine({ ...from, y: 7 }, world, [target('too-far', LASER.rangeM + 2, 7)], never);
    expect(over.hits).toEqual([]);
    expect(over.beam.toX).toBeCloseTo(LASER.rangeM);
  });

  it("goes no further than a shield, which is where it's seen to stop", () => {
    const { beam, hits } = shine(from, world, [target('shield', 6, 1), target('behind', 10, 1)], ({ id }) => id === 'shield');
    expect(hits.map((h) => h.target.id)).toEqual(['shield']);
    expect(beam.toX).toBeCloseTo(5.4, 1);
  });

  it('burns up a robot rocket in passing, with all its strength left', () => {
    const { hits } = shine(from, world, [target('rocket', 3, 1, { urgent: true }), target('robot', 8, 1)], never);
    expect(hits.at(-1)).toMatchObject({ target: { id: 'robot' }, shells: LASER.shells });
  });

  it('recharges slower for every other gun on board', () => {
    const count = (parts: Build['parts']) => of(play(newRun({ parts: { ...armed('laser').parts, ...parts }, springs: {} }), () => FIRE, 12).events, 'beamFired').length;
    const [alone, withCannon, two] = [count({}), count({ rearDeck: 'cannon' }), count({ rearDeck: 'laser' })];
    expect(rechargeSeconds(1)).toBe(LASER.reload);
    expect(withCannon).toBeLessThan(alone);
    // Two still beat one, but not by twice.
    expect(two).toBeGreaterThan(alone);
    expect(two).toBeLessThan(alone * 1.7);
  });

  it("doesn't get past Blockhead's shield, nor to who's behind it", () => {
    const run = newRun(armed('laser'), flat([{ id: 'head', kind: 'blockhead', x: 12, y: 0 }]));
    const [beam] = of(play(run, () => FIRE, 8, seen('beamFired')).events, 'beamFired');
    expect(beam!.hits.map((h) => h.targetId)).toEqual(['head']);
    expect(run.robots.robots[0]!.health).toBe(ROBOTS.blockhead.health);
  });
});

describe('the launcher', () => {
  const world = createPhysicsWorld(defaultTuning());
  addGround(world, [[-10, 0], [60, 0]]);
  const rocket = (at: Partial<Missile> = {}): Missile => ({ x: 0, y: 1, vx: LAUNCHER.speed, vy: 0, age: 0, target: 'a', ...at });

  function fly(missile: Missile, targets: Target[], in_ = world): Burst {
    for (let t = 0; t < 10; t += STEP) {
      const burst = flyMissile(missile, STEP, in_, targets);
      if (burst) return burst;
    }
    throw new Error('never burst');
  }

  it.each(BODIES)('launches from a %s and gets there', (body) => {
    const events = shootAt('launcher', body, 'rocketBurst');
    expect(of(events, 'rocketLaunched')[0]).toMatchObject({ target: 'tin' });
    expect(of(events, 'rocketBurst')[0]).toMatchObject({ armed: true, hits: [{ targetId: 'tin', damage: 10 * LAUNCHER.shells }] });
  });

  it('steers after a target that is off to one side', () => {
    expect(fly(rocket(), [target('a', 16, 6)]).hits.map((h) => h.target.id)).toContain('a');
  });

  it('goes after another when its own is gone', () => {
    expect(fly(rocket({ target: 'gone' }), [target('b', 12, 3)]).hits.map((h) => h.target.id)).toContain('b');
  });

  it('hurts a whole pack: most what it hit, less those around it, nothing further off', () => {
    const { hits } = fly(rocket(), [target('a', 10, 1), target('b', 12, 1), target('c', 10, 2.8), target('far', 10 + LAUNCHER.blastM + 2, 1)]);
    expect(Object.fromEntries(hits.map((h) => [h.target.id, h.shells]))).toEqual({ a: LAUNCHER.shells, b: LAUNCHER.blastShells, c: LAUNCHER.blastShells });
  });

  it('only thumps what is closer than it takes to arm', () => {
    const burst = fly(rocket(), [target('a', 3, 1), target('b', 4, 1)]);
    expect(burst).toMatchObject({ armed: false, hits: [{ target: { id: 'a' }, shells: LAUNCHER.thumpShells }] });
  });

  it("doesn't blast through the ground", () => {
    const walled = createPhysicsWorld(defaultTuning());
    addGround(walled, [[-10, 0], [10, 0], [10, 6], [10.5, 6], [10.5, 0], [60, 0]]);
    expect(fly(rocket({ target: null }), [target('behind', 12, 1)], walled).hits).toEqual([]);
  });

  it('bursts by itself in the end', () => {
    const missile = rocket({ y: 30, target: null });
    expect(fly(missile, []).armed).toBe(true);
    expect(missile.age).toBeCloseTo(LAUNCHER.lifeSeconds, 1);
  });

  it.each(BODIES)('never hurts a player, however close: a %s', (body) => {
    const run = newRun(switchBody(armed('launcher'), body));
    // Just past arming, so the blast reaches back to the vehicle.
    run.practiceTargets = [target('tin', 7, 1.2)];
    const { events } = play(run, () => FIRE, 8);
    expect(of(events, 'rocketBurst').some((e) => e.armed)).toBe(true);
    expect(of(events, 'hurt')).toEqual([]);
    expect(run.health.value).toBe(100);
  });
});

describe.each(WEAPONS)('the %s and everything else a shell works on', (weapon) => {
  const mounted = armed(weapon);

  it('breaks a rolling log', () => {
    const b = new LevelBuilder('whispering-woods', -12, 0, 'grass');
    b.road([[30, 0]]).flag('start', 0);
    const up = climb(b, { height: 5, top: 30 });
    b.log({ trigger: 24, from: up.topStart + 3, to: 14 });
    b.finish(6);
    const run = newRun(mounted, b.build());
    run.car.placeAt({ x: 25, y: 1 });
    const { events } = play(run, () => FIRE, 12, () => run.hazards.logs[0]!.state === 'gone');
    expect(run.hazards.logs[0]!.state).toBe('gone');
    expect(of(events, 'hurt')).toEqual([]);
  });

  it('knocks up a signal', () => {
    const run = newRun(mounted, flat([], { signals: [{ id: 'arm', x: 14, y: 0, up: 1, down: 20 }] }));
    expect(play(run, () => FIRE, 8, seen('signalKnocked')).events.some((e) => e.type === 'signalKnocked')).toBe(true);
  });

  it('sends a marble back, and turns a switch', () => {
    const told = (withSwitch: boolean) => {
      const b = new LevelBuilder('giants-playroom', -30, 0, 'rock');
      floor(b, 180);
      b.flag('start', 0);
      marbleRun(b, { id: 'run', at: 60, trigger: 20, until: 100, every: 30, leftEnd: 12, rightEnd: 90, withSwitch });
      b.finish(6);
      const run = newRun(mounted, b.build());
      run.car.placeAt({ x: 35, y: 1 });
      return play(run, () => FIRE, 12).events.map((e) => e.type);
    };
    expect(told(false)).toContain('marbleTurned');
    expect(told(true)).toContain('marbleSwitched');
  });

  it("wears down the boss's shield, within what one hit may do", () => {
    const run = newRun(mounted, CLANKOSAURUS_ARENA);
    run.car.placeAt({ x: 5, y: 1 });
    const { events } = play(run, () => FIRE, 15);
    const hits = events.flatMap((e) => (e.type === 'beamFired' || e.type === 'rocketBurst' ? e.hits : []));
    const onShield = hits.filter((h) => h.targetId === SHIELD_ID);
    expect(onShield.length).toBeGreaterThan(0);
    for (const { damage } of onShield) expect(damage).toBeLessThanOrEqual(BOSS.shieldHealth);
    for (const { damage } of hits) expect(damage).toBeLessThanOrEqual(MOST_DAMAGE_PER_HIT);
  });
});

describe.each(WEAPONS)('a %s with another player', (weapon) => {
  const level = flat([{ id: 'jaw', kind: 'snapjaw', x: 40, y: 0.5 }]);

  it('counts on whichever device runs the robots, and once', () => {
    const pair = new Pair(level, [0, 0], [bare, armed(weapon)]);
    pair.two.run.car.placeAt({ x: 28, y: 1 });
    pair.two.play = () => FIRE;
    pair.play(6);
    const done = pair.two.sentHits.filter((h) => h.id === 'jaw').reduce((sum, h) => sum + h.damage, 0);
    expect(done).toBeGreaterThan(0);
    const { health, maxHealth } = pair.one.robot('jaw');
    // Counted twice, it would have lost at least double. (Snapjaw takes a bit more than is sent with its mouth open.)
    expect(maxHealth - health).toBeLessThan(done * 1.9);
    expect(pair.two.robot('jaw').health).toBeCloseTo(health, 0);
    expect(health).toBeLessThan(maxHealth);
  });

  it('is seen on the other screen, and does nothing there but knock up signals', () => {
    const run = newRun(bare, flat([{ id: 'zip', kind: 'zipbug', x: 14, y: 0 }], { signals: [{ id: 'arm', x: 20, y: 0, up: 1, down: 20 }] }));
    play(run, () => NO_CONTROLS, 1.2);
    const arm = run.targets().find((t) => t.id === 'arm')!;
    const zip = run.robots.robots[0]!;
    const before = zip.health;
    if (weapon === 'laser') run.addPartnerFire({ beams: [{ x: 10, y: arm.y, toX: 25, toY: arm.y }, { x: zip.x - 2, y: zip.y, toX: zip.x + 2, toY: zip.y }] });
    else run.addPartnerFire({ rockets: [{ x: 12, y: arm.y, vx: LAUNCHER.speed, vy: 0, target: 'arm' }] });
    const events = [...run.step(NO_CONTROLS, STEP)];
    if (weapon === 'launcher') expect(run.rocketsInSight()).toHaveLength(1);
    events.push(...play(run, () => NO_CONTROLS, 1).events);
    const shown = events.filter((e) => e.type === 'beamFired' || e.type === 'rocketLaunched' || e.type === 'rocketBurst');
    expect(shown.length).toBe(2);
    for (const event of shown) expect(event).toMatchObject({ friend: true });
    expect(seen('signalKnocked')(events)).toBe(true);
    expect(zip.health).toBe(before);
    expect(run.rocketsInSight()).toEqual([]);
  });
});
