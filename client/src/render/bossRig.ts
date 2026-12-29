/**
 * Clankosaurus as a puppet: the design's drawing (art/world/boss.svg), cut
 * into its groups, each hung from the joint it moves round. The body stays
 * put; the head, jaw, arm, tail and legs swing.
 *
 * Every pose is worked out afresh from the boss's state, so nothing can get
 * stuck halfway, and a device that only hears about the boss draws the same.
 * The drawing faces left. Turned round, the whole puppet is mirrored.
 *
 * With Reduce Motion on it still takes up every warning pose, since those are
 * how you know what's coming, but it doesn't breathe, sway or shake.
 */
import { Container, Sprite, type Texture } from 'pixi.js';
import { BOSS_ART, CHARGE, POUNCE, SWEEP, WARNING, type BossState } from '../../../shared/sim/boss/index.ts';
import bossSvg from '../../../art/world/boss.svg?raw';
import shieldSvg from '../../../art/world/boss-shield.svg?raw';
import { BOSS_TEXTURE_SCALE, rasterise } from './textures.ts';
import type { CarPiece } from './vehicleView.ts';

/** Each piece: the svg groups in it, the part of the drawing it covers, and the joint it turns round. */
const PIECES = {
  tail: { groups: ['tail'], box: [394, 124, 208, 250], joint: [420, 305] },
  spikes: { groups: ['spikes'], box: [212, 92, 212, 102], joint: [295, 270] },
  legBack: { groups: ['legBack'], box: [298, 328, 130, 164], joint: [373, 345] },
  body: { groups: ['body', 'rivets'], box: [118, 118, 324, 264], joint: [295, 270] },
  legFront: { groups: ['legFront'], box: [154, 338, 144, 154], joint: [238, 378] },
  jaw: { groups: ['jaw'], box: [-2, 96, 194, 82], joint: [178, 124] },
  head: { groups: ['head', 'eye'], box: [-2, -2, 244, 134], joint: [205, 125] },
  arm: { groups: ['arm'], box: [104, 246, 104, 92], joint: [190, 262] },
  core: { groups: ['core'], box: [260, 202, 140, 140], joint: [330, 272] },
  shield: { groups: ['shield'], box: [266, 208, 128, 128], joint: [330, 272] },
  crack1: { groups: ['crack-1'], box: [266, 208, 128, 128], joint: [330, 272] },
  crack2: { groups: ['crack-2'], box: [266, 208, 128, 128], joint: [330, 272] },
  crack3: { groups: ['crack-3'], box: [266, 208, 128, 128], joint: [330, 272] },
} as const;
type PieceName = keyof typeof PIECES;
const NAMES = Object.keys(PIECES) as PieceName[];

export type BossTextures = Record<PieceName, Texture>;

/** One piece as an svg of its own, with the drawing's gradients. */
function pieceSvg(name: PieceName): string {
  const source = name === 'shield' || name.startsWith('crack') ? shieldSvg : bossSvg;
  const drawing = new DOMParser().parseFromString(source, 'image/svg+xml').documentElement;
  const wanted = new Set<string>(PIECES[name].groups);
  const pathClass = [...wanted].find((group) => group.startsWith('crack-'));
  for (const child of [...drawing.children]) {
    if (child.tagName === 'defs' || wanted.has(child.id)) continue;
    if (pathClass && child.id === 'cracks') {
      for (const path of [...child.children]) if (path.getAttribute('class') !== pathClass) path.remove();
      continue;
    }
    child.remove();
  }
  const [x, y, w, h] = PIECES[name].box;
  drawing.setAttribute('viewBox', `${x} ${y} ${w} ${h}`);
  drawing.setAttribute('width', String(w));
  drawing.setAttribute('height', String(h));
  return new XMLSerializer().serializeToString(drawing);
}

let loading: Promise<BossTextures> | null = null;

/** The boss's pieces as textures. Only the arena asks for them. */
export function bossTextures(): Promise<BossTextures> {
  loading ??= Promise.all(NAMES.map(async (name) => [name, await rasterise(pieceSvg(name), BOSS_TEXTURE_SCALE)] as const))
    .then((entries) => Object.fromEntries(entries) as BossTextures)
    .catch((error: unknown) => {
      loading = null;
      throw new Error('could not load the boss', { cause: error });
    });
  return loading;
}

const ease = (t: number) => t * t * (3 - 2 * t);
const FLASH = 0xff9a8a;

export class BossRig {
  readonly root = new Container();
  private readonly sprites: Record<PieceName, Sprite>;
  /** The head and its jaw nod together. */
  private readonly neck = new Container();
  private flashes = { shield: 0, core: 0 };
  /** 1 when the shield is on, 0 when it has dropped away. */
  private shieldOn = 1;

  constructor(textures: BossTextures) {
    this.sprites = Object.fromEntries(NAMES.map((name) => [name, this.piece(name, textures[name])])) as Record<PieceName, Sprite>;
    const { tail, spikes, legBack, body, legFront, jaw, head, arm, core, shield, crack1, crack2, crack3 } = this.sprites;
    const [nx, ny] = PIECES.head.joint;
    this.neck.pivot.set(nx, ny);
    this.neck.position.set(nx, ny);
    this.neck.addChild(jaw, head);
    this.root.addChild(tail, spikes, legBack, body, legFront, this.neck, arm, core, shield, crack1, crack2, crack3);
    this.root.pivot.set(BOSS_ART.middle, BOSS_ART.height);
  }

  private piece(name: PieceName, texture: Texture): Sprite {
    const { box, joint } = PIECES[name];
    const sprite = new Sprite(texture);
    sprite.anchor.set((joint[0] - box[0]) / box[2], (joint[1] - box[1]) / box[3]);
    sprite.position.set(joint[0], joint[1]);
    sprite.scale.set(1 / BOSS_TEXTURE_SCALE);
    return sprite;
  }

  /** The shield or the core was hit: it flashes. */
  hit(part: 'shield' | 'core'): void {
    this.flashes[part] = 0.12;
  }

  update(state: BossState, shieldFull: number, dt: number, clock: number, calm: boolean): void {
    const scale = BOSS_ART.metresPerUnit;
    // The drawing faces left.
    this.root.scale.set(state.facing === -1 ? scale : -scale, scale);
    this.root.position.x = state.x;
    this.pose(state, clock, calm);
    this.showShield(state, shieldFull, dt);
  }

  private pose(state: BossState, clock: number, calm: boolean): void {
    const { tail, legFront, legBack, jaw, arm, body, spikes, core } = this.sprites;
    const breath = calm ? 0 : Math.sin(clock * 2.2);
    let nod = breath * 0.015;
    let gape = 0.02 + (calm ? 0 : Math.max(0, Math.sin(clock * 1.1)) * 0.03);
    let swish = calm ? 0 : Math.sin(clock * 1.6) * 0.06;
    let reach = 1;
    let frontLift = 0;
    let frontSwing = 0;
    let backSwing = 0;
    let lean = 0;
    let crouch = 0;
    let armSwing = breath * 0.05;
    const warned = state.phase === 'warning' ? ease(Math.min(1, state.timer / 0.45)) : 0;
    const tremble = calm || state.phase !== 'warning' ? 0 : Math.sin(clock * 38) * 0.012;

    if (state.phase === 'warning') {
      switch (state.attack) {
        case 'stomp': {
          // Up it goes, held there, and down at the very end.
          const drop = Math.max(0, (state.timer - WARNING.stomp + 0.12) / 0.12);
          frontLift = 62 * warned * (1 - Math.min(1, drop));
          nod += 0.1 * warned;
          break;
        }
        case 'spit':
          nod += 0.2 * warned;
          gape = 0.42 * warned;
          break;
        case 'sweep':
          swish = -0.28 * warned;
          nod -= 0.08 * warned;
          break;
        case 'charge':
          lean = -0.09 * warned;
          nod -= 0.12 * warned;
          // Pawing the ground.
          frontSwing = Math.sin(state.timer * 11) * 0.3 * warned;
          frontLift = Math.max(0, Math.cos(state.timer * 11)) * 16 * warned;
          break;
        case 'pounce':
          // Crouching to spring.
          crouch = 0.14 * warned;
          nod -= 0.1 * warned;
          swish = 0.2 * warned;
          break;
        case 'roar':
          nod += 0.3 * warned;
          gape = 0.5 * warned;
          armSwing = 0.5 * warned;
          break;
      }
    } else if (state.phase === 'attacking' && state.attack === 'sweep') {
      // Down low and stretched right out, as far as it can hit, then back.
      const t = Math.min(1, state.timer / SWEEP.seconds);
      const out = Math.min(1, t * 2);
      swish = 0.62 * out;
      reach = 1 + 1.05 * out;
    } else if (state.phase === 'attacking' && state.attack === 'pounce') {
      // Stretched out going up, feet first coming down.
      const t = Math.min(1, state.timer / POUNCE.seconds);
      lean = 0.16 * (1 - 2 * t) * Math.min(1, state.y);
      frontSwing = 0.45 * (1 - t);
      backSwing = -0.4 * (1 - t);
      gape = 0.4;
      swish = -0.2;
    } else if (state.phase === 'attacking' || (state.phase === 'resting' && state.speed > 0)) {
      const pace = state.phase === 'attacking' ? 16 : 6;
      const stride = state.phase === 'attacking' ? 0.55 * Math.min(1, state.speed / CHARGE.speed + 0.3) : 0.25;
      frontSwing = Math.sin(clock * pace) * stride;
      backSwing = -frontSwing;
      frontLift = Math.max(0, Math.cos(clock * pace)) * 14;
      if (state.phase === 'attacking') {
        lean = -0.12;
        gape = 0.3;
      }
    } else if (state.phase === 'stunned') {
      nod = -0.22 + breath * 0.03;
      gape = 0.18;
      swish = 0.2;
      armSwing = -0.2;
    }

    this.neck.rotation = nod + tremble;
    jaw.rotation = -gape;
    tail.rotation = swish;
    tail.scale.x = reach / BOSS_TEXTURE_SCALE;
    legFront.rotation = frontSwing;
    legFront.y = PIECES.legFront.joint[1] - frontLift;
    legBack.rotation = backSwing;
    arm.rotation = armSwing + tremble * 3;
    this.root.rotation = this.root.scale.x > 0 ? lean : -lean;
    this.root.position.y = -state.y;
    this.root.scale.y *= 1 - crouch;
    const heave = breath * 1.5;
    for (const part of [body, spikes, core, this.sprites.shield, this.sprites.crack1, this.sprites.crack2, this.sprites.crack3]) {
      part.y = PIECES.body.joint[1] + (part === body || part === spikes ? 0 : 2) + heave;
    }
  }

  /** The shield drops away as the core opens, and slides back as it closes. It cracks as it weakens. */
  private showShield(state: BossState, full: number, dt: number): void {
    const { shield, crack1, crack2, crack3, core, body } = this.sprites;
    this.shieldOn += ((state.openFor > 0 || state.phase === 'defeated' ? 0 : 1) - this.shieldOn) * Math.min(1, dt * 9);
    const left = state.shield / full;
    shield.alpha = this.shieldOn;
    shield.y += (1 - this.shieldOn) * 90;
    shield.rotation = (1 - this.shieldOn) * -0.7;
    [crack1, crack2, crack3].forEach((crack, i) => (crack.visible = this.shieldOn > 0.9 && left < 0.8 - i * 0.28));
    this.flashes.shield = Math.max(0, this.flashes.shield - dt);
    this.flashes.core = Math.max(0, this.flashes.core - dt);
    shield.tint = this.flashes.shield > 0 ? 0xffe9a8 : 0xffffff;
    core.tint = body.tint = this.flashes.core > 0 ? FLASH : 0xffffff;
  }

  /** Every piece as it stands, to be thrown about when it's beaten. */
  pieces(): CarPiece[] {
    const layer = this.root.parent;
    if (!layer) return [];
    const mirrored = Math.sign(this.root.scale.x);
    return NAMES.filter((name) => !name.startsWith('crack') && name !== 'shield').map((name) => {
      const sprite = this.sprites[name];
      const at = layer.toLocal(sprite.parent!.toGlobal(sprite.position));
      return {
        texture: sprite.texture,
        anchor: { x: sprite.anchor.x, y: sprite.anchor.y },
        x: at.x,
        y: at.y,
        rotation: sprite.rotation * mirrored,
        scaleX: sprite.scale.x * this.root.scale.x,
        scaleY: sprite.scale.y * this.root.scale.y,
      };
    });
  }
}
