/**
 * Puffs of dust kicked up behind wheels rolling on sand (design: the soft
 * circles trailing behind each car in LevelDesert). Each puff swells, drifts
 * up and back, and fades. One Graphics, redrawn each frame: there are never
 * more than a few dozen puffs.
 *
 * A helicopter climbing low over the ground blows puffs out to both sides
 * from under it (`blow`), with the same puffs.
 *
 * With Reduce Motion on there are far fewer, and they don't swell.
 */
import { Graphics } from 'pixi.js';

interface Puff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  size: number;
}

/** How long a puff lasts, seconds; and on the moon, where dust hangs about. */
const LIFE = 0.8;
const DRIFTING_LIFE = 2.2;
/** Puffs per second from each wheel at full speed. */
const RATE = 14;
/** Slower than this (m/s), wheels don't throw up dust. */
const MIN_SPEED = 1.5;

/**
 * Puffs are drawn in centimetres and the graphic scaled down: Pixi gives a
 * circle more sides the bigger its radius, and a 20 cm circle in metres
 * comes out as a hexagon.
 */
const CM = 100;

export class DustView {
  readonly root = new Graphics();
  private readonly puffs: Puff[] = [];
  private owed = 0;

  constructor(
    private readonly colour: string,
    private readonly calm: boolean,
    /** Low gravity: puffs last longer and drift. */
    private readonly drifts = false,
  ) {
    this.root.scale.set(1 / CM);
  }

  /**
   * `wheels` are the wheels on sand this frame (world metres, y up), `vx` the
   * car's speed. Faster cars throw more dust.
   */
  update(dt: number, wheels: readonly { x: number; y: number }[], vx: number): void {
    const speed = Math.abs(vx);
    if (wheels.length && speed > MIN_SPEED) {
      const rate = (this.calm ? RATE / 4 : RATE) * Math.min(1, speed / 10);
      this.owed += rate * dt * wheels.length;
      while (this.owed >= 1) {
        this.owed -= 1;
        const wheel = wheels[Math.floor(Math.random() * wheels.length)]!;
        const back = -Math.sign(vx);
        this.puffs.push({
          x: wheel.x + back * 0.3,
          y: wheel.y - 0.25,
          vx: back * (0.8 + Math.random()),
          vy: 0.5 + Math.random() * 0.6,
          age: 0,
          size: 0.18 + Math.random() * 0.12,
        });
      }
    }
    this.draw(dt);
  }

  /**
   * A rotor's downdraught: puffs blown out both ways along the ground under
   * it. `strength` 0..1 (1 when skimming the ground). Call before `update`,
   * which draws them.
   */
  blow(dt: number, under: { x: number; y: number }, strength: number): void {
    this.owed += (this.calm ? RATE / 4 : RATE) * 1.5 * strength * dt;
    while (this.owed >= 1) {
      this.owed -= 1;
      const side = Math.random() < 0.5 ? -1 : 1;
      this.puffs.push({
        x: under.x + side * (0.2 + Math.random() * 0.4),
        y: under.y + 0.1,
        vx: side * (1.5 + Math.random() * 1.5),
        vy: 0.2 + Math.random() * 0.4,
        age: 0,
        size: 0.16 + Math.random() * 0.1,
      });
    }
  }

  private draw(dt: number): void {
    const life = this.drifts ? DRIFTING_LIFE : LIFE;
    const g = this.root.clear();
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const puff = this.puffs[i]!;
      puff.age += dt;
      if (puff.age >= life) {
        this.puffs.splice(i, 1);
        continue;
      }
      puff.x += puff.vx * dt;
      puff.y += puff.vy * dt;
      const t = puff.age / life;
      const radius = this.calm ? puff.size : puff.size * (1 + t * 1.6);
      g.circle(puff.x * CM, -puff.y * CM, radius * CM).fill({ color: this.colour, alpha: 0.75 * (1 - t) });
    }
  }
}
