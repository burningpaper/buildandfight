/**
 * This device's player: who they are, what they have found, what they built.
 *
 * The server's copy is the real one (Safari can clear browser storage), so
 * the browser keeps only a cache for a fast start. Every change goes to the
 * server; every `profile` or `collection` message from it wins.
 *
 * Except for a vehicle changed here that the server hasn't said it saved: it
 * may never have arrived. A connection can die without either end noticing,
 * and the page can be closed before the Wi-Fi is back. So those are kept, in
 * the browser too, and sent again.
 */
import type { FightRecord } from '../../../shared/fightRecord.ts';
import { AMMO_PART_IDS } from '../../../shared/ammo.ts';
import { cacheById } from '../../../shared/level/caches.ts';
import { BODIES, bodyOf, type Body, type Build } from '../../../shared/build.ts';
import type { Difficulty } from '../../../shared/difficulty.ts';
import type { PrizeId } from '../../../shared/parts.ts';
import { WEAPON_IDS, type PieceId, type WeaponId } from '../../../shared/pieces.ts';
import type { LevelId } from '../../../shared/level/levels.ts';
import { defaultProfile, isProfileId, sanitiseProfile, type Profile, type ProfileId } from '../../../shared/profile.ts';
import type { AmmoPartId } from '../../../shared/ammo.ts';
import { lowerAmmo, type AmmoLeft, type Arsenal } from '../../../shared/rules/ammo.ts';
import { sameBuild, withBuild, withOnly, type Builds } from '../../../shared/rules/builds.ts';
import { ownedParts } from '../../../shared/rules/collection.ts';
import type { Connection } from './connection.ts';

const DEVICE_KEY = 'bnf.device';
const LAST_PROFILE_KEY = 'bnf.lastProfile';
const profileKey = (id: ProfileId) => `bnf.profile.${id}`;
const unsavedKey = (id: ProfileId) => `bnf.unsaved.${id}`;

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
  /** Null if it was open already, or there are no more to find. */
  piece: PieceId | null;
  /** It held ammunition. */
  ammo?: AmmoPartId;
  /** There was nothing for them to find, so it mends their vehicle instead. */
  repaired?: boolean;
  /** As for a chest. */
  unknown?: boolean;
}

/** How often the server hears what has been fired. */
const AMMO_EVERY_MS = 1000;

/** A vehicle changed here, until the server says it's saved. */
interface Unsaved {
  /** The server's before that; null if it had none. */
  was: Build | null;
  /** The number it was sent with, if it has been sent on this connection. */
  sent: number | null;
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
  private readonly ruinListeners = new Set<(weapons: WeaponId[]) => void>();
  /** What the server last said is in each weapon, or was last told. */
  private serverAmmo: Arsenal['ammo'];
  private ammoTimer: ReturnType<typeof setTimeout> | null = null;
  private buildTimer: ReturnType<typeof setTimeout> | null = null;
  /** The difficulty picked here, until the server says it has it. */
  private difficultyWaiting: Difficulty | null = null;
  /** The weapon picked to work towards, until the server says it has it. Undefined when nothing is waiting. */
  private goalWaiting: WeaponId | null | undefined;
  /** Caches opened here that the server hasn't answered about, in order. `sent`: it went, for all we know. */
  private cachesAsked: { cacheId: string; sent: boolean }[] = [];
  private readonly unsaved = new Map<Body, Unsaved>();
  /** The unsaved ones from before this page was opened, or this player last chosen. Somebody may have built elsewhere since. */
  private readonly fromBefore = new Set<Body>();
  /** The vehicles as the server last had them. */
  private serverHas: Builds;
  private lastSent = 0;
  /** Sent on this connection and not answered yet, by number. */
  private readonly onTheWay = new Map<number, Build>();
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
    this.serverHas = { ...this.profile.builds };
    this.serverAmmo = this.profile.ammo;
    if (cached) this.recallUnsaved();
    // Closing Safari (or reloading) straight after a tap in the garage would
    // otherwise lose that last change, still waiting in the batch.
    const sendNow = () => {
      this.sendBuilds();
      this.sendAmmo();
    };
    window.addEventListener('pagehide', sendNow);
    this.unsubscribe.push(
      () => window.removeEventListener('pagehide', sendNow),
      connection.onOpen(() => {
        this.greeted = false;
        this.onTheWay.clear();
        for (const change of this.unsaved.values()) change.sent = null;
        connection.send({ t: 'hello', profile: id, device: deviceId() });
      }),
      connection.on('profile', ({ profile }) => {
        if (profile.id === id) this.hearProfile(profile);
      }),
      connection.on('buildSaved', ({ n }) => this.hearSaved(n)),
      connection.on('collection', ({ collection, found, chestId, foundPiece, cacheId, repaired, foundAmmo, ruined, wonIn }) => {
        if (found && wonIn) this.untoldPrize = found;
        this.serverAmmo = collection.ammo;
        this.replace({ ...this.profile, ...collection, ammo: lowerAmmo(collection.ammo, this.profile.ammo), ...this.pickedGoal() });
        if (chestId) for (const listener of this.chestListeners) listener({ chestId, found });
        if (cacheId) this.hearCache({ cacheId, piece: foundPiece ?? null, ...(repaired ? { repaired } : {}), ...(foundAmmo ? { ammo: foundAmmo } : {}) });
        if (ruined) for (const listener of this.ruinListeners) listener(ruined);
      }),
      connection.on('unknownChest', ({ chestId }) => {
        for (const listener of this.chestListeners) listener({ chestId, found: null, unknown: true });
        // Caches are unheard of in the same words.
        this.hearCache({ cacheId: chestId, piece: null, unknown: true });
      }),
    );
  }

  /** Stops listening; used when the device switches to another player. */
  dispose(): void {
    this.sendBuilds();
    this.sendAmmo();
    for (const off of this.unsubscribe) off();
    this.listeners.clear();
    this.chestListeners.clear();
    this.cacheListeners.clear();
    this.ruinListeners.clear();
  }

  /**
   * The server's copy wins, except for vehicles or a difficulty changed here
   * that it hasn't saved. Those are kept, and sent now: RoomClient heard this
   * first and has rejoined, so the others see them too.
   */
  private hearProfile(profile: Profile): void {
    const answersHello = !this.greeted;
    this.greeted = true;
    if (profile.difficulty === this.difficultyWaiting) this.difficultyWaiting = null;
    if (profile.goal === this.goalWaiting) this.goalWaiting = undefined;
    const known = this.profile;
    const startedOver = this.game !== null && this.game !== profile.startedAt;
    this.game = profile.startedAt;
    this.serverHas = { ...profile.builds };
    this.serverAmmo = profile.ammo;
    if (startedOver) {
      // What was built here belonged to the old game.
      this.forgetUnsaved();
      this.difficultyWaiting = null;
      this.goalWaiting = undefined;
      this.cachesAsked = [];
      this.untoldPrize = null;
      this.replace(profile);
      this.onStartedOver();
      return;
    }
    this.forgetOutOfDate();
    const heard = { ...profile, difficulty: this.difficultyWaiting ?? profile.difficulty, ammo: lowerAmmo(profile.ammo, this.profile.ammo), ...this.pickedGoal() };
    this.keepUnsavedBuilds(heard);
    if (!answersHello) return;
    this.sendWaitingDifficulty();
    this.sendWaitingGoal();
    this.sendAmmo();
    this.settleCaches(known);
  }

  private keepUnsavedBuilds(profile: Profile): void {
    if (this.unsaved.size === 0) return this.replace(profile);
    const inUse = bodyOf(this.profile.build);
    const builds = { ...profile.builds };
    for (const body of this.unsaved.keys()) builds[body] = this.profile.builds[body];
    const garage = withBuild({ ...profile, builds }, builds[inUse] ?? profile.build);
    // A weapon may have been ruined since.
    this.replace(withOnly(garage, ownedParts(profile)));
    this.sendBuilds();
  }

  /** What was left unsaved another time counts only if the server's has stayed as it was. Otherwise it did arrive, or something newer has. */
  private forgetOutOfDate(): void {
    for (const body of this.fromBefore) {
      const was = this.unsaved.get(body)?.was ?? null;
      const now = this.serverHas[body] ?? null;
      const untouched = was && now ? sameBuild(was, now) : was === now;
      if (!untouched) this.unsaved.delete(body);
    }
    this.fromBefore.clear();
    this.rememberUnsaved();
  }

  private hearSaved(n: number): void {
    const saved = this.onTheWay.get(n);
    if (!saved) return;
    this.onTheWay.delete(n);
    const body = bodyOf(saved);
    this.serverHas[body] = saved;
    const change = this.unsaved.get(body);
    if (change?.sent === n) this.unsaved.delete(body);
    // Changed again since: that's still to come.
    else if (change) change.was = saved;
    this.rememberUnsaved();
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

  /** Weapons that have fired their last. They're off every vehicle by the time this is heard. */
  onRuined(listener: (weapons: WeaponId[]) => void): () => void {
    this.ruinListeners.add(listener);
    return () => this.ruinListeners.delete(listener);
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

  /** Saves a build as that vehicle's, and makes it the one in use. Quick changes in the garage are batched into one save. */
  saveBuild(build: Build): void {
    this.changed(bodyOf(build));
    this.rememberUnsaved();
    this.replace(withBuild(this.profile, build));
    if (this.buildTimer) clearTimeout(this.buildTimer);
    this.buildTimer = setTimeout(() => this.sendBuilds(), 250);
  }

  private changed(body: Body): void {
    this.fromBefore.delete(body);
    const was = this.unsaved.get(body)?.was ?? this.serverHas[body] ?? null;
    this.unsaved.set(body, { was, sent: null });
  }

  /**
   * Sends every vehicle that needs it. The server takes the last one it hears
   * as the one in use, so that goes last. If we aren't connected they go on
   * waiting, until the server next says hello back.
   */
  private sendBuilds(): void {
    if (this.buildTimer) clearTimeout(this.buildTimer);
    this.buildTimer = null;
    if (!this.greeted) return;
    const waiting = [...this.unsaved].filter(([, { sent }]) => sent === null).map(([body]) => body);
    if (waiting.length === 0) return;
    const inUse = bodyOf(this.profile.build);
    if (!waiting.includes(inUse)) this.changed(inUse);
    const { builds, startedAt } = this.profile;
    for (const body of [...waiting.filter((other) => other !== inUse), inUse]) {
      const n = ++this.lastSent;
      const build = builds[body]!;
      if (!this.connection.send({ t: 'build', build, startedAt, n })) return;
      this.onTheWay.set(n, build);
      this.unsaved.get(body)!.sent = n;
    }
  }

  private forgetUnsaved(): void {
    if (this.buildTimer) clearTimeout(this.buildTimer);
    this.buildTimer = null;
    this.unsaved.clear();
    this.onTheWay.clear();
    this.fromBefore.clear();
    this.rememberUnsaved();
  }

  /** In the browser too: this page may be gone before the Wi-Fi is back. */
  private rememberUnsaved(): void {
    writeStorage(unsavedKey(this.id), JSON.stringify(Object.fromEntries([...this.unsaved].map(([body, { was }]) => [body, was]))));
  }

  private recallUnsaved(): void {
    for (const [body, was] of readUnsaved(this.id)) {
      if (!this.profile.builds[body]) continue;
      this.unsaved.set(body, { was, sent: null });
      this.fromBefore.add(body);
      if (was) this.serverHas[body] = was;
      else delete this.serverHas[body];
    }
  }

  /** How hard to play from the next level on. */
  setDifficulty(difficulty: Difficulty): void {
    if (difficulty === this.profile.difficulty) return;
    this.difficultyWaiting = difficulty;
    this.replace({ ...this.profile, difficulty });
    this.sendWaitingDifficulty();
  }

  /** It goes on waiting until the server says it back. If this never arrives, it's sent again after the next hello. */
  private sendWaitingDifficulty(): void {
    if (this.difficultyWaiting && this.greeted) this.connection.send({ t: 'setDifficulty', difficulty: this.difficultyWaiting });
  }

  /** The weapon to work towards. Null leaves it to the game. */
  setGoal(goal: WeaponId | null): void {
    if (goal === this.profile.goal) return;
    this.goalWaiting = goal;
    this.replace({ ...this.profile, goal });
    this.sendWaitingGoal();
  }

  /** As for a difficulty. */
  private sendWaitingGoal(): void {
    if (this.goalWaiting !== undefined && this.greeted) this.connection.send({ t: 'setGoal', goal: this.goalWaiting, startedAt: this.profile.startedAt });
  }

  /** A goal picked here that the server hasn't said back: older news mustn't undo it. */
  private pickedGoal(): { goal?: WeaponId | null } {
    return this.goalWaiting === undefined ? {} : { goal: this.goalWaiting };
  }

  openChest(chestId: string): void {
    this.connection.send({ t: 'openChest', chestId, startedAt: this.profile.startedAt });
  }

  /** The server decides what's in it, and says so through `onCacheOpened`. */
  openCache(cacheId: string): void {
    const sent = this.sendOpenCache(cacheId);
    this.cachesAsked = [...this.cachesAsked.filter((asked) => asked.cacheId !== cacheId), { cacheId, sent }];
  }

  private sendOpenCache(cacheId: string): boolean {
    return this.connection.send({ t: 'openCache', cacheId, startedAt: this.profile.startedAt });
  }

  private hearCache(opened: CacheOpened): void {
    this.cachesAsked = this.cachesAsked.filter(({ cacheId }) => cacheId !== opened.cacheId);
    for (const listener of this.cacheListeners) listener(opened);
  }

  /**
   * Back after losing the connection, with caches still unanswered. One the
   * server has as open did get there, and only its answer was lost: the server
   * takes things in order, so the pieces we hadn't heard of are what those
   * held. The rest never arrived, and are asked for again, unless they were
   * never sent: those are waiting in the connection's own queue already.
   */
  private settleCaches(known: Profile): void {
    const { foundPieces, openedCaches, ammoParts } = this.profile;
    const pieces = foundPieces.filter((piece) => !known.foundPieces.includes(piece));
    const ammo = AMMO_PART_IDS.flatMap((part) => Array<AmmoPartId>(Math.max(0, (ammoParts[part] ?? 0) - (known.ammoParts[part] ?? 0))).fill(part));
    const arrived = this.cachesAsked.filter(({ cacheId, sent }) => sent && openedCaches.includes(cacheId));
    const lost = this.cachesAsked.filter((asked) => !arrived.includes(asked));
    this.cachesAsked = lost.map(({ cacheId }) => ({ cacheId, sent: true }));
    for (const { cacheId } of arrived) {
      const piece = (cacheById(cacheId)?.holds === 'pieces' && pieces.shift()) || null;
      const part = piece ? undefined : ammo.shift();
      this.hearCache({ cacheId, piece, ...(part ? { ammo: part } : {}) });
    }
    for (const { cacheId, sent } of lost) if (sent) this.sendOpenCache(cacheId);
  }

  /** Puts a weapon together. It's in `owned()` once the server says so. False if it has to wait for the connection. */
  buildWeapon(weapon: WeaponId): boolean {
    return this.connection.send({ t: 'buildWeapon', weapon, startedAt: this.profile.startedAt });
  }

  /** Two ammunition parts into a charge. False if there's no connection: it has to be asked again. */
  makeCharge(weapon: WeaponId): boolean {
    return this.connection.send({ t: 'makeCharge', weapon, startedAt: this.profile.startedAt });
  }

  /** A charge into its weapon. The server must know what was fired first. */
  reload(weapon: WeaponId): boolean {
    const ammo = this.profile.ammo[weapon];
    if (!ammo) return false;
    this.sendAmmo();
    return this.connection.send({ t: 'reload', weapon, reloads: ammo.reloads, startedAt: this.profile.startedAt });
  }

  /**
   * A weapon was fired, and this many charges are left in it. It's called for
   * every shot, so the server hears once a second, or at once when it's empty.
   */
  firedDownTo(weapon: WeaponId, left: number): void {
    const ammo = this.profile.ammo[weapon];
    if (!ammo || left >= ammo.left) return;
    this.profile = { ...this.profile, ammo: { ...this.profile.ammo, [weapon]: { ...ammo, left: Math.max(0, left) } } };
    if (left <= 0) this.sendAmmo();
    else this.ammoTimer ??= setTimeout(() => this.sendAmmo(), AMMO_EVERY_MS);
  }

  /** Whatever the server thinks is fuller than it is. If this is lost, the next one, or the next hello, says it again. */
  private sendAmmo(): void {
    if (this.ammoTimer) clearTimeout(this.ammoTimer);
    this.ammoTimer = null;
    const { ammo, startedAt } = this.profile;
    const weapons = WEAPON_IDS.flatMap((weapon): AmmoLeft[] => {
      const [mine, theirs] = [ammo[weapon], this.serverAmmo[weapon]];
      return mine && theirs && lowerAmmo({ [weapon]: theirs }, { [weapon]: mine })[weapon] === mine ? [{ weapon, ...mine }] : [];
    });
    if (weapons.length === 0) return;
    writeStorage(profileKey(this.id), JSON.stringify(this.profile));
    if (this.greeted && this.connection.send({ t: 'ammoLeft', weapons, startedAt })) this.serverAmmo = ammo;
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

/** The vehicles this browser remembers as unsaved, and what the server had. They're only ever compared, never used. */
function readUnsaved(id: ProfileId): [Body, Build | null][] {
  try {
    const raw = JSON.parse(readStorage(unsavedKey(id)) ?? '{}') as Record<string, Build | null>;
    return BODIES.filter((body) => body in raw).map((body) => [body, raw[body] ?? null]);
  } catch (error) {
    console.warn('[profile] could not read what was left unsaved:', (error as Error).message);
    return [];
  }
}
