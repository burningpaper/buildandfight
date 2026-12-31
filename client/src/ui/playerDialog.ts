/**
 * "New player", and changing one: a name, a favourite colour and how hard to
 * play. Changing also has "Delete", which asks again and has to be held down. The server has the
 * last word on names (no two the same), so the box stays open until it says.
 */
import { NEW_PLAYERS_DIFFICULTY, type Difficulty } from '../../../shared/difficulty.ts';
import { FAVOURITE_COLOURS } from '../../../shared/names.ts';
import { MAX_NAME_LENGTH, MAX_PLAYERS, type ProfileId } from '../../../shared/profile.ts';
import type { ClientMessage, PlayerCard, PlayerRefusal } from '../../../shared/protocol.ts';
import type { Connection } from '../net/connection.ts';
import { difficultyPicker } from './difficultyPicker.ts';
import { holdButton } from './holdButton.ts';
import { escapeHtml } from './html.ts';
import { trapTab } from './trapTab.ts';

/** Longer than this without an answer, and something is wrong. */
const ANSWER_MS = 8000;
const NO_ANSWER = "That didn't work. Check the game is still running on the computer, then try again.";

export const REFUSALS: Readonly<Record<PlayerRefusal, string>> = {
  taken: "Somebody has that name already. Try another one, or add a letter.",
  full: `There are ${MAX_PLAYERS} players already. Delete one to make room.`,
  busy: "They're playing on another device. Try again when they've stopped.",
  gone: 'That player has been deleted.',
};

export interface PlayerDialogEnd {
  /** Made or changed: the one to have chosen now. */
  saved?: ProfileId;
}

export class PlayerDialog {
  readonly element = document.createElement('div');
  private readonly unsubscribe: (() => void)[];
  private waiting: ReturnType<typeof setTimeout> | null = null;
  private colour: string;
  private difficulty: Difficulty;

  constructor(
    private readonly connection: Connection,
    /** Who to change; null for somebody new. */
    private readonly player: PlayerCard | null,
    suggestedColour: string,
    private readonly onClose: (end: PlayerDialogEnd) => void,
  ) {
    this.colour = player?.colour ?? suggestedColour;
    this.difficulty = player?.difficulty ?? NEW_PLAYERS_DIFFICULTY;
    this.element.className = 'confirm-backdrop';
    this.element.innerHTML = `
      <form class="confirm player-form" role="dialog" aria-modal="true" aria-labelledby="player-form-title" novalidate>
        <h2 id="player-form-title" class="confirm__title">${player ? `Change ${escapeHtml(player.name)}` : 'New player'}</h2>
        <label class="player-form__name">Name
          <input type="text" maxlength="${MAX_NAME_LENGTH}" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="done" value="${escapeHtml(player?.name ?? '')}" />
        </label>
        <fieldset class="player-form__colours"><legend>Favourite colour</legend>
          ${FAVOURITE_COLOURS.map(({ name, hex }) => `<label class="player-form__colour" style="--player:${hex}"><input type="radio" name="favourite" value="${hex}" ${hex === this.colour ? 'checked' : ''} /><span class="dot"></span>${name}</label>`).join('')}
        </fieldset>
        <p class="confirm__line" role="status"></p>
        <div class="confirm__buttons">
          ${player ? '<button type="button" class="soft-button player-form__delete">Delete</button>' : ''}
          <button type="button" class="soft-button confirm__keep">Cancel</button>
          <button type="submit" class="big-button player-form__save">${player ? 'Save' : 'Make player'}</button>
        </div>
      </form>`;
    this.element.querySelector('.player-form__colours')!.after(difficultyPicker(this.difficulty, (difficulty) => (this.difficulty = difficulty)));
    this.form.addEventListener('submit', (event) => {
      event.preventDefault();
      this.save();
    });
    this.form.addEventListener('change', (event) => {
      const input = event.target as HTMLInputElement;
      if (input.name === 'favourite') this.colour = input.value;
    });
    this.element.querySelector('.confirm__keep')!.addEventListener('click', () => this.close());
    this.element.querySelector('.player-form__delete')?.addEventListener('click', () => this.askDelete());
    this.element.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') this.close();
      else trapTab(event, this.element);
    });
    this.unsubscribe = [
      connection.on('playerSaved', ({ profile }) => this.close({ saved: profile })),
      connection.on('playerDeleted', () => this.close()),
      connection.on('playerRefused', ({ reason }) => this.failed(REFUSALS[reason])),
      connection.on('error', ({ message }) => this.failed(message)),
    ];
  }

  private get form(): HTMLFormElement {
    return this.element.querySelector('form')!;
  }

  private get nameBox(): HTMLInputElement | null {
    return this.element.querySelector('.player-form__name input');
  }

  focus(): void {
    // Changing somebody may only be about the colour, so the keyboard doesn't jump up.
    if (this.player) this.element.querySelector<HTMLElement>('.confirm__keep')!.focus();
    else this.nameBox?.focus();
  }

  close(end: PlayerDialogEnd = {}): void {
    this.stopWaiting();
    for (const off of this.unsubscribe) off();
    this.element.remove();
    this.onClose(end);
  }

  private save(): void {
    if (this.waiting || !this.nameBox) return;
    const name = this.nameBox.value.trim();
    if (!name) {
      this.failed('Type a name first.');
      this.nameBox.focus();
      return;
    }
    const { colour, difficulty } = this;
    this.ask(this.player ? { t: 'rename', profile: this.player.id, name, colour, difficulty } : { t: 'newPlayer', name, colour, difficulty }, 'Saving…');
  }

  private askDelete(): void {
    const { id, name } = this.player!;
    this.stopWaiting();
    this.element.querySelector('.confirm__title')!.textContent = `Delete ${name}?`;
    for (const part of this.element.querySelectorAll('.player-form__name, .player-form__colours, .difficulty, .player-form__delete, .player-form__save')) part.remove();
    this.say(`${name} goes off the list, with every part they've found.`);
    const keep = this.element.querySelector<HTMLButtonElement>('.confirm__keep')!;
    keep.textContent = `Keep ${name}`;
    keep.after(holdButton('Hold to delete', () => this.ask({ t: 'deletePlayer', profile: id }, 'Deleting…')));
    keep.focus();
  }

  private ask(message: ClientMessage, meanwhile: string): void {
    if (!this.connection.send(message)) return this.failed(NO_ANSWER);
    this.setBusy(true);
    this.say(meanwhile);
    this.waiting = setTimeout(() => this.failed(NO_ANSWER), ANSWER_MS);
  }

  private failed(why: string): void {
    this.stopWaiting();
    this.say(why);
  }

  private stopWaiting(): void {
    if (this.waiting) clearTimeout(this.waiting);
    this.waiting = null;
    this.setBusy(false);
  }

  private setBusy(busy: boolean): void {
    for (const button of this.element.querySelectorAll<HTMLButtonElement>('.player-form__save, .player-form__delete, .hold-button')) button.disabled = busy;
  }

  private say(text: string): void {
    this.element.querySelector('.confirm__line')!.textContent = text;
  }
}
