/**
 * Every friend's vehicle in my world, with an arrow to each one that's off
 * the screen, and with two friends a name over each one that's on it. Friends can join or leave the game while I drive, so this keeps
 * one PartnerCar for each friend in the room.
 */
import { Container } from 'pixi.js';
import type { LevelId } from '../../../shared/level/levels.ts';
import type { ProfileId } from '../../../shared/profile.ts';
import { LIVES } from '../../../shared/sim/exploreRun.ts';
import type { Movers } from '../../../shared/sim/movers.ts';
import type { SillyId } from '../../../shared/sim/silly/index.ts';
import type { RoomClient } from '../net/roomClient.ts';
import type { Camera } from '../render/camera.ts';
import type { SeenVehicle } from '../render/placeViews.ts';
import type { Tether } from '../render/sillyGun.ts';
import type { FriendHealth } from '../ui/healthPanel.ts';
import { arrowPoints, nameTags } from '../ui/partnerArrow.ts';
import { PartnerCar } from './partnerCar.ts';

/** A friend's name goes this far above the middle of their vehicle, metres: over a cannon on the roof. */
const TAG_ABOVE_M = 1.8;

export class PartnerCars {
  readonly root = new Container();
  /** Their names, to go in front of everything in the world. */
  readonly names = new Container();
  /** The arrows, for the page. */
  readonly arrows = document.createElement('div');
  private readonly cars = new Map<ProfileId, PartnerCar>();
  private readonly stopListening: () => void;
  /** What friends have done that isn't shown yet. */
  private toShow: { at: number; show: () => void }[] = [];

  constructor(
    private readonly room: RoomClient,
    private readonly level: LevelId,
  ) {
    this.stopListening = room.onChange(() => this.matchRoom());
    this.matchRoom();
  }

  private matchRoom(): void {
    const friends = this.room.partners();
    for (const [id, car] of this.cars) {
      if (friends.some((friend) => friend.profile === id)) continue;
      car.destroy();
      this.cars.delete(id);
    }
    for (const friend of friends) {
      let car = this.cars.get(friend.profile);
      if (!car) {
        car = new PartnerCar(this.room, this.level, friend.profile);
        this.cars.set(friend.profile, car);
        this.root.addChild(car.root);
        this.names.addChild(car.tag.root);
        this.arrows.append(car.arrow.element);
      }
      car.matchLook(friend);
    }
  }

  /** Shows what a friend just did, such as a shot, as their car is drawn doing it. From nearby, that's at once. */
  showWithCar(id: ProfileId, show: () => void): void {
    const wait = this.cars.get(id)?.wait() ?? 0;
    if (wait > 0) this.toShow.push({ at: performance.now() + wait, show });
    else show();
  }

  private showWhatIsDue(): void {
    const now = performance.now();
    const due = this.toShow.filter(({ at }) => at <= now);
    if (due.length === 0) return;
    this.toShow = this.toShow.filter(({ at }) => at > now);
    for (const { show } of due) show();
  }

  update(dt: number, movers: Movers, camera: Camera, width: number, height: number): void {
    this.showWhatIsDue();
    const cars = [...this.cars.values()];
    const places = cars.map((car) => car.update(dt, movers));
    const above = (metres: number) => places.map((place) => place && camera.toScreen(place.x, place.y + metres));
    const arrows = arrowPoints(above(0.6), width, height);
    const tops = above(TAG_ABOVE_M);
    const tags = nameTags(tops, arrows, height);
    const metresPerPixel = camera.visibleWidth() / width;
    cars.forEach((car, i) => {
      car.arrow.show(arrows[i]!);
      const [place, top, tag] = [places[i], tops[i], tags[i]];
      const at = place && top && tag ? { x: place.x, y: -(place.y + TAG_ABOVE_M) + (tag.y - top.y) * metresPerPixel } : null;
      car.tag.show(at, metresPerPixel);
    });
  }

  /** Draws each as flat as my own run says they are. */
  squash(flatness: (id: ProfileId) => number): void {
    for (const [id, car] of this.cars) car.squash(flatness(id));
  }

  /** Each of them who is in this level and not wrecked. */
  seen(): SeenVehicle[] {
    return [...this.cars.values()].flatMap((car) => car.seen() ?? []);
  }

  /** One of them fired a silly weapon from here: the nearest one of its kind moves. */
  fired(kind: SillyId, from: { x: number; y: number }): void {
    const near = [...this.cars.values()].map((car) => car.gunNear(kind, from)).filter((gun) => gun !== null);
    near.sort((a, b) => a.away - b.away)[0]?.gun.fire();
  }

  /** Where their plungers' ropes and gloves' springs are fixed. */
  tethers(): Tether[] {
    return [...this.cars.values()].flatMap((car) => car.tethers());
  }

  /** Every friend's health and lives, as their devices last told us. */
  health(): FriendHealth[] {
    return this.room.partners().map(({ profile, name, colour, build }) => {
      const latest = this.cars.get(profile)?.latest();
      return { id: profile, name, colour, build, health: latest?.health ?? 100, lives: latest?.lives ?? LIVES };
    });
  }

  destroy(): void {
    this.stopListening();
    for (const car of this.cars.values()) car.destroy();
    this.cars.clear();
    this.arrows.remove();
    this.root.destroy({ children: true });
    this.names.destroy({ children: true });
  }
}
