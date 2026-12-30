/**
 * Readying up in a garage together (spec §6: "The game starts when both are
 * ready").
 *
 * Tapping Go marks you ready and waits. You leave together as soon as every
 * friend is ready too. A friend who's already out exploring, or has dropped
 * out, isn't waited for. Tapping Go again, or changing your vehicle, takes
 * the "ready" back.
 */
import type { RoomMember } from '../../../shared/protocol.ts';
import type { RoomClient } from '../net/roomClient.ts';
import { listNames } from './friends.ts';

/** The friends who keep this player in the garage: here, and not ready yet. */
export function stillBuilding(friends: readonly RoomMember[]): RoomMember[] {
  return friends.filter((friend) => friend.connected && friend.place === 'garage' && !friend.ready);
}

export interface WaitingDisplay {
  setWaiting(label: string | null): void;
}

export class GarageReady {
  private waiting = false;
  private readonly stopListening: () => void;

  constructor(
    private readonly room: RoomClient,
    private readonly display: WaitingDisplay,
    private readonly go: () => void,
  ) {
    room.setReady(false, 'garage');
    this.stopListening = room.onChange(() => this.check());
  }

  /** The Go button was tapped with a vehicle that can leave. */
  tapGo(): void {
    if (this.waiting) {
      this.cancel();
      return;
    }
    if (stillBuilding(this.room.partners()).length > 0) {
      this.waiting = true;
      this.room.setReady(true, 'garage');
    }
    this.goOrWait();
  }

  buildChanged(): void {
    if (this.waiting) this.cancel();
  }

  private check(): void {
    if (this.waiting) this.goOrWait();
  }

  private goOrWait(): void {
    const slow = stillBuilding(this.room.partners());
    if (slow.length === 0) this.go();
    else this.display.setWaiting(`Waiting for ${listNames(slow.map((friend) => friend.name))}…`);
  }

  private cancel(): void {
    this.waiting = false;
    this.room.setReady(false, 'garage');
    this.display.setWaiting(null);
  }

  destroy(): void {
    this.stopListening();
  }
}
