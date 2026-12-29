/**
 * A volcano going off, in the backdrop: smoke rolling out of the crater,
 * glowing rocks thrown up and falling down its sides, and lava running down
 * it. It always grumbles; every so often it blows, and everything gets bigger
 * for a few seconds.
 *
 * It's only scenery. The bombs that can hurt you are the level's own, and
 * they show where they'll land (hazardView.ts).
 *
 * Drawn in artboard px, in the row of scenery it belongs to. With Reduce
 * Motion on only the still glow and the rivers are drawn; the theme draws the
 * artboard's still spouts and smoke instead.
 */
import { Graphics } from 'pixi.js';

export interface Vent {
  /** The middle of the crater, artboard px. */
  x: number;
  y: number;
  /** 1 is the design's volcano; the ones far off are smaller. */
  size: number;
  /** Seconds from one big eruption to the next, and until the first. */
  every: number;
  first: number;
  /** Lines the lava runs down, from the crater. */
  rivers: readonly (readonly (readonly [number, number])[])[];
}

const SWELL_SECONDS = 0.4;
const FADE_SECONDS = 4.6;

/** How hard it's erupting at `time`: 0 is grumbling, 1 is the height of a big one. */
export function eruptionPower({ every, first }: Pick<Vent, 'every' | 'first'>, time: number): number {
  if (time < first) return 0;
  const since = (time - first) % every;
  if (since < SWELL_SECONDS) return since / SWELL_SECONDS;
  return Math.max(0, 1 - (since - SWELL_SECONDS) / FADE_SECONDS);
}

interface Rock {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
}

interface Smoke {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  age: number;
  life: number;
  colour: string;
}

/** Artboard px per second squared, for a volcano of size 1. */
const GRAVITY = 260;
const CRATER_HALF = 62;
/** How steeply the design's volcano falls away: rocks go out when they land on it. */
const SLOPE = 1.65;
const RIVER_STEPS = 24;
const MOST_ROCKS = 90;
const MOST_SMOKE = 46;
/** Many faint rings, so the glow has no edge. */
const GLOW_RINGS = 14;
const SMOKE = ['#41193a', '#48203a', '#3a1733'] as const;
const LIT_SMOKE = '#74303a';
const LAVA = '#ff7a2f';
const HOT = '#ffd35a';
const WHITE_HOT = '#fff0b0';

export class Eruption {
  readonly root = new Graphics();
  private readonly rocks: Rock[] = [];
  private readonly smoke: Smoke[] = [];
  private lastPower = 0;
  private owedRocks = 0;
  private owedSmoke = 0;

  constructor(
    private readonly vent: Vent,
    private readonly calm: boolean,
    /** Called as a big one begins. */
    private readonly onBlow: () => void = () => {},
    private readonly random: () => number = Math.random,
  ) {}

  update(dt: number, time: number): void {
    const power = this.calm ? 0 : eruptionPower(this.vent, time);
    if (!this.calm) {
      if (power > 0 && this.lastPower === 0) this.onBlow();
      this.lastPower = power;
      this.throwUp(dt, power);
      this.move(dt);
    }
    this.draw(time, power);
  }

  /** Rocks and smoke in the air, for tests. */
  get airborne(): { rocks: number; smoke: number } {
    return { rocks: this.rocks.length, smoke: this.smoke.length };
  }

  private throwUp(dt: number, power: number): void {
    this.owedRocks += (7 + 60 * power) * dt;
    this.owedSmoke += (3.5 + 9 * power) * dt;
    const spread = () => this.random() * 2 - 1;
    for (; this.owedRocks >= 1; this.owedRocks--) {
      if (this.rocks.length >= MOST_ROCKS) continue;
      // Not much higher than the top of the screen, which is only just above the crater.
      const speed = 120 + 70 * this.random() + power * (60 + 110 * this.random());
      this.rocks.push({ x: spread() * CRATER_HALF * 0.6, y: 0, vx: spread() * (45 + 150 * power), vy: -speed, r: 3 + 4 * this.random() + 3 * power * this.random() });
    }
    for (; this.owedSmoke >= 1; this.owedSmoke--) {
      if (this.smoke.length >= MOST_SMOKE) continue;
      const lit = this.random() < power * 0.7;
      this.smoke.push({
        x: spread() * CRATER_HALF * 0.6, y: -6, vx: 12 + 14 * this.random(), vy: -(38 + 26 * this.random() + 60 * power),
        r: 26 + 16 * this.random(), age: 0, life: 3.4 + 1.4 * this.random(), colour: lit ? LIT_SMOKE : SMOKE[Math.floor(this.random() * SMOKE.length)]!,
      });
    }
  }

  private move(dt: number): void {
    for (let i = this.rocks.length - 1; i >= 0; i--) {
      const rock = this.rocks[i]!;
      rock.vy += GRAVITY * dt;
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      const side = Math.max(0, (Math.abs(rock.x) - CRATER_HALF) * SLOPE);
      if (rock.vy > 0 && rock.y > side) this.rocks.splice(i, 1);
    }
    for (let i = this.smoke.length - 1; i >= 0; i--) {
      const puff = this.smoke[i]!;
      puff.age += dt;
      puff.x += puff.vx * dt;
      puff.y += puff.vy * dt;
      if (puff.age > puff.life) this.smoke.splice(i, 1);
    }
  }

  private draw(time: number, power: number): void {
    const { x, y, size } = this.vent;
    const g = this.root.clear();
    // The sky lights up round it.
    for (let ring = 1; ring <= GLOW_RINGS; ring++) {
      const r = (360 * ring) / GLOW_RINGS;
      g.circle(x, y, r * size * (0.6 + 0.5 * power)).fill({ color: LAVA, alpha: 0.032 * (0.35 + power) });
    }
    for (const puff of this.smoke) {
      const t = puff.age / puff.life;
      g.circle(x + puff.x * size, y + puff.y * size, puff.r * (1 + 1.5 * t) * size).fill({ color: puff.colour, alpha: 0.85 * (1 - t) * Math.min(1, t * 8) });
    }
    for (const river of this.vent.rivers) this.drawRiver(river, time, power);
    if (!this.calm) g.ellipse(x, y + 2, CRATER_HALF * size, (7 + 9 * power) * size).fill(power > 0.3 ? WHITE_HOT : HOT);
    for (const rock of this.rocks) {
      const at = [x + rock.x * size, y + rock.y * size] as const;
      g.moveTo(...at).lineTo(at[0] - rock.vx * 0.09 * size, at[1] - rock.vy * 0.09 * size).stroke({ color: LAVA, width: rock.r * 1.5 * size, alpha: 0.55, cap: 'round' });
      g.circle(...at, rock.r * size).fill(HOT);
    }
  }

  /** Lava running down, thinner as it goes, with bright streaks sliding along it. It swells when the volcano blows. */
  private drawRiver(line: Vent['rivers'][number], time: number, power: number): void {
    const g = this.root;
    const { size } = this.vent;
    const width = (t: number) => (15 + 8 * power) * (1 - 0.7 * t) * size;
    const stretch = (from: number, to: number, share: number, color: string) =>
      g.moveTo(...along(line, from)).lineTo(...along(line, to)).stroke({ color, width: width((from + to) / 2) * share, cap: 'round' });
    for (let i = 0; i < RIVER_STEPS; i++) stretch(i / RIVER_STEPS, (i + 1) / RIVER_STEPS, 1, LAVA);
    const slide = this.calm ? 0 : (time * (0.1 + 0.06 * power)) % 0.25;
    for (let from = slide - 0.25; from < 1; from += 0.25) {
      const a = Math.max(0, from);
      const b = Math.min(1, from + 0.1);
      if (b > a) stretch(a, b, 0.42, HOT);
    }
  }
}

/** The point a share `t` (0-1) of the way along a line, with its corners rounded off. */
function along(line: readonly (readonly [number, number])[], t: number): [number, number] {
  const at = Math.min(line.length - 1.0001, t * (line.length - 1));
  const i = Math.floor(at);
  const point = (n: number) => line[Math.max(0, Math.min(line.length - 1, n))]!;
  // Catmull-Rom: a smooth curve through every point.
  const u = at - i;
  const smooth = (axis: 0 | 1) => {
    const [a, b, c, d] = [point(i - 1)[axis], point(i)[axis], point(i + 1)[axis], point(i + 2)[axis]];
    return b + 0.5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a)));
  };
  return [smooth(0), smooth(1)];
}
