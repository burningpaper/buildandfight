/**
 * "You did it!": the end of the boss fight. Everyone who fought is there with
 * the vehicle they built, under fireworks (still ones with Reduce Motion on).
 */
import type { Build } from '../../../shared/build.ts';
import { BOSS_WIN_LINE, BOSS_WIN_TITLE } from '../../../shared/names.ts';
import { escapeHtml } from './html.ts';
import { vehicleSvg } from './vehiclePreview.ts';

export interface Winner {
  name: string;
  colour: string;
  build: Build;
}

const SPARKS = 14;
/** Where each firework goes off, as shares of the screen, with its colour and size. */
const FIREWORKS = [
  { x: 14, y: 24, colour: 'var(--yellow)', reach: 92 },
  { x: 84, y: 20, colour: '#ff5d6c', reach: 104 },
  { x: 30, y: 12, colour: '#5ad1ff', reach: 70 },
  { x: 70, y: 11, colour: '#62e0a0', reach: 76 },
  { x: 8, y: 62, colour: '#ff8a5c', reach: 72 },
  { x: 92, y: 60, colour: '#c79bff', reach: 80 },
] as const;

function firework({ x, y, colour, reach }: (typeof FIREWORKS)[number], index: number): string {
  const sparks = Array.from({ length: SPARKS }, (_, i) => `<i style="--turn:${(360 / SPARKS) * i}deg"></i>`).join('');
  return `<div class="firework" style="left:${x}%;top:${y}%;--spark:${colour};--reach:${reach}px;--wait:${index * 0.42}s">${sparks}</div>`;
}

const winnerHtml = ({ name, colour, build }: Winner) => `
  <li class="boss-win__winner" style="--player:${colour}">
    <div class="boss-win__car" aria-hidden="true">${vehicleSvg(build, colour, 'boss-win__svg')}</div>
    <span class="boss-win__name">${escapeHtml(name)}</span>
  </li>`;

export class BossWin {
  readonly element = document.createElement('div');
  private readonly previousFocus = document.activeElement as HTMLElement | null;
  private closed = false;

  constructor(
    winners: readonly Winner[],
    private readonly onChoose: (choice: 'again' | 'garage') => void,
  ) {
    this.element.className = 'boss-win';
    this.element.setAttribute('role', 'dialog');
    this.element.setAttribute('aria-modal', 'true');
    this.element.setAttribute('aria-labelledby', 'boss-win-title');
    this.element.setAttribute('aria-describedby', 'boss-win-line');
    this.element.innerHTML = `
      <div class="boss-win__sky" aria-hidden="true">${FIREWORKS.map(firework).join('')}</div>
      <h2 class="boss-win__title" id="boss-win-title">${BOSS_WIN_TITLE}</h2>
      <p class="boss-win__line" id="boss-win-line">${BOSS_WIN_LINE}</p>
      <ul class="boss-win__winners">${winners.map(winnerHtml).join('')}</ul>
      <div class="boss-win__buttons">
        <button type="button" class="big-button" data-choice="again">Play again</button>
        <button type="button" class="big-button big-button--blue" data-choice="garage">Garage</button>
      </div>`;
    for (const button of this.buttons()) button.addEventListener('click', () => this.choose(button.dataset.choice as 'again' | 'garage'));
    this.element.addEventListener('keydown', this.onKey);
  }

  /** Call once it's in the page. */
  focus(): void {
    this.buttons()[0]!.focus();
  }

  close(): void {
    this.closed = true;
    this.element.removeEventListener('keydown', this.onKey);
    this.element.remove();
    this.previousFocus?.focus?.();
  }

  private buttons(): HTMLButtonElement[] {
    return [...this.element.querySelectorAll('button')];
  }

  /** Stays up until "Play again" has reached the server and the fight starts afresh. */
  private choose(choice: 'again' | 'garage'): void {
    if (this.closed) return;
    this.closed = true;
    this.onChoose(choice);
  }

  /** Tab stays inside the two buttons; Escape doesn't dismiss: the fight is over. */
  private readonly onKey = (event: KeyboardEvent): void => {
    if (event.key !== 'Tab') return;
    event.preventDefault();
    const [again, garage] = this.buttons();
    (document.activeElement === again ? garage : again)!.focus();
  };
}
