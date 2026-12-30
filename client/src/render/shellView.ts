/**
 * Cannon shells in flight, plus the little bursts around them: a flash at
 * the muzzle, a puff where a shell lands, a spark where it hits. Drawn into
 * the world container, so everything is in metres with y flipped.
 *
 * The run owns the shells; this only draws whatever is in its list each
 * frame. There are never more than a handful, so one Graphics redrawn every
 * frame is plenty.
 */
import { Graphics } from 'pixi.js';
import type { Shell } from '../../../shared/sim/cannon.ts';

const SHELL_RADIUS = 0.13;
const TRAIL_SECONDS = 0.045;
/** What a grabber throws: a lump of rock, tumbling. */
const ROCK = { radius: 0.36, face: 0x9b8f86, edge: 0x5d534c, light: 0xc9bfb4, spin: 9 } as const;

type BurstKind = 'flash' | 'puff' | 'spark';

interface Burst {
  kind: BurstKind;
  x: number;
  y: number;
  age: number;
  /** 1 is usual; a quick shot's are smaller. */
  size: number;
}

const BURST_LIFE: Record<BurstKind, number> = { flash: 0.1, puff: 0.35, spark: 0.25 };

/** How big to draw a shot. Even the weakest is easy to see. */
export const shotSize = (power = 1) => 0.45 + 0.55 * power;

export class ShellView {
  readonly root = new Graphics();
  private readonly bursts: Burst[] = [];

  constructor(private readonly calm: boolean) {}

  burst(kind: BurstKind, x: number, y: number, power = 1): void {
    this.bursts.push({ kind, x, y, age: 0, size: shotSize(power) });
  }

  update(shells: readonly Shell[], dt: number): void {
    const g = this.root.clear();
    for (const shell of shells) {
      if (shell.rock) {
        this.drawRock(g, shell);
        continue;
      }
      const size = shotSize(shell.power);
      const tailX = shell.x - shell.vx * TRAIL_SECONDS;
      const tailY = shell.y - shell.vy * TRAIL_SECONDS;
      g.moveTo(tailX, -tailY).lineTo(shell.x, -shell.y).stroke({ color: 0xff9a1f, width: 0.14 * size, alpha: 0.8, cap: 'round' });
      g.circle(shell.x, -shell.y, SHELL_RADIUS * size).fill(0xfff2a8);
    }
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const burst = this.bursts[i]!;
      burst.age += dt;
      const life = burst.age / BURST_LIFE[burst.kind];
      if (life >= 1) {
        this.bursts.splice(i, 1);
        continue;
      }
      this.drawBurst(g, burst, life);
    }
  }

  private drawRock(g: Graphics, { x, y, age }: Shell): void {
    const turn = this.calm ? 0 : age * ROCK.spin;
    const corners = Array.from({ length: 7 }, (_, i) => {
      const r = ROCK.radius * (i % 2 ? 0.86 : 1.04);
      const at = turn + (i / 7) * Math.PI * 2;
      return [x + Math.cos(at) * r, -y + Math.sin(at) * r];
    });
    g.poly(corners.flat()).fill(ROCK.face).stroke({ color: ROCK.edge, width: 0.07, join: 'round' });
    g.circle(x - 0.1, -y - 0.12, 0.09).fill(ROCK.light);
  }

  private drawBurst(g: Graphics, burst: Burst, life: number): void {
    const fade = 1 - life;
    // Reduce Motion: bursts stay small and don't grow.
    const grow = this.calm ? 0.5 : life;
    if (burst.kind === 'flash') {
      g.circle(burst.x, -burst.y, (0.18 + 0.12 * grow) * burst.size).fill({ color: 0xffe066, alpha: fade });
    } else if (burst.kind === 'puff') {
      g.circle(burst.x, -burst.y, 0.15 + 0.35 * grow).fill({ color: 0xd9c7a6, alpha: 0.7 * fade });
    } else {
      g.circle(burst.x, -burst.y, 0.2 + 0.4 * grow).stroke({ color: 0xfff2a8, width: 0.08, alpha: fade });
    }
  }

  destroy(): void {
    this.root.destroy();
  }
}
