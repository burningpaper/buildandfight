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
import { MAX_PLAYERS, cleanName, sameName, type Profile, type ProfileId } from '../shared/profile.ts';
import { parseClient, type ClientMessage, type PlayerRefusal, type ServerMessage } from '../shared/protocol.ts';
import { bodyOf } from '../shared/build.ts';
import { sanitiseBuild, weaponKinds } from '../shared/rules/build.ts';
import { withBuild, withOnly } from '../shared/rules/builds.ts';
import { makeCharge, reloadWeapon, useAmmo } from '../shared/rules/ammo.ts';
import { isWeaponId, type WeaponId } from '../shared/pieces.ts';
import { buildWeapon, openCache, openChest, ownedParts, refillCaches, winPrize, type Collection } from '../shared/rules/collection.ts';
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
  /** Players are made, renamed and deleted one at a time, so two can't take the same name at once. */
  private roster: Promise<unknown> = Promise.resolve();
  /** What devices have asked for and isn't done yet. */
  private readonly busy = new Set<Promise<void>>();
  rooms: RoomHooks = NO_ROOMS;

  constructor(
    private readonly profiles: ProfileStore,
    /** Where fights are written down. Without it, they aren't. */
    private readonly fights: FightLog | null = null,
    /** Decides what's in a cache: 0 up to 1. Tests pass their own. */
    private readonly random: () => number = Math.random,
  ) {}

  howManyPlaying(): number {
    return new Set([...this.sessions].map(({ profile }) => profile).filter((id) => id !== null)).size;
  }

  connect(peer: Peer): Session {
    const session: Session = { peer, profile: null, device: null, work: Promise.resolve() };
    this.sessions.add(session);
    return session;
  }

  /** What they asked for before they went is finished first: a chest opened just in time still counts. */
  disconnect(session: Session): Promise<void> {
    this.sessions.delete(session);
    return this.inTurn(session, async () => {
      this.rooms.onLeave(session);
      if (session.profile) await this.tellWhoIsPlaying();
    });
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
    const work = session.work.then(job).catch((error: unknown) => console.error('[server] something went wrong:', error));
    session.work = work;
    this.busy.add(work);
    void work.then(() => this.busy.delete(work));
    return work;
  }

  /** Resolves when everything that any device has asked for is done, even one that has gone. */
  async settled(): Promise<void> {
    while (this.busy.size > 0) await Promise.all(this.busy);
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
      await this.hello(session, message.profile, message.device);
      return;
    }
    if (message.t === 'goodbye') {
      await this.rooms.onMessage(session, { t: 'leaveRoom' });
      session.profile = null;
      await this.tellWhoIsPlaying();
      return;
    }
    if (message.t === 'listPlayers') {
      session.device = message.device ?? session.device;
      send(session, await this.playersMessage(session));
      return;
    }
    if (message.t === 'newPlayer' || message.t === 'rename' || message.t === 'deletePlayer') {
      const change = this.roster.catch(() => {}).then(() => this.changePlayers(session, message));
      this.roster = change;
      await change;
      return;
    }
    if (message.t === 'startOver') {
      await this.startOver(session, message.players);
      return;
    }
    const id = session.profile;
    if (!id) {
      send(session, { t: 'error', message: 'Say hello first.' });
      return;
    }
    switch (message.t) {
      case 'build': {
        const [saved, taken] = await this.profiles.transact(id, (p) => {
          const build = sanitiseBuild(message.build, ownedParts(p));
          // A walker they haven't found comes back as a car: that must not replace their real car.
          const canHave = bodyOf(build) === bodyOf(message.build);
          return isThisGame(p, message) && canHave ? [withBuild(p, build), true] : [p, false];
        });
        if (!taken) return;
        if (message.n !== undefined) send(session, { t: 'buildSaved', n: message.n });
        await this.rooms.onMessage(session, { t: 'build', build: saved.build });
        return;
      }
      case 'setDifficulty': {
        const profile = await this.profiles.update(id, (p) => ({ ...p, difficulty: message.difficulty }));
        this.sendToProfile(id, { t: 'profile', profile });
        this.rooms.onProfileChanged(profile);
        return;
      }
      case 'setGoal': {
        const profile = await this.profiles.update(id, (p) => (isThisGame(p, message) ? { ...p, goal: message.goal } : p));
        this.sendToProfile(id, { t: 'profile', profile });
        return;
      }
      case 'openChest':
        await this.openChest(session, id, message);
        return;
      case 'openCache':
        await this.openCache(session, id, message);
        return;
      case 'buildWeapon':
        await this.buildWeapon(session, id, message);
        return;
      case 'makeCharge':
      case 'reload':
        await this.workOnAmmo(id, message);
        return;
      case 'ammoLeft':
        await this.ammoUsed(session, id, message);
        return;
      case 'finishLevel':
        await this.finishLevel(session, id, message);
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

  /** This device's player from now on, unless they're on another device or have been deleted. */
  private async hello(session: Session, id: ProfileId, device: string): Promise<void> {
    session.device = device;
    const exists = await this.profiles.has(id);
    if (!exists || this.isPlayedElsewhere(id, device)) {
      session.profile = null;
      const name = exists ? (await this.profiles.load(id)).name : '';
      send(session, { t: 'cantPlay', profile: id, name, reason: exists ? 'busy' : 'gone' });
      return;
    }
    session.profile = id;
    send(session, { t: 'profile', profile: await this.profiles.load(id) });
    await this.tellWhoIsPlaying();
  }

  /** The same device can come back before we've noticed it went, so it never locks itself out. */
  private isPlayedElsewhere(id: ProfileId, device: string | null): boolean {
    return [...this.sessions].some((s) => s.profile === id && s.device !== device);
  }

  private async changePlayers(session: Session, message: Extract<ClientMessage, { t: 'newPlayer' | 'rename' | 'deletePlayer' }>): Promise<void> {
    const refuse = (reason: PlayerRefusal) => send(session, { t: 'playerRefused', reason });
    const players = await this.profiles.list();
    if (message.t === 'newPlayer') {
      const name = cleanName(message.name, '');
      if (players.length >= MAX_PLAYERS) return refuse('full');
      if (players.some((p) => sameName(p.name, name))) return refuse('taken');
      const { id } = await this.profiles.create(name, message.colour, message.difficulty);
      send(session, { t: 'playerSaved', profile: id });
    } else {
      const { profile: id } = message;
      if (!players.some((p) => p.id === id)) return refuse('gone');
      if (message.t === 'deletePlayer') {
        if (this.isPlayedElsewhere(id, session.device)) return refuse('busy');
        await this.profiles.delete(id, Date.now());
        send(session, { t: 'playerDeleted', profile: id });
      } else {
        const name = cleanName(message.name, id);
        if (players.some((p) => p.id !== id && sameName(p.name, name))) return refuse('taken');
        const profile = await this.profiles.update(id, (p) => ({ ...p, name, colour: message.colour ?? p.colour, difficulty: message.difficulty ?? p.difficulty }));
        this.sendToProfile(id, { t: 'profile', profile });
        this.rooms.onProfileChanged(profile);
        send(session, { t: 'playerSaved', profile: id });
      }
    }
    await this.tellWhoIsPlaying();
  }

  /** Everyone still choosing sees the list change. */
  private async tellWhoIsPlaying(): Promise<void> {
    for (const session of this.sessions) if (!session.profile) send(session, await this.playersMessage(session));
  }

  /** Chest rules 2–4: save straight away, tell only the opener what, tell others only who. */
  private async openChest(session: Session, id: ProfileId, message: Extract<ClientMessage, { t: 'openChest' }>): Promise<void> {
    const { chestId } = message;
    if (!CHESTS.some((c) => c.id === chestId)) {
      console.warn(`[server] ${id} tried to open unknown chest ${chestId}. The page is newer than this server: stop it and run npm run play again.`);
      send(session, { t: 'unknownChest', chestId });
      return;
    }
    const [profile, result] = await this.profiles.transact(id, (p) => {
      if (!isThisGame(p, message)) return [p, null];
      const opened = openChest(p, chestId);
      return [{ ...p, ...opened.collection }, opened];
    });
    if (!result) return;
    const part = result.kind === 'found' ? result.part : null;
    this.sendToProfile(id, {
      t: 'collection',
      collection: collectionOf(profile),
      found: part,
      chestId,
    });
    if (part) this.tellOthersOfAFind(session, profile);
  }

  /** The same for a cache: a weapon's piece for whoever opened it, and for nobody else. What's in it is settled here, as it opens. */
  private async openCache(session: Session, id: ProfileId, message: Extract<ClientMessage, { t: 'openCache' }>): Promise<void> {
    const { cacheId } = message;
    if (!cacheById(cacheId)) {
      console.warn(`[server] ${id} tried to open unknown cache ${cacheId}. The page is newer than this server: stop it and run npm run play again.`);
      send(session, { t: 'unknownChest', chestId: cacheId });
      return;
    }
    const [profile, result] = await this.profiles.transact(id, (p) => {
      if (!isThisGame(p, message)) return [p, null];
      const opened = openCache(p, cacheId, this.random, weaponKinds(p.build).filter(isWeaponId));
      return [{ ...p, ...opened.collection }, opened];
    });
    if (!result) return;
    const foundPiece = result.kind === 'found' ? result.piece : null;
    this.sendToProfile(id, { t: 'collection', collection: collectionOf(profile), found: null, chestId: null, foundPiece, cacheId, ...(result.kind === 'repaired' ? { repaired: true } : {}), ...(result.kind === 'foundAmmo' ? { foundAmmo: result.part } : {}) });
    if (foundPiece) this.tellOthersOfAFind(session, profile);
  }

  /** Pieces into a weapon, if every one is there. Asked twice, the second changes nothing. */
  private async buildWeapon(session: Session, id: ProfileId, message: Extract<ClientMessage, { t: 'buildWeapon' }>): Promise<void> {
    const { weapon } = message;
    const [profile, built] = await this.profiles.transact(id, (p) => {
      if (!isThisGame(p, message)) return [p, null];
      const result = buildWeapon(p, weapon);
      return [{ ...p, ...result.collection }, result.built];
    });
    if (built === null) return;
    if (!built) console.warn(`[server] ${id} can't build a ${weapon}: pieces are missing, or it's built already`);
    this.sendToProfile(id, { t: 'collection', collection: collectionOf(profile), found: built ? weapon : null, chestId: null });
    if (built) this.tellOthersOfAFind(session, profile, { built: true });
  }

  /** At the workbench: parts into a charge, or a charge into its weapon. What they have now goes back whether it worked or not. */
  private async workOnAmmo(id: ProfileId, message: Extract<ClientMessage, { t: 'makeCharge' | 'reload' }>): Promise<void> {
    const [profile, done] = await this.profiles.transact(id, (p) => {
      if (!isThisGame(p, message)) return [p, false];
      const result = message.t === 'makeCharge' ? makeCharge(p, message.weapon) : reloadWeapon(p, message.weapon, message.reloads);
      return [result.owner, result.done];
    });
    if (!done) console.warn(`[server] ${id} asked for ${message.t} on a ${message.weapon}, and it can't be done now`);
    this.sendToProfile(id, { t: 'collection', collection: collectionOf(profile), found: null, chestId: null });
  }

  /** What has been fired is gone. A weapon that has fired its last is ruined, and comes off every vehicle. */
  private async ammoUsed(session: Session, id: ProfileId, message: Extract<ClientMessage, { t: 'ammoLeft' }>): Promise<void> {
    const [profile, ruined] = await this.profiles.transact<WeaponId[]>(id, (p) => {
      if (!isThisGame(p, message)) return [p, []];
      let next = p;
      const gone: WeaponId[] = [];
      for (const used of message.weapons) {
        const result = useAmmo(next, used);
        next = result.owner;
        if (result.ruined) gone.push(used.weapon);
      }
      return [gone.length > 0 ? withOnly(next, ownedParts(next)) : next, gone];
    });
    if (ruined.length === 0) return;
    this.sendToProfile(id, { t: 'profile', profile });
    this.sendToProfile(id, { t: 'collection', collection: collectionOf(profile), found: null, chestId: null, ruined });
    await this.rooms.onMessage(session, { t: 'build', build: profile.build });
  }

  /** Only who, and whether they found or built it: what it is, is theirs to tell. */
  private tellOthersOfAFind(session: Session, { id, name }: Profile, how: { built?: true } = {}): void {
    for (const other of this.rooms.othersInRoom(session)) send(other, { t: 'foundSomething', by: id, name, ...how });
  }

  /**
   * A level was finished. Only an open level can be finished: open for this
   * player, or for someone in their room (a level is open if anyone in
   * it has opened it). It fills this player's caches there again.
   */
  private async finishLevel(session: Session, id: ProfileId, message: Extract<ClientMessage, { t: 'finishLevel' }>): Promise<void> {
    const { level } = message;
    const players = await Promise.all([id, ...this.rooms.roomMates(session)].map((p) => this.profiles.load(p)));
    if (!openLevels(players.map((p) => p.finishedLevels)).has(level)) {
      console.warn(`[server] ${id} tried to finish ${level}, which isn't open for them`);
      return;
    }
    const [profile, won] = await this.profiles.transact(id, (p) => {
      if (!isThisGame(p, message)) return [p, null];
      const prize = winPrize(p, level);
      return [{ ...p, ...refillCaches(prize.collection, level), finishedLevels: finishLevel(p.finishedLevels, level) }, prize.won];
    });
    this.sendToProfile(id, { t: 'collection', collection: collectionOf(profile), found: won, chestId: null, ...(won ? { wonIn: level } : {}) });
    // The other players' maps open the next level too.
    this.rooms.onProfileChanged(profile);
  }

  /** Everyone's old save is kept before anyone's is cleared: if one can't be, nothing is lost. */
  private async startOver(session: Session, asked: ProfileId[]): Promise<void> {
    const now = Date.now();
    try {
      // Somebody deleted since that list was drawn has no game to start.
      const real = new Set((await this.profiles.list()).map((p) => p.id));
      const players = asked.filter((id) => real.has(id));
      await Promise.all(players.map((id) => this.profiles.keep(id, now)));
      for (const id of players) {
        const profile = await this.profiles.startOver(id, now);
        this.sendToProfile(id, { t: 'profile', profile });
        this.rooms.onProfileChanged(profile);
      }
    } catch (error) {
      console.error('[server] could not start the whole game again:', error);
      send(session, { t: 'startOverDone', ok: false });
      return;
    }
    send(session, { t: 'startOverDone', ok: true });
  }

  private async playersMessage({ device }: Session): Promise<ServerMessage> {
    const players = await this.profiles.list();
    return { t: 'players', players: players.map(({ id, name, colour, difficulty, build }) => ({ id, name, colour, difficulty, build, playing: this.isPlayedElsewhere(id, device) })) };
  }

  /** The same profile can be open on more than one screen; keep them all in step. */
  sendToProfile(id: ProfileId, message: ServerMessage): void {
    for (const session of this.sessions) if (session.profile === id) send(session, message);
  }
}

/** False for something from before this player started the whole game again. A page too old to say is believed. */
function isThisGame(profile: Profile, { startedAt }: { startedAt?: number }): boolean {
  return startedAt === undefined || startedAt === profile.startedAt;
}

function collectionOf(profile: Profile): Collection {
  const { foundParts, openedChests, foundPieces, openedCaches, goal, finishedLevels, ammoParts, charges, ammo } = profile;
  return { foundParts, openedChests, foundPieces, openedCaches, goal, finishedLevels, ammoParts, charges, ammo };
}
