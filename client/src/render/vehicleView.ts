/**
 * Draws one car from its build and a pose. The body container lives in
 * chassis art units (scaled down to metres); wheels are drawn separately at
 * their own physics positions so the suspension visibly moves.
 *
 * A helicopter is drawn the same way with the design's flyer body in place
 * of the chassis, and a rotor on a mast behind every part. Seen side-on, a
 * spinning rotor's blades seem to shrink and grow; they spin faster while it
 * climbs. With Reduce Motion on the blades stay still.
 *
 * The walking robot's legs are drawn from the hull to wherever its feet are
 * (walkerLegs.ts); the physics says where that is.
 */
import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import { isHelicopter, isWalker, type Build } from '../../../shared/build.ts';
import { HELICOPTER_ART, MOUNTS, UNITS_PER_METRE, WALKER_ART, type Rect } from '../../../shared/mounts.ts';
import { isRolling, type AxleMountId, type MountId } from '../../../shared/parts.ts';
import { partPlacements } from '../../../shared/placements.ts';
import { PIVOT_IN_ART } from '../../../shared/sim/cannon.ts';
import { ORIGIN_ART, type VehiclePose } from '../../../shared/sim/vehicle.ts';
import { LEG_BOXES, STANDING_FEET, legPieces, type LegPiece, type Point } from './walkerLegs.ts';
import { TEXTURE_SCALE, requireTexture, type TextureSet } from './textures.ts';

const ART_TO_METRES = 1 / UNITS_PER_METRE;
const HOVER_GLOW = 0x7df3ff;
/** How far under a hover pad's middle its light sits: just over the ground. */
const HOVER_GLOW_BELOW_M = 0.3;

/**
 * How flat a bouncy wheel goes for each metre its suspension is pushed in,
 * and the flattest and tallest it gets. The suspension is part of every pose,
 * so the other player's wheels squash too.
 */
const BALL_SQUASH = { perMetre: 0.65, flattest: 0.24, tallest: 0.08 } as const;
/** A ball pushed in no further than this stays round, metres: ordinary driving. */
const BALL_FIRM_M = 0.04;
/** Half the height of ball.svg's ball. */
const BALL_RADIUS_M = 60 * ART_TO_METRES;

/** The middle of the blade in saw.svg. */
const SAW_HUB_ART = { x: 88, y: 62 } as const;
/** Radians a second: fast, but its teeth can still be seen. */
const SAW_SPIN = 11;

function artSprite(texture: Texture, x: number, y: number): Sprite {
  const sprite = new Sprite(texture);
  sprite.scale.set(1 / TEXTURE_SCALE);
  sprite.position.set(x, y);
  return sprite;
}

/** A leg picture is drawn at TEXTURE_SCALE, like every other. */
function placeLeg(sprite: Sprite, { x, y, rotation, scaleX, scaleY }: LegPiece): void {
  sprite.position.set(x, y);
  sprite.rotation = rotation;
  sprite.scale.set(scaleX / TEXTURE_SCALE, scaleY / TEXTURE_SCALE);
}

/** How much shorter a bouncy wheel is just now, as a share of its height. Negative is taller. */
function ballSquash(compression: number): number {
  const pushed = Math.sign(compression) * Math.max(0, Math.abs(compression) - BALL_FIRM_M);
  return Math.max(-BALL_SQUASH.tallest, Math.min(BALL_SQUASH.flattest, pushed * BALL_SQUASH.perMetre));
}

/** A point in the world, in the art units of a vehicle with this pose. */
function worldToArt(point: Point, { x, y, angle }: VehiclePose): Point {
  const dx = point.x - x;
  const dy = point.y - y;
  return {
    x: ORIGIN_ART.x + (dx * Math.cos(angle) + dy * Math.sin(angle)) * UNITS_PER_METRE,
    y: ORIGIN_ART.y - (dy * Math.cos(angle) - dx * Math.sin(angle)) * UNITS_PER_METRE,
  };
}

export class VehicleView {
  readonly root = new Container();
  private readonly body = new Container();
  private readonly flame = new Graphics();
  private readonly wheels = new Map<AxleMountId, Sprite>();
  private readonly springs = new Map<AxleMountId, Sprite>();
  /** Axles with a hover pad: it stays level with the car instead of turning, over a pulsing glow. */
  private readonly hovering = new Map<AxleMountId, Graphics>();
  private hoverClock = 0;
  /** Axles with a bouncy wheel. The ball turns inside its holder, so the holder can squash it from above whichever way up it is. */
  private readonly ballHolders = new Map<AxleMountId, Container>();
  /** One per cannon, in the order the sim's Cannons lists them. */
  private readonly turrets: Sprite[] = [];
  private flicker = 0;
  /** The helicopter's rotor blades, or null for a car. */
  private rotor: Sprite | null = null;
  private rotorTurn = 0;
  /** The saw's blade, if it has one. */
  private blade: Sprite | null = null;
  /** The walking robot's leg pieces, in the order `legPieces` lists them. */
  private legs: Sprite[] = [];

  constructor(
    build: Build,
    textures: TextureSet,
    private readonly calm = false,
  ) {
    this.body.scale.set(ART_TO_METRES);
    this.body.pivot.set(ORIGIN_ART.x, ORIGIN_ART.y);
    this.root.addChild(this.body);

    const placements = partPlacements(build);
    const cannons = placements.filter((p) => p.part === 'cannon');
    const order = MOUNTS.drawOrder;
    const layerOf = (mount: MountId) => order.indexOf(mount);
    this.drawFlame(placements.find((p) => p.part === 'booster')?.rect);
    this.body.addChild(this.flame);
    const helicopter = isHelicopter(build);
    if (helicopter) this.addRotor(textures, build.parts.rotor === 'turbo' ? 'turbo' : 'propeller');

    for (const layer of order) {
      if (layer === 'chassis' && helicopter) {
        const { x, y, w } = HELICOPTER_ART.body;
        const flyer = artSprite(requireTexture(textures, 'flyer'), x, y);
        flyer.scale.set(w / flyer.texture.width);
        this.body.addChild(flyer);
        continue;
      }
      if (layer === 'chassis' && isWalker(build)) {
        this.addWalkerBody(textures, build.parts.middle === undefined);
        continue;
      }
      if (layer === 'chassis') {
        this.body.addChild(artSprite(requireTexture(textures, 'chassis'), 0, 0));
        continue;
      }
      if (layer === 'springs') {
        for (const mount of ['rearAxle', 'frontAxle'] as const) {
          if (!build.springs[mount]) continue;
          const axle = MOUNTS.mounts[mount];
          const spring = artSprite(requireTexture(textures, 'spring'), axle.x, axle.y);
          spring.anchor.set(0.5, 1);
          this.springs.set(mount, spring);
          this.body.addChild(spring);
        }
        continue;
      }
      for (const p of placements) {
        if (layerOf(p.mount) !== order.indexOf(layer) || isRolling(p.part)) continue;
        if (p.part === 'saw') {
          this.addSaw(textures, p.rect);
          continue;
        }
        const sprite = artSprite(requireTexture(textures, p.part), p.rect.x, p.rect.y);
        if (p.part === 'cannon') {
          // Turns on the middle of its dome, where the sim fires from.
          sprite.anchor.set(PIVOT_IN_ART.x, PIVOT_IN_ART.y);
          sprite.position.set(p.rect.x + p.rect.w * PIVOT_IN_ART.x, p.rect.y + p.rect.h * PIVOT_IN_ART.y);
          this.turrets[cannons.indexOf(p)] = sprite;
        }
        this.body.addChild(sprite);
      }
    }

    // A helicopter's turret points down too. In front of the cabin, you can
    // still see where it is aiming.
    if (helicopter && this.turrets.length > 0) this.body.addChild(...this.turrets);

    for (const mount of ['rearAxle', 'frontAxle'] as const) {
      const rolling = build.parts[mount];
      if (!rolling || !isRolling(rolling)) continue;
      if (rolling === 'hover') this.addHoverGlow(mount);
      // Wheels of every kind turn with the physics wheel; a hover pad stays level.
      const wheel = new Sprite(requireTexture(textures, rolling));
      wheel.anchor.set(0.5);
      wheel.scale.set(ART_TO_METRES / TEXTURE_SCALE);
      this.wheels.set(mount, wheel);
      if (rolling === 'ball') this.addBallHolder(mount, wheel);
      else this.root.addChild(wheel);
    }
    this.flame.visible = false;
  }

  /** The blade turns on its own, behind the arm that holds it. */
  private addSaw(textures: TextureSet, rect: Rect): void {
    this.blade = artSprite(requireTexture(textures, 'saw-blade'), rect.x + SAW_HUB_ART.x, rect.y + SAW_HUB_ART.y);
    this.blade.anchor.set(0.5);
    this.body.addChild(this.blade, artSprite(requireTexture(textures, 'saw-arm'), rect.x, rect.y));
  }

  private addBallHolder(mount: AxleMountId, ball: Sprite): void {
    const holder = new Container();
    holder.addChild(ball);
    this.ballHolders.set(mount, holder);
    this.root.addChild(holder);
  }

  /** Flattens the ball against the ground, keeping its bottom where it was, and lets it bulge sideways. */
  private updateBall(holder: Container, wheel: VehiclePose['wheels'][number], angle: number): void {
    const squash = this.calm ? 0 : ballSquash(wheel.compression);
    const sink = squash * BALL_RADIUS_M;
    holder.position.set(wheel.x + Math.sin(angle) * sink, -wheel.y + Math.cos(angle) * sink);
    holder.rotation = -angle;
    holder.scale.set(1 + squash * 0.7, 1 - squash);
  }

  /** The soft light a hover pad floats on, in the art's own blue. Drawn in centimetres so it stays round. */
  private addHoverGlow(mount: AxleMountId): void {
    const glow = new Graphics();
    for (const [w, h, alpha] of [[62, 20, 0.16], [48, 14, 0.22], [32, 8, 0.35]] as const) glow.ellipse(0, 0, w, h).fill({ color: HOVER_GLOW, alpha });
    glow.scale.set(0.01);
    this.hovering.set(mount, glow);
    this.root.addChild(glow);
  }

  private updateHoverGlow(glow: Graphics, wheel: VehiclePose['wheels'][number], angle: number): void {
    glow.position.set(wheel.x + Math.sin(angle) * HOVER_GLOW_BELOW_M, -wheel.y + Math.cos(angle) * HOVER_GLOW_BELOW_M);
    glow.rotation = -angle;
    glow.alpha = this.calm ? 0.85 : 0.8 + 0.2 * Math.sin(this.hoverClock * 7 + wheel.x);
  }

  /** Legs, then the glass dome, then the hull. A part on the middle mount goes where the dome was. */
  private addWalkerBody(textures: TextureSet, dome: boolean): void {
    this.legs = legPieces(STANDING_FEET).map((piece) => {
      const box = LEG_BOXES[piece.art];
      const sprite = new Sprite(requireTexture(textures, piece.art));
      sprite.anchor.set(-box.x / box.w, -box.y / box.h);
      placeLeg(sprite, piece);
      return sprite;
    });
    this.body.addChild(...this.legs);
    const pictures = [...(dome ? (['dome'] as const) : []), 'hull' as const];
    for (const name of pictures) {
      const { x, y, w, h } = WALKER_ART[name];
      const sprite = artSprite(requireTexture(textures, `walker-${name}`), x, y);
      sprite.setSize(w, h);
      this.body.addChild(sprite);
    }
  }

  private moveLegs(pose: VehiclePose): void {
    if (this.legs.length === 0 || !pose.feet) return;
    const soles = pose.feet.map((foot) => worldToArt(foot, pose));
    legPieces(soles, pose.angle).forEach((piece, i) => placeLeg(this.legs[i]!, piece));
  }

  /** The mast and rotor, at the back of the body so roof parts sit in front of the mast. */
  private addRotor(textures: TextureSet, art: 'propeller' | 'turbo'): void {
    const { mast, rotor } = HELICOPTER_ART;
    const pole = new Graphics().roundRect(mast.x, mast.y, mast.w, mast.h, 5).fill('#8a94a9');
    const blades = artSprite(requireTexture(textures, art), rotor.x + rotor.w / 2, rotor.y);
    blades.anchor.set(0.5, 0);
    blades.scale.set(rotor.w / blades.texture.width);
    this.rotor = blades;
    this.body.addChild(pole, blades);
  }

  /** The booster flame, using the shape from the explore reference picture, at the back of the booster wherever this body carries it. */
  private drawFlame(booster: Rect | undefined): void {
    this.flame
      .poly([-54, 195.8, -119, 198.4, -150.2, 214, -119, 229.6, -54, 232.2])
      .fill('#ff9d1f')
      .poly([-54, 204.9, -90.4, 206.2, -108.6, 214, -90.4, 221.8, -54, 223.1])
      .fill('#fff2a8');
    this.flame.pivot.set(-54, 214);
    if (booster) this.flame.position.set(booster.x, booster.y + booster.h / 2);
  }

  /**
   * Points each turret (0 = straight ahead, π = straight back, radians
   * anticlockwise). Aiming backwards it flips over, so the dome stays on top.
   */
  aimTurrets(aims: readonly number[]): void {
    this.turrets.forEach((turret, i) => {
      const aim = aims[i] ?? 0;
      turret.rotation = -aim;
      turret.scale.y = (Math.cos(aim) < 0 ? -1 : 1) / TEXTURE_SCALE;
    });
  }

  update(pose: VehiclePose, dt: number): void {
    this.hoverClock += dt;
    this.body.position.set(pose.x, -pose.y);
    this.body.rotation = -pose.angle;
    for (const wheel of pose.wheels) {
      const sprite = this.wheels.get(wheel.mount);
      const holder = this.ballHolders.get(wheel.mount);
      if (sprite && holder) {
        this.updateBall(holder, wheel, pose.angle);
        sprite.rotation = pose.angle - wheel.angle;
      } else if (sprite) {
        sprite.position.set(wheel.x, -wheel.y);
        sprite.rotation = this.hovering.has(wheel.mount) ? -pose.angle : -wheel.angle;
      }
      const glow = this.hovering.get(wheel.mount);
      if (glow) this.updateHoverGlow(glow, wheel, pose.angle);
      const spring = this.springs.get(wheel.mount);
      if (spring) spring.scale.y = (1 - wheel.compression * 1.6) / TEXTURE_SCALE;
    }
    this.spinRotor(pose, dt);
    if (this.blade && !this.calm) this.blade.rotation += SAW_SPIN * dt;
    this.moveLegs(pose);
    this.flame.visible = pose.boosting;
    if (pose.boosting) {
      this.flicker += dt * 40;
      this.flame.scale.set(0.85 + 0.25 * Math.abs(Math.sin(this.flicker)), 1);
    }
  }

  private spinRotor(pose: VehiclePose, dt: number): void {
    const rotor = this.rotor;
    if (!rotor || this.calm) return;
    // Idling on the ground it turns slowly; flying, fast; climbing, fastest.
    const speed = pose.grounded && !pose.lifting ? 6 : pose.lifting ? 26 : 18;
    this.rotorTurn += speed * dt;
    const size = HELICOPTER_ART.rotor.w / rotor.texture.width;
    rotor.scale.x = size * (0.25 + 0.75 * Math.abs(Math.cos(this.rotorTurn)));
  }

  /**
   * Every picture the car is made of (chassis, parts, wheels, springs), each
   * with where it is right now, in the coordinates of the layer the car is
   * drawn on. The explosion copies these and throws them apart.
   */
  pieces(): CarPiece[] {
    const layer = this.root.parent;
    if (!layer) return [];
    const sprites = [...this.body.children, ...this.wheels.values()].filter((child): child is Sprite => child instanceof Sprite);
    return sprites.map((sprite) => {
      const parent = sprite.parent!;
      const at = layer.toLocal(parent.toGlobal(sprite.position));
      const inBody = parent === this.body;
      return {
        texture: sprite.texture,
        anchor: { x: sprite.anchor.x, y: sprite.anchor.y },
        x: at.x,
        y: at.y,
        rotation: sprite.rotation + (parent === this.root ? 0 : parent.rotation),
        scaleX: sprite.scale.x * (inBody ? this.body.scale.x : 1),
        scaleY: sprite.scale.y * (inBody ? this.body.scale.y : 1),
      };
    });
  }

  destroy(): void {
    this.root.destroy({ children: true });
  }
}

/** One picture of the car, frozen where it was: see `VehicleView.pieces`. */
export interface CarPiece {
  texture: Texture;
  anchor: { x: number; y: number };
  x: number;
  y: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
}
