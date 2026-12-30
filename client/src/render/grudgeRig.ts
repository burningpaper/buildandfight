/**
 * Big Grudge as a puppet. His body sits on springs over two wheels that stay
 * on the ground, so he can crouch, rear up, shake and slump. His jaw opens,
 * and shoots out on a ram to bite.
 *
 * What a shell can hit is drawn where the game says it is: with his tyre flat,
 * his body comes down by his data sheet's `slump`, and tips round the engine's
 * red core, so the core itself comes straight down.
 *
 * The drawing faces left. Turned round, the whole puppet is mirrored.
 */
import { Container, Graphics, type Sprite } from 'pixi.js';
import { BIG_GRUDGE, GRUDGE_ART, GRUDGE_WHEEL, type BossState } from '../../../shared/sim/boss/index.ts';
import type { BossPuppet } from './bossLook.ts';
import { brokenOff, hang } from './bossPieces.ts';
import { GRUDGE_PIECES, GRUDGE_PIECE_NAMES, GRUDGE_SPOTS, type GrudgePiece, type GrudgeTextures } from './grudgeArt.ts';
import { airInTyre, grudgePose, type GrudgePose } from './grudgePose.ts';
import { grudgeRide } from './grudgeRide.ts';
import { GrudgeWheel } from './grudgeWheel.ts';
import { BOSS_TEXTURE_SCALE } from './textures.ts';
import type { CarPiece } from './vehicleView.ts';

const M = GRUDGE_ART.metresPerUnit;
const METRE = 1 / M;
const CORE = GRUDGE_PIECES.core.joint;
const HINGE = GRUDGE_PIECES.jawUpper.joint;
/** The back tyre meets the ground here: he rears up round it. */
const HEEL = [GRUDGE_SPOTS.backAxle[0], GRUDGE_ART.ground] as const;
const NOSE_DOWN_WHEN_FLAT = -0.06;
/** How far his jaw goes to bite: its tip to the end of its reach, and its middle to the middle of what it hits. */
const SNAP = BIG_GRUDGE.snap!;
const BITE = {
  x: GRUDGE_SPOTS.jawTip[0] - (GRUDGE_ART.middle - (BIG_GRUDGE.body.ahead + SNAP.reach) * METRE),
  y: GRUDGE_ART.ground - (SNAP.height / 2) * METRE - HINGE[1],
} as const;

const LIT = 0xffffff;
const TYRE_FLASH = 0xffc27a;
const CORE_FLASH = 0xff9a8a;
/** The core can't be hurt while he's up on both tyres, so it only smoulders. */
const CORE_ASLEEP = 0xc39aa6;
const HOT_PIPE = 0xff8a4a;
const EMBER = 0xff5a2b;
const FIRE_CORE = 0xffd27a;
const EYE = 0xff2b3c;
const FLASH_S = 0.12;

export class GrudgeRig implements BossPuppet {
  readonly root = new Container();
  /** All of him, so he can rear up on his back wheels. */
  private readonly truck = new Container();
  /** All but the wheels, on its springs. */
  private readonly cab = new Container();
  private readonly jaw = new Container();
  /** Light round the core, under it, and on his eyes and exhausts, over everything. */
  private readonly halo = new Graphics();
  private readonly glare = new Graphics();
  private readonly sprites: Record<GrudgePiece, Sprite>;
  private readonly front: GrudgeWheel;
  private readonly back: GrudgeWheel;
  private readonly flashes = { shield: 0, core: 0 };
  /** Air in his front tyre: 1 full, 0 flat. */
  private air = 1;
  private lastX: number | null = null;

  constructor(textures: GrudgeTextures) {
    this.sprites = Object.fromEntries(GRUDGE_PIECE_NAMES.map((name) => [name, hang(GRUDGE_PIECES[name], textures[name])])) as Record<GrudgePiece, Sprite>;
    this.front = new GrudgeWheel(textures, GRUDGE_SPOTS.frontAxle, true);
    this.back = new GrudgeWheel(textures, GRUDGE_SPOTS.backAxle, false);
    const { chassis, pipes, flameBack, flameFront, body, eyes, horns, spikes, flag, engine, core, ram, head, gullet, jawLower, jawUpper } = this.sprites;
    this.jaw.addChild(gullet, jawLower, jawUpper);
    this.cab.addChild(chassis, pipes, flameBack, flameFront, body, eyes, horns, spikes, flag, engine, this.halo, core, ram, head, this.jaw, this.glare);
    this.cab.pivot.set(...CORE);
    this.truck.addChild(this.cab, this.back.root, this.front.root);
    this.truck.pivot.set(...HEEL);
    this.truck.position.set(...HEEL);
    this.root.addChild(this.truck);
    this.root.pivot.set(GRUDGE_ART.middle, GRUDGE_ART.ground);
  }

  hit(part: 'shield' | 'core'): void {
    this.flashes[part] = FLASH_S;
  }

  update(state: BossState, shieldFull: number, dt: number, clock: number, calm: boolean): void {
    const pose = grudgePose(state, BIG_GRUDGE, clock, calm);
    this.root.scale.set(state.facing === -1 ? M : -M, M);
    const ride = grudgeRide(state);
    this.root.position.set(state.x, -state.y - ride.up);
    this.root.rotation = -state.facing * (pose.roll + ride.roll);
    this.truck.rotation = pose.wheelie;
    // It goes with a bang, and fills again more slowly.
    const air = airInTyre(state);
    this.air += (air - this.air) * Math.min(1, dt * (air < this.air ? 16 : 9));
    this.poseCab(pose, clock, calm);
    this.poseJaw(pose);
    this.rollWheels(state, pose, dt);
    this.light(state, pose, clock, calm);
    this.showHits(state, shieldFull, dt, calm);
  }

  private poseCab(pose: GrudgePose, clock: number, calm: boolean): void {
    const { engine, core, flag } = this.sprites;
    const flat = 1 - this.air;
    const shake = Math.sin(clock * 41) * 0.9 * pose.shake;
    this.cab.position.set(CORE[0], CORE[1] + (BIG_GRUDGE.slump * flat + pose.drop) * METRE + shake);
    this.cab.rotation = NOSE_DOWN_WHEN_FLAT * flat + pose.tilt;
    // The engine rattles on its mounts, out of step with the rest of him.
    const rattle = Math.sin(clock * 53) * 0.7 * pose.shake;
    engine.y = GRUDGE_PIECES.engine.joint[1] + rattle;
    core.y = CORE[1] + rattle;
    flag.rotation = calm ? 0 : Math.sin(clock * 2.3) * 0.06;
  }

  private poseJaw({ gape, bite }: GrudgePose): void {
    const { jawUpper, jawLower, gullet, ram } = this.sprites;
    jawUpper.rotation = 0.42 * gape;
    jawLower.rotation = -0.5 * gape;
    gullet.visible = gape > 0.05;
    gullet.scale.y = gape / BOSS_TEXTURE_SCALE;
    this.jaw.position.set(-BITE.x * bite, BITE.y * bite);
    ram.visible = bite > 0.02;
    ram.rotation = Math.atan2(-BITE.y, BITE.x);
    ram.scale.x = (Math.hypot(BITE.x, BITE.y) * bite) / (GRUDGE_PIECES.ram.box[2] * BOSS_TEXTURE_SCALE);
  }

  private rollWheels(state: BossState, { spin }: GrudgePose, dt: number): void {
    const moved = this.lastX === null ? 0 : (state.x - this.lastX) * state.facing;
    this.lastX = state.x;
    const rolled = moved / GRUDGE_WHEEL.radius;
    // Only the back wheels are driven.
    this.front.turn(rolled);
    this.back.turn(rolled + spin * dt);
  }

  /** His exhausts, his eyes and his red core. */
  private light(state: BossState, pose: GrudgePose, clock: number, calm: boolean): void {
    const { flameBack, flameFront, pipes } = this.sprites;
    [flameBack, flameFront].forEach((flame, i) => {
      const flicker = calm ? 1 : 1 + 0.16 * Math.sin(clock * 47 + i * 2);
      flame.visible = pose.flames > 0;
      flame.scale.set((Math.sqrt(pose.flames) * (2 - flicker)) / BOSS_TEXTURE_SCALE, (pose.flames * flicker) / BOSS_TEXTURE_SCALE);
    });
    pipes.tint = mix(LIT, HOT_PIPE, pose.heat);
    const g = this.glare.clear();
    if (pose.heat > 0) for (const [x, y] of GRUDGE_SPOTS.pipeTips) glow(g, x, y, 14 + 34 * pose.heat, EMBER, FIRE_CORE);
    if (state.health <= state.maxHealth / 2 && state.phase !== 'stunned') {
      const size = calm ? 1 : 1 + 0.14 * Math.sin(clock * 7);
      glow(g, ...GRUDGE_SPOTS.windowEye, 40 * size, EYE, EMBER);
      glow(g, ...GRUDGE_SPOTS.headEye, 32 * size, EYE, EMBER);
    }
    this.lightCore(state.openFor > 0, clock, calm);
  }

  /** Open to be hurt, the core blazes and beats like a heart. */
  private lightCore(open: boolean, clock: number, calm: boolean): void {
    const beat = open && !calm ? 1.1 + 0.08 * Math.sin(clock * 8) : open ? 1.12 : 1;
    this.sprites.core.scale.set(beat / BOSS_TEXTURE_SCALE);
    const g = this.halo.clear();
    if (!open) return;
    const [x, y] = CORE;
    g.star(x, y, 12, 78 * beat, 46).fill({ color: EMBER, alpha: 0.5 });
    g.circle(x, y, 56 * beat).fill({ color: FIRE_CORE, alpha: 0.55 });
  }

  private showHits(state: BossState, shieldFull: number, dt: number, calm: boolean): void {
    const { core, engine, body } = this.sprites;
    this.flashes.shield = Math.max(0, this.flashes.shield - dt);
    this.flashes.core = Math.max(0, this.flashes.core - dt);
    const tyreHit = this.flashes.shield > 0 && !calm;
    const coreHit = this.flashes.core > 0 && !calm;
    core.tint = coreHit ? CORE_FLASH : state.openFor > 0 ? LIT : CORE_ASLEEP;
    engine.tint = body.tint = coreHit ? CORE_FLASH : LIT;
    this.front.pose(this.air, BIG_GRUDGE.slump * METRE, state.shield / shieldFull, tyreHit ? TYRE_FLASH : LIT);
    this.back.pose(1, 0, 1, LIT);
  }

  pieces(): CarPiece[] {
    const { chassis, pipes, body, horns, spikes, flag, engine, core, head, jawLower, jawUpper } = this.sprites;
    return brokenOff(this.root, [chassis, pipes, body, horns, spikes, flag, engine, core, head, jawLower, jawUpper, ...this.back.pieces(), ...this.front.pieces()]);
  }
}

function glow(g: Graphics, x: number, y: number, radius: number, outer: number, inner: number): void {
  g.circle(x, y, radius).fill({ color: outer, alpha: 0.32 });
  g.circle(x, y, radius * 0.55).fill({ color: inner, alpha: 0.5 });
}

/** Between two colours, 0 to 1. */
function mix(from: number, to: number, t: number): number {
  const channel = (shift: number) => Math.round(((from >> shift) & 255) * (1 - t) + ((to >> shift) & 255) * t) << shift;
  return channel(16) | channel(8) | channel(0);
}
