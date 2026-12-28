/**
 * The level-complete moment: the gate is reached, light pours out, and the
 * card says what just opened ("Dusty Dunes is open!"). One button moves on.
 *
 * It shares the found-a-part card's look and behaviour: a small modal dialog,
 * focus on its button, focus handed back when it closes.
 */
import type { LevelInfo } from '../../../shared/level/levels.ts';
import { escapeHtml } from './html.ts';

const STAR = `<svg class="found__part level-done__star" viewBox="0 0 100 100" aria-hidden="true">
  <path d="M50 6l13 28 30 4-22 21 6 30-27-15-27 15 6-30L7 38l30-4z" fill="#ffd23f" stroke="#141a33" stroke-width="5" stroke-linejoin="round"/>
</svg>`;

export class LevelComplete {
  readonly element = document.createElement('div');
  private readonly previousFocus = document.activeElement as HTMLElement | null;
  private closed = false;

  constructor(
    finished: LevelInfo,
    next: LevelInfo | null,
    buttonLabel: string,
    private readonly onContinue: () => void,
  ) {
    const opened = next ? `${escapeHtml(next.name)} is open!` : 'More levels are on the way.';
    this.element.className = 'found level-done';
    this.element.setAttribute('role', 'dialog');
    this.element.setAttribute('aria-modal', 'true');
    this.element.setAttribute('aria-labelledby', 'level-done-title');
    this.element.setAttribute('aria-describedby', 'level-done-next');
    this.element.innerHTML = `
      <div class="found__card">
        <div class="found__burst" aria-hidden="true">
          <div class="found__rays"></div>
          ${STAR}
        </div>
        <p class="found__kicker">${escapeHtml(finished.name)}</p>
        <h2 class="found__title" id="level-done-title">Level complete!</h2>
        <p class="found__does" id="level-done-next">${opened}</p>
        <div class="found__buttons">
          <button type="button" class="big-button level-done__go">${escapeHtml(buttonLabel)}</button>
        </div>
      </div>`;
    this.element.querySelector('.level-done__go')!.addEventListener('click', () => this.go());
    this.element.addEventListener('keydown', this.onKey);
  }

  /** Call once it's in the page. */
  focus(): void {
    this.element.querySelector<HTMLButtonElement>('.level-done__go')!.focus();
  }

  close(): void {
    this.closed = true;
    this.element.removeEventListener('keydown', this.onKey);
    this.element.remove();
    this.previousFocus?.focus?.();
  }

  /** One button, so Tab stays on it; Escape doesn't dismiss: the level is over. */
  private readonly onKey = (event: KeyboardEvent): void => {
    if (event.key === 'Tab') {
      event.preventDefault();
      this.focus();
    }
  };

  private go(): void {
    if (this.closed) return;
    this.close();
    this.onContinue();
  }
}
