/**
 * One of Big Grudge's wheels. It turns as he moves. The front one also wears,
 * goes flat and gets pumped up again: as the air leaves it, the wheel is
 * squashed down onto the ground, until only the rubber bunched round its rim
 * is left.
 *
 * Everything is hung from the axle, in the units of his drawing.
 */
import { Container, type Sprite } from 'pixi.js';
import { GRUDGE_ART } from '../../../shared/sim/boss/index.ts';
import { BOSS_TEXTURE_SCALE } from './textures.ts';
import { GRUDGE_PIECES, type GrudgePiece, type GrudgeTextures } from './grudgeArt.ts';
import { hang } from './bossPieces.ts';

/** How far under the axle the flat tyre is drawn down to. */
const FLAT_BOTTOM = 62;
/** With less air than this, it's just rubber round a rim. */
const FLAT_BELOW = 0.3;
const TEARS = ['wear1', 'wear2', 'wear3'] as const;
type WheelPiece = Extract<GrudgePiece, 'wheel' | 'shine' | 'flat' | 'rim' | (typeof TEARS)[number]>;

export class GrudgeWheel {
  readonly root = new Container();
  private readonly sprites: Partial<Record<WheelPiece, Sprite>> = {};
  /** From the axle down to the ground, with the tyre full. */
  private readonly height: number;
  private turned = 0;

  constructor(textures: GrudgeTextures, private readonly axle: readonly [number, number], canGoFlat: boolean) {
    this.height = GRUDGE_ART.ground - axle[1];
    const names: WheelPiece[] = canGoFlat ? ['wheel', ...TEARS, 'flat', 'rim', 'shine'] : ['wheel', 'shine'];
    for (const name of names) {
      const sprite = hang(GRUDGE_PIECES[name], textures[name]);
      sprite.position.set(0, 0);
      this.sprites[name] = sprite;
      this.root.addChild(sprite);
    }
  }

  /** Rolls it on, radians. Forwards is to the left, as he's drawn. */
  turn(radians: number): void {
    this.turned = (this.turned - radians) % (Math.PI * 2);
  }

  /** `air`: 1 full, 0 flat, and then its axle is `sinks` lower. `strength`: how much of the tyre's health is left. */
  pose(air: number, sinks: number, strength: number, tint: number): void {
    const { wheel, shine, flat, rim } = this.sprites;
    const sunk = sinks * (1 - air);
    const isFlat = flat !== undefined && air < FLAT_BELOW;
    const squash = isFlat ? 1 : (this.height - sunk) / this.height;
    this.root.position.set(this.axle[0], this.axle[1] + sunk);
    this.root.scale.set(isFlat ? 1 : 1 + 0.12 * (1 - air), squash);
    wheel!.rotation = this.turned;
    wheel!.tint = tint;
    wheel!.visible = shine!.visible = !isFlat;
    TEARS.forEach((name, i) => {
      const tear = this.sprites[name];
      if (!tear) return;
      tear.rotation = this.turned;
      tear.visible = !isFlat && strength < 0.8 - i * 0.28;
    });
    if (!flat || !rim) return;
    flat.visible = rim.visible = isFlat;
    rim.rotation = this.turned;
    // The loose rubber flops about as it goes round.
    flat.scale.set((1 + 0.03 * Math.sin(this.turned * 2)) / BOSS_TEXTURE_SCALE, (this.height - sunk) / FLAT_BOTTOM / BOSS_TEXTURE_SCALE);
  }

  /** What there is of it to be thrown about. */
  pieces(): Sprite[] {
    const { wheel, flat, rim } = this.sprites;
    return [wheel, flat, rim].filter((sprite) => sprite?.visible) as Sprite[];
  }
}
