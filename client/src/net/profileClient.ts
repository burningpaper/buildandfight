/**
 * This device's player: who they are, what they have found, what they built.
 *
 * The server's copy is the real one (Safari can clear browser storage), so
 * the browser keeps only a cache for a fast start. Every change goes to the
 * server; every `profile` or `collection` message from it wins.
 */
import type { FightRecord } from '../../../shared/fightRecord.ts';
import type { Build } from '../../../shared/build.ts';
import type { PrizeId } from '../../../shared/parts.ts';
import type { PieceId, WeaponId } from '../../../shared/pieces.ts';
import type { LevelId } from '../../../shared/level/levels.ts';
import { defaultProfile, isProfileId, sanitiseProfile, type Profile, type ProfileId } from '../../../shared/profile.ts';
import { ownedParts } from '../../../shared/rules/collection.ts';
import type { Connection } from './connection.ts';

const DEVICE_KEY = 'bnf.device';
const LAST_PROFILE_KEY = 'bnf.lastProfile';
const profileKey = (id: ProfileId) => `bnf.profile.${id}`;

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null; // private browsing or storage switched off
  }
}

function writeStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch (error) {
    console.warn('[profile] could not cache in browser storage:', (error as Error).message);
  }
}

export function deviceId(): string {
  const saved = readStorage(DEVICE_KEY);
  if (saved) return saved;
  writeStorage(DEVICE_KEY, NEW_DEVICE);
  return NEW_DEVICE;
}

/** One for as long as the page is open, even if it can't be saved: a device that keeps changing would shut itself out. */
const NEW_DEVICE = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

/** Whoever played on this device last, as it remembers them. */
export function lastPlayer(): Profile | null {
  const id = readStorage(LAST_PROFILE_KEY);
  if (!isProfileId(id)) return null;
  const cached = readStorage(profileKey(id));
  return cached ? safeParse(cached, id) : null;
}

export interface ChestOpened {
  chestId: string;
  found: PrizeId | null;
  /** The server has never heard of this chest: it was started before the game was last changed. */
  unknown?: boolean;
}

export interface CacheOpened {
  cacheId: string;
  /** Null if it was open already. */
  piece: PieceId | null;
  /** As for a chest. */
  unknown?: boolean;
}

export class ProfileClient {
  profile: Profile;
  /** Their colour in the game they're in, when somebody else had their favourite. */
  private seatColour: string | null = null;
  /** A boss's prize this player has won and hasn't been told about yet. */
  private untoldPrize: PrizeId | null = null;
  private readonly listeners = new Set<(p: Profile) => void>();
  private readonly chestListeners = new Set<(c: ChestOpened) => void>();
  private readonly cacheListeners = new Set<(c: CacheOpened) => void>();
  private buildTimer: ReturnType<typeof setTimeout> | null = null;
  /** The build here has changes the server hasn't been sent. */
  private buildWaiting = false;
  /** The server has answered hello on this connection. A build sent sooner would miss the room. */
  private greeted = false;
  /** Which game we know about (Profile.startedAt). Null on a device that has never seen this player. */
  private game: number | null;
  private readonly unsubscribe: (() => void)[] = [];

  constructor(
    private readonly connection: Connection,
    readonly id: ProfileId,
    /** This player started the whole game again, perhaps on another device. */
    private readonly onStartedOver: () => void = () => {},
  ) {
    writeStorage(LAST_PROFILE_KEY, id);
    const cached = readStorage(profileKey(id));
    this.profile = cached ? safeParse(cached, id) : defaultProfile(id);
    this.game = cached ? this.profile.startedAt : null;
    // Closing Safari (or reloading) straight after a tap in the garage would
    // otherwise lose that last change, still waiting in the batch.
    const sendNow = () => this.sendWaitingBuild();
    window.addEventListener('pagehide', sendNow);
    this.unsubscribe.push(
      () => window.removeEventListener('pagehide', sendNow),
      connection.onOpen(() => {
        this.greeted = false;
        connection.send({ t: 'hello', profile: id, device: deviceId() });
      }),
      connection.on('profile', ({ profile }) => {
        if (profile.id === id) this.hearProfile(profile);
      }),
      connection.on('collection', ({ collection, found, chestId, foundPiece, cacheId, wonIn }) => {
        if (found && wonIn) this.untoldPrize = found;
        this.replace({ ...this.profile, ...collection });
        if (chestId) for (const listener of this.chestListeners) listener({ chestId, found });
        if (cacheId) for (const listener of this.cacheListeners) listener({ cacheId, piece: foundPiece ?? null });
      }),
      connection.on('unknownChest', ({ chestId }) => {
        for (const listener of this.chestListeners) listener({ chestId, found: null, unknown: true });
        // Caches are unheard of in the same words.
        for (const listener of this.cacheListeners) listener({ cacheId: chestId, piece: null, unknown: true });
      }),
    );
  }

  /** Stops listening; used when the device switches to another player. */
  dispose(): void {
    this.sendWaitingBuild();
    for (const off of this.unsubscribe) off();
    this.listeners.clear();
    this.chestListeners.clear();
    this.cacheListeners.clear();
  }

  /**
   * The server's copy wins, except for a build changed here that it hasn't
   * been sent (the Wi-Fi was off, say). That's kept, and sent now: RoomClient
   * heard this first and has rejoined, so the others see it too.
   */
  private hearProfile(profile: Profile): void {
    this.greeted = true;
    const startedOver = this.game !== null && this.game !== profile.startedAt;
    this.game = profile.startedAt;
    if (startedOver) {
      // What was built here belonged to the old game.
      this.forgetWaitingBuild();
      this.untoldPrize = null;
      this.replace(profile);
      this.onStartedOver();
      return;
    }
    if (!this.buildWaiting) return this.replace(profile);
    this.replace({ ...profile, build: this.profile.build });
    this.sendWaitingBuild();
  }

  private replace(profile: Profile): void {
    this.profile = profile;
    writeStorage(profileKey(this.id), JSON.stringify(profile));
    for (const listener of this.listeners) listener(profile);
  }

  onChange(listener: (p: Profile) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  onChestOpened(listener: (c: ChestOpened) => void): () => void {
    this.chestListeners.add(listener);
    return () => this.chestListeners.delete(listener);
  }

  onCacheOpened(listener: (c: CacheOpened) => void): () => void {
    this.cacheListeners.add(listener);
    return () => this.cacheListeners.delete(listener);
  }

  /** The prize to tell this player about, if there is one. It's given out once: whoever asks does the telling. */
  takeUntoldPrize(): PrizeId | null {
    const prize = this.untoldPrize;
    this.untoldPrize = null;
    return prize;
  }

  /** What to paint them in: their favourite, or their colour in this game. */
  get colour(): string {
    return this.seatColour ?? this.profile.colour;
  }

  /** The room says which colour they have in it; null once they've left. */
  sitDown(colour: string | null): void {
    this.seatColour = colour;
  }

  owned(): Set<PrizeId> {
    return ownedParts(this.profile);
  }

  /** Saves a build. Quick changes in the garage are batched into one save. */
  saveBuild(build: Build): void {
    this.buildWaiting = true;
    this.replace({ ...this.profile, build });
    if (this.buildTimer) clearTimeout(this.buildTimer);
    this.buildTimer = setTimeout(() => this.sendWaitingBuild(), 250);
  }

  /** Sends the build now, if one is waiting. If we aren't connected it goes on waiting, until the server next says hello back. */
  private sendWaitingBuild(): void {
    if (!this.buildWaiting || !this.greeted) return;
    this.forgetWaitingBuild();
    const { build, startedAt } = this.profile;
    this.buildWaiting = !this.connection.send({ t: 'build', build, startedAt });
  }

  private forgetWaitingBuild(): void {
    if (this.buildTimer) clearTimeout(this.buildTimer);
    this.buildTimer = null;
    this.buildWaiting = false;
  }

  openChest(chestId: string): void {
    this.connection.send({ t: 'openChest', chestId, startedAt: this.profile.startedAt });
  }

  openCache(cacheId: string): void {
    this.connection.send({ t: 'openCache', cacheId, startedAt: this.profile.startedAt });
  }

  /** Puts a weapon together. It's in `owned()` once the server says so. False if it has to wait for the connection. */
  buildWeapon(weapon: WeaponId): boolean {
    return this.connection.send({ t: 'buildWeapon', weapon, startedAt: this.profile.startedAt });
  }

  /** How a fight went, for the server to write down. */
  recordFight(record: FightRecord): void {
    this.connection.send({ t: 'fightRecord', record });
  }

  /** Tells the server a level was finished; the saved profile comes back with it added. */
  finishLevel(level: LevelId): void {
    this.connection.send({ t: 'finishLevel', level, startedAt: this.profile.startedAt });
  }
}

function safeParse(text: string, id: ProfileId): Profile {
  try {
    return sanitiseProfile(JSON.parse(text), id);
  } catch {
    return defaultProfile(id);
  }
}
