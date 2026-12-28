/**
 * Follows the car. The world is scaled to the screen height so an iPad and an
 * iPhone see a similar slice of the level (spec §4), and the camera looks a
 * little ahead in the direction the car is going. When a helicopter flies high
 * it slides up the screen, so its pilot can still see the ground.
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

export class Camera {
  x = 0;
  y = 0;
  pixelsPerMetre = 80;
  private lookAhead = 0;
  private width = 1;
  private height = 1;

  /** `visibleHeight`: how many metres fit from top to bottom. A level with a lot of sky shows more. */
  constructor(private readonly visibleHeight: number = VISIBLE_HEIGHT_M) {}

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.pixelsPerMetre = height / this.visibleHeight;
  }

  /** Jump straight to a point (used when spawning). */
  snapTo(x: number, y: number): void {
    this.x = x;
    this.y = y;
    this.lookAhead = 0;
  }

  /** `height`: metres above the ground, for something flying. */
  follow(x: number, y: number, vx: number, dt: number, height = 0): void {
    const targetAhead = Math.max(-3, Math.min(3, vx * 0.25));
    this.lookAhead += (targetAhead - this.lookAhead) * Math.min(1, dt * 1.5);
    const ease = Math.min(1, dt * 6);
    this.x += (x + this.lookAhead - this.x) * ease;
    const down = Math.min(this.visibleHeight * MOST_LOOK_DOWN, Math.max(0, height - LOOK_DOWN_ABOVE_M) * LOOK_DOWN);
    this.y += (y - down - this.y) * Math.min(1, dt * 3);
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
    return this.y - this.visibleHeight * (1 - CAR_SCREEN_Y);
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
