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

  constructor(private readonly connection: Connection) {
    connection.on('room', ({ room, you }) => {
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
    connection.onStatus((status) => {
      if (status === 'closed' && this.room) this.rejoinCode = this.room.code;
    });
    connection.on('profile', () => {
      if (!this.rejoinCode) return;
      connection.send({ t: 'join', code: this.rejoinCode });
      this.rejoinCode = null;
      if (this.lastReady || this.lastPlace !== 'garage') this.setReady(this.lastReady, this.lastPlace, this.lastLevel);
    });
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
