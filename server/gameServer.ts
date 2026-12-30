/**
 * What the server does with each message. It passes messages between devices
 * and is the only thing that saves chests and builds (spec §9).
 *
 * Sockets are wrapped in a tiny `Peer` interface so tests can drive the
 * server without a network.
 */
import type { FightLog } from './fightLog.ts';
import { cacheById } from '../shared/level/caches.ts';
import { CHESTS } from '../shared/level/chests.ts';
import type { WeaponId } from '../shared/pieces.ts';
import { PROFILE_IDS, cleanName, type Profile, type ProfileId } from '../shared/profile.ts';
import { parseClient, type ClientMessage, type ServerMessage } from '../shared/protocol.ts';
import { sanitiseBuild } from '../shared/rules/build.ts';
import type { LevelId } from '../shared/level/levels.ts';
import { buildWeapon, openCache, openChest, ownedParts, type Collection } from '../shared/rules/collection.ts';
import { finishLevel, openLevels } from '../shared/rules/levels.ts';
import type { ProfileStore } from './profileStore.ts';

export interface Peer {
  send(text: string): void;
  close(): void;
}

export interface Session {
  peer: Peer;
  profile: ProfileId | null;
  device: string | null;
  /** Done when everything this device has asked for so far is done. */
  work: Promise<void>;
}

/** Hooks the room logic (server/rooms.ts) plugs into. */
export interface RoomHooks {
  /** True if the message was a room message and was handled. */
  onMessage(session: Session, message: ClientMessage): Promise<boolean>;
  onLeave(session: Session): void;
  othersInRoom(session: Session): Session[];
  /** The other players in this session's room, connected or not. */
  roomMates(session: Session): ProfileId[];
  onProfileChanged(profile: Profile): void;
}

const NO_ROOMS: RoomHooks = {
  onMessage: () => Promise.resolve(false),
  onLeave: () => {},
  othersInRoom: () => [],
  roomMates: () => [],
  onProfileChanged: () => {},
};

export function send(session: Session, message: ServerMessage): void {
  try {
    session.peer.send(JSON.stringify(message));
  } catch (error) {
    console.warn('[server] could not send to a device:', (error as Error).message);
  }
}

export class GameServer {
  readonly sessions = new Set<Session>();
  rooms: RoomHooks = NO_ROOMS;

  constructor(
    private readonly profiles: ProfileStore,
    /** Where fights are written down. Without it, they aren't. */
    private readonly fights: FightLog | null = null,
  ) {}

  connect(peer: Peer): Session {
    const session: Session = { peer, profile: null, device: null, work: Promise.resolve() };
    this.sessions.add(session);
    return session;
  }

  /** What they asked for before they went is finished first: a chest opened just in time still counts. */
  disconnect(session: Session): Promise<void> {
    this.sessions.delete(session);
    return this.inTurn(session, () => this.rooms.onLeave(session));
  }

  receive(session: Session, text: string): Promise<void> {
    return this.inTurn(session, () => this.read(session, text));
  }

  /**
   * One thing at a time for each device, in the order it asked. Otherwise a
   * "ready" can overtake the "join" it belongs to, and two quick taps on "New
   * game" make two rooms.
   */
  private inTurn(session: Session, job: () => void | Promise<void>): Promise<void> {
    session.work = session.work.then(job).catch((error: unknown) => console.error('[server] something went wrong:', error));
    return session.work;
  }

  private async read(session: Session, text: string): Promise<void> {
    const message = parseClient(text);
    if (!message) {
      console.warn('[server] dropped a malformed message:', text.slice(0, 120));
      return;
    }
    try {
      await this.handle(session, message);
    } catch (error) {
      console.error(`[server] failed to handle ${message.t}:`, error);
      send(session, { t: 'error', message: 'Something went wrong saving that. Try again.' });
    }
  }

  private async handle(session: Session, message: ClientMessage): Promise<void> {
    if (message.t === 'hello') {
      // Switching player on the same device takes the old player out of any room.
      if (session.profile && session.profile !== message.profile) await this.rooms.onMessage(session, { t: 'leaveRoom' });
      session.profile = message.profile;
      session.device = message.device;
      send(session, { t: 'profile', profile: await this.profiles.load(message.profile) });
      return;
    }
    if (message.t === 'listPlayers') {
      send(session, await this.playersMessage());
      return;
    }
    if (message.t === 'rename') {
      const profile = await this.profiles.update(message.profile, (p) => ({ ...p, name: cleanName(message.name, p.id) }));
      this.sendToProfile(profile.id, { t: 'profile', profile });
      const players = await this.playersMessage();
      for (const other of this.sessions) send(other, players);
      this.rooms.onProfileChanged(profile);
      return;
    }
    const id = session.profile;
    if (!id) {
      send(session, { t: 'error', message: 'Say hello first.' });
      return;
    }
    switch (message.t) {
      case 'build': {
        const saved = await this.profiles.update(id, (p) => ({
          ...p,
          build: sanitiseBuild(message.build, ownedParts(p)),
        }));
        await this.rooms.onMessage(session, { t: 'build', build: saved.build });
        return;
      }
      case 'openChest':
        await this.openChest(session, id, message.chestId);
        return;
      case 'openCache':
        await this.openCache(session, id, message.cacheId);
        return;
      case 'buildWeapon':
        await this.buildWeapon(session, id, message.weapon);
        return;
      case 'finishLevel':
        await this.finishLevel(session, id, message.level);
        return;
      case 'fightRecord':
        await this.fights?.write(await this.profiles.load(id), message.record);
        return;
      default:
        if (!(await this.rooms.onMessage(session, message))) {
          console.warn(`[server] ${message.t} arrived outside a room; ignored`);
        }
    }
  }

  /** Chest rules 2–4: save straight away, tell only the opener what, tell others only who. */
  private async openChest(session: Session, id: ProfileId, chestId: string): Promise<void> {
    if (!CHESTS.some((c) => c.id === chestId)) {
      console.warn(`[server] ${id} tried to open unknown chest ${chestId}. The page is newer than this server: stop it and run npm run play again.`);
      send(session, { t: 'unknownChest', chestId });
      return;
    }
    const [profile, result] = await this.profiles.transact(id, (p) => {
      const opened = openChest(p, chestId);
      return [{ ...p, ...opened.collection }, opened];
    });
    const part = result.kind === 'found' ? result.part : null;
    this.sendToProfile(id, {
      t: 'collection',
      collection: collectionOf(profile),
      found: part,
      chestId,
    });
    if (part) this.tellOthersOfAFind(session, profile);
  }

  /** The same for a cache: a weapon's piece for whoever opened it, and for nobody else. */
  private async openCache(session: Session, id: ProfileId, cacheId: string): Promise<void> {
    if (!cacheById(cacheId)) {
      console.warn(`[server] ${id} tried to open unknown cache ${cacheId}. The page is newer than this server: stop it and run npm run play again.`);
      send(session, { t: 'unknownChest', chestId: cacheId });
      return;
    }
    const [profile, result] = await this.profiles.transact(id, (p) => {
      const opened = openCache(p, cacheId);
      return [{ ...p, ...opened.collection }, opened];
    });
    const foundPiece = result.kind === 'found' ? result.piece : null;
    this.sendToProfile(id, { t: 'collection', collection: collectionOf(profile), found: null, chestId: null, foundPiece, cacheId });
    if (foundPiece) this.tellOthersOfAFind(session, profile);
  }

  /** Pieces into a weapon, if every one is there. Asked twice, the second changes nothing. */
  private async buildWeapon(session: Session, id: ProfileId, weapon: WeaponId): Promise<void> {
    const [profile, built] = await this.profiles.transact(id, (p) => {
      const result = buildWeapon(p, weapon);
      return [{ ...p, ...result.collection }, result.built];
    });
    if (!built) console.warn(`[server] ${id} can't build a ${weapon}: pieces are missing, or it's built already`);
    this.sendToProfile(id, { t: 'collection', collection: collectionOf(profile), found: built ? weapon : null, chestId: null });
    if (built) this.tellOthersOfAFind(session, profile);
  }

  /** Only who: what they found is theirs to tell. */
  private tellOthersOfAFind(session: Session, { id, name }: Profile): void {
    for (const other of this.rooms.othersInRoom(session)) send(other, { t: 'foundSomething', by: id, name });
  }

  /**
   * A level was finished. Only an open level can be finished: open for this
   * player, or for someone in their room (a level is open if either player
   * has opened it).
   */
  private async finishLevel(session: Session, id: ProfileId, level: LevelId): Promise<void> {
    const players = await Promise.all([id, ...this.rooms.roomMates(session)].map((p) => this.profiles.load(p)));
    if (!openLevels(players.map((p) => p.finishedLevels)).has(level)) {
      console.warn(`[server] ${id} tried to finish ${level}, which isn't open for them`);
      return;
    }
    const profile = await this.profiles.update(id, (p) => ({ ...p, finishedLevels: finishLevel(p.finishedLevels, level) }));
    this.sendToProfile(id, { t: 'collection', collection: collectionOf(profile), found: null, chestId: null });
    // The other player's map opens the next level too.
    this.rooms.onProfileChanged(profile);
  }

  private async playersMessage(): Promise<ServerMessage> {
    const players = await Promise.all(PROFILE_IDS.map((id) => this.profiles.load(id)));
    return { t: 'players', players: players.map((p) => ({ id: p.id, name: p.name, colour: p.colour })) };
  }

  /** The same profile can be open on more than one screen; keep them all in step. */
  sendToProfile(id: ProfileId, message: ServerMessage): void {
    for (const session of this.sessions) if (session.profile === id) send(session, message);
  }
}

function collectionOf(profile: Profile): Collection {
  return { foundParts: profile.foundParts, openedChests: profile.openedChests, foundPieces: profile.foundPieces, finishedLevels: profile.finishedLevels };
}
