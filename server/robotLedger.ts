/**
 * The robots a room shares (Stage 18), level by level.
 *
 * One device in each level, the "runner", simulates its robots. This picks
 * the runner, adds up what it reports into one full copy, and hands that copy
 * to anyone who needs it: someone who joins, comes back, or takes over.
 *
 * An iPad in the background can stay connected and send nothing, which would
 * freeze every robot for the others. So while players share a level, a runner
 * that goes quiet loses the job to one who is still driving.
 */
import type { Difficulty } from '../shared/difficulty.ts';
import type { LevelId } from '../shared/level/levels.ts';
import { LEVEL_DATA } from '../shared/level/registry.ts';
import type { ProfileId } from '../shared/profile.ts';
import type { Place, ServerMessage } from '../shared/protocol.ts';
import type { RobotCopy, RobotHit, RobotNews, RobotsUpdate } from '../shared/robotMessages.ts';
import { send, type Session } from './gameServer.ts';

/** A runner sends robots even when nothing changes, so this much silence means trouble. */
export const QUIET_RUNNER_MS = 2000;
/** How soon to look again when the runner is quiet but nobody else is driving either. */
const LOOK_AGAIN_MS = 250;

/** What the ledger needs to know about a member of the room. */
export interface LedgerPlayer {
  profile: ProfileId;
  place: Place;
  level: LevelId | null;
  session: Session | null;
  /** When their last `move` arrived, by the server's clock. */
  movedAt: number;
}

type ConnectedPlayer = LedgerPlayer & { session: Session };

export interface Clock {
  schedule(fn: () => void, ms: number): () => void;
  now(): number;
}

interface StoredRobots {
  robots: Map<string, RobotCopy>;
  pickups: RobotsUpdate['pickups'];
  /** The arena's boss, once anything has been said of it. */
  boss: RobotsUpdate['boss'];
  sentAt: number;
}

interface LevelRobots {
  runner: ProfileId | null;
  /** How hard it's being played, until it starts again. */
  difficulty: Difficulty;
  stored: StoredRobots | null;
  /** Who is up to date, by connection: a new connection starts from nothing and needs the full copy. */
  upToDate: Map<ProfileId, Session>;
  /** When the runner last sent robots, or was given a fresh start. */
  heardAt: number;
  stopWatching: (() => void) | null;
}

export class RobotLedger {
  private readonly levels = new Map<LevelId, LevelRobots>();
  /** Robots arrive 10 times a second, so each problem is only logged once per runner. */
  private readonly warned = new Set<string>();

  constructor(
    private readonly code: string,
    private readonly players: ReadonlyMap<ProfileId, LedgerPlayer>,
    private readonly clock: Clock,
    /** A quiet runner was replaced: the room needs telling. */
    private readonly onTakeOver: () => void,
    /** How hard a level that starts now is played. */
    private readonly difficultyNow: () => Difficulty,
  ) {}

  runners(): Partial<Record<LevelId, ProfileId>> {
    const runners: Partial<Record<LevelId, ProfileId>> = {};
    for (const [id, level] of this.levels) if (level.runner) runners[id] = level.runner;
    return runners;
  }

  difficulties(): Partial<Record<LevelId, Difficulty>> {
    return Object.fromEntries([...this.levels].map(([id, level]) => [id, level.difficulty]));
  }

  /**
   * Call after anyone moves between places, connects or leaves, and before
   * telling the room: a new runner must have the robots before it hears it is
   * one. Safe to call when nothing has changed. True if a runner changed.
   */
  settle(host: ProfileId | null): boolean {
    let changed = this.forgetEmptyLevels();
    for (const player of this.players.values()) {
      if (player.place === 'level' && player.level && this.settleLevel(player.level, host)) changed = true;
    }
    return changed;
  }

  /** The runner's latest: add it to the stored copy and pass it on. */
  takeRobots(from: ProfileId, update: RobotsUpdate): void {
    const level = this.levelRunBy(from, update.level, 'robots');
    if (!level) return;
    level.heardAt = this.clock.now();
    const known = this.onlyKnownRobots(from, update);
    level.stored = addUp(level.stored, known);
    this.toOthersIn(update.level, from, { t: 'robots', update: known, full: false });
  }

  passOnNews(from: ProfileId, news: RobotNews): void {
    if (this.levelRunBy(from, news.level, 'robotEvents')) this.toOthersIn(news.level, from, { t: 'robotEvents', news });
  }

  /** Only the runner's robots are real, so that's where everyone else's hits go. */
  passOnHit(from: ProfileId, hit: RobotHit): void {
    const runner = this.levels.get(hit.level)?.runner;
    const present = this.connectedIn(hit.level);
    const target = present.find((p) => p.profile === runner);
    if (!target || runner === from || !present.some((p) => p.profile === from)) {
      this.warnOnce(hit.level, `dropped hitRobot from ${from}, who isn't fighting someone else's robots there`);
      return;
    }
    send(target.session, { t: 'hitRobot', from, hit });
  }

  /** The level starts again: as far as the server knows, no robot was ever touched. It's played as hard as the room now likes. */
  forgetRobots(id: LevelId): void {
    const level = this.levels.get(id);
    if (!level) return;
    level.stored = null;
    level.difficulty = this.difficultyNow();
  }

  connectedIn(id: LevelId): ConnectedPlayer[] {
    return [...this.players.values()].filter((p): p is ConnectedPlayer => isIn(p, id) && p.session !== null);
  }

  /** The room has closed: leave no timers behind. */
  close(): void {
    for (const level of this.levels.values()) level.stopWatching?.();
    this.levels.clear();
  }

  // ---------------------------------------------------------------- who runs what

  /** A dropped player still counts as being in the level until their minute is up. */
  private forgetEmptyLevels(): boolean {
    let changed = false;
    for (const [id, level] of this.levels) {
      if ([...this.players.values()].some((p) => isIn(p, id))) continue;
      level.stopWatching?.();
      this.levels.delete(id);
      if (level.runner) changed = true;
    }
    return changed;
  }

  private settleLevel(id: LevelId, host: ProfileId | null): boolean {
    const level = this.levels.get(id) ?? this.openLevel(id);
    const present = this.connectedIn(id);
    const runner = chooseRunner(level.runner, host, present);
    const changed = runner !== level.runner;
    if (changed) this.setRunner(id, level, runner);
    this.bringUpToDate(id, level, present);
    this.watchOnlyWhenShared(id, level, present);
    return changed;
  }

  private openLevel(id: LevelId): LevelRobots {
    const level: LevelRobots = { runner: null, difficulty: this.difficultyNow(), stored: null, upToDate: new Map(), heardAt: this.clock.now(), stopWatching: null };
    this.levels.set(id, level);
    return level;
  }

  private setRunner(id: LevelId, level: LevelRobots, runner: ProfileId | null): void {
    level.runner = runner;
    level.heardAt = this.clock.now();
    // A new runner carries on from the server's copy, even if it was watching all along.
    if (runner) level.upToDate.delete(runner);
    console.log(`[rooms] ${runner ?? 'nobody'} now runs the robots in ${id} for ${this.code}`);
  }

  /** Sends the full copy to whoever has just arrived, come back or become the runner. */
  private bringUpToDate(id: LevelId, level: LevelRobots, present: ConnectedPlayer[]): void {
    for (const profile of level.upToDate.keys()) {
      if (!present.some((p) => p.profile === profile)) level.upToDate.delete(profile);
    }
    for (const { profile, session } of present) {
      if (level.upToDate.get(profile) === session) continue;
      if (level.stored) send(session, { t: 'robots', update: fullCopy(id, level.stored), full: true });
      level.upToDate.set(profile, session);
    }
  }

  // ---------------------------------------------------------------- a quiet runner

  private watchOnlyWhenShared(id: LevelId, level: LevelRobots, present: ConnectedPlayer[]): void {
    if (present.length < 2) {
      level.stopWatching?.();
      level.stopWatching = null;
    } else if (!level.stopWatching) {
      // The runner may have had nobody to send robots to until now.
      level.heardAt = this.clock.now();
      this.watchRunner(id, level);
    }
  }

  private watchRunner(id: LevelId, level: LevelRobots): void {
    const untilQuiet = level.heardAt + QUIET_RUNNER_MS - this.clock.now();
    level.stopWatching = this.clock.schedule(() => this.checkRunner(id, level), Math.max(untilQuiet, LOOK_AGAIN_MS));
  }

  private checkRunner(id: LevelId, level: LevelRobots): void {
    const now = this.clock.now();
    const present = this.connectedIn(id);
    const isQuiet = now - level.heardAt >= QUIET_RUNNER_MS;
    // Only someone still driving can take over: two silent devices would just swap back and forth.
    const next = isQuiet ? present.find((p) => p.profile !== level.runner && now - p.movedAt < QUIET_RUNNER_MS) : undefined;
    if (next) {
      console.warn(`[rooms] ${level.runner} went quiet in ${id} in ${this.code}`);
      this.setRunner(id, level, next.profile);
      this.bringUpToDate(id, level, present);
    }
    // Before telling the room, which settles this level and would start a second watch.
    this.watchRunner(id, level);
    if (next) this.onTakeOver();
  }

  // ---------------------------------------------------------------- helpers

  /** The level's robots, if `from` is the one running them; two runners would mean two sets of robots. */
  private levelRunBy(from: ProfileId, id: LevelId, what: string): LevelRobots | null {
    const level = this.levels.get(id);
    if (level?.runner === from) return level;
    this.warnOnce(id, `dropped ${what} from ${from}, who isn't running them`);
    return null;
  }

  private onlyKnownRobots(from: ProfileId, update: RobotsUpdate): RobotsUpdate {
    const level = LEVEL_DATA.get(update.level);
    const known = new Set(level?.robots.map((r) => r.id));
    const robots = update.robots.filter((r) => known.has(r.id));
    if (robots.length < update.robots.length) this.warnOnce(update.level, `dropped robots from ${from} that aren't in the level`);
    if (!update.boss || level?.boss) return { ...update, robots };
    this.warnOnce(update.level, `dropped a boss from ${from}: the level has none`);
    return { level: update.level, robots, pickups: update.pickups, sentAt: update.sentAt };
  }

  private toOthersIn(id: LevelId, from: ProfileId, message: ServerMessage): void {
    for (const player of this.connectedIn(id)) if (player.profile !== from) send(player.session, message);
  }

  private warnOnce(id: LevelId, problem: string): void {
    const runner = this.levels.get(id)?.runner ?? 'nobody';
    const key = `${id} ${runner} ${problem}`;
    if (this.warned.has(key)) return;
    this.warned.add(key);
    console.warn(`[rooms] ${problem} (${id} in ${this.code}, run by ${runner})`);
  }
}

const isIn = (player: LedgerPlayer, id: LevelId): boolean => player.place === 'level' && player.level === id;

/** Whoever runs them already, so robots don't change hands needlessly; then the host; then anyone. */
function chooseRunner(current: ProfileId | null, host: ProfileId | null, present: ConnectedPlayer[]): ProfileId | null {
  const ids = present.map((p) => p.profile);
  return [current, host].find((id) => id !== null && ids.includes(id)) ?? ids[0] ?? null;
}

function addUp(stored: StoredRobots | null, update: RobotsUpdate): StoredRobots {
  const robots = new Map(stored?.robots);
  for (const robot of update.robots) robots.set(robot.id, robot);
  return { robots, pickups: update.pickups, boss: update.boss ?? stored?.boss, sentAt: update.sentAt };
}

function fullCopy(level: LevelId, stored: StoredRobots): RobotsUpdate {
  const { pickups, boss, sentAt } = stored;
  return { level, robots: [...stored.robots.values()], pickups, ...(boss && { boss }), sentAt };
}
