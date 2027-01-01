/**
 * "Who's waiting?", opened from the map: every level's robots, in their four
 * groups, so a player can plan which weapons to bring. The arrows go from
 * level to level, the ones still closed too.
 */
import type { Difficulty } from '../../../shared/difficulty.ts';
import { LEVELS, type LevelId } from '../../../shared/level/levels.ts';
import { isBuilt } from '../../../shared/level/registry.ts';
import { GROUP_NAMES } from '../../../shared/weaponStrengths.ts';
import { escapeHtml } from './html.ts';
import { bossLine, lineUp, lineUpWords, type GroupLineUp } from './lineUp.ts';
import { prizeUrl } from './prizeArt.ts';
import { robotFaceUrl } from './robotFaces.ts';
import { groupPicture } from './robotGroups.ts';
import { trapTab } from './trapTab.ts';

const arrow = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

/** A level that's coming soon has nobody in it yet. */
const TO_SHOW = LEVELS.filter(({ id }) => isBuilt(id));

/** Robots are called what the code calls them. */
const nameOf = (kind: string) => kind[0]!.toUpperCase() + kind.slice(1);

function groupHtml({ group, count, kinds }: GroupLineUp): string {
  const faces = kinds.map(({ kind, count: howMany }) => `<span class="line-up__robot"><img src="${robotFaceUrl(kind)}" alt="${nameOf(kind)}"><span>${howMany}</span></span>`).join('');
  return `<li class="line-up__group"><span class="line-up__name">${groupPicture(group)}${GROUP_NAMES[group]}<b>${count}</b></span><span class="line-up__robots">${faces}</span></li>`;
}

export class LineUpDialog {
  readonly element = document.createElement('div');

  constructor(
    private level: LevelId,
    private readonly difficulty: Difficulty,
    private readonly onClose: () => void,
  ) {
    this.element.className = 'confirm-backdrop';
    this.element.innerHTML = `
      <div class="confirm line-up" role="dialog" aria-modal="true" aria-labelledby="line-up-title">
        <h2 id="line-up-title" class="confirm__title">Who's waiting?</h2>
        <div class="line-up__level">
          <button type="button" class="soft-button line-up__step" data-step="-1" aria-label="Level before">${arrow('M15 5L8 12L15 19')}</button>
          <p class="line-up__where"></p>
          <button type="button" class="soft-button line-up__step" data-step="1" aria-label="Next level">${arrow('M9 5L16 12L9 19')}</button>
        </div>
        <div class="line-up__who"></div>
        <p class="line-up__aloud" role="status"></p>
        <div class="confirm__buttons"><button type="button" class="big-button confirm__restart line-up__done">Done</button></div>
      </div>`;
    for (const button of this.element.querySelectorAll<HTMLElement>('.line-up__step')) {
      button.addEventListener('click', () => {
        // Safari doesn't move the focus to a button that's tapped, and the arrow keys need it in here.
        button.focus();
        this.step(Number(button.dataset.step));
      });
    }
    this.element.querySelector('.line-up__done')!.addEventListener('click', () => this.close());
    this.element.addEventListener('click', (event) => {
      if (event.target === this.element) this.close();
    });
    this.element.addEventListener('keydown', (event) => this.onKey(event));
    this.show();
  }

  focus(): void {
    this.element.querySelector<HTMLElement>('.line-up__done')!.focus();
  }

  private onKey(event: KeyboardEvent): void {
    if (event.key === 'Escape') this.close();
    else if (event.key === 'ArrowLeft') this.step(-1);
    else if (event.key === 'ArrowRight') this.step(1);
    else trapTab(event, this.element);
  }

  /** Round and round: after the last comes the first. */
  private step(by: number): void {
    const now = TO_SHOW.findIndex(({ id }) => id === this.level);
    this.level = TO_SHOW[(now + by + TO_SHOW.length) % TO_SHOW.length]!.id;
    this.show();
    this.element.querySelector('.line-up__aloud')!.textContent = `${LEVELS.find(({ id }) => id === this.level)!.name}. ${lineUpWords(this.level, this.difficulty)}`;
  }

  private show(): void {
    const { name, number, boss, prizeArt } = LEVELS.find(({ id }) => id === this.level)!;
    const groups = lineUp(this.level, this.difficulty);
    this.element.querySelector('.line-up__where')!.innerHTML = `<span class="line-up__number">${number === null || boss ? '★' : number}</span>${escapeHtml(name)}`;
    this.element.querySelector('.line-up__who')!.innerHTML = [
      boss ? `<p class="line-up__boss"><img src="${prizeUrl(prizeArt)}" alt=""><span>${escapeHtml(bossLine(this.level)!)}${groups.length > 0 ? ' These come to help:' : ''}</span></p>` : '',
      groups.length > 0 ? `<ul class="line-up__groups">${groups.map(groupHtml).join('')}</ul>` : '',
    ].join('');
  }

  private close(): void {
    this.element.remove();
    this.onClose();
  }
}
