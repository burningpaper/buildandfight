/**
 * The boss's panel at the top right (reference/3-boss.png): its name, what to
 * do next, and its health. A thin steel bar underneath is the shield; while
 * the core is open, it runs down the time left instead.
 */
import { BOSS_HINT, BOSS_HINT_OPEN, BOSS_NAME, BOSS_SHIELD_NAME } from '../../../shared/names.ts';
import { BOSS, type BossState } from '../../../shared/sim/boss/index.ts';

export class BossBar {
  readonly element = document.createElement('div');
  private readonly hint: HTMLElement;
  private readonly health: HTMLElement;
  private readonly shield: HTMLElement;
  private shown = '';
  private lastHealth = Infinity;

  constructor() {
    this.element.className = 'boss-bar';
    this.element.innerHTML = `
      <div class="boss-bar__top"><span class="boss-bar__name">${BOSS_NAME}</span><span class="boss-bar__hint" role="status"></span></div>
      <div class="boss-bar__track" role="meter" aria-label="${BOSS_NAME}'s health" aria-valuemin="0" aria-valuemax="100"><div class="boss-bar__fill"></div></div>
      <div class="boss-bar__shield" role="meter" aria-label="${BOSS_NAME}'s ${BOSS_SHIELD_NAME}" aria-valuemin="0" aria-valuemax="100"><div class="boss-bar__fill"></div></div>`;
    this.hint = this.element.querySelector('.boss-bar__hint')!;
    this.health = this.element.querySelector('.boss-bar__track')!;
    this.shield = this.element.querySelector('.boss-bar__shield')!;
  }

  update(state: BossState): void {
    const open = state.openFor > 0;
    const health = Math.ceil((state.health / state.maxHealth) * 100);
    const shield = Math.round(open ? (state.openFor / BOSS.coreOpenSeconds) * 100 : (state.shield / BOSS.shieldHealth) * 100);
    const key = `${open} ${health} ${shield}`;
    if (key === this.shown) return;
    this.shown = key;
    const hint = open ? BOSS_HINT_OPEN : BOSS_HINT;
    if (this.hint.textContent !== hint) this.hint.textContent = hint;
    this.element.classList.toggle('is-open', open);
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
