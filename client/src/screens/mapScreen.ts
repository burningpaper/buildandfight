/**
 * The level map (design: "Pick a level"). Eleven stops along a winding road:
 * 1 to 6 left to right along the bottom, round the bend, 7 to 11 right to
 * left along the top. Each stop shows its number, name and prize.
 *
 * Open levels can be tapped. A built level that isn't open yet has a padlock
 * and says which level opens it; a level that isn't built says "Coming
 * soon". Tapping a closed stop doesn't start anything, but it wiggles and
 * says why, so a child is never left wondering.
 *
 * The screen only shows things and reports taps. What is open, and what
 * happens on a tap (alone or together), is decided by whoever made it.
 */
import { LEVELS, type LevelId, type LevelInfo } from '../../../shared/level/levels.ts';
import { isBuilt } from '../../../shared/level/registry.ts';
import { escapeHtml } from '../ui/html.ts';

const PRIZES = import.meta.glob('../../../art/prizes/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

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
};

const PADLOCK = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10V7a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><rect x="4.5" y="10" width="15" height="11" rx="3" fill="currentColor"/></svg>`;
const TICK = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

function prizeUrl(name: string): string {
  const svg = PRIZES[`../../../art/prizes/${name}.svg`];
  if (!svg) throw new Error(`no prize picture ${name}`);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.replaceAll('currentColor', '#ff7a1a'))}`;
}

/**
 * The level whose finish opens this one: the built level before it. Levels
 * in between that aren't built yet are skipped (shared/rules/levels.ts).
 */
function opener(level: LevelInfo): string {
  const before = LEVELS.slice(0, level.number - 1).filter((l) => isBuilt(l.id));
  return before[before.length - 1]?.name ?? `level ${level.number - 1}`;
}

/** Where a stop sits on the 6-column, 2-row board. */
function cell(level: LevelInfo): { row: number; column: number } {
  return level.number <= 6 ? { row: 2, column: level.number } : { row: 1, column: 13 - level.number };
}

export interface MapView {
  open: ReadonlySet<LevelId>;
  finished: ReadonlySet<LevelId>;
  /** Playing together: the other player, and the level they're driving in, if any. */
  partner: { name: string; colour: string; level: LevelId | null } | null;
}

/** Everything the stops show, as one string, to tell whether a redraw would change anything. */
function viewKey(view: MapView): string {
  return JSON.stringify([[...view.open].sort(), [...view.finished].sort(), view.partner]);
}

export interface MapScreenOptions {
  ui: HTMLElement;
  view: MapView;
  onPick(level: LevelId): void;
  onGarage(): void;
}

type StopState = 'open' | 'locked' | 'soon';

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
        <button type="button" class="soft-button map__garage">Garage</button>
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
    this.renderStops();
    options.ui.appendChild(this.element);
    this.resize.observe(this.board);
    this.focusNewest();
    // The stops pop in once; a redraw later on shouldn't make them pop again.
    this.board.addEventListener('animationend', (event) => {
      if ((event.target as HTMLElement).dataset.last !== undefined) this.element.classList.add('is-settled');
    });
  }

  /** New facts (the other player finished a level, or moved): redraw the stops. */
  update(view: MapView): void {
    if (viewKey(view) === viewKey(this.view)) return;
    this.view = view;
    // A pick the room didn't take up shouldn't leave the map stuck.
    this.picked = false;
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
    if (this.view.open.has(id)) return 'open';
    return isBuilt(id) ? 'locked' : 'soon';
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
    const partnerHere = this.view.partner?.level === level.id ? this.view.partner : null;
    const { row, column } = cell(level);
    const item = document.createElement('li');
    item.className = 'map__stop-cell';
    item.style.gridRow = String(row);
    item.style.gridColumn = String(column);
    item.style.setProperty('--i', String(index));
    if (index === LEVELS.length - 1) item.dataset.last = '';

    const note = state === 'soon' ? 'Coming soon' : state === 'locked' ? `Finish ${opener(level)}` : '';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `stop is-${state}${finished ? ' is-finished' : ''}${newest ? ' is-newest' : ''}`;
    button.dataset.level = level.id;
    button.style.setProperty('--stop', STOP_COLOURS[level.id]);
    if (state !== 'open') button.setAttribute('aria-disabled', 'true');
    button.setAttribute('aria-label', this.label(level, state, finished, partnerHere?.name));
    button.innerHTML = `
      <span class="stop__disc">
        <img class="stop__prize" src="${prizeUrl(level.prizeArt)}" alt="">
        <span class="stop__number">${level.number}</span>
        ${finished ? `<span class="stop__badge stop__badge--done">${TICK}</span>` : ''}
        ${state !== 'open' ? `<span class="stop__badge stop__badge--lock">${PADLOCK}</span>` : ''}
        ${partnerHere ? `<span class="stop__partner" style="--partner:${partnerHere.colour}">${escapeHtml(partnerHere.name)}</span>` : ''}
      </span>
      <span class="stop__label">
        <span class="stop__name">${escapeHtml(level.name)}</span>
        ${note ? `<span class="stop__note">${note}</span>` : ''}
      </span>`;
    button.addEventListener('click', () => this.tap(level, state, button));
    item.appendChild(button);
    return item;
  }

  private label(level: LevelInfo, state: StopState, finished: boolean, partner?: string): string {
    const parts = [`Level ${level.number}, ${level.name}. ${level.change}. Prize: ${level.prize.toLowerCase()}.`];
    if (finished) parts.push('Finished.');
    if (state === 'locked') parts.push(`Finish ${opener(level)} to open it.`);
    if (state === 'soon') parts.push('Coming soon.');
    if (partner) parts.push(`${partner} is here.`);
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
    this.say(state === 'soon' ? `${level.name} is coming soon.` : `Finish ${opener(level)} to open ${level.name}.`);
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
    const last = centre('dino-volcano');
    // The bend swings out past the last stops, but never off the edge of the board.
    const roadHalfWidth = parseFloat(getComputedStyle(this.road.querySelector('path')!).strokeWidth) / 2 || 20;
    const bulge = Math.min(bottomEnd.x + (bottomEnd.y - topStart.y) * 0.46, origin.width - roadHalfWidth - 2);
    const middle = (bottomEnd.y + topStart.y) / 2;
    const d = `M${first.x} ${first.y}H${bottomEnd.x}Q${bulge} ${bottomEnd.y} ${bulge} ${middle}T${topStart.x} ${topStart.y}H${last.x}`;
    this.road.setAttribute('viewBox', `0 0 ${origin.width} ${origin.height}`);
    for (const path of this.road.querySelectorAll('path')) path.setAttribute('d', d);
  }
}
