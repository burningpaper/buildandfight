/**
 * "Start the level again?" A restart throws away the checkpoints reached,
 * so a stray tap shouldn't do it on its own. Parts found and chests opened
 * are saved on the server and always stay.
 */
import { BOSS_WORDS } from '../../../shared/names.ts';
import type { BossKind } from '../../../shared/sim/boss/index.ts';
import { listNames } from '../game/friends.ts';
import { trapTab } from './trapTab.ts';

export type RestartChoice = 'restart' | 'keepGoing';

export class ConfirmRestart {
  readonly element = document.createElement('div');
  private closed = false;

  /** `friends`: the names of the others it restarts for too. `boss`: the one here, which gets its health back. */
  constructor(
    private readonly onChoice: (choice: RestartChoice) => void,
    friends: readonly string[] = [],
    boss?: BossKind,
  ) {
    this.element.className = 'confirm-backdrop';
    this.element.innerHTML = `
      <div class="confirm" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-line">
        <h2 id="confirm-title" class="confirm__title">Start the level again?</h2>
        <p id="confirm-line" class="confirm__line">Back to the very start. You keep every part you've found.</p>
        <div class="confirm__buttons">
          <button type="button" class="soft-button confirm__keep">Keep going</button>
          <button type="button" class="big-button confirm__restart">Start again</button>
        </div>
      </div>`;
    // Set as text: a name is whatever a child typed.
    if (friends.length > 0) {
      const who = `${listNames(['You', ...friends])} ${friends.length === 1 ? 'both' : 'all'}`;
      this.element.querySelector('.confirm__line')!.textContent = `${who} go back to the very start. You keep every part you've found.`;
    }
    if (boss) this.element.querySelector('.confirm__line')!.textContent += ` ${BOSS_WORDS[boss].mended}`;
    this.element.querySelector('.confirm__keep')!.addEventListener('click', () => this.choose('keepGoing'));
    this.element.querySelector('.confirm__restart')!.addEventListener('click', () => this.choose('restart'));
    this.element.addEventListener('click', (event) => {
      if (event.target === this.element) this.choose('keepGoing');
    });
    this.element.addEventListener('keydown', (event) => this.onKey(event));
  }

  focus(): void {
    this.element.querySelector<HTMLButtonElement>('.confirm__keep')!.focus();
  }

  private onKey(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.choose('keepGoing');
      return;
    }
    trapTab(event, this.element);
  }

  private choose(choice: RestartChoice): void {
    if (this.closed) return;
    this.closed = true;
    this.element.remove();
    this.onChoice(choice);
  }

  close(): void {
    this.closed = true;
    this.element.remove();
  }
}
