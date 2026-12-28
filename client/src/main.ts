import './styles/base.css';
import './styles/turn-sideways.css';
import './styles/ui.css';
import './styles/start.css';
import './styles/garage.css';
import './styles/controls.css';
import './styles/debug.css';
import './styles/found.css';
import './styles/together.css';
import { FIRST_LEVEL, levelInfo, type LevelId } from '../../shared/level/levels.ts';
import { levelData } from '../../shared/level/registry.ts';
import { nextLevel } from '../../shared/rules/levels.ts';
import type { PartId } from '../../shared/parts.ts';
import type { ProfileId } from '../../shared/profile.ts';
import { normaliseRoomCode } from '../../shared/roomCode.ts';
import type { Place } from '../../shared/protocol.ts';
import { App } from './app.ts';
import { DriveScreen } from './game/driveScreen.ts';
import { GarageReady } from './game/garageReady.ts';
import { clearResume, loadResume, saveResume, type Resume } from './net/resume.ts';
import { createPixiStage } from './render/pixiStage.ts';
import { GarageScreen } from './screens/garageScreen.ts';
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

/**
 * The last checkpoint each player reached in each level on this device, so a
 * trip to the garage (say, to fit a part just found) doesn't send them back
 * to the start.
 */
const lastCheckpoint = new Map<string, number>();
const checkpointKey = (id: ProfileId, level: LevelId) => `${id}:${level}`;

/** In a game together: remember it in this tab, so a reload drops straight back in. */
function remember(app: App, id: ProfileId, place: Place): void {
  const code = app.room.code;
  const checkpoint = lastCheckpoint.get(checkpointKey(id, currentLevel)) ?? 0;
  if (code) saveResume({ profile: id, code, place, level: currentLevel, checkpoint });
}

/** After a reload: back into the game together, where we were. */
function rejoin(app: App, resume: Resume): void {
  app.choosePlayer(resume.profile);
  currentLevel = resume.level;
  lastCheckpoint.set(checkpointKey(resume.profile, resume.level), resume.checkpoint);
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
    else showGarage(app, resume.profile);
  });
  app.room.join(resume.code);
}

function showGarage(app: App, id: ProfileId, newPart?: PartId): void {
  const player = app.choosePlayer(id);
  if (!app.room.room) {
    void app.show(
      () =>
        new GarageScreen({
          ui: app.ui,
          player,
          newPart,
          onGo: () => showDrive(app),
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
    ready = new GarageReady(app.room, garage, () => showDrive(app));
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

function showDrive(app: App): void {
  const player = app.requirePlayer();
  const level = currentLevel;
  const key = checkpointKey(player.id, level);
  app.room.setReady(false, 'level', level);
  remember(app, player.id, 'level');
  const next = nextLevel(level);
  void app.show(() =>
    DriveScreen.create({
      app: app.pixi,
      ui: app.ui,
      build: player.profile.build,
      name: player.profile.name,
      colour: player.profile.colour,
      level: levelData(level),
      startCheckpoint: lastCheckpoint.get(key) ?? 0,
      onCheckpoint: (index) => {
        lastCheckpoint.set(key, index);
        remember(app, player.id, 'level');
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
          lastCheckpoint.set(key, 0);
        },
        // The level map comes next (Stage 23); until then, back to the garage.
        onContinue: () => showGarage(app, player.id),
      },
      together: app.room.room ? app.room : undefined,
      onFitNow: (part) => showGarage(app, player.id, part),
      onGarage: () => showGarage(app, player.id),
      onRestart: () => {
        // A fresh drive from the first flag. Found parts and opened chests are
        // saved on the server, so they stay; rocks come back unless the other
        // player smashed them (those are gone for both).
        lastCheckpoint.set(key, 0);
        showDrive(app);
      },
    }),
  );
}

async function boot(): Promise<void> {
  const stage = document.getElementById('stage');
  const ui = document.getElementById('ui');
  if (!stage || !ui) throw new Error('page is missing #stage or #ui');
  if (new URLSearchParams(location.search).get('gallery') === 'robots') {
    // A look at every robot's art and states; loaded only when asked for.
    const { RobotGallery } = await import('./dev/robotGallery.ts');
    await RobotGallery.create(await createPixiStage(stage), ui);
    return;
  }
  const app = new App(await createPixiStage(stage), ui);
  // Once a game together is over, a reload should start afresh.
  app.room.onChange(({ gone }) => {
    if (gone) clearResume();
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
