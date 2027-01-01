/**
 * The Weapons page of the workbench (Stages 101 and 133): every weapon a
 * player can build, in a list to choose from, and the chosen one beside it, a
 * dark shape that fills with colour as its pieces are found.
 *
 * Any purple chest can have any piece, so a missing one can't say where to
 * look. Instead the player says which weapon comes next, with a star, and its
 * pieces turn up most. With a full set, "Build it!" asks the server; when its
 * answer comes the weapon is theirs, and "Fit it" takes it to the garage.
 */
import { PARTS } from '../../../shared/parts.ts';
import { WEAPON_IDS, isWeaponId, type PieceId, type WeaponId } from '../../../shared/pieces.ts';
import { NO_ANSWER, TICK, Waiting, replay, weaponPicture, type BenchPage, type BenchPageOptions } from './benchPage.ts';
import { escapeHtml } from './html.ts';
import { pieceUrl } from './pieceArt.ts';
import { markPiecesSeen } from './seenPieces.ts';
import { benchWeapon, pieceCount, piecesLeft, type BenchPiece, type BenchWeapon } from './workbenchView.ts';

const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6l2.9 6 6.5.9-4.7 4.6 1.1 6.6L12 17.6l-5.8 3.1 1.1-6.6L2.6 9.5l6.5-.9z" fill="currentColor"/></svg>';

export interface WeaponsPageOptions extends BenchPageOptions {
  /** Shown first. */
  first: WeaponId;
  /** Pieces found since they last looked. */
  fresh: readonly PieceId[];
  /** "Fit it": a weapon they have, to put on the vehicle. */
  onFit(weapon: WeaponId): void;
}

export class WeaponsPage implements BenchPage {
  readonly element = document.createElement('div');
  readonly hint = 'Any purple chest can have a piece. Your ★ weapon’s pieces turn up most. Reach the gate and the chests fill again!';
  /** The weapon shown large. */
  private shown: WeaponId;
  /** Asked for, and not in the player's parts yet. A late answer still counts. */
  private readonly asked = new Set<WeaponId>();
  private readonly waiting = new Waiting<WeaponId>();

  constructor(private readonly options: WeaponsPageOptions) {
    this.shown = options.first;
    this.element.className = 'bench__body';
    this.element.innerHTML = `
      <div class="bench__list" role="radiogroup" aria-label="Weapons" data-scroll>${WEAPON_IDS.map((id) => this.card(id)).join('')}</div>
      <section class="bench-show" aria-labelledby="bench-name" data-scroll></section>`;
    this.element.querySelector('.bench__list')!.addEventListener('change', (event) => {
      const { value } = event.target as HTMLInputElement;
      if (isWeaponId(value)) this.show(value);
    });
    this.show(this.shown);
    this.renderCards();
  }

  focus(): void {
    // They're looking now, so none of these is news the next time.
    markPiecesSeen(this.options.player.profile);
    this.button.focus({ preventScroll: true });
    this.cardOf(this.shown).scrollIntoView({ block: 'nearest' });
  }

  destroy(): void {
    this.waiting.stop();
  }

  // ------------------------------------------------------------ choosing and building

  /** Another weapon goes up large. */
  private show(id: WeaponId): void {
    this.shown = id;
    this.radioOf(id).checked = true;
    this.element.querySelector('.bench-show')!.innerHTML = this.showing(id);
    this.button.addEventListener('click', () => this.tap(id));
    this.renderShown();
  }

  private tap(id: WeaponId): void {
    const weapon = benchWeapon(this.options.player.profile, id);
    if (weapon.state === 'built') return this.options.onFit(id);
    if (weapon.state === 'ready') return this.build(id);
    if (!weapon.isNext) {
      this.options.player.setGoal(id);
      this.options.say(`The ${weapon.name.toLowerCase()} is next! ${piecesLeft(weapon)}.`);
      return;
    }
    this.options.say(`${piecesLeft(weapon)}. Look in any purple chest!`);
  }

  private build(id: WeaponId): void {
    if (this.waiting.asked) return;
    this.asked.add(id);
    // No use waiting for an answer to something that never left.
    if (!this.options.player.buildWeapon(id)) return this.options.say(NO_ANSWER);
    this.options.say(`Building the ${PARTS[id].name.toLowerCase()}…`);
    this.waiting.start(id, () => {
      this.options.say(NO_ANSWER);
      this.renderShown();
    });
    this.renderShown();
  }

  refresh(): void {
    const { player } = this.options;
    if (!this.element.hidden) markPiecesSeen(player.profile);
    const built = [...this.asked].filter((id) => player.owned().has(id));
    if (this.waiting.asked && built.includes(this.waiting.asked)) this.waiting.stop();
    this.renderCards();
    this.renderShown();
    for (const id of built) this.celebrate(id);
  }

  private celebrate(id: WeaponId): void {
    this.asked.delete(id);
    if (this.shown !== id) this.show(id);
    this.options.say(`You built the ${PARTS[id].name.toLowerCase()}!`);
    replay(this.element.querySelector('.bench-show')!, 'is-celebrating');
    this.button.focus({ preventScroll: true });
  }

  // ------------------------------------------------------------ the list

  private card(id: WeaponId): string {
    return `
      <label class="bench-card" data-weapon="${id}">
        <input type="radio" name="bench-weapon" value="${id}">
        <span class="bench-card__picture">${weaponPicture(id, this.options.player.colour)}</span>
        <span class="bench-card__words"><span class="bench-card__name">${escapeHtml(PARTS[id].name)}</span><span class="bench-card__count"></span></span>
        <span class="bench-card__star">${STAR}</span>
      </label>`;
  }

  private renderCards(): void {
    for (const id of WEAPON_IDS) {
      const weapon = benchWeapon(this.options.player.profile, id);
      const card = this.cardOf(id);
      this.dress(card, weapon);
      const isNew = weapon.state === 'collecting' && weapon.pieces.some((piece) => this.options.fresh.includes(piece.id));
      card.classList.toggle('is-new', isNew);
      card.querySelector('.bench-card__count')!.innerHTML = cardCount(weapon, isNew);
      this.radioOf(id).setAttribute('aria-label', cardLabel(weapon, isNew));
    }
  }

  // ------------------------------------------------------------ the one shown large

  private showing(id: WeaponId): string {
    return `
      <div class="bench-show__head">
        <h3 class="bench-show__name" id="bench-name">${escapeHtml(PARTS[id].name)}</h3>
        <span class="bench-show__count"></span>
        <p class="bench-show__does">${escapeHtml(PARTS[id].does)}</p>
      </div>
      <div class="bench-show__picture" aria-hidden="true"><div class="bench-show__rays"></div>${weaponPicture(id, this.options.player.colour)}</div>
      <ul class="bench-show__pieces"></ul>
      <button type="button" class="big-button bench-show__button"></button>`;
  }

  private renderShown(): void {
    const weapon = benchWeapon(this.options.player.profile, this.shown);
    const building = this.waiting.asked === this.shown;
    const show = this.element.querySelector<HTMLElement>('.bench-show')!;
    this.dress(show, weapon);
    show.classList.toggle('is-building', building);
    show.querySelector('.bench-show__count')!.textContent = weapon.state === 'built' ? 'Built!' : `${pieceCount(weapon)} pieces`;
    const pieces = weapon.pieces.map((piece) => this.piece(piece)).join('');
    const list = show.querySelector<HTMLElement>('.bench-show__pieces')!;
    // Only when something is different, or a new piece would drop in again and again.
    if (list.dataset.drawn !== pieces) {
      list.dataset.drawn = pieces;
      list.innerHTML = pieces;
    }
    this.button.innerHTML = building ? 'Building…' : buttonText(weapon);
    this.button.setAttribute('aria-disabled', String(building || (weapon.state === 'collecting' && weapon.isNext)));
    this.button.setAttribute('aria-label', `${weapon.name}: ${this.button.textContent}`);
  }

  private piece({ id, name, found }: BenchPiece): string {
    const isNew = found && this.options.fresh.includes(id);
    return `<li class="bench-piece ${found ? 'is-found' : 'is-missing'}${isNew ? ' is-new' : ''}">
      <span class="bench-piece__picture"><img src="${pieceUrl(id)}" alt="" draggable="false"><span class="bench-piece__mark" aria-hidden="true">${found ? TICK : '?'}</span></span>
      <span class="bench-piece__name">${found ? '' : '<span class="visually-hidden">Still to find: </span>'}${escapeHtml(name)}</span></li>`;
  }

  // ------------------------------------------------------------ both

  private dress(element: HTMLElement, weapon: BenchWeapon): void {
    for (const state of ['collecting', 'ready', 'built'] as const) element.classList.toggle(`is-${state}`, weapon.state === state);
    element.classList.toggle('is-next', weapon.isNext);
    element.style.setProperty('--filled', `${(weapon.found / weapon.pieces.length) * 100}%`);
  }

  private get button(): HTMLButtonElement {
    return this.element.querySelector<HTMLButtonElement>('.bench-show__button')!;
  }

  private cardOf(id: WeaponId): HTMLElement {
    return this.element.querySelector<HTMLElement>(`[data-weapon="${id}"]`)!;
  }

  private radioOf(id: WeaponId): HTMLInputElement {
    return this.cardOf(id).querySelector('input')!;
  }
}

function buttonText({ state, isNext }: BenchWeapon): string {
  if (state === 'built') return 'Fit it';
  if (state === 'ready') return 'Build it!';
  return isNext ? `${STAR}Next up` : 'Work towards this';
}

function cardCount(weapon: BenchWeapon, isNew: boolean): string {
  if (weapon.state === 'built') return `${TICK}Built!`;
  if (weapon.state === 'ready') return 'Build it!';
  return `${pieceCount(weapon)}${isNew ? '<span class="bench-card__new">New!</span>' : ''}`;
}

function cardLabel(weapon: BenchWeapon, isNew: boolean): string {
  const how = { built: 'built', ready: 'ready to build', collecting: `${pieceCount(weapon)} pieces` }[weapon.state];
  return [weapon.name, how, ...(isNew ? ['new piece'] : []), ...(weapon.isNext ? ['next up'] : [])].join(', ');
}
