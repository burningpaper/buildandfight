/**
 * Every friend's vehicle in my world, with an arrow to each one that's off
 * the screen. Friends can join or leave the game while I drive, so this keeps
 * one PartnerCar for each friend in the room.
 */
import { Container } from 'pixi.js';
import type { LevelId } from '../../../shared/level/levels.ts';
import type { ProfileId } from '../../../shared/profile.ts';
import { LIVES } from '../../../shared/sim/exploreRun.ts';
import type { RoomClient } from '../net/roomClient.ts';
import type { Camera } from '../render/camera.ts';
import type { FriendHealth } from '../ui/healthPanel.ts';
import { arrowPoints } from '../ui/partnerArrow.ts';
import { PartnerCar } from './partnerCar.ts';

export class PartnerCars {
  readonly root = new Container();
  /** The arrows, for the page. */
  readonly arrows = document.createElement('div');
  private readonly cars = new Map<ProfileId, PartnerCar>();
  private readonly stopListening: () => void;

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
        this.arrows.append(car.arrow.element);
      }
      car.matchLook(friend);
    }
  }

  update(dt: number, camera: Camera, width: number, height: number): void {
    const cars = [...this.cars.values()];
    const points = arrowPoints(cars.map((car) => car.update(dt, camera)), width, height);
    cars.forEach((car, i) => car.arrow.show(points[i]!));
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
  }
}
