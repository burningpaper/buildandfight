import './styles/tokens.css';
import './styles/base.css';
import './styles/turn-sideways.css';
import './styles/ui.css';
import './styles/start.css';
import './styles/garage.css';
import './styles/workbench.css';
import './styles/ammo.css';
import './styles/ammo-page.css';
import './styles/ammo-show.css';
import './styles/ammo-small.css';
import './styles/controls.css';
import './styles/debug.css';
import './styles/found.css';
import './styles/boss-win.css';
import './styles/together.css';
import './styles/map.css';
import './styles/strengths.css';
import './styles/difficulty.css';
import { normaliseRoomCode } from '../../shared/roomCode.ts';
import type { BossKind } from '../../shared/sim/boss/index.ts';
import { App } from './app.ts';
import { Journey } from './game/journey.ts';
import { loadResume } from './net/resume.ts';
import { createPixiStage } from './render/pixiStage.ts';
import { installDeviceShell } from './shell/deviceShell.ts';

installDeviceShell();

/** The game code from a scanned QR link (?join=KQXF). */
function readLinkCode(): string | undefined {
  const typed = new URLSearchParams(location.search).get('join');
  return (typed && normaliseRoomCode(typed)) ?? undefined;
}

/** `/?gallery=...` for each boss. */
const BOSS_GALLERIES: Readonly<Record<string, BossKind | undefined>> = { boss: 'clankosaurus', grudge: 'big-grudge' };

async function boot(): Promise<void> {
  const stage = document.getElementById('stage');
  const ui = document.getElementById('ui');
  if (!stage || !ui) throw new Error('page is missing #stage or #ui');
  const boss = BOSS_GALLERIES[new URLSearchParams(location.search).get('gallery') ?? ''];
  if (boss) {
    const { showBossGallery } = await import('./dev/bossGallery.ts');
    await showBossGallery(await createPixiStage(stage), ui, boss);
    return;
  }
  if (new URLSearchParams(location.search).get('gallery') === 'robots') {
    // A look at every robot's art and states; loaded only when asked for.
    const { RobotGallery } = await import('./dev/robotGallery.ts');
    await RobotGallery.create(await createPixiStage(stage), ui);
    return;
  }
  if (new URLSearchParams(location.search).get('gallery') === 'weapons') {
    const { showWeaponGallery } = await import('./dev/weaponGallery.ts');
    await showWeaponGallery(await createPixiStage(stage), ui);
    return;
  }
  if (new URLSearchParams(location.search).get('gallery') === 'sounds') {
    const [{ showSoundGallery }, { SoundPlayer }] = await Promise.all([import('./dev/soundGallery.ts'), import('./audio/soundPlayer.ts')]);
    const sounds = new SoundPlayer();
    sounds.install();
    showSoundGallery(ui, sounds);
    return;
  }
  const journey = new Journey(new App(await createPixiStage(stage), ui), readLinkCode());
  const resume = loadResume();
  if (resume) journey.rejoin(resume);
  else journey.showStart();
}

boot().catch((error: unknown) => {
  console.error('[boot] the game could not start', error);
  const ui = document.getElementById('ui');
  if (ui) {
    ui.innerHTML = `<section class="boot"><h1 class="boot__title">Oops!</h1><p class="boot__line">The game didn't start. Try reloading the page.</p></section>`;
  }
});
