/**
 * The other player's car in my world. It is only ever drawn, never
 * simulated: their own device runs its physics (spec §9), and we show where
 * it says the car is, smoothed by RemoteTrack. It doesn't bump into my car.
 *
 * It looks like their build in their paint, and is redrawn once, when they
 * come back from the garage. Drawing every change as they build would make
 * this player's game stutter.
 */
import { prefersReducedMotion } from '../shell/deviceShell.ts';
import { Container } from 'pixi.js';
import type { Build } from '../../../shared/build.ts';
import { paintColours } from '../../../shared/paint.ts';
import type { LevelId } from '../../../shared/level/levels.ts';
import type { RoomClient } from '../net/roomClient.ts';
import type { Camera } from '../render/camera.ts';
import { airBubbleFor, type AirBubble } from '../render/airBubble.ts';
import { partTextures } from '../render/textures.ts';
import { VehicleView } from '../render/vehicleView.ts';
import { PartnerArrow } from '../ui/partnerArrow.ts';
import { RemoteTrack } from './remoteTrack.ts';

export class PartnerCar {
  readonly root = new Container();
  readonly arrow = new PartnerArrow();
  private view: VehicleView | null = null;
  /** Under water, their car rides in one too. */
  private bubble: AirBubble | null = null;
  private drawnLook = '';
  private readonly track = new RemoteTrack();
  private readonly stops: (() => void)[];
  private destroyed = false;

  constructor(
    private readonly room: RoomClient,
    private readonly level: LevelId,
  ) {
    this.root.visible = false;
    this.stops = [
      room.onMove((_from, state) => {
        if (state.place === 'level' && state.level === level) this.track.push(state, performance.now());
        else this.track.reset();
      }),
      room.onChange(() => this.matchLook()),
    ];
    this.matchLook();
  }

  /** Draws the car where it was ~100 ms ago, and points the arrow at it if it's off screen. */
  update(dt: number, camera: Camera, width: number, height: number): void {
    const partner = this.room.partner();
    const state = partner?.connected && partner.place === 'level' && partner.level === this.level ? this.track.sample(performance.now()) : null;
    this.root.visible = state !== null && this.view !== null;
    if (state && this.view) {
      this.view.root.visible = !state.wrecked;
      this.bubble?.update(state, state, dt);
      this.view.carry(state.carrying === true);
      this.view.update(state, dt);
      this.view.aimTurrets(state.aims);
    }
    this.arrow.update(state ? camera.toScreen(state.x, state.y + 0.6) : null, width, height);
  }

  /** Their health as their device last told us, or null before the first update. */
  latestHealth(): number | null {
    return this.track.latest()?.health ?? null;
  }

  /** Their lives, the same way. */
  latestLives(): number | null {
    return this.track.latest()?.lives ?? null;
  }

  private matchLook(): void {
    const partner = this.room.partner();
    if (!partner) return;
    this.arrow.setPartner(partner.name, partner.colour);
    // Out of sight in the garage: whatever they end up with is drawn when they leave.
    if (partner.place === 'garage') return;
    const look = JSON.stringify(partner.build) + partner.colour;
    if (look === this.drawnLook) return;
    this.drawnLook = look;
    void this.redraw(partner.build, partner.colour, look);
  }

  private async redraw(build: Build, colour: string, look: string): Promise<void> {
    try {
      const textures = await partTextures(paintColours(build, colour));
      // Another change may have arrived while the art loaded; only the newest counts.
      if (this.destroyed || look !== this.drawnLook) return;
      this.view?.destroy();
      this.view = new VehicleView(build, textures, prefersReducedMotion());
      this.root.addChild(this.view.root);
      this.bubble?.destroy();
      this.bubble = airBubbleFor(this.level, build, prefersReducedMotion());
      if (this.bubble) this.root.addChild(this.bubble.root);
    } catch (error) {
      console.error("[partner] couldn't draw the other player's car:", error);
    }
  }

  destroy(): void {
    this.destroyed = true;
    for (const stop of this.stops) stop();
    this.arrow.element.remove();
    this.bubble?.destroy();
    this.root.destroy({ children: true }); // takes the car view with it
  }
}
