/** Bits of sky that more than one scene uses. */
import type { Texture } from 'pixi.js';
import type { LiveLayer } from '../live.ts';
import { wrap } from '../noise.ts';

/** x, y, size, speed (px/s), alpha. */
export type CloudPlace = readonly [number, number, number, number, number];

/** Clouds drifting right, coming round again from the left. `slide` is how far the level has moved them. */
export function cloudsAdrift(live: LiveLayer, set: readonly Texture[], time: number, width: number, slide: number, places: readonly CloudPlace[]): void {
  places.forEach(([x, y, size, speed, alpha], i) => {
    const at = wrap(x * (width / 1194) + speed * time - slide * size, -170 * size, width + 170 * size);
    live.stamp(set[i % set.length]!, at, y + Math.sin(time * 0.3 + i) * 4, 260 * size, 150 * size, alpha);
  });
}

/** A star or a glint: a small cross. */
export function glint(live: LiveLayer, x: number, y: number, size: number, colour: number, alpha: number, thick = 1.4): void {
  live.line([[x - size, y], [x + size, y]], colour, thick, alpha);
  live.line([[x, y - size], [x, y + size]], colour, thick, alpha);
}
