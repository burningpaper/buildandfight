/**
 * The Ammo page of the workbench (Stage 149). Every weapon the player has
 * built is in a list, each with its gauge. The chosen one is beside it with
 * the two steps that fill it: two parts make a box of ammo, and Reload loads
 * the box. There's no reloading anywhere else.
 *
 * As with building, the server decides: a button waits for its answer, and
 * the gauge only moves once it comes. Nothing built yet? Then it says what to
 * do first.
 */
import { RELOADS, type WeaponAmmo } from '../../../shared/ammo.ts';
import { PARTS } from '../../../shared/parts.ts';
import { isWeaponId, type WeaponId } from '../../../shared/pieces.ts';
import { weaponKinds } from '../../../shared/rules/build.ts';
import { ammoPartUrl, chargeUrl } from './ammoArt.ts';
import { gaugeHtml, gaugeWords } from './ammoGauge.ts';
import { benchAmmo, reloadsLeft, weaponToLoad, weaponsToLoad, type AmmoPartCount, type BenchAmmo } from './ammoPageView.ts';
import { NO_ANSWER, Waiting, replay, weaponPicture, type BenchPage, type BenchPageOptions } from './benchPage.ts';
import { CACHE_CLOSED_URL } from './cacheArt.ts';
import { escapeHtml } from './html.ts';

export interface AmmoPageOptions extends BenchPageOptions {
  /** Shown first. Without it, whichever needs something most. */
  first?: WeaponId;
  /** Nothing is built yet, and they want to see what they could build. */
  onSeeWeapons(): void;
}

type Job = 'make' | 'reload';

/** Something asked of the server, and how things were before, to know when it's done. */
interface Asked {
  job: Job;
  weapon: WeaponId;
  charges: number;
  ammo: WeaponAmmo;
}

const RULES = `
  <ul class="ammo-rules">
    <li>Blue boxes have ammo for weapons you've built.</li>
    <li>You can reload a weapon ${RELOADS} times.</li>
    <li>After that it's ruined, and its pieces go back in the purple chests.</li>
  </ul>`;

const PIP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 2L5 13.5H11L10 22L19 9.5H13Z" fill="currentColor"/></svg>';

export class AmmoPage implements BenchPage {
  readonly element = document.createElement('div');
  readonly hint = 'Two parts make ammo. Then hit Reload! Parts are in the blue boxes.';
  /** The weapon shown large. Null while there isn't one. */
  private shown: WeaponId | null;
  /** The weapons the list was drawn with. */
  private listed = '';
  /** A late answer still counts. */
  private asked: Asked[] = [];
  private readonly waiting = new Waiting<Asked>();

  constructor(private readonly options: AmmoPageOptions) {
    this.element.className = 'bench__body bench__body--ammo';
    const { first } = options;
    this.shown = first && benchAmmo(this.profile, first) ? first : weaponToLoad(this.profile, this.aboard);
    this.element.addEventListener('change', (event) => {
      const { value } = event.target as HTMLInputElement;
      if (isWeaponId(value)) this.show(value);
    });
    this.element.addEventListener('click', (event) => this.onClick(event.target as Element));
    this.render();
  }

  focus(): void {
    this.mainButton?.focus({ preventScroll: true });
    if (this.shown) this.cardOf(this.shown).scrollIntoView({ block: 'nearest' });
  }

  destroy(): void {
    this.waiting.stop();
  }

  refresh(): void {
    const answered = this.asked.filter((asked) => this.isDone(asked));
    this.asked = this.asked.filter((asked) => !answered.includes(asked));
    if (this.waiting.asked && answered.includes(this.waiting.asked)) this.waiting.stop();
    this.render();
    for (const asked of answered) this.celebrate(asked);
  }

  private get profile() {
    return this.options.player.profile;
  }

  private get aboard() {
    return weaponKinds(this.profile.build);
  }

  // ------------------------------------------------------------ making and reloading

  private onClick(target: Element): void {
    if (target.closest('.ammo-none__go')) return this.options.onSeeWeapons();
    const job = target.closest<HTMLElement>('[data-job]')?.dataset.job as Job | undefined;
    if (job) this.tap(job);
  }

  private tap(job: Job): void {
    const weapon = this.shown && benchAmmo(this.profile, this.shown);
    if (!weapon || this.waiting.asked) return;
    const can = job === 'make' ? weapon.canMake : weapon.canReload;
    if (can) this.ask(job, weapon.id);
    else this.options.say(job === 'make' ? weapon.whyNotMake : weapon.whyNotReload);
  }

  private ask(job: Job, weapon: WeaponId): void {
    const { player, say } = this.options;
    const asked: Asked = { job, weapon, charges: this.profile.charges[weapon] ?? 0, ammo: this.profile.ammo[weapon]! };
    // No use waiting for an answer to something that never left.
    if (!(job === 'make' ? player.makeCharge(weapon) : player.reload(weapon))) return say(NO_ANSWER);
    this.asked.push(asked);
    say(job === 'make' ? 'Making ammo…' : `Reloading the ${PARTS[weapon].name.toLowerCase()}…`);
    this.waiting.start(asked, () => {
      say(NO_ANSWER);
      this.render();
    });
    this.render();
  }

  private isDone({ job, weapon, charges, ammo }: Asked): boolean {
    if (job === 'make') return (this.profile.charges[weapon] ?? 0) > charges;
    const now = this.profile.ammo[weapon];
    return now !== undefined && now.made === ammo.made && now.reloads > ammo.reloads;
  }

  private celebrate({ job, weapon }: Asked): void {
    if (this.shown !== weapon) this.show(weapon);
    const { chargeName, gauge, name } = benchAmmo(this.profile, weapon)!;
    if (job === 'make') this.options.say(`You made ${chargeName.toLowerCase()}! Now hit Reload.`);
    else this.options.say(gauge.last ? `Reloaded! That's the last time, so make it count.` : `The ${name.toLowerCase()} is reloaded!`);
    const show = this.element.querySelector<HTMLElement>('.ammo-show')!;
    show.classList.remove('is-made', 'is-reloaded');
    replay(show, job === 'make' ? 'is-made' : 'is-reloaded');
    // On to the next step, for the keyboard. A finger finds it by its colour.
    if (!this.element.hidden) this.mainButton?.focus({ preventScroll: true });
  }

  // ------------------------------------------------------------ drawing

  private show(id: WeaponId): void {
    this.shown = id;
    this.render();
  }

  private render(): void {
    const weapons = weaponsToLoad(this.profile, this.aboard);
    // The one shown may have been ruined, or the first one built.
    if (!this.shown || !weapons.includes(this.shown)) this.shown = weaponToLoad(this.profile, this.aboard);
    const list = weapons.join();
    if (list !== this.listed || !this.element.firstChild) {
      this.listed = list;
      this.element.classList.toggle('is-empty', weapons.length === 0);
      this.element.innerHTML = weapons.length === 0 ? nothingBuilt() : this.skeleton(weapons);
    }
    if (!this.shown) return;
    for (const id of weapons) this.renderCard(benchAmmo(this.profile, id)!);
    this.renderShown(benchAmmo(this.profile, this.shown)!);
  }

  private skeleton(weapons: readonly WeaponId[]): string {
    return `
      <div class="ammo-side" data-scroll>
        <div class="ammo-list" role="radiogroup" aria-label="Your weapons">${weapons.map((id) => this.card(id)).join('')}</div>
        ${RULES}
      </div>
      <section class="bench-show ammo-show" aria-labelledby="ammo-name" data-scroll></section>`;
  }

  private card(id: WeaponId): string {
    return `
      <label class="bench-card ammo-card is-built" data-weapon="${id}">
        <input type="radio" name="ammo-weapon" value="${id}">
        <span class="bench-card__picture">${weaponPicture(id, this.options.player.colour)}</span>
        <span class="bench-card__words"><span class="bench-card__name">${escapeHtml(PARTS[id].name)}</span><span class="ammo-card__gauge"></span></span>
      </label>`;
  }

  private renderCard(weapon: BenchAmmo): void {
    const card = this.cardOf(weapon.id);
    const input = card.querySelector('input')!;
    input.checked = weapon.id === this.shown;
    input.setAttribute('aria-label', `${weapon.name}, ${gaugeWords(weapon.gauge)}${weapon.canReload ? ', ready to reload' : ''}`);
    card.classList.toggle('is-last', weapon.gauge.last);
    card.classList.toggle('can-reload', weapon.canReload);
    card.querySelector('.ammo-card__gauge')!.innerHTML = gaugeHtml(weapon.gauge);
  }

  /** Its frame is drawn once for each weapon, so a button keeps the keyboard while what's round it changes. */
  private renderShown(weapon: BenchAmmo): void {
    const show = this.element.querySelector<HTMLElement>('.ammo-show')!;
    if (show.dataset.weapon !== weapon.id) {
      show.dataset.weapon = weapon.id;
      show.classList.remove('is-made', 'is-reloaded');
      show.innerHTML = this.frame(weapon);
    }
    show.classList.toggle('is-last', weapon.gauge.last);
    const gauge = show.querySelector<HTMLElement>('.ammo-show__gauge')!;
    gauge.innerHTML = gaugeHtml(weapon.gauge);
    gauge.setAttribute('aria-label', gaugeWords(weapon.gauge));
    const pips = show.querySelector<HTMLElement>('.ammo-pips')!;
    pips.setAttribute('aria-label', reloadsLeft(weapon));
    pips.innerHTML = `${pipsHtml(weapon)}<span class="ammo-pips__words" aria-hidden="true">${reloadsLeft(weapon)}</span>`;
    show.querySelector('.ammo-step__parts')!.innerHTML = weapon.parts.map(partHtml).join('<li class="ammo-plus" aria-hidden="true">+</li>');
    show.querySelector('.ammo-box')!.classList.toggle('is-none', weapon.charges === 0);
    show.querySelector('.ammo-box__count')!.textContent = `×${weapon.charges}`;
    show.querySelector('.ammo-show__advice')!.textContent = weapon.advice;
    this.renderButton('make', weapon.canMake, weapon.next === 'make');
    this.renderButton('reload', weapon.canReload, weapon.next === 'reload');
  }

  private frame({ id, name, chargeName }: BenchAmmo): string {
    return `
      <div class="ammo-show__head">
        <span class="ammo-show__picture is-built" aria-hidden="true">${weaponPicture(id, this.options.player.colour)}</span>
        <h3 class="bench-show__name" id="ammo-name">${escapeHtml(name)}</h3>
        <span class="ammo-show__gauge" role="img"></span>
        <span class="ammo-pips" role="img"></span>
      </div>
      <div class="ammo-steps">
        <div class="ammo-step">
          <ul class="ammo-step__parts" aria-label="Parts it needs"></ul>
          <button type="button" class="big-button ammo-button" data-job="make"></button>
        </div>
        <span class="ammo-steps__arrow" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12H18M12 5L19 12L12 19" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg></span>
        <div class="ammo-step">
          <div class="ammo-box">
            <span class="ammo-box__picture"><img src="${chargeUrl(id)}" alt="" draggable="false"><span class="ammo-box__count"></span></span>
            <span class="ammo-part__name">${escapeHtml(chargeName)}</span>
          </div>
          <button type="button" class="big-button ammo-button" data-job="reload"></button>
        </div>
      </div>
      <p class="ammo-show__advice"></p>`;
  }

  private renderButton(job: Job, can: boolean, isNext: boolean): void {
    const button = this.element.querySelector<HTMLButtonElement>(`[data-job="${job}"]`)!;
    const waiting = this.waiting.asked?.job === job && this.waiting.asked.weapon === this.shown;
    const words = job === 'make' ? ['Make ammo', 'Making…'] : ['Reload', 'Loading…'];
    button.textContent = words[waiting ? 1 : 0]!;
    button.classList.toggle('is-next', isNext && !waiting);
    button.setAttribute('aria-disabled', String(waiting || !can));
  }

  /** Whatever they'd tap first: the next step, or Reload when there isn't one. */
  private get mainButton(): HTMLButtonElement | null {
    return this.element.querySelector<HTMLButtonElement>('.ammo-button.is-next, .ammo-none__go') ?? this.element.querySelector<HTMLButtonElement>('[data-job="reload"]');
  }

  private cardOf(id: WeaponId): HTMLElement {
    return this.element.querySelector<HTMLElement>(`[data-weapon="${id}"]`)!;
  }
}

/** One for each reload there can be: bright for those still to come. */
function pipsHtml({ reloadsLeft: left }: BenchAmmo): string {
  return Array.from({ length: RELOADS }, (_, i) => `<span class="ammo-pip${i < left ? ' is-left' : ''}">${PIP}</span>`).join('');
}

/** A part, and how many they have. With none, a dark shape and a "?", as for a weapon's missing pieces. */
function partHtml({ id, name, count }: AmmoPartCount): string {
  return `<li class="ammo-part${count === 0 ? ' is-missing' : ''}">
    <span class="ammo-part__picture"><img src="${ammoPartUrl(id)}" alt="" draggable="false"><span class="ammo-part__count" aria-hidden="true">${count === 0 ? '?' : `×${count}`}</span></span>
    <span class="ammo-part__name"><span class="visually-hidden">${count === 0 ? 'Still to find: ' : `${count} of `}</span>${escapeHtml(name)}</span></li>`;
}

function nothingBuilt(): string {
  return `
    <div class="ammo-none">
      <img src="${CACHE_CLOSED_URL}" alt="">
      <h3 class="ammo-none__title">Build a weapon first!</h3>
      <p>Its pieces are in the purple chests. Once it's built, the blue boxes will have ammo for it.</p>
      <button type="button" class="big-button ammo-none__go">See the weapons</button>
    </div>`;
}
