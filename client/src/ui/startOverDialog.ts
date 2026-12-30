/**
 * "Start the whole game again": pick one player or everybody, read what will
 * be lost, then hold the button for three seconds. The server keeps a copy of
 * the old game, so a grown-up can bring it back.
 */
import type { ProfileId } from '../../../shared/profile.ts';
import type { Connection } from '../net/connection.ts';
import { escapeHtml } from './html.ts';
import { holdButton } from './holdButton.ts';
import { trapTab } from './trapTab.ts';

/** Longer than this without an answer, and something is wrong. */
const ANSWER_MS = 8000;
const NO_ANSWER = "That didn't work. Check the game is still running on the computer, then try again.";

export interface StartOverPlayer {
  id: ProfileId;
  name: string;
  colour: string;
}

export class StartOverDialog {
  readonly element = document.createElement('div');
  private readonly hold = holdButton('Hold to start again', () => this.startOver());
  private readonly stopListening: () => void;
  private chosen: readonly StartOverPlayer[] = [];
  private waiting: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly connection: Connection,
    /** Whoever is chosen on the start screen. */
    private readonly player: StartOverPlayer,
    private readonly everybody: readonly StartOverPlayer[],
    private readonly onClose: () => void,
  ) {
    this.element.className = 'confirm-backdrop';
    this.element.innerHTML = `
      <div class="confirm start-over" role="alertdialog" aria-modal="true" aria-labelledby="start-over-title" aria-describedby="start-over-line">
        <h2 id="start-over-title" class="confirm__title">Start the whole game again?</h2>
        <div class="start-over__who" role="group" aria-label="Whose game">
          <button type="button" class="start-over__player" data-who="one" aria-pressed="false" style="--player:${player.colour}"><span class="dot"></span>${escapeHtml(player.name)}</button>
          <button type="button" class="start-over__player" data-who="all" aria-pressed="false">Everybody</button>
        </div>
        <p id="start-over-line" class="confirm__line" role="status">Whose game should start again?</p>
        <div class="confirm__buttons"><button type="button" class="soft-button confirm__keep">Keep playing</button></div>
      </div>`;
    this.hold.disabled = true;
    this.element.querySelector('.confirm__buttons')!.append(this.hold);
    for (const button of this.element.querySelectorAll<HTMLButtonElement>('[data-who]')) {
      button.addEventListener('click', () => this.choose(button.dataset.who!));
    }
    this.element.querySelector('.confirm__keep')!.addEventListener('click', () => this.close());
    this.element.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') this.close();
      else trapTab(event, this.element);
    });
    this.stopListening = connection.on('startOverDone', ({ ok }) => this.answered(ok));
  }

  focus(): void {
    this.element.querySelector<HTMLButtonElement>('.confirm__keep')!.focus();
  }

  close(): void {
    this.stopWaiting();
    this.stopListening();
    this.element.remove();
    this.onClose();
  }

  private choose(who: string): void {
    this.chosen = who === 'all' ? this.everybody : [this.player];
    for (const button of this.element.querySelectorAll<HTMLElement>('[data-who]')) {
      button.setAttribute('aria-pressed', String(button.dataset.who === who));
    }
    const whose = who === 'all' ? 'Everybody loses' : `${this.chosen[0]!.name} loses`;
    this.say(`${whose} every part and weapon they've got. Every chest and purple box is shut again, and only Green Hills is open. Names stay.`);
    this.hold.disabled = false;
  }

  private startOver(): void {
    this.hold.disabled = true;
    if (!this.connection.send({ t: 'startOver', players: this.chosen.map((p) => p.id) })) {
      this.answered(false);
      return;
    }
    this.say('Starting again…');
    this.waiting = setTimeout(() => this.answered(false), ANSWER_MS);
  }

  private answered(ok: boolean): void {
    this.stopWaiting();
    if (!ok) {
      this.say(NO_ANSWER);
      this.hold.disabled = false;
      return;
    }
    const who = this.chosen.length > 1 ? 'Everybody has' : `${this.chosen[0]?.name ?? 'You'} has`;
    this.element.querySelector('.confirm__title')!.textContent = 'All new!';
    this.element.querySelector('.start-over__who')!.remove();
    this.hold.remove();
    this.say(`${who} a brand new game.`);
    const done = this.element.querySelector<HTMLButtonElement>('.confirm__keep')!;
    done.textContent = 'OK';
    done.focus();
  }

  private stopWaiting(): void {
    if (this.waiting) clearTimeout(this.waiting);
    this.waiting = null;
  }

  private say(text: string): void {
    this.element.querySelector('.confirm__line')!.textContent = text;
  }
}
