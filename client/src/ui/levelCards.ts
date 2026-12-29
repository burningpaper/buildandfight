/**
 * The level's two cards from the design (top of LevelDesert): its number,
 * name and what's different about it, and the prize waiting in its chest.
 * They slide in as a drive starts, stay a few seconds, and slide away, so a
 * child knows where they are and what to look for without anything to tap.
 */
import type { LevelInfo } from '../../../shared/level/levels.ts';
import { escapeHtml, sentence } from './html.ts';
import { prizeUrl } from './prizeArt.ts';

/** How long the cards stay up, in seconds. */
const SHOW_SECONDS = 4;

export class LevelCards {
  readonly element = document.createElement('div');
  private left = SHOW_SECONDS;

  constructor(level: LevelInfo, prizeFound: boolean) {
    this.element.className = 'level-cards';
    this.element.setAttribute('role', 'status');
    this.element.innerHTML = `
      <div class="level-card">
        <span class="level-card__number" aria-hidden="true">${level.number}</span>
        <span>
          <span class="level-card__name">${escapeHtml(level.name)}</span>
          <span class="level-card__line">${escapeHtml(level.change)}</span>
        </span>
      </div>${level.prize === null ? '' : this.prizeCard(level.prize, level.prizeArt, prizeFound)}`;
    const prize = level.prize === null ? '' : ` Chest prize: ${level.prize}.`;
    this.element.setAttribute('aria-label', `Level ${level.number}, ${level.name}. ${sentence(level.change)}${prize}`);
  }

  private prizeCard(prize: string, art: string, found: boolean): string {
    return `
      <div class="level-card">
        <span class="level-card__prize"><img src="${prizeUrl(art)}" alt=""></span>
        <span>
          <span class="level-card__line">${found ? 'Found it already!' : 'Chest prize'}</span>
          <span class="level-card__name">${escapeHtml(prize)}</span>
        </span>
      </div>`;
  }

  update(dt: number): void {
    if (this.left <= 0) return;
    this.left -= dt;
    if (this.left > 0) return;
    // Once they have slid away, take them out, so nothing hidden is left for a screen reader.
    this.element.addEventListener('animationend', (event) => {
      if (event.target === this.element) this.element.remove();
    });
    this.element.classList.add('is-leaving');
  }
}
