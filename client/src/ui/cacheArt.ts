/** The purple chests weapon pieces are in, and the blue tins ammunition is in, as image URLs: the same pictures the levels use. */
import ammoClosed from '../../../art/world/ammo-closed.svg?raw';
import ammoOpen from '../../../art/world/ammo-open.svg?raw';
import closed from '../../../art/world/cache-closed.svg?raw';
import open from '../../../art/world/cache-open.svg?raw';

const url = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

export const CACHE_CLOSED_URL = url(closed);
export const CACHE_OPEN_URL = url(open);
export const AMMO_CLOSED_URL = url(ammoClosed);
export const AMMO_OPEN_URL = url(ammoOpen);
