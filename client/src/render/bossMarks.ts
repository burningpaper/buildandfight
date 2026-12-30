/**
 * The marks that show what a boss's warning is about to hit. Every size comes
 * from the boss's own data sheet, so a mark covers just what the attack does.
 * Each attack's mark has its own shape, so it can be told without its colour,
 * and with nothing moving.
 */
import type { Graphics } from 'pixi.js';
import { lumpsInSpit, spreadOf, type BossSpec, type BossState } from '../../../shared/sim/boss/index.ts';
import type { Pen } from './bossLook.ts';
import { CM } from './space.ts';

const DANGER = 0xff5a3c;
export const GLOW = 0xffb02e;
export const HOT = 0xfff2a8;
/** Fire reaches higher than any screen shows, metres. */
export const SKY_M = 30;

/** From where to where the warned attack will hit, metres along the arena. Null for a charge, which runs all the way. */
export function markSpan(state: BossState, spec: BossSpec): readonly [from: number, to: number] | null {
  const { x, facing, aim } = state;
  const span = (a: number, b: number) => [Math.min(a, b), Math.max(a, b)] as const;
  const nose = x + facing * spec.body.ahead;
  switch (state.attack) {
    case 'stomp':
      return span(nose, nose + facing * spec.stomp.length);
    case 'sweep':
      return span(x, x - facing * spec.sweep.reach);
    case 'snap':
      return spec.snap ? span(x, nose + facing * spec.snap.reach) : null;
    case 'flame':
      return spec.flame ? [x - spec.flame.reach, x + spec.flame.reach] : null;
    case 'pounce': {
      const half = (spec.body.ahead + spec.body.behind) / 2;
      return aim && [aim.x - half, aim.x + half];
    }
    case 'spit': {
      const lumps = lumpsInSpit(state, spec);
      const reach = spreadOf(lumps) * ((lumps - 1) / 2) + spec.spit.splash;
      return aim && [aim.x - reach, aim.x + reach];
    }
    default:
      return null;
  }
}

export function drawMarks({ g, clock, calm }: Pen, state: BossState, spec: BossSpec): void {
  if (state.phase !== 'warning') return;
  const pulse = calm ? 0.75 : 0.65 + 0.3 * Math.sin(clock * 12);
  if (state.attack === 'charge') return drawArrows(g, state, spec, calm ? 0 : (clock * 5) % 2.2);
  const span = markSpan(state, spec);
  if (!span) return;
  const [from, to] = span;
  switch (state.attack) {
    case 'stomp':
    case 'sweep':
      return drawStrip(g, from, to, pulse);
    case 'snap':
      drawStrip(g, from, to, pulse);
      return drawTeeth(g, from, to);
    case 'pounce':
      return drawLandingRing(g, from, to, state.timer / ((spec.warning.pounce ?? 1) - spec.pounce.lockSeconds), pulse);
    case 'spit':
      return drawSplash(g, from, to, state.aim!.y, pulse);
    case 'flame':
      return drawColumn(g, from, to, spec.flame!.from, state.timer / (spec.warning.flame ?? 1), pulse);
  }
}

function drawStrip(g: Graphics, from: number, to: number, pulse: number): void {
  g.roundRect(from * CM, -0.2 * CM, (to - from) * CM, 0.4 * CM, 0.2 * CM).fill({ color: GLOW, alpha: pulse });
}

/** A row of teeth standing on the strip: a bite is coming. */
function drawTeeth(g: Graphics, from: number, to: number): void {
  const count = Math.round((to - from) / 0.5);
  const wide = ((to - from) / count) * CM;
  for (let i = 0; i < count; i++) {
    const x = from * CM + i * wide;
    g.poly([x + wide * 0.08, -0.12 * CM, x + wide / 2, -0.62 * CM, x + wide * 0.92, -0.12 * CM]).fill({ color: DANGER, alpha: 0.95 }).stroke({ color: HOT, width: 0.05 * CM, alpha: 0.9 });
  }
}

/** Arrows running the way it will go. */
function drawArrows(g: Graphics, state: BossState, spec: BossSpec, moved: number): void {
  for (let i = 0; i < 6; i++) {
    const along = spec.body.ahead + 1.2 + i * 2.2 + moved;
    const x = (state.x + state.facing * along) * CM;
    const tip = x + state.facing * 0.8 * CM;
    g.poly([x, -0.25 * CM, tip, 0.15 * CM, x, 0.55 * CM]).fill({ color: GLOW, alpha: 0.95 - i * 0.12 });
  }
}

/** Where it will come down, filling up until it springs. */
function drawLandingRing(g: Graphics, from: number, to: number, filled: number, pulse: number): void {
  const x = (from + to) / 2;
  const wide = (to - from) / 2;
  const full = Math.min(1, filled);
  g.ellipse(x * CM, 0, wide * CM, 0.42 * CM).stroke({ color: DANGER, width: 0.14 * CM, alpha: 0.95 });
  g.ellipse(x * CM, 0, wide * full * CM, 0.42 * full * CM).fill({ color: DANGER, alpha: pulse * 0.7 });
}

function drawSplash(g: Graphics, from: number, to: number, y: number, pulse: number): void {
  const x = ((from + to) / 2) * CM;
  const cy = (-y + 0.7) * CM;
  const reach = ((to - from) / 2) * CM;
  g.ellipse(x, cy, reach, reach * 0.2).fill({ color: DANGER, alpha: pulse * 0.6 });
  g.ellipse(x, cy, reach, reach * 0.2).stroke({ color: GLOW, width: 0.09 * CM, alpha: 0.9 });
}

/** The air fire is about to fill, filling from the bottom, with arrows pointing up it. */
function drawColumn(g: Graphics, from: number, to: number, bottom: number, filled: number, pulse: number): void {
  const [left, right, wide] = [from * CM, to * CM, (to - from) * CM];
  const floor = -bottom * CM;
  const tall = (SKY_M - bottom) * CM;
  g.rect(left, floor - tall, wide, tall).fill({ color: DANGER, alpha: 0.2 });
  // The screen shows about this much of it, so that's how far the filling is timed to climb.
  const risen = Math.min(1, filled) * 10 * CM;
  g.rect(left, floor - risen, wide, risen).fill({ color: DANGER, alpha: pulse * 0.4 });
  for (const x of [left, right]) g.moveTo(x, floor).lineTo(x, floor - tall).stroke({ color: GLOW, width: 0.12 * CM, alpha: 0.95 });
  const middle = (left + right) / 2;
  for (let y = floor - 1.6 * CM; y > floor - tall; y -= 1.9 * CM) {
    g.poly([middle - 0.8 * CM, y, middle, y - 0.8 * CM, middle + 0.8 * CM, y, middle + 0.8 * CM, y + 0.45 * CM, middle, y - 0.35 * CM, middle - 0.8 * CM, y + 0.45 * CM]).fill({ color: GLOW, alpha: 0.85 });
  }
}
