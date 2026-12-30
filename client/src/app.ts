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
  /** Told when this device's player has started the whole game again, here or on another device. */
  onStartedOver: (id: ProfileId) => void = () => {};
  /** Told when the server won't have this device's player: they're on another device, or deleted. */
  onCantPlay: (name: string, reason: 'busy' | 'gone') => void = () => {};
  private screen: Screen | null = null;
  /** Counts the screens asked for, so one that loads slowly can tell it's been overtaken. */
  private asked = 0;

  constructor(
    readonly pixi: Application,
    readonly ui: HTMLElement,
  ) {
    this.connection.start();
    this.sounds.install();
    this.room.onChange(() => this.player?.sitDown(this.room.me()?.colour ?? null));
    this.connection.on('cantPlay', ({ profile, name, reason }) => {
      if (profile === this.player?.id) this.onCantPlay(name, reason);
    });
    onVisibilityChange((visible) => {
      if (visible) this.connection.wake();
      else this.connection.hidden();
    });
  }

  choosePlayer(id: ProfileId): ProfileClient {
    if (this.player?.id !== id) {
      this.player?.dispose();
      this.player = new ProfileClient(this.connection, id, () => this.onStartedOver(id));
    }
    return this.player;
  }

  /** Nobody is playing here now, so somebody else may play them. */
  leavePlayer(): void {
    if (!this.player) return;
    this.player.dispose();
    this.player = null;
    this.connection.send({ t: 'goodbye' });
  }

  requirePlayer(): ProfileClient {
    if (!this.player) throw new Error('no player chosen yet');
    return this.player;
  }

  /**
   * Swaps to a new screen. `make` builds it after the old one is gone. One
   * that has to load first asks `wanted` before it builds anything: another
   * screen may have been asked for meanwhile, and only the newest may stay.
   */
  async show(make: (wanted: () => boolean) => Screen | Promise<Screen | null>): Promise<void> {
    const turn = ++this.asked;
    const wanted = () => turn === this.asked;
    this.screen?.destroy();
    this.screen = null;
    this.ui.replaceChildren();
    // Only a drive draws on the canvas, and it starts the ticker again itself.
    this.pixi.canvas.hidden = true;
    this.pixi.ticker.stop();
    try {
      const screen = await make(wanted);
      if (wanted()) this.screen = screen;
      else screen?.destroy();
    } catch (error) {
      if (!wanted()) {
        console.warn('[app] a screen nobody was waiting for any more failed to open', error);
        return;
      }
      console.error('[app] a screen failed to open', error);
      this.ui.innerHTML = `<section class="boot"><h1 class="boot__title">Oops!</h1><p class="boot__line">Something went wrong. Try reloading the page.</p></section>`;
    }
  }
}
