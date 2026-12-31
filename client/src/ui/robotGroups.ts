/**
 * The four groups of robot, as little pictures and words, and what each weapon
 * is strong and weak against. Up and a word for strong, down and a word for
 * weak: never the colour alone.
 */
import type { GunId } from '../../../shared/parts.ts';
import { GROUP_NAMES, STRENGTHS, type RobotGroup } from '../../../shared/weaponStrengths.ts';

/** Wings, a shield, an arrow in a hurry, and a spring with an arrow on top. */
const PICTURES: Record<RobotGroup, string> = {
  flyers: '<path d="M12 10.2C9.6 6.2 5.4 4.8 1.2 6c.7 5.4 4.2 8.6 8.6 8.6M12 10.2c2.4-4 6.6-5.4 10.8-4.2-.7 5.4-4.2 8.6-8.6 8.6" fill="currentColor"/><ellipse cx="12" cy="13.5" rx="3" ry="5.5" fill="currentColor"/>',
  armoured: '<path d="M12 1.8 20.5 5v6.300c0 5.4-3.6 9-8.5 10.9-4.9-1.9-8.5-5.5-8.5-10.900V5Z" fill="currentColor"/>',
  chargers: '<path d="M12.5 4 22.5 12 12.5 20v-4.800H8V8.800h4.500Z" fill="currentColor"/><path d="M1.5 8h3.500M1.5 12h3.500M1.5 16h3.5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  jumpers: '<path d="M12 1 18 8H6Z" fill="currentColor"/><path d="M7.5 11.500h9L7.5 15.200h9L7.5 19h9M6 22.500h12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
};

export function groupPicture(group: RobotGroup): string {
  return `<svg class="group-picture" viewBox="0 0 24 24" aria-hidden="true">${PICTURES[group]}</svg>`;
}

/** In the middle of a sentence. "Armoured" needs its robots. */
export const GROUP_WORDS: Record<RobotGroup, string> = {
  flyers: 'flyers',
  armoured: 'armoured robots',
  chargers: 'chargers',
  jumpers: 'jumpers',
};

const ARROW = {
  strong: '<svg class="strength__arrow" viewBox="0 0 12 12" aria-hidden="true"><path d="M6 1 11.5 10.500H.5Z" fill="currentColor"/></svg>',
  weak: '<svg class="strength__arrow" viewBox="0 0 12 12" aria-hidden="true"><path d="M6 11 .5 1.500h11Z" fill="currentColor"/></svg>',
};

function line(match: 'strong' | 'weak', group: RobotGroup): string {
  return `<span class="strength strength--${match}">${ARROW[match]}${groupPicture(group)}<span>${GROUP_NAMES[group]}</span></span>`;
}

/** For a weapon's tile: who it's strong against, above who it's weak against. */
export function strengthLines(weapon: GunId): string {
  const known = STRENGTHS[weapon];
  if (!known) return '<span class="strength strength--same">Same for all</span>';
  return line('strong', known.strong) + line('weak', known.weak);
}

/** What the arrows mean. */
export const STRENGTH_KEY = `<span class="strength strength--strong">${ARROW.strong}Strong</span><span class="strength strength--weak">${ARROW.weak}Weak</span>`;

/** The same said aloud, or under the weapon in hand. */
export function strengthWords(weapon: GunId): string {
  const known = STRENGTHS[weapon];
  if (!known) return 'The same against every robot';
  return `Strong against ${GROUP_WORDS[known.strong]}, weak against ${GROUP_WORDS[known.weak]}`;
}
