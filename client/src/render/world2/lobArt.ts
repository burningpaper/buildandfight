/**
 * What goes with anything lobbed at the road (shared/sim/twists/lobs.ts): the
 * mark where it's going to land, and the cloud it leaves when it has. Pirate
 * Cove's cannonballs and Castle Siege's fireballs are told apart by the ball,
 * but the mark means the same everywhere. Artboard px.
 */
import type { Graphics } from 'pixi.js';
import type { LobKind, LobState } from '../../../../shared/sim/twists/lobs.ts';
import { PX_PER_M as PX } from '../space.ts';

const CROSS = '#ff3b3b';
/** A puff lasts this long, seconds. */
const PUFF_S = 0.7;

/** How far along a shot is, from its first glow to its landing, 0 to 1. */
export function closingIn(now: LobState, { warning, flight }: LobKind): number {
  const seconds = now.doing === 'glowing' ? now.done * warning : warning + now.done * flight;
  return seconds / (warning + flight);
}

/** Where it will land: a cross, with a ring closing on it. `blast` in metres, `closing` from 0 to 1. */
export function drawLandingMark(g: Graphics, x: number, y: number, blast: number, closing: number): void {
  const [cx, cy] = [x * PX, -y * PX - 6];
  const arm = blast * PX * 0.55;
  for (const [color, width] of [['#ffffff', 20], [CROSS, 12]] as const) {
    g.moveTo(cx - arm, cy - 14).lineTo(cx + arm, cy + 14).moveTo(cx + arm, cy - 14).lineTo(cx - arm, cy + 14);
    g.stroke({ color, width, cap: 'round' });
  }
  const ring = blast * PX * (2 - closing);
  g.ellipse(cx, cy, ring, ring * 0.24).stroke({ color: CROSS, width: 7, alpha: 0.45 + 0.55 * closing });
}

/** Clouds of smoke, splinters or sparks. */
export class Puffs {
  private puffs: { x: number; y: number; age: number; colour: string }[] = [];

  constructor(private readonly calm: boolean) {}

  add(x: number, y: number, colour: string): void {
    this.puffs.push({ x, y, age: 0, colour });
  }

  draw(g: Graphics, dt: number): void {
    this.puffs = this.puffs.filter((puff) => (puff.age += dt) < PUFF_S);
    for (const { x, y, age, colour } of this.puffs) {
      const u = age / PUFF_S;
      const [cx, cy] = [x * PX, -y * PX - 16];
      g.circle(cx, cy, 34 * (1 - u * 0.5)).fill({ color: colour, alpha: 0.8 * (1 - u) });
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * 2 * Math.PI;
        const out = this.calm ? 30 : 20 + 70 * u;
        g.circle(cx + Math.cos(a) * out, cy + Math.sin(a) * out * 0.7, 24 * (1 - u * 0.6)).fill({ color: colour, alpha: 0.75 * (1 - u) });
      }
    }
  }
}
