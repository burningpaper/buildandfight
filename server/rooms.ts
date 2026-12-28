/**
 * Rooms: how two devices play together (spec §9).
 *
 * A room has a four-letter code, up to two players (one per household
 * profile), a host, and the rocks smashed so far. The server only passes
 * messages along; each device runs its own car, and the host's device runs
 * the boss.
 *
 * Wi-Fi blinks and Safari sleeps, so a player whose connection drops stays
 * in the room for a minute. Their device rejoins with the same code and
 * picks up where it left off. If the host drops, the other player becomes
 * host straight away so the boss keeps going.
 */
import { DROP_GRACE_SECONDS } from '../shared/config.ts';
import { PROFILE_IDS, type Profile, type ProfileId } from '../shared/profile.ts';
import type { ClientMessage, LevelPick, Place, RoomMember, RoomState, ServerMessage } from '../shared/protocol.ts';
import { openLevels } from '../shared/rules/levels.ts';
import { newRoomCode, normaliseRoomCode } from '../shared/roomCode.ts';
import type { Build } from '../shared/build.ts';
import type { LevelId } from '../shared/level/levels.ts';
import { send, type RoomHooks, type Session } from './gameServer.ts';

export const DROP_GRACE_MS = DROP_GRACE_SECONDS * 1000;

interface Member {
  profile: ProfileId;
  name: string;
  colour: string;
  build: Build;
  ready: boolean;
  place: Place;
  level: LevelId | null;
  finishedLevels: LevelId[];
  session: Session | null;
  cancelDrop: (() => void) | null;
}

interface Room {
  code: string;
  host: ProfileId | null;
  members: Map<ProfileId, Member>;
  smashedRocks: Set<string>;
  pick: LevelPick | null;
}

export interface RoomDeps {
  loadProfile(id: ProfileId): Promise<Profile>;
  /** Runs `fn` after `ms`; returns a cancel function. Injectable for tests. */
  schedule?(fn: () => void, ms: number): () => void;
  random?(): number;
}

const realSchedule = (fn: () => void, ms: number): (() => void) => {
  const timer = setTimeout(fn, ms);
  return () => clearTimeout(timer);
};

export class Rooms implements RoomHooks {
  private readonly rooms = new Map<string, Room>();
  private readonly bySession = new Map<Session, Room>();
  private readonly schedule: (fn: () => void, ms: number) => () => void;

  constructor(private readonly deps: RoomDeps) {
    this.schedule = deps.schedule ?? realSchedule;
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
    member.cancelDrop = this.schedule(() => this.drop(room, member.profile), DROP_GRACE_MS);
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
      member.colour = profile.colour;
      member.finishedLevels = profile.finishedLevels;
      this.broadcast(room);
    }
  }

  // ---------------------------------------------------------------- joining and leaving

  private async create(session: Session): Promise<void> {
    const id = session.profile;
    if (!id) return;
    this.leave(session, false);
    const code = newRoomCode(new Set(this.rooms.keys()), this.deps.random);
    const room: Room = { code, host: id, members: new Map(), smashedRocks: new Set(), pick: null };
    this.rooms.set(code, room);
    room.members.set(id, await this.newMember(id, session));
    this.bySession.set(session, room);
    console.log(`[rooms] ${id} made room ${code}`);
    this.broadcast(room);
  }

  private async join(session: Session, typed: string): Promise<void> {
    const id = session.profile;
    if (!id) return;
    const code = normaliseRoomCode(typed);
    const room = code ? this.rooms.get(code) : undefined;
    if (!room) {
      send(session, { t: 'roomGone', reason: 'notFound' });
      return;
    }
    if (this.bySession.get(session) === room) {
      this.broadcast(room);
      return;
    }
    const existing = room.members.get(id);
    if (existing?.session && existing.session.device !== session.device) {
      // Spec decision 1: a room never holds the same household profile twice.
      send(session, { t: 'roomGone', reason: 'sameProfile' });
      return;
    }
    if (!existing && room.members.size >= PROFILE_IDS.length) {
      send(session, { t: 'roomGone', reason: 'full' });
      return;
    }
    this.leave(session, false);
    if (existing) {
      this.reattach(room, existing, session);
    } else {
      room.members.set(id, await this.newMember(id, session));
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
        this.toOthers(room, id, { t: 'move', from: id, state: message.state });
        return true;
      case 'pickLevel': {
        // Only a level that's open for this room: open for either player.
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
        room.smashedRocks.add(message.rockId);
        this.toOthers(room, id, { t: 'rockSmashed', rockId: message.rockId });
        return true;
      case 'hitBoss': {
        const host = room.host ? room.members.get(room.host)?.session : null;
        if (host && room.host !== id) send(host, { t: 'hitBoss', from: id, target: message.target, damage: message.damage });
        return true;
      }
      case 'boss':
        // Only the host runs the boss; anything else would make two bosses.
        if (room.host === id) this.toOthers(room, id, { t: 'boss', state: message.state });
        return true;
      default:
        return false;
    }
  }

  // ---------------------------------------------------------------- helpers

  private async newMember(id: ProfileId, session: Session): Promise<Member> {
    const profile = await this.deps.loadProfile(id);
    return {
      profile: id,
      name: profile.name,
      colour: profile.colour,
      build: profile.build,
      ready: false,
      place: 'garage',
      level: null,
      finishedLevels: profile.finishedLevels,
      session,
      cancelDrop: null,
    };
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

  private broadcast(room: Room): void {
    const state = roomState(room);
    for (const member of room.members.values()) {
      if (member.session) send(member.session, { t: 'room', room: state, you: member.profile });
    }
  }
}

function roomState(room: Room): RoomState {
  const members: RoomMember[] = PROFILE_IDS.flatMap((id) => {
    const m = room.members.get(id);
    return m
      ? [{ profile: m.profile, name: m.name, colour: m.colour, ready: m.ready, connected: m.session !== null, place: m.place, level: m.level, finishedLevels: m.finishedLevels, build: m.build }]
      : [];
  });
  return { code: room.code, host: room.host, members, smashedRocks: [...room.smashedRocks], pick: room.pick };
}
