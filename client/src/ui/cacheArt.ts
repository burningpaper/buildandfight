/** The purple boxes weapon pieces hide in, as image URLs: the same pictures the levels use. */
import closed from '../../../art/world/cache-closed.svg?raw';
import open from '../../../art/world/cache-open.svg?raw';

const url = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

export const CACHE_CLOSED_URL = url(closed);
export const CACHE_OPEN_URL = url(open);
