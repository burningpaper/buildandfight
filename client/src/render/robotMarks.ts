/**
 * What the robots do to the ground, drawn in metres behind them: the strip
 * that glows before a Stormpuff strikes, its lightning, and the hot ground a
 * Moltworm is about to burst out of. They brighten steadily until it comes.
 * Nothing here blinks, so they're the same with Reduce Motion on.
 */
import type { Graphics } from 'pixi.js';
import { CAR_HALF_LENGTH, MOLTWORM, ROBOTS, STORMPUFF, type Robot } from '../../../shared/sim/robots/index.ts';
import { progress, type RigFrame } from './rigParts.ts';

/**
 * A smooth circle. Pixi picks how many sides a circle gets from its radius in
 * local units, and ours are metres, so its own circles come out as polygons.
 */
export function round(g: Graphics, x: number, y: number, r: number, squash = 1): Graphics {
  // A wide flat one turns sharply at its ends, so it needs more corners.
  const sides = squash < 0.3 ? 80 : 32;
  const points: number[] = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    points.push(x + Math.cos(a) * r, y + Math.sin(a) * r * squash);
  }
  return g.poly(points);
}

const ELECTRIC = 0xffc928;
const WHITE_HOT = 0xfff7b0;
const LAVA = 0xff6a1f;

/** A car whose middle is within this of the strike is hit. */
const STRIKE_HALF = STORMPUFF.halfWidth + CAR_HALF_LENGTH;
/** The same for a worm coming straight up. */
const ERUPT_HALF = CAR_HALF_LENGTH + ROBOTS.moltworm.radius * 0.6;

export function drawMarks(g: Graphics, robot: Robot, frame: RigFrame): void {
  if (robot.kind === 'stormpuff' && robot.state === 'warning') drawStrikeZone(g, robot);
  if (robot.kind === 'stormpuff' && robot.state === 'busy') drawLightning(g, robot, frame);
  if (robot.kind === 'moltworm' && robot.state === 'warning') {
    drawHotGround(g, robot.x, -robot.y, ERUPT_HALF, LAVA, progress(robot.timer, MOLTWORM.warning));
  }
}

const eyeY = (robot: Robot) => -(robot.y + robot.lift + ROBOTS.stormpuff.centreHeight);

/** A pool of light on the ground, `half` metres each way, brighter as `near` goes from 0 to 1. */
function drawHotGround(g: Graphics, x: number, y: number, half: number, colour: number, near: number): void {
  round(g, x, y, half * 1.12, 0.2).fill({ color: colour, alpha: 0.12 + 0.2 * near });
  round(g, x, y, half, 0.13).fill({ color: colour, alpha: 0.35 + 0.45 * near }).stroke({ color: colour, width: 0.07, alpha: 0.6 + 0.4 * near });
  round(g, x, y, half * (0.25 + 0.65 * near), 0.1).fill({ color: WHITE_HOT, alpha: 0.4 + 0.6 * near });
}

function drawStrikeZone(g: Graphics, robot: Robot): void {
  const near = progress(robot.timer, STORMPUFF.warning);
  const y = -robot.y;
  const half = STORMPUFF.halfWidth;
  // A faint shaft shows which cloud the light belongs to, and that it comes straight down.
  g.poly([robot.x - half * 0.6, eyeY(robot), robot.x + half * 0.6, eyeY(robot), robot.x + half, y, robot.x - half, y]).fill({ color: ELECTRIC, alpha: 0.1 + 0.3 * near });
  drawHotGround(g, robot.x, y, STRIKE_HALF, ELECTRIC, near);
}

/** A steady bit of chance, from 0 to 1, so a bolt keeps its shape from frame to frame. */
function chance(seed: number): number {
  const n = Math.sin(seed * 127.1) * 43758.5453;
  return n - Math.floor(n);
}

/** The corners of a jagged bolt from the eye to the ground. */
function boltPoints(robot: Robot): [number, number][] {
  const top = eyeY(robot);
  const bottom = -robot.y;
  const corners = Math.max(5, Math.round((bottom - top) / 0.55));
  return Array.from({ length: corners + 1 }, (_, i): [number, number] => {
    const ends = i === 0 || i === corners;
    const side = i % 2 ? 1 : -1;
    const x = ends ? 0 : side * (0.15 + 0.3 * chance(robot.x * 3 + i));
    return [robot.x + x, top + ((bottom - top) * i) / corners];
  });
}

/** One flash, that fades. Never more than one: a strike is seconds from the next. */
function drawLightning(g: Graphics, robot: Robot, { calm }: RigFrame): void {
  const gone = progress(robot.timer, STORMPUFF.flashSeconds);
  const alpha = 1 - gone * gone;
  const points = boltPoints(robot);
  const line = (width: number, color: number, opacity: number) => {
    g.poly(points.flat(), false).stroke({ color, width, alpha: opacity * alpha, join: 'round' });
  };
  // With Reduce Motion the bolt is there, without the wide flare round it.
  if (!calm) line(0.95, ELECTRIC, 0.35);
  const [forkX, forkY] = points[Math.floor(points.length / 2)]!;
  g.poly([forkX, forkY - 0.1, forkX + 0.5, forkY + 0.4, forkX + 0.32, forkY + 0.5, forkX + 0.85, forkY + 1.2, forkX + 0.08, forkY + 0.55, forkX + 0.26, forkY + 0.44, forkX - 0.1, forkY + 0.15]);
  g.fill({ color: ELECTRIC, alpha });
  line(0.42, ELECTRIC, 1);
  line(0.2, 0xffffff, 1);
  drawHotGround(g, robot.x, -robot.y, STRIKE_HALF * alpha, ELECTRIC, alpha);
}
