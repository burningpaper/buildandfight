/**
 * Giant's Playroom: a wall of striped, starry paper with windows, shelves and
 * pictures along it, a mobile of planets, a paper plane, and sunbeams full of
 * dust. Everything is far bigger than you.
 *
 * The wall slides slowly, being so far off; the mobile hangs nearer; and big
 * pale toys stand on the floor in between. They're all washed out next to the
 * toys you drive on, so nobody tries to land on one.
 */
import { Container, Sprite, TilingSprite, type Texture } from 'pixi.js';
import type { LiveLayer } from '../live.ts';
import { rng, wrap } from '../noise.ts';
import { ARTBOARD_HEIGHT, PAINT_SCALE, TILE, cloud, dot, everywhere, fade, glow, line, oval, paint, poly, type Ctx } from '../paint.ts';
import { passing, type LivingScene, type SceneSet } from '../scene.ts';

const { sin, cos, PI, floor } = Math;
const PACE = { wall: 0.12, mobile: 0.2, toys: 0.3, plane: 0.05 } as const;

/** Where the wall meets the floor. Just above the road's own edge on flat ground, so the skirting board shows. */
const WALL_FOOT = 546;
const SKIRTING = 40;
const STRIPES = 18;
const STARS = 78;
/** Stars on the same stripe are at least this far apart. */
const STAR_GAP = 34;
/** Where the nearer floorboards begin, which slide faster than the wall. */
const NEAR_FLOOR = 566;
/** Lines across the floor, closer together the further off they are. */
const FAR_BOARDS = [546] as const;
const NEAR_BOARDS = [566, 600, 650, 730] as const;

/** Things hung on the wall, by their middles, one round of the wall being two tiles. */
const WALL = { windows: [525, 2150], teddyShelf: 1010, picture: 1510, toyShelf: 2690, ruler: 3110 } as const;
const MOBILES = [810, 2560] as const;
/** The window as it's drawn: its middle, and where its glass is. */
const WINDOW = { middle: 525, left: 410, top: 140, width: 230, height: 234 } as const;
const FRAME = { left: 380, top: 118, width: 290, height: 282 } as const;
const CLOUD_TILE = 460;
const CLOUD_SPEED = 10;

/** x, distance and size of each planet: the design's four. Only the yellow one has a ring. */
const PLANETS = [
  { colour: 0xff8a3d, r: 20, ring: false },
  { colour: 0x3d8bff, r: 24, ring: false },
  { colour: 0xffc928, r: 17, ring: true },
  { colour: 0xd1459a, r: 15, ring: false },
] as const;
const STRING = 0x8a7a6a;
/** Which way the sun slants in: down and to the left. */
const SUN_TILT = 0.42;

// ------------------------------------------------------------------ the wall and the floor

function star(g: Ctx, x: number, y: number): void {
  const points = Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 ? 5 : 12;
    return [x + cos(i * 0.628) * r, y + sin(i * 0.628) * r] as const;
  });
  poly(g, points, 'rgba(255,140,90,.26)');
}

/** Which stripe each star is on, and how far down, with no two on top of each other. */
function scatterStars(): (readonly [number, number])[] {
  const r = rng(4);
  const stars: (readonly [number, number])[] = [];
  for (let i = 0; i < STARS; i++) {
    const [stripe, y] = [floor(r() * STRIPES), r() * (WALL_FOOT - SKIRTING - 20)];
    if (!stars.some(([other, at]) => other === stripe && Math.abs(at - y) < STAR_GAP)) stars.push([stripe, y]);
  }
  return stars;
}

/** Floorboards from one line to the next, with a joint here and there and grain along them. */
function boards(g: Ctx, rows: readonly number[], every: number, seed: number): void {
  everywhere(g, () => {
    const r = rng(seed);
    rows.forEach((y, row) => {
      const end = rows[row + 1] ?? ARTBOARD_HEIGHT;
      g.lineCap = 'butt';
      line(g, [[0, y], [TILE, y]], 'rgba(120,65,30,.32)', 2.5);
      line(g, [[0, y + 2.5], [TILE, y + 2.5]], 'rgba(255,235,200,.35)', 2);
      for (let x = (row % 2) * (every / 2) + 60; x < TILE; x += every) line(g, [[x, y], [x, end]], 'rgba(120,65,30,.32)', 2.5);
      g.lineCap = 'round';
      for (let i = 0; i < 44; i++) {
        const x = r() * TILE;
        const at = y + 6 + r() * (end - y - 10);
        line(g, [[x, at], [x + 30 + r() * 90, at]], r() < 0.5 ? 'rgba(110,55,20,.11)' : 'rgba(255,228,185,.18)', 1.6);
      }
    });
  });
}

function wall(g: Ctx): void {
  g.fillStyle = fade(g, 0, WALL_FOOT, '#ffe2b0', '#ffc78c');
  g.fillRect(0, 0, TILE, WALL_FOOT);
  const every = TILE / STRIPES;
  g.fillStyle = 'rgba(255,255,255,.17)';
  for (let i = 0; i < STRIPES; i++) g.fillRect(i * every, 0, every * 0.48, WALL_FOOT);
  // On the darker stripes, as in the design.
  const stars = scatterStars();
  everywhere(g, () => {
    for (const [stripe, y] of stars) star(g, (stripe + 0.74) * every, y);
  });
  const top = WALL_FOOT - SKIRTING;
  g.fillStyle = 'rgba(160,100,50,.16)';
  g.fillRect(0, top - 5, TILE, 5);
  g.fillStyle = '#fff7ea';
  g.fillRect(0, top, TILE, SKIRTING);
  g.fillStyle = 'rgba(200,150,100,.28)';
  g.fillRect(0, top + 9, TILE, 2.5);
  g.fillStyle = 'rgba(160,100,50,.25)';
  g.fillRect(0, WALL_FOOT - 6, TILE, 6);
  g.fillStyle = fade(g, WALL_FOOT, ARTBOARD_HEIGHT, '#dba877', '#c08a5a');
  g.fillRect(0, WALL_FOOT, TILE, ARTBOARD_HEIGHT - WALL_FOOT);
  boards(g, FAR_BOARDS, TILE / 4, 9);
}

// ------------------------------------------------------------------ pale toys across the room

/** The design's red, blue, green and yellow, seen through a lot of sunny air. */
const PALE = { red: '#efae92', blue: '#cfbdb8', green: '#cfc69f', yellow: '#fad28c', cream: '#fbe3c0', shade: 'rgba(150,80,40,.13)' } as const;

function paleBlock(g: Ctx, x: number, foot: number, size: number, colour: string): void {
  g.fillStyle = colour;
  g.beginPath();
  g.roundRect(x, foot - size, size, size, size * 0.1);
  g.fill();
  g.fillStyle = PALE.cream;
  g.beginPath();
  g.roundRect(x + size * 0.11, foot - size * 0.89, size * 0.78, size * 0.78, size * 0.06);
  g.fill();
  g.fillStyle = PALE.shade;
  g.fillRect(x + size * 0.04, foot - size * 0.14, size * 0.92, size * 0.12);
}

/** Coloured rings on a peg, the biggest at the bottom. */
function ringTower(g: Ctx, x: number, foot: number): void {
  g.fillStyle = PALE.cream;
  g.beginPath();
  g.roundRect(x - 9, foot - 236, 18, 230, 9);
  g.fill();
  [PALE.red, PALE.yellow, PALE.green, PALE.blue, PALE.red].forEach((colour, i) => {
    const half = 88 - i * 13;
    const y = foot - 44 - i * 40;
    g.fillStyle = colour;
    g.beginPath();
    g.roundRect(x - half, y, half * 2, 38, 19);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,.35)';
    g.beginPath();
    g.roundRect(x - half + 16, y + 7, half * 0.9, 6, 3);
    g.fill();
  });
  dot(g, x, foot - 236, 17, PALE.yellow);
}

function drum(g: Ctx, x: number, foot: number): void {
  const [half, tall] = [86, 128];
  g.fillStyle = PALE.red;
  g.fillRect(x - half, foot - tall, half * 2, tall);
  oval(g, x, foot, half, 15, PALE.red);
  const zigzag = Array.from({ length: 9 }, (_, i) => [x - half + (i * half) / 4, i % 2 ? foot - 14 : foot - tall + 18] as const);
  line(g, zigzag, PALE.cream, 6);
  g.fillStyle = PALE.yellow;
  g.fillRect(x - half - 4, foot - tall, half * 2 + 8, 17);
  g.fillRect(x - half - 4, foot - 17, half * 2 + 8, 17);
  oval(g, x, foot - tall, half + 4, 17, PALE.cream);
}

/** A wooden engine pulling one truck. */
function train(g: Ctx, x: number, foot: number): void {
  g.fillStyle = PALE.blue;
  g.fillRect(x, foot - 74, 150, 52);
  g.fillRect(x, foot - 146, 66, 80);
  g.fillStyle = PALE.cream;
  g.fillRect(x + 14, foot - 130, 38, 34);
  g.fillStyle = PALE.red;
  g.fillRect(x - 10, foot - 156, 86, 14);
  g.fillRect(x + 104, foot - 116, 26, 44);
  g.fillRect(x + 97, foot - 124, 40, 12);
  g.fillStyle = PALE.green;
  g.fillRect(x - 176, foot - 84, 146, 62);
  line(g, [[x - 30, foot - 36], [x, foot - 36]], PALE.shade, 8);
  for (const at of [-146, -62, 30, 116]) {
    dot(g, x + at, foot - 22, 24, PALE.yellow);
    dot(g, x + at, foot - 22, 9, PALE.cream);
  }
}

function paleToys(g: Ctx): void {
  g.fillStyle = fade(g, NEAR_FLOOR, ARTBOARD_HEIGHT, '#d59c67', '#b2763f');
  g.fillRect(0, NEAR_FLOOR, TILE, ARTBOARD_HEIGHT - NEAR_FLOOR);
  boards(g, NEAR_BOARDS, TILE / 3, 21);
  everywhere(g, () => {
    const foot = NEAR_FLOOR + 4;
    for (const [x, half] of [[180, 105], [640, 100], [1010, 170], [1420, 130]] as const) oval(g, x, foot + 2, half, 9, 'rgba(110,55,20,.16)');
    ringTower(g, 180, foot);
    drum(g, 640, foot);
    train(g, 1030, foot);
    paleBlock(g, 1310, foot, 104, PALE.green);
    paleBlock(g, 1420, foot, 104, PALE.yellow);
    paleBlock(g, 1362, foot - 104, 104, PALE.red);
  });
}

// ------------------------------------------------------------------ things on the wall

/** The plank, and the shadow under it. Artboard px, its top at 400. */
function plank(g: Ctx): void {
  g.fillStyle = 'rgba(160,100,50,.16)';
  g.fillRect(706, 418, 218, 9);
  g.fillStyle = '#c98448';
  g.fillRect(700, 400, 230, 16);
  g.fillStyle = '#8f5a2c';
  g.fillRect(700, 412, 230, 6);
}

/** Books standing in a row from x: colour, width, height. */
function row(g: Ctx, x: number, books: readonly (readonly [string, number, number])[]): void {
  let at = x;
  for (const [colour, width, height] of books) {
    g.fillStyle = colour;
    g.fillRect(at, 400 - height, width, height);
    g.fillStyle = 'rgba(255,255,255,.4)';
    g.fillRect(at + 4, 408 - height, width - 8, 5);
    g.fillRect(at + 4, 384, width - 8, 4);
    at += width + 2;
  }
}

const SHELF = { left: 696, top: 296, width: 240, height: 134 } as const;

function teddyShelf(g: Ctx): void {
  plank(g);
  row(g, 712, [['#e23645', 24, 70], ['#3d8bff', 20, 84], ['#22b389', 28, 62], ['#ffc928', 18, 78]]);
  for (const [x, y, r, colour] of [[850, 372, 27, '#b97a4a'], [829, 350, 11, '#b97a4a'], [871, 350, 11, '#b97a4a'], [829, 350, 6, '#e8b48a'], [871, 350, 6, '#e8b48a']] as const) dot(g, x, y, r, colour);
  oval(g, 850, 381, 12, 9, '#f0cfa8');
  for (const [x, y, r] of [[841, 367, 3], [859, 367, 3], [850, 377, 4]] as const) dot(g, x, y, r, '#2a1a10');
}

/** The other shelf: a spinning top, a little rocket and more books. */
function toyShelf(g: Ctx): void {
  plank(g);
  poly(g, [[728, 372], [776, 372], [752, 400]], '#d1459a');
  oval(g, 752, 371, 25, 8, '#ffc928');
  line(g, [[752, 366], [752, 350]], '#8f5a2c', 5);
  poly(g, [[802, 400], [810, 372], [830, 372], [838, 400]], '#e23645');
  g.fillStyle = '#fff7ea';
  g.beginPath();
  g.moveTo(807, 394);
  g.quadraticCurveTo(803, 340, 820, 318);
  g.quadraticCurveTo(837, 340, 833, 394);
  g.fill();
  dot(g, 820, 356, 7, '#3d8bff');
  row(g, 856, [['#7a5af0', 22, 74], ['#22b389', 18, 58], ['#ffc928', 20, 82]]);
}

const PICTURE = { width: 200, height: 160 } as const;

/** Somebody's drawing of a car, in crayon. */
function picture(g: Ctx): void {
  g.fillStyle = 'rgba(160,100,50,.16)';
  g.fillRect(8, 10, 190, 150);
  g.fillStyle = '#b9783f';
  g.fillRect(4, 2, 190, 150);
  g.fillStyle = '#fffaf0';
  g.fillRect(16, 14, 166, 126);
  dot(g, 152, 42, 13, '#ffd84d');
  for (let i = 0; i < 8; i++) line(g, [[152 + cos(i * 0.785) * 18, 42 + sin(i * 0.785) * 18], [152 + cos(i * 0.785) * 24, 42 + sin(i * 0.785) * 24]], '#ffd84d', 3);
  line(g, [[22, 124], [60, 121], [110, 125], [176, 121]], '#6cc070', 5);
  line(g, [[42, 106], [44, 86], [66, 84], [78, 62], [106, 62], [116, 84], [138, 88], [138, 106], [42, 106]], '#ff7a1a', 5);
  for (const x of [64, 116]) {
    dot(g, x, 108, 13, '#454e63');
    dot(g, x, 108, 5, '#fffaf0');
  }
}

const RULER = { width: 64, height: 390 } as const;

/** The chart the giant's children are measured against. */
function ruler(g: Ctx): void {
  g.fillStyle = 'rgba(160,100,50,.16)';
  g.fillRect(8, 6, 54, 384);
  g.fillStyle = '#fff2d6';
  g.fillRect(2, 0, 54, 384);
  for (let i = 1; i < 16; i++) line(g, [[4, i * 24], [i % 4 ? 18 : 30, i * 24]], '#d99a6a', 3);
  for (const [y, colour] of [[72, '#e23645'], [150, '#3d8bff'], [214, '#22b389']] as const) line(g, [[26, y], [50, y]], colour, 6);
}

// ------------------------------------------------------------------ a window

interface WindowArt {
  sky: Texture;
  clouds: Texture;
  frame: Texture;
}

function windowArt(set: SceneSet): WindowArt {
  const { left, top, width, height } = WINDOW;
  const puffs = [cloud(2), cloud(5)];
  const art = {
    sky: set.keep(paint(width, height, (g) => {
      g.fillStyle = fade(g, 0, height, '#58b8f2', '#d5f2ff');
      g.fillRect(0, 0, width, height);
      dot(g, 180, 50, 25, '#fff3b0');
      glow(g, 180, 50, 120, '255,245,190', 0.9);
    })),
    // Repeats, so the clouds drift past the glass with nothing to cut them off at its edges.
    clouds: set.keep(paint(CLOUD_TILE, height, (g) => {
      for (const [i, x, y, size] of [[0, 90, 80, 0.5], [1, 320, 130, 0.6]] as const) {
        g.drawImage(puffs[i]!.source.resource as HTMLCanvasElement, x - 130 * size, y - 75 * size, 260 * size, 150 * size);
      }
    }, { repeat: true })),
    frame: set.keep(paint(FRAME.width, FRAME.height, (g) => {
      g.translate(-FRAME.left, -FRAME.top);
      g.save();
      g.beginPath();
      g.rect(left, top, width, height);
      g.clip();
      oval(g, 450, 380, 120, 40, '#6cc070');
      oval(g, 610, 384, 100, 46, '#4fa85c');
      g.restore();
      // Wood all round, with a hole where the glass is.
      g.fillStyle = '#b9783f';
      g.beginPath();
      g.rect(396, 126, 258, 262);
      g.rect(left, top, width, height);
      g.fill('evenodd');
      g.fillStyle = '#ffffff';
      g.fillRect(518, 138, 13, 238);
      g.fillRect(left, 250, width, 13);
      g.strokeStyle = '#ffffff';
      g.lineWidth = 13;
      g.strokeRect(408, 138, 234, 238);
      g.fillStyle = 'rgba(120,60,20,.2)';
      g.fillRect(396, 388, 258, 8);
    })),
  };
  for (const puff of puffs) puff.destroy(true);
  return art;
}

/** Striped curtains swaying on a pole with golden ends. */
function drawCurtains({ g }: LiveLayer, t: number): void {
  for (const [x, side] of [[388, 1], [662, -1]] as const) {
    for (let i = 0; i < 5; i++) {
      const sway = sin(t * 0.9 + i * 0.7) * 7;
      const [top, middle, foot] = [x + side * i * 14, x + side * i * 13 + sway, x + side * i * 7 + sway * 1.5];
      g.moveTo(top - 8, 112).lineTo(top + 8, 112)
        .quadraticCurveTo(middle + 10, 260, foot + 9, 410)
        .lineTo(foot - 9, 410)
        .quadraticCurveTo(middle - 8, 260, top - 8, 112)
        .fill(i % 2 ? 0xff7f86 : 0xff9aa0);
    }
  }
  g.moveTo(352, 110).lineTo(698, 110).stroke({ color: 0x8f5a2c, width: 11, cap: 'round' });
  g.circle(350, 110, 11).circle(700, 110, 11).fill(0xffc928);
}

class PlayroomWindow {
  private readonly root = new Container();
  private readonly clouds: TilingSprite;
  private readonly curtains: LiveLayer;

  constructor(set: SceneSet, art: WindowArt, private readonly home: number) {
    const { left, top, width, height } = WINDOW;
    const sky = new Sprite(art.sky);
    sky.position.set(left, top);
    sky.setSize(width, height);
    this.clouds = new TilingSprite({ texture: art.clouds, width, height });
    this.clouds.position.set(left, top);
    this.clouds.tileScale.set(1 / PAINT_SCALE);
    const frame = new Sprite(art.frame);
    frame.position.set(FRAME.left, FRAME.top);
    frame.setSize(FRAME.width, FRAME.height);
    this.root.addChild(sky, this.clouds, frame);
    this.curtains = set.live(this.root);
    set.back.addChild(this.root);
  }

  /** Puts it where it is now, and returns the middle of it. */
  update(t: number, width: number, scroll: number): number {
    const x = passing(this.home, PACE.wall, scroll);
    this.root.visible = x < width + 200;
    if (!this.root.visible) return x;
    this.root.x = x - WINDOW.middle;
    this.clouds.tilePosition.x = t * CLOUD_SPEED + this.home;
    drawCurtains(this.curtains.begin(), t);
    return x;
  }
}

// ------------------------------------------------------------------ what hangs and flies

/** Planets going round on strings, hung from the ceiling at x. */
function drawMobile(live: LiveLayer, x: number, t: number): void {
  const lean = sin(t * 0.5) * 0.03;
  const at = (px: number, py: number) => [x + px * cos(lean) - py * sin(lean), px * sin(lean) + py * cos(lean)] as const;
  live.line([at(0, -10), at(0, 118)], STRING, 3);
  // Furthest first, so the near ones pass in front.
  const placed = PLANETS.map((planet, i) => ({ ...planet, drop: 168 + (i % 2) * 34, turn: t * 0.6 + (i * PI) / 2 })).sort((a, b) => sin(a.turn) - sin(b.turn));
  for (const { colour, r, ring, drop, turn } of placed) {
    const across = cos(turn) * 84;
    const near = 0.85 + 0.18 * sin(turn);
    const [px, py] = at(across, drop);
    live.line([at(0, 118), at(across, 124)], STRING, 4);
    live.line([at(across, 124), [px, py]], STRING, 2);
    live.dot(px, py, r * near, colour);
    live.dot(px + 4, py + 5, r * near * 0.72, 0x000028, 0.12);
    live.dot(px - 6, py - 7, r * near * 0.3, 0xffffff, 0.7);
    if (ring) live.g.ellipse(px, py, 29 * near, 7).stroke({ color: 0xff9d4d, width: 4 });
  }
}

/** A paper plane riding up and down on nothing, with a dotted line behind it. */
function drawPlane(live: LiveLayer, t: number, width: number, scroll: number): void {
  const x = wrap(t * 95 - scroll * PACE.plane, -160, width + 420);
  const height = (time: number) => 420 + sin(time * 1.3) * 26;
  const [y, turn] = [height(t), cos(t * 1.3) * 0.1];
  const at = (px: number, py: number) => [x + px * cos(turn) - py * sin(turn), y + px * sin(turn) + py * cos(turn)];
  for (const [colour, ...points] of [[0xffffff, [60, 0], [-46, -26], [-24, 0]], [0xd3def0, [60, 0], [-24, 0], [-38, 20]], [0xaebcd6, [60, 0], [-24, 0], [-32, 9]]] as const) {
    live.g.poly(points.flatMap(([px, py]) => at(px, py))).fill(colour);
  }
  for (let i = 1; i < 9; i++) live.dot(x - 40 - i * 17, height(t - i * 0.18), 2.4, 0xffffff, 0.75 - i * 0.08);
}

/** Sunlight from the window lying across the floor. */
function drawSunPatch({ g }: LiveLayer, x: number): void {
  g.poly([x - 95, WALL_FOOT, x + 135, WALL_FOOT, x + 35, ARTBOARD_HEIGHT, x - 285, ARTBOARD_HEIGHT]).fill({ color: 0xfff2cd, alpha: 0.26 });
}

export const giantsPlayroom: LivingScene = (set) => {
  set.layer(PACE.wall, wall);
  const art = windowArt(set);
  const windows = WALL.windows.map((home) => new PlayroomWindow(set, art, home));
  const hung = set.live();
  const pictures = [
    { texture: set.keep(paint(SHELF.width, SHELF.height, (g) => { g.translate(-SHELF.left, -SHELF.top); teddyShelf(g); })), ...SHELF, y: SHELF.top + SHELF.height / 2, home: WALL.teddyShelf },
    { texture: set.keep(paint(SHELF.width, SHELF.height, (g) => { g.translate(-SHELF.left, -SHELF.top); toyShelf(g); })), ...SHELF, y: SHELF.top + SHELF.height / 2, home: WALL.toyShelf },
    { texture: set.keep(paint(PICTURE.width, PICTURE.height, picture)), ...PICTURE, y: 270, home: WALL.picture },
    { texture: set.keep(paint(RULER.width, RULER.height, ruler)), ...RULER, y: WALL_FOOT - SKIRTING - RULER.height / 2, home: WALL.ruler },
  ];
  const flying = set.live();
  set.layer(PACE.toys, paleToys);
  const patch = set.live();
  const beams = windows.map(() => {
    const live = set.live(set.front);
    live.root.rotation = SUN_TILT;
    return live;
  });
  const front = set.live(set.front);

  return ({ time: t, width, scroll }) => {
    hung.begin();
    for (const { texture, width: w, height: h, y, home } of pictures) {
      const x = passing(home, PACE.wall, scroll);
      if (x < width + w) hung.stamp(texture, x, y, w, h);
    }
    patch.begin();
    windows.forEach((window, i) => {
      const x = window.update(t, width, scroll);
      const light = beams[i]!.begin();
      light.root.visible = x < width + 620;
      if (!light.root.visible) return;
      drawSunPatch(patch, x);
      light.root.position.set(x + 35, 60);
      light.beams(t, 0, 0, 6, 900, 0.75, 0xfffad2, 0.34);
    });
    flying.begin();
    for (const home of MOBILES) {
      const x = passing(home, PACE.mobile, scroll);
      if (x < width + 120) drawMobile(flying, x, t);
    }
    drawPlane(flying, t, width, scroll);
    front.begin();
    front.drift(t, { width, slide: scroll * 0.25 }, 60, 6, -7, 4, (x, y, near, i) => front.dot(x, y, 0.9 + near * 2, 0xfffce1, 0.35 + 0.4 * sin(t * 1.4 + i * 2.4)));
    front.vignette(width, 0x6e280a, 0.3);
  };
};
