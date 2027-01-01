/**
 * Rooms: how two or three devices play together (spec §9).
 *
 * A room has a four-letter code, up to three players (any three), a host, and
 * the rocks smashed so far. The server only passes messages along; each device
 * runs its own car, and the host's device runs the boss. Robots are shared
 * level by level: see robotLedger.ts.
 *
 * Wi-Fi blinks and Safari sleeps, so a player whose connection drops stays
 * in the room for a minute. Their device rejoins with the same code and
 * picks up where it left off. If the host drops, another player becomes
 * host straight away so the boss keeps going.
 */
import { DROP_GRACE_SECONDS } from '../shared/config.ts';
import { FAVOURITE_COLOURS } from '../shared/names.ts';
import { MAX_SEATS, type Profile, type ProfileId } from '../shared/profile.ts';
import type { ClientMessage, LevelPick, RoomMember, RoomState, ServerMessage } from '../shared/protocol.ts';
import { openLevels } from '../shared/rules/levels.ts';
import { newRoomCode, normaliseRoomCode } from '../shared/roomCode.ts';
import type { Build } from '../shared/build.ts';
import { easiest, type Difficulty } from '../shared/difficulty.ts';
import type { LevelId } from '../shared/level/levels.ts';
import { LEVEL_DATA } from '../shared/level/registry.ts';
import { send, type RoomHooks, type Session } from './gameServer.ts';
import { GuessLimit } from './guessLimit.ts';
import { RobotLedger, type Clock, type LedgerPlayer } from './robotLedger.ts';

export const DROP_GRACE_MS = DROP_GRACE_SECONDS * 1000;

const isRock = (id: string): boolean => [...LEVEL_DATA.values()].some((level) => level.rocks.some((rock) => rock.id === id));

interface Member extends LedgerPlayer {
  name: string;
  colour: string;
  difficulty: Difficulty;
  build: Build;
  ready: boolean;
  finishedLevels: LevelId[];
  cancelDrop: (() => void) | null;
}

interface Room {
  code: string;
  host: ProfileId | null;
  members: Map<ProfileId, Member>;
  smashedRocks: Set<string>;
  pick: LevelPick | null;
  robots: RobotLedger;
}

export interface RoomDeps {
  loadProfile(id: ProfileId): Promise<Profile>;
  /** Runs `fn` after `ms`; returns a cancel function. Injectable for tests. */
  schedule?(fn: () => void, ms: number): () => void;
  /** The time in ms. Injectable for tests. */
  now?(): number;
  random?(): number;
}

const realSchedule = (fn: () => void, ms: number): (() => void) => {
  const timer = setTimeout(fn, ms);
  return () => clearTimeout(timer);
};

/** Wrong game codes from one player. Four letters make 160,000 codes, and nobody looking for a friend needs thirty tries. */
const CODE_GUESSES = { guesses: 30, everyMs: 10 * 60_000 };

export class Rooms implements RoomHooks {
  private readonly rooms = new Map<string, Room>();
  private readonly bySession = new Map<Session, Room>();
  private readonly clock: Clock;
  private readonly guesses: GuessLimit;

  constructor(private readonly deps: RoomDeps) {
    this.clock = { schedule: deps.schedule ?? realSchedule, now: deps.now ?? Date.now };
    this.guesses = new GuessLimit(CODE_GUESSES, this.clock.now);
  }

  /** For tests and the server log. */
  roomCount(): number {
    return this.rooms.size;
  }

  async onMessage(session: Session, message: ClientMessage): Promise<boolean> {
    switch (message.t) {
      case 'createRoom':
        await this.create(session);
        return true;
      case 'join':
        await this.join(session, message.code);
        return true;
      case 'leaveRoom':
        this.leave(session);
        return true;
      default:
        return this.inRoom(session, message);
    }
  }

  /** The socket closed. Keep the player's place for a minute in case they come back. */
  onLeave(session: Session): void {
    const room = this.bySession.get(session);
    if (!room) return;
    this.bySession.delete(session);
    const member = [...room.members.values()].find((m) => m.session === session);
    if (!member) return;
    member.session = null;
    member.ready = false;
    if (room.host === member.profile) room.host = this.connectedOther(room, member.profile) ?? room.host;
    member.cancelDrop = this.clock.schedule(() => this.drop(room, member.profile), DROP_GRACE_MS);
    console.log(`[rooms] ${member.profile} dropped out of ${room.code}; keeping their place for a minute`);
    this.broadcast(room);
  }

  /** The other players in this session's room, connected or not. */
  roomMates(session: Session): ProfileId[] {
    const room = this.bySession.get(session);
    if (!room) return [];
    return [...room.members.keys()].filter((id) => id !== session.profile);
  }

  othersInRoom(session: Session): Session[] {
    const room = this.bySession.get(session);
    if (!room) return [];
    return [...room.members.values()].flatMap((m) => (m.session && m.session !== session ? [m.session] : []));
  }

  /** A player was renamed or finished a level: anyone in a room with them sees it. */
  onProfileChanged(profile: Profile): void {
    for (const room of this.rooms.values()) {
      const member = room.members.get(profile.id);
      if (!member) continue;
      member.name = profile.name;
      member.difficulty = profile.difficulty;
      member.finishedLevels = profile.finishedLevels;
      this.broadcast(room);
    }
  }

  // ---------------------------------------------------------------- joining and leaving

  private async create(session: Session): Promise<void> {
    const id = session.profile;
    if (!id) return;
    const member = newMember(await this.deps.loadProfile(id), session, []);
    this.leave(session, false);
    const code = newRoomCode(new Set(this.rooms.keys()), this.deps.random);
    const room = this.newRoom(code, id);
    this.rooms.set(code, room);
    room.members.set(id, member);
    this.bySession.set(session, room);
    console.log(`[rooms] ${id} made room ${code}`);
    this.broadcast(room);
  }

  private async join(session: Session, typed: string): Promise<void> {
    const id = session.profile;
    if (!id) return;
    // Before looking at who's here: nobody else can sit down between the look and the seat.
    const profile = await this.deps.loadProfile(id);
    // Past the limit they hear the same as for a wrong code, and it isn't even looked up.
    const code = this.guesses.wait(id) > 0 ? null : normaliseRoomCode(typed);
    const room = code ? this.rooms.get(code) : undefined;
    if (!room) {
      if (code) this.guesses.missed(id);
      send(session, { t: 'roomGone', reason: 'notFound' });
      return;
    }
    if (this.bySession.get(session) === room) {
      this.broadcast(room);
      return;
    }
    const existing = room.members.get(id);
    if (existing?.session && existing.session.device !== session.device) {
      // A room never holds the same player twice.
      send(session, { t: 'roomGone', reason: 'sameProfile' });
      return;
    }
    if (!existing && room.members.size >= MAX_SEATS) {
      send(session, { t: 'roomGone', reason: 'full' });
      return;
    }
    this.leave(session, false);
    if (existing) {
      this.reattach(room, existing, session);
    } else {
      room.members.set(id, newMember(profile, session, [...room.members.values()]));
      console.log(`[rooms] ${id} joined ${room.code}`);
    }
    room.host ??= id;
    this.bySession.set(session, room);
    this.broadcast(room);
  }

  /** The same player coming back: a new socket after a drop, or the same device again. */
  private reattach(room: Room, member: Member, session: Session): void {
    member.cancelDrop?.();
    member.cancelDrop = null;
    if (member.session) this.bySession.delete(member.session);
    member.session = session;
    console.log(`[rooms] ${member.profile} is back in ${room.code}`);
  }

  /** Leaving on purpose. Tells the leaver their room has gone (from their side). */
  private leave(session: Session, tell = true): void {
    const room = this.bySession.get(session);
    if (!room) return;
    this.bySession.delete(session);
    const member = [...room.members.values()].find((m) => m.session === session);
    if (member) this.remove(room, member.profile);
    if (tell) send(session, { t: 'roomGone', reason: 'left' });
  }

  /** The minute is up and they haven't come back. */
  private drop(room: Room, id: ProfileId): void {
    const member = room.members.get(id);
    if (!member || member.session) return;
    console.log(`[rooms] ${id} didn't come back to ${room.code}`);
    this.remove(room, id);
  }

  private remove(room: Room, id: ProfileId): void {
    const member = room.members.get(id);
    member?.cancelDrop?.();
    room.members.delete(id);
    if (room.host === id) room.host = this.connectedOther(room, id) ?? [...room.members.keys()][0] ?? null;
    if (room.members.size === 0) {
      room.robots.close();
      this.rooms.delete(room.code);
      console.log(`[rooms] room ${room.code} closed`);
      return;
    }
    this.broadcast(room);
  }

  // ---------------------------------------------------------------- in a room

  private inRoom(session: Session, message: ClientMessage): boolean {
    const room = this.bySession.get(session);
    const id = session.profile;
    const member = id ? room?.members.get(id) : undefined;
    if (!room || !id || !member) return false;
    switch (message.t) {
      case 'ready':
        member.ready = message.ready;
        member.place = message.place;
        member.level = message.level;
        this.broadcast(room);
        return true;
      case 'build':
        member.build = message.build;
        this.broadcast(room);
        return true;
      case 'move':
        member.place = message.state.place;
        member.level = message.state.level;
        member.movedAt = this.clock.now();
        // Moves come many times a second, so the room only hears when a runner changed.
        if (room.robots.settle(room.host)) this.broadcast(room);
        this.toOthers(room, id, { t: 'move', from: id, state: message.state });
        return true;
      case 'pickLevel': {
        // Only a level that's open for this room: open for anyone in it.
        const finished = [...room.members.values()].map((m) => m.finishedLevels);
        if (!openLevels(finished).has(message.level)) {
          console.warn(`[rooms] ${id} picked ${message.level}, which isn't open in ${room.code}`);
          return true;
        }
        room.pick = { level: message.level, by: id, n: (room.pick?.n ?? 0) + 1 };
        this.broadcast(room);
        return true;
      }
      case 'rockSmashed':
        if (!isRock(message.rockId)) {
          console.warn(`[rooms] ${id} smashed ${message.rockId}, a rock this server doesn't know`);
          return true;
        }
        room.smashedRocks.add(message.rockId);
        this.toOthers(room, id, { t: 'rockSmashed', rockId: message.rockId });
        return true;
      case 'robots':
        room.robots.takeRobots(id, message.update);
        return true;
      case 'robotEvents':
        room.robots.passOnNews(id, message.news);
        return true;
      case 'hitRobot':
        room.robots.passOnHit(id, message.hit);
        return true;
      case 'restartLevel':
        this.restartLevel(room, member, message);
        return true;
      default:
        return false;
    }
  }

  /**
   * The level starts again for everyone in it: robots back, rocks whole. When
   * it's because lives ran out, a player in the garage or on the map is told
   * too, so popping out doesn't save their flag. The boss keeps its damage then.
   */
  private restartLevel(room: Room, by: Member, { level, livesGone, bossLeft }: Extract<ClientMessage, { t: 'restartLevel' }>): void {
    const players = room.robots.connectedIn(level);
    if (!players.some((p) => p.profile === by.profile)) {
      console.warn(`[rooms] ${by.profile} tried to restart ${level} in ${room.code} without being in it`);
      return;
    }
    room.robots.forgetRobots(level);
    for (const rock of LEVEL_DATA.get(level)?.rocks ?? []) room.smashedRocks.delete(rock.id);
    this.broadcast(room);
    const told = livesGone ? [...room.members.values()] : players;
    for (const player of told) {
      if (player.session) send(player.session, { t: 'restartLevel', level, by: by.profile, name: by.name, ...(livesGone && { livesGone }), ...(bossLeft !== undefined && { bossLeft }) });
    }
  }

  // ---------------------------------------------------------------- helpers

  private newRoom(code: string, host: ProfileId): Room {
    const members = new Map<ProfileId, Member>();
    const robots = new RobotLedger(code, members, this.clock, () => this.broadcast(room), () => easiest([...members.values()].map((m) => m.difficulty)));
    const room: Room = { code, host, members, smashedRocks: new Set(), pick: null, robots };
    return room;
  }

  private connectedOther(room: Room, id: ProfileId): ProfileId | null {
    for (const member of room.members.values()) if (member.profile !== id && member.session) return member.profile;
    return null;
  }

  private toOthers(room: Room, from: ProfileId, message: ServerMessage): void {
    for (const member of room.members.values()) {
      if (member.profile !== from && member.session) send(member.session, message);
    }
  }

  /** Tells everyone how the room is, once the robots are in the right hands. */
  private broadcast(room: Room): void {
    room.robots.settle(room.host);
    const state = roomState(room);
    for (const member of room.members.values()) {
      if (member.session) send(member.session, { t: 'room', room: state, you: member.profile, now: this.clock.now() });
    }
  }
}

/** Their favourite, unless somebody here has it. Then it's one nobody has, for this game only. */
function spareColour(favourite: string, others: Member[]): string {
  const free = (hex: string) => !others.some((m) => m.colour === hex);
  if (free(favourite)) return favourite;
  return FAVOURITE_COLOURS.map(({ hex }) => hex).find(free) ?? favourite;
}

function newMember(profile: Profile, session: Session, others: Member[]): Member {
  return {
    profile: profile.id,
    name: profile.name,
    colour: spareColour(profile.colour, others),
    difficulty: profile.difficulty,
    build: profile.build,
    ready: false,
    place: 'garage',
    level: null,
    finishedLevels: profile.finishedLevels,
    session,
    movedAt: -Infinity,
    cancelDrop: null,
  };
}

function roomState(room: Room): RoomState {
  const members: RoomMember[] = [...room.members.values()].map(({ profile, name, colour, difficulty, ready, session, place, level, finishedLevels, build }) => ({
    profile,
    name,
    colour,
    difficulty,
    ready,
    connected: session !== null,
    place,
    level,
    finishedLevels,
    build,
  }));
  return { code: room.code, host: room.host, members, smashedRocks: [...room.smashedRocks], runners: room.robots.runners(), difficulties: room.robots.difficulties(), pick: room.pick };
}
