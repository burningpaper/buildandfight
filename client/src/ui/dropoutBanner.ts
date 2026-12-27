/**
 * When the other player's connection drops (spec §9): "Waiting for Player 2"
 * for up to 60 seconds, with a "Carry on alone" button.
 *
 * Nobody's car stops: each device drives its own. "Carry on alone" just puts
 * the banner away. If they come back, even after that, they simply appear
 * again with a cheery "Player 2 is back!".
 */
import { DROP_GRACE_SECONDS } from '../../../shared/config.ts';
import type { RoomClient } from '../net/roomClient.ts';

type Say = (text: string, seconds?: number) => void;

export class DropoutBanner {
  readonly element = document.createElement('div');
  private readonly stopListening: () => void;
  private wasConnected: boolean;
  private partnerName: string | null;
  private secondsLeft = 0;

  constructor(
    private readonly room: RoomClient,
    private readonly say: Say,
  ) {
    this.element.className = 'dropout';
    this.element.setAttribute('role', 'status');
    this.element.hidden = true;
    this.element.innerHTML = `
      <span class="dropout__pulse" aria-hidden="true"></span>
      <span class="dropout__text"></span>
      <button type="button" class="soft-button dropout__alone">Carry on alone</button>`;
    this.element.querySelector('.dropout__alone')!.addEventListener('click', () => (this.element.hidden = true));
    const partner = room.partner();
    this.wasConnected = partner?.connected ?? false;
    this.partnerName = partner?.name ?? null;
    if (partner && !partner.connected) this.dropped();
    this.stopListening = room.onChange(({ gone }) => this.changed(gone !== undefined));
  }

  /** Counts down; call every frame. */
  update(dt: number): void {
    if (this.element.hidden || this.secondsLeft <= 0) return;
    const before = Math.ceil(this.secondsLeft);
    this.secondsLeft = Math.max(0, this.secondsLeft - dt);
    if (Math.ceil(this.secondsLeft) !== before) this.renderText();
  }

  private changed(roomGone: boolean): void {
    const partner = this.room.partner();
    if (roomGone) {
      this.element.hidden = true;
      this.say("You're playing on your own now.", 2.4);
      return;
    }
    if (!partner) {
      if (this.partnerName) this.say(`${this.partnerName} left the game`, 2.4);
      this.element.hidden = true;
      this.partnerName = null;
      this.wasConnected = false;
      return;
    }
    this.partnerName = partner.name;
    if (partner.connected && !this.wasConnected) {
      this.element.hidden = true;
      this.say(`${partner.name} is back!`, 2);
    } else if (!partner.connected && this.wasConnected) {
      this.dropped();
    }
    this.wasConnected = partner.connected;
  }

  private dropped(): void {
    this.secondsLeft = DROP_GRACE_SECONDS;
    this.renderText();
    this.element.hidden = false;
  }

  private renderText(): void {
    const name = this.partnerName ?? 'the other player';
    const seconds = Math.ceil(this.secondsLeft);
    this.element.querySelector('.dropout__text')!.textContent =
      seconds > 0 ? `Waiting for ${name}… ${seconds}` : `${name} hasn't come back yet`;
  }

  destroy(): void {
    this.stopListening();
    this.element.remove();
  }
}
