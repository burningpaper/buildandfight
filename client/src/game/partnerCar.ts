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
import type { Movers } from '../../../shared/sim/movers.ts';
import type { SillyId } from '../../../shared/sim/silly/index.ts';
import type { MoveState, RoomMember } from '../../../shared/protocol.ts';
import type { RoomClient } from '../net/roomClient.ts';
import { GadgetViews } from '../render/gadgets/index.ts';
import { airBubbleFor, type AirBubble } from '../render/airBubble.ts';
import { partTextures } from '../render/textures.ts';
import { NameTag } from '../render/nameTag.ts';
import { VehicleView } from '../render/vehicleView.ts';
import type { SeenVehicle } from '../render/placeViews.ts';
import type { Tether } from '../render/sillyGun.ts';
import { PartnerArrow } from '../ui/partnerArrow.ts';
import { friendsIn } from './friends.ts';
import { RemoteTrack } from './remoteTrack.ts';
import { RideAlong } from './rideAlong.ts';

export class PartnerCar {
  readonly root = new Container();
  readonly arrow = new PartnerArrow();
  readonly tag = new NameTag();
  private view: VehicleView | null = null;
  /** Under water, their car rides in one too. */
  private bubble: AirBubble | null = null;
  private gadgets: GadgetViews | null = null;
  private drawnLook = '';
  private drawn: SeenVehicle | null = null;
  private build: Build | null = null;
  private readonly track = new RemoteTrack();
  private readonly riding = new RideAlong();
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

  /** Draws the car where it was ~100 ms ago, on whatever it's riding. Returns where that is in the world, or null if it isn't there. */
  update(dt: number, movers: Movers): { x: number; y: number } | null {
    const here = friendsIn(this.level, this.room.partners()).some((friend) => friend.profile === this.id);
    const was = here ? this.track.sample(performance.now()) : null;
    if (!was) this.riding.reset();
    const state = was && this.riding.place(was, movers, dt);
    this.root.visible = state !== null && this.view !== null;
    this.drawn = state && this.build && !state.wrecked ? { pose: state, build: this.build } : null;
    if (state && this.view) {
      this.view.root.visible = !state.wrecked;
      this.bubble?.update(state, state, dt);
      this.view.carry(state.carrying === true);
      this.view.update(state, dt);
      this.view.aimTurrets(state.aims);
      if (this.gadgets) this.view.root.alpha = this.gadgets.update(state.gadgets ?? {}, state, dt);
    }
    return state;
  }

  /** Draws it this flat, 0 to 1: something heavy came down on it. */
  squash(flatness: number): void {
    if (this.drawn) this.view?.squash(flatness, this.drawn.pose);
  }

  /** Where it was last drawn, and what it is; null if it isn't there. */
  seen(): SeenVehicle | null {
    return this.drawn;
  }

  /** Their silly weapon of this kind nearest to `from`, if they're here and have one. */
  gunNear(kind: SillyId, from: { x: number; y: number }): ReturnType<VehicleView['gunNear']> {
    return this.root.visible ? (this.view?.gunNear(kind, from) ?? null) : null;
  }

  tethers(): Tether[] {
    return this.root.visible ? (this.view?.tethers() ?? []) : [];
  }

  /** How many ms to wait before showing what they just did (RemoteTrack.wait). */
  wait(): number {
    return this.track.wait(performance.now());
  }

  /** What their device last told us, or null before the first update. */
  latest(): MoveState | null {
    return this.track.latest();
  }

  /** Looks and is named as they are now. */
  matchLook(partner: RoomMember): void {
    this.arrow.setPartner(partner.name, partner.colour);
    this.tag.setName(partner.name, partner.colour);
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
      this.view.sendHelpersOut();
      this.build = build;
      this.gadgets?.destroy();
      this.gadgets = new GadgetViews(build, textures, prefersReducedMotion());
      this.root.addChild(this.gadgets.behind, this.view.root, this.gadgets.front);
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
    this.tag.root.destroy({ children: true });
    this.bubble?.destroy();
    this.root.destroy({ children: true }); // takes the car view with it
  }
}
