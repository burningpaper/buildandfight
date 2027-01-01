/**
 * The rocket launcher (Milestone 24): slow rockets that steer after their
 * target and burst with a wide blast, then a long wait. It's the gun for
 * packs, and for big robots that don't get out of the way.
 *
 * A rocket needs about 4 m to arm itself. Anything closer gets a thump and
 * no blast, so a launcher wants room in front of it.
 *
 * The blast hurts robots, never players. It doesn't go through the ground,
 * and a Blockhead's shield stops it from the front as it stops a shell.
 */
import type { Body, World } from 'planck';
import { wrapAngle } from './angles.ts';
import { segmentHitsCircle } from './cannon.ts';
import { firstWall } from './physicsWorld.ts';
import { Turrets, ifQuick, straightAt, type Mount, type Muzzle, type Target } from './turrets.ts';

export const LAUNCHER = {
  /** Seconds between rockets. */
  reload: 2.9,
  /** Tapping Fire does this many times the damage of holding it (turrets.ts). */
  quick: 1.2,
  /** m/s: half a shell's speed. */
  speed: 13,
  /** Radians a second it can turn by. */
  turnRate: 2.6,
  /** It bursts by itself after this. */
  lifeSeconds: 2.6,
  /** It has flown this far before it's armed and starts to steer, metres. */
  armM: 4,
  /** The blast reaches the near side of anything this close to the burst, metres. */
  blastM: 2.6,
  /** What it hits squarely takes as much as this many shells... */
  shells: 5.8,
  /** ...everything else in the blast, this many... */
  blastShells: 2,
  /** ...and an unarmed rocket does only this. */
  thumpShells: 1,
  /** With its target gone, it goes after another this close, metres. */
  nextWithinM: 12,
};

/** A player's rocket in flight. */
export interface Missile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  /** What it is chasing. */
  target: string | null;
  /** A quick shot's share of a full one: smaller, with a smaller blast. */
  power?: number;
}

/** How far a rocket's blast reaches, metres. */
export const blastReach = (power = 1) => LAUNCHER.blastM * (0.4 + 0.6 * power);

/** Somewhere a rocket burst, and what it did there. */
export interface Burst {
  x: number;
  y: number;
  armed: boolean;
  power?: number;
  /** `vx`, `vy`: which way the hit came from, for shields. */
  hits: { target: Target; shells: number; vx: number; vy: number }[];
}

/** A car's rocket launchers. */
export class Launchers {
  private readonly turrets: Turrets;

  constructor(mounts: readonly Mount[], freeAim: boolean) {
    this.turrets = new Turrets(mounts, { reload: LAUNCHER.reload, quick: LAUNCHER.quick, freeAim, angleTo: straightAt });
  }

  /** How far gun `i` has recharged, 0 to 1. */
  charge(i: number): number {
    return this.turrets.charge(i);
  }

  get aims(): readonly number[] {
    return this.turrets.aims;
  }

  /** Full shots fired in the last step. */
  get spent(): number {
    return this.turrets.spent;
  }

  /** Aims, reloads, and fires every ready launcher if `firing`. */
  update(dt: number, firing: boolean, chassis: Body, targets: readonly Target[], tapped: number | null = null): Missile[] {
    return this.turrets.update(dt, firing, chassis, targets, tapped).map(({ x, y, angle, power }) => ({
      x,
      y,
      vx: Math.cos(angle) * LAUNCHER.speed,
      vy: Math.sin(angle) * LAUNCHER.speed,
      age: 0,
      target: aimedAt({ x, y, angle }, targets),
      ...ifQuick(power),
    }));
  }

  recharge(seconds: number): void {
    this.turrets.recharge(seconds);
  }

  reset(): void {
    this.turrets.reset();
  }
}

/** The target nearest to where the barrel points. */
function aimedAt({ x, y, angle }: Omit<Muzzle, 'power'>, targets: readonly Target[]): string | null {
  let best: string | null = null;
  let least = Infinity;
  for (const target of targets) {
    const away = Math.hypot(target.x - x, target.y - y);
    if (away > LAUNCHER.speed * LAUNCHER.lifeSeconds) continue;
    const off = Math.abs(wrapAngle(Math.atan2(target.y - y, target.x - x) - angle)) * away + away * 0.2;
    if (off < least) [best, least] = [target.id, off];
  }
  return best;
}

const isArmed = (missile: Missile) => missile.age * LAUNCHER.speed >= LAUNCHER.armM;

/** Moves a rocket one step. Returns the burst, if this was its last. */
export function flyMissile(missile: Missile, dt: number, world: World, targets: readonly Target[]): Burst | null {
  if (isArmed(missile)) steer(missile, dt, targets);
  missile.age += dt;
  const from = { x: missile.x, y: missile.y };
  const to = { x: from.x + missile.vx * dt, y: from.y + missile.vy * dt };
  const wall = firstWall(world, from, to);
  let struck: Target | null = null;
  let nearest = Math.min(wall, 1);
  for (const target of targets) {
    const share = segmentHitsCircle(from, to, target);
    if (share !== null && share <= nearest && (share < nearest || !struck)) [struck, nearest] = [target, share];
  }
  if (!struck && wall > 1 && missile.age < LAUNCHER.lifeSeconds) {
    [missile.x, missile.y] = [to.x, to.y];
    return null;
  }
  // A hair short of whatever it ran into, so the ground it lands on isn't in the way of its blast.
  const back = struck ? nearest : nearest - 0.1 / (LAUNCHER.speed * dt);
  return burstAt({ x: from.x + (to.x - from.x) * back, y: from.y + (to.y - from.y) * back }, missile, struck, world, targets);
}

function burstAt(at: { x: number; y: number }, missile: Missile, struck: Target | null, world: World, targets: readonly Target[]): Burst {
  const armed = isArmed(missile);
  const power = missile.power ?? 1;
  const hits: Burst['hits'] = struck ? [{ target: struck, shells: (armed ? LAUNCHER.shells : LAUNCHER.thumpShells) * power, vx: missile.vx, vy: missile.vy }] : [];
  for (const target of armed ? targets : []) {
    if (target === struck || Math.hypot(target.x - at.x, target.y - at.y) - target.radius > blastReach(power)) continue;
    if (firstWall(world, at, target) < 1) continue;
    hits.push({ target, shells: LAUNCHER.blastShells * power, vx: target.x - at.x, vy: target.y - at.y });
  }
  return { ...at, armed, ...ifQuick(power), hits };
}

function steer(missile: Missile, dt: number, targets: readonly Target[]): void {
  const target = targets.find((t) => t.id === missile.target) ?? nextFor(missile, targets);
  if (!target) return;
  missile.target = target.id;
  const heading = Math.atan2(missile.vy, missile.vx);
  const off = wrapAngle(straightAt(missile, target) - heading);
  const most = LAUNCHER.turnRate * dt;
  const angle = heading + Math.max(-most, Math.min(most, off));
  missile.vx = Math.cos(angle) * LAUNCHER.speed;
  missile.vy = Math.sin(angle) * LAUNCHER.speed;
}

function nextFor(missile: Missile, targets: readonly Target[]): Target | null {
  const away = (target: Target) => Math.hypot(target.x - missile.x, target.y - missile.y);
  return targets
    .filter((target) => target.urgent === undefined && away(target) < LAUNCHER.nextWithinM)
    .reduce<Target | null>((best, target) => (best && away(best) <= away(target) ? best : target), null);
}
