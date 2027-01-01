/**
 * How full a weapon is, in a few words and a colour (Milestone 33). The
 * workbench, the garage and the drive screen all say it the same way. Never
 * by colour alone: there's a number, or a word.
 */
import { isLastCharge, shotsLeft, type WeaponAmmo } from '../../../shared/ammo.ts';
import type { WeaponId } from '../../../shared/pieces.ts';

/** Below this share of a charge, it's time to think of reloading. */
export const LOW = 0.25;

const COLOURS = { fine: '#35c7b4', low: '#ffc928', empty: '#8b9ae0', last: '#ff6b76' } as const;

export interface AmmoGauge {
  /** How much of the bar to fill, 0 to 1. */
  share: number;
  /** What was loaded on top of a full weapon, 0 to 1: a second colour over the first. */
  spare: number;
  level: 'fine' | 'low' | 'empty';
  /** Once this has gone, the weapon is ruined. It glows red. */
  last: boolean;
  colour: string;
  /** "38 shots", "1 shot" or "Empty". */
  label: string;
}

const within01 = (n: number): number => Math.min(1, Math.max(0, n));

export function ammoGauge(weapon: WeaponId, ammo: WeaponAmmo): AmmoGauge {
  const shots = shotsLeft(weapon, ammo);
  const last = isLastCharge(ammo);
  const level = shots === 0 ? 'empty' : ammo.left <= LOW ? 'low' : 'fine';
  return {
    share: within01(ammo.left),
    spare: within01(ammo.left - 1),
    level,
    last,
    colour: last ? COLOURS.last : COLOURS[level],
    label: shots === 0 ? 'Empty' : `${shots} ${shots === 1 ? 'shot' : 'shots'}`,
  };
}

/** For a screen reader: "38 shots left. Last ammo, then it's ruined". */
export function gaugeWords({ label, level, last }: AmmoGauge): string {
  return `${level === 'empty' ? label : `${label} left`}${last ? ". Last ammo, then it's ruined" : ''}`;
}

/** The bar with its words, for a page (styles/ammo.css). Whatever holds it has to say `gaugeWords` itself. */
export function gaugeHtml(gauge: AmmoGauge): string {
  const { share, spare, level, last, colour, label } = gauge;
  return `<span class="ammo-gauge is-${level}${last ? ' is-last' : ''}" style="--gauge: ${colour}; --share: ${share * 100}%; --spare: ${spare * 100}%" aria-hidden="true"><span class="ammo-gauge__bar"></span><span class="ammo-gauge__words">${last ? '<b>!</b>' : ''}<span class="ammo-gauge__count">${label}</span></span></span>`;
}
