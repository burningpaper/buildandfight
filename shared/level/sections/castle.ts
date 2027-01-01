/**
 * Castle Siege's own sections: moats with drawbridges over them, gatehouses,
 * and catapults that throw at the road. The ground between them is Green
 * Hills' (`hills.ts`).
 *
 * A bridge is hinged on one bank. On the far one, a gatehouse stands behind
 * it: you wait for its end to come down to you. On the near one it's the way
 * out of a castle: going up, it's a ramp, and whoever is quick flies off it.
 */
import type { LevelBuilder } from '../builder.ts';
import type { GroundPoint } from '../features.ts';
import { CATAPULT } from '../../sim/twists/castle/catapults.ts';
import { roundOf } from '../../sim/twists/castle/drawbridges.ts';
import type { LevelCastle, LevelDrawbridge } from '../types.ts';

export const MOAT = {
  /** Bank to bank, metres: too far for any car to jump from flat ground. */
  width: 8,
  /** The water is this far below the lower bank... */
  waterBelow: 2.2,
  /**
   * ...and the bottom this far below the near one. Not much deeper, as a
   * helicopter may only fly so high above the ground: over a deep one, waiting
   * for a bridge, it would be taken down into the water.
   */
  deep: 4.6,
} as const;
/** A gatehouse is this thick. */
const GATEHOUSE_M = 3;
/** How long a bridge stays down, unless it says otherwise, seconds: with that, its round is twice a catapult's. */
const DOWN_S = 5.8;
/** A catapult's arm lets go this far over the road, metres. */
export const CATAPULT_UP = 1.7;
/** Somebody waiting for a bridge stands about here, this far from the edge, metres. */
const WAITING_M = 3.2;
/** A fireball meant for them lands this long before the bridge is down again, seconds. */
const LANDS_BEFORE_S = 2.6;

export interface MoatOptions {
  id: string;
  /** Which bank it's hinged on. */
  hinged: 'near' | 'far';
  width?: number;
  /** How much higher the far bank is. */
  rise?: number;
  down?: number;
  /** How far into its round the bridge is at the beginning, seconds. */
  start?: number;
  gatehouse?: boolean;
}

/** Everything a level of these is made of. */
export class Castle {
  readonly parts: LevelCastle = { bridges: [], gatehouses: [], catapults: [], torches: [], moats: [] };

  constructor(private readonly b: LevelBuilder) {}

  /** A moat, its drawbridge, and a gatehouse on the bank where that's hinged. Ends on the far bank. */
  moat({ id, hinged, width = MOAT.width, rise = 0, down = DOWN_S, start = 0, gatehouse = true }: MoatOptions) {
    const { b, parts } = this;
    const [near, nearY] = b.end;
    const far: GroundPoint = [near + width, nearY + rise];
    const y = Math.min(nearY, far[1]) - MOAT.waterBelow;
    b.valley(width, rise, MOAT.deep);
    b.water({ id: `${id}-moat`, from: near, to: far[0], y });
    parts.moats.push({ from: near, to: far[0], y });
    const [hinge, tip]: [GroundPoint, GroundPoint] = hinged === 'far' ? [far, [near, nearY]] : [[near, nearY], far];
    const bridge: LevelDrawbridge = { id, hinge, tip, down, start };
    parts.bridges.push(bridge);
    if (gatehouse) {
      const from = hinged === 'far' ? far[0] : near - GATEHOUSE_M;
      parts.gatehouses.push({ id: `${id}-gatehouse`, from, to: from + GATEHOUSE_M, y: hinge[1] });
    }
    return { bridge, near, far: far[0] };
  }

  /** A catapult at `x`, that throws at `toX`. */
  catapult(x: number, toX: number, start = 0, every: number = CATAPULT.every): this {
    const { catapults } = this.parts;
    const y = this.b.heightAt(x) + CATAPULT_UP;
    catapults.push({ id: `catapult-${catapults.length + 1}`, from: { x, y }, to: { x: toX, y: this.b.heightAt(toX) }, every, start });
    return this;
  }

  /** One that throws at the place where you'd wait for this bridge, and lands just before it's down again. */
  catapultAtTheBank({ bridge, near }: { bridge: LevelDrawbridge; near: number }, x: number): this {
    const landsAt = roundOf(bridge) - bridge.start - LANDS_BEFORE_S;
    const { every, warning, flight } = CATAPULT;
    return this.catapult(x, near - WAITING_M, (((warning + flight - landsAt) % every) + every) % every);
  }

  /** Torches along the road. */
  torches(...at: number[]): this {
    this.parts.torches.push(...at.map((x): GroundPoint => [x, this.b.heightAt(x)]));
    return this;
  }
}
