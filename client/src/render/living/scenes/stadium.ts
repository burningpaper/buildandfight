/**
 * Big Grudge's stadium (design: "Second boss"): purple stands full of fans
 * under a night sky, floodlights, his face on the big screen, and a wall of
 * adverts with stacks of tyres in front of it.
 *
 * It all sits higher than on the artboard, because here the floor you drive on
 * comes further up the screen, and rises as the camera pulls back in the fight.
 * The design's jets of flame along the wall are left out: in this fight, fire
 * is something to keep away from.
 */
import type { Texture } from 'pixi.js';
import type { LiveLayer } from '../live.ts';
import { TAU, hash, rng } from '../noise.ts';
import { ARTBOARD_HEIGHT, TILE, dot, everywhere, fade, line, oval, paint, poly, type Ctx } from '../paint.ts';
import { passing, type LivingScene } from '../scene.ts';

const { sin, cos, abs, floor, PI } = Math;
const PACE = { lamps: 0.12, stands: 0.2, wall: 0.4 } as const;

const FAN_COLOURS = ['#ff7a5c', '#ffd84d', '#5fb0ff', '#f4f6fb', '#7fe08a', '#ff8ac0', '#b48cff', '#ff9d4d'] as const;
const CONFETTI = [0xff7a5c, 0xffd84d, 0x5fb0ff, 0xf4f6fb, 0x7fe08a, 0xff8ac0, 0xb48cff, 0xff9d4d] as const;
const SKIN = ['#f2c6a0', '#c98d62', '#8a5a3c', '#e8b088'] as const;

const STANDS = { top: 206, firstRow: 232, rowEvery: 27, rows: 8 } as const;
/** Fans in a row, across one tile. */
const FANS_ACROSS = 80;
/** The fans jump up in this many groups, one after another. */
const FAN_GROUPS = 5;
const FAN_JUMP = 7;
/** How far the rows curve up, and where across the tile they are lowest: the middle of an iPad's screen. */
const BOW = { rise: 34, lowest: 597 } as const;

const WALL = { top: 446, foot: 530, stripe: 508, advertWide: 210 } as const;
const ADVERTS = [['CRUNCH!', '#e2372f'], ['BOLT OIL', '#26305e'], ['VROOM', '#e89a17'], ['TURBO TYRES', '#1f7f8c']] as const;
/** Stacks of tyres: where each stands, and how many are in it. */
const TYRE_STACKS = [[20, 5], [68, 4], [116, 3], [1130, 5], [1178, 4]] as const;

/** Floodlights, and the big screen, along two tiles. `lean`: which way a lamp points. */
const LAMPS = [{ x: 120, lean: -1 }, { x: 1074, lean: 1 }, { x: 1920, lean: -1 }, { x: 2640, lean: 1 }] as const;
const LAMP = { y: 160, width: 130, height: 330 } as const;
const BEAM = { length: 640, width: 176 } as const;
const SCREEN = { x: 330, y: 306, width: 264, height: 146 } as const;

/** How much higher the stands are at x than at their lowest. It comes round every tile. */
export const standsBow = (x: number): number => (-BOW.rise * (1 - cos(((x - BOW.lowest) / TILE) * TAU))) / 2;
const rowY = (row: number): number => STANDS.firstRow + row * STANDS.rowEvery;

/** A line along the whole stand, following its curve. */
function curved(y: number): [number, number][] {
  const points: [number, number][] = [];
  for (let x = 0; x <= TILE; x += 10) points.push([x, y + standsBow(x)]);
  return points;
}

function stands(g: Ctx): void {
  poly(g, [[0, WALL.foot], ...curved(STANDS.top), [TILE, WALL.foot]], fade(g, STANDS.top - BOW.rise, WALL.foot, '#2b2a5e', '#1a1840'));
  g.lineCap = 'butt';
  for (let row = 0; row < STANDS.rows; row++) line(g, curved(rowY(row) + 11), row % 2 ? '#3a3878' : '#323069', 7);
  for (const x of [210, 630, 1050, 1470]) {
    const top = STANDS.top + standsBow(x);
    poly(g, [[x - 9, top], [x + 9, top], [x + 15, WALL.foot], [x - 15, WALL.foot]], '#4a478c');
  }
  line(g, curved(STANDS.top - 4), '#6f6bc0', 9);
  line(g, curved(STANDS.top - 7), '#a9a4f0', 3);
}

/** Every fifth fan, all over the stands. The groups together fill them. */
function fans(g: Ctx, group: number): void {
  everywhere(g, () => {
    const r = rng(40 + group);
    for (let row = 0; row < STANDS.rows; row++) {
      for (let seat = 0; seat < FANS_ACROSS; seat++) {
        if ((seat + row * 2) % FAN_GROUPS !== group || r() < 0.07) continue;
        const x = seat * (TILE / FANS_ACROSS) + (row % 2) * 10 + r() * 6;
        g.save();
        g.translate(x, rowY(row) + standsBow(x) + r() * 3);
        g.scale(0.82 + row * 0.035, 0.82 + row * 0.035);
        fan(g, r);
        g.restore();
      }
    }
  });
  // The rows at the back are further into the dark.
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = fade(g, STANDS.top, WALL.top, 'rgba(20,14,70,.55)', 'rgba(20,14,70,.12)');
  g.fillRect(0, 0, TILE, ARTBOARD_HEIGHT);
}

/** Head and shoulders, perhaps with arms up, a cap, or a sign. */
function fan(g: Ctx, r: () => number): void {
  const pick = <T>(from: readonly T[]): T => from[floor(r() * from.length)]!;
  const [shirt, skin] = [pick(FAN_COLOURS), pick(SKIN)];
  g.fillStyle = shirt;
  g.beginPath();
  g.ellipse(0, 11, 9, 10, 0, PI, TAU);
  g.rect(-9, 10, 18, 8);
  g.fill();
  if (r() < 0.5) for (const side of [-1, 1]) line(g, [[7 * side, 6], [12 * side, -8]], skin, 3.4);
  dot(g, 0, -3, 6.2, skin);
  if (r() < 0.4) {
    g.fillStyle = pick(FAN_COLOURS);
    g.beginPath();
    g.arc(0, -4.5, 6.4, PI, TAU);
    g.fill();
  }
  if (r() < 0.05) {
    g.fillStyle = '#fff';
    g.fillRect(-15, -25, 30, 13);
    g.fillStyle = shirt;
    g.fillRect(-11, -21, 22, 4);
  }
}

/** The wall of adverts, with the arena's floor running up to it. */
function wall(g: Ctx): void {
  const { top, foot, stripe, advertWide } = WALL;
  g.fillStyle = fade(g, foot, 640, '#7d4c2c', '#9a6238');
  g.fillRect(0, foot - 2, TILE, ARTBOARD_HEIGHT);
  g.fillStyle = fade(g, top, foot - 6, '#c9cfe2', '#6a7294');
  g.fillRect(0, top, TILE, foot - top);
  g.fillStyle = '#fff';
  g.fillRect(0, top, TILE, 6);
  g.font = "27px 'Lilita One', sans-serif";
  g.textAlign = 'center';
  for (let i = 0; i < TILE / advertWide; i++) {
    const [words, colour] = ADVERTS[i % ADVERTS.length]!;
    const x = i * advertWide;
    g.fillStyle = colour;
    g.fillRect(x + 8, top + 12, advertWide - 12, 44);
    g.fillStyle = 'rgba(255,255,255,.18)';
    g.fillRect(x + 8, top + 12, advertWide - 12, 8);
    g.fillStyle = '#fff';
    g.fillText(words, x + advertWide / 2 + 2, top + 45);
    g.fillStyle = 'rgba(0,0,30,.35)';
    g.fillRect(x, top, 4, foot - top);
  }
  hazardStripe(g, stripe, foot - 4);
  everywhere(g, () => {
    for (const [x, count] of TYRE_STACKS) for (let i = 0; i < count; i++) tyre(g, x + (i % 2) * 3, foot + 6 - i * 17);
  });
}

function hazardStripe(g: Ctx, top: number, foot: number): void {
  const [every, slant] = [35, foot - top];
  g.fillStyle = '#ffc928';
  g.fillRect(0, top, TILE, slant);
  for (let x = -every; x < TILE; x += every) poly(g, [[x, foot], [x + slant, top], [x + slant + 16, top], [x + 16, foot]], '#1b1d30');
}

/** One tyre lying flat. */
function tyre(g: Ctx, x: number, y: number): void {
  oval(g, x, y, 25, 13, '#0f1119');
  oval(g, x, y - 5, 25, 11, '#2b2f40');
  oval(g, x, y - 5, 12, 5, '#0a0b12');
  line(g, [[x - 20, y - 9], [x - 6, y - 14]], 'rgba(255,255,255,.22)', 2.5);
}

/** A mast with eight lamps on it, leaning towards the arena. */
function floodlight(g: Ctx, lean: number): void {
  const x = LAMP.width / 2;
  line(g, [[x, 60], [x, LAMP.height]], '#1a1c3a', 13);
  line(g, [[x - 3, 60], [x - 3, LAMP.height]], '#575aa0', 3);
  g.translate(x, 46);
  g.rotate(lean * 0.12);
  g.fillStyle = '#23264a';
  g.fillRect(-52, -34, 104, 62);
  for (const [bx, by] of BULBS) dot(g, bx, by, 10.5, '#fffbe6');
}
const BULBS = [-18, 11].flatMap((y) => [-39, -13, 13, 39].map((x) => [x, y] as const));

function drawLamps(live: LiveLayer, masts: readonly [Texture, Texture], scroll: number): void {
  for (const { x, lean } of LAMPS) {
    const at = passing(x, PACE.lamps, scroll);
    live.stamp(masts[lean < 0 ? 0 : 1], at, LAMP.y - 46 + LAMP.height / 2, LAMP.width, LAMP.height);
    for (const [bx, by] of BULBS) live.glow(at + bx, LAMP.y + by + bx * lean * 0.12, 38, 0xfffad7, 0.5);
  }
}

/** A beam of light, bright at its left end, where the lamp is. */
function beam(g: Ctx): void {
  const gradient = g.createLinearGradient(0, 0, BEAM.length, 0);
  gradient.addColorStop(0, 'rgba(255,250,220,.4)');
  gradient.addColorStop(1, 'rgba(255,250,220,0)');
  poly(g, [[0, BEAM.width / 2 - 4], [BEAM.length, 0], [BEAM.length, BEAM.width], [0, BEAM.width / 2 + 4]], gradient);
}

/** The beams sweep slowly over the arena. */
function drawBeams(live: LiveLayer, texture: Texture, t: number, scroll: number): void {
  for (const { x, lean } of LAMPS) {
    const turn = PI / 2 + lean * (0.42 + 0.2 * sin(t * 0.6 + lean));
    const at = passing(x, PACE.lamps, scroll);
    live.stamp(texture, at + (cos(turn) * BEAM.length) / 2, LAMP.y + (sin(turn) * BEAM.length) / 2, BEAM.length, BEAM.width, 0.8, 0xffffff, turn);
  }
}

/** The big screen with Big Grudge's teeth on it. His eyes are drawn live, so they can blink. */
function bigScreen(g: Ctx): void {
  g.fillStyle = '#15172f';
  g.fillRect(0, 0, SCREEN.width, SCREEN.height);
  g.fillStyle = '#5a5fa8';
  g.fillRect(0, 0, SCREEN.width, 5);
  g.translate(10, 10);
  g.fillStyle = fade(g, 0, 126, '#3a0f2c', '#8a1f2a');
  g.fillRect(0, 0, 244, 126);
  for (let x = 22; x < 220; x += 22) {
    poly(g, [[x, 70], [x + 22, 70], [x + 11, 86]], '#fff');
    poly(g, [[x + 11, 96], [x, 110], [x + 22, 110]], '#dfe4f2');
  }
  g.fillStyle = 'rgba(0,0,0,.16)';
  for (let y = 0; y < 126; y += 6) g.fillRect(0, y, 244, 2);
}

function drawScreen(live: LiveLayer, texture: Texture, t: number, scroll: number): void {
  const x = passing(SCREEN.x, PACE.stands, scroll);
  live.stamp(texture, x, SCREEN.y, SCREEN.width, SCREEN.height);
  const open = sin(t * 2.2) > -0.75;
  for (const side of [-1, 1]) {
    const [ex, ey] = [x + side * 50, SCREEN.y - 17];
    // Outer corners up, inner corners down: cross.
    live.g.poly([ex + side * 36, ey - 21, ex - side * 36, ey, ex - side * 28, ey + 10, ex + side * 28, ey + 10]).fill(open ? 0xff3b4b : 0x4a1420);
    if (!open) continue;
    live.glow(ex, ey, 48, 0xff3c3c, 0.6);
    live.dot(ex + sin(t * 0.9) * 13, ey + 1, 6, 0xffe9a8);
  }
}

/** Little flashes of cameras in the crowd. */
function cameraFlashes(live: LiveLayer, t: number, width: number): void {
  for (let i = 0; i < 12; i++) {
    const turn = t * 2.3 + i * 0.61;
    const n = floor(turn);
    const u = turn % 1;
    if (u >= 0.25) continue;
    const x = hash(n + i * 31) * width;
    const y = STANDS.firstRow + hash(n * 3 + i) * 190;
    live.glow(x, y, 24, 0xffffff, 1 - u * 4);
    live.dot(x, y, 3, 0xffffff);
  }
}

const FIREWORK_COLOURS = [0xff785a, 0xffdc5a, 0x78c8ff, 0xff8cdc, 0x96ffa0] as const;
const FIREWORK = { every: 3.4, sparks: 26, size: 92 } as const;

/** A rocket goes up behind the stands, then bursts into a ring of sparks. */
function firework(live: LiveLayer, t: number, width: number, i: number): void {
  const turn = t / FIREWORK.every + i * 0.5;
  const n = floor(turn);
  const u = turn % 1;
  const x = width * (0.2 + hash(n * 3 + i) * 0.6);
  const y = 60 + hash(n * 7 + i) * 90;
  if (u < 0.22) {
    const up = STANDS.top - (STANDS.top - y) * (u / 0.22);
    live.line([[x, up + 24], [x, up]], 0xfff0be, 3, u / 0.22);
    return;
  }
  const v = (u - 0.22) / 0.78;
  const colour = FIREWORK_COLOURS[floor(hash(n + i * 9) * FIREWORK_COLOURS.length)]!;
  const r = FIREWORK.size * (1 - (1 - v) ** 3);
  live.glow(x, y, r * 1.5, colour, 0.35 * (1 - v));
  for (let k = 0; k < FIREWORK.sparks; k++) {
    const a = (k / FIREWORK.sparks) * TAU;
    const out = r * (k % 2 ? 1 : 0.62);
    const [px, py] = [x + cos(a) * out, y + sin(a) * out + v * v * 46];
    live.line([[px, py], [px - cos(a) * 13 * (1 - v), py - sin(a) * 13 * (1 - v)]], k % 3 ? colour : 0xffffeb, 3.2 * (1 - v) + 0.6, 1 - v);
  }
}

/** A piece of confetti, turning over as it falls. */
function confetti(live: LiveLayer, t: number, x: number, y: number, near: number, i: number): void {
  const [dx, dy] = [cos(t * 2 + i) * 4 * near, sin(t * 2 + i) * 4 * near];
  live.line([[x - dx, y - dy], [x + dx, y + dy]], CONFETTI[i % CONFETTI.length]!, 1 + 5 * near * abs(cos(t * 4 + i)));
}

export const stadium: LivingScene = (set) => {
  set.sky('#0a0b2c', '#2a1f66', '#6a3a8c');
  const sky = set.live();
  set.layer(PACE.stands, stands, { top: 160, bottom: 560 });
  const crowd = Array.from({ length: FAN_GROUPS }, (_, group) => set.layer(PACE.stands, (g) => fans(g, group), { top: 160, bottom: 460 }));
  const rest = crowd[0]!.y;
  const display = set.live();
  set.layer(PACE.wall, wall, { top: 440 });
  const light = set.live();
  const front = set.live(set.front);
  const mast = (lean: number) => set.keep(paint(LAMP.width, LAMP.height, (g) => floodlight(g, lean)));
  const masts = [mast(-1), mast(1)] as const;
  const beamTexture = set.keep(paint(BEAM.length, BEAM.width, beam));
  const screen = set.keep(paint(SCREEN.width, SCREEN.height, bigScreen));

  return ({ time: t, width, scroll }) => {
    sky.begin();
    sky.drift(t, { width, slide: 0 }, 50, 0, 0, 7, (x, y, near) => sky.dot(x, y * 0.24, near * 1.5, 0xffffff, 0.25 + 0.5 * abs(sin(t * 1.3 + x))));
    for (let i = 0; i < 2; i++) firework(sky, t, width, i);
    drawLamps(sky, masts, scroll);
    crowd.forEach((group, k) => (group.y = rest - abs(sin(t * 3.6 + k * 1.26)) * FAN_JUMP));
    display.begin();
    cameraFlashes(display, t, width);
    drawScreen(display, screen, t, scroll);
    light.begin();
    drawBeams(light, beamTexture, t, scroll);
    front.begin();
    front.drift(t, { width, slide: scroll * 0.3 }, 45, 12, 46, 6, (x, y, near, i) => confetti(front, t, x, y, near, i));
    front.vignette(width, 0x0a0528, 0.5);
  };
};
