/** Pirate Cove: a green island with palms, a black-sailed ship firing its cannon, a leaping dolphin, and waves behind waves. */
import type { Texture } from 'pixi.js';
import type { LiveLayer } from '../../live.ts';
import { hash, rng } from '../../noise.ts';
import { ARTBOARD_HEIGHT, cloud, dot, everywhere, fade, line, oval, paint, poly, type Ctx } from '../../paint.ts';
import { passing, type LivingScene } from '../../scene.ts';
import { cloudsAdrift } from '../shared.ts';

const { sin, cos, max, PI } = Math;

/** A wave right across the screen: how high up it lies, how tall, how long, how fast, its colours, and its pace against the ground's 1. */
interface Wave {
  y: number;
  tall: number;
  long: number;
  speed: number;
  sea: number;
  foam: number;
  pace: number;
}
const FAR: Wave = { y: 486, tall: 4, long: 60, speed: 0.8, sea: 0x3aaed8, foam: 0.5, pace: 0.05 };
const MIDDLE: Wave = { y: 560, tall: 9, long: 74, speed: 1, sea: 0x2793c7, foam: 0.65, pace: 0.1 };
const NEAR: Wave = { y: 640, tall: 14, long: 96, speed: 1.15, sea: 0x1b7ab2, foam: 0.75, pace: 0.16 };
/** One point of a wave's outline every so many px. */
const STEP = 16;
const ISLAND_PACE = 0.06;
const SHIP_PACE = 0.08;

function wave({ g }: LiveLayer, { y, tall, long, speed, sea, foam, pace }: Wave, t: number, width: number, scroll: number): void {
  const height = (x: number) => {
    const at = x + scroll * pace;
    return y + sin(at / long + t * speed) * tall + sin(at / (long * 0.43) - t * speed * 1.3) * tall * 0.35;
  };
  const top: number[] = [];
  for (let x = 0; x <= width + STEP; x += STEP) top.push(x, height(x));
  g.poly([...top, width + STEP, ARTBOARD_HEIGHT, 0, ARTBOARD_HEIGHT]).fill(sea);
  for (let i = 0; i < top.length; i += 2) {
    if (i === 0) g.moveTo(top[0]!, top[1]! + 2);
    else g.lineTo(top[i]!, top[i + 1]! + 2);
  }
  g.stroke({ color: 0xffffff, width: 4, alpha: foam });
}

function palm(g: Ctx, x: number, y: number, size: number): void {
  g.save();
  g.translate(x, y);
  g.scale(size, size);
  for (let i = 0; i < 9; i++) {
    const u = i / 9;
    oval(g, 34 * u * u, -150 * u, 10 - u * 3, 10, i % 2 ? '#9a6b3f' : '#b98550');
  }
  g.translate(34, -152);
  for (let i = 0; i < 8; i++) {
    const a = -PI + (i * PI) / 7;
    const green = i % 2 ? '#2f9a4c' : '#4fbf5a';
    const [bendX, bendY, tipX, tipY] = [cos(a) * 55, sin(a) * 64 - 20, cos(a) * 92, sin(a) * 32 + 30];
    for (let j = 1; j < 10; j++) {
      const u = j / 9;
      const px = 2 * u * (1 - u) * bendX + u * u * tipX;
      const py = 2 * u * (1 - u) * bendY + u * u * tipY;
      line(g, [[px, py], [px + cos(a) * 7, py + 20]], green, 6);
    }
  }
  dot(g, -6, 8, 8, '#6b4528');
  dot(g, 8, 9, 8, '#7d5230');
  g.restore();
}

/** The green hill with a cave in it, on its own sandbank. */
function island(g: Ctx, x: number): void {
  g.save();
  g.translate(x, -14);
  oval(g, 180, 520, 260, 54, '#f5dc9a');
  const hill = new Path2D('M40 510Q90 380 160 372Q220 340 270 430Q320 470 340 510Z');
  g.save();
  g.fillStyle = fade(g, 350, 510, '#62c468', '#2f8a54');
  g.fill(hill);
  g.clip(hill);
  const r = rng(5);
  for (let i = 0; i < 60; i++) {
    const [px, py] = [40 + r() * 300, 370 + r() * 140];
    dot(g, px, py, 16, '#2f8a4c');
    dot(g, px - 4, py - 5, 10, '#7fd873');
  }
  g.restore();
  poly(g, [[120, 516], [150, 470], [180, 516]], '#2b2433');
  dot(g, 150, 498, 3, '#ffe27a');
  palm(g, 230, 500, 0.8);
  palm(g, 300, 512, 0.62);
  g.restore();
}

/** The black-sailed ship, 360 by 330. */
function pirateShip(g: Ctx): void {
  poly(g, [[20, 236], [60, 306], [286, 306], [338, 222], [292, 246], [66, 248]], fade(g, 222, 306, '#8a4f2c', '#4a2617'));
  for (let i = 0; i < 4; i++) line(g, [[36 + i * 8, 252 + i * 14], [312 - i * 9, 250 + i * 14]], 'rgba(30,10,0,.4)', 3);
  g.fillStyle = '#1b0f0a';
  for (let i = 0; i < 5; i++) g.fillRect(92 + i * 40, 262, 18, 15);
  for (const [x, y] of [[100, 60], [180, 24], [256, 66]] as const) line(g, [[x, 246], [x, y]], '#5c3520', 9);
  for (const [x, y, wide] of [[100, 84, 70], [180, 56, 92], [256, 92, 66]] as const) {
    for (const row of [0, 1]) blackSail(g, x, y + row * 74, wide * (0.85 + row * 0.25));
  }
  skull(g);
}

function blackSail(g: Ctx, x: number, y: number, wide: number): void {
  const [left, right] = [x - wide / 2, x + wide / 2];
  g.fillStyle = '#2b2638';
  g.fill(new Path2D(`M${left} ${y}H${right}Q${right + 16} ${y + 34} ${right + 2} ${y + 64}H${left + 2}Q${left + 14} ${y + 34} ${left} ${y}Z`));
  g.fillStyle = 'rgba(255,255,255,.08)';
  g.fillRect(left + 8, y + 5, 8, 56);
}

function skull(g: Ctx): void {
  dot(g, 182, 160, 15, '#fff');
  g.fillStyle = '#fff';
  g.fillRect(174, 170, 17, 10);
  dot(g, 176, 159, 4, '#ff3b4b');
  dot(g, 188, 159, 4, '#ff3b4b');
  line(g, [[158, 192], [206, 178]], '#fff', 5);
  line(g, [[158, 178], [206, 192]], '#fff', 5);
}

/** A dolphin, nose to the right, 130 by 70. */
function dolphin(g: Ctx): void {
  g.translate(66, 40);
  g.fillStyle = '#5f7f9c';
  g.fill(new Path2D('M-42 4Q0 -30 44 0Q58 2 62 8Q20 18 -42 4Z'));
  poly(g, [[-4, -17], [-18, -36], [14, -16]], '#5f7f9c');
  poly(g, [[-40, 4], [-64, -10], [-56, 8], [-62, 22]], '#5f7f9c');
  oval(g, 18, 7, 26, 5, '#dbe8f2', 0.1);
  dot(g, 40, -3, 2.6, '#111');
}

/** It lies out at sea, rocking, and now and then fires: a puff, and a ball in a long arc, too small and pale to be taken for one that's coming at you. */
function shipAtSea(live: LiveLayer, picture: Texture, t: number, x: number): void {
  const y = 442 + sin(t * 0.9) * 8;
  live.stamp(picture, x, y, 360, 330, 1, 0xffffff, sin(t * 0.7) * 0.035);
  const shot = ((t * 0.36) % 1) / 0.5;
  if (shot >= 1) return;
  live.smoke(t * 2, x - 130, y + 102, 6, -70, -36, 0xf5f5fa, 0.8 * (1 - shot), 8, 30);
  live.dot(x - 140 - shot * 420, y + 100 - sin(shot * PI) * 190 + shot * 90, 4, 0x3a4058, 0.7);
}

export const pirateCove: LivingScene | null = (set) => {
  set.sky('#2f9fe8', '#9fe2f7', '#fff3cf');
  const clouds = [2, 5, 8].map((seed) => set.keep(cloud(seed)));
  const shipPicture = set.keep(paint(360, 330, pirateShip));
  const dolphinPicture = set.keep(paint(130, 70, dolphin));
  const sky = set.live();
  const far = set.live();
  set.layer(ISLAND_PACE, (g) => everywhere(g, () => island(g, 120)), { top: 300, bottom: 570 });
  const middle = set.live();
  const near = set.live();
  const front = set.live(set.front);

  return ({ time: t, width, scroll }) => {
    const sunX = width * 0.75;
    sky.begin().glow(sunX, 190, 420, 0xfffacd, 0.95);
    sky.beams(t, sunX, 190, 14, 760, 2 * PI, 0xfffcdc, 0.25);
    sky.dot(sunX, 190, 52, 0xfffbe0);
    cloudsAdrift(sky, clouds, t, width, scroll * 0.03, [[90, 250, 1.2, 8, 0.95], [500, 190, 1, 6, 0.9], [980, 300, 1.4, 10, 0.95]]);
    sky.birds(((36 * t + 200) % (width + 400)) - 200, 220, t, 5, 1, 0xf8fbff);

    wave(far.begin(), FAR, t, width, scroll);
    for (let i = 0; i < 24; i++) {
      const shine = max(0, sin(t * 2.4 + i * 1.9));
      if (shine > 0) far.g.rect(sunX - 160 + hash(i) * 330, 494 + hash(i + 7) * 60, 20 + hash(i + 2) * 20, 3).fill({ color: 0xfffcd7, alpha: shine });
    }

    middle.begin();
    shipAtSea(middle, shipPicture, t, passing(960 + sin(t * 0.16) * 70, SHIP_PACE, scroll));
    near.begin();
    wave(near, MIDDLE, t, width, scroll);
    wave(near, NEAR, t, width, scroll);
    const leap = ((t * 0.3) % 1) / 0.6;
    if (leap < 1) middle.stamp(dolphinPicture, width * 0.32 + leap * 240, 590 - sin(leap * PI) * 130, 130, 70, 1, 0xffffff, -0.9 + leap * 1.9);

    front.begin().vignette(width, 0x0a3c6e, 0.25);
  };
};
