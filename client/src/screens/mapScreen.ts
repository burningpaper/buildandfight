/**
 * The level map (design: "Pick a level" and "World 2"), one world at a time,
 * with a button to the other. World 1 is twelve stops along a winding road:
 * 1 to 6 left to right along the bottom, round the bend, 7 to 11 right to
 * left along the top, and last Clankosaurus. World 2 goes the same way, with
 * five along the bottom and five along the top. Halfway round World 1, on a short spur off the
 * bend, is a side stop: Big Grudge. Each stop shows its number, name and
 * prize; a boss's shows a star and its face.
 *
 * Open levels can be tapped. A level that isn't open yet has a padlock and
 * says which level opens it. Tapping it doesn't start anything, but it
 * wiggles and says why, so a child is never left wondering. One that isn't
 * built yet says "Coming soon".
 *
 * Along the bottom is who's waiting in the level being looked at, so players
 * can plan their weapons. The Robots button shows every level's
 * (ui/lineUpDialog.ts).
 *
 * The screen only shows things and reports taps. What is open, and what
 * happens on a tap (alone or together), is decided by whoever made it.
 */
import { DIFFICULTY_WORDS, type Difficulty } from '../../../shared/difficulty.ts';
import { DifficultyDialog } from '../ui/difficultyDialog.ts';
import { difficultyBars } from '../ui/difficultyPicker.ts';
import { bossLine, lineUp, lineUpWords } from '../ui/lineUp.ts';
import { LineUpDialog } from '../ui/lineUpDialog.ts';
import { robotFaceUrl } from '../ui/robotFaces.ts';
import { groupPicture } from '../ui/robotGroups.ts';
import { GROUP_NAMES } from '../../../shared/weaponStrengths.ts';
import { FIRST_LEVEL, LEVELS, ROAD, levelInfo, type LevelId, type LevelInfo, type World } from '../../../shared/level/levels.ts';
import { isBuilt } from '../../../shared/level/registry.ts';
import { openersOf } from '../../../shared/rules/levels.ts';
import { listNames } from '../game/friends.ts';
import type { SoundPlayer } from '../audio/soundPlayer.ts';
import { CACHE_CLOSED_URL, CACHE_OPEN_URL } from '../ui/cacheArt.ts';
import { escapeHtml, sentence } from '../ui/html.ts';
import { prizeUrl } from '../ui/prizeArt.ts';
import { soundButton } from '../ui/soundButton.ts';
import { chestsLeftIn } from '../ui/workbenchView.ts';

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
  // The night sky over the stadium, dark enough for his purple paint to stand out.
  'big-grudge': '#2a1f66',
  'sugar-rush': '#ff9fd0',
  'spooky-manor': '#54478a',
  'lost-temple': '#6fa877',
  'pirate-cove': '#2a8fc4',
  'crystal-caverns': '#3a3a8c',
  'robot-factory': '#56628c',
  'funfair-frenzy': '#a53f78',
  'pixel-planet': '#86329c',
  'castle-siege': '#5f6a94',
  mothership: '#26305c',
};

/** How much of the spur shows between the bend and the side stop, as a share of the stop's radius. */
const SPUR_IN_SIGHT = 0.3;

const PADLOCK = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10V7a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><rect x="4.5" y="10" width="15" height="11" rx="3" fill="currentColor"/></svg>`;
const STAR = '★';
const TICK = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

/**
 * The level whose finish opens this one. Along the road the first is enough:
 * it's the one you come to first. A side stop names every one that does.
 */
function opener(level: LevelInfo): string {
  const names = openersOf(level.id).map((id) => levelInfo(id).name);
  if (!names.length) return 'the level before';
  return level.side ? names.join(' or ') : names[0]!;
}

/** The stops along a world's road, in order. */
const roadOf = (world: World) => ROAD.filter((level) => level.world === world);

/** Where a stop sits: half the road along the bottom, half along the top, and a last column past the bend, between the rows. */
function cell(level: LevelInfo): { row: string; column: number } {
  const road = roadOf(level.world);
  const half = road.length / 2;
  if (level.side) return { row: '1 / -1', column: half + 1 };
  const at = road.indexOf(level);
  return at < half ? { row: '2', column: at + 1 } : { row: '1', column: road.length - at };
}

const WORLD_WORDS: Record<World, { title: string; line: string; go: string }> = {
  1: { title: 'Pick a level', line: 'Finish a level to open the next one', go: 'Back to World 1' },
  2: { title: 'World 2', line: 'Ten wilder levels for expert drivers', go: 'World 2' },
};

const otherWorld = (world: World): World => (world === 1 ? 2 : 1);

export interface MapView {
  open: ReadonlySet<LevelId>;
  finished: ReadonlySet<LevelId>;
  /** Playing together: each friend, and the level they're driving in, if any. */
  friends: { name: string; colour: string; level: LevelId | null }[];
  /** This player's own. */
  difficulty: Difficulty;
  /** Playing together: how hard the next level is, and because of whom. */
  playedAt: string | null;
  /** Purple chests this player has opened, and not filled again yet. */
  openedCaches: readonly string[];
  /** How hard a level picked now would be: the easiest of everyone's. */
  robotsAt: Difficulty;
}

/** Everything the stops show, as one string, to tell whether a redraw would change anything. */
function viewKey(view: MapView): string {
  return JSON.stringify([[...view.open].sort(), [...view.finished].sort(), view.friends, view.openedCaches, view.robotsAt]);
}

export interface MapScreenOptions {
  ui: HTMLElement;
  view: MapView;
  /** The level just left, if any: the map opens on the world it's in. */
  from?: LevelId;
  sounds: SoundPlayer;
  onPick(level: LevelId): void;
  onDifficulty(difficulty: Difficulty): void;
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
  /** The world on screen. */
  private world: World = 1;
  private howHard: DifficultyDialog | null = null;
  private whoWaits: LineUpDialog | null = null;
  /** The level whose robots are shown along the bottom. */
  private looking: LevelId | null = null;

  constructor(private readonly options: MapScreenOptions) {
    this.view = options.view;
    this.element.className = 'map';
    this.element.setAttribute('aria-labelledby', 'map-title');
    this.element.innerHTML = `
      <header class="map__top">
        <div class="map__words">
          <h1 class="map__title" id="map-title">Pick a level</h1>
          <p class="map__sub" aria-live="polite"></p>
        </div>
        <div class="map__buttons"><button type="button" class="soft-button map__world"></button><button type="button" class="soft-button map__difficulty"></button><button type="button" class="soft-button map__robots" aria-haspopup="dialog" aria-label="Robots in each level"><img src="${robotFaceUrl('zipbug')}" alt=""><span>Robots</span></button><button type="button" class="soft-button map__garage">Garage</button></div>
      </header>
      <div class="map__board">
        <svg class="map__road" aria-hidden="true"><path class="map__road-bed"/><path class="map__road-dots"/></svg>
        <ol class="map__stops"></ol>
      </div>
      <div class="map__foot">
        <p class="map__look" aria-hidden="true"></p>
        <p class="map__status" role="status" aria-live="polite"></p>
      </div>`;
    this.board = this.element.querySelector('.map__board')!;
    this.road = this.element.querySelector('.map__road')!;
    this.status = this.element.querySelector('.map__status')!;
    this.element.querySelector('.map__garage')!.addEventListener('click', () => options.onGarage());
    this.element.querySelector('.map__world')!.addEventListener('click', () => this.changeWorld());
    this.element.querySelector('.map__difficulty')!.addEventListener('click', () => this.askHowHard());
    this.element.querySelector('.map__robots')!.addEventListener('click', () => this.showRobots());
    this.element.querySelector('.map__buttons')!.append(soundButton(options.sounds));
    this.world = this.worldToShow();
    this.renderWorld();
    this.renderStops();
    this.renderDifficulty();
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
    const stopsChanged = viewKey(view) !== viewKey(this.view);
    this.view = view;
    this.renderDifficulty();
    if (!stopsChanged) return;
    this.renderWorld();
    this.renderStops();
    this.drawRoad();
    this.renderLook();
  }

  /** Say something under the map, such as who picked a level. */
  say(text: string): void {
    this.status.textContent = text;
  }

  destroy(): void {
    this.resize.disconnect();
    this.element.remove();
  }

  /** The world they were just in. Otherwise, or if finishing that level has just led to the other one, the newest level's. */
  private worldToShow(): World {
    const { from } = this.options;
    const newest = levelInfo(this.newestOpen() ?? FIRST_LEVEL);
    if (!from) return newest.world;
    const ledThere = this.options.view.finished.has(from) && openersOf(newest.id).includes(from);
    return ledThere ? newest.world : levelInfo(from).world;
  }

  /** To the other map, and back. */
  private changeWorld(): void {
    this.world = otherWorld(this.world);
    this.looking = null;
    this.say('');
    this.element.querySelector('.map__look')!.textContent = '';
    this.element.classList.remove('is-settled');
    this.renderWorld();
    this.renderDifficulty();
    this.renderStops();
    this.drawRoad();
  }

  /** The title, and the button to the other world: it shows the colours of any friends who are there. */
  private renderWorld(): void {
    const other = otherWorld(this.world);
    const there = this.view.friends.filter(({ level }) => level !== null && levelInfo(level).world === other);
    this.element.dataset.world = String(this.world);
    this.element.querySelector('.map__title')!.textContent = WORLD_WORDS[this.world].title;
    const button = this.element.querySelector('.map__world')!;
    const { go } = WORLD_WORDS[other];
    button.innerHTML = `${go.replace('Back to ', '<span class="map__back">Back to </span>')}${there.map(({ colour }) => `<span class="map__there" style="--partner:${colour}"></span>`).join('')}`;
    const names = listNames(there.map(({ name }) => name));
    button.setAttribute('aria-label', there.length ? `${go}. ${names} ${there.length === 1 ? 'is' : 'are'} there` : go);
  }

  private renderDifficulty(): void {
    const { difficulty, playedAt } = this.view;
    const { name } = DIFFICULTY_WORDS[difficulty];
    const button = this.element.querySelector('.map__difficulty')!;
    button.innerHTML = `${difficultyBars(difficulty)}${name}`;
    button.setAttribute('aria-label', `${name}. Change how hard it is`);
    const line = this.element.querySelector('.map__sub')!;
    const text = playedAt ?? WORLD_WORDS[this.world].line;
    if (line.textContent !== text) line.textContent = text;
    this.element.classList.toggle('is-together', playedAt !== null);
    this.howHard?.say(playedAt);
  }

  private askHowHard(): void {
    if (this.howHard) return;
    this.howHard = new DifficultyDialog(this.view.difficulty, this.view.playedAt, this.options.onDifficulty, () => {
      this.howHard = null;
      this.element.querySelector<HTMLElement>('.map__difficulty')!.focus();
    });
    this.element.append(this.howHard.element);
    this.howHard.focus();
  }

  private showRobots(): void {
    if (this.whoWaits) return;
    this.whoWaits = new LineUpDialog(this.looking ?? this.newestOpen() ?? FIRST_LEVEL, this.view.robotsAt, () => {
      this.whoWaits = null;
      this.element.querySelector<HTMLElement>('.map__robots')!.focus();
    });
    this.element.append(this.whoWaits.element);
    this.whoWaits.focus();
  }

  /** Pointing at a stop, or moving to it with the keyboard, shows its robots in place of whatever was said last. */
  private look(level: LevelId): void {
    if (this.looking === level) return;
    this.looking = level;
    this.say('');
    this.renderLook();
  }

  /** Screen readers have it in the stop's own label. */
  private renderLook(): void {
    if (!this.looking) return;
    const { looking, view } = this;
    const groups = lineUp(looking, view.robotsAt).map(({ group, count }) => `<span class="map__group">${groupPicture(group)}${count} ${GROUP_NAMES[group].toLowerCase()}</span>`);
    const words = isBuilt(looking) ? bossLine(looking) : `${levelInfo(looking).name} is coming soon.`;
    this.element.querySelector('.map__look')!.innerHTML = words ? escapeHtml(words) : `<b>${escapeHtml(levelInfo(looking).name)}</b>${groups.join('')}`;
  }

  private stateOf(id: LevelId): StopState {
    if (!isBuilt(id)) return 'soon';
    return this.view.open.has(id) ? 'open' : 'locked';
  }

  private renderStops(): void {
    const list = this.element.querySelector('.map__stops')!;
    const hadFocus = (document.activeElement as HTMLElement | null)?.dataset.level;
    const here = LEVELS.filter(({ world }) => world === this.world);
    list.replaceChildren(...here.map((level, i) => this.stop(level, i, here.length)));
    if (hadFocus) list.querySelector<HTMLButtonElement>(`[data-level="${hadFocus}"]`)?.focus();
  }

  private stop(level: LevelInfo, index: number, count: number): HTMLLIElement {
    const state = this.stateOf(level.id);
    const finished = this.view.finished.has(level.id);
    const newest = state === 'open' && !finished && level.id === this.newestOpen();
    const here = this.view.friends.filter((friend) => friend.level === level.id);
    const { row, column } = cell(level);
    const item = document.createElement('li');
    item.className = 'map__stop-cell';
    item.style.gridRow = row;
    item.style.gridColumn = String(column);
    item.style.setProperty('--i', String(index));
    if (index === count - 1) item.dataset.last = '';
    if (level.side) item.dataset.side = '';

    const note = state === 'locked' ? `Finish ${opener(level)}` : state === 'soon' ? 'Coming soon' : '';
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
        <span class="stop__number">${level.boss ? STAR : level.number}</span>
        ${finished ? `<span class="stop__badge stop__badge--done">${TICK}</span>` : ''}
        ${state !== 'open' ? `<span class="stop__badge stop__badge--lock">${PADLOCK}</span>` : ''}
        ${this.chestMarker(level.id)}
        ${here.length ? `<span class="stop__friends">${here.map(({ name, colour }) => `<span class="stop__friend" style="--partner:${colour}">${escapeHtml(name)}</span>`).join('')}</span>` : ''}
      </span>
      <span class="stop__label">
        <span class="stop__name">${escapeHtml(level.name)}</span>
        ${note ? `<span class="stop__note">${note}</span>` : ''}
      </span>`;
    button.addEventListener('click', () => this.tap(level, state, button));
    for (const looked of ['focus', 'pointerenter'] as const) button.addEventListener(looked, () => this.look(level.id));
    item.appendChild(button);
    return item;
  }

  /** How many purple chests are still shut, "2 of 3". With none left, the box is open and has a tick. */
  private chestMarker(level: LevelId): string {
    const chests = chestsLeftIn(level, this.view.openedCaches);
    if (!chests) return '';
    const empty = chests.left === 0;
    return `<span class="stop__chests${empty ? ' is-empty' : ''}"><img src="${empty ? CACHE_OPEN_URL : CACHE_CLOSED_URL}" alt="">${empty ? TICK : `<span>${chests.left}<span class="stop__chests-all"> of ${chests.all}</span></span>`}</span>`;
  }

  private label(level: LevelInfo, state: StopState, finished: boolean, friends: string, howMany: number): string {
    const parts = [
      `${level.boss ? 'Boss fight' : `Level ${level.number}`}, ${level.name}. ${sentence(level.change)}`,
      ...(level.prize === null ? [] : [`Prize: ${level.prize.toLowerCase()}.`]),
    ];
    parts.push(lineUpWords(level.id, this.view.robotsAt));
    if (state === 'soon') return [...parts.filter(Boolean), 'Coming soon.'].join(' ');
    if (finished) parts.push('Finished.');
    const chests = chestsLeftIn(level.id, this.view.openedCaches);
    if (chests) parts.push(chests.left === 0 ? 'You opened every purple chest here. Finish the level to fill them again.' : `${chests.left} of ${chests.all} purple chests to open.`);
    if (state === 'locked') parts.push(`Finish ${opener(level)} to open it.`);
    if (howMany > 0) parts.push(`${friends} ${howMany === 1 ? 'is' : 'are'} here.`);
    return parts.join(' ');
  }

  /** The furthest open level along the road: the one to play next, which gets a glow and the focus. A side stop never does. */
  private newestOpen(): LevelId | undefined {
    return [...ROAD].reverse().find((level) => this.view.open.has(level.id))?.id;
  }

  /** The newest level if it's on screen, or else the one just left. */
  private focusNewest(): void {
    const on = (id: LevelId | undefined) => id && this.element.querySelector<HTMLButtonElement>(`[data-level="${id}"]`);
    (on(this.newestOpen()) || on(this.options.from))?.focus({ preventScroll: true });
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

  /** Where a disc sits on the board once it has popped in: measured on the screen, one still popping is smaller and lower. */
  private middleOf(disc: HTMLElement): { x: number; y: number; r: number } {
    const r = disc.offsetWidth / 2;
    let [x, y] = [r, r];
    for (let at: HTMLElement | null = disc; at && at !== this.board; at = at.offsetParent as HTMLElement | null) {
      x += at.offsetLeft;
      y += at.offsetTop;
    }
    return { x, y, r };
  }

  /**
   * The road behind the stops, drawn through their middles: along the bottom,
   * round the bend, back along the top. In World 1 a spur goes off the bend to Big Grudge.
   */
  private drawRoad(): void {
    const centre = (id: LevelId) => this.middleOf(this.element.querySelector<HTMLElement>(`[data-level="${id}"] .stop__disc`)!);
    const { clientWidth: width, clientHeight: height } = this.board;
    const road = roadOf(this.world);
    const half = road.length / 2;
    const first = centre(road[0]!.id);
    const bottomEnd = centre(road[half - 1]!.id);
    const topStart = centre(road[half]!.id);
    const last = centre(road[road.length - 1]!.id);
    const sideStop = LEVELS.find((level) => level.side && level.world === this.world);
    const side = sideStop && centre(sideStop.id);
    // The bend swings out past the last stops, but leaves enough of the spur in sight to see that it's a road.
    const roadHalfWidth = parseFloat(getComputedStyle(this.road.querySelector('path')!).strokeWidth) / 2 || 20;
    const bulge = Math.min(bottomEnd.x + (bottomEnd.y - topStart.y) * 0.46, side ? side.x - side.r * (1 + SPUR_IN_SIGHT) - roadHalfWidth : width - roadHalfWidth);
    const middle = (bottomEnd.y + topStart.y) / 2;
    const d = `M${first.x} ${first.y}H${bottomEnd.x}Q${bulge} ${bottomEnd.y} ${bulge} ${middle}T${topStart.x} ${topStart.y}H${last.x}${side ? `M${bulge + roadHalfWidth} ${middle}L${side.x} ${side.y}` : ''}`;
    this.road.setAttribute('viewBox', `0 0 ${width} ${height}`);
    for (const path of this.road.querySelectorAll('path')) path.setAttribute('d', d);
  }
}
