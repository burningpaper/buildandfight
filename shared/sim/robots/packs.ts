/**
 * The packs of a hunting level: which robots hold which fence, what wakes them
 * all, how far each may roam, and what happens when a fight is lost.
 *
 * Who belongs to which pack never changes, so it's worked out once, at the
 * start. Looking it up for fifty robots every step was a large part of the
 * whole simulation.
 */
import { sameStorey, type LevelTower } from '../../level/tower.ts';
import type { LevelFight } from '../../level/types.ts';
import { FIGHTING } from './fighting.ts';
import type { Prey, Robot } from './types.ts';

interface Pack {
  readonly fight: LevelFight;
  readonly robots: readonly Robot[];
}

/** In the level and not yet beaten. */
export function isLiving(robot: Robot): boolean {
  return robot.state !== 'destroyed' && robot.state !== 'away';
}

/** The robots that hold this fight's fence, beaten ones too. */
export function packFor(fight: LevelFight, robots: readonly Robot[]): Robot[] {
  return robots.filter((robot) => fight.robots.includes(robot.id));
}

export class Packs {
  private readonly packs: readonly Pack[];
  private readonly fightOf = new Map<Robot, LevelFight>();
  /** How often each fight has been lost, by its fence. */
  private readonly timesLost = new Map<string, number>();

  constructor(
    fights: readonly LevelFight[],
    robots: readonly Robot[],
    private readonly tower?: LevelTower,
  ) {
    this.packs = fights.map((fight) => ({ fight, robots: packFor(fight, robots) }));
    for (const { fight, robots: pack } of this.packs) for (const robot of pack) this.fightOf.set(robot, fight);
  }

  /** Where the fences still shut are, left to right. */
  shutFences(): number[] {
    return this.packs.filter(({ robots }) => robots.some(isLiving)).map(({ fight }) => fight.x);
  }

  /** One of a pack awake wakes them all, and so does a car at their fence: nobody sleeps through a fight. */
  wakeTogether(preys: readonly Prey[], wake: (robot: Robot) => void): void {
    for (const { fight, robots } of this.packs) {
      if (!robots.some((r) => r.state === 'asleep')) continue;
      const pack = robots.filter(isLiving);
      if (this.someoneAt(fight, preys) || pack.some((r) => r.state !== 'asleep')) pack.forEach(wake);
    }
  }

  /** True with a player close to this fight's fence. */
  private someoneAt({ x, y }: LevelFight, preys: readonly Prey[]): boolean {
    return preys.some((p) => p.alive() && p.x < x && x - p.x < FIGHTING.wakeAtFence && sameStorey(this.tower, p.y, y));
  }

  /** How far a robot may go: to the shut fences either side of it, and a pack no further back than its flag. */
  roomFor(robot: Robot, shut: readonly number[]): { left: number; right: number } {
    const fight = this.fightOf.get(robot);
    return {
      left: fight?.back ?? shut.filter((x) => x < robot.homeX).at(-1) ?? -Infinity,
      // Its own fence is shut while it stands. In a tower, others may be nearer, on other floors.
      right: fight?.x ?? shut.find((x) => x > robot.homeX) ?? Infinity,
    };
  }

  /** The packs that are in a fight, or have been hurt in one. */
  fought(): Pack[] {
    return this.packs.filter(({ robots }) => robots.some((r) => isLiving(r) && (r.state !== 'asleep' || r.health < r.maxHealth)));
  }

  /** The fight is lost, not half won: whoever is left of the pack is whole again, the first few times. */
  lose({ fight, robots }: Pack): void {
    const lost = (this.timesLost.get(fight.id) ?? 0) + 1;
    this.timesLost.set(fight.id, lost);
    if (!FIGHTING.survivorsHeal || lost > FIGHTING.healsPerFight) return;
    for (const robot of robots) if (isLiving(robot)) robot.health = robot.maxHealth;
  }
}
