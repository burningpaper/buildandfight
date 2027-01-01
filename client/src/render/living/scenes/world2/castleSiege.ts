/**
 * Castle Siege: a castle in the rain, with fires in its windows and flags on
 * its towers, a purple dragon flying round it, and lightning far off behind
 * the mountains. From the design's LevelCastle. The lightning is soft and
 * slow, and there's none with Reduce Motion on.
 */
import type { Graphics } from 'pixi.js';
import { hash, rng, wrap } from '../../noise.ts';
import type { LiveLayer } from '../../live.ts';
import { TILE, cloud, dot, everywhere, fade, haze, line, paint, poly, ridge, type Ctx } from '../../paint.ts';
import type { LivingScene } from '../../scene.ts';
import { cloudsAdrift } from '../shared.ts';

const { sin, max, floor, PI } = Math;
/** How fast each part slides, against the ground's 1. */
const PACE = { clouds: 0.02, mountains: 0.05, castle: 0.13 } as const;
const NIGHT = '#1b1d33';
const ROOF = { purple: '#7a3fa8', blue: '#3a55b0', red: '#b03a4a' } as const;
/** Where each window's corner is, and each flag's foot, its size and its colour, as the design has them. */
const WINDOWS = [[466, 370], [466, 450], [890, 360], [890, 440], [652, 250], [600, 350], [700, 350], [560, 450], [780, 450], [1262, 440], [1262, 510], [1442, 400], [1442, 480]] as const;
const FLAGS = [[666, 108, 1.1, 0xe2372f], [478, 186, 1, 0xffc928], [900, 176, 1, 0xffc928], [547, 270, 0.7, 0xe2372f], [787, 270, 0.7, 0xe2372f], [1270, 322, 0.8, 0xffc928], [1450, 274, 0.9, 0xe2372f]] as const;
const RAINDROPS = 110;
/** A flash can come this often, seconds, and only some of them do. */
const FLASH_EVERY = 2.6;

export const castleSiege: LivingScene | null = (set) => {
  set.sky('#1b2244', '#465383', '#8a8fb4');
  const clouds = [cloud(6, '#8c94b8', '#616a92', '#3c4468'), cloud(10, '#7c84aa', '#545c86', '#333a5e')].map((texture) => set.keep(texture));
  const sky = set.live();
  set.layer(PACE.mountains, (g) => {
    ridge(g, { y: 540, h: 250, w: 170, seed: 8, sharp: true, top: '#4a5680', bottom: '#6f7ba4' });
    haze(g, 540, 120, '150,165,205', 0.55);
  }, { top: 240 });
  set.layer(PACE.castle, (g) => everywhere(g, () => paintCastle(g)), { top: 90 });
  const alight = set.live();
  const dragon = set.live();
  const front = set.live(set.front);
  const windowGlow = set.keep(paint(12, 24, (g) => {
    g.fillStyle = '#ffd678';
    g.fillRect(0, 0, 12, 24);
  }));

  return ({ time: t, width, scroll }) => {
    sky.begin();
    drawLightning(sky, t, width);
    cloudsAdrift(sky, clouds, t, width, scroll * PACE.clouds, [[0, 120, 2, 20, 0.95], [330, 90, 2.3, 26, 0.95], [720, 130, 2.1, 22, 0.95], [1080, 80, 2.4, 28, 0.95]]);

    alight.begin();
    for (let tile = -wrap(scroll * PACE.castle, 0, TILE); tile < width; tile += TILE) {
      WINDOWS.forEach(([x, y], i) => {
        const a = 0.7 + 0.3 * sin(t * 9 + i * 2);
        alight.glow(tile + x + 9, y + 14, 34, 0xffb446, 0.75 * a);
        alight.stamp(windowGlow, tile + x + 9, y + 16, 12, 24, a);
      });
      for (const [x, y, size, colour] of FLAGS) drawFlag(alight.g, tile + x, y, size, colour, t + x);
    }

    dragon.begin();
    dragon.root.position.set(wrap(500 - t * 62 - scroll * 0.18, -200, width + 200), 236 + sin(t * 0.9) * 30);
    drawDragon(dragon, t);

    front.begin();
    front.drift(t, { width, slide: scroll }, RAINDROPS, -210, 760, 4, (x, y, near) => front.g.moveTo(x, y).lineTo(x + 7 * near, y - 27 * near));
    front.g.stroke({ color: 0xcddeff, width: 1.6, alpha: 0.36, cap: 'round' });
    front.vignette(width, 0x080c28, 0.5);
  };
};

/** Far away, now and then: the sky lights up softly, and a bolt comes down behind the mountains. */
function drawLightning(live: LiveLayer, t: number, width: number): void {
  const turn = t / FLASH_EVERY;
  const chance = hash(floor(turn));
  const light = sin(PI * Math.min(1, (turn % 1) * 4));
  if (chance < 0.5 || light < 0.02) return;
  const x = width * (0.15 + chance * 0.64);
  live.glow(x, 90, 520, 0xd7e1ff, 0.38 * light);
  live.line([[x, 0], [x - 26, 62], [x + 10, 86], [x - 30, 168], [x - 4, 184], [x - 40, 290]], 0xfafaff, 5, 0.8 * light);
  live.line([[x + 10, 86], [x + 52, 140], [x + 44, 190]], 0xfafaff, 3, 0.65 * light);
}

// ------------------------------------------------------------------ the castle

function paintCastle(g: Ctx): void {
  const r = rng(7);
  const wall = (x: number, y: number, w: number, h: number, top = '#8d93ab', bottom = '#565c78') => paintWall(g, r, x, y, w, h, top, bottom);
  wall(470, 400, 420, 260);
  wall(560, 300, 220, 120, '#9aa0b8', '#666c88');
  wall(620, 214, 92, 100, '#a5abc2', '#70768f');
  paintRoof(g, 620, 202, 92, 96, ROOF.purple);
  for (const [x, y, w, h] of [[430, 300, 96, 360], [848, 290, 104, 370]] as const) {
    wall(x, y, w, h);
    paintRoof(g, x, y - 12, w, 104, ROOF.blue);
  }
  for (const [x, y, w] of [[520, 346, 54], [760, 346, 54]] as const) {
    wall(x, y, w, 70);
    paintRoof(g, x, y - 12, w, 66, ROOF.red);
  }
  // The outer wall runs on, past two more towers, to the next time round.
  wall(952, 520, TILE - 952 + 430, 140, '#7d84a0', '#505672');
  for (const [x, y, w, roof] of [[1232, 410, 78, ROOF.red], [1410, 370, 84, ROOF.blue]] as const) {
    wall(x, y, w, 250);
    paintRoof(g, x, y - 12, w, 78, roof);
  }
  paintGate(g);
  for (const [x, y] of WINDOWS) {
    g.fillStyle = NIGHT;
    g.fillRect(x, y, 18, 32);
    dot(g, x + 9, y, 9, NIGHT);
  }
}

/** A wall with its battlements, darker down one side. */
function paintWall(g: Ctx, r: () => number, x: number, y: number, w: number, h: number, top: string, bottom: string): void {
  g.fillStyle = fade(g, y, y + h, top, bottom);
  g.fillRect(x, y, w, h);
  for (let row = 0; row < h / 16; row++) {
    for (let col = 0; col < w / 30; col++) {
      if (r() > 0.4) continue;
      const left = x + col * 30 + (row % 2) * 12;
      g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.08)' : 'rgba(0,0,30,.12)';
      g.fillRect(left, y + row * 16, Math.min(27, x + w - left), 13);
    }
  }
  g.fillStyle = 'rgba(0,0,40,.22)';
  if (w < 300) g.fillRect(x + w * 0.7, y, w * 0.3, h);
  g.fillStyle = top;
  for (let i = 0; i < w / 24; i += 2) g.fillRect(x + i * 24, y - 15, Math.min(24, w - i * 24), 16);
}

function paintRoof(g: Ctx, x: number, y: number, w: number, h: number, colour: string): void {
  poly(g, [[x - 12, y], [x + w / 2, y - h], [x + w + 12, y]], colour);
  poly(g, [[x + w / 2, y - h], [x + w + 12, y], [x + w * 0.6, y]], 'rgba(0,0,40,.3)');
}

function paintGate(g: Ctx): void {
  g.fillStyle = NIGHT;
  g.beginPath();
  g.moveTo(618, 660);
  g.lineTo(618, 520);
  g.arc(670, 520, 52, PI, 0);
  g.lineTo(722, 660);
  g.fill();
  for (let i = 1; i < 5; i++) line(g, [[618 + i * 21, 660], [618 + i * 21, 486]], '#4a4f6b', 5);
}

function drawFlag(g: Graphics, x: number, y: number, size: number, colour: number, t: number): void {
  g.moveTo(x, y).lineTo(x, y - 44 * size).stroke({ color: 0xd5d9e6, width: 3 });
  const wave = (i: number) => sin(t * 7 - i * 0.8) * i * 0.75;
  const steps = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  const top = steps.flatMap((i) => [x + i * 6 * size, y - 44 * size + wave(i)]);
  const bottom = steps.reverse().flatMap((i) => [x + i * 6 * size, y - 22 * size - i * 0.6 + wave(i)]);
  g.poly([...top, ...bottom]).fill(colour);
}

// ------------------------------------------------------------------ the dragon

/** About its own middle, flying left. Now and then it breathes fire. */
function drawDragon(live: LiveLayer, t: number): void {
  const { g } = live;
  const flap = sin(t * 4.2) * 30;
  g.moveTo(-10, -8).quadraticCurveTo(20, -64 - flap, 92, -58 - flap * 1.4).quadraticCurveTo(66, -38 - flap * 0.6, 68, -14 - flap * 0.3).quadraticCurveTo(44, -22, 34, 4).fill(0x6a2f86);
  g.moveTo(-94, -14).quadraticCurveTo(-62, -34, -34, -14).quadraticCurveTo(10, -20, 52, 4).quadraticCurveTo(96, 14, 130, -6 + sin(t * 3) * 10)
    .quadraticCurveTo(92, 34, 40, 20).quadraticCurveTo(-10, 26, -42, 6).lineTo(-88, 2).fill(0xa04bc0);
  g.poly([-62, -24, -46, -44, -44, -20]).fill(0xffc928);
  live.dot(-72, -14, 4.5, 0xff3b4b);
  live.glow(-72, -14, 20, 0xff3c46, 0.9);
  const breath = max(0, sin(t * 1.1));
  if (breath < 0.1) return;
  for (let i = 0; i < 12; i++) {
    const u = (t * 1.6 + i / 12) % 1;
    live.glow(-96 - u * 110, -4 + u * 46 + sin(i * 3) * 11 * u, 12 + 26 * u, u < 0.4 ? 0xffeb8c : 0xff7828, (1 - u) * breath);
  }
}
