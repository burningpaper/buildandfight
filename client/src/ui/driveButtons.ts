/** The buttons on a drive: which part buttons a build gets, and the row at the top centre. */
import { countPart, isHelicopter, type Build } from '../../../shared/build.ts';
import { isGun } from '../../../shared/parts.ts';
import type { ActionButton } from '../input/controls.ts';

/** Action buttons appear only for parts that are fitted (spec §6). `popGun`: with no gun of its own, it has the pop-gun to fire. */
export function actionsFor(build: Build, popGun = false): ActionButton[] {
  const actions: ActionButton[] = [];
  const { back } = build.parts;
  if (back === 'booster' || back === 'twin') actions.push({ control: 'boost', label: 'Boost', part: back });
  // One button fires every gun; it wears the picture of the first.
  const gun = Object.values(build.parts).find(isGun) ?? (popGun ? 'cannon' : undefined);
  if (gun) actions.push({ control: 'fire', label: 'Fire', part: gun });
  if (Object.values(build.springs).some(Boolean)) actions.push({ control: 'hop', label: 'Hop', part: 'spring' });
  if (build.parts.nose === 'grab') actions.push({ control: 'grab', label: 'Grab', part: 'grab' });
  if (countPart(build, 'flip') > 0) actions.push({ control: 'flip', label: 'Float', part: 'flip' });
  // Last, so it sits under the right thumb.
  if (isHelicopter(build)) actions.push({ control: 'lift', label: 'Lift', part: 'propeller' }, { control: 'down', label: 'Down' });
  else if (countPart(build, 'propeller') > 0) actions.push({ control: 'lift', label: 'Float', part: 'propeller' });
  return actions;
}

const HOUSE = `<path d="M3 11L12 4L21 11V20H15V14H9V20H3Z" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/>`;
const MAP = `<path d="M3 6.5L9 4L15 6.5L21 4V17.5L15 20L9 17.5L3 20Z" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><path d="M9 4V17.5M15 6.5V20" fill="none" stroke="currentColor" stroke-width="2.4"/>`;
const ROUND_AGAIN = `<path d="M5 12a7 7 0 1 0 2.1-5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M4 3.5V8.5H9" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`;

/** Returns to the garage at any time (spec §6). */
export const garageButton = (onTap: () => void) => topButton('Back to the garage', HOUSE, onTap);
/** Back to the level map, to pick another level. */
export const mapButton = (onTap: () => void) => topButton('Back to the map', MAP, onTap);
/** Starts the level again from the very beginning (after asking). */
export const restartButton = (onTap: () => void) => topButton('Start the level again', ROUND_AGAIN, onTap);

function topButton(label: string, picture: string, onTap: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'garage-button';
  button.setAttribute('aria-label', label);
  button.innerHTML = `<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true">${picture}</svg>`;
  button.addEventListener('click', onTap);
  return button;
}
