/**
 * A boss's data sheet: its size, its strength, and which attacks it makes
 * when. boss.ts plays any of them the same way, so a new boss is a new sheet
 * and a drawing.
 *
 * Every boss has a "shield" to break and a "core" behind it that opens for a
 * while. On Clankosaurus that's a steel plate and what it covers; on Big
 * Grudge it's a tyre, and the engine that comes within reach when he slumps.
 */
import type { ForPlayers } from '../howMany.ts';
import { BIG_GRUDGE } from './grudge.ts';
import { BOSS, CHARGE, PACE, POUNCE, SPIT, STOMP, SWEEP, WARNING, type BossAttack } from './numbers.ts';

export type BossKind = 'clankosaurus' | 'big-grudge';

/** The same shape, with any numbers in it. */
type Like<T> = T extends ForPlayers ? ForPlayers : T extends number ? number : T extends readonly number[] ? readonly number[] : { readonly [K in keyof T]: Like<T[K]> };

export interface BossSpec extends Like<typeof BOSS> {
  readonly kind: BossKind;
  /** Where the shield is, for shells. */
  readonly shieldAt: { readonly ahead: number; readonly up: number; readonly radius: number };
  /** How far the core comes down while it's open, metres. */
  readonly slump: number;
  /** How fast it paces while its core is open, as a share of usual. */
  readonly limp: number;
  /** It calls in robots, once, at half health. */
  readonly roars: boolean;
  /** It turns its back to throw. */
  readonly throwsBackwards: boolean;
  /** Seconds of warning before each attack it makes. */
  readonly warning: Readonly<Partial<Record<BossAttack, number>>>;
  /** What it does next, in turn: to somebody close, further off, or straight above it. */
  readonly near: readonly BossAttack[];
  readonly far: readonly BossAttack[];
  readonly above: readonly BossAttack[];
  /** The same with its core open, if that's different. */
  readonly nearWhenOpen?: readonly BossAttack[];
  readonly farWhenOpen?: readonly BossAttack[];
  readonly stomp: Like<typeof STOMP>;
  readonly spit: Like<typeof SPIT>;
  readonly sweep: Like<typeof SWEEP>;
  readonly charge: Like<typeof CHARGE>;
  readonly pace: Like<typeof PACE>;
  readonly pounce: Like<typeof POUNCE>;
  /** A bite at whoever is right in front of it. */
  readonly snap?: { readonly seconds: number; readonly reach: number; readonly height: number; readonly damage: number; readonly shove: number; readonly shoveUp: number };
  /** Fire straight up, `reach` metres either side of its middle. */
  readonly flame?: { readonly seconds: number; readonly reach: number; readonly from: number; readonly damage: number; readonly shove: number; readonly shoveUp: number };
}

export const CLANKOSAURUS: BossSpec = {
  ...BOSS,
  kind: 'clankosaurus',
  shieldAt: BOSS.core,
  slump: 0,
  limp: 1,
  roars: true,
  throwsBackwards: false,
  warning: WARNING,
  near: ['stomp', 'sweep', 'spit'],
  far: ['spit', 'pounce', 'charge', 'spit', 'pounce'],
  // Up there, nothing but scrap can reach it, and a charge would only stun itself.
  above: ['spit'],
  stomp: STOMP,
  spit: SPIT,
  sweep: SWEEP,
  charge: CHARGE,
  pace: PACE,
  pounce: POUNCE,
};

export const BOSS_SPECS: Readonly<Record<BossKind, BossSpec>> = { clankosaurus: CLANKOSAURUS, 'big-grudge': BIG_GRUDGE };
