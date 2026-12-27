import './styles/base.css';
import './styles/turn-sideways.css';
import './styles/ui.css';
import './styles/start.css';
import './styles/garage.css';
import './styles/controls.css';
import './styles/debug.css';
import { GREEN_HILLS } from '../../shared/level/greenHills.ts';
import type { ProfileId } from '../../shared/profile.ts';
import { App } from './app.ts';
import { DriveScreen } from './game/driveScreen.ts';
import { createPixiStage } from './render/pixiStage.ts';
import { GarageScreen } from './screens/garageScreen.ts';
import { StartScreen } from './screens/startScreen.ts';
import { installDeviceShell } from './shell/deviceShell.ts';

installDeviceShell();

function showStart(app: App): void {
  void app.show(() => new StartScreen(app, { playAlone: (id: ProfileId) => showGarage(app, id) }));
}

function showGarage(app: App, id: ProfileId): void {
  const player = app.choosePlayer(id);
  void app.show(
    () =>
      new GarageScreen({
        ui: app.ui,
        player,
        onGo: () => showDrive(app),
        onBack: () => showStart(app),
      }),
  );
}

function showDrive(app: App): void {
  const player = app.requirePlayer();
  void app.show(() =>
    DriveScreen.create({
      app: app.pixi,
      ui: app.ui,
      build: player.profile.build,
      colour: player.profile.colour,
      level: GREEN_HILLS,
      onGarage: () => showGarage(app, player.id),
    }),
  );
}

async function boot(): Promise<void> {
  const stage = document.getElementById('stage');
  const ui = document.getElementById('ui');
  if (!stage || !ui) throw new Error('page is missing #stage or #ui');
  const app = new App(await createPixiStage(stage), ui);
  showStart(app);
}

boot().catch((error: unknown) => {
  console.error('[boot] the game could not start', error);
  const ui = document.getElementById('ui');
  if (ui) {
    ui.innerHTML = `<section class="boot"><h1 class="boot__title">Oops!</h1><p class="boot__line">The game didn't start. Try reloading the page.</p></section>`;
  }
});
