/** Big Grudge on screen: his puppet, the dirt he throws, and the fire from his exhausts. */
import type { Graphics } from 'pixi.js';
import { BIG_GRUDGE, GRUDGE_ART, isMending, type BossState, type Lump } from '../../../shared/sim/boss/index.ts';
import { drawMending, drawOpenCore, placeOn } from './bossGlows.ts';
import type { BossLook, BossScene, Pen } from './bossLook.ts';
import { SKY_M } from './bossMarks.ts';
import type { Kick } from './bossPuffs.ts';
import { GRUDGE_SPOTS, grudgeTextures } from './grudgeArt.ts';
import { grudgeRide } from './grudgeRide.ts';
import { GrudgeRig } from './grudgeRig.ts';
import { CM } from './space.ts';

/** The stadium's floor (design: the arena's `ground`), as dust in the air, and as clods. */
const DUST = 0xe2aa73;
const DIRT = 0x8f5630;
const DIRT_LIT = 0xc07a42;
const DIRT_DARK = 0x3d2318;
const RUBBER = 0x1b1e2a;
const AIR = 0xdfe6f2;
const FIRE = [0xff5a1f, 0xff9a2b, 0xffe07a] as const;

export async function loadGrudge(): Promise<BossLook> {
  return {
    spec: BIG_GRUDGE,
    puppet: new GrudgeRig(await grudgeTextures()),
    dust: DUST,
    // The tyre goes: a rush of air, and rubber everywhere.
    shieldBits: [{ count: 14, size: 0.38, colour: AIR, speed: 7 }, { count: 14, size: 0.2, colour: RUBBER, speed: 10 }, { count: 8, size: 0.35, colour: DUST, speed: 5 }],
    landingBits: [{ count: 8, size: 0.2, colour: DIRT, speed: 5 }, { count: 5, size: 0.32, colour: DUST, speed: 3 }],
    starsAt: { ahead: 0.4, up: 5 },
    bangs: [
      { at: 0, along: -1.5, up: 1.1 },
      { at: 0.35, along: 1.5, up: 3.2 },
      { at: 0.65, along: 1.6, up: 1 },
      { at: 0.9, along: -0.6, up: 3.6 },
    ],
    kick,
    drawBehind,
    drawOver,
    drawLump,
  };
}

/** Dust off his back wheels: a plume when they spin, a little when he's just driving. */
function kick(state: BossState): Kick | null {
  const back = { x: state.x - state.facing * 2.4 };
  if (state.attack === 'charge') return { ...back, vx: -state.facing * 4, vy: 2.4, perSecond: 40 };
  if (state.attack === 'spit') return { ...back, vx: -state.facing * 3, vy: 4, perSecond: 26 };
  if (state.phase === 'resting' && state.speed > 0) return { ...back, vx: -state.facing, vy: 1, perSecond: 7 };
  return null;
}

function drawBehind(pen: Pen, state: BossState): void {
  drawShadow(pen.g, state);
  if (state.phase === 'attacking' && state.attack === 'flame') drawFire(pen, state);
}

/** Smaller the higher he jumps. */
function drawShadow(g: Graphics, state: BossState): void {
  const share = 1 / (1 + state.y * 0.25);
  g.ellipse(state.x * CM, 0.02 * CM, 3.2 * share * CM, 0.16 * share * CM).fill({ color: 0x1a0a05, alpha: 0.45 * share });
}

function drawOver(pen: Pen, { state, corePoint }: BossScene): void {
  if (state.phase === 'warning' && state.attack === 'spit') drawHeap(pen, state);
  if (state.phase === 'warning' && state.attack === 'charge') drawRevs(pen, state);
  if (state.phase === 'attacking' && state.attack === 'flame') drawJets(pen, state);
  if (isMending(state)) drawMending(pen, state, 2.3, 10);
  // The ring is just as big as what a shell has to touch.
  if (state.openFor > 0) drawOpenCore(pen, { x: corePoint.x, y: corePoint.y + grudgeRide(state).up }, state.openFor, BIG_GRUDGE.core.radius);
}

// ---------------------------------------------------------------- dirt

/** A rough clod, tumbling. */
function drawClod(g: Graphics, x: number, y: number, r: number, turn: number): void {
  const edge = (size: number, dx: number, dy: number) => Array.from({ length: 7 }, (_, i) => {
    const a = turn + (i * Math.PI * 2) / 7;
    const reach = r * size * (0.85 + 0.35 * Math.abs(Math.sin(i * 2.7)));
    return [x + dx + Math.cos(a) * reach, y + dy + Math.sin(a) * reach];
  }).flat();
  g.poly(edge(1.2, 0, 0)).fill(DIRT).stroke({ color: DIRT_DARK, width: r * 0.18, join: 'round' });
  g.poly(edge(0.6, -r * 0.22, -r * 0.25)).fill(DIRT_LIT);
}

function drawLump({ g, calm }: Pen, lump: Lump): void {
  const [x, y] = [lump.x * CM, -lump.y * CM];
  const r = BIG_GRUDGE.spit.radius * CM;
  const speed = Math.hypot(lump.vx, lump.vy) || 1;
  // Crumbs trailing off it.
  for (let i = 1; i <= 4; i++) {
    const back = r * (0.9 + i * 0.75);
    g.circle(x - (lump.vx / speed) * back, y + (lump.vy / speed) * back, r * (0.5 - i * 0.09)).fill({ color: DUST, alpha: 0.75 - i * 0.13 });
  }
  drawClod(g, x, y, r, calm ? 0 : lump.age * 7);
}

/** Half a round, sitting on the ground. */
const mound = (g: Graphics, x: number, radius: number) => g.moveTo(x - radius, 0).arc(x, 0, radius, Math.PI, 0).closePath();

/** Dirt building up behind his back wheels until he throws it. */
function drawHeap({ g, clock, calm }: Pen, state: BossState): void {
  const at = placeOn(state);
  const grown = Math.min(1, state.timer / (BIG_GRUDGE.warning.spit ?? 1));
  const wide = 0.5 + 0.75 * grown;
  const middle = at(-2.75, 0);
  mound(g, middle.x, wide * CM).fill(DIRT);
  mound(g, middle.x - 0.1 * CM, wide * 0.6 * CM).fill({ color: DIRT_LIT, alpha: 0.8 });
  for (let i = 0; i < 6; i++) {
    const t = calm ? (i + 0.5) / 6 : (clock * 1.8 + i / 6) % 1;
    const clod = at(-2.4 - t * (0.8 + (i % 3) * 0.5) * (0.5 + grown), 0.4 + Math.sin(Math.PI * t) * (1 + (i % 2) * 0.6) * (0.4 + grown));
    drawClod(g, clod.x, clod.y, (0.1 + 0.03 * (i % 3)) * CM, i + t * 6);
  }
}

// ---------------------------------------------------------------- revving and fire

/** Speed lines round his back wheel, which spins on the spot: they show even when nothing moves. */
function drawRevs({ g, clock, calm }: Pen, state: BossState): void {
  const [axleX, axleY] = GRUDGE_SPOTS.backAxle;
  const axle = placeOn(state)((GRUDGE_ART.middle - axleX) * GRUDGE_ART.metresPerUnit, (GRUDGE_ART.ground - axleY) * GRUDGE_ART.metresPerUnit);
  const from = calm ? 0 : clock * 20 * state.facing;
  for (let i = 0; i < 3; i++) {
    const a = from + (i * Math.PI * 2) / 3;
    const r = (0.78 + 0.08 * i) * CM;
    g.moveTo(axle.x + Math.cos(a) * r, axle.y + Math.sin(a) * r).arc(axle.x, axle.y, r, a, a + 1.2).stroke({ color: 0xffffff, width: 0.09 * CM, alpha: 0.75, cap: 'round' });
  }
}

/** Fire filling all the air it burns: as wide as it reaches, and up out of sight. */
function drawFire({ g, clock, calm }: Pen, state: BossState): void {
  const { reach, from } = BIG_GRUDGE.flame!;
  FIRE.forEach((colour, i) => {
    const lick = (side: 1 | -1, up: number) => (state.x + side * (reach * (1 - i * 0.27) * Math.min(1, 0.75 + (up - from) * 0.6) - 0.22 + 0.22 * Math.sin(up * 1.9 - (calm ? 0 : clock * 24) + i + side))) * CM;
    const heights = Array.from({ length: Math.ceil((SKY_M - from) / 0.4) }, (_, k) => from + k * 0.4);
    const left = heights.flatMap((up) => [lick(-1, up), -up * CM]);
    const right = [...heights].reverse().flatMap((up) => [lick(1, up), -up * CM]);
    g.poly([...left, ...right]).fill({ color: colour, alpha: 0.88 });
  });
}

/** The two jets it all comes out of. */
function drawJets({ g, clock, calm }: Pen, state: BossState): void {
  const at = placeOn(state);
  GRUDGE_SPOTS.pipeTips.forEach(([x, y], i) => {
    const tip = at((GRUDGE_ART.middle - x) * GRUDGE_ART.metresPerUnit, (GRUDGE_ART.ground - y) * GRUDGE_ART.metresPerUnit - 0.2);
    const tall = (2.6 + (calm ? 0 : 0.4 * Math.sin(clock * 40 + i))) * CM;
    for (const [size, colour] of [[1, FIRE[1]], [0.55, 0xfff6d8]] as const) {
      const w = 0.42 * size * CM;
      g.moveTo(tip.x - w * 0.4, tip.y).quadraticCurveTo(tip.x - w * 1.6, tip.y - tall * size * 0.5, tip.x, tip.y - tall * size).quadraticCurveTo(tip.x + w * 1.6, tip.y - tall * size * 0.5, tip.x + w * 0.4, tip.y).fill({ color: colour, alpha: 0.95 });
    }
  });
}
