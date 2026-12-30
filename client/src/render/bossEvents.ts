/** What the screen does with each thing a boss does: bursts, thuds and shakes. */
import type { ExploreEvent } from '../../../shared/sim/exploreRun.ts';
import type { BossFall } from './bossFall.ts';
import type { BossView } from './bossView.ts';
import type { ExplosionView } from './explosionView.ts';

interface Screen {
  readonly view: Pick<BossView, 'hit' | 'shieldBroke' | 'lumpLanded' | 'thud'>;
  readonly fall: Pick<BossFall, 'start'>;
  readonly explosion: Pick<ExplosionView, 'shakeScreen'>;
}

export function showBossEvent(event: ExploreEvent, { view, fall, explosion }: Screen): void {
  switch (event.type) {
    case 'bossHurt':
      return view.hit(event.part);
    case 'shieldBroke':
      view.shieldBroke(event.x, event.y);
      return explosion.shakeScreen(0.15);
    case 'bossStomped':
      view.thud(event.x);
      return explosion.shakeScreen(0.3);
    case 'bossLanded':
      view.thud(event.x);
      return explosion.shakeScreen(0.4);
    case 'bossCrashed':
      view.thud(event.x, 2);
      return explosion.shakeScreen(0.45);
    case 'bossSnapped':
      view.thud(event.x);
      return explosion.shakeScreen(0.2);
    case 'bossFlamed':
      return explosion.shakeScreen(0.3);
    case 'lumpLanded':
      return view.lumpLanded(event.x, event.y);
    case 'bossDefeated':
      return fall.start(event.x);
  }
}
