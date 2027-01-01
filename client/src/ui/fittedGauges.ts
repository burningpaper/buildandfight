/** A small ammunition gauge by each weapon on the vehicle in the garage. The cannon never runs out, so it has none. */
import type { Build } from '../../../shared/build.ts';
import type { Rect } from '../../../shared/mounts.ts';
import type { MountId } from '../../../shared/parts.ts';
import { isWeaponId } from '../../../shared/pieces.ts';
import { partPlacements } from '../../../shared/placements.ts';
import type { Arsenal } from '../../../shared/rules/ammo.ts';
import { ammoGauge, gaugeHtml } from './ammoGauge.ts';
import { previewPercent } from './vehiclePreview.ts';

/**
 * Under its weapon, and at the two ends growing inwards, away from the edge of the picture. At the back it's above
 * instead: on a phone, under there is the picker for the bodies.
 */
function whereFor(mount: MountId, rect: Rect): { x: number; y: number; end: '' | 'back' | 'nose' } {
  if (mount === 'back') return { x: rect.x, y: rect.y, end: 'back' };
  if (mount === 'nose') return { x: rect.x + rect.w, y: rect.y + rect.h, end: 'nose' };
  return { x: rect.x + rect.w / 2, y: rect.y + rect.h, end: '' };
}

/** They say nothing to a screen reader: the weapon's own tile does. */
export function fittedGauges(build: Build, ammo: Arsenal['ammo']): string {
  return partPlacements(build)
    .map(({ part, mount, rect }) => {
      const left = isWeaponId(part) ? ammo[part] : undefined;
      if (!isWeaponId(part) || !left) return '';
      const { x, y, end } = whereFor(mount, rect);
      const at = previewPercent(build, x, y);
      return `<span class="fitted-gauge${end && ` fitted-gauge--${end}`}" data-gauge="${mount}" style="left:${at.left};top:${at.top}">${gaugeHtml(ammoGauge(part, left))}</span>`;
    })
    .join('');
}
