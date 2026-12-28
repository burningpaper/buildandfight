import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { QUIET_HILLS } from '../support/physicsHarness.ts';
import { AIM_CONE_DEGREES, AIM_RANGE_M, FIRE_INTERVAL_SECONDS, moveShell, muzzles, pickTarget, segmentHitsCircle, type Target } from '../../shared/sim/cannon.ts';
import { ExploreRun, WRECK_SECONDS, type ExploreEvent } from '../../shared/sim/exploreRun.ts';
import { Health, MAX_HEALTH, REGEN_DELAY_SECONDS, damageAfterParts } from '../../shared/sim/health.ts';
import { addGround, createPhysicsWorld } from '../../shared/sim/physicsWorld.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { bare, heavyOneEngine, starterFull } from '../support/physicsHarness.ts';

const STEP = 1 / 60;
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
  it('waits 5 seconds after a hit, then tops up slowly to full', () => {
    const h = new Health();
    h.hurt(40);
    h.update(REGEN_DELAY_SECONDS - 0.1);
    expect(h.value).toBe(60);
    h.update(2);
    expect(h.value).toBeGreaterThan(60);
    expect(h.value).toBeLessThan(75);
    for (let i = 0; i < 60; i++) h.update(1);
    expect(h.value).toBe(MAX_HEALTH);
  });

  it('a new hit restarts the wait', () => {
    const h = new Health();
    h.hurt(40);
    h.update(4);
    h.hurt(1);
    h.update(4);
    expect(h.value).toBe(59);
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

  it('ignores targets outside the cone, behind, or out of range', () => {
    const steep = (AIM_CONE_DEGREES + 5) * (Math.PI / 180);
    expect(pickTarget(from, 0, [target('up', Math.cos(steep) * 10, Math.sin(steep) * 10)])).toBeNull();
    expect(pickTarget(from, 0, [target('behind', -5, 0)])).toBeNull();
    expect(pickTarget(from, 0, [target('far', AIM_RANGE_M + 1, 0)])).toBeNull();
  });

  it('turns with the car: tilted up a hill, it finds a target up the hill', () => {
    const uphill = target('uphill', 10, 9); // 42° up: outside the cone on the flat
    expect(pickTarget(from, 0, [uphill])).toBeNull();
    expect(pickTarget(from, Math.atan2(9, 10), [uphill])?.id).toBe('uphill');
  });

  it('finds where a path enters a circle, so fast shells cannot skip a target', () => {
    expect(segmentHitsCircle({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 5, y: 0, radius: 1 })).toBeCloseTo(0.4);
    expect(segmentHitsCircle({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 5, y: 3, radius: 1 })).toBeNull();
    expect(segmentHitsCircle({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 5, y: 0, radius: 1 })).toBeNull();
  });
});

describe('the cannon', () => {
  it('has a muzzle for each cannon fitted, and none without one', () => {
    expect(muzzles(bare)).toHaveLength(0);
    expect(muzzles(starterFull)).toHaveLength(1);
    expect(muzzles(heavyOneEngine)).toHaveLength(2);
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
