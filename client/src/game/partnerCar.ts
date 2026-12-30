/**
 * One friend's car in my world. It is only ever drawn, never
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
import type { ProfileId } from '../../../shared/profile.ts';
import type { MoveState, RoomMember } from '../../../shared/protocol.ts';
import type { RoomClient } from '../net/roomClient.ts';
import type { Camera } from '../render/camera.ts';
import { airBubbleFor, type AirBubble } from '../render/airBubble.ts';
import { partTextures } from '../render/textures.ts';
import { VehicleView } from '../render/vehicleView.ts';
import { PartnerArrow, type ScreenPoint } from '../ui/partnerArrow.ts';
import { friendsIn } from './friends.ts';
import { RemoteTrack } from './remoteTrack.ts';

/** A friend's name goes this far above the middle of their vehicle, metres: over a cannon on the roof. */
const TAG_ABOVE_M = 2.2;

export class PartnerCar {
  readonly root = new Container();
  readonly arrow = new PartnerArrow();
  private view: VehicleView | null = null;
  /** Under water, their car rides in one too. */
  private bubble: AirBubble | null = null;
  private drawnLook = '';
  private readonly track = new RemoteTrack();
  private readonly stopMoves: () => void;
  private destroyed = false;

  constructor(
    private readonly room: RoomClient,
    private readonly level: LevelId,
    private readonly id: ProfileId,
  ) {
    this.root.visible = false;
    this.stopMoves = room.onMove((from, state) => {
      if (from !== id) return;
      if (state.place === 'level' && state.level === level) this.track.push(state, performance.now());
      else this.track.reset();
    });
  }

  /** Draws the car where it was ~100 ms ago. Returns where on the screen that is, for its arrow and name. */
  update(dt: number, camera: Camera): { middle: ScreenPoint; top: ScreenPoint } | null {
    const here = friendsIn(this.level, this.room.partners()).some((friend) => friend.profile === this.id);
    const state = here ? this.track.sample(performance.now()) : null;
    this.root.visible = state !== null && this.view !== null;
    if (state && this.view) {
      this.view.root.visible = !state.wrecked;
      this.bubble?.update(state, state, dt);
      this.view.carry(state.carrying === true);
      this.view.update(state, dt);
      this.view.aimTurrets(state.aims);
    }
    return state && { middle: camera.toScreen(state.x, state.y + 0.6), top: camera.toScreen(state.x, state.y + TAG_ABOVE_M) };
  }

  /** What their device last told us, or null before the first update. */
  latest(): MoveState | null {
    return this.track.latest();
  }

  /** Looks and is named as they are now. */
  matchLook(partner: RoomMember): void {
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
      console.error("[partner] couldn't draw a friend's car:", error);
    }
  }

  destroy(): void {
    this.destroyed = true;
    this.stopMoves();
    this.arrow.element.remove();
    this.bubble?.destroy();
    this.root.destroy({ children: true }); // takes the car view with it
  }
}
