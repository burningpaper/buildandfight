/** The bubble of air land vehicles ride in under water: who gets one, and that it fits. */
import { describe, expect, it } from 'vitest';
import { airBubbleFor, bubbleShape, hasAirBubble } from '../../client/src/render/airBubble.ts';
import type { Build } from '../../shared/build.ts';
import { LEVEL_DATA } from '../../shared/level/registry.ts';
import { WALKER_ART } from '../../shared/mounts.ts';
import { ORIGIN_ART, type VehiclePose } from '../../shared/sim/vehicle.ts';
import { starterFull } from '../support/physicsHarness.ts';
import { walker } from '../support/pilots.ts';

const car: Build = starterFull;
const heli: Build = { ...car, body: 'helicopter' };
const tall: Build = { ...car, parts: { ...car.parts, rearDeck: 'propeller' } };

const standing: VehiclePose = { x: 5, y: 2, angle: 0, vx: 0, vy: 0, wheels: [], grounded: true } as unknown as VehiclePose;
const well = { wrecked: false, health: 100 };

describe('the air bubble', () => {
  it('is for cars and walkers, not helicopters', () => {
    expect(hasAirBubble('deep-sea', car)).toBe(true);
    expect(hasAirBubble('deep-sea', walker)).toBe(true);
    expect(hasAirBubble('deep-sea', heli)).toBe(false);
  });

  it('is only in levels with sea', () => {
    for (const level of LEVEL_DATA.values()) {
      if (level.sea) continue;
      for (const build of [car, walker, heli]) expect(airBubbleFor(level.id, build, false), level.id).toBeNull();
    }
  });

  it('reaches exactly down to the ground, and grows with the build', () => {
    expect(bubbleShape(walker).down).toBeCloseTo((WALKER_ART.groundY - ORIGIN_ART.y) / 160, 5);
    expect(bubbleShape(tall).halfWidth).toBeGreaterThanOrEqual(bubbleShape(car).halfWidth);
    for (const build of [car, tall, walker]) {
      const { halfWidth, up } = bubbleShape(build);
      expect(halfWidth).toBeLessThan(4);
      expect(up).toBeLessThan(4);
    }
  });

  it('pops when its vehicle is wrecked, and is back at the flag', () => {
    const bubble = airBubbleFor('deep-sea', car, false)!;
    const [film, drops] = bubble.root.children;
    bubble.update(standing, well, 0.1);
    expect([film!.visible, drops!.visible]).toEqual([true, false]);
    bubble.update(standing, { wrecked: true, health: 0 }, 0.1);
    expect([film!.visible, drops!.visible]).toEqual([false, true]);
    bubble.update(standing, { wrecked: true, health: 0 }, 1);
    expect(drops!.visible).toBe(false);
    bubble.update(standing, well, 0.05);
    expect(film!.visible).toBe(true);
    expect(film!.scale.x).toBeLessThan(0.6);
    for (let i = 0; i < 60; i++) bubble.update(standing, well, 1 / 60);
    expect(film!.scale.x).toBeGreaterThan(0.95);
    bubble.destroy();
  });

  it('keeps still with Reduce Motion on', () => {
    const bubble = airBubbleFor('deep-sea', car, true)!;
    const film = bubble.root.children[0]!;
    for (let i = 0; i < 30; i++) {
      bubble.update({ ...standing, vx: 8 }, { wrecked: false, health: 100 - i }, 0.1);
      expect([film.scale.x, film.scale.y]).toEqual([1, 1]);
    }
    bubble.destroy();
  });
});
