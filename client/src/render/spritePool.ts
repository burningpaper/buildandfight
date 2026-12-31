/**
 * Pictures from art/shots, drawn afresh every frame: say what goes where, and
 * the same few sprites are used again and again. There can be forty shots in
 * the air, and making a sprite for each would leave an iPad tidying up.
 *
 * In metres, y down. Later pictures go in front of earlier ones.
 */
import { Container, Sprite } from 'pixi.js';
import { requireTexture, shotArtBox, type TextureSet } from './textures.ts';

export type ShotArt = 'banana' | 'pie' | 'snowball' | 'plunger' | 'bubble' | 'glove' | 'slime' | 'note' | 'duck' | 'kernel' | 'boom' | 'pow' | 'cream' | 'goo' | 'snowman';

/** The point of a picture that goes where it's drawn, in its own units. The middle, for the rest. */
const HOLD_BY: Partial<Record<ShotArt, { x: number; y: number }>> = {
  // The middle of the rubber cup, not of the stick.
  plunger: { x: 20, y: 0 },
  // As far above the bottom of the duck as the simulation has its middle off the ground.
  duck: { x: 0, y: -11 },
  cream: { x: 260, y: 144 },
  // The middle of the top.
  goo: { x: 289, y: 104 },
  // Between its feet, if it had any.
  snowman: { x: 290, y: 216 },
};

/** Where to hold a picture, as a share of it. */
function anchorOf(art: ShotArt): { x: number; y: number } {
  const box = shotArtBox(art);
  const by = HOLD_BY[art];
  return by ? { x: (by.x - box.x) / box.w, y: (by.y - box.y) / box.h } : { x: 0.5, y: 0.5 };
}

export interface Placed {
  x: number;
  y: number;
  /** How wide the whole picture is, metres. */
  width: number;
  /** Radians clockwise. */
  turn?: number;
  alpha?: number;
  /** Mirrored, left to right. */
  flip?: boolean;
  /** How much taller than it should be for its width. */
  stretch?: number;
  tint?: number;
}

export class SpritePool {
  readonly root = new Container();
  private readonly sprites: Sprite[] = [];
  private readonly anchors = new Map<ShotArt, { x: number; y: number }>();
  private used = 0;

  constructor(private readonly textures: TextureSet) {}

  /** Before drawing a frame. */
  start(): void {
    this.used = 0;
  }

  draw(art: ShotArt, { x, y, width, turn = 0, alpha = 1, flip = false, stretch = 1, tint = 0xffffff }: Placed): void {
    const sprite = this.next();
    sprite.texture = requireTexture(this.textures, art);
    sprite.anchor.copyFrom(this.anchor(art));
    const scale = width / sprite.texture.width;
    sprite.scale.set(flip ? -scale : scale, scale * stretch);
    sprite.position.set(x, y);
    sprite.rotation = turn;
    sprite.alpha = alpha;
    sprite.tint = tint;
  }

  /** After drawing a frame: the sprites it didn't need are put away. */
  finish(): void {
    for (let i = this.used; i < this.sprites.length; i++) this.sprites[i]!.visible = false;
  }

  private next(): Sprite {
    let sprite = this.sprites[this.used];
    if (!sprite) {
      sprite = new Sprite();
      this.sprites.push(sprite);
      this.root.addChild(sprite);
    }
    this.used++;
    sprite.visible = true;
    return sprite;
  }

  private anchor(art: ShotArt): { x: number; y: number } {
    const known = this.anchors.get(art);
    if (known) return known;
    const anchor = anchorOf(art);
    this.anchors.set(art, anchor);
    return anchor;
  }
}
