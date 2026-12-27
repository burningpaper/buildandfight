/**
 * Readying up in a two-player garage (spec §6: "The game starts when both
 * are ready").
 *
 * Tapping Go marks you ready and waits. You leave together as soon as the
 * other player is ready too. If they're already out exploring, or have
 * dropped out, there's nothing to wait for, so Go just goes. Tapping Go
 * again, or changing your vehicle, takes the "ready" back.
 */
import type { RoomMember } from '../../../shared/protocol.ts';
import type { RoomClient } from '../net/roomClient.ts';

/** True when nothing stops this player leaving the garage now. */
export function partnerLetsUsGo(partner: RoomMember | null): boolean {
  return !partner || !partner.connected || partner.place !== 'garage' || partner.ready;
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
    const partner = this.room.partner();
    if (partnerLetsUsGo(partner)) {
      this.go();
      return;
    }
    this.waiting = true;
    this.room.setReady(true, 'garage');
    this.display.setWaiting(waitingLabel(partner));
  }

  buildChanged(): void {
    if (this.waiting) this.cancel();
  }

  private check(): void {
    if (!this.waiting) return;
    const partner = this.room.partner();
    if (partnerLetsUsGo(partner)) this.go();
    else this.display.setWaiting(waitingLabel(partner));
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

function waitingLabel(partner: RoomMember | null): string {
  return `Waiting for ${partner?.name ?? 'them'}…`;
}
