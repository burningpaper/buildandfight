/**
 * The Mothership: inside an alien spaceship. Metal walls, a big window on to
 * space with a planet in it and stars streaming by, and the ship's reactor,
 * a glowing column with rings of light spinning round it, among screens that
 * hang in the air. From the design's LevelMothership.
 */
import type { LiveLayer } from '../../live.ts';
import { TAU, hash, wrap } from '../../noise.ts';
import { TILE, dot, everywhere, fade, glow, line, oval, poly, type Ctx } from '../../paint.ts';
import { passing, type LivingScene } from '../../scene.ts';

const { sin, cos, floor, max, min, PI } = Math;
type Point = readonly [number, number];
/** How fast the walls, the reactor and the screens slide, against the ground's 1. */
const PACE = { walls: 0.1, reactor: 0.18, screens: 0.28 } as const;
const PANEL = TILE / 10;
/** The window: its middle, and half its size. Its ends are points. */
const WINDOW = { x: 255, y: 400, wide: 185, flat: 125, tall: 140 } as const;
const PANE: readonly Point[] = [[-WINDOW.wide, 0], [-WINDOW.flat, -WINDOW.tall], [WINDOW.flat, -WINDOW.tall], [WINDOW.wide, 0], [WINDOW.flat, WINDOW.tall], [-WINDOW.flat, WINDOW.tall]];
const STARS = 46;
const REACTOR = { x: 860, y: 420 } as const;
const ORBITS = [0xb98cff, 0x7df3ff, 0xff8ae0] as const;
/** Each orbit is most of a ring, in this many pieces. */
const ORBIT = { length: 4.6, steps: 22 } as const;
const SCREENS: readonly Point[] = [[560, 330], [1100, 330], [560, 520], [1100, 500]];
const BOTH = [0, TILE] as const;

export const mothership: LivingScene = (set) => {
  set.sky('#141a38', '#26305c', '#141a38');
  set.layer(PACE.walls, (g) => {
    for (let i = 0; i < TILE / PANEL; i++) wall(g, i * PANEL);
    everywhere(g, () => pane(g));
  });
  const stars = set.live();
  set.layer(PACE.reactor, (g) => everywhere(g, () => caps(g)), { top: 180, bottom: 670 });
  const live = set.live();
  const front = set.live(set.front);

  return ({ time: t, width, scroll }) => {
    stars.begin();
    for (const tile of BOTH) {
      const x = passing(WINDOW.x + tile, PACE.walls, scroll);
      if (onScreen(x, WINDOW.wide, width)) streaming(stars, x, t);
    }

    live.begin();
    for (const tile of BOTH) {
      const x = passing(REACTOR.x + tile, PACE.reactor, scroll);
      if (onScreen(x, 380, width)) reactor(live, x, REACTOR.y, t);
      SCREENS.forEach(([sx, y], i) => {
        const at = passing(sx + tile, PACE.screens, scroll);
        if (onScreen(at, 60, width)) hologram(live, at, y, i, t);
      });
    }

    front.begin();
    front.drift(t, { width, slide: scroll }, 34, 7, -9, 5, (x, y, near, i) => {
      front.glow(x, y, 11 * near, i % 2 ? 0xbe82ff : 0x78f0ff, 0.6);
      front.dot(x, y, 1.6 * near, 0xffffff);
    });
    front.vignette(width, 0x05031e, 0.5);
  };
};

const onScreen = (x: number, half: number, width: number): boolean => x > -half && x < width + half;

// ---------------------------------------------------------------- painted once

function wall(g: Ctx, x: number): void {
  const [top, bottom] = [150, 690];
  poly(g, [[x, top], [x + PANEL - 22, top], [x + PANEL - 34, bottom], [x + 12, bottom]], fade(g, top, bottom, '#323e70', '#1f284c'));
  line(g, [[x, top], [x + 12, bottom]], 'rgba(160,190,255,.35)', 3);
  for (let y = top + 36; y + 58 < bottom; y += 84) {
    g.fillStyle = 'rgba(0,0,20,.22)';
    g.fillRect(x + 22, y, PANEL - 64, 58);
    g.fillStyle = 'rgba(140,170,255,.10)';
    g.fillRect(x + 22, y, PANEL - 64, 4);
  }
}

/** The window: space, with a blue planet low in it. The stars stream past in front. */
function pane(g: Ctx): void {
  const shape = PANE.map(([x, y]): Point => [WINDOW.x + x, WINDOW.y + y]);
  const outline = () => {
    g.beginPath();
    shape.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
  };
  g.save();
  outline();
  g.clip();
  g.fillStyle = fade(g, WINDOW.y - WINDOW.tall, WINDOW.y + WINDOW.tall, '#04051a', '#14123f', '#3a1d5c');
  g.fillRect(WINDOW.x - WINDOW.wide, WINDOW.y - WINDOW.tall, WINDOW.wide * 2, WINDOW.tall * 2);
  glow(g, 300, 470, 220, '90,190,255', 0.5);
  dot(g, 310, 520, 130, '#2f7fd8');
  for (const [x, y, r] of [[260, 460, 34], [340, 480, 44], [300, 530, 40]] as const) oval(g, x, y, r * 1.15, r * 0.85, '#46b35d');
  dot(g, 350, 560, 140, 'rgba(0,0,40,.32)');
  g.restore();
  outline();
  g.strokeStyle = '#7d8cc4';
  g.lineWidth = 11;
  g.stroke();
}

/** What holds the reactor at its top and its bottom. */
function caps(g: Ctx): void {
  g.fillStyle = fade(g, 190, 660, '#4a5590', '#2a3260');
  g.fillRect(REACTOR.x - 74, 190, 148, 66);
  g.fillRect(REACTOR.x - 74, 592, 148, 66);
}

// ---------------------------------------------------------------- drawn every frame

function streaming(live: LiveLayer, cx: number, t: number): void {
  for (let i = 0; i < STARS; i++) {
    const near = 0.3 + hash(i + 2) * 0.7;
    const y = (hash(i + 9) - 0.5) * 2 * (WINDOW.tall - 10);
    // How wide the window is at this height, clear of its frame.
    const half = WINDOW.wide - 12 - (Math.abs(y) / WINDOW.tall) * (WINDOW.wide - WINDOW.flat);
    const x = wrap(hash(i) * 2 * half - t * 70 * near, -half, half);
    const behindPlanet = (x - 55) ** 2 + (y - 120) ** 2 < 134 ** 2;
    if (!behindPlanet) live.line([[cx + x, WINDOW.y + y], [cx + min(half, x + 16 * near), WINDOW.y + y]], 0xffffff, near * 2, near * 0.8);
  }
  live.line([[cx, WINDOW.y - WINDOW.tall + 5], [cx, WINDOW.y + WINDOW.tall - 5]], 0x5c6aa4, 6);
}

function reactor(live: LiveLayer, x: number, y: number, t: number): void {
  const pulse = 0.7 + 0.3 * sin(t * 2.4);
  live.glow(x, y, 380, 0xbe5aff, 0.6 * pulse);
  for (const [half, colour, alpha] of [[46, 0x8c3cff, 0.5], [30, 0xc896ff, 0.5 * pulse], [15, 0xffe1ff, pulse]] as const) {
    live.g.rect(x - half, 254, half * 2, 340).fill({ color: colour, alpha });
  }
  for (let i = 0; i < 9; i++) {
    const up = (t * 0.5 + i / 9) % 1;
    live.g.ellipse(x, 256 + up * 336, 62, 13).stroke({ color: 0xf5cdff, width: 5, alpha: sin(up * PI) });
  }
  ORBITS.forEach((colour, k) => orbit(live, x, y, k, colour, t));
  for (let i = 0; i < 4; i++) spark(live, x, y, t * 9 + i * 5);
}

function orbit(live: LiveLayer, cx: number, cy: number, k: number, colour: number, t: number): void {
  const turn = t * (0.6 + k * 0.25) * (k % 2 ? -1 : 1) + k;
  const [a, b] = [150 + k * 18, 48 + k * 10];
  const at = (angle: number): Point => {
    const [x, y] = [cos(angle) * a, sin(angle) * b];
    return [cx + x * cos(turn) - y * sin(turn), cy + x * sin(turn) + y * cos(turn)];
  };
  live.line(Array.from({ length: ORBIT.steps + 1 }, (_, i) => at((i / ORBIT.steps) * ORBIT.length)), colour, 7, 0.65);
  live.dot(...at(0), 10, 0xffffff);
}

/** A crooked flash from the middle, a new one every time `beat` passes a whole number. */
function spark(live: LiveLayer, x: number, y: number, beat: number): void {
  const which = floor(beat);
  const angle = hash(which) * TAU;
  const points: Point[] = [[x, y]];
  for (let j = 1; j < 6; j++) points.push([x + cos(angle) * j * 34 + (hash(which + j) - 0.5) * 32, y + sin(angle) * j * 28 + (hash(which + j + 9) - 0.5) * 32]);
  live.line(points, 0xebd7ff, 3, (1 - (beat - which)) * 0.8);
}

/** A screen hanging in the air: a wave running across it, or a dial turning. */
function hologram(live: LiveLayer, x: number, y: number, i: number, t: number): void {
  const bright = 0.45 + 0.2 * sin(t * 3 + i);
  live.g.rect(x - 52, y - 36, 104, 72).fill({ color: 0x5ae6ff, alpha: bright * 0.28 }).stroke({ color: 0x8cf5ff, width: 2.5, alpha: bright + 0.25 });
  if (i % 2) {
    live.line(Array.from({ length: 14 }, (_, j): Point => [x - 44 + j * 6.8, y + sin(j * 0.9 + t * 5 + i) * 18 * max(0.25, hash(j + i))]), 0xa8f6ff, 2.5);
    return;
  }
  for (const [r, length, from] of [[21, 4.4, t + i], [12, 3.6, i - t * 1.4]] as const) {
    live.line(Array.from({ length: 13 }, (_, j): Point => [x + cos(from + (j / 12) * length) * r, y + sin(from + (j / 12) * length) * r]), 0xa8f6ff, 2.5);
  }
}
