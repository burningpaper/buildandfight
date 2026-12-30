/**
 * The boss's panel at the top right (reference/3-boss.png): its name, what to
 * do next, and its health. A thin steel bar underneath is the shield; while
 * the core is open, it runs down the time left instead.
 */
import { BOSS_WORDS, type BossWords } from '../../../shared/names.ts';
import { fullShield, isMending, type BossSpec, type BossState } from '../../../shared/sim/boss/index.ts';

export class BossBar {
  readonly element = document.createElement('div');
  private readonly hint: HTMLElement;
  private readonly health: HTMLElement;
  private readonly shield: HTMLElement;
  private shown = '';
  private lastHealth = Infinity;

  private readonly words: BossWords;

  constructor(private readonly spec: BossSpec) {
    this.words = BOSS_WORDS[spec.kind];
    const { name, shield } = this.words;
    this.element.className = 'boss-bar';
    this.element.innerHTML = `
      <div class="boss-bar__top"><span class="boss-bar__name">${name}</span><span class="boss-bar__hint" role="status"></span></div>
      <div class="boss-bar__track" role="meter" aria-label="${name}'s health" aria-valuemin="0" aria-valuemax="100"><div class="boss-bar__fill"></div></div>
      <div class="boss-bar__shield" role="meter" aria-label="${name}'s ${shield}" aria-valuemin="0" aria-valuemax="100"><div class="boss-bar__fill"></div></div>`;
    this.hint = this.element.querySelector('.boss-bar__hint')!;
    this.health = this.element.querySelector('.boss-bar__track')!;
    this.shield = this.element.querySelector('.boss-bar__shield')!;
  }

  update(state: BossState): void {
    const beaten = state.phase === 'defeated';
    const mending = isMending(state);
    const open = state.openFor > 0 && !beaten;
    const health = Math.ceil((state.health / state.maxHealth) * 100);
    const shield = Math.round(open ? (state.openFor / this.spec.coreOpenSeconds) * 100 : (state.shield / fullShield(state, this.spec)) * 100);
    const hint = beaten ? this.words.winLine : open ? this.words.hintOpen : mending ? this.words.hintMending : this.words.hint;
    const key = `${hint} ${health} ${shield}`;
    if (key === this.shown) return;
    this.shown = key;
    if (this.hint.textContent !== hint) this.hint.textContent = hint;
    this.element.classList.toggle('is-open', open);
    this.element.classList.toggle('is-mending', mending);
    setMeter(this.health, health);
    setMeter(this.shield, shield);
    if (health < this.lastHealth && this.lastHealth !== Infinity) {
      this.element.classList.remove('is-hit');
      void this.element.offsetWidth; // restart the flash
      this.element.classList.add('is-hit');
    }
    this.lastHealth = health;
  }
}

function setMeter(meter: HTMLElement, percent: number): void {
  meter.setAttribute('aria-valuenow', String(percent));
  (meter.firstElementChild as HTMLElement).style.width = `${percent}%`;
}
