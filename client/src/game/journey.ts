/**
 * The way through the game: start, garage, map, drive and back again, alone
 * or together. It knows which level is being played, how far each player has
 * got, and what to do when the level starts again for everyone.
 */
import { DIFFICULTY_WORDS, easiest, type Difficulty } from '../../../shared/difficulty.ts';
import { FIRST_LEVEL, levelInfo, type LevelId } from '../../../shared/level/levels.ts';
import { levelData } from '../../../shared/level/registry.ts';
import { BOSS_WORDS } from '../../../shared/names.ts';
import type { PrizeId } from '../../../shared/parts.ts';
import type { WeaponId } from '../../../shared/pieces.ts';
import { canMakeCharge, hasLostOne } from '../../../shared/rules/ammo.ts';
import { cantPlayLine } from '../net/cantPlay.ts';
import type { ProfileId } from '../../../shared/profile.ts';
import type { Place } from '../../../shared/protocol.ts';
import { nextLevel } from '../../../shared/rules/levels.ts';
import { LIVES } from '../../../shared/sim/exploreRun.ts';
import { MAX_HEALTH } from '../../../shared/sim/health.ts';
import type { App } from '../app.ts';
import type { ProfileClient } from '../net/profileClient.ts';
import { clearResume, saveResume, type Resume } from '../net/resume.ts';
import { GarageScreen } from '../screens/garageScreen.ts';
import { MapScreen } from '../screens/mapScreen.ts';
import { StartScreen } from '../screens/startScreen.ts';
import { TogetherScreen } from '../screens/togetherScreen.ts';
import { PartnerStrip } from '../ui/partnerStrip.ts';
import { DriveScreen, type DriveScreenOptions } from './driveScreen.ts';
import { GarageReady } from './garageReady.ts';
import { LevelProgress } from './levelProgress.ts';
import { mapView, newPick, restartReachesWinners } from './mapTogether.ts';

/** The server's word that a level starts again: who asked, and whether their lives ran out. */
export interface Restart {
  level: LevelId;
  by: ProfileId;
  name: string;
  livesGone?: boolean;
  /** The share of the boss's health still to go: running out of lives doesn't mend it. */
  bossLeft?: number;
}

const OWN_LIVES_GONE = `${LIVES} explosions! Back to the start.`;

/** How long "Sam picked Dusty Dunes!" shows before the drive starts. */
const PICK_NOTICE_MS = 1100;

/** When a level is started again, the room's new difficulty comes just before the word to start. Leave time for that. */
const DIFFICULTY_WAIT_MS = 300;

export class Journey {
  /** The level being played, or last played: Go in the garage heads back to it. */
  private currentLevel: LevelId = FIRST_LEVEL;
  /** The last level driven since the start screen: the map opens on its world. */
  private lastPlayed: LevelId | undefined;
  /** Each player's last flag and lives, so a trip to the garage (say, to fit a part just found) changes neither. */
  private readonly progress = new LevelProgress();
  /** Where this device is, in a game together. The server's word on it can be a moment behind. */
  private here: Place = 'garage';
  /** The level on screen has been won, and its card is up. */
  private won = false;
  /** What the drive on screen was started with. */
  private driving: { difficulty: Difficulty } | null = null;
  private difficultyTimer: ReturnType<typeof setTimeout> | null = null;
  /** Why the next drive starts from the first flag, for someone who wasn't there to see. */
  private sentBack: { level: LevelId; why: string } | null = null;

  /** How the boss fight on screen stands, for when they leave it. */
  private bossFight: { bossLeft: number; health: number } | null = null;

  /** The start screen is showing. */
  private atStart = false;
  /** Stops waiting to get back into a game after a reload. */
  private stopRejoining = () => {};

  constructor(
    private readonly app: App,
    /** A game code from a scanned QR link (?join=KQXF), used once. */
    private linkCode?: string,
  ) {
    // Once a game together is over, a reload should start afresh.
    app.room.onChange(({ gone }) => {
      if (gone) clearResume();
      this.checkDifficulty();
    });
    app.room.onRestart((restart) => this.levelRestarted(restart));
    app.onStartedOver = (id) => this.startedOver(id);
    // The start screen says so itself.
    app.onCantPlay = (name, reason) => {
      if (!this.atStart) this.showStart(cantPlayLine(name, reason));
    };
  }

  // ---------------------------------------------------------------- the screens

  private show(make: Parameters<App['show']>[0]): void {
    this.atStart = false;
    void this.app.show(make);
  }

  showStart(notice?: string): void {
    const { app } = this;
    this.stopRejoining();
    app.room.leave();
    app.leavePlayer();
    clearResume();
    this.show(
      () =>
        new StartScreen(app, {
          playAlone: (id) => this.showGarage(id),
          playTogether: (id) => this.showTogether(id),
          joinCode: this.linkCode,
          notice,
        }),
    );
    this.atStart = true;
  }

  /** After a reload: back into the game together, where we were. */
  rejoin(resume: Resume): void {
    const { app } = this;
    app.choosePlayer(resume.profile);
    this.currentLevel = resume.level;
    // Reloading on the last wreck doesn't win a life back.
    if (resume.lives > 0) this.progress.change(resume.profile, resume.level, { checkpoint: resume.checkpoint, lives: resume.lives });
    this.show(() => {
      const root = document.createElement('section');
      root.className = 'boot';
      root.innerHTML = `<h1 class="boot__title">Welcome back!</h1><p class="boot__line" role="status">Getting back into your game…</p>`;
      app.ui.appendChild(root);
      return { destroy: () => root.remove() };
    });
    const giveUp = setTimeout(() => {
      console.warn('[resume] no answer from the server; starting afresh');
      this.showStart();
    }, 10_000);
    const stopListening = app.room.onChange(({ room }) => {
      this.stopRejoining();
      if (!room) this.showStart();
      else if (resume.place === 'level') this.showDrive();
      else if (resume.place === 'map') this.showMap(resume.profile);
      else this.showGarage(resume.profile);
    });
    this.stopRejoining = () => {
      stopListening();
      clearTimeout(giveUp);
    };
    app.room.join(resume.code);
  }

  private showTogether(id: ProfileId): void {
    const { app } = this;
    app.choosePlayer(id);
    const joinCode = this.linkCode;
    if (joinCode) {
      // Used up: going back to start shouldn't offer to join that game again.
      this.linkCode = undefined;
      history.replaceState(null, '', location.pathname);
    }
    this.show(
      () =>
        new TogetherScreen(app, {
          joinCode,
          onTogether: () => this.showGarage(id),
          onBack: () => this.showStart(),
        }),
    );
  }

  /** The garage, with a part to fit marked New!, or straight at the workbench with a weapon to build. */
  private showGarage(id: ProfileId, { newPart, workbench }: { newPart?: PrizeId; workbench?: WeaponId } = {}): void {
    const { app } = this;
    const player = app.choosePlayer(id);
    // Back here before they could be told what the boss gave them: it's marked New!.
    const prize = player.takeUntoldPrize();
    newPart ??= prize ?? undefined;
    if (!app.room.room) {
      this.show(
        () =>
          new GarageScreen({
            ui: app.ui,
            sounds: app.sounds,
            player,
            newPart,
            workbench,
            onGo: () => this.showMap(id),
            onBack: () => this.showStart(),
          }),
      );
      return;
    }
    // Together: the friends' vehicles in a strip, and Go readies up.
    this.remember(id, 'garage');
    this.show(() => {
      const strip = new PartnerStrip(app.room, () => player.owned());
      let ready: GarageReady | null = null;
      const garage = new GarageScreen({
        ui: app.ui,
        sounds: app.sounds,
        player,
        newPart,
        workbench,
        partnerStrip: strip.element,
        onGo: () => ready?.tapGo(),
        onBuildChanged: () => ready?.buildChanged(),
        onBack: () => this.showStart(),
      });
      ready = new GarageReady(app.room, garage, () => this.showMap(id));
      const stopRedraw = player.onChange(() => strip.render());
      return {
        destroy() {
          stopRedraw();
          ready.destroy();
          strip.destroy();
          garage.destroy();
        },
      };
    });
  }

  private showMap(id: ProfileId): void {
    const { app } = this;
    const { room } = app;
    const player = app.choosePlayer(id);
    const go = (level: LevelId) => {
      this.currentLevel = level;
      this.showDrive();
    };
    if (!room.room) {
      this.show(() => {
        const view = () => mapView(player.profile.finishedLevels, [], player.profile.difficulty, player.profile.openedCaches);
        const map = new MapScreen({
          ui: app.ui,
          sounds: app.sounds,
          view: view(),
          from: this.lastPlayed,
          onPick: go,
          onDifficulty: (difficulty) => player.setDifficulty(difficulty),
          onGarage: () => this.showGarage(id),
        });
        const stopProfile = player.onChange(() => map.update(view()));
        return {
          destroy() {
            stopProfile();
            map.destroy();
          },
        };
      });
      return;
    }
    // Together: a tap asks the room, and the room's answer takes everyone on the map.
    room.setReady(false, 'map');
    this.remember(id, 'map');
    this.show(() => {
      const seen = room.room?.pick?.n ?? 0;
      const view = () => mapView(player.profile.finishedLevels, room.partners(), player.profile.difficulty, player.profile.openedCaches);
      let leaving: ReturnType<typeof setTimeout> | null = null;
      const map = new MapScreen({
        ui: app.ui,
        sounds: app.sounds,
        view: view(),
          from: this.lastPlayed,
        // The room may have closed while we looked at the map: then there's nobody to ask.
        onPick: (level) => (room.room ? room.pickLevel(level) : go(level)),
        onDifficulty: (difficulty) => player.setDifficulty(difficulty),
        onGarage: () => this.showGarage(id),
      });
      const refresh = () => map.update(view());
      const stopRoom = room.onChange(({ room: state }) => {
        refresh();
        const pick = newPick(state?.pick ?? null, seen);
        if (!pick || leaving) return;
        const name = pick.by === id ? 'You' : (room.partners().find((friend) => friend.profile === pick.by)?.name ?? 'Your friend');
        map.say(`${name} picked ${levelInfo(pick.level).name}!`);
        leaving = setTimeout(() => go(pick.level), PICK_NOTICE_MS);
      });
      const stopProfile = player.onChange(refresh);
      return {
        destroy() {
          if (leaving) clearTimeout(leaving);
          stopRoom();
          stopProfile();
          map.destroy();
        },
      };
    });
  }

  /** From the last flag. A boss is as hurt as he was left, and so is the vehicle that left him. */
  private showDrive(notice?: string): void {
    const { app } = this;
    const player = app.requirePlayer();
    const level = this.currentLevel;
    const { bossLeft, health } = this.progress.of(player.id, level);
    this.lastPlayed = level;
    this.won = false;
    this.bossFight = null;
    const why = this.sentBack?.level === level ? this.sentBack.why : undefined;
    this.sentBack = null;
    const difficulty = this.difficultyOf(level);
    this.driving = { difficulty };
    const options = { ...this.driveOptions(player, level, notice ?? why ?? this.stillHurt(level, bossLeft)), bossLeft, health, difficulty };
    app.room.setReady(false, 'level', level);
    this.remember(player.id, 'level');
    this.show((wanted) => DriveScreen.create(options, wanted));
  }

  // ---------------------------------------------------------------- how hard it is

  /** Alone, the player's own. Together, what the level is already being played at, or else the easiest player's. */
  private difficultyOf(level: LevelId): Difficulty {
    const mine = this.app.requirePlayer().profile.difficulty;
    const { room } = this.app;
    return room.room?.difficulties[level] ?? easiest([mine, ...room.partners().map((friend) => friend.difficulty)]);
  }

  /** The room says this level is played at something other than what's on screen: two of us set off at once, or the connection dropped. */
  private get atWrongDifficulty(): boolean {
    if (this.here !== 'level' || this.won || !this.driving) return false;
    const played = this.app.room.room?.difficulties[this.currentLevel];
    return played !== undefined && played !== this.driving.difficulty;
  }

  /** Puts a wrong difficulty right, from the last flag, unless the level is just about to start again anyway. */
  private checkDifficulty(): void {
    if (this.difficultyTimer || !this.atWrongDifficulty) return;
    this.difficultyTimer = setTimeout(() => {
      this.difficultyTimer = null;
      if (!this.atWrongDifficulty) return;
      this.showDrive(`Playing on ${DIFFICULTY_WORDS[this.difficultyOf(this.currentLevel)].name} now`);
    }, DIFFICULTY_WAIT_MS);
  }

  /** Everything a drive needs to know, and what happens when it's left, lost or won. */
  private driveOptions(player: ProfileClient, level: LevelId, notice?: string): Omit<DriveScreenOptions, 'difficulty'> {
    const { app, progress } = this;
    const { checkpoint, lives } = progress.of(player.id, level);
    const next = nextLevel(level);
    const leave = (go: () => void) => () => {
      this.payUp(level);
      this.leaveBoss(level);
      go();
    };
    return {
      app: app.pixi,
      ui: app.ui,
      sounds: app.sounds,
      build: player.profile.build,
      name: player.profile.name,
      colour: player.colour,
      level: levelData(level),
      startCheckpoint: checkpoint,
      onCheckpoint: (index) => {
        progress.change(player.id, level, { checkpoint: index });
        this.remember(player.id, 'level');
      },
      lives: {
        left: lives,
        onLost: (left, bossLeft) => {
          if (bossLeft !== undefined) this.bossFight = { bossLeft, health: MAX_HEALTH };
          progress.change(player.id, level, { lives: left });
          this.remember(player.id, 'level');
        },
        onGone: (bossLeft) => {
          // Together, the server sends us all back.
          if (!app.room.restartLevel(level, true, bossLeft)) this.restartDrive(level, OWN_LIVES_GONE, bossLeft);
        },
      },
      chests: {
        opened: player.profile.openedChests,
        open: (chestId) => player.openChest(chestId),
        onOpened: (listener) => player.onChestOpened(listener),
      },
      caches: {
        opened: player.profile.openedCaches,
        open: (cacheId) => player.openCache(cacheId),
        onOpened: (listener) => player.onCacheOpened(listener),
        pieces: () => player.profile.foundPieces,
        canMakeCharge: (weapon) => canMakeCharge(player.profile, weapon),
        onBuildNow: (weapon) => leave(() => this.showGarage(player.id, { workbench: weapon }))(),
      },
      finish: {
        next: next ? levelInfo(next) : null,
        onFinished: () => {
          // Saved on the server; next time, the level starts from its first flag.
          player.finishLevel(level);
          progress.startAfresh(player.id, level);
          this.won = true;
        },
        onContinue: () => this.showMap(player.id),
      },
      ammo: {
        ammo: player.profile.ammo,
        hasLostOne: hasLostOne(player.profile),
        onFired: (weapon, left) => player.firedDownTo(weapon, left),
      },
      onBossFight: (bossLeft, health) => (this.bossFight = { bossLeft, health }),
      onFight: (record) => player.recordFight(record),
      together: app.room.room ? app.room : undefined,
      takeUntoldPrize: () => player.takeUntoldPrize(),
      onFitNow: (part) => leave(() => this.showGarage(player.id, { newPart: part }))(),
      onGarage: leave(() => this.showGarage(player.id)),
      onMap: leave(() => this.showMap(player.id)),
      onRestart: () => {
        // Found parts and opened chests are saved on the server, so they stay.
        // Together, the server tells us all to start again, me included.
        if (!app.room.restartLevel(level)) this.restartDrive(level);
      },
      notice,
    };
  }

  // ---------------------------------------------------------------- starting again

  /** This device's player has a new save: no flags, no lives lost, and whatever is on screen is from the old game. */
  private startedOver(id: ProfileId): void {
    this.progress.forget(id);
    this.sentBack = null;
    this.currentLevel = FIRST_LEVEL;
    this.lastPlayed = undefined;
    clearResume();
    if (!this.atStart) this.showStart(`${this.app.requirePlayer().profile.name}'s game was started again.`);
  }

  /** The server says a level starts again, for whoever is in it. */
  private levelRestarted({ level, by, name, livesGone, bossLeft }: Restart): void {
    const me = this.app.room.me();
    const mine = by === me?.profile;
    if (livesGone) {
      // If it was me and I've already left, that's settled.
      if (!mine || this.here === 'level') this.sendBack(level, mine ? OWN_LIVES_GONE : `${name} exploded ${LIVES} times! Back to the start.`, bossLeft);
      return;
    }
    if (me?.place !== 'level' || me.level !== level || level !== this.currentLevel) return;
    if (this.won && !restartReachesWinners(level, mine)) {
      this.showMap(me.profile);
      return;
    }
    this.restartDrive(level, mine ? undefined : `${name} started the level again`);
  }

  /** A fresh drive from the first flag. The boss is whole again, unless an earlier go at it still counts. */
  private restartDrive(level: LevelId, notice?: string, bossLeft = 1): void {
    const { id } = this.app.requirePlayer();
    this.progress.startAfresh(id, level);
    this.progress.change(id, level, { bossLeft });
    const stillHurt = this.stillHurt(level, bossLeft);
    this.showDrive(notice && stillHurt ? `${notice} ${stillHurt}` : notice);
  }

  /** What to say of a boss who has been hurt before. */
  private stillHurt(level: LevelId, bossLeft: number): string | undefined {
    const { boss } = levelData(level);
    return boss && bossLeft < 1 ? BOSS_WORDS[boss.kind].stillHurt : undefined;
  }

  /** Off to the garage in the middle of a boss fight: it waits as it stands. */
  private leaveBoss(level: LevelId): void {
    if (!this.bossFight || this.won) return;
    this.progress.change(this.app.requirePlayer().id, level, this.bossFight);
  }

  /** Someone's lives ran out, so everyone goes back to the start, wherever they are. */
  private sendBack(level: LevelId, why: string, bossLeft?: number): void {
    const drivingIt = this.here === 'level' && level === this.currentLevel;
    if (drivingIt && !this.won) {
      this.restartDrive(level, why, bossLeft);
      return;
    }
    const { id } = this.app.requirePlayer();
    this.progress.startAfresh(id, level);
    if (bossLeft !== undefined) this.progress.change(id, level, { bossLeft });
    // Already won it: off to the map, and leave them to it.
    if (drivingIt) return this.showMap(id);
    if (this.here !== 'level') this.sentBack = { level, why };
    this.remember(id, this.here);
  }

  /** Leaving with no lives left: the level still starts again, for the others too. */
  private payUp(level: LevelId): void {
    const { id } = this.app.requirePlayer();
    if (this.progress.of(id, level).lives > 0) return;
    this.progress.startAfresh(id, level);
    this.app.room.restartLevel(level, true, this.bossFight?.bossLeft);
  }

  /** In a game together: remember it in this tab, so a reload drops straight back in. */
  private remember(id: ProfileId, place: Place): void {
    this.here = place;
    const { code } = this.app.room;
    if (code) saveResume({ profile: id, code, place, level: this.currentLevel, ...this.progress.of(id, this.currentLevel) });
  }
}
