/**
 * What every boss puppet is made with: a drawing cut into pieces, each hung
 * from the joint it turns round, and handed over to be thrown about when the
 * boss is beaten.
 */
import { Sprite, type Container, type Texture } from 'pixi.js';
import { BOSS_TEXTURE_SCALE, rasterise } from './textures.ts';
import type { CarPiece } from './vehicleView.ts';

/** One piece: the svg groups in it, the part of the drawing it covers (x, y, width, height), and the joint it turns round. */
export interface PieceCut {
  readonly groups: readonly string[];
  readonly box: readonly [number, number, number, number];
  readonly joint: readonly [number, number];
}

/** Only these groups of the drawing, as an svg of its own, with the drawing's gradients. */
export function cutOut(source: string, { groups, box }: PieceCut, trim?: (drawing: Element) => void): string {
  const drawing = new DOMParser().parseFromString(source, 'image/svg+xml').documentElement;
  trim?.(drawing);
  for (const child of [...drawing.children]) {
    if (child.tagName !== 'defs' && !groups.includes(child.id)) child.remove();
  }
  const [x, y, w, h] = box;
  drawing.setAttribute('viewBox', `${x} ${y} ${w} ${h}`);
  drawing.setAttribute('width', String(w));
  drawing.setAttribute('height', String(h));
  return new XMLSerializer().serializeToString(drawing);
}

/** Loads a boss's pieces as textures the first time they're asked for, and keeps them. */
export function pieceLoader<Name extends string>(names: readonly Name[], svgOf: (name: Name) => string): () => Promise<Record<Name, Texture>> {
  let loading: Promise<Record<Name, Texture>> | null = null;
  return () => {
    loading ??= Promise.all(names.map(async (name) => [name, await rasterise(svgOf(name), BOSS_TEXTURE_SCALE)] as const))
      .then((entries) => Object.fromEntries(entries) as Record<Name, Texture>)
      .catch((error: unknown) => {
        loading = null;
        throw new Error('could not load the boss', { cause: error });
      });
    return loading;
  };
}

/** A piece hung in its place in the drawing, turning round its joint. */
export function hang({ box, joint }: PieceCut, texture: Texture): Sprite {
  const sprite = new Sprite(texture);
  sprite.anchor.set((joint[0] - box[0]) / box[2], (joint[1] - box[1]) / box[3]);
  sprite.position.set(joint[0], joint[1]);
  sprite.scale.set(1 / BOSS_TEXTURE_SCALE);
  return sprite;
}

/** These pieces of a puppet as they stand, to be thrown about when it's beaten. */
export function brokenOff(root: Container, sprites: readonly Sprite[]): CarPiece[] {
  const layer = root.parent;
  if (!layer) return [];
  const mirrored = Math.sign(root.scale.x);
  return sprites.map((sprite) => {
    const at = layer.toLocal(sprite.parent!.toGlobal(sprite.position));
    return {
      texture: sprite.texture,
      anchor: { x: sprite.anchor.x, y: sprite.anchor.y },
      x: at.x,
      y: at.y,
      rotation: sprite.rotation * mirrored,
      scaleX: sprite.scale.x * root.scale.x,
      scaleY: sprite.scale.y * root.scale.y,
    };
  });
}

/** Slow at both ends, 0 to 1. */
export const ease = (t: number): number => t * t * (3 - 2 * t);
