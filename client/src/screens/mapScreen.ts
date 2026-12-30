/**
 * The level map (design: "Pick a level"). Twelve stops along a winding road:
 * 1 to 6 left to right along the bottom, round the bend, 7 to 11 right to
 * left along the top, and last the boss. Each stop shows its number, name and
 * prize; the boss's shows a star and its face.
 *
 * Open levels can be tapped. A level that isn't open yet has a padlock and
 * says which level opens it. Tapping it doesn't start anything, but it
 * wiggles and says why, so a child is never left wondering.
 *
 * The screen only shows things and reports taps. What is open, and what
 * happens on a tap (alone or together), is decided by whoever made it.
 */
import { LEVELS, levelInfo, type LevelId, type LevelInfo } from '../../../shared/level/levels.ts';
import type { PieceId } from '../../../shared/pieces.ts';
import { openedBy } from '../../../shared/rules/levels.ts';
import { listNames } from '../game/friends.ts';
import type { SoundPlayer } from '../audio/soundPlayer.ts';
import { CACHE_CLOSED_URL, CACHE_OPEN_URL } from '../ui/cacheArt.ts';
import { escapeHtml, sentence } from '../ui/html.ts';
import { prizeUrl } from '../ui/prizeArt.ts';
import { soundButton } from '../ui/soundButton.ts';
import { pieceHiddenIn } from '../ui/workbenchView.ts';

/** Each stop's colour, from the design. */
const STOP_COLOURS: Record<LevelId, string> = {
  'green-hills': '#48b98c',
  'whispering-woods': '#2f7a4a',
  'dusty-dunes': '#e8a850',
  'frozen-peak': '#8fc4f0',
  'train-yard': '#d4735e',
  'deep-sea': '#155a86',
  'giants-playroom': '#ff8a3d',
  'skyscraper-site': '#5a4fa8',
  'cloud-islands': '#6f8cf0',
  'moon-base': '#59608a',
  'dino-volcano': '#c43d2b',
  // The arena's purple sky, from the design's boss screen.
  clankosaurus: '#4b2a6b',
};

const PADLOCK = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10V7a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><rect x="4.5" y="10" width="15" height="11" rx="3" fill="currentColor"/></svg>`;
const STAR = '★';
const TICK = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

/** The level whose finish opens this one. */
function opener(level: LevelInfo): string {
  const before = openedBy(level.id);
  return before ? levelInfo(before).name : `level ${level.number - 1}`;
}

/** Where a stop sits on the 6-column, 2-row board. */
function cell(level: LevelInfo): { row: number; column: number } {
  return level.number <= 6 ? { row: 2, column: level.number } : { row: 1, column: 13 - level.number };
}

export interface MapView {
  open: ReadonlySet<LevelId>;
  finished: ReadonlySet<LevelId>;
  /** Playing together: each friend, and the level they're driving in, if any. */
  friends: { name: string; colour: string; level: LevelId | null }[];
}

/** Everything the stops show, as one string, to tell whether a redraw would change anything. */
function viewKey(view: MapView): string {
  return JSON.stringify([[...view.open].sort(), [...view.finished].sort(), view.friends]);
}

export interface MapScreenOptions {
  ui: HTMLElement;
  view: MapView;
  /** Weapon pieces this player has: each level that hides one says whether it's found. */
  foundPieces: readonly PieceId[];
  sounds: SoundPlayer;
  onPick(level: LevelId): void;
  onGarage(): void;
}

type StopState = 'open' | 'locked';

export class MapScreen {
  readonly element = document.createElement('section');
  private readonly board: HTMLElement;
  private readonly road: SVGSVGElement;
  private readonly status: HTMLElement;
  private readonly resize = new ResizeObserver(() => this.drawRoad());
  private view: MapView;
  private picked = false;

  constructor(private readonly options: MapScreenOptions) {
    this.view = options.view;
    this.element.className = 'map';
    this.element.setAttribute('aria-labelledby', 'map-title');
    this.element.innerHTML = `
      <header class="map__top">
        <div>
          <h1 class="map__title" id="map-title">Pick a level</h1>
          <p class="map__sub">Finish a level to open the next one</p>
        </div>
        <div class="map__buttons"><button type="button" class="soft-button map__garage">Garage</button></div>
      </header>
      <div class="map__board">
        <svg class="map__road" aria-hidden="true"><path class="map__road-bed"/><path class="map__road-dots"/></svg>
        <ol class="map__stops"></ol>
      </div>
      <p class="map__status" role="status" aria-live="polite"></p>`;
    this.board = this.element.querySelector('.map__board')!;
    this.road = this.element.querySelector('.map__road')!;
    this.status = this.element.querySelector('.map__status')!;
    this.element.querySelector('.map__garage')!.addEventListener('click', () => options.onGarage());
    this.element.querySelector('.map__buttons')!.append(soundButton(options.sounds));
    this.renderStops();
    options.ui.appendChild(this.element);
    this.resize.observe(this.board);
    this.focusNewest();
    // The stops pop in once; a redraw later on shouldn't make them pop again.
    this.board.addEventListener('animationend', (event) => {
      if ((event.target as HTMLElement).dataset.last !== undefined) this.element.classList.add('is-settled');
    });
  }

  /** New facts (a friend finished a level, or moved): redraw the stops. */
  update(view: MapView): void {
    // A pick the room didn't take up shouldn't leave the map stuck, even if nothing else changed.
    this.picked = false;
    if (viewKey(view) === viewKey(this.view)) return;
    this.view = view;
    this.renderStops();
    this.drawRoad();
  }

  /** Say something under the map, such as who picked a level. */
  say(text: string): void {
    this.status.textContent = text;
  }

  destroy(): void {
    this.resize.disconnect();
    this.element.remove();
  }

  private stateOf(id: LevelId): StopState {
    return this.view.open.has(id) ? 'open' : 'locked';
  }

  private renderStops(): void {
    const list = this.element.querySelector('.map__stops')!;
    const hadFocus = (document.activeElement as HTMLElement | null)?.dataset.level;
    list.replaceChildren(...LEVELS.map((level, i) => this.stop(level, i)));
    if (hadFocus) list.querySelector<HTMLButtonElement>(`[data-level="${hadFocus}"]`)?.focus();
  }

  private stop(level: LevelInfo, index: number): HTMLLIElement {
    const state = this.stateOf(level.id);
    const finished = this.view.finished.has(level.id);
    const newest = state === 'open' && !finished && level.id === this.newestOpen();
    const here = this.view.friends.filter((friend) => friend.level === level.id);
    const { row, column } = cell(level);
    const item = document.createElement('li');
    item.className = 'map__stop-cell';
    item.style.gridRow = String(row);
    item.style.gridColumn = String(column);
    item.style.setProperty('--i', String(index));
    if (index === LEVELS.length - 1) item.dataset.last = '';

    const note = state === 'locked' ? `Finish ${opener(level)}` : '';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `stop is-${state}${finished ? ' is-finished' : ''}${newest ? ' is-newest' : ''}`;
    button.dataset.level = level.id;
    button.style.setProperty('--stop', STOP_COLOURS[level.id]);
    if (state !== 'open') button.setAttribute('aria-disabled', 'true');
    button.setAttribute('aria-label', this.label(level, state, finished, listNames(here.map((friend) => friend.name)), here.length));
    button.innerHTML = `
      <span class="stop__disc">
        <img class="stop__prize" src="${prizeUrl(level.prizeArt)}" alt="">
        <span class="stop__number">${level.prize === null ? STAR : level.number}</span>
        ${finished ? `<span class="stop__badge stop__badge--done">${TICK}</span>` : ''}
        ${state !== 'open' ? `<span class="stop__badge stop__badge--lock">${PADLOCK}</span>` : ''}
        ${this.pieceMarker(level.id)}
        ${here.length ? `<span class="stop__friends">${here.map(({ name, colour }) => `<span class="stop__friend" style="--partner:${colour}">${escapeHtml(name)}</span>`).join('')}</span>` : ''}
      </span>
      <span class="stop__label">
        <span class="stop__name">${escapeHtml(level.name)}</span>
        ${note ? `<span class="stop__note">${note}</span>` : ''}
      </span>`;
    button.addEventListener('click', () => this.tap(level, state, button));
    item.appendChild(button);
    return item;
  }

  /** A purple box: shut while the weapon piece is still in it, open with a tick once it's found. */
  private pieceMarker(level: LevelId): string {
    const piece = pieceHiddenIn(level, this.options.foundPieces);
    if (!piece) return '';
    const found = piece === 'found';
    return `<span class="stop__piece${found ? ' is-found' : ''}"><img src="${found ? CACHE_OPEN_URL : CACHE_CLOSED_URL}" alt="">${found ? TICK : ''}</span>`;
  }

  private label(level: LevelInfo, state: StopState, finished: boolean, friends: string, howMany: number): string {
    const parts = [
      level.prize === null
        ? `Boss fight, ${level.name}. ${sentence(level.change)}`
        : `Level ${level.number}, ${level.name}. ${sentence(level.change)} Prize: ${level.prize.toLowerCase()}.`,
    ];
    if (finished) parts.push('Finished.');
    const piece = pieceHiddenIn(level.id, this.options.foundPieces);
    if (piece) parts.push(piece === 'found' ? 'You found the weapon piece here.' : 'A weapon piece is hidden here.');
    if (state === 'locked') parts.push(`Finish ${opener(level)} to open it.`);
    if (howMany > 0) parts.push(`${friends} ${howMany === 1 ? 'is' : 'are'} here.`);
    return parts.join(' ');
  }

  /** The furthest open level: the one to play next, which gets a glow and the focus. */
  private newestOpen(): LevelId | undefined {
    return [...LEVELS].reverse().find((level) => this.view.open.has(level.id))?.id;
  }

  private focusNewest(): void {
    const id = this.newestOpen();
    if (id) this.element.querySelector<HTMLButtonElement>(`[data-level="${id}"]`)?.focus({ preventScroll: true });
  }

  private tap(level: LevelInfo, state: StopState, button: HTMLButtonElement): void {
    if (state === 'open') {
      if (this.picked) return;
      this.picked = true;
      this.options.onPick(level.id);
      return;
    }
    this.say(`Finish ${opener(level)} to open ${level.name}.`);
    button.classList.remove('is-wiggling');
    void button.offsetWidth; // restart the animation
    button.classList.add('is-wiggling');
  }

  /** The road behind the stops, drawn through their middles: along the bottom, round the bend, back along the top. */
  private drawRoad(): void {
    const origin = this.board.getBoundingClientRect();
    const centre = (id: LevelId) => {
      const disc = this.element.querySelector(`[data-level="${id}"] .stop__disc`);
      const box = disc!.getBoundingClientRect();
      return { x: box.left + box.width / 2 - origin.left, y: box.top + box.height / 2 - origin.top };
    };
    const first = centre('green-hills');
    const bottomEnd = centre('deep-sea');
    const topStart = centre('giants-playroom');
    const last = centre('clankosaurus');
    // The bend swings out past the last stops, but never off the edge of the board.
    const roadHalfWidth = parseFloat(getComputedStyle(this.road.querySelector('path')!).strokeWidth) / 2 || 20;
    const bulge = Math.min(bottomEnd.x + (bottomEnd.y - topStart.y) * 0.46, origin.width - roadHalfWidth - 2);
    const middle = (bottomEnd.y + topStart.y) / 2;
    const d = `M${first.x} ${first.y}H${bottomEnd.x}Q${bulge} ${bottomEnd.y} ${bulge} ${middle}T${topStart.x} ${topStart.y}H${last.x}`;
    this.road.setAttribute('viewBox', `0 0 ${origin.width} ${origin.height}`);
    for (const path of this.road.querySelectorAll('path')) path.setAttribute('d', d);
  }
}
