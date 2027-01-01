/**
 * The levels' own dangers on screen: Frozen Peak's giant snowball and icicles,
 * and Moon Base's meteors. The
 * snowball is the Ice artboard's: a big white ball, shaded underneath, with
 * white speed lines streaming behind it and puffs of snow kicked up where it
 * rolls. While it rumbles it shudders at the top of the slide. Icicles hang
 * pale blue from the tunnel roof, shiver before they drop, and burst into
 * shards on the ground or the car.
 *
 * The camera looks ahead, so a snowball chasing the car is usually off the
 * left of the screen. While it is, a pulsing snowball badge with an arrow sits
 * on the left edge, so you know it is coming.
 *
 * A meteor is the Moon artboard's: a round purple rock with a dimple, trailing
 * two orange streaks. Its shadow grows on the ground first, inside a ring that
 * marks how far the blast reaches. A lava bomb's mark glows instead, and the
 * bomb drops over the top of an arc, out of the volcano.
 *
 * A log is the Forest artboard's, seen from its end, with rings and cracks
 * that turn as it rolls. While one is still off the right of the screen, a
 * badge there says it's coming.
 *
 * With Reduce Motion on, nothing shudders or shivers: a warning glow shows
 * instead.
 *
 * World layer coordinates: metres, y down. Drawn in centimetres so circles
 * stay round (see space.ts).
 */
import { Graphics } from 'pixi.js';
import { ICICLE, LOG, METEOR, SNOWBALL, meteorAt, type Hazards, type Log, type Meteor } from '../../../shared/sim/hazards.ts';
import { CM, type View } from './space.ts';

interface Shard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  size: number;
  colour: number;
}

const SNOW = 0xffffff;
const SNOW_SHADE = 0xc9e3f5;
const ICE = 0xcfeafb;
const ICE_SHADE = 0x9dcbe8;
const WARNING = 0xff5a5a;
const METEOR_ROCK = 0x7d6f86;
const METEOR_DIMPLE = 0x5f5368;
const METEOR_STREAK = 0xffb45c;
const METEOR_SHADOW = 0x1a1d38;
const MOONDUST = 0xd5daea;
const LAVA = 0xff6a1f;
const LAVA_SKIN = 0xffd35a;
const SPOUT = 0xffb03a;
const BOMB_ROCK = 0x3a1a30;
const PILLAR_CHIP = 0x6b3a4c;
const LOG_BARK = 0x7a4a2c;
const LOG_WOOD = 0xd9a869;
const LOG_RING = 0xb98447;
const VINE_LEAF = 0x4fa844;
const FRUIT = 0xff5d8f;
const RIVER = 0x9be4ea;
const SHARD_LIFE = 0.7;

export class HazardView {
  readonly root = new Graphics();
  private readonly shards: Shard[] = [];
  private clock = 0;

  constructor(private readonly calm: boolean) {
    this.root.scale.set(1 / CM);
  }

  /** A snowball bursting: a big spray of snow. */
  snowballBurst(x: number, y: number, random: () => number = Math.random): void {
    this.spray(x, -y, 18, 0.25, SNOW, 9, random);
  }

  /** An icicle shattering: a few glassy shards. */
  icicleShatter(x: number, y: number, random: () => number = Math.random): void {
    this.spray(x, -y, 8, 0.12, ICE, 5, random);
  }

  /** A meteor landing: rock and dust thrown up. */
  meteorLanded(x: number, y: number, random: () => number = Math.random): void {
    this.spray(x, -y, 10, 0.3, MOONDUST, 7, random);
    this.spray(x, -y, 8, 0.16, METEOR_ROCK, 9, random);
    this.spray(x, -y, 6, 0.12, METEOR_STREAK, 8, random);
  }

  /** A car touching the lava: a splash of it. */
  lavaSplash(x: number, y: number, random: () => number = Math.random): void {
    this.spray(x, -y, 14, 0.22, LAVA, 8, random);
    this.spray(x, -y, 8, 0.14, LAVA_SKIN, 9, random);
  }

  /** A pillar giving way: chips of stone. */
  pillarFell(x: number, y: number, random: () => number = Math.random): void {
    this.spray(x, -y, 10, 0.16, PILLAR_CHIP, 5, random);
  }

  /** A lava bomb landing: molten bits thrown up. */
  lavaBombLanded(x: number, y: number, random: () => number = Math.random): void {
    this.spray(x, -y, 10, 0.26, LAVA, 8, random);
    this.spray(x, -y, 8, 0.15, LAVA_SKIN, 9, random);
    this.spray(x, -y, 6, 0.18, BOMB_ROCK, 7, random);
  }

  /** A log smashed or sawn up: splinters. */
  logBroken(x: number, y: number, random: () => number = Math.random): void {
    this.spray(x, -y, 9, 0.16, LOG_BARK, 7, random);
    this.spray(x, -y, 9, 0.12, LOG_WOOD, 8, random);
  }

  /** Into the river: up goes the water, or whatever it's a river of. */
  splash(x: number, y: number, [big, small]: readonly [number, number] = [RIVER, SNOW], random: () => number = Math.random): void {
    this.spray(x, -y, 16, 0.2, big, 8, random);
    this.spray(x, -y, 10, 0.12, small, 9, random);
  }

  /** A vine cut down: leaves and juice. */
  vineCut(x: number, y: number, random: () => number = Math.random): void {
    this.spray(x, -y - 2, 12, 0.13, VINE_LEAF, 5, random);
    this.spray(x, -y - 2, 6, 0.12, FRUIT, 6, random);
  }

  /** The slice of world on screen says when something is coming from just off it. */
  update(hazards: Hazards, dt: number, { left: leftEdge, width }: View): void {
    this.clock += dt;
    const g = this.root.clear();
    for (const ball of hazards.snowballs) {
      if (ball.state !== 'rumbling' && ball.state !== 'rolling') continue;
      this.drawSnowball(g, ball.x, -ball.y, ball.rolled, ball.state === 'rumbling', ball.speed);
      if (ball.x + SNOWBALL.radius < leftEdge) this.drawChaseBadge(g, leftEdge, -ball.y, leftEdge - ball.x);
    }
    let badges = 0;
    for (const log of hazards.logs) {
      if (log.state !== 'rumbling' && log.state !== 'rolling') continue;
      this.drawLog(g, log);
      if (log.x - LOG.radius > leftEdge + width) this.drawLogBadge(g, leftEdge + width, log, badges++);
    }
    for (const icicle of hazards.icicles) {
      if (icicle.state === 'shattered') continue;
      this.drawIcicle(g, icicle.x, -icicle.rootY + icicle.drop, icicle.state === 'wobbling');
    }
    for (const meteor of hazards.meteors) {
      if (meteor.state === 'shadow' || meteor.state === 'falling') this.drawMeteor(g, meteor);
    }
    this.drawShards(g, dt);
  }

  private drawMeteor(g: Graphics, meteor: Meteor): void {
    if (meteor.lavaBomb) return this.drawLavaBomb(g, meteor);
    const falling = meteor.state === 'falling';
    const grown = falling ? 1 : Math.min(1, meteor.timer / METEOR.shadowSeconds);
    const x = meteor.x * CM;
    const ground = -meteor.groundY * CM;
    const reach = METEOR.blastRadius * CM;
    const pulse = this.calm ? 0.8 : 0.65 + 0.35 * Math.sin(this.clock * 14);
    g.ellipse(x, ground, reach, reach * 0.24).stroke({ color: METEOR_STREAK, width: 0.09 * CM, alpha: pulse });
    const dark = (0.25 + 0.75 * grown) * reach * 0.85;
    g.ellipse(x, ground, dark, dark * 0.24).fill({ color: METEOR_SHADOW, alpha: 0.35 + 0.35 * grown });
    if (!falling) return;

    const at = meteorAt(meteor);
    const r = METEOR.radius * CM;
    const cx = at.x * CM;
    const cy = -at.y * CM;
    // The artboard's rock is 22 px across its radius; the streaks are measured from its middle.
    const k = r / 22;
    g.moveTo(cx + 22 * k, cy - 22 * k).lineTo(cx + 92 * k, cy - 82 * k);
    g.moveTo(cx + 28 * k, cy).lineTo(cx + 80 * k, cy - 44 * k);
    g.stroke({ color: METEOR_STREAK, width: 6 * k, cap: 'round' });
    g.circle(cx, cy, r).fill(METEOR_ROCK);
    g.ellipse(cx, cy + r * 0.45, r * 0.85, r * 0.5).fill({ color: 0x000000, alpha: 0.18 });
    g.circle(cx - 6 * k, cy - 4 * k, 5.5 * k).fill(METEOR_DIMPLE);
  }

  /** A glowing mark that fills up on the ground, then a lump of hot rock over the top of its arc, trailing the artboard's dashes. */
  private drawLavaBomb(g: Graphics, bomb: Meteor): void {
    const falling = bomb.state === 'falling';
    const grown = falling ? 1 : Math.min(1, bomb.timer / METEOR.shadowSeconds);
    const x = bomb.x * CM;
    const ground = -bomb.groundY * CM;
    const reach = METEOR.blastRadius * CM;
    const pulse = this.calm ? 0.85 : 0.7 + 0.3 * Math.sin(this.clock * 14);
    g.ellipse(x, ground, reach * 1.15, reach * 0.34).fill({ color: LAVA, alpha: 0.3 });
    g.ellipse(x, ground, reach * grown, reach * 0.24 * grown).fill({ color: LAVA, alpha: 0.85 });
    g.ellipse(x, ground, reach * grown * 0.55, reach * 0.12 * grown).fill({ color: LAVA_SKIN, alpha: 0.9 });
    g.ellipse(x, ground, reach, reach * 0.24).stroke({ color: LAVA_SKIN, width: 0.1 * CM, alpha: pulse });
    if (!falling) return;

    for (let i = 1; i <= 4; i++) {
      const from = meteorAt({ ...bomb, timer: bomb.timer - i * 0.07 });
      const to = meteorAt({ ...bomb, timer: bomb.timer - i * 0.07 - 0.035 });
      if (bomb.timer - i * 0.07 < 0) break;
      g.moveTo(from.x * CM, -from.y * CM).lineTo(to.x * CM, -to.y * CM).stroke({ color: SPOUT, width: (0.3 - i * 0.04) * CM, cap: 'round' });
    }
    const at = meteorAt(bomb);
    const r = METEOR.radius * CM;
    const [cx, cy] = [at.x * CM, -at.y * CM];
    g.circle(cx, cy, r * 1.35).fill({ color: LAVA, alpha: 0.35 });
    g.circle(cx, cy, r).fill(BOMB_ROCK);
    g.moveTo(cx - r * 0.6, cy - r * 0.3).lineTo(cx, cy + r * 0.1).lineTo(cx + r * 0.2, cy + r * 0.7);
    g.moveTo(cx, cy + r * 0.1).lineTo(cx + r * 0.6, cy - r * 0.35);
    g.stroke({ color: SPOUT, width: r * 0.22, cap: 'round', join: 'round' });
  }

  private drawSnowball(g: Graphics, x: number, y: number, rolled: number, rumbling: boolean, speed: number): void {
    const r = SNOWBALL.radius;
    const shudder = rumbling && !this.calm ? Math.sin(this.clock * 55) * 0.08 : 0;
    const cx = (x + shudder) * CM;
    const cy = y * CM;
    if (rumbling && this.calm) g.circle(cx, cy, (r + 0.4) * CM).fill({ color: WARNING, alpha: 0.25 });
    // Speed lines streaming out behind, as on the artboard.
    if (!rumbling && speed > 5) {
      for (const [dy, len] of [[-0.9, 1.2], [-0.1, 1.6], [0.7, 1.0]] as const) {
        g.moveTo((x - r - 0.3) * CM, (y + dy) * CM)
          .lineTo((x - r - 0.3 - len * (speed / SNOWBALL.topSpeed)) * CM, (y + dy - 0.2) * CM)
          .stroke({ color: SNOW, width: 0.14 * CM, cap: 'round', alpha: 0.9 });
      }
      // Puffs kicked up where it touches the ground.
      for (let i = 0; i < 4; i++) {
        const back = r * (0.2 + i * 0.45);
        g.circle((x - back) * CM, (y + r * 0.85) * CM, (0.45 - i * 0.08) * CM).fill({ color: SNOW, alpha: 0.75 - i * 0.15 });
      }
    }
    g.circle(cx, cy, r * CM).fill(SNOW);
    // Shade underneath, like the artboard's ball.
    g.circle(cx, cy + 0.35 * r * CM, r * 0.82 * CM).fill({ color: SNOW_SHADE, alpha: 0.45 });
    g.circle(cx - 0.3 * r * CM, cy - 0.35 * r * CM, r * 0.45 * CM).fill({ color: SNOW, alpha: 0.9 });
    // A few lumps going round, so it reads as rolling.
    const turn = rolled / r;
    for (let i = 0; i < 3; i++) {
      const a = turn + (i * Math.PI * 2) / 3;
      g.circle(cx + Math.cos(a) * r * 0.6 * CM, cy + Math.sin(a) * r * 0.6 * CM, 0.18 * CM).fill({ color: SNOW_SHADE, alpha: 0.8 });
    }
  }

  /** A snowball badge on the left edge with an arrow pointing back at it; bigger as it gets closer. */
  private drawChaseBadge(g: Graphics, leftEdge: number, y: number, distance: number): void {
    const near = Math.max(0, 1 - distance / 30);
    const pulse = this.calm ? 0 : Math.sin(this.clock * 8) * 0.06;
    const r = 0.45 + 0.25 * near + pulse;
    const cx = (leftEdge + 0.75 + r) * CM;
    const cy = y * CM;
    g.circle(cx, cy, (r + 0.12) * CM).fill({ color: WARNING, alpha: 0.85 });
    g.circle(cx, cy, r * CM).fill(SNOW);
    g.circle(cx, cy + r * 0.3 * CM, r * 0.75 * CM).fill({ color: SNOW_SHADE, alpha: 0.5 });
    const tip = (leftEdge + 0.2) * CM;
    const back = (leftEdge + 0.62) * CM;
    g.poly([tip, cy, back, cy - 0.28 * CM, back, cy + 0.28 * CM]).fill(WARNING);
  }

  private drawLog(g: Graphics, log: Log): void {
    const rumbling = log.state === 'rumbling';
    const shudder = rumbling && !this.calm ? Math.sin(this.clock * 50) * 0.05 : 0;
    if (rumbling) g.circle(log.x * CM, -log.y * CM, (LOG.radius + 0.25) * CM).fill({ color: WARNING, alpha: this.calm ? 0.35 : 0.25 + 0.15 * Math.sin(this.clock * 12) });
    drawLogEnd(g, (log.x + shudder) * CM, -log.y * CM, LOG.radius * CM, log.rolled / LOG.radius);
  }

  /** A log on the right edge with an arrow pointing at where it's coming from. */
  private drawLogBadge(g: Graphics, rightEdge: number, log: Log, place: number): void {
    const pulse = this.calm ? 0 : Math.sin(this.clock * 8) * 0.05;
    const r = (0.45 + pulse) * CM;
    const cx = (rightEdge - 1.25 - place * 1.2) * CM;
    const cy = (-log.y - 0.3) * CM;
    g.circle(cx, cy, r + 0.12 * CM).fill({ color: WARNING, alpha: 0.85 });
    drawLogEnd(g, cx, cy, r, 0);
    if (place > 0) return;
    const back = (rightEdge - 0.62) * CM;
    g.poly([(rightEdge - 0.2) * CM, cy, back, cy - 0.28 * CM, back, cy + 0.28 * CM]).fill(WARNING);
  }

  private drawIcicle(g: Graphics, x: number, rootY: number, wobbling: boolean): void {
    const half = 0.22;
    const lean = wobbling && !this.calm ? Math.sin(this.clock * 40) * 0.12 : 0;
    const tip = rootY + ICICLE.length;
    const pts = [x - half, rootY, x + half, rootY, x + lean, tip].map((v) => v * CM);
    if (wobbling && this.calm) g.circle(x * CM, (rootY + ICICLE.length / 2) * CM, 0.6 * CM).fill({ color: WARNING, alpha: 0.3 });
    g.poly(pts).fill(ICE);
    g.poly([x, rootY, x + half, rootY, x + lean, tip].map((v) => v * CM)).fill(ICE_SHADE);
  }

  private spray(x: number, y: number, count: number, size: number, colour: number, speed: number, random: () => number): void {
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI * random();
      const v = speed * (0.4 + 0.6 * random());
      this.shards.push({ x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v, age: 0, size: size * (0.6 + random()), colour });
    }
  }

  private drawShards(g: Graphics, dt: number): void {
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const s = this.shards[i]!;
      s.age += dt;
      if (s.age > SHARD_LIFE) {
        this.shards.splice(i, 1);
        continue;
      }
      s.vy += 18 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      g.circle(s.x * CM, s.y * CM, s.size * CM).fill({ color: s.colour, alpha: 1 - s.age / SHARD_LIFE });
    }
  }
}

/** The end of a log, as the artboard draws it: bark, wood, rings and three cracks. */
function drawLogEnd(g: Graphics, x: number, y: number, r: number, turn: number): void {
  g.circle(x, y, r).fill(LOG_BARK);
  g.circle(x, y, r * 0.71).fill(LOG_WOOD);
  g.circle(x, y, r * 0.45).fill(LOG_RING);
  g.circle(x, y, r * 0.21).fill(LOG_BARK);
  const at = (px: number, py: number): [number, number] => {
    const [c, s] = [Math.cos(turn) * (r / 38), Math.sin(turn) * (r / 38)];
    return [x + px * c - py * s, y + px * s + py * c];
  };
  for (const [fx, fy, tx, ty] of [[0, -27, 0, -17], [20, 18, 12, 12], [-24, 10, -15, 6]] as const) g.moveTo(...at(fx, fy)).lineTo(...at(tx, ty));
  g.stroke({ color: LOG_RING, width: (r * 3) / 38, cap: 'round' });
  // A knot in the bark, so you can see it rolling.
  g.circle(...at(0, 32), r * 0.09).fill(LOG_RING);
}
