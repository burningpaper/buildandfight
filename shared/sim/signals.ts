/**
 * What to duck on Train Yard's trains (LEVELS.md: "watch for low signals and
 * tunnels, shown by flashing lights well before").
 *
 * - A signal arm hangs over the line. It flashes, drops across the tops of
 *   the wagons, and lifts again, over and over, by the same clock as the
 *   trains: both players see the same arm at the same moment. Hold back until
 *   it lifts, dash under before it drops, or knock it up with a shell.
 * - A low bridge clears a flat wagon, but not the containers, nor anyone
 *   flying high. It flashes at whoever is coming too tall: get down.
 *
 * Neither is solid. Each device decides whether its own car is hit, and a hit
 * costs a little health and a push back along the train, never more.
 */
import type { LevelSignal, LevelTunnel } from '../level/types.ts';
import type { Target } from './turrets.ts';
import type { Prey } from './robots/index.ts';

export const SIGNAL = {
  /** It flashes this long before it drops, seconds. */
  flashFor: 2.2,
  /** How long the arm takes to swing down, or up, seconds. */
  swing: 0.3,
  /** Hanging, it reaches from this far above the wagon tops to where it's hinged, metres. */
  foot: 0.35,
  hinge: 4.6,
  /** The middle of a car this close to it, along the line, is hit, metres. */
  reach: 1.3,
  /** Someone this close is told about it, metres. */
  warnWithin: 15,
  damage: 12,
  /** Hit, you're left going this fast, m/s: slower than any train, so the train carries on under you. */
  leftWith: 1,
  hop: 1.5,
  /** Then nothing on the line hits you again for this long, seconds. */
  mercy: 2.5,
  /** The end of the arm, for a shell. */
  targetRadius: 0.6,
  targetUp: 1.3,
} as const;

export const LOW_BRIDGE = {
  /** The middle of a vehicle higher than this above the wagon tops doesn't fit. On a flat wagon it's at 0.7; on the containers, at 2. */
  roomFor: 1.6,
  /** Its underside, for drawing: a car's roof just fits, metres. */
  underside: 2.7,
  /** It flashes at someone too tall this far off, metres. */
  warnWithin: 26,
  damage: 12,
} as const;

export type SignalEvent =
  /** The arm has started flashing, with someone coming. */
  | { type: 'signalFlashing'; id: string }
  /** It swept a car back along the train. */
  | { type: 'signalHit'; id: string; x: number; y: number }
  /** A shell knocked it up out of the way. */
  | { type: 'signalKnocked'; id: string; x: number; y: number }
  /** Someone too tall is coming to a low bridge. */
  | { type: 'lowBridgeAhead'; id: string }
  | { type: 'lowBridgeHit'; id: string; x: number; y: number };

export interface Arm {
  flashing: boolean;
  /** 0 up out of the way, 1 hanging across the wagons. */
  down: number;
  /** Which time round this is. */
  round: number;
}

/** What a signal is doing at `time`. */
export function armAt(signal: LevelSignal, time: number): Arm {
  const length = signal.up + signal.down;
  const t = time + (signal.start ?? 0);
  const round = Math.floor(t / length);
  const at = t - round * length;
  const falling = (at - signal.up) / SIGNAL.swing;
  const lifting = (length - at) / SIGNAL.swing;
  return { flashing: at >= signal.up - SIGNAL.flashFor, down: Math.max(0, Math.min(1, falling, lifting)), round };
}

export class Signals {
  private now = 0;
  private mercy = 0;
  /** The round in which each arm was knocked up. */
  private readonly knocked = new Map<string, number>();
  /** The round in which each arm's flashing was last told. */
  private readonly told = new Map<string, number>();
  /** Low bridges told about on this approach. */
  private readonly bridgesTold = new Set<string>();

  constructor(
    readonly signals: readonly LevelSignal[] = [],
    readonly lowBridges: readonly LevelTunnel[] = [],
  ) {}

  /** What an arm is doing now. One that was knocked up stays up until its next turn. */
  arm(signal: LevelSignal): Arm {
    const arm = armAt(signal, this.now);
    return this.knocked.get(signal.id) === arm.round ? { ...arm, flashing: false, down: 0 } : arm;
  }

  /** Whether this bridge is flashing at someone at (x, y). */
  tooTallFor(bridge: LevelTunnel, { x, y }: { x: number; y: number }): boolean {
    return y > bridge.y + LOW_BRIDGE.roomFor && x > bridge.from - LOW_BRIDGE.warnWithin && x < bridge.to;
  }

  /** `time` is the shared clock's (movers.ts). */
  step(dt: number, time: number, prey: Prey): SignalEvent[] {
    this.now = time;
    this.mercy = Math.max(0, this.mercy - dt);
    const events: SignalEvent[] = [];
    if (!prey.alive()) return events;
    for (const signal of this.signals) this.swing(signal, prey, events);
    for (const bridge of this.lowBridges) this.passUnder(bridge, prey, events);
    return events;
  }

  /** Arms to shoot at: only while they mean something, so a cannon never wastes its time on them. */
  targets(): Target[] {
    return this.signals
      .filter((signal) => this.arm(signal).flashing)
      .map(({ id, x, y }) => ({ id, x, y: y + SIGNAL.targetUp, radius: SIGNAL.targetRadius, shellDamage: 0 }));
  }

  /** A shell hit this. Null if it isn't a signal. */
  hit(id: string): SignalEvent[] | null {
    const signal = this.signals.find((s) => s.id === id);
    if (!signal) return null;
    this.knocked.set(id, armAt(signal, this.now).round);
    return [{ type: 'signalKnocked', id, x: signal.x, y: signal.y + SIGNAL.targetUp }];
  }

  private swing(signal: LevelSignal, prey: Prey, events: SignalEvent[]): void {
    const { id, x, y } = signal;
    const arm = this.arm(signal);
    const beside = prey.y > y && prey.y < y + SIGNAL.hinge + 2;
    if (!beside) return;
    const coming = x - prey.x;
    if (arm.flashing && coming > 0 && coming < SIGNAL.warnWithin && this.told.get(id) !== arm.round) {
      this.told.set(id, arm.round);
      events.push({ type: 'signalFlashing', id });
    }
    if (arm.down < 1 || Math.abs(coming) > SIGNAL.reach || this.mercy > 0) return;
    this.pushBack(prey, { x, y: prey.y }, SIGNAL.damage);
    events.push({ type: 'signalHit', id, x, y: prey.y });
  }

  private passUnder(bridge: LevelTunnel, prey: Prey, events: SignalEvent[]): void {
    const { id, from } = bridge;
    if (!this.tooTallFor(bridge, prey)) {
      this.bridgesTold.delete(id);
      return;
    }
    if (!this.bridgesTold.has(id)) events.push({ type: 'lowBridgeAhead', id });
    this.bridgesTold.add(id);
    if (prey.x < from - SIGNAL.reach || this.mercy > 0) return;
    this.pushBack(prey, { x: from, y: prey.y }, LOW_BRIDGE.damage);
    events.push({ type: 'lowBridgeHit', id, x: from, y: prey.y });
  }

  private pushBack(prey: Prey, from: { x: number; y: number }, amount: number): void {
    this.mercy = SIGNAL.mercy;
    prey.hurt({ amount, from, shieldBlocks: true });
    if (prey.alive()) prey.shove(Math.min(0, SIGNAL.leftWith - prey.vx), SIGNAL.hop);
  }
}
