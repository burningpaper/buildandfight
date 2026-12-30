/**
 * The big bubble of air a car or a walker rides in under water. A helicopter
 * hasn't got one. It's only a picture: nothing bumps into it, and shells and
 * other bubbles go straight through.
 *
 * It's made to fit the build, and goes flat underneath on the sand, so wheels
 * and feet still stand on the ground. It wobbles gently, stretches with speed,
 * shivers when its vehicle is hurt, pops when that's wrecked, and blows up
 * again at the flag. With Reduce Motion on it keeps still.
 *
 * It must never be taken for a jellyfish's warning (seaView.ts): that's a
 * filled yellow circle with a ring closing in. This is nearly clear, pale
 * blue, stays with the car, and its shine is only at the top.
 *
 * The outline is drawn once for each step from round to flat, as a level
 * opens. After that it's only moved and scaled. World layer coordinates:
 * metres, y down; drawn in centimetres so curves stay smooth (see space.ts).
 */
import { Container, Graphics, GraphicsContext } from 'pixi.js';
import { isHelicopter, isWalker, type Build } from '../../../shared/build.ts';
import { UNITS_PER_METRE, WALKER_ART, type Rect } from '../../../shared/mounts.ts';
import { partPlacements } from '../../../shared/placements.ts';
import type { LevelId } from '../../../shared/level/levels.ts';
import { LEVEL_DATA } from '../../../shared/level/registry.ts';
import { ORIGIN_ART, type VehiclePose } from '../../../shared/sim/vehicle.ts';
import { TAU, hash } from './living/noise.ts';
import { CM } from './space.ts';

const { sin, cos, min, max, abs, sign, PI } = Math;
const FILM = 0xd8f7ff;

/** Air between the vehicle and the bubble, metres. */
const ROOM_M = 0.18;
/** At least this high for its width, so a long low car's looks like a bubble and not a sausage. */
const PLUMP = 0.62;
/** The car's own body, in chassis art units. Its wheels hang under it. */
const CAR_BODY: Rect = { x: 62, y: 172, w: 502, h: 90 };
/** From a vehicle's middle down to the ground it stands on, metres. */
const CAR_STANDS_M = 0.63;
const WALKER_STANDS_M = (WALKER_ART.groundY - ORIGIN_ART.y) / UNITS_PER_METRE;
/** Afloat, the bubble hangs this much lower, metres. */
const HANGS_M = 0.45;

/** Steps from round to flat, and how long going all the way takes, seconds. */
const STEPS = 8;
const FLATTEN_SECONDS = 0.22;
/** How square the bubble is: 2 is an ellipse, and on the ground its underside is much squarer. */
const ROUND = 2;
const TOP = 2.3;
const FLAT = 5;
const CORNERS = 72;

const WOBBLE = { share: 0.012, speed: 2.4 } as const;
const STRETCH = { share: 0.045, fullSpeed: 9 } as const;
const SHIVER = { share: 0.055, seconds: 0.6, speed: 26 } as const;
const BLOW_UP_SECONDS = 0.55;
const POP_SECONDS = 0.35;

/** Metres from the vehicle's middle, y down. */
export interface BubbleShape {
  /** Where the middle of the bubble is, along the vehicle. */
  x: number;
  halfWidth: number;
  up: number;
  /** Down to the ground when the vehicle stands on it. */
  down: number;
}

export function bubbleShape(build: Build): BubbleShape {
  const walks = isWalker(build);
  const parts = partPlacements(build).map((p) => p.rect);
  const boxes = [walks ? WALKER_ART.hull : CAR_BODY, ...(walks && !build.parts.middle ? [WALKER_ART.dome] : []), ...parts].map(inMetres);
  const left = min(...boxes.map((b) => b.left));
  const right = max(...boxes.map((b) => b.right));
  const x = (left + right) / 2;
  const top = max(...boxes.map((b) => b.up));
  // Whatever is highest is nowhere near as wide as the bubble's waist, or its corners would stick out.
  const highest = boxes.filter((b) => b.up > top - 0.3).map((b) => max(abs(b.left - x), abs(b.right - x)));
  const halfWidth = max((right - left) / 2 + ROOM_M, max(...highest) / 0.78);
  // Tall enough that every box's top corners are inside.
  const inside = boxes.map((b) => b.up / narrowing(max(abs(b.left - x), abs(b.right - x)) / halfWidth, TOP));
  const up = max(halfWidth * PLUMP, ...inside.map((up) => min(up, top + 0.6))) + ROOM_M;
  return { x, halfWidth, up, down: walks ? WALKER_STANDS_M : CAR_STANDS_M };
}

function inMetres({ x, y, w }: Rect): { left: number; right: number; up: number } {
  return { left: (x - ORIGIN_ART.x) / UNITS_PER_METRE, right: (x + w - ORIGIN_ART.x) / UNITS_PER_METRE, up: (ORIGIN_ART.y - y) / UNITS_PER_METRE };
}

/** How high the outline still is this share of the way out, from 1 in the middle to 0 at the side. */
const narrowing = (out: number, square: number): number => (1 - min(1, out) ** square) ** (1 / square);

/** Only land vehicles, and only where there's sea. */
export function hasAirBubble(level: LevelId, build: Build): boolean {
  return LEVEL_DATA.get(level)?.sea !== undefined && !isHelicopter(build);
}

export function airBubbleFor(level: LevelId, build: Build, calm: boolean): AirBubble | null {
  return hasAirBubble(level, build) ? new AirBubble(build, calm) : null;
}

/** The outline, `flat` from 0 (afloat) to 1 (on the ground). `inset` shrinks it, metres. */
function outline({ halfWidth, up, down }: BubbleShape, flat: number, inset = 0): (angle: number) => [number, number] {
  const under = down + HANGS_M * (1 - flat);
  const square = ROUND + (FLAT - ROUND) * flat;
  return (angle) => {
    const [c, s] = [cos(angle), sin(angle)];
    const n = s < 0 ? TOP : square;
    const at = (v: number, size: number) => sign(v) * abs(v) ** (2 / n) * (size - inset) * CM;
    return [at(c, halfWidth), at(s, s < 0 ? up : under)];
  };
}

function drawFilm(shape: BubbleShape, flat: number): GraphicsContext {
  const g = new GraphicsContext();
  const along = (from: number, to: number, inset: number) => {
    const at = outline(shape, flat, inset);
    const count = Math.ceil((CORNERS * abs(to - from)) / TAU);
    for (let i = 0; i <= count; i++) {
      const [x, y] = at(from + ((to - from) * i) / count);
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
  };
  along(0, TAU, 0);
  g.closePath().fill({ color: FILM, alpha: 0.07 });
  along(0, TAU, 0.07);
  g.closePath().stroke({ color: FILM, width: 13, alpha: 0.13, join: 'round' });
  along(0, TAU, 0);
  g.closePath().stroke({ color: 0xffffff, width: 3, alpha: 0.6, join: 'round' });
  // Its shine: a long streak and a dot at the top left, and a faint one opposite.
  along(PI * 1.12, PI * 1.32, 0.17);
  g.stroke({ color: 0xffffff, width: 9, alpha: 0.75, cap: 'round', join: 'round' });
  along(PI * 1.37, PI * 1.39, 0.17);
  g.stroke({ color: 0xffffff, width: 9, alpha: 0.75, cap: 'round', join: 'round' });
  along(PI * 1.86, PI * 1.95, 0.16);
  g.stroke({ color: 0xffffff, width: 5, alpha: 0.4, cap: 'round', join: 'round' });
  return g;
}

/** What it needs to know about the vehicle inside it. */
export interface BubbleRider {
  wrecked: boolean;
  health: number;
}

export class AirBubble {
  readonly root = new Container();
  private readonly film: Graphics;
  private readonly drops = new Graphics();
  private readonly shape: BubbleShape;
  /** From afloat to flat. */
  private readonly steps: GraphicsContext[];
  private flat = 1;
  private clock = 0;
  private shiver = 0;
  /** Seconds since it began to blow up, and since it popped. */
  private blowing = BLOW_UP_SECONDS;
  private popped = Infinity;
  private last: BubbleRider = { wrecked: false, health: 0 };

  constructor(
    build: Build,
    private readonly calm: boolean,
  ) {
    this.shape = bubbleShape(build);
    this.steps = Array.from({ length: STEPS + 1 }, (_, i) => drawFilm(this.shape, i / STEPS));
    this.film = new Graphics(this.steps[STEPS]!);
    this.root.scale.set(1 / CM);
    this.root.addChild(this.film, this.drops);
  }

  update(pose: VehiclePose, rider: BubbleRider, dt: number): void {
    this.clock += dt;
    this.notice(rider);
    if (rider.wrecked) return this.pop(dt);
    this.film.visible = true;
    this.drops.visible = false;
    this.film.position.set((pose.x + cos(pose.angle) * this.shape.x) * CM, -(pose.y + sin(pose.angle) * this.shape.x) * CM);
    this.film.rotation = -pose.angle;
    this.flat = max(0, min(1, this.flat + ((pose.grounded ? 1 : -1) * dt) / FLATTEN_SECONDS));
    this.film.context = this.steps[Math.round(this.flat * STEPS)]!;
    this.stretch(Math.hypot(pose.vx, pose.vy), dt);
  }

  /** Hurt, wrecked, or back at the flag. */
  private notice(rider: BubbleRider): void {
    if (rider.wrecked && !this.last.wrecked) this.popped = 0;
    if (!rider.wrecked && this.last.wrecked) this.blowing = 0;
    if (!rider.wrecked && rider.health < this.last.health) this.shiver = SHIVER.seconds;
    this.last = { wrecked: rider.wrecked, health: rider.health };
  }

  private stretch(speed: number, dt: number): void {
    if (this.calm) return;
    this.blowing = min(BLOW_UP_SECONDS, this.blowing + dt);
    this.shiver = max(0, this.shiver - dt);
    const size = blownUp(this.blowing / BLOW_UP_SECONDS);
    const wobble = sin(this.clock * WOBBLE.speed) * WOBBLE.share;
    const shiver = sin(this.shiver * SHIVER.speed) * SHIVER.share * (this.shiver / SHIVER.seconds);
    const longer = min(1, speed / STRETCH.fullSpeed) * STRETCH.share + wobble + shiver;
    // On the ground it mustn't lift off the sand, so there it only grows longer.
    this.film.scale.set(size * (1 + longer), size * (1 - longer * (1 - this.flat * 0.8)));
  }

  /** The film is gone at once; drops of it fly out from where it was. */
  private pop(dt: number): void {
    this.popped += dt;
    this.film.visible = false;
    const t = this.popped / POP_SECONDS;
    this.drops.visible = t < 1;
    this.drops.clear();
    if (t >= 1) return;
    this.drops.position.copyFrom(this.film.position);
    this.drops.rotation = this.film.rotation;
    const at = outline(this.shape, this.flat);
    const out = this.calm ? 1 : 1 + t * 0.3;
    for (let i = 0; i < 18; i++) {
      const [x, y] = at(((i + hash(i) * 0.6) / 18) * TAU);
      this.drops.circle(x * out, y * out, (4 + 6 * hash(i * 3.7)) * (1 - t * 0.5));
    }
    this.drops.fill({ color: FILM, alpha: 0.85 * (1 - t) });
  }

  destroy(): void {
    this.root.destroy({ children: true });
    for (const step of this.steps) step.destroy();
  }
}

/** From nothing to full size, going a little past it on the way. */
function blownUp(t: number): number {
  const left = 1 - t;
  return 1 - left ** 3 + 0.35 * left * left * t;
}
