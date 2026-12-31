/**
 * One silly weapon on a vehicle (Milestone 31). A cannon turns as a whole on
 * its dome; these are bolted down, so only some of it moves. One with a barrel
 * turns that. The others stay upright, and face the other way to shoot
 * backwards. Those on the nose or the back never turn round, as that would
 * put them inside the car.
 *
 * Each is drawn from pieces that fit together in one picture
 * (art/parts/<weapon>-<piece>.svg), every one free to turn about the weapon's
 * pivot. When it fires it moves for a moment (`MOVES`). With Reduce Motion on
 * it doesn't, but what it fired is still gone from it until the next is ready.
 *
 * Drawn in chassis art units, y down.
 */
import { Container, Sprite, type Texture } from 'pixi.js';
import type { Rect } from '../../../shared/mounts.ts';
import type { SillyId } from '../../../shared/sim/silly/index.ts';
import { gunArt } from '../../../shared/sim/turrets.ts';
import { TEXTURE_SCALE, partArtBox, requireTexture, type TextureSet } from './textures.ts';

interface Point {
  x: number;
  y: number;
}

/** Where a plunger's rope or a glove's spring is fixed, in the world. Whoever draws it stretched out sets `out`. */
export interface Tether extends Point {
  kind: SillyId;
  /** It isn't on the weapon just now. */
  out: boolean;
}

interface Look {
  /** Its pieces, from the back to the front. None: it's all one picture. */
  pieces: readonly string[];
  /** The ones that turn to where it aims. */
  head?: readonly string[];
  /** Faces the other way to shoot backwards. */
  turnsRound?: true;
}

const LOOKS: Record<SillyId, Look> = {
  banana: { pieces: ['base', 'elastic', 'loaded'], turnsRound: true },
  pie: { pieces: ['base', 'arm', 'loaded'], turnsRound: true },
  snowman: { pieces: ['base', 'head', 'fan'], head: ['head', 'fan'] },
  plunger: { pieces: ['base', 'loaded', 'head'], head: ['loaded', 'head'] },
  bubble: { pieces: ['head', 'base'], head: ['head'] },
  punch: { pieces: ['spring', 'glove', 'base'] },
  slime: { pieces: ['head', 'base'], head: ['head'] },
  boombox: { pieces: [], turnsRound: true },
  quack: { pieces: ['base', 'ducks'] },
  popcorn: { pieces: ['head', 'base'], head: ['head'] },
};

/** Seconds until the next banana or pie is in place. */
const NEXT = { banana: 0.55, pie: 0.7 } as const;
/** Over in this long, whatever it is, seconds. */
const MOVE_SECONDS = 0.9;
/** The fan is seen nearly edge on. */
const FAN_WIDTH = 0.36;
const FAN_SPIN = { idle: 2.5, firing: 34 } as const;
/** Radians: right over the top, to where the pie leaves. */
const ARM_SWING = 1.75;
/** Facing this nearly straight up, it stays the way round it was. */
const DITHER = 0.05;

/** The pie thrower's arm, `t` seconds after it fired: over in a tenth of a second, and slowly back. */
export function armSwing(t: number): number {
  if (t < 0.1) return ARM_SWING * (t / 0.1);
  return ARM_SWING * Math.max(0, 1 - Math.max(0, t - 0.2) / 0.4);
}

/** A shake that dies away: 1 at first, then either side of 0. */
const twang = (t: number, speed: number, fade: number) => Math.cos(t * speed) * Math.exp(-t * fade);

export class SillyGun {
  /** At its pivot. */
  readonly root = new Container();
  readonly tether: Tether | null;
  /** The whole picture and its middle, for the explosion. */
  readonly whole: Texture;
  readonly middle: Point;
  /** Where its shots come out, in the world, when last drawn. */
  at: Point = { x: 0, y: 0 };
  private readonly look: Look;
  private readonly pivot: Point;
  private readonly barrel: number;
  /** Down from the pivot to what it stands on. */
  private readonly foot: number;
  /** Each piece turns about the pivot. */
  private readonly pieces = new Map<string, Container>();
  private fan: Sprite | null = null;
  private angle = 0;
  private backwards = false;
  private sinceFired = Infinity;

  constructor(
    readonly kind: SillyId,
    rect: Rect,
    textures: TextureSet,
    private readonly calm: boolean,
  ) {
    const { pivot, muzzle } = gunArt(kind);
    const inPicture = { x: pivot.x * rect.w, y: pivot.y * rect.h };
    this.look = LOOKS[kind];
    this.pivot = { x: rect.x + inPicture.x, y: rect.y + inPicture.y };
    this.barrel = (muzzle.x - pivot.x) * rect.w;
    this.foot = rect.h - inPicture.y;
    this.whole = requireTexture(textures, kind);
    this.middle = { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };
    this.tether = kind === 'punch' || kind === 'plunger' ? { kind, x: 0, y: 0, out: false } : null;
    this.root.position.copyFrom(this.pivot);
    if (this.look.pieces.length === 0) this.addPiece('whole', this.whole, { x: -inPicture.x, y: -inPicture.y });
    for (const name of this.look.pieces) {
      const box = partArtBox(`${kind}-${name}`);
      const texture = requireTexture(textures, `${kind}-${name}`);
      const corner = { x: box.x - inPicture.x, y: box.y - inPicture.y };
      if (name === 'fan') this.addFan(texture, { x: corner.x + box.w / 2, y: corner.y + box.h / 2 });
      else this.addPiece(name, texture, corner);
    }
  }

  private addPiece(name: string, texture: Texture, corner: Point): void {
    const sprite = new Sprite(texture);
    sprite.scale.set(1 / TEXTURE_SCALE);
    sprite.position.copyFrom(corner);
    const holder = new Container();
    holder.addChild(sprite);
    this.pieces.set(name, holder);
    this.root.addChild(holder);
  }

  /** The blades spin inside a holder that squashes them, so they look side on however far round they are. */
  private addFan(texture: Texture, middle: Point): void {
    this.fan = new Sprite(texture);
    this.fan.anchor.set(0.5);
    this.fan.scale.set(1 / TEXTURE_SCALE);
    const sideOn = new Container({ position: middle, scale: { x: FAN_WIDTH, y: 1 } });
    sideOn.addChild(this.fan);
    const holder = new Container();
    holder.addChild(sideOn);
    this.pieces.set('fan', holder);
    this.root.addChild(holder);
  }

  /** Radians anticlockwise from straight ahead, on the car. */
  aim(angle: number): void {
    this.angle = angle;
    const ahead = Math.cos(angle);
    if (Math.abs(ahead) > DITHER) this.backwards = ahead < 0;
    for (const name of this.look.head ?? []) {
      const piece = this.pieces.get(name)!;
      piece.rotation = -angle;
      // Flipped over, so its shine stays on top.
      piece.scale.y = this.backwards ? -1 : 1;
    }
  }

  /** It has just fired. */
  fire(): void {
    this.sinceFired = 0;
  }

  /** Where its shots come out, or where its spring is fixed: chassis art units. */
  mouth(): Point {
    if (this.kind === 'punch') return this.pivot;
    return { x: this.pivot.x + Math.cos(this.angle) * this.barrel, y: this.pivot.y - Math.sin(this.angle) * this.barrel };
  }

  /** `at`: its mouth, in the world. */
  update(dt: number, at: Point): void {
    this.at = at;
    if (this.tether) Object.assign(this.tether, at);
    this.sinceFired += dt;
    this.showLoaded();
    if (this.calm) this.stand(1);
    else this.move(dt);
  }

  private showLoaded(): void {
    const { kind, sinceFired } = this;
    const out = this.tether?.out ?? false;
    if (kind === 'banana' || kind === 'pie') this.pieces.get('loaded')!.visible = sinceFired >= NEXT[kind];
    if (kind === 'plunger') this.pieces.get('loaded')!.visible = !out;
    if (kind === 'punch') for (const name of ['spring', 'glove']) this.pieces.get(name)!.visible = !out;
  }

  private move(dt: number): void {
    const t = this.sinceFired;
    const moving = t < MOVE_SECONDS;
    if (this.fan) this.fan.rotation += dt * (FAN_SPIN.idle + (moving ? FAN_SPIN.firing * (1 - t / MOVE_SECONDS) : 0));
    let tall = 1;
    if (moving) tall = this.fired(t);
    else this.settle();
    this.stand(tall);
  }

  /** Its own way of firing, `t` seconds in. Returns how tall it stands, 1 being as drawn. */
  private fired(t: number): number {
    switch (this.kind) {
      case 'banana':
        // The elastic snaps through, and hums.
        this.pieces.get('elastic')!.scale.y = 1 - 2 * twang(t, 34, 7);
        return 1;
      case 'pie':
        this.pieces.get('arm')!.rotation = armSwing(t);
        return 1 - 0.1 * twang(t, 26, 9);
      case 'boombox':
        // Two thumps, like a drum.
        return 1 + 0.16 * Math.exp(-t * 12) + (t > 0.25 ? 0.1 * Math.exp(-(t - 0.25) * 12) : 0);
      case 'popcorn':
        this.root.rotation = 0.07 * twang(t, 60, 5);
        return 1 + 0.05 * twang(t, 45, 5);
      case 'quack':
        this.pieces.get('ducks')!.y = -5 * Math.abs(Math.sin(t * 11)) * Math.exp(-t * 3);
        return 1 - 0.08 * twang(t, 24, 8);
      case 'punch':
        return 1 - 0.1 * twang(t, 30, 9);
      default:
        this.kick(12 * Math.exp(-t * 9));
        return 1 - 0.05 * twang(t, 28, 9);
    }
  }

  /** The head jumps back along the way it points, art units. */
  private kick(back: number): void {
    for (const name of this.look.head ?? []) this.pieces.get(name)!.position.set(-Math.cos(this.angle) * back, Math.sin(this.angle) * back);
  }

  /** Everything back where it's drawn. */
  private settle(): void {
    this.root.rotation = 0;
    this.kick(0);
    const elastic = this.pieces.get('elastic');
    if (elastic) elastic.scale.y = 1;
    const arm = this.pieces.get('arm');
    if (arm) arm.rotation = 0;
    const ducks = this.pieces.get('ducks');
    if (ducks) ducks.y = 0;
  }

  /** Squashed or stretched with its foot staying where it is, and facing the way it shoots. */
  private stand(tall: number): void {
    const round = this.look.turnsRound && this.backwards ? -1 : 1;
    this.root.scale.set(round * (2 - tall), tall);
    this.root.y = this.pivot.y + (1 - tall) * this.foot;
  }
}
