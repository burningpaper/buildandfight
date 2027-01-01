/**
 * The ammunition's pictures, as image URLs: the 24 parts (art/ammo), and a
 * charge for each weapon, which is one ammo box with what it fires on the lid.
 */
import type { AmmoPartId } from '../../../shared/ammo.ts';
import type { WeaponId } from '../../../shared/pieces.ts';

const AMMO = import.meta.glob('../../../art/ammo/*.svg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const SHOTS = import.meta.glob('../../../art/shots/*.svg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

/** The silly weapons fire something that's drawn already. The other two have a label of their own. */
const LABELS: Record<WeaponId, string | undefined> = {
  laser: AMMO['../../../art/ammo/label-laser.svg'],
  launcher: AMMO['../../../art/ammo/label-launcher.svg'],
  banana: SHOTS['../../../art/shots/banana.svg'],
  pie: SHOTS['../../../art/shots/pie.svg'],
  snowman: SHOTS['../../../art/shots/snowball.svg'],
  plunger: SHOTS['../../../art/shots/plunger.svg'],
  bubble: SHOTS['../../../art/shots/bubble.svg'],
  punch: SHOTS['../../../art/shots/glove.svg'],
  slime: SHOTS['../../../art/shots/slime.svg'],
  boombox: SHOTS['../../../art/shots/note.svg'],
  quack: SHOTS['../../../art/shots/duck.svg'],
  popcorn: SHOTS['../../../art/shots/kernel.svg'],
};

const url = (svg: string): string => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

export function ammoPartUrl(part: AmmoPartId): string {
  const svg = AMMO[`../../../art/ammo/${part}.svg`];
  if (!svg) throw new Error(`no picture of the ammunition part ${part}`);
  return url(svg);
}

/** A charge: two parts, made up and ready to load. */
export function chargeUrl(weapon: WeaponId): string {
  const box = AMMO['../../../art/ammo/charge-box.svg'];
  const label = LABELS[weapon];
  if (!box || !label) throw new Error(`no picture of a charge for the ${weapon}`);
  // The label's own size gives way to the window in the box, so it's fitted inside.
  const fitted = label.replace(/<svg [^>]*?viewBox="([^"]+)"[^>]*>/, '<svg x="19" y="43" width="62" height="42" viewBox="$1">');
  return url(box.replace('</svg>', `${fitted}</svg>`));
}
