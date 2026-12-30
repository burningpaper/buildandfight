/**
 * How Big Grudge holds himself, worked out afresh from the boss's state, so
 * nothing can get stuck halfway. Lengths are metres and angles are turns to
 * the drawing, which faces left: a positive one lifts his nose.
 *
 * With Reduce Motion (`calm`) he takes up every one of these poses, but
 * doesn't shake, and his wheels turn only when he really moves.
 */
import type { BossSpec, BossState } from '../../../shared/sim/boss/index.ts';
import { ease } from './bossPieces.ts';

export interface GrudgePose {
  /** His body, down on its springs. */
  drop: number;
  /** His body, tipped on its springs, and the whole truck, up on its back wheels or in the air. */
  tilt: number;
  wheelie: number;
  roll: number;
  /** His jaw, 0 shut, 1 open (a bite opens it wider still), and how far it has shot out, 0 to 1. */
  gape: number;
  bite: number;
  /** Wheels spinning on the spot, radians a second. */
  spin: number;
  /** The flames on his exhausts, 1 as in the design, and how hot the pipes glow, 0 to 1. */
  flames: number;
  heat: number;
  /** How hard his engine shakes him, 1 when he's just waiting. */
  shake: number;
}

const WAITING: GrudgePose = { drop: 0, tilt: 0, wheelie: 0, roll: 0, gape: 0, bite: 0, spin: 0, flames: 1, heat: 0, shake: 1 };
/** Seconds to take up a warning pose. */
const TAKES_S = 0.35;

export function grudgePose(state: BossState, spec: BossSpec, clock: number, calm: boolean): GrudgePose {
  const angry = state.health <= state.maxHealth / 2;
  const waiting = { ...WAITING, flames: angry ? 1.45 : 1, shake: angry ? 1.7 : 1 };
  const pose = { ...waiting, ...doing(state, spec, clock, calm, waiting.flames) };
  return calm ? { ...pose, shake: 0, spin: 0 } : pose;
}

function doing(state: BossState, spec: BossSpec, clock: number, calm: boolean, flames: number): Partial<GrudgePose> {
  switch (state.phase) {
    case 'warning':
      return warning(state, spec, clock, calm, flames);
    case 'attacking':
      return attacking(state, spec, flames);
    case 'stunned':
      return { tilt: -0.05, gape: 0.45, flames: 0.3, shake: 0.4 };
    case 'resting':
      // He chomps to himself while he waits.
      return { gape: calm ? 0 : Math.max(0, Math.sin(clock * 3)) * 0.12, tilt: state.speed > 0 ? 0.015 : 0 };
    default:
      return {};
  }
}

function warning(state: BossState, spec: BossSpec, clock: number, calm: boolean, flames: number): Partial<GrudgePose> {
  const t = ease(Math.min(1, state.timer / TAKES_S));
  switch (state.attack) {
    case 'charge': {
      // Up on his back wheels, revving.
      const rev = calm ? 0 : Math.sin(clock * 9) * 0.02;
      return { wheelie: (0.1 + rev) * t, spin: 26 * t, flames: flames + 1 * t, gape: 0.25 * t, shake: 3 };
    }
    case 'pounce':
      return { drop: 0.42 * t, gape: 0.3 * t, flames: flames * (1 - 0.5 * t), shake: 2 };
    case 'spit':
      // His back is turned and his tail is down, digging.
      return { tilt: 0.07 * t, drop: 0.08 * t, spin: 30 * t, shake: 2 };
    case 'snap':
      return { gape: 1.3 * t, tilt: 0.045 * t, shake: 1.5 };
    case 'flame':
      return { heat: Math.min(1, state.timer / (spec.warning.flame ?? 1)), flames: flames * (1 - 0.75 * t), drop: 0.2 * t, shake: 2.6 };
    default:
      return {};
  }
}

function attacking(state: BossState, spec: BossSpec, flames: number): Partial<GrudgePose> {
  switch (state.attack) {
    case 'charge':
      // His nose comes down as he gets up speed.
      return { wheelie: 0.1 * Math.max(0, 1 - state.speed / (spec.charge.speed * 0.6)), tilt: -0.02, gape: 0.6, flames: flames + 1, shake: 2.5 };
    case 'pounce': {
      const t = Math.min(1, state.timer / spec.pounce.seconds);
      return { roll: 0.2 * (1 - 2 * t) * Math.min(1, state.y), drop: -0.16 * Math.min(1, state.y), gape: 0.5, flames: flames + 0.6 };
    }
    case 'snap':
      return { ...snapping(state.timer / (spec.snap?.seconds ?? 1)), tilt: -0.02 };
    case 'flame':
      return { heat: 1, flames: 0, drop: 0.26, gape: 0.4, shake: 3.5 };
    default:
      return {};
  }
}

/** Out as far as it can bite, shut, and back again. */
function snapping(t: number): Pick<GrudgePose, 'bite' | 'gape'> {
  if (t < 0.35) return { bite: ease(t / 0.35), gape: 1.3 };
  if (t < 0.6) return { bite: 1, gape: 1.3 * Math.max(0, 1 - (t - 0.35) / 0.1) };
  return { bite: 1 - ease(Math.min(1, (t - 0.6) / 0.4)), gape: 0 };
}

/** The last of the opening, when he pumps his tyre up. */
const PUMPING_S = 1.2;
const PUMPS = 3;
/** How full three pumps get it. It's only hard again once the opening is over. */
const HALF_FULL = 0.45;

/** How much air the front tyre should have, 0 to 1. */
export function airInTyre(state: BossState): number {
  if (state.openFor <= 0) return 1;
  const pumped = Math.max(0, 1 - state.openFor / PUMPING_S) * PUMPS;
  return ((Math.floor(pumped) + ease(pumped % 1)) / PUMPS) * HALF_FULL;
}
