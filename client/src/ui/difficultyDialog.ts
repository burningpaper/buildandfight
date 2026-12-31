/** "How hard?", opened from the map. A tap on one counts at once, so there's only "Done". */
import type { Difficulty } from '../../../shared/difficulty.ts';
import { difficultyPicker } from './difficultyPicker.ts';
import { trapTab } from './trapTab.ts';

const WHEN = 'This counts from the next level you start.';

export class DifficultyDialog {
  readonly element = document.createElement('div');

  constructor(
    chosen: Difficulty,
    playedAt: string | null,
    onPick: (difficulty: Difficulty) => void,
    private readonly onClose: () => void,
  ) {
    this.element.className = 'confirm-backdrop';
    this.element.innerHTML = `
      <div class="confirm how-hard" role="dialog" aria-modal="true" aria-labelledby="how-hard-title">
        <h2 id="how-hard-title" class="confirm__title">How hard?</h2>
        <p class="confirm__line" aria-live="polite"></p>
        <div class="confirm__buttons"><button type="button" class="big-button confirm__restart how-hard__done">Done</button></div>
      </div>`;
    this.element.querySelector('.confirm__title')!.after(difficultyPicker(chosen, onPick));
    this.say(playedAt);
    this.element.querySelector('.how-hard__done')!.addEventListener('click', () => this.close());
    this.element.addEventListener('click', (event) => {
      if (event.target === this.element) this.close();
    });
    this.element.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') this.close();
      else trapTab(event, this.element);
    });
  }

  /** Together: what the game is played at, and why. */
  say(playedAt: string | null): void {
    const text = playedAt ? `${playedAt}. ${WHEN}` : WHEN;
    const line = this.element.querySelector('.confirm__line')!;
    if (line.textContent !== text) line.textContent = text;
  }

  focus(): void {
    this.element.querySelector<HTMLInputElement>('input:checked')!.focus();
  }

  private close(): void {
    this.element.remove();
    this.onClose();
  }
}
