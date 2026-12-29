/** Moon Base: a glowing nebula, twinkling stars, the Earth turning, a satellite going round it, and shooting stars. */
import { Container, Graphics, Sprite, TilingSprite } from 'pixi.js';
import { TAU, hash, rng } from '../noise.ts';
import { TILE, dot, everywhere, fade, glow, oval, paint, ridge } from '../paint.ts';
import type { LivingScene } from '../scene.ts';
import { glint } from './shared.ts';

const { sin, cos, abs } = Math;
/** The Earth: how big, how high, and how far round its picture goes before it repeats. */
const EARTH = { r: 88, y: 300, round: 380 } as const;

export const moonBase: LivingScene = (set) => {
  set.sky('#05061a', '#141a4a', '#2c2f6b');
  set.layer(0.008, (g) => everywhere(g, () => {
    const r = rng(5);
    for (let i = 0; i < 60; i++) {
      const u = r();
      glow(g, u * TILE, 295 + 165 * cos(u * TAU) + (r() - 0.5) * 190, 90 + r() * 130, ['120,80,220', '60,120,230', '220,90,190', '70,190,220'][i % 4]!, 0.13);
    }
    for (let i = 0; i < 700; i++) {
      const u = r();
      const inBand = r() < 0.55;
      dot(g, u * TILE, inBand ? 295 + 165 * cos(u * TAU) + (r() - 0.5) * 150 : r() * 640, 0.5 + r() * 1.1, `rgba(255,255,255,${0.3 + r() * 0.6})`);
    }
  }));
  const stars = set.live();

  const map = set.keep(paint(EARTH.round, 200, (g) => {
    g.fillStyle = fade(g, 0, 200, '#4f9cf5', '#2766d3');
    g.fillRect(0, 0, EARTH.round, 200);
    everywhere(g, () => {
      const r = rng(3);
      for (let i = 0; i < 9; i++) {
        const [x, y, q, s] = [r() * EARTH.round, 24 + r() * 150, 24 + r() * 34, r()];
        for (let j = 0; j < 7; j++) dot(g, x + cos(j * 2 + s) * q * 0.6, y + sin(j * 3) * q * 0.4, q * 0.5, j % 3 ? '#46b35d' : '#8fcf6a');
      }
      for (let i = 0; i < 16; i++) oval(g, hash(i) * EARTH.round, hash(i + 20) * 200, 34 + hash(i + 40) * 26, 5, 'rgba(255,255,255,.75)', -0.1);
    }, EARTH.round);
  }, { repeat: true }));
  const globe = new TilingSprite({ texture: map, width: EARTH.r * 2, height: EARTH.r * 2 });
  globe.tileScale.set(1 / 1.25);
  globe.tilePosition.y = -12;
  const disc = new Graphics().circle(EARTH.r, EARTH.r, EARTH.r).fill(0xffffff);
  const earth = new Container();
  earth.addChild(globe, disc);
  globe.mask = disc;
  const shade = new Sprite(set.keep(paint(180, 180, (g) => {
    const gradient = g.createRadialGradient(56, 52, 20, 90, 90, 112);
    gradient.addColorStop(0, 'rgba(255,255,255,.30)');
    gradient.addColorStop(0.55, 'rgba(0,10,50,0)');
    gradient.addColorStop(1, 'rgba(0,5,40,.85)');
    g.fillStyle = gradient;
    g.beginPath();
    g.arc(90, 90, 88.5, 0, TAU);
    g.fill();
  }, { scale: 2 })));
  shade.scale.set(0.5);
  set.back.addChild(earth, shade);
  const orbit = set.live();
  set.layer(0.1, (g) => ridge(g, { y: 590, h: 150, w: 150, seed: 6, top: '#4d5488', bottom: '#6f78a8', sharp: true, rim: 'rgba(200,215,255,.7)' }));
  const front = set.live(set.front);

  return ({ time: t, width, scroll }) => {
    const ex = width * 0.64 - scroll * 0.003;
    const ey = EARTH.y;
    stars.begin().glow(ex, ey, 185, 0x6eb4ff, 0.8);
    for (let i = 0; i < 46; i++) {
      const a = 0.5 + 0.5 * sin(t * (1 + hash(i)) * 1.6 + i * 3);
      glint(stars, hash(i) * width, hash(i + 60) * 520, 2 + 6 * a * hash(i + 9), 0xdcebff, a * 0.8);
    }
    earth.position.set(ex - EARTH.r, ey - EARTH.r);
    globe.tilePosition.x = -((t * 9) % EARTH.round);
    shade.position.set(ex - 90, ey - 90);

    orbit.begin();
    const o = t * 0.35;
    const [qx, qy] = [ex + cos(o) * 150, ey + sin(o) * 40];
    // Round the back of the Earth, it's out of sight.
    if (sin(o) > 0 || abs(cos(o)) > 0.62) {
      const at = (dx: number, dy: number): [number, number] => [qx + dx * cos(0.4) - dy * sin(0.4), qy + dx * sin(0.4) + dy * cos(0.4)];
      const box = (x: number, y: number, w: number, h: number, colour: number) => orbit.g.poly([...at(x, y), ...at(x + w, y), ...at(x + w, y + h), ...at(x, y + h)]).fill(colour);
      box(-7, -5, 14, 10, 0xd9dfef);
      box(-28, -4, 18, 8, 0x5c8ff0);
      box(10, -4, 18, 8, 0x5c8ff0);
      if (sin(t * 6) > 0.6) orbit.glow(qx, qy, 13, 0xff5a5a, 1);
    }
    for (let i = 0; i < 3; i++) {
      const u = (t * 0.23 + i * 0.37) % 1;
      if (u >= 0.34) continue;
      const v = u / 0.34;
      const [x, y] = [width * (0.17 + i * 0.32) + v * 260, 60 + i * 26 + v * 120];
      // A tail in four lengths, each fainter.
      for (let k = 0; k < 4; k++) orbit.line([[x - k * 28, y - k * 12.5], [x - (k + 1) * 28, y - (k + 1) * 12.5]], 0xffffff, 3, (1 - v) * (1 - k / 4));
    }

    front.begin();
    front.drift(t, { width, slide: scroll * 0.25 }, 34, 6, -5, 6, (x, y, near) => front.dot(x, 480 + y * 0.4, near * 2, 0xe1e8ff, 0.45));
    front.vignette(width, 0x020214, 0.5);
  };
};

