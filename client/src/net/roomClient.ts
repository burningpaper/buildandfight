/**
 * This device's side of a room: the latest room state from the server, and
 * the few things a device can ask for (make, join, leave, ready).
 *
 * After a reconnect the server has a fresh connection with no room, so we
 * join again with the same code. That has to wait until the server knows who
 * we are, so it happens when the server answers our hello with a profile.
 */
import type { ProfileId } from '../../../shared/profile.ts';
import type { MoveState, Place, RoomMember, RoomState, ServerMessage } from '../../../shared/protocol.ts';
import type { LevelId } from '../../../shared/level/levels.ts';
import type { RobotCopy, RobotHit, RobotNews, RobotsUpdate } from '../../../shared/robotMessages.ts';
import type { BossState } from '../../../shared/sim/boss/index.ts';
import type { Connection } from './connection.ts';

export type RoomGoneReason = Extract<ServerMessage, { t: 'roomGone' }>['reason'];

export interface RoomUpdate {
  room: RoomState | null;
  /** Set when the room just went away (or a join was refused), and why. */
  gone?: RoomGoneReason;
}

export class RoomClient {
  room: RoomState | null = null;
  you: ProfileId | null = null;
  private readonly listeners = new Set<(update: RoomUpdate) => void>();
  private rejoinCode: string | null = null;
  private lastPlace: Place = 'garage';
  private lastLevel: LevelId | null = null;
  private lastReady = false;
  /**
   * All that's been said about the robots where I am. Kept here because the
   * server sends it the moment I set off, before the drive screen has loaded.
   */
  private readonly heardRobots = new Map<string, RobotCopy>();
  private heardBoss: BossState | null = null;

  /** How far the server's clock is ahead of this device's, ms. */
  private clockAhead: number | null = null;

  constructor(private readonly connection: Connection) {
    connection.on('room', ({ room, you, now }) => {
      // A message can only ever be late, so the one that puts the server furthest ahead is the truest.
      // A server started before it learned to say the time says nothing.
      if (Number.isFinite(now)) this.clockAhead = Math.max(this.clockAhead ?? -Infinity, now - Date.now());
      this.room = room;
      this.you = you;
      this.emit({ room });
    });
    connection.on('roomGone', ({ reason }) => {
      // A refused rejoin after a reconnect means the room closed while we were away.
      this.room = null;
      this.rejoinCode = null;
      this.emit({ room: null, gone: reason });
    });
    connection.on('robots', ({ update, full }) => {
      if (update.level !== this.lastLevel) return;
      if (full) this.forgetRobots();
      if (update.boss) this.heardBoss = update.boss;
      for (const robot of update.robots) this.heardRobots.set(robot.id, robot);
    });
    connection.on('restartLevel', ({ level }) => {
      if (level === this.lastLevel) this.forgetRobots();
    });
    connection.onStatus((status) => {
      if (status !== 'closed') return;
      if (this.room) this.rejoinCode = this.room.code;
      this.clockAhead = null;
    });
    connection.on('profile', () => {
      if (!this.rejoinCode) return;
      connection.send({ t: 'join', code: this.rejoinCode });
      this.rejoinCode = null;
      if (this.lastReady || this.lastPlace !== 'garage') this.setReady(this.lastReady, this.lastPlace, this.lastLevel);
    });
  }

  /** The time by the server's clock, seconds: the same on both devices. Null until the server has said. */
  sharedSeconds(): number | null {
    return this.clockAhead === null ? null : (Date.now() + this.clockAhead) / 1000;
  }

  get code(): string | null {
    return this.room?.code ?? null;
  }

  get isHost(): boolean {
    return this.room !== null && this.room.host === this.you;
  }

  me(): RoomMember | null {
    return this.room?.members.find((m) => m.profile === this.you) ?? null;
  }

  /** The other player, if there is one. */
  partner(): RoomMember | null {
    return this.room?.members.find((m) => m.profile !== this.you) ?? null;
  }

  create(): void {
    this.connection.send({ t: 'createRoom' });
  }

  join(code: string): void {
    this.connection.send({ t: 'join', code });
  }

  /** Out of the room now. Always tells the server, in case a join is still on its way. */
  leave(): void {
    this.rejoinCode = null;
    this.room = null;
    this.connection.send({ t: 'leaveRoom' });
  }

  /** Ready or not, and where I am: `level` says which level, when out driving. */
  setReady(ready: boolean, place: Place, level: LevelId | null = null): void {
    if (place !== this.lastPlace || level !== this.lastLevel) this.forgetRobots();
    this.lastReady = ready;
    this.lastPlace = place;
    this.lastLevel = level;
    if (this.room) this.connection.send({ t: 'ready', ready, place, level });
  }

  /** On the map together: this level, for both of us. The room tells everyone, me included. */
  pickLevel(level: LevelId): void {
    if (this.room) this.connection.send({ t: 'pickLevel', level });
  }

  /** My car's position, 20 times a second while driving. Only sent if someone is there to see it. */
  sendMove(state: MoveState): void {
    if (this.partner()?.connected) this.connection.send({ t: 'move', state });
  }

  onMove(listener: (from: ProfileId, state: MoveState) => void): () => void {
    return this.connection.on('move', ({ from, state }) => listener(from, state));
  }

  /** I smashed a rock: it goes for the other player too (spec §9). */
  smashRock(rockId: string): void {
    if (this.room) this.connection.send({ t: 'rockSmashed', rockId });
  }

  onRockSmashed(listener: (rockId: string) => void): () => void {
    return this.connection.on('rockSmashed', ({ rockId }) => listener(rockId));
  }

  // ---------------------------------------------------------------- shared robots (sharedRobots.ts)

  runnerOf(level: LevelId): ProfileId | null {
    return this.room?.runners[level] ?? null;
  }

  /** Everything said so far about the robots in the level I'm in. */
  robotsHeard(): RobotCopy[] {
    return [...this.heardRobots.values()];
  }

  /** The last said about the arena's boss. */
  bossHeard(): BossState | null {
    return this.heardBoss;
  }

  private forgetRobots(): void {
    this.heardRobots.clear();
    this.heardBoss = null;
  }

  sendRobots(update: RobotsUpdate): void {
    if (this.room) this.connection.send({ t: 'robots', update });
  }

  sendRobotNews(news: RobotNews): void {
    if (this.partner()?.connected) this.connection.send({ t: 'robotEvents', news });
  }

  sendRobotHit(hit: RobotHit): void {
    if (this.room) this.connection.send({ t: 'hitRobot', hit });
  }

  onRobots(listener: (update: RobotsUpdate, full: boolean) => void): () => void {
    return this.connection.on('robots', ({ update, full }) => listener(update, full));
  }

  onRobotNews(listener: (news: RobotNews) => void): () => void {
    return this.connection.on('robotEvents', ({ news }) => listener(news));
  }

  onRobotHit(listener: (hit: RobotHit) => void): () => void {
    return this.connection.on('hitRobot', ({ hit }) => listener(hit));
  }

  /** Start the level again, for everyone in it. The server tells us both. False if it can't be asked. */
  restartLevel(level: LevelId, livesGone = false): boolean {
    if (!this.room || this.connection.status !== 'open') return false;
    this.connection.send({ t: 'restartLevel', level, ...(livesGone ? { livesGone } : {}) });
    return true;
  }

  onRestart(listener: (restart: { level: LevelId; by: ProfileId; name: string; livesGone?: boolean }) => void): () => void {
    return this.connection.on('restartLevel', listener);
  }

  /** The other player opened a chest with a new part in it (never says which). */
  onFoundSomething(listener: (name: string) => void): () => void {
    return this.connection.on('foundSomething', ({ name }) => listener(name));
  }

  onChange(listener: (update: RoomUpdate) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(update: RoomUpdate): void {
    for (const listener of this.listeners) listener(update);
  }
}
