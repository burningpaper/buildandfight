/**
 * The app: one Pixi canvas, one HTML layer, one server connection, and
 * whichever screen is showing. Screens are swapped through `show()`, which
 * always tears the old one down first, so nothing keeps running in the background.
 */
import type { Application } from 'pixi.js';
import type { ProfileId } from '../../shared/profile.ts';
import { SoundPlayer } from './audio/soundPlayer.ts';
import { Connection } from './net/connection.ts';
import { ProfileClient } from './net/profileClient.ts';
import { RoomClient } from './net/roomClient.ts';
import { onVisibilityChange } from './shell/deviceShell.ts';

export interface Screen {
  destroy(): void;
}

export class App {
  readonly connection = new Connection();
  readonly room = new RoomClient(this.connection);
  readonly sounds = new SoundPlayer();
  player: ProfileClient | null = null;
  private screen: Screen | null = null;

  constructor(
    readonly pixi: Application,
    readonly ui: HTMLElement,
  ) {
    this.connection.start();
    this.sounds.install();
    onVisibilityChange((visible) => {
      if (visible) this.connection.wake();
    });
  }

  choosePlayer(id: ProfileId): ProfileClient {
    if (this.player?.id !== id) {
      this.player?.dispose();
      this.player = new ProfileClient(this.connection, id);
    }
    return this.player;
  }

  requirePlayer(): ProfileClient {
    if (!this.player) throw new Error('no player chosen yet');
    return this.player;
  }

  /** Swaps to a new screen. `make` builds it after the old one is gone. */
  async show(make: () => Screen | Promise<Screen>): Promise<void> {
    this.screen?.destroy();
    this.screen = null;
    this.ui.replaceChildren();
    this.pixi.canvas.hidden = true;
    try {
      this.screen = await make();
    } catch (error) {
      console.error('[app] a screen failed to open', error);
      this.ui.innerHTML = `<section class="boot"><h1 class="boot__title">Oops!</h1><p class="boot__line">Something went wrong. Try reloading the page.</p></section>`;
    }
  }
}
