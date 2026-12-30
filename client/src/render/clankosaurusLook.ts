/** Clankosaurus on screen: his puppet, the scrap he spits, and what glows on him. */
import { CLANKOSAURUS, SPIT, isMending, type BossState, type Lump } from '../../../shared/sim/boss/index.ts';
import type { BossLook, BossScene, Pen } from './bossLook.ts';
import { drawMending, drawOpenCore, placeOn } from './bossGlows.ts';
import { GLOW, HOT } from './bossMarks.ts';
import { ClankosaurusRig, clankosaurusTextures } from './clankosaurusRig.ts';
import { CM } from './space.ts';

const SCRAP = 0x7d879c;
const SCRAP_DARK = 0x454e63;
const DUST = 0xc98a78;

export async function loadClankosaurus(): Promise<BossLook> {
  return {
    spec: CLANKOSAURUS,
    puppet: new ClankosaurusRig(await clankosaurusTextures()),
    dust: DUST,
    // Steel flying off.
    shieldBits: [{ count: 16, size: 0.22, colour: SCRAP, speed: 8 }, { count: 8, size: 0.14, colour: HOT, speed: 9 }],
    landingBits: [{ count: 7, size: 0.2, colour: SCRAP, speed: 5 }, { count: 5, size: 0.3, colour: DUST, speed: 3 }],
    starsAt: { ahead: 1.5, up: 5.1 },
    bangs: [
      { at: 0, along: 0.4, up: 1.4 },
      { at: 0.35, along: -1, up: 3.4 },
      { at: 0.65, along: 1.1, up: 2.4 },
      { at: 0.9, along: -0.4, up: 0.9 },
    ],
    kick,
    drawOver,
    drawLump,
  };
}

/** Dust as he runs, and as he paws the ground first. */
function kick(state: BossState) {
  if (state.attack !== 'charge') return null;
  const behind = state.phase === 'attacking' ? 1.4 : 0.2;
  return { x: state.x - state.facing * behind, vx: -state.facing * 2, vy: 1.2, perSecond: 26 };
}

function drawOver(pen: Pen, { state, angry, corePoint }: BossScene): void {
  if (angry && state.phase !== 'stunned') drawEye(pen, state);
  if (state.phase === 'warning' && state.attack === 'spit') drawMouthful(pen, state);
  if (state.phase === 'warning' && state.attack === 'roar') drawRoar(pen, state);
  if (isMending(state)) drawMending(pen, state, 1.5, 7);
  if (state.openFor > 0) drawOpenCore(pen, corePoint, state.openFor, 0.9);
}

/** The eye burns brighter once he's angry. */
function drawEye({ g, clock, calm }: Pen, state: BossState): void {
  const eye = placeOn(state)(1.8, 4.38);
  const size = calm ? 0.5 : 0.48 + 0.08 * Math.sin(clock * 7);
  g.circle(eye.x, eye.y, size * CM).fill({ color: 0xff2b3c, alpha: 0.35 });
  g.circle(eye.x, eye.y, size * 0.55 * CM).fill({ color: 0xff6a4a, alpha: 0.5 });
}

/** The glow in his mouth before he spits. */
function drawMouthful({ g }: Pen, state: BossState): void {
  const mouth = placeOn(state)(2, 3.45);
  const grown = Math.min(1, state.timer / 0.8);
  g.circle(mouth.x, mouth.y, (0.25 + 0.55 * grown) * CM).fill({ color: GLOW, alpha: 0.45 });
  g.circle(mouth.x, mouth.y, (0.12 + 0.3 * grown) * CM).fill({ color: HOT, alpha: 0.9 });
}

function drawRoar({ g, clock, calm }: Pen, state: BossState): void {
  const mouth = placeOn(state)(2.7, 4.1);
  for (let i = 0; i < 3; i++) {
    const t = calm ? (i + 1) / 3 : (clock * 1.4 + i / 3) % 1;
    g.circle(mouth.x, mouth.y, (0.5 + 2.6 * t) * CM).stroke({ color: HOT, width: 0.14 * CM, alpha: 0.7 * (1 - t * 0.8) });
  }
}

/** A rough nut of scrap, tumbling. */
function drawLump({ g, calm }: Pen, lump: Lump): void {
  const x = lump.x * CM;
  const y = -lump.y * CM;
  const r = SPIT.radius * CM;
  const speed = Math.hypot(lump.vx, lump.vy) || 1;
  g.moveTo(x, y).lineTo(x - (lump.vx / speed) * r * 3.4, y + (lump.vy / speed) * r * 3.4).stroke({ color: GLOW, width: r * 1.1, alpha: 0.35, cap: 'round' });
  const turn = calm ? 0 : lump.age * 9;
  const corners: number[] = [];
  for (let i = 0; i < 6; i++) {
    const a = turn + (i * Math.PI) / 3;
    const reach = r * (i % 2 ? 1.05 : 1.3);
    corners.push(x + Math.cos(a) * reach, y + Math.sin(a) * reach);
  }
  g.poly(corners).fill(SCRAP).stroke({ color: SCRAP_DARK, width: r * 0.2, join: 'round' });
  g.circle(x, y, r * 0.42).fill(SCRAP_DARK);
}
