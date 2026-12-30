/**
 * What a level's scenery is made of, back to front: a sky, painted layers
 * that repeat and slide past, and live layers for whatever moves. A scene
 * (scenes/*.ts) sets out its layers once, and then says every frame what the
 * live ones show.
 *
 * Artboard px. The screen is 834 tall however big it really is, and as wide
 * as that makes it: 1194 on the design's iPad, up to about 1850 on a phone.
 */
import { Container, Sprite, TilingSprite, type Texture } from 'pixi.js';
import { LiveLayer } from './live.ts';
import { wrap } from './noise.ts';
import { ARTBOARD_HEIGHT, PAINT_SCALE, TILE, fade, paint, type Ctx } from './paint.ts';

export interface SceneView {
  /** Seconds. It stands still under Reduce Motion. */
  time: number;
  /** Width of the screen. */
  width: number;
  /** How far the ground has slid past since the start of the level. */
  scroll: number;
  /** How far up you are, metres, in a level that climbs. Elsewhere it's 0, and the scenery only slides sideways. */
  climb: number;
}

/** Draws one frame. */
export type SceneFrame = (view: SceneView) => void;
export type LivingScene = (set: SceneSet) => SceneFrame;

/** Where something on a layer is now, if it comes round every other tile. Its layer slides at `pace`, against the ground's 1. */
export const passing = (x: number, pace: number, scroll: number): number => wrap(x - scroll * pace, -300, TILE * 2 - 300);

export class SceneSet {
  /** Behind the level. */
  readonly back = new Container();
  /** In front of it: snow, embers, a darker edge to the screen. */
  readonly front = new Container();
  private readonly textures: Texture[] = [];
  private readonly skies: Sprite[] = [];
  private readonly layers: { sprite: TilingSprite; pace: number }[] = [];

  sky(...stops: string[]): void {
    const sprite = new Sprite(this.keep(paint(4, ARTBOARD_HEIGHT, (g) => {
      g.fillStyle = fade(g, 0, ARTBOARD_HEIGHT, ...stops);
      g.fillRect(0, 0, 4, ARTBOARD_HEIGHT);
    })));
    this.skies.push(sprite);
    this.back.addChild(sprite);
  }

  /**
   * A painted layer that repeats, sliding at `pace` against the ground's 1. One
   * that only covers part of the screen says from where to where, and takes
   * that much less memory.
   */
  layer(pace: number, draw: (g: Ctx) => void, { top = 0, bottom = ARTBOARD_HEIGHT } = {}): TilingSprite {
    const texture = this.keep(paint(TILE, bottom - top, (g) => {
      g.translate(0, -top);
      draw(g);
    }, { repeat: true }));
    const sprite = new TilingSprite({ texture, width: TILE, height: bottom - top - 2 });
    sprite.tileScale.set(1 / PAINT_SCALE);
    // A hair in from the top and bottom, or the bottom's colour bleeds round to the top.
    sprite.y = top + 1;
    sprite.tilePosition.y = -1;
    this.layers.push({ sprite, pace });
    this.back.addChild(sprite);
    return sprite;
  }

  live(where: Container = this.back): LiveLayer {
    const layer = new LiveLayer();
    where.addChild(layer.root);
    return layer;
  }

  /** A texture that belongs to this scene, and goes when it does. */
  keep(texture: Texture): Texture {
    this.textures.push(texture);
    return texture;
  }

  slide({ width, scroll }: SceneView): void {
    for (const sky of this.skies) {
      sky.width = width;
      sky.height = ARTBOARD_HEIGHT;
    }
    for (const { sprite, pace } of this.layers) {
      sprite.width = width;
      sprite.tilePosition.x = -wrap(scroll * pace, 0, TILE);
    }
  }

  destroy(): void {
    this.back.destroy({ children: true });
    this.front.destroy({ children: true });
    for (const texture of this.textures) texture.destroy(true);
  }
}
