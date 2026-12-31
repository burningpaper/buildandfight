/** Bubble Blaster: big slow bubbles that drift after robots. Small ones go up inside them; big ones are only slowed. */
import { wrapAngle } from '../angles.ts';
import { straightAt } from '../turrets.ts';
import { advance, along, hitOn, shotFrom, touched } from './flight.ts';
import type { SillyShot, SillyWeapon } from './types.ts';
import type { Target } from '../turrets.ts';

export const BUBBLE = {
  bubbles: 3,
  speed: 10,
  slowerEach: 1.5,
  /** Radians a second it can turn after somebody, and how near it notices them. */
  turnRate: 2.2,
  noticesM: 7,
  lifeSeconds: 2,
  radius: 0.4,
  /** Each bubble. */
  shells: 0.8,
};

export const bubble: SillyWeapon = {
  reload: 1.5,
  quick: 1.1,
  rangeM: 14,
  launch: (muzzle) => Array.from({ length: BUBBLE.bubbles }, (_, n) => shotFrom('bubble', { ...muzzle, angle: muzzle.angle + (n - 1) * 0.12 }, BUBBLE.speed - n * BUBBLE.slowerEach, { n })),
  fly(shot, ctx) {
    drift(shot, ctx.targets, ctx.dt);
    const move = advance(shot, ctx);
    const [first] = touched(move, ctx.targets, BUBBLE.radius);
    if (first) return { hits: [hitOn(first.target, BUBBLE.shells, shot, along(move, first.share))], ended: along(move, first.share) };
    if (move.wall <= 1) return { hits: [], ended: along(move, move.wall) };
    return { hits: [], ended: shot.age >= BUBBLE.lifeSeconds ? move.to : null };
  },
};

function drift(shot: SillyShot, targets: readonly Target[], dt: number): void {
  const away = (t: Target) => Math.hypot(t.x - shot.x, t.y - shot.y);
  const near = targets.filter((t) => away(t) < BUBBLE.noticesM).sort((a, b) => away(a) - away(b))[0];
  if (!near) return;
  const speed = Math.hypot(shot.vx, shot.vy);
  const heading = Math.atan2(shot.vy, shot.vx);
  const most = BUBBLE.turnRate * dt;
  const angle = heading + Math.max(-most, Math.min(most, wrapAngle(straightAt(shot, near) - heading)));
  Object.assign(shot, { vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed });
}
