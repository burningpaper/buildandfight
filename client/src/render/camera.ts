/**
 * Follows the car. The world is scaled to the screen height so an iPad and an
 * iPhone see a similar slice of the level (spec §4), and the camera looks a
 * little ahead in the direction the car is going. When a helicopter flies high
 * it slides up the screen, so its pilot can still see the ground. On the moon,
 * where a boosted jump goes higher than that can show, the camera pulls back.
 * So it does with something giant chasing you, to show that as well.
 */
import type { Container } from 'pixi.js';

/** How many metres of world fit from top to bottom of the screen. */
export const VISIBLE_HEIGHT_M = 10;
/** Where the car sits on screen, as fractions of width and height. */
const CAR_SCREEN_X = 0.38;
const CAR_SCREEN_Y = 0.62;
/** A helicopter may fly this high before the camera looks down for it, metres. */
const LOOK_DOWN_ABOVE_M = 2;
/** Then it looks down this much for every metre more... */
const LOOK_DOWN = 0.7;
/** ...up to this share of the screen, so the helicopter stays clear of the top. */
const MOST_LOOK_DOWN = 0.32;
/** Pulling back keeps this much ground in view under a jumping car, metres... */
const GROUND_IN_VIEW_M = 1.5;
/** ...but never shows more than this many times the usual height, or the car gets too small. */
const MOST_PULL_BACK = 1.6;
/** In a boss fight it may pull back further, to show both sides of it. */
const MOST_FIGHT_PULL_BACK = 1.9;
/** Room kept beyond the car and the boss at each side, metres. */
const FIGHT_MARGIN_M = 4.5;
/** Pulled back, it looks up a little: the extra room is better spent on the sky than the soil. */
const FIGHT_LOOK_UP = 0.12;

/** A spot to keep in view, metres, and how much height to show round it. */
export interface Held {
  x: number;
  y: number;
  height: number;
}

export class Camera {
  x = 0;
  y = 0;
  pixelsPerMetre = 80;
  /** The scale without any pulling back, so far-off scenery holds still. */
  usualPixelsPerMetre = 80;
  private pullBack = 1;
  private lookAhead = 0;
  private width = 1;
  private height = 1;

  /** `visibleHeight`: how many metres fit from top to bottom. A level with a lot of sky shows more. */
  constructor(
    private readonly visibleHeight: number = VISIBLE_HEIGHT_M,
    private readonly pullsBack = false,
  ) {}

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.usualPixelsPerMetre = height / this.visibleHeight;
    this.pixelsPerMetre = this.usualPixelsPerMetre / this.pullBack;
  }

  /** Jump straight to a point (used when spawning). */
  snapTo(x: number, y: number): void {
    this.x = x;
    this.y = y;
    this.lookAhead = 0;
    this.pullBack = 1;
    this.pixelsPerMetre = this.usualPixelsPerMetre;
  }

  /**
   * `height`: metres above the ground, for something flying. `behind`: how
   * much must be in view behind the car, metres. What's ahead stays as it was.
   * `middle`: a height to hold in the middle of the screen, whatever the car does.
   */
  follow(x: number, y: number, vx: number, dt: number, height = 0, behind = 0, middle?: number): void {
    const usualAhead = Math.max(-3, Math.min(3, vx * 0.25));
    const usualWidth = this.width / this.usualPixelsPerMetre;
    const more = Math.max(0, behind - (CAR_SCREEN_X * usualWidth - usualAhead));
    const targetAhead = usualAhead - (1 - CAR_SCREEN_X) * more;
    this.lookAhead += (targetAhead - this.lookAhead) * Math.min(1, dt * 1.5);
    const ease = Math.min(1, dt * 6);
    this.x += (x + this.lookAhead - this.x) * ease;
    this.pullBackTo(Math.max(1 + more / usualWidth, this.pullsBack ? this.pullBackFor(height) : 1), dt);
    const down = Math.min(this.visibleHeight * this.pullBack * MOST_LOOK_DOWN, Math.max(0, height - LOOK_DOWN_ABOVE_M) * LOOK_DOWN);
    const target = middle === undefined ? y - down : middle - this.visibleHeight * this.pullBack * (CAR_SCREEN_Y - 0.5);
    this.y += (target - this.y) * Math.min(1, dt * 3);
  }

  /**
   * A boss fight: keeps the car and the boss both on screen, pulling back as
   * they get further apart, or you'd never see a warning coming. When even
   * that isn't enough, the car wins.
   */
  followFight(car: { x: number; y: number }, bossX: number, dt: number): void {
    const usualWidth = this.width / this.usualPixelsPerMetre;
    const between = Math.abs(car.x - bossX);
    const target = Math.max(1, Math.min(MOST_FIGHT_PULL_BACK, (between + FIGHT_MARGIN_M * 2) / usualWidth));
    this.pullBack += (target - this.pullBack) * Math.min(1, dt * 5);
    this.pixelsPerMetre = this.usualPixelsPerMetre / this.pullBack;
    const width = this.visibleWidth();
    const half = width / 2 - FIGHT_MARGIN_M;
    const middle = Math.max(car.x - half, Math.min(car.x + half, (car.x + bossX) / 2));
    const ease = Math.min(1, dt * 6);
    this.x += (middle - width * (0.5 - CAR_SCREEN_X) - this.x) * ease;
    this.y += (Math.max(0, car.y * 0.5) + FIGHT_LOOK_UP * this.visibleHeight * (this.pullBack - 0.9) - this.y) * Math.min(1, dt * 3);
  }

  /** Keeps one spot in the middle of the screen, with this much height round it in view: a loop, while you go round it. */
  hold({ x, y, height }: Held, dt: number): void {
    this.pullBackTo(Math.max(1, Math.min(MOST_PULL_BACK, height / this.visibleHeight)), dt);
    this.lookAhead = 0;
    const ease = Math.min(1, dt * 4);
    this.x += (x - this.visibleWidth() * (0.5 - CAR_SCREEN_X) - this.x) * ease;
    this.y += (y - this.visibleHeight * this.pullBack * (CAR_SCREEN_Y - 0.5) - this.y) * ease;
  }

  /** Far enough back to have the ground under a high jump on screen. */
  private pullBackFor(height: number): number {
    const mostBelow = this.visibleHeight * (1 - CAR_SCREEN_Y + MOST_LOOK_DOWN);
    return Math.max(1, Math.min(MOST_PULL_BACK, (height + GROUND_IN_VIEW_M) / mostBelow));
  }

  private pullBackTo(target: number, dt: number): void {
    this.pullBack += (target - this.pullBack) * Math.min(1, dt * 2.5);
    this.pixelsPerMetre = this.usualPixelsPerMetre / this.pullBack;
  }

  /** Where a world point (metres, y up) lands on screen, in CSS pixels. */
  toScreen(x: number, y: number): { x: number; y: number } {
    return {
      x: this.width * CAR_SCREEN_X + (x - this.x) * this.pixelsPerMetre,
      y: this.height * CAR_SCREEN_Y - (y - this.y) * this.pixelsPerMetre,
    };
  }

  /** The world x at the left edge of the screen, metres. */
  leftEdge(): number {
    return this.x - (this.width * CAR_SCREEN_X) / this.pixelsPerMetre;
  }

  /** The world y (metres, y up) at the bottom of the screen. */
  bottomEdge(): number {
    return this.y - this.visibleHeight * this.pullBack * (1 - CAR_SCREEN_Y);
  }

  /** How many metres of world fit across the screen. */
  visibleWidth(): number {
    return this.width / this.pixelsPerMetre;
  }

  apply(world: Container): void {
    world.scale.set(this.pixelsPerMetre);
    world.position.set(
      this.width * CAR_SCREEN_X - this.x * this.pixelsPerMetre,
      this.height * CAR_SCREEN_Y + this.y * this.pixelsPerMetre,
    );
  }
}
