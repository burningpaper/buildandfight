/**
 * Giant's Playroom's own things on screen: the toys (playroomToys.ts), the
 * orange marble runs overhead, their glossy marbles, and the switches.
 *
 * A marble says it's coming three ways, none of them in words: you can see it
 * on the track, the dark mouth at the end glows and rumbles more and more,
 * and a ring on the road shows where it will drop. Once one is rolling at you
 * from off the screen, a badge on the edge points at it.
 *
 * With Reduce Motion on, nothing rumbles, pulses, wobbles or bounces, and the
 * mouth just glows. The marbles still roll, because they're the game.
 *
 * World layer coordinates: metres, y down. Drawn in artboard px (67 to the
 * metre), so round things stay round.
 */
import { Container, FillGradient, Graphics, Sprite, type Texture } from 'pixi.js';
import type { GroundPoint } from '../../../shared/level/features.ts';
import type { LevelData, LevelMarbleRun } from '../../../shared/level/types.ts';
import { MARBLE, type Marble, type MarbleRun } from '../../../shared/sim/marbles.ts';
import { PX_PER_M as PX } from './ground/textures.ts';
import { dot, oval, paint } from './living/paint.ts';
import { PlayroomToys, STEEL, type View } from './playroomToys.ts';

/** The design's six colours of marble, in its order. */
const MARBLE_COLOURS = [0x3d8bff, 0x22b389, 0xffc928, 0xe23645, 0xd1459a, 0x7a5af0] as const;
const R = MARBLE.radius * PX;
/** Marbles are painted this many texture px to each artboard px. */
const MARBLE_SHARPNESS = 2;
/** Room round a painted marble for its shadow. */
const MARBLE_BOX = R * 2 + 12;

/** The track's three stripes, widest first. The design's, made wider for bigger marbles. */
const TRACK = [{ colour: '#a34a12', width: 76 }, { colour: '#ffb27a', width: 68 }, { colour: '#f0752a', width: 48 }] as const;
/** The dark opening at each end: the marble rolls on top of the track, so it's a little above the line. */
const MOUTH = { rim: 60, hole: 43, up: 26 } as const;
const POST = { width: 20, every: 7 * PX, inset: 1.7 * PX } as const;
const RUMBLE_PX = 3.5;

const WARNING = 0xff5a5a;
const GLOW = 0xffd84d;
const HOT = 0xff5a1f;
const SHADOW = 0x0a1030;
const SWITCH = { face: 38, rim: 47, toWay: 7 } as const;
const SWITCH_COLOUR = { [-1]: 0xe23645, 1: 0x22b389 } as const;
/** A badge shows for a marble no further off the screen than this, metres. */
const BADGE_WITHIN_M = 18;

const SHARDS = 16;
const SPARKLES = 7;
const SHARD_LIFE = 0.75;
const SHARD_GRAVITY = 18;

const DARK = new FillGradient({
  start: { x: 0, y: 0 }, end: { x: 0, y: 1 },
  colorStops: [{ offset: 0, color: '#7a859c' }, { offset: 0.35, color: '#454e63' }, { offset: 1, color: '#1d2231' }],
});

interface MarbleTextures {
  bodies: Texture[];
  /** The streak of light through the glass, which turns with it. */
  streak: Texture;
  /** The light on top, which doesn't. */
  gloss: Texture;
}

interface MarbleArt {
  root: Container;
  streak: Sprite;
}

interface RunArt {
  def: LevelMarbleRun;
  track: Graphics;
  posts: Graphics;
  mouth: Graphics;
  /** Round the mouth, and inside it. */
  glow: Graphics;
  light: Graphics;
  switch: SwitchArt | null;
  /** Where a marble lands. */
  landsAt: { x: number; y: number };
  from: number;
  to: number;
}

interface SwitchArt {
  root: Container;
  dial: Container;
  faces: Record<-1 | 1, Graphics>;
  /** From -1 to 1, on its way to the way it's set. */
  shown: number;
  hitFor: number;
}

interface Shard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  size: number;
  spin: number;
  colour: number;
}

export class PlayroomView {
  /** Behind the ground, which hides the feet of whatever stands on it: posts and toys. */
  readonly under = new Container();
  /** In front of the ground and behind the cars. */
  readonly over = new Container();
  /** In front of the cars. */
  readonly front = new Container();
  private readonly toys: PlayroomToys;
  private readonly runs: RunArt[];
  private readonly art = paintMarbles();
  private readonly marbles = new Map<string, MarbleArt>();
  private readonly comingMarbles = new Container();
  private readonly looseMarbles = new Container();
  /** Shadows and landing rings on the road. */
  private readonly marks = new Graphics();
  private readonly bits = new Graphics();
  private readonly badges = new Graphics();
  private readonly shards: Shard[] = [];
  private clock = 0;

  constructor(
    private readonly level: LevelData,
    private readonly calm: boolean,
  ) {
    this.toys = new PlayroomToys(level, calm);
    const [tracks, mouths, switches] = [new Container(), new Container(), new Container()];
    this.runs = (level.marbleRuns ?? []).map((def) => this.buildRun(def, tracks, mouths, switches));
    for (const layer of [this.comingMarbles, this.looseMarbles, this.marks, this.bits, this.badges]) layer.scale.set(1 / PX);
    this.under.addChild(...this.runs.map((run) => run.posts), this.toys.root);
    this.over.addChild(tracks, this.comingMarbles, mouths, switches, this.marks);
    this.front.addChild(this.looseMarbles, this.bits, this.badges);
  }

  update(runs: readonly MarbleRun[], dt: number, view: View): void {
    this.clock += dt;
    this.toys.update(dt, view);
    this.marks.clear();
    this.badges.clear();
    const drawn = new Set<string>();
    runs.forEach((run, i) => {
      const art = this.runs[i]!;
      const seen = art.to > view.left - 2 && art.from < view.left + view.width + 2;
      for (const part of [art.track, art.posts, art.mouth, art.glow, art.light]) part.visible = seen;
      for (const marble of run.marbles) if (this.drawMarble(marble, view)) drawn.add(marble.id);
      if (seen) this.warn(art, run);
      if (art.switch) this.moveSwitch(art.switch, run.way, dt);
      this.drawBadge(run.marbles, view);
    });
    for (const [id, { root }] of this.marbles) {
      if (drawn.has(id)) continue;
      root.destroy({ children: true });
      this.marbles.delete(id);
    }
    this.drawShards(dt);
  }

  /** A marble smashing: bits of its own glass, and a sparkle. */
  marbleBroken(x: number, y: number, colour: number, random: () => number = Math.random): void {
    this.spray(x, y, SHARDS, 15, MARBLE_COLOURS[colour % MARBLE_COLOURS.length]!, 8, random);
    this.spray(x, y, SPARKLES, 7, 0xffffff, 10, random);
  }

  /** Landing on the floorboards, or sent back by a shell: a few sparks. */
  marbleKnocked(x: number, y: number, random: () => number = Math.random): void {
    this.spray(x, y, SPARKLES, 6, GLOW, 6, random);
  }

  /** `id` is the run's. */
  switched(id: string): void {
    const hit = this.runs.find(({ def }) => def.id === id)?.switch;
    if (hit) hit.hitFor = 0.35;
  }

  destroy(): void {
    this.toys.destroy();
    for (const root of [this.under, this.over, this.front]) root.destroy({ children: true });
    for (const texture of [...this.art.bodies, this.art.streak, this.art.gloss]) texture.destroy(true);
  }

  // ---------------------------------------------------------------- the runs

  private buildRun(def: LevelMarbleRun, tracks: Container, mouths: Container, switches: Container): RunArt {
    const { track } = def;
    const xs = track.map(([x]) => x);
    const end = track.at(-1)!;
    const origin = end;
    const place = (g: Graphics) => {
      g.scale.set(1 / PX);
      g.position.set(origin[0], -origin[1]);
      return g;
    };
    const px = ([x, y]: GroundPoint): [number, number] => [(x - origin[0]) * PX, -(y - origin[1]) * PX];
    const line = place(drawTrack(track.map(px)));
    const posts = place(new Graphics());
    for (const x of postSpots(Math.min(...xs), Math.max(...xs))) {
      const top = lowestAt(track, x);
      if (top !== null) drawPost(posts, px([x, top])[0], px([x, top])[1], px([x, highestUnder(this.level.earth, x, top) ?? top])[1]);
    }
    const glow = place(new Graphics().circle(0, -MOUTH.up, MOUTH.rim * 1.9).fill({ color: HOT, alpha: 0.3 }).circle(0, -MOUTH.up, MOUTH.rim * 1.35).fill({ color: HOT, alpha: 0.75 }));
    // Light from inside, too: the mouth itself turns from dark to bright.
    const light = place(new Graphics().circle(0, -MOUTH.up, MOUTH.hole).fill({ color: HOT, alpha: 0.85 }).circle(0, -MOUTH.up, MOUTH.hole * 0.6).fill({ color: GLOW, alpha: 0.95 }));
    const mouth = place(new Graphics());
    for (const point of [track[0]!, end]) drawMouth(mouth, ...px(point));
    tracks.addChild(line);
    mouths.addChild(glow, mouth, light);
    const landsAt = { x: end[0], y: highestUnder(this.level.chains.map((chain) => chain.points), end[0], end[1]) ?? end[1] };
    const lever = def.switch ? this.buildSwitch(def.switch, switches) : null;
    return { def, track: line, posts, mouth, glow, light, switch: lever, landsAt, from: Math.min(...xs), to: Math.max(...xs) };
  }

  /** The nearer a marble, the brighter the mouth, the harder it shakes, and the clearer the ring on the road. */
  private warn(art: RunArt, { marbles }: MarbleRun): void {
    const { track } = art.def;
    const [endX, endY] = track.at(-1)!;
    // Tracks wind about but never climb, so how far down it is says how soon it's here.
    const drop = Math.max(0.1, track[0]![1] - endY);
    const coming = marbles.filter((marble) => marble.state === 'coming').map((marble) => (marble.y - MARBLE.radius - endY) / drop);
    const falling = marbles.some((marble) => marble.state === 'falling');
    const near = falling ? 1 : coming.length ? Math.max(0, 1 - Math.min(...coming)) : 0;
    const pulse = this.calm ? 1 : 0.75 + 0.25 * Math.sin(this.clock * 16);
    art.glow.alpha = art.light.alpha = near * pulse;
    art.mouth.x = art.light.x = endX + (this.calm ? 0 : (Math.sin(this.clock * 70) * RUMBLE_PX * near) / PX);
    if (near <= 0) return;
    const [x, y] = [art.landsAt.x * PX, -art.landsAt.y * PX];
    this.marks.ellipse(x, y, R * 1.25, R * 0.3).fill({ color: WARNING, alpha: 0.35 * near });
    this.marks.ellipse(x, y, R * 1.25, R * 0.3).stroke({ color: 0xffffff, width: 6, alpha: near * pulse });
  }

  // ---------------------------------------------------------------- marbles

  /** Returns false for one that's finished with. */
  private drawMarble(marble: Marble, view: View): boolean {
    if (marble.state === 'gone') return false;
    const { root, streak } = this.marbles.get(marble.id) ?? this.newMarble(marble);
    const layer = marble.state === 'coming' ? this.comingMarbles : this.looseMarbles;
    if (root.parent !== layer) layer.addChild(root);
    root.visible = marble.x > view.left - 1 && marble.x < view.left + view.width + 1;
    root.position.set(marble.x * PX, -marble.y * PX);
    streak.rotation = marble.rolled / MARBLE.radius;
    if (marble.state === 'rolling') this.marks.ellipse(marble.x * PX, (MARBLE.radius - marble.y) * PX, R * 0.95, R * 0.17).fill({ color: SHADOW, alpha: 0.28 });
    return true;
  }

  private newMarble({ id, colour }: Marble): MarbleArt {
    const root = new Container();
    const picture = (texture: Texture) => {
      const sprite = new Sprite(texture);
      sprite.anchor.set(0.5);
      sprite.setSize(MARBLE_BOX);
      root.addChild(sprite);
      return sprite;
    };
    picture(this.art.bodies[colour % this.art.bodies.length]!);
    const streak = picture(this.art.streak);
    picture(this.art.gloss);
    const made = { root, streak };
    this.marbles.set(id, made);
    return made;
  }

  /** The nearest marble rolling this way from off the right of the screen, on its edge. */
  private drawBadge(marbles: readonly Marble[], { left, width }: View): void {
    const right = left + width;
    const off = marbles.filter(({ state, way, x }) => state === 'rolling' && way === -1 && x - MARBLE.radius > right && x < right + BADGE_WITHIN_M);
    if (!off.length) return;
    const nearest = off.reduce((a, b) => (b.x < a.x ? b : a));
    const g = this.badges;
    const r = 32 + (this.calm ? 0 : Math.sin(this.clock * 8) * 3);
    const [cx, cy] = [(right - 1.25) * PX, -nearest.y * PX];
    g.circle(cx, cy, r + 8).fill({ color: WARNING, alpha: 0.9 });
    g.circle(cx, cy, r).fill(MARBLE_COLOURS[nearest.colour % MARBLE_COLOURS.length]!);
    g.circle(cx - r * 0.35, cy - r * 0.4, r * 0.26).fill(0xffffff);
    const back = (right - 0.62) * PX;
    g.poly([(right - 0.2) * PX, cy, back, cy - 19, back, cy + 19]).fill(WARNING);
  }

  // ---------------------------------------------------------------- the switch

  /** A big round button on a post, whose arrow says which way the marbles go: red for at you, green for away. */
  private buildSwitch({ x, y }: { x: number; y: number }, layer: Container): SwitchArt {
    const root = new Container();
    root.position.set(x, -y);
    root.scale.set(1 / PX);
    const foot = (y - (highestUnder(this.level.earth, x, y) ?? y)) * PX;
    const post = new Graphics();
    drawPost(post, 0, 0, foot);
    post.roundRect(-34, foot - 14, 68, 16, 8).fill('#ffc928');
    const dial = new Container();
    dial.addChild(new Graphics().circle(0, 4, SWITCH.rim).fill({ color: SHADOW, alpha: 0.25 }).circle(0, 0, SWITCH.rim).fill('#fff7ea').circle(0, 0, SWITCH.rim).stroke({ color: '#ffc928', width: 6 }));
    const faces = { [-1]: drawFace(-1), 1: drawFace(1) };
    dial.addChild(faces[-1], faces[1]);
    root.addChild(post, dial);
    layer.addChild(root);
    return { root, dial, faces, shown: -1, hitFor: 0 };
  }

  /** The face turns over to show the other arrow, and the button jumps when it's hit. */
  private moveSwitch(art: SwitchArt, way: -1 | 1, dt: number): void {
    const change = SWITCH.toWay * dt;
    art.shown = this.calm ? way : art.shown + Math.max(-change, Math.min(change, way - art.shown));
    art.hitFor = Math.max(0, art.hitFor - dt);
    const wide = Math.max(0.06, Math.abs(art.shown));
    for (const side of [-1, 1] as const) {
      art.faces[side].visible = (art.shown < 0 ? -1 : 1) === side;
      art.faces[side].scale.x = wide;
    }
    art.dial.scale.set(this.calm ? 1 : 1 + art.hitFor * 0.7);
  }

  // ---------------------------------------------------------------- bits

  private spray(x: number, y: number, count: number, size: number, colour: number, speed: number, random: () => number): void {
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI * random();
      const v = speed * (0.4 + 0.6 * random());
      this.shards.push({ x, y: -y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v, age: 0, size: size * (0.6 + random()), spin: (random() - 0.5) * 16, colour });
    }
  }

  private drawShards(dt: number): void {
    const g = this.bits.clear();
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const s = this.shards[i]!;
      s.age += dt;
      if (s.age > SHARD_LIFE) {
        this.shards.splice(i, 1);
        continue;
      }
      s.vy += SHARD_GRAVITY * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      const corners = [0, 2.3, 3.9].flatMap((corner) => {
        const a = corner + s.spin * s.age;
        return [s.x * PX + Math.cos(a) * s.size, s.y * PX + Math.sin(a) * s.size];
      });
      g.poly(corners).fill({ color: s.colour, alpha: 1 - s.age / SHARD_LIFE });
    }
  }
}

// ------------------------------------------------------------------ where things go

const segments = (line: readonly GroundPoint[]) => line.slice(1).map((b, i) => [line[i]!, b] as const);
const heightsAt = (line: readonly GroundPoint[], x: number) =>
  segments(line).flatMap(([[ax, ay], [bx, by]]) => (ax !== bx && x >= Math.min(ax, bx) && x <= Math.max(ax, bx) ? [ay + ((x - ax) / (bx - ax)) * (by - ay)] : []));

/** The lowest that a line goes at x, or null if it never gets there. */
export function lowestAt(line: readonly GroundPoint[], x: number): number | null {
  const heights = heightsAt(line, x);
  return heights.length ? Math.min(...heights) : null;
}

/** The top of whichever of these lies nearest under (x, y), or null. */
export function highestUnder(lines: readonly (readonly GroundPoint[])[], x: number, y: number): number | null {
  const heights = lines.flatMap((line) => heightsAt(line, x)).filter((at) => at <= y);
  return heights.length ? Math.max(...heights) : null;
}

/** Where a track's posts stand: clear of its open end, and evenly spread. Metres. */
export function postSpots(from: number, to: number): number[] {
  const inset = POST.inset / PX;
  const long = to - from - inset * 2;
  if (long <= 0) return [(from + to) / 2];
  const gaps = Math.max(1, Math.round(long / (POST.every / PX)));
  return Array.from({ length: gaps + 1 }, (_, i) => from + inset + (long * i) / gaps);
}

// ------------------------------------------------------------------ pictures

function drawTrack(points: readonly [number, number][]): Graphics {
  const g = new Graphics();
  for (const { colour, width } of TRACK) {
    points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke({ color: colour, width, cap: 'round', join: 'round' });
  }
  return g;
}

/** A steel post from `top` down to `foot`. */
function drawPost(g: Graphics, x: number, top: number, foot: number): void {
  g.roundRect(x - POST.width / 2, top, POST.width, Math.max(0, foot - top), 4).fill(STEEL);
  g.rect(x - POST.width / 2 + 3, top, 4, Math.max(0, foot - top)).fill({ color: '#ffffff', alpha: 0.35 });
}

function drawMouth(g: Graphics, x: number, y: number): void {
  g.circle(x, y - MOUTH.up, MOUTH.rim).fill(DARK);
  g.circle(x, y - MOUTH.up, MOUTH.hole).fill('#0d1229');
}

function drawFace(way: -1 | 1): Graphics {
  const g = new Graphics().circle(0, 0, SWITCH.face).fill(SWITCH_COLOUR[way]);
  g.poly([26, 0, 2, -23, 2, -9, -24, -9, -24, 9, 2, 9, 2, 23].map((v, i) => (i % 2 ? v : v * way))).fill('#ffffff');
  return g;
}

/** Each colour of glass with its shadow, the streak through it, and the light on it, from the design's own marbles. */
function paintMarbles(): MarbleTextures {
  const middle = MARBLE_BOX / 2;
  const picture = (draw: Parameters<typeof paint>[2]) => paint(MARBLE_BOX, MARBLE_BOX, (g) => { g.translate(middle, middle); draw(g); }, { scale: MARBLE_SHARPNESS });
  return {
    bodies: MARBLE_COLOURS.map((colour) => picture((g) => {
      dot(g, 1.5, 5, R, 'rgba(90,40,0,.25)');
      dot(g, 0, 0, R, `#${colour.toString(16).padStart(6, '0')}`);
      const rim = g.createRadialGradient(-R * 0.3, -R * 0.35, R * 0.3, 0, 0, R);
      rim.addColorStop(0, 'rgba(255,255,255,.22)');
      rim.addColorStop(0.55, 'rgba(255,255,255,0)');
      rim.addColorStop(1, 'rgba(0,0,40,.28)');
      g.fillStyle = rim;
      g.fill();
    })),
    streak: picture((g) => {
      g.beginPath();
      g.arc(0, 0, R, 0, Math.PI * 2);
      g.clip();
      oval(g, 0, 0, R * 0.34, R * 1.1, 'rgba(255,255,255,.55)', 0.3);
    }),
    gloss: picture((g) => {
      dot(g, R * 0.2, R * 0.25, R * 0.7, 'rgba(0,0,40,.10)');
      dot(g, -R * 0.35, -R * 0.4, R * 0.26, '#ffffff');
    }),
  };
}
