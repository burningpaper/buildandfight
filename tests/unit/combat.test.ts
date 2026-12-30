import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { QUIET_HILLS } from '../support/physicsHarness.ts';
import { switchBody } from '../../shared/rules/build.ts';
import { damageAfterParts } from '../../shared/rules/damage.ts';
import { Cannons, leadAngle, FIRE_INTERVAL_SECONDS, moveShell, segmentHitsCircle } from '../../shared/sim/cannon.ts';
import { pickNearest, AIM_CONE_DEGREES, AIM_RANGE_M, URGENT_RANGE_M, gunMounts, MIN_ELEVATION, pickTarget, turretAngleFor, type Target } from '../../shared/sim/turrets.ts';
import { ExploreRun, WRECK_SECONDS, type ExploreEvent } from '../../shared/sim/exploreRun.ts';
import { Health, MAX_HEALTH } from '../../shared/sim/health.ts';
import { addGround, createPhysicsWorld } from '../../shared/sim/physicsWorld.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { bare, heavyOneEngine, starterFull } from '../support/physicsHarness.ts';
import { STEP } from '../support/play.ts';
import { fly } from '../support/pilots.ts';

const withShield: Build = { parts: { ...bare.parts, nose: 'shield' }, springs: {} };
const withArmour: Build = { parts: { ...bare.parts, nose: 'armour' }, springs: {} };

function target(id: string, x: number, y: number, radius = 0.6): Target {
  return { id, x, y, radius, shellDamage: 10 };
}

/** Runs a car on Green Hills's flat start for `seconds`, collecting events. */
function run(build: Build, seconds: number, fire: boolean, setup?: (r: ExploreRun) => void): { r: ExploreRun; events: ExploreEvent[] } {
  const r = new ExploreRun(build, QUIET_HILLS, defaultTuning(), 'me');
  setup?.(r);
  const events: ExploreEvent[] = [];
  for (let t = 0; t < seconds; t += STEP) events.push(...r.step({ ...NO_CONTROLS, fire }, STEP));
  return { r, events };
}

describe('damage and parts', () => {
  const blow = { amount: 20, shieldBlocks: true, fromFront: true };

  it('armour takes 40% off and the shield 25%', () => {
    expect(damageAfterParts(bare, { ...blow, shieldBlocks: false })).toBe(20);
    expect(damageAfterParts(withArmour, blow)).toBeCloseTo(12);
    expect(damageAfterParts(withShield, { ...blow, shieldBlocks: false })).toBeCloseTo(15);
  });

  it('a shield stops scrap and bolts from the front, but not from behind', () => {
    expect(damageAfterParts(withShield, blow)).toBe(0);
    expect(damageAfterParts(withShield, { ...blow, fromFront: false })).toBeCloseTo(15);
  });
});

describe('health', () => {
  it('never comes back by itself, however long you wait', () => {
    const r = new ExploreRun(starterFull, QUIET_HILLS, defaultTuning(), 'me');
    r.step(NO_CONTROLS, STEP);
    r.hurt({ amount: 50, from: { x: r.car.pose().x + 3, y: r.car.pose().y }, shieldBlocks: false });
    const after = r.health.value;
    for (let t = 0; t < 30; t += STEP) r.step(NO_CONTROLS, STEP);
    expect(r.health.value).toBe(after);
  });

  it('fills up at each new flag', () => {
    const r = new ExploreRun(starterFull, QUIET_HILLS, defaultTuning(), 'me');
    r.step(NO_CONTROLS, STEP);
    r.hurt({ amount: 50, from: { x: r.car.pose().x + 3, y: r.car.pose().y }, shieldBlocks: false });
    const events: ExploreEvent[] = [];
    for (let t = 0; t < 15 && !events.some((e) => e.type === 'checkpoint'); t += STEP) events.push(...r.step({ ...NO_CONTROLS, right: true }, STEP));
    expect(events.some((e) => e.type === 'checkpoint')).toBe(true);
    expect(r.health.value).toBe(MAX_HEALTH);
  });

  it('heals from a pickup, but never past full or back from empty', () => {
    const h = new Health();
    h.hurt(40);
    h.heal(25);
    expect(h.value).toBe(85);
    h.heal(25);
    expect(h.value).toBe(MAX_HEALTH);
    h.hurt(200);
    h.heal(25);
    expect(h.value).toBe(0);
  });

  it('reports when the bar empties, and never goes below zero', () => {
    const h = new Health();
    expect(h.hurt(99)).toBe(false);
    expect(h.hurt(50)).toBe(true);
    expect(h.value).toBe(0);
    expect(h.hurt(10)).toBe(false);
  });
});

describe('auto-aim', () => {
  const from = { x: 0, y: 0 };

  it('picks the nearest target within 35° of straight ahead', () => {
    const near = target('near', 8, 1);
    const far = target('far', 15, 0);
    expect(pickTarget(from, 0, [far, near])?.id).toBe('near');
  });

  it('prefers a target ahead, even when one behind is nearer', () => {
    const ahead = target('ahead', 12, 0);
    const behind = target('behind', -4, 0);
    expect(pickTarget(from, 0, [behind, ahead])?.id).toBe('ahead');
  });

  it('turns round for a target behind, or one steeply above, when there is nothing ahead', () => {
    const steep = (AIM_CONE_DEGREES + 5) * (Math.PI / 180);
    expect(pickTarget(from, 0, [target('up', Math.cos(steep) * 10, Math.sin(steep) * 10)])?.id).toBe('up');
    expect(pickTarget(from, 0, [target('behind', -5, 0)])?.id).toBe('behind');
  });

  it('puts an urgent target (a rocket) first once it gets close, even behind', () => {
    const ahead = target('ahead', 6, 0);
    const rocket = { ...target('rocket', -8, 3), urgent: true };
    expect(pickTarget(from, 0, [ahead, rocket])?.id).toBe('rocket');
    expect(pickTarget(from, 0, [ahead, { ...rocket, x: -URGENT_RANGE_M - 2 }])?.id).toBe('ahead');
  });

  it('ignores targets out of range, ahead or behind', () => {
    expect(pickTarget(from, 0, [target('far', AIM_RANGE_M + 1, 0)])).toBeNull();
    expect(pickTarget(from, 0, [target('far-behind', -AIM_RANGE_M - 1, 0)])).toBeNull();
  });

  it('turns with the car: tilted up a hill, a target up the hill counts as ahead', () => {
    const uphill = target('uphill', 10, 9); // 42° up: outside the cone on the flat
    const behind = target('behind', -6, 0);
    expect(pickTarget(from, 0, [uphill, behind])?.id).toBe('behind');
    expect(pickTarget(from, Math.atan2(9, 10), [uphill, behind])?.id).toBe('uphill');
  });

  it('keeps the barrel between 35° down and 75° up, facing forward or back', () => {
    const deg = Math.PI / 180;
    expect(turretAngleFor(10 * deg)).toBeCloseTo(10 * deg);
    expect(turretAngleFor(85 * deg)).toBeCloseTo(75 * deg);
    expect(turretAngleFor(-60 * deg)).toBeCloseTo(-35 * deg);
    // Facing back: 180° is level, 100° is 80° up (too steep), −130° is 50° down.
    expect(turretAngleFor(Math.PI)).toBeCloseTo(Math.PI);
    expect(turretAngleFor(-Math.PI)).toBeCloseTo(Math.PI);
    expect(turretAngleFor(100 * deg)).toBeCloseTo(105 * deg);
    expect(turretAngleFor(-130 * deg)).toBeCloseTo(215 * deg);
  });

  it('finds where a path enters a circle, so fast shells cannot skip a target', () => {
    expect(segmentHitsCircle({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 5, y: 0, radius: 1 })).toBeCloseTo(0.4);
    expect(segmentHitsCircle({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 5, y: 3, radius: 1 })).toBeNull();
    expect(segmentHitsCircle({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 5, y: 0, radius: 1 })).toBeNull();
  });
});

describe('the cannon', () => {
  it('has a muzzle for each cannon fitted, and none without one', () => {
    expect(gunMounts(bare, 'cannon')).toHaveLength(0);
    expect(gunMounts(starterFull, 'cannon')).toHaveLength(1);
    expect(gunMounts(heavyOneEngine, 'cannon')).toHaveLength(2);
  });

  // The first shell leaves the moment Fire is pressed, then one every 0.6 s:
  // at 0, 0.6, 1.2, 1.8 and 2.4 in the first 2.9 seconds.
  it('fires at once, then one shell every 0.6 seconds while Fire is held', () => {
    const { events } = run(starterFull, 2.9, true);
    expect(events.filter((e) => e.type === 'fired').length).toBe(Math.floor(2.9 / FIRE_INTERVAL_SECONDS) + 1);
  });

  it('two cannons take turns, firing twice as often', () => {
    const { events } = run(heavyOneEngine, 2.9, true);
    expect(events.filter((e) => e.type === 'fired').length).toBe(2 * (Math.floor(2.9 / FIRE_INTERVAL_SECONDS) + 1));
  });

  it('does nothing without Fire held, or without a cannon', () => {
    expect(run(starterFull, 2, false).events.some((e) => e.type === 'fired')).toBe(false);
    expect(run(bare, 2, true).events.some((e) => e.type === 'fired')).toBe(false);
  });

  it('hits a target ahead, aiming by itself', () => {
    let spawnY = 0;
    const { events } = run(starterFull, 2, true, (r) => {
      spawnY = r.spawnPoint().y;
      r.practiceTargets = [target('dummy', r.spawnPoint().x + 14, spawnY + 1.5)];
    });
    const hit = events.find((e) => e.type === 'shellHit');
    expect(hit).toMatchObject({ type: 'shellHit', targetId: 'dummy', damage: 10 });
  });

  it('swings the turret round and hits a target behind the car', () => {
    const { events, r } = run(starterFull, 2, true, (r) => {
      r.practiceTargets = [target('chaser', r.spawnPoint().x - 9, r.spawnPoint().y + 1.2)];
    });
    expect(events.find((e) => e.type === 'shellHit')).toMatchObject({ targetId: 'chaser' });
    expect(Math.cos(r.guns.cannons.aims[0]!)).toBeLessThan(0);
  });

  it('swings over the top, never down through the car, when a robot passes underneath', () => {
    const r = new ExploreRun(starterFull, QUIET_HILLS, defaultTuning(), 'me');
    r.step(NO_CONTROLS, STEP);
    const { x, y } = r.spawnPoint();
    const seen: number[] = [];
    // A target sweeps from ahead and below to behind and below.
    for (let t = 0; t < 1.5; t += STEP) {
      r.practiceTargets = [target('under', x + 3 - 6 * Math.min(1, t / 0.5), y - 0.3)];
      r.step(NO_CONTROLS, STEP);
      seen.push(r.guns.cannons.aims[0]!);
    }
    expect(Math.min(...seen)).toBeGreaterThanOrEqual(MIN_ELEVATION - 1e-9);
    expect(Math.max(...seen)).toBeLessThanOrEqual(Math.PI - MIN_ELEVATION + 1e-9);
    expect(Math.cos(seen.at(-1)!)).toBeLessThan(0);
  });

  it('turns back to face forward once there is nothing to shoot', () => {
    const { r } = run(starterFull, 1, false, (r) => {
      r.practiceTargets = [target('chaser', r.spawnPoint().x - 9, r.spawnPoint().y + 1.2)];
    });
    expect(Math.cos(r.guns.cannons.aims[0]!)).toBeLessThan(0);
    r.practiceTargets = [];
    for (let t = 0; t < 1; t += STEP) r.step(NO_CONTROLS, STEP);
    expect(r.guns.cannons.aims[0]).toBeCloseTo(0, 3);
  });

  it('shells stop at the ground and never pass through it', () => {
    const world = createPhysicsWorld(defaultTuning());
    addGround(world, [
      [-50, 0],
      [50, 0],
    ]);
    // Fired down at a steep angle, with a target hidden under the ground.
    const shell = { x: 0, y: 2, vx: 10, vy: -20, age: 0 };
    const buried = target('buried', 3, -1);
    let outcome = moveShell(shell, STEP, world, [buried]);
    while (outcome.type === 'flying') outcome = moveShell(shell, STEP, world, [buried]);
    expect(outcome.type).toBe('landed');
    if (outcome.type === 'landed') expect(outcome.y).toBeCloseTo(0, 3);
  });
});

describe('getting hurt', () => {
  it('empties the bar, wrecks the car, and comes back at full health', () => {
    const r = new ExploreRun(starterFull, QUIET_HILLS, defaultTuning(), 'me');
    r.step(NO_CONTROLS, STEP);
    const from = { x: r.car.pose().x - 3, y: r.car.pose().y };
    const events = [...r.hurt({ amount: 60, from, shieldBlocks: false }), ...r.hurt({ amount: 60, from, shieldBlocks: false })];
    // Armour (starter build) takes 40% off: 36 + 36 = 72, so still alive.
    expect(events.some((e) => e.type === 'wrecked')).toBe(false);
    expect(r.health.value).toBeCloseTo(28);
    expect(r.hurt({ amount: 60, from, shieldBlocks: false }).some((e) => e.type === 'wrecked')).toBe(true);
    expect(r.wrecked).toBe(true);
    for (let t = 0; t < WRECK_SECONDS + 0.1; t += STEP) r.step(NO_CONTROLS, STEP);
    expect(r.wrecked).toBe(false);
    expect(r.health.value).toBe(MAX_HEALTH);
  });

  it('a shield facing the robot stops a bolt; from behind it does not', () => {
    const r = new ExploreRun(withShield, QUIET_HILLS, defaultTuning(), 'me');
    r.step(NO_CONTROLS, STEP);
    const { x, y } = r.car.pose();
    r.hurt({ amount: 12, from: { x: x + 5, y }, shieldBlocks: true });
    expect(r.health.value).toBe(MAX_HEALTH);
    r.hurt({ amount: 12, from: { x: x - 5, y }, shieldBlocks: true });
    expect(r.health.value).toBeCloseTo(MAX_HEALTH - 9);
  });

  it('a wrecked car cannot be hurt again or fire', () => {
    const r = new ExploreRun(starterFull, QUIET_HILLS, defaultTuning(), 'me');
    r.wreck();
    expect(r.hurt({ amount: 50, from: { x: 0, y: 0 }, shieldBlocks: false })).toEqual([]);
    expect(r.step({ ...NO_CONTROLS, fire: true }, STEP).some((e) => e.type === 'fired')).toBe(false);
  });
});

describe('a helicopter’s aim', () => {
  const heli = switchBody(starterFull, 'helicopter');
  const from = { x: 0, y: 0 };

  it('picks the nearest robot, even straight below, over one further off ahead', () => {
    const below = target('below', 0, -5);
    const ahead = target('ahead', 12, 0);
    expect(pickNearest(from, [ahead, below])?.id).toBe('below');
    expect(pickNearest(from, [target('far', AIM_RANGE_M + 1, 0)])).toBeNull();
  });

  it('still puts a rocket that is close first', () => {
    const rocket = { ...target('rocket', -8, 3), urgent: true };
    expect(pickNearest(from, [target('near', 3, 0), rocket])?.id).toBe('rocket');
  });

  it('aims back against its own speed, and ahead of a robot that is moving', () => {
    const below = target('below', 0, -10);
    const down = -Math.PI / 2;
    expect(leadAngle(from, below, { x: 0, y: 0 })).toBeCloseTo(down, 5);
    // Flying right makes the robot drift left; a robot running right drifts right.
    expect(Math.cos(leadAngle(from, below, { x: -10, y: 0 }))).toBeLessThan(-0.2);
    expect(Math.cos(leadAngle(from, below, { x: 10, y: 0 }))).toBeGreaterThan(0.2);
  });

  it.each([
    { where: 'straight below', dx: 0, dy: -4 },
    { where: 'below and behind', dx: -4, dy: -4 },
    { where: 'below and ahead', dx: 4, dy: -4 },
    { where: 'straight above', dx: 0, dy: 6 },
  ])('hits a robot $where, keeping pace while it flies along', ({ dx, dy }) => {
    const r = new ExploreRun(heli, QUIET_HILLS, defaultTuning(), 'me');
    const hits: string[] = [];
    for (let t = 0; t < 6; t += STEP) {
      const { x, y } = r.car.pose();
      if (t > 2) r.practiceTargets = [target('robot', x + dx, y + dy)];
      const lift = r.car.rotor!.heightAboveGround() < 6;
      const events = r.step({ ...NO_CONTROLS, right: true, ...fly(lift), fire: t > 2.5 }, STEP);
      hits.push(...events.filter((e) => e.type === 'shellHit').map(() => 'hit'));
    }
    expect(hits.length).toBeGreaterThanOrEqual(3);
  });

  it('after coming back, does not lead a robot by how far it went while the helicopter was gone', () => {
    const world = createPhysicsWorld(defaultTuning());
    const chassis = world.createBody({ type: 'dynamic', position: { x: 0, y: 0 } });
    const mounts = gunMounts(switchBody(starterFull, 'helicopter'), 'cannon');
    const robot = (y: number): Target => ({ id: 'robot', x: 12, y, radius: 0.5, shellDamage: 34 });
    const back = new Cannons(mounts, true);
    back.update(1 / 60, false, chassis, [robot(0)]);
    back.reset();
    back.update(1 / 60, false, chassis, [robot(-0.4)]);
    const fresh = new Cannons(mounts, true);
    fresh.update(1 / 60, false, chassis, [robot(-0.4)]);
    expect(back.aims).toEqual(fresh.aims);
  });
});
