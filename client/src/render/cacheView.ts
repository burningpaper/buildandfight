/**
 * The caches, purple and blue, and the ledges some of the purple ones stand on.
 *
 * A purple chest has a pale blue light, so nobody takes one for an ordinary
 * chest; a ledge is made of the same stuff, so from the road it says
 * "something's up there". A blue one is a low, wide ammunition tin with a
 * handle and a lightning badge, and its light is yellow: it can be told apart
 * by its shape alone, for anyone who can't by its colour.
 */
import { Container, Graphics, Sprite } from 'pixi.js';
import type { LevelData, LevelLedge } from '../../../shared/level/types.ts';
import { flip } from './space.ts';
import { requireTexture, type TextureSet } from './textures.ts';

const DECK_M = 0.28;
/** Between one leg of a ledge and the next. */
const LEG_EVERY_M = 3;
const LIGHT = 0x42e8ff;

/** How each kind is drawn. `height` is how tall it stands shut, in metres; its pictures share one scale. */
const LOOKS = {
  pieces: { height: 1.25, light: LIGHT, closed: 'cache-closed', open: 'cache-open' },
  ammo: { height: 0.95, light: 0xffd23d, closed: 'ammo-closed', open: 'ammo-open' },
} as const;

interface Cache {
  look: (typeof LOOKS)[keyof typeof LOOKS];
  box: Sprite;
  glow: Graphics;
  open: boolean;
  /** How long since it opened, seconds. */
  age: number;
}

export class CacheView {
  /** The ledges: behind the ground, so their legs stand in it. */
  readonly ledges = new Graphics();
  readonly root = new Container();
  private readonly caches = new Map<string, Cache>();
  private clock = 0;

  constructor(
    level: Pick<LevelData, 'caches' | 'ledges'>,
    private readonly art: TextureSet,
    private readonly calm: boolean,
  ) {
    for (const ledge of level.ledges ?? []) drawLedge(this.ledges, ledge);
    for (const { id, x, y, ammo } of level.caches) {
      const look = ammo ? LOOKS.ammo : LOOKS.pieces;
      const glow = new Graphics().circle(0, 0, 150).fill({ color: look.light, alpha: 0.16 }).circle(0, 0, 95).fill({ color: look.light, alpha: 0.2 });
      glow.scale.set(0.01);
      glow.position.set(x, -y - look.height / 2);
      const box = new Sprite(requireTexture(art, look.closed));
      box.anchor.set(0.5, 1);
      box.scale.set(look.height / box.texture.height);
      box.position.set(x, -y);
      this.root.addChild(glow, box);
      this.caches.set(id, { look, box, glow, open: false, age: 0 });
    }
  }

  /** `celebrate`: it was opened just now, so its light flares. Otherwise it's simply drawn open. */
  open(id: string, celebrate: boolean): void {
    const cache = this.caches.get(id);
    if (!cache || cache.open) return;
    cache.open = true;
    cache.age = celebrate ? 0 : Infinity;
    cache.box.texture = requireTexture(this.art, cache.look.open);
  }

  /** Shuts it again, when it turned out not to open after all. */
  close(id: string): void {
    const cache = this.caches.get(id);
    if (!cache) return;
    cache.open = false;
    cache.box.texture = requireTexture(this.art, cache.look.closed);
  }

  update(dt: number): void {
    this.clock += dt;
    for (const cache of this.caches.values()) {
      if (!cache.open) {
        // A slow pulse, to catch the eye from the road.
        cache.glow.alpha = this.calm ? 0.8 : 0.65 + 0.35 * Math.sin(this.clock * 2.4);
        cache.glow.scale.set(0.01);
        continue;
      }
      // A flare, then dark.
      cache.age += dt;
      cache.glow.alpha = Math.max(0, 1 - cache.age / 2);
      cache.glow.scale.set(0.01 * (this.calm ? 1 : 1 + Math.min(1, cache.age * 3)));
    }
  }
}

/** A steel deck with a purple edge and small lights, on legs down to the height of its foot. */
function drawLedge(g: Graphics, { points, foot }: LevelLedge): void {
  const footY = (foot === 'right' ? points.at(-1)! : points[0]!)[1];
  const [left, right] = [points[0]![0], points.at(-1)![0]];
  const along: { x: number; y: number }[] = [];
  for (let x = left + 0.6; x < right - 0.6; x += LEG_EVERY_M) along.push({ x, y: heightAt(points, x) });
  for (const { x, y } of along) {
    if (y - footY < 0.7) continue;
    g.moveTo(x, -y + DECK_M).lineTo(x, -footY + 0.4).stroke({ color: 0x39305f, width: 0.2 });
    const next = Math.min(right, x + LEG_EVERY_M);
    g.moveTo(x, -y + DECK_M).lineTo(next, -Math.max(footY, heightAt(points, next) - 1.4)).stroke({ color: 0x39305f, width: 0.09, alpha: 0.8 });
  }
  const under = [...points].reverse().map(([x, y]) => [x, y - DECK_M] as (typeof points)[number]);
  g.poly(flip([...points, ...under])).fill(0x7b4dd6).stroke({ color: 0x39305f, width: 0.06, join: 'round' });
  g.poly(flip(points), false).stroke({ color: 0xc9b8f5, width: 0.09, join: 'round', cap: 'round' });
  for (const { x, y } of along) g.circle(x + 0.5, -heightAt(points, Math.min(right, x + 0.5)) + DECK_M / 2, 0.07).fill(y === footY ? 0x7b4dd6 : LIGHT);
}

function heightAt(points: LevelLedge['points'], x: number): number {
  const after = Math.max(1, points.findIndex(([px]) => px >= x));
  const [x0, y0] = points[after - 1]!;
  const [x1, y1] = points[after]!;
  return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
}
