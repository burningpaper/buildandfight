/**
 * The car blowing up when robots wreck it.
 *
 * A wreck used to be the car simply vanishing for three seconds. Now it goes
 * off: a white-hot flash, a fireball, a ring of air punching outwards, sparks,
 * and then the car itself flies apart. Each picture the car is drawn from
 * (chassis, cabin, engine, cannon, wheels...) is copied where it was and
 * thrown up and away, spinning, to bounce once and fade. Black smoke rolls
 * up from where it stood. The sim doesn't know any of this happens: it's all
 * drawing, started by the `wrecked` event.
 *
 * With Reduce Motion on, there's no flying or shaking: the car's pieces
 * flash and fade where they stand, under a soft puff of smoke.
 *
 * Coordinates are the world layer's: metres, y down.
 */
import { Container, Graphics, Sprite } from 'pixi.js';
import type { CarPiece } from './vehicleView.ts';

interface Debris {
  sprite: Sprite;
  vx: number;
  vy: number;
  spin: number;
  floor: number;
  bounced: boolean;
  age: number;
}

interface Blast {
  x: number;
  y: number;
  age: number;
  sparks: { angle: number; speed: number }[];
  smoke: { dx: number; rise: number; size: number; delay: number }[];
}

/** Gravity on flying pieces, m/s² (a bit more than the sim's, so they read as heavy). */
const GRAVITY = 22;
/** How long pieces fly before fading, and how long the fade takes. */
const FLY_SECONDS = 1.7;
const FADE_SECONDS = 0.6;
/** How long the fireball, ring and smoke last. */
const BLAST_SECONDS = 2.4;
/** How hard the screen shakes at the start, metres, and how fast it dies away (per second). */
const SHAKE_M = 0.35;
const SHAKE_DECAY = 6;
/** Drawn in centimetres, so circles stay round (see DustView). */
const CM = 100;

export class ExplosionView {
  readonly root = new Container();
  private readonly debrisLayer = new Container();
  private readonly fire = new Graphics();
  private readonly debris: Debris[] = [];
  private readonly blasts: Blast[] = [];
  private shake = 0;

  constructor(private readonly calm: boolean) {
    this.fire.scale.set(1 / CM);
    this.root.addChild(this.debrisLayer, this.fire);
  }

  /** Blows the car up: `pieces` from `VehicleView.pieces()`, centred at (x, y). */
  blowUp(pieces: readonly CarPiece[], x: number, y: number, random: () => number = Math.random): void {
    for (const piece of pieces) this.debris.push(this.throwPiece(piece, x, y, random));
    this.blasts.push({
      x,
      y,
      age: 0,
      sparks: Array.from({ length: this.calm ? 0 : 14 }, () => ({ angle: random() * Math.PI * 2, speed: 6 + random() * 8 })),
      smoke: Array.from({ length: this.calm ? 3 : 9 }, (_, i) => ({
        dx: (random() - 0.5) * 2.4,
        rise: 1.2 + random() * 1.6,
        size: 0.7 + random() * 0.7,
        delay: i * 0.06,
      })),
    });
    if (!this.calm) this.shake = SHAKE_M;
  }

  /** Shakes the screen without an explosion: the snowball's rumble. Not under Reduce Motion. */
  shakeScreen(metres: number): void {
    if (!this.calm) this.shake = Math.max(this.shake, metres);
  }

  /** How far to nudge the world this frame for the shake, metres. */
  shakeOffset(random: () => number = Math.random): { x: number; y: number } {
    if (this.shake < 0.005) return { x: 0, y: 0 };
    return { x: (random() - 0.5) * 2 * this.shake, y: (random() - 0.5) * 2 * this.shake };
  }

  /** True while anything is still flying, burning or fading. */
  get busy(): boolean {
    return this.debris.length > 0 || this.blasts.length > 0;
  }

  update(dt: number): void {
    this.shake *= Math.exp(-SHAKE_DECAY * dt);
    this.moveDebris(dt);
    this.drawBlasts(dt);
  }

  /** Clears everything at once: the car is back, or the screen is going. */
  clear(): void {
    for (const piece of this.debris) piece.sprite.destroy();
    this.debris.length = 0;
    this.blasts.length = 0;
    this.fire.clear();
    this.shake = 0;
  }

  private throwPiece(piece: CarPiece, cx: number, cy: number, random: () => number): Debris {
    const sprite = new Sprite(piece.texture);
    sprite.anchor.set(piece.anchor.x, piece.anchor.y);
    sprite.position.set(piece.x, piece.y);
    sprite.rotation = piece.rotation;
    sprite.scale.set(piece.scaleX, piece.scaleY);
    this.debrisLayer.addChild(sprite);
    // Outwards from the middle of the car, and up; a little random so no two wrecks look alike.
    const out = piece.x - cx;
    const moving = !this.calm;
    return {
      sprite,
      vx: moving ? out * 3 + (random() - 0.5) * 6 : 0,
      vy: moving ? -(6 + random() * 6) : 0,
      spin: moving ? (random() - 0.5) * 16 : 0,
      // Pieces land about where the car's wheels were.
      floor: cy + 0.7,
      bounced: false,
      age: 0,
    };
  }

  private moveDebris(dt: number): void {
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const piece = this.debris[i]!;
      const { sprite } = piece;
      if (!this.calm) {
        piece.vy += GRAVITY * dt;
        sprite.x += piece.vx * dt;
        sprite.y += piece.vy * dt;
        sprite.rotation += piece.spin * dt;
        if (sprite.y > piece.floor && piece.vy > 0) {
          sprite.y = piece.floor;
          // One good bounce, then they skid and settle.
          piece.vy = piece.bounced ? 0 : -piece.vy * 0.35;
          piece.vx *= 0.5;
          piece.spin *= 0.5;
          piece.bounced = true;
        }
      }
      piece.age += dt;
      const fadeFrom = this.calm ? 0.3 : FLY_SECONDS;
      sprite.alpha = piece.age < fadeFrom ? 1 : Math.max(0, 1 - (piece.age - fadeFrom) / FADE_SECONDS);
      // A quick hot tint at the start, cooling to scorched.
      sprite.tint = piece.age < 0.15 ? 0xfff2c0 : 0x6b625c;
      if (sprite.alpha <= 0) {
        sprite.destroy();
        this.debris.splice(i, 1);
      }
    }
  }

  private drawBlasts(dt: number): void {
    const g = this.fire.clear();
    for (let i = this.blasts.length - 1; i >= 0; i--) {
      const blast = this.blasts[i]!;
      blast.age += dt;
      if (blast.age > BLAST_SECONDS) {
        this.blasts.splice(i, 1);
        continue;
      }
      this.drawSmoke(g, blast);
      this.drawFireball(g, blast);
      this.drawSparks(g, blast);
    }
  }

  /** The flash, the fireball and the ring of air, all in the first half second. */
  private drawFireball(g: Graphics, { x, y, age }: Blast): void {
    const cx = x * CM;
    const cy = y * CM;
    if (age < 0.12) g.circle(cx, cy, (1 + age * 20) * CM).fill({ color: 0xffffff, alpha: 1 - age / 0.12 });
    if (age < 0.6) {
      const t = age / 0.6;
      const r = (0.8 + 2.2 * Math.sqrt(t)) * CM;
      g.circle(cx, cy, r).fill({ color: 0xff5a1f, alpha: 0.85 * (1 - t) });
      g.circle(cx, cy - 0.2 * CM * t, r * 0.62).fill({ color: 0xffb02e, alpha: 0.9 * (1 - t) });
      g.circle(cx, cy - 0.3 * CM * t, r * 0.32).fill({ color: 0xffef9a, alpha: 1 - t });
    }
    if (!this.calm && age < 0.45) {
      const t = age / 0.45;
      g.circle(cx, cy, (1 + 5 * t) * CM).stroke({ color: 0xffffff, width: 0.18 * CM * (1 - t), alpha: 0.6 * (1 - t) });
    }
  }

  private drawSparks(g: Graphics, { x, y, age, sparks }: Blast): void {
    if (age > 0.5) return;
    const fade = 1 - age / 0.5;
    for (const spark of sparks) {
      const d = spark.speed * age;
      const dx = Math.cos(spark.angle);
      const dy = Math.sin(spark.angle);
      const tail = 0.5 * fade;
      g.moveTo((x + dx * d) * CM, (y + dy * d) * CM)
        .lineTo((x + dx * (d - tail)) * CM, (y + dy * (d - tail)) * CM)
        .stroke({ color: 0xffe36b, width: 0.09 * CM, alpha: fade, cap: 'round' });
    }
  }

  /** Black smoke rolling up, swelling and thinning out. */
  private drawSmoke(g: Graphics, { x, y, age, smoke }: Blast): void {
    for (const puff of smoke) {
      const t = (age - 0.15 - puff.delay) / (BLAST_SECONDS - 0.3);
      if (t <= 0 || t >= 1) continue;
      const px = x + puff.dx * (0.5 + t);
      const py = y - puff.rise * t * (this.calm ? 0.4 : 1.6) - 0.4;
      const size = puff.size * (this.calm ? 1 : 0.6 + 1.2 * t);
      g.circle(px * CM, py * CM, size * CM).fill({ color: 0x2b2a30, alpha: 0.55 * (1 - t) });
    }
  }
}
