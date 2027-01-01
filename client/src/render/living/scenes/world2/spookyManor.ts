/**
 * Spooky Manor: a big yellow-green moon over purple hills, the old house with
 * lights going on and off in its windows, bare trees and a spiked fence, bats,
 * two shy ghosts, and mist and fireflies in front. From the design's
 * LevelHaunted. Its lightning is drawn in render/world2/spookyManor.ts, which
 * knows the clock everybody shares.
 */
import { hash, rng, wrap } from '../../noise.ts';
import type { LiveLayer } from '../../live.ts';
import { ARTBOARD_HEIGHT, TILE, everywhere, fade, glow, haze, line, paint, poly, ridge, type Ctx } from '../../paint.ts';
import { passing, type LivingScene } from '../../scene.ts';

const { sin, cos, PI, max } = Math;
/** How fast the house and the trees slide, against the ground's 1. */
const PACE = { hills: 0.06, house: 0.14, trees: 0.35 } as const;
const MOON = { y: 230, r: 92, craters: [[-30, -25, 17], [32, 20, 23], [12, -50, 10], [-40, 30, 11]] } as const;
/** Where each window's corner is, as the design has them. */
const WINDOWS = [[548, 310], [548, 400], [548, 490], [724, 280], [640, 420], [700, 430], [770, 420], [882, 350], [882, 440], [640, 510], [800, 510], [882, 520]] as const;
const INK = '#1b1535';

export const spookyManor: LivingScene = (set) => {
  set.sky('#0c0a24', '#2f2360', '#6a4a92');
  const sky = set.live();
  set.layer(PACE.hills, (g) => {
    ridge(g, { y: 540, h: 150, w: 210, seed: 6, top: '#3a3168', bottom: '#54478a', patches: 70 });
    haze(g, 540, 110, '150,130,210', 0.45);
  }, { top: 360 });
  set.layer(PACE.house, paintHouse, { top: 120 });
  const windows = set.live();
  set.layer(PACE.trees, (g) => everywhere(g, () => paintTrees(g)), { top: 250 });
  const flying = set.live();
  const front = set.live(set.front);
  const mist = set.keep(paint(256, 64, (g) => {
    g.scale(1, 0.25);
    glow(g, 128, 128, 128, '190,190,240', 1);
  }, { scale: 1 }));

  return ({ time: t, width, scroll }) => {
    sky.begin();
    drawMoon(sky, width * 0.3 - scroll * 0.003);
    for (let i = 0; i < 60; i++) sky.dot(hash(i) * width, hash(i + 70) * 420, 0.7 + hash(i + 9) * 1.1, 0xffffff, 0.2 + 0.5 * Math.abs(sin(t + i * 2.3)));

    windows.begin();
    WINDOWS.forEach(([x, y], i) => drawWindow(windows, passing(x, PACE.house, scroll), y, t, i));

    flying.begin();
    for (let i = 0; i < 9; i++) {
      const x = wrap(hash(i) * 1300 - t * (54 + i * 9) - scroll * 0.2, -60, width + 60);
      drawBat(flying, x, 130 + hash(i + 5) * 230 + sin(t * 2.2 + i) * 24, 0.6 + hash(i + 2) * 0.6, sin(t * 13 + i) * 12);
    }
    drawGhost(flying, wrap(480 + sin(t * 0.5) * 130 - scroll * 0.25, -120, width + 120), 430 + sin(t * 1.3) * 26, 0.8, t, 0.5);
    drawGhost(flying, wrap(1000 + sin(t * 0.4 + 2) * 90 - scroll * 0.2, -120, width + 120), 340 + sin(t * 1.1 + 1) * 30, 0.6, t + 2, 0.4);

    front.begin();
    for (let i = 0; i < 7; i++) {
      const x = wrap(i * 260 + t * (16 + (i % 3) * 9) - scroll * 1.1, -320, width + 320);
      front.stamp(mist, x, 690 + (i % 3) * 50, 600, 130, 0.2);
    }
    front.drift(t, { width, slide: scroll }, 18, 9, -7, 4, (x, y, near, i) => {
      const a = max(0, sin(t * 1.6 + i * 2));
      front.glow(x, y, 16 * near, 0x96ffaa, 0.6 * a);
      front.dot(x, y, 2, 0xdcffdc, a);
    });
    front.vignette(width, 0x050019, 0.45);
  };
};

function drawMoon(live: LiveLayer, x: number): void {
  live.glow(x, MOON.y, 330, 0xe6ffd2, 0.6);
  live.dot(x, MOON.y, MOON.r, 0xf2ffd8);
  for (const [dx, dy, r] of MOON.craters) live.dot(x + dx, MOON.y + dy, r, 0xaabe8c, 0.45);
}

/** The manor: four towers and a hall, with a front door. Its windows are dark until drawWindow lights them. */
function paintHouse(g: Ctx): void {
  const wall = fade(g, 180, 620, '#2c2350', '#17122e');
  const tower = (x: number, y: number, w: number, h: number, roof: number) => {
    g.fillStyle = wall;
    g.fillRect(x, y, w, ARTBOARD_HEIGHT - y);
    g.fillStyle = 'rgba(160,140,230,.14)';
    g.fillRect(x, y, w * 0.12, h);
    for (let row = y + 14; row < y + h; row += 17) line(g, [[x, row], [x + w, row]], 'rgba(0,0,0,.18)', 2);
    poly(g, [[x - 14, y], [x + w / 2, y - roof], [x + w + 14, y]], '#40346f');
    poly(g, [[x + w / 2, y - roof], [x + w + 14, y], [x + w / 2, y]], 'rgba(0,0,0,.28)');
    line(g, [[x + w / 2, y - roof], [x + w / 2, y - roof - 30]], '#40346f', 4);
  };
  tower(560, 380, 330, 240, 70);
  tower(520, 270, 92, 350, 112);
  tower(700, 236, 84, 180, 90);
  tower(850, 310, 96, 310, 96);
  for (const [x, y] of WINDOWS) arch(g, x - 3, y - 6, 36, 51);
  arch(g, 694, 506, 68, 114);
}

function arch(g: Ctx, x: number, y: number, w: number, h: number): void {
  g.fillStyle = '#0f0b20';
  g.beginPath();
  g.moveTo(x, y + h);
  g.lineTo(x, y + w / 2);
  g.arc(x + w / 2, y + w / 2, w / 2, PI, 0);
  g.lineTo(x + w, y + h);
  g.fill();
}

/** Each window's light comes and goes in its own time. Some have somebody in them. */
function drawWindow(live: LiveLayer, x: number, y: number, t: number, i: number): void {
  const lit = max(0, sin(t * (0.3 + hash(i) * 0.5) + i * 2));
  if (lit < 0.05) return;
  const colour = i % 4 ? 0xffd66e : 0xa0ff96;
  live.glow(x + 15, y + 22, 46, colour, 0.55 * lit);
  live.g.moveTo(x, y + 42).lineTo(x, y + 12).arc(x + 15, y + 12, 15, PI, 0).lineTo(x + 30, y + 42).fill({ color: colour, alpha: lit });
  live.line([[x + 15, y - 3], [x + 15, y + 42]], 0x1b1535, 3);
  live.line([[x, y + 20], [x + 30, y + 20]], 0x1b1535, 3);
  if (i % 3 || sin(t * 0.8 + i) < 0.5) return;
  live.dot(x + 15, y + 30, 8, 0x120d24);
  live.g.rect(x + 8, y + 34, 14, 8).fill(0x120d24);
}

/** Bare trees, and a spiked iron fence along the bottom of them. */
function paintTrees(g: Ctx): void {
  const r = rng(12);
  const branch = (x: number, y: number, turn: number, long: number, wide: number, more: number, lean: number) => {
    const [x1, y1] = [x + cos(turn) * long, y + sin(turn) * long];
    g.strokeStyle = '#15102a';
    g.lineWidth = wide;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo((x + x1) / 2 + sin(turn * 5) * long * 0.15, (y + y1) / 2, x1, y1);
    g.stroke();
    if (more) for (const q of [-0.55, 0.18, 0.7]) branch(x1, y1, turn + q * lean + (r() - 0.5) * 0.4, long * 0.68, wide * 0.6, more - 1, lean);
  };
  branch(90, 650, -PI / 2, 110, 26, 4, 1);
  branch(1130, 640, -PI / 2, 130, 30, 4, -1);
  branch(1480, 650, -PI / 2, 70, 16, 4, 1);
  for (let x = 0; x < TILE; x += 28) {
    line(g, [[x, 834], [x, 600]], INK, 5);
    poly(g, [[x - 6, 602], [x, 586], [x + 6, 602]], INK);
  }
  line(g, [[0, 618], [TILE, 618]], INK, 5);
  g.fillStyle = fade(g, 640, 834, 'rgba(27,21,53,0)', INK);
  g.fillRect(0, 640, TILE, 194);
}

function drawBat(live: LiveLayer, x: number, y: number, k: number, flap: number): void {
  const at = (dx: number, dy: number): [number, number] => [x + dx * k, y + dy * k];
  const side = (s: 1 | -1) => live.g.moveTo(...at(0, -4))
    .quadraticCurveTo(...at(14 * s, -18 - flap), ...at(34 * s, -8 - flap * 1.4))
    .quadraticCurveTo(...at(26 * s, -2 - flap * 0.5), ...at(24 * s, 7 - flap * 0.3))
    .quadraticCurveTo(...at(16 * s, 0), ...at(10 * s, 8)).lineTo(...at(0, 11)).fill(0x0d0918);
  side(1);
  side(-1);
  live.dot(x - 3 * k, y, 1.8 * k, 0xffe27a);
  live.dot(x + 3 * k, y, 1.8 * k, 0xffe27a);
}

/** A friendly ghost: a sheet with a wavy hem, and round dark eyes. Shared with the manor's own ghosts. */
export function drawGhost(live: LiveLayer, x: number, y: number, k: number, t: number, alpha: number): void {
  if (alpha < 0.02) return;
  live.glow(x, y, 90 * k, 0xaaffe1, 0.45 * alpha);
  const at = (dx: number, dy: number): [number, number] => [x + dx * k, y + dy * k];
  live.g.moveTo(...at(-34, 44)).bezierCurveTo(...at(-40, -60), ...at(40, -60), ...at(34, 44));
  for (let i = 0; i < 5; i++) live.g.quadraticCurveTo(...at(28 - i * 13.6, 56 + sin(t * 5 + i) * 8), ...at(20.4 - i * 13.6, 42));
  live.g.fill({ color: 0xe1fff6, alpha: 0.9 * alpha });
  live.oval(...at(-11, -8), 6 * k, 9 * k, 0x1b1535, alpha);
  live.oval(...at(11, -8), 6 * k, 9 * k, 0x1b1535, alpha);
  live.oval(...at(0, 13), 7 * k, (8 + sin(t * 4) * 3) * k, 0x1b1535, alpha);
}
