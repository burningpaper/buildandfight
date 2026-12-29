/**
 * Puts a level into a Planck world: ground chains and the cracked rocks.
 * Rocks are separate bodies so a drill can smash them and they simply go.
 */
import { Chain, Polygon, Vec2, type Body, type World } from 'planck';
import type { LevelData } from '../level/types.ts';
import { allOrNothing } from './oneWayFloors.ts';
import { CATEGORY, GROUND_FRICTION, type FixtureTag } from './physicsWorld.ts';

export interface LevelBodies {
  ground: Body[];
  rocks: Map<string, Body>;
  /** Removes a rock from the world. Returns false if it was already gone. */
  smashRock(id: string): boolean;
  hasRock(id: string): boolean;
  /** Drills a rock for `seconds`. Returns true on the step it breaks. */
  drillRock(id: string, seconds: number): boolean;
}

/** Drill damage per second (spec §8: the same drill that hurts the boss). */
export const DRILL_DAMAGE_PER_SECOND = 40;

const toVec = ([x, y]: readonly [number, number]): Vec2 => new Vec2(x, y);

export function addLevel(world: World, level: LevelData): LevelBodies {
  if (level.chains.some((chain) => chain.oneWay)) world.on('pre-solve', allOrNothing);
  const ground = level.chains.map((chain) => {
    const body = world.createBody({ type: 'static' });
    body.createFixture(new Chain(chain.points.map(toVec), chain.loop ?? false), {
      friction: GROUND_FRICTION,
      filterCategoryBits: CATEGORY.ground,
      userData: { kind: 'ground', id: chain.id, ...(chain.surface ? { surface: chain.surface } : {}), ...(chain.oneWay ? { deck: chain.points, storey: true } : {}) } satisfies FixtureTag,
    });
    return body;
  });

  const rocks = new Map<string, Body>();
  const health = new Map(level.rocks.map((rock) => [rock.id, rock.health]));
  for (const rock of level.rocks) {
    const body = world.createBody({ type: 'static' });
    for (const part of rock.parts) {
      body.createFixture(new Polygon(part.map(toVec)), {
        friction: GROUND_FRICTION,
        filterCategoryBits: CATEGORY.prop,
        userData: { kind: 'prop', id: rock.id } satisfies FixtureTag,
      });
    }
    rocks.set(rock.id, body);
  }

  function smashRock(id: string): boolean {
    const body = rocks.get(id);
    if (!body) return false;
    world.destroyBody(body);
    rocks.delete(id);
    return true;
  }

  return {
    ground,
    rocks,
    smashRock,
    hasRock: (id) => rocks.has(id),
    drillRock(id, seconds) {
      const left = health.get(id);
      if (left === undefined || !rocks.has(id)) return false;
      const after = left - DRILL_DAMAGE_PER_SECOND * seconds;
      health.set(id, after);
      return after <= 0 && smashRock(id);
    },
  };
}
