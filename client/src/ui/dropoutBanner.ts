/**
 * When a friend's connection drops (spec §9): "Waiting for Player 2" for up
 * to 60 seconds, with a button to put the notice away. Each friend who drops
 * gets their own.
 *
 * Nobody's car stops: each device drives its own. If they come back, even
 * after the notice is put away, they simply appear again with a cheery
 * "Player 2 is back!".
 */
import { DROP_GRACE_SECONDS } from '../../../shared/config.ts';
import type { ProfileId } from '../../../shared/profile.ts';
import type { RoomMember } from '../../../shared/protocol.ts';
import type { RoomClient } from '../net/roomClient.ts';

type Say = (text: string, seconds?: number) => void;

/** One friend we're waiting for. */
class Notice {
  readonly element = document.createElement('div');
  private secondsLeft = DROP_GRACE_SECONDS;

  constructor(
    private readonly name: string,
    /** Nobody else is left to play with. */
    alone: boolean,
  ) {
    this.element.className = 'dropout';
    this.element.setAttribute('role', 'status');
    this.element.innerHTML = `
      <span class="dropout__pulse" aria-hidden="true"></span>
      <span class="dropout__text"></span>
      <button type="button" class="soft-button dropout__carry-on">${alone ? 'Carry on alone' : 'Carry on'}</button>`;
    this.element.querySelector('.dropout__carry-on')!.addEventListener('click', () => this.element.remove());
    this.renderText();
  }

  update(dt: number): void {
    if (this.secondsLeft <= 0) return;
    const before = Math.ceil(this.secondsLeft);
    this.secondsLeft = Math.max(0, this.secondsLeft - dt);
    if (Math.ceil(this.secondsLeft) !== before) this.renderText();
  }

  private renderText(): void {
    const seconds = Math.ceil(this.secondsLeft);
    this.element.querySelector('.dropout__text')!.textContent =
      seconds > 0 ? `Waiting for ${this.name}… ${seconds}` : `${this.name} hasn't come back yet`;
  }
}

export class DropoutBanner {
  readonly element = document.createElement('div');
  private readonly stopListening: () => void;
  /** The friends in the game when we last looked. */
  private known: RoomMember[] = [];
  private readonly notices = new Map<ProfileId, Notice>();

  constructor(
    private readonly room: RoomClient,
    private readonly say: Say,
  ) {
    this.element.className = 'dropouts';
    this.known = room.partners();
    for (const friend of this.known) if (!friend.connected) this.waitFor(friend);
    this.stopListening = room.onChange(({ gone }) => this.changed(gone !== undefined));
  }

  /** Counts down; call every frame. */
  update(dt: number): void {
    for (const notice of this.notices.values()) notice.update(dt);
  }

  private changed(roomGone: boolean): void {
    const before = this.known;
    this.known = this.room.partners();
    if (roomGone) {
      for (const { profile } of before) this.stopWaitingFor(profile);
      this.say("You're playing on your own now.", 2.4);
      return;
    }
    for (const { profile, name } of before) {
      if (this.known.some((friend) => friend.profile === profile)) continue;
      this.stopWaitingFor(profile);
      this.say(`${name} left the game`, 2.4);
    }
    for (const friend of this.known) {
      const was = before.find(({ profile }) => profile === friend.profile);
      if (!was) this.say(`${friend.name} joined the game!`, 2.4);
      if (friend.connected && was?.connected === false) {
        this.stopWaitingFor(friend.profile);
        this.say(`${friend.name} is back!`, 2);
      } else if (!friend.connected && was?.connected !== false) {
        this.waitFor(friend);
      }
    }
  }

  private waitFor({ profile, name }: RoomMember): void {
    const notice = new Notice(name, this.room.partners().length === 1);
    this.notices.set(profile, notice);
    this.element.append(notice.element);
  }

  private stopWaitingFor(id: ProfileId): void {
    this.notices.get(id)?.element.remove();
    this.notices.delete(id);
  }

  destroy(): void {
    this.stopListening();
    this.element.remove();
  }
}
