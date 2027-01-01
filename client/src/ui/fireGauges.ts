/**
 * How much is left in each weapon aboard: small bars over the Fire button,
 * beside the thumb that uses them. The one that is on its last charge is red,
 * with a cracked badge, so it doesn't rest on colour alone.
 */
import type { WeaponAmmo } from '../../../shared/ammo.ts';
import type { WeaponId } from '../../../shared/pieces.ts';
import { ammoGauge } from './ammoGauge.ts';
import { partIconUrl } from './partIcons.ts';

const CRACK = '<svg class="fire-gauge__crack" viewBox="0 0 24 24"><path d="M12 2l9 19H3z" fill="#ff4b5c" stroke="#fff" stroke-width="2" stroke-linejoin="round"/><path d="M12.6 8l-2 4h3l-2 5" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export class FireGauges {
  readonly element = document.createElement('div');
  private readonly gauges = new Map<WeaponId, HTMLElement>();

  constructor(weapons: readonly { weapon: WeaponId; lastCharge: boolean }[]) {
    this.element.className = 'fire-gauges';
    // Hidden from a screen reader: the words on the screen say the same when it matters.
    this.element.setAttribute('aria-hidden', 'true');
    for (const { weapon, lastCharge } of weapons) {
      const gauge = document.createElement('div');
      gauge.className = `fire-gauge${lastCharge ? ' is-last' : ''}`;
      gauge.dataset.weapon = weapon;
      gauge.innerHTML = `<img src="${partIconUrl(weapon, '')}" alt="" draggable="false">${lastCharge ? CRACK : ''}<span class="fire-gauge__track"><span class="fire-gauge__fill"></span></span>`;
      this.gauges.set(weapon, gauge);
      this.element.append(gauge);
    }
  }

  show(weapon: WeaponId, ammo: WeaponAmmo): void {
    const element = this.gauges.get(weapon);
    if (!element) return;
    const { share, level, colour } = ammoGauge(weapon, ammo);
    element.style.setProperty('--left', String(share));
    element.style.setProperty('--gauge', colour);
    element.classList.toggle('is-low', level === 'low');
    element.classList.toggle('is-empty', level === 'empty');
  }
}
