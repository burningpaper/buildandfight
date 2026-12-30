import './styles/base.css';
import './styles/turn-sideways.css';
import './styles/ui.css';
import './styles/start.css';
import './styles/garage.css';
import './styles/controls.css';
import './styles/debug.css';
import './styles/found.css';
import './styles/boss-win.css';
import './styles/together.css';
import './styles/map.css';
import { FIRST_LEVEL, levelInfo, type LevelId } from '../../shared/level/levels.ts';
import { levelData } from '../../shared/level/registry.ts';
import { nextLevel } from '../../shared/rules/levels.ts';
import type { PrizeId } from '../../shared/parts.ts';
import type { ProfileId } from '../../shared/profile.ts';
import { normaliseRoomCode } from '../../shared/roomCode.ts';
import type { Place } from '../../shared/protocol.ts';
import { LIVES } from '../../shared/sim/exploreRun.ts';
import { App } from './app.ts';
import { DriveScreen } from './game/driveScreen.ts';
import { LevelProgress } from './game/levelProgress.ts';
import { GarageReady } from './game/garageReady.ts';
import { mapView, newPick, restartReachesWinners } from './game/mapTogether.ts';
import { clearResume, loadResume, saveResume, type Resume } from './net/resume.ts';
import { createPixiStage } from './render/pixiStage.ts';
import { GarageScreen } from './screens/garageScreen.ts';
import { MapScreen } from './screens/mapScreen.ts';
import { StartScreen } from './screens/startScreen.ts';
import { TogetherScreen } from './screens/togetherScreen.ts';
import { PartnerStrip } from './ui/partnerStrip.ts';
import { installDeviceShell } from './shell/deviceShell.ts';

installDeviceShell();

/** A game code from a scanned QR link (?join=KQXF), used once. */
let linkCode: string | undefined = readLinkCode();

function readLinkCode(): string | undefined {
  const typed = new URLSearchParams(location.search).get('join');
  return (typed && normaliseRoomCode(typed)) ?? undefined;
}

function showStart(app: App): void {
  app.room.leave();
  clearResume();
  void app.show(
    () =>
      new StartScreen(app, {
        playAlone: (id) => showGarage(app, id),
        playTogether: (id) => showTogether(app, id),
        joinCode: linkCode,
      }),
  );
}

function showTogether(app: App, id: ProfileId): void {
  app.choosePlayer(id);
  const joinCode = linkCode;
  if (linkCode) {
    // Used up: going back to start shouldn't offer to join that game again.
    linkCode = undefined;
    history.replaceState(null, '', location.pathname);
  }
  void app.show(
    () =>
      new TogetherScreen(app, {
        joinCode,
        onTogether: () => showGarage(app, id),
        onBack: () => showStart(app),
      }),
  );
}

/** The level being played, or last played: Go in the garage heads back to it. */
let currentLevel: LevelId = FIRST_LEVEL;

/** Each player's last flag and lives, so a trip to the garage (say, to fit a part just found) changes neither. */
const progress = new LevelProgress();
/** Where this device is, in a game together. The server's word on it can be a moment behind. */
let here: Place = 'garage';
/** The level on screen has been won, and its card is up. */
let won = false;
/** Why the next drive starts from the first flag, for someone who wasn't there to see. */
let sentBack: { level: LevelId; why: string } | null = null;

/** In a game together: remember it in this tab, so a reload drops straight back in. */
function remember(app: App, id: ProfileId, place: Place): void {
  here = place;
  const code = app.room.code;
  if (code) saveResume({ profile: id, code, place, level: currentLevel, ...progress.of(id, currentLevel) });
}

/** After a reload: back into the game together, where we were. */
function rejoin(app: App, resume: Resume): void {
  app.choosePlayer(resume.profile);
  currentLevel = resume.level;
  // Reloading on the last wreck doesn't win a life back.
  if (resume.lives > 0) progress.change(resume.profile, resume.level, { checkpoint: resume.checkpoint, lives: resume.lives });
  void app.show(() => {
    const root = document.createElement('section');
    root.className = 'boot';
    root.innerHTML = `<h1 class="boot__title">Welcome back!</h1><p class="boot__line" role="status">Getting back into your game…</p>`;
    app.ui.appendChild(root);
    return { destroy: () => root.remove() };
  });
  const giveUp = setTimeout(() => {
    stop();
    console.warn('[resume] no answer from the server; starting afresh');
    showStart(app);
  }, 10_000);
  const stop = app.room.onChange(({ room }) => {
    stop();
    clearTimeout(giveUp);
    if (!room) showStart(app);
    else if (resume.place === 'level') showDrive(app);
    else if (resume.place === 'map') showMap(app, resume.profile);
    else showGarage(app, resume.profile);
  });
  app.room.join(resume.code);
}

function showGarage(app: App, id: ProfileId, newPart?: PrizeId): void {
  const player = app.choosePlayer(id);
  if (!app.room.room) {
    void app.show(
      () =>
        new GarageScreen({
          ui: app.ui,
          player,
          newPart,
          onGo: () => showMap(app, id),
          onBack: () => showStart(app),
        }),
    );
    return;
  }
  // Two players: the other one's vehicle in a strip, and Go readies up.
  remember(app, id, 'garage');
  void app.show(() => {
    const strip = new PartnerStrip(app.room, () => player.owned());
    let ready: GarageReady | null = null;
    const garage = new GarageScreen({
      ui: app.ui,
      player,
      newPart,
      partnerStrip: strip.element,
      onGo: () => ready?.tapGo(),
      onBuildChanged: () => ready?.buildChanged(),
      onBack: () => showStart(app),
    });
    ready = new GarageReady(app.room, garage, () => showMap(app, id));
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

const OWN_LIVES_GONE = `${LIVES} explosions! Back to the start.`;

/** How long "Sam picked Dusty Dunes!" shows before the drive starts. */
const PICK_NOTICE_MS = 1100;

function showMap(app: App, id: ProfileId): void {
  const player = app.choosePlayer(id);
  const room = app.room;
  const go = (level: LevelId) => {
    currentLevel = level;
    showDrive(app);
  };
  if (!room.room) {
    void app.show(
      () =>
        new MapScreen({
          ui: app.ui,
          view: mapView(player.profile.finishedLevels, null),
          onPick: go,
          onGarage: () => showGarage(app, id),
        }),
    );
    return;
  }
  // Together: a tap asks the room, and the room's answer takes everyone on the map.
  room.setReady(false, 'map');
  remember(app, id, 'map');
  void app.show(() => {
    const seen = room.room?.pick?.n ?? 0;
    let leaving: ReturnType<typeof setTimeout> | null = null;
    const map = new MapScreen({
      ui: app.ui,
      view: mapView(player.profile.finishedLevels, room.partner()),
      // The room may have closed while we looked at the map: then there's nobody to ask.
      onPick: (level) => (room.room ? room.pickLevel(level) : go(level)),
      onGarage: () => showGarage(app, id),
    });
    const refresh = () => map.update(mapView(player.profile.finishedLevels, room.partner()));
    const stopRoom = room.onChange(({ room: state }) => {
      refresh();
      const pick = newPick(state?.pick ?? null, seen);
      if (!pick || leaving) return;
      const name = pick.by === id ? 'You' : (room.partner()?.name ?? 'Your friend');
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

/** Someone started the level again: a fresh drive from the first flag. */
function restartDrive(app: App, level: LevelId, notice?: string): void {
  progress.startAfresh(app.requirePlayer().id, level);
  showDrive(app, notice);
}

/** Someone's lives ran out, so everyone goes back to the start, wherever they are. */
function sendBack(app: App, level: LevelId, why: string): void {
  if (here === 'level' && level === currentLevel && !won) {
    restartDrive(app, level, why);
    return;
  }
  const { id } = app.requirePlayer();
  progress.startAfresh(id, level);
  // Already won it: off to the map, and leave them to it.
  if (here === 'level' && level === currentLevel) return showMap(app, id);
  if (here !== 'level') sentBack = { level, why };
  remember(app, id, here);
}

/** Leaving with no lives left: the level still starts again, for the other player too. */
function payUp(app: App, level: LevelId): void {
  const { id } = app.requirePlayer();
  if (progress.of(id, level).lives > 0) return;
  progress.startAfresh(id, level);
  app.room.restartLevel(level, true);
}

function showDrive(app: App, notice?: string): void {
  const player = app.requirePlayer();
  const level = currentLevel;
  won = false;
  const why = sentBack?.level === level ? sentBack.why : undefined;
  sentBack = null;
  const leave = (go: () => void) => () => {
    payUp(app, level);
    go();
  };
  const { checkpoint, lives } = progress.of(player.id, level);
  app.room.setReady(false, 'level', level);
  remember(app, player.id, 'level');
  const next = nextLevel(level);
  void app.show((wanted) =>
    DriveScreen.create({
      app: app.pixi,
      ui: app.ui,
      sounds: app.sounds,
      build: player.profile.build,
      name: player.profile.name,
      colour: player.profile.colour,
      level: levelData(level),
      startCheckpoint: checkpoint,
      onCheckpoint: (index) => {
        progress.change(player.id, level, { checkpoint: index });
        remember(app, player.id, 'level');
      },
      lives: {
        left: lives,
        onLost: (left) => {
          progress.change(player.id, level, { lives: left });
          remember(app, player.id, 'level');
        },
        onGone: () => {
          // Together, the server sends us both back.
          if (!app.room.restartLevel(level, true)) restartDrive(app, level, OWN_LIVES_GONE);
        },
      },
      chests: {
        opened: player.profile.openedChests,
        open: (chestId) => player.openChest(chestId),
        onOpened: (listener) => player.onChestOpened(listener),
      },
      finish: {
        next: next ? levelInfo(next) : null,
        onFinished: () => {
          // Saved on the server; next time, the level starts from its first flag.
          player.finishLevel(level);
          progress.startAfresh(player.id, level);
          won = true;
        },
        onContinue: () => showMap(app, player.id),
      },
      onFight: (record) => player.recordFight(record),
      together: app.room.room ? app.room : undefined,
      onFitNow: (part) => leave(() => showGarage(app, player.id, part))(),
      onGarage: leave(() => showGarage(app, player.id)),
      onMap: leave(() => showMap(app, player.id)),
      onRestart: () => {
        // Found parts and opened chests are saved on the server, so they stay.
        // Together, the server tells us both to start again, me included.
        if (!app.room.restartLevel(level)) restartDrive(app, level);
      },
      notice: notice ?? why,
    }, wanted),
  );
}

async function boot(): Promise<void> {
  const stage = document.getElementById('stage');
  const ui = document.getElementById('ui');
  if (!stage || !ui) throw new Error('page is missing #stage or #ui');
  if (new URLSearchParams(location.search).get('gallery') === 'boss') {
    const { showBossGallery } = await import('./dev/bossGallery.ts');
    await showBossGallery(await createPixiStage(stage), ui);
    return;
  }
  if (new URLSearchParams(location.search).get('gallery') === 'robots') {
    // A look at every robot's art and states; loaded only when asked for.
    const { RobotGallery } = await import('./dev/robotGallery.ts');
    await RobotGallery.create(await createPixiStage(stage), ui);
    return;
  }
  if (new URLSearchParams(location.search).get('gallery') === 'sounds') {
    const [{ showSoundGallery }, { SoundPlayer }] = await Promise.all([import('./dev/soundGallery.ts'), import('./audio/soundPlayer.ts')]);
    const sounds = new SoundPlayer();
    sounds.install();
    showSoundGallery(ui, sounds);
    return;
  }
  const app = new App(await createPixiStage(stage), ui);
  // Once a game together is over, a reload should start afresh.
  app.room.onChange(({ gone }) => {
    if (gone) clearResume();
  });
  app.room.onRestart(({ level, by, name, livesGone }) => {
    const me = app.room.me();
    if (livesGone) {
      // If it was me and I've already left, that's settled.
      if (by !== me?.profile || here === 'level') sendBack(app, level, by === me?.profile ? OWN_LIVES_GONE : `${name} exploded ${LIVES} times! Back to the start.`);
      return;
    }
    if (me?.place !== 'level' || me.level !== level || level !== currentLevel) return;
    if (won && !restartReachesWinners(level, by === me.profile)) {
      showMap(app, me.profile);
      return;
    }
    restartDrive(app, level, by === me.profile ? undefined : `${name} started the level again`);
  });
  const resume = loadResume();
  if (resume) rejoin(app, resume);
  else showStart(app);
}

boot().catch((error: unknown) => {
  console.error('[boot] the game could not start', error);
  const ui = document.getElementById('ui');
  if (ui) {
    ui.innerHTML = `<section class="boot"><h1 class="boot__title">Oops!</h1><p class="boot__line">The game didn't start. Try reloading the page.</p></section>`;
  }
});
