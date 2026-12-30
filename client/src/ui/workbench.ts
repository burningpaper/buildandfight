/**
 * The workbench (Stage 101): both weapons a player can build, each a dark
 * shape that fills with colour as its pieces are found. A missing piece says
 * which level to look in. With a full set, "Build it!" asks the server; when
 * its answer comes the weapon is theirs, and "Fit it" takes it to the garage.
 *
 * It opens over the garage as a dialog: Escape or the cross closes it.
 */
import { PARTS } from '../../../shared/parts.ts';
import { WEAPON_IDS, type PieceId, type WeaponId } from '../../../shared/pieces.ts';
import type { ProfileClient } from '../net/profileClient.ts';
import { CACHE_CLOSED_URL } from './cacheArt.ts';
import { escapeHtml } from './html.ts';
import { partIconUrl } from './partIcons.ts';
import { pieceUrl } from './pieceArt.ts';
import { markPiecesSeen, seenPieces } from './seenPieces.ts';
import { trapTab } from './trapTab.ts';
import { benchWeapon, newPieces, pieceCount, type BenchPiece, type BenchWeapon } from './workbenchView.ts';

/** Longer than this without an answer, and something is wrong. */
const ANSWER_MS = 8000;
const NO_ANSWER = "That didn't work. Check the game is still running on the computer, then try again.";
const HOW_IT_WORKS = 'Weapon pieces hide in purple boxes. Find them all to build a weapon!';

export interface WorkbenchOptions {
  player: ProfileClient;
  /** Shown first, where there's only room for one. */
  first?: WeaponId;
  /** "Fit it": a weapon they have, to put on the vehicle. */
  onFit(weapon: WeaponId): void;
  onClose(): void;
}

export class Workbench {
  readonly element = document.createElement('div');
  /** Found since they last looked. */
  private readonly fresh: PieceId[];
  private readonly stopListening: () => void;
  /** Asked for, and not in the player's parts yet. A late answer still counts. */
  private readonly asked = new Set<WeaponId>();
  private waiting: { weapon: WeaponId; timer: ReturnType<typeof setTimeout> } | null = null;

  constructor(private readonly options: WorkbenchOptions) {
    const { profile } = options.player;
    this.fresh = newPieces(profile.foundPieces, seenPieces(profile));
    markPiecesSeen(profile);
    this.element.className = 'bench-backdrop';
    this.element.innerHTML = `
      <div class="bench" role="dialog" aria-modal="true" aria-labelledby="bench-title" aria-describedby="bench-says">
        <header class="bench__head">
          <h2 class="bench__title" id="bench-title">Workbench</h2>
          <p class="bench__says"><img src="${CACHE_CLOSED_URL}" alt=""><span id="bench-says" role="status">${HOW_IT_WORKS}</span></p>
          <button type="button" class="soft-button bench__close" aria-label="Close the workbench">
            <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M6 6L18 18M18 6L6 18" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/></svg>
          </button>
        </header>
        <div class="bench__weapons" data-scroll>${WEAPON_IDS.map((id) => this.card(id)).join('')}</div>
      </div>`;
    this.element.querySelector('.bench__close')!.addEventListener('click', () => options.onClose());
    this.element.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') options.onClose();
      else trapTab(event, this.element);
    });
    for (const id of WEAPON_IDS) this.partOf(id, '.bench-card__button').addEventListener('click', () => this.tap(id));
    for (const id of WEAPON_IDS) this.render(id);
    this.stopListening = options.player.onChange(() => this.playerChanged());
  }

  /** Call once it's in the page. */
  focus(): void {
    this.partOf(this.options.first ?? this.mostUseful(), '.bench-card__button').focus({ preventScroll: true });
    this.cardOf(this.options.first ?? this.mostUseful()).scrollIntoView({ block: 'nearest' });
  }

  destroy(): void {
    this.stopWaiting();
    this.stopListening();
    this.element.remove();
  }

  // ------------------------------------------------------------ building

  private tap(id: WeaponId): void {
    const { state, pieces, found } = benchWeapon(this.options.player.profile, id);
    if (state === 'built') return this.options.onFit(id);
    if (state === 'ready') return this.build(id);
    const left = pieces.length - found;
    this.say(`${left} more ${left === 1 ? 'piece' : 'pieces'} to find. Look in ${pieces.find((piece) => !piece.found)!.level}.`);
    this.replay(this.partOf(id, '.bench-card__button'), 'shake');
  }

  private build(id: WeaponId): void {
    if (this.waiting) return;
    this.asked.add(id);
    // No use waiting for an answer to something that never left.
    if (!this.options.player.buildWeapon(id)) return this.say(NO_ANSWER);
    this.say(`Building the ${PARTS[id].name.toLowerCase()}…`);
    this.waiting = {
      weapon: id,
      timer: setTimeout(() => {
        this.stopWaiting();
        this.say(NO_ANSWER);
        this.render(id);
      }, ANSWER_MS),
    };
    this.render(id);
  }

  private playerChanged(): void {
    const { player } = this.options;
    markPiecesSeen(player.profile);
    const built = [...this.asked].filter((id) => player.owned().has(id));
    if (this.waiting && built.includes(this.waiting.weapon)) this.stopWaiting();
    for (const id of WEAPON_IDS) this.render(id);
    for (const id of built) this.celebrate(id);
  }

  private celebrate(id: WeaponId): void {
    this.asked.delete(id);
    this.say(`You built the ${PARTS[id].name.toLowerCase()}!`);
    this.replay(this.cardOf(id), 'is-celebrating');
    this.partOf(id, '.bench-card__button').focus({ preventScroll: true });
  }

  private stopWaiting(): void {
    if (this.waiting) clearTimeout(this.waiting.timer);
    this.waiting = null;
  }

  // ------------------------------------------------------------ drawing

  /** The one to look at first: ready to build, or with something new in it. */
  private mostUseful(): WeaponId {
    const { profile } = this.options.player;
    const weapons = WEAPON_IDS.map((id) => benchWeapon(profile, id));
    const useful =
      weapons.find((weapon) => weapon.state === 'ready') ??
      weapons.find((weapon) => weapon.pieces.some((piece) => this.fresh.includes(piece.id))) ??
      weapons.find((weapon) => weapon.state === 'collecting');
    return useful?.id ?? WEAPON_IDS[0]!;
  }

  private card(id: WeaponId): string {
    const picture = partIconUrl(id, this.options.player.profile.colour);
    return `
      <section class="bench-card" data-weapon="${id}" aria-labelledby="bench-${id}">
        <div class="bench-card__head">
          <h3 class="bench-card__name" id="bench-${id}">${escapeHtml(PARTS[id].name)}</h3>
          <span class="bench-card__count"></span>
        </div>
        <div class="bench-card__stage">
          <div class="bench-card__weapon" aria-hidden="true">
            <div class="bench-card__rays"></div>
            <img class="bench-card__shape" src="${picture}" alt="">
            <img class="bench-card__colour" src="${picture}" alt="">
          </div>
          <ul class="bench-card__pieces"></ul>
        </div>
        <button type="button" class="big-button bench-card__button"></button>
      </section>`;
  }

  private render(id: WeaponId): void {
    const weapon = benchWeapon(this.options.player.profile, id);
    const building = this.waiting?.weapon === id;
    const card = this.cardOf(id);
    for (const state of ['collecting', 'ready', 'built'] as const) card.classList.toggle(`is-${state}`, weapon.state === state);
    card.classList.toggle('is-building', building);
    card.style.setProperty('--filled', `${(weapon.found / weapon.pieces.length) * 100}%`);
    this.partOf(id, '.bench-card__count').textContent = weapon.state === 'built' ? 'Built!' : `${pieceCount(weapon)} pieces`;
    const pieces = weapon.pieces.map((piece) => this.piece(piece)).join('');
    const list = this.partOf(id, '.bench-card__pieces');
    if (list.dataset.drawn !== pieces) {
      list.dataset.drawn = pieces;
      list.innerHTML = pieces;
    }
    const button = this.partOf(id, '.bench-card__button');
    button.textContent = building ? 'Building…' : buttonText(weapon);
    button.setAttribute('aria-disabled', String(building || weapon.state === 'collecting'));
    button.setAttribute('aria-label', `${weapon.name}: ${button.textContent}`);
  }

  private piece({ id, name, level, found }: BenchPiece): string {
    const words = found
      ? `<span class="bench-piece__name">${escapeHtml(name)}</span>`
      : `<span class="visually-hidden">Missing piece. </span><span class="bench-piece__look">Look in</span> <span class="bench-piece__name">${escapeHtml(level)}</span>`;
    const isNew = found && this.fresh.includes(id);
    return `<li class="bench-piece ${found ? 'is-found' : 'is-missing'}${isNew ? ' is-new' : ''}">
      <img src="${pieceUrl(id)}" alt="" draggable="false"><span class="bench-piece__words">${words}</span></li>`;
  }

  private cardOf(id: WeaponId): HTMLElement {
    return this.element.querySelector<HTMLElement>(`[data-weapon="${id}"]`)!;
  }

  private partOf(id: WeaponId, selector: string): HTMLElement {
    return this.cardOf(id).querySelector<HTMLElement>(selector)!;
  }

  private say(text: string): void {
    this.element.querySelector('#bench-says')!.textContent = text;
  }

  private replay(element: HTMLElement, animation: string): void {
    element.classList.remove(animation);
    void element.offsetWidth;
    element.classList.add(animation);
  }
}

function buttonText({ state, pieces, found }: BenchWeapon): string {
  if (state === 'built') return 'Fit it';
  return state === 'ready' ? 'Build it!' : `${pieces.length - found} more to find`;
}
