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
 * A propeller on a car's roof is two pictures: its blades, which do the same,
 * and in front of them the pole they turn on.
 *
 * The walking robot's legs are drawn from the hull to wherever its feet are
 * (walkerLegs.ts); the physics says where that is.
 *
 * A cannon turns as a whole on its dome. The silly weapons move in ways of
 * their own: see sillyGun.ts.
 */
import { Container, Graphics, Rectangle, Sprite, Texture } from 'pixi.js';
import { isHelicopter, isWalker, type Build } from '../../../shared/build.ts';
import { HELICOPTER_ART, MOUNTS, UNITS_PER_METRE, WALKER_ART, type Rect } from '../../../shared/mounts.ts';
import { isGun, isRolling, type AxleMountId, type MountId } from '../../../shared/parts.ts';
import { partPlacements, type Placement } from '../../../shared/placements.ts';
import { CAR_RIDE_HEIGHT } from '../../../shared/sim/robots/types.ts';
import { PIVOT_IN_ART } from '../../../shared/sim/turrets.ts';
import { isSilly, type SillyId } from '../../../shared/sim/silly/index.ts';
import { CLAW_IN_ART, ORIGIN_ART, type VehiclePose } from '../../../shared/sim/vehicle.ts';
import { LEG_BOXES, footTilt, STANDING_FEET, legPieces, type LegPiece, type Point } from './walkerLegs.ts';
import { PopGunView } from './popGunView.ts';
import { SillyGun, type Tether } from './sillyGun.ts';
import type { GunState } from '../game/ammoWatch.ts';
import { TEXTURE_SCALE, requireTexture, type TextureSet } from './textures.ts';

const ART_TO_METRES = 1 / UNITS_PER_METRE;
/** An empty gun: grey, with its barrel hanging this far down, radians. */
const EMPTY_TINT = 0x8d93ab;
const HANGING = -0.45;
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

/** The grabber: where its jaws turn in grab.svg, how far apart they stand, and shut on something. Radians, from as they're drawn. */
const CLAW = { hub: { x: 58, y: 62 }, open: 0.2, shut: 0.06, quick: 14 } as const;
/** What's in the claw, in art units. */
const LOAD = { radius: 42, face: 0xb98a5e, edge: 0x4a3222, light: 0xe6c39a } as const;

/** A flame out of the front starts this far inside the nose part's tip, art units, so there's no gap. */
const FLAME_INSIDE_NOSE = 10;
/**
 * How each booster burns: where its nozzles are, as shares of its picture (up
 * and down from its middle, and in from its back end), and how big the flames
 * are against the plain booster's.
 */
const FLAMES = {
  booster: { nozzles: [0], inside: 0, long: 1, tall: 1 },
  twin: { nozzles: [-0.253, 0.202], inside: 0.17, long: 1.5, tall: 1.2 },
} as const;
/** The front end of a body with nothing on its nose, art units. */
const frontOf = (build: Build): number => {
  const { x, w } = isHelicopter(build) ? HELICOPTER_ART.body : isWalker(build) ? WALKER_ART.hull : { x: 0, w: MOUNTS.mounts.nose.x };
  return x + w;
};

/** A squashed vehicle is this much lower, and this much longer. */
const SQUASHED = { lower: 0.62, longer: 0.16 } as const;
/** Where the Helper bot sits, when it's away flying: art units. */
const HELPER_PAD = { wide: 78, tall: 12, pole: 20 } as const;

/** The middle of the blade in saw.svg. */
const SAW_HUB_ART = { x: 88, y: 62 } as const;
/** Radians a second: fast, but its teeth can still be seen. */
const SAW_SPIN = 11;

/** The magnet's pull: rings closing in on its poles, over and over. Art units, and rounds a second. */
const MAGNET_PULL = { rings: 3, reach: 120, spread: 0.62, perSecond: 0.75, colour: 0xbfeaff, width: 7 } as const;
/** propeller.svg's blades, which turn, and its pole, which doesn't, in the art's own units. */
const PROPELLER_BLADES = new Rectangle(0, 0, 260, 27);
const PROPELLER_POLE = new Rectangle(106, 0, 48, 84);
/** Radians a second, waiting and with Float held. */
const PROPELLER_SPIN = { idle: 3, held: 26 } as const;

/** Part of a picture. Kept for as long as the picture is, since the explosion may still be showing it when the car has gone. */
const pictureParts = new WeakMap<Texture, Map<Rectangle, Texture>>();
function pictureOf(whole: Texture, part: Rectangle): Texture {
  const parts = pictureParts.get(whole) ?? new Map<Rectangle, Texture>();
  pictureParts.set(whole, parts);
  let texture = parts.get(part);
  if (!texture) {
    const { x, y, width, height } = part;
    texture = new Texture({ source: whole.source, frame: new Rectangle(x * TEXTURE_SCALE, y * TEXTURE_SCALE, width * TEXTURE_SCALE, height * TEXTURE_SCALE) });
    parts.set(part, texture);
  }
  return texture;
}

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

/** Nothing is ever drawn with no height at all: half-way through turning over, it's edge on. */
const THINNEST = 0.04;

/** How tall a vehicle looks, as a share of its height. Negative on a ceiling, where it's its own mirror image. */
function rollOf({ roll = 1 }: VehiclePose): number {
  return (roll < 0 ? -1 : 1) * Math.max(THINNEST, Math.abs(roll));
}

/** A point in the world, in the art units of a vehicle with this pose. */
function worldToArt(point: Point, pose: VehiclePose): Point {
  const { x, y, angle } = pose;
  const dx = point.x - x;
  const dy = point.y - y;
  return {
    x: ORIGIN_ART.x + (dx * Math.cos(angle) + dy * Math.sin(angle)) * UNITS_PER_METRE,
    y: ORIGIN_ART.y - ((dy * Math.cos(angle) - dx * Math.sin(angle)) * UNITS_PER_METRE) / rollOf(pose),
  };
}

/** The other way round: a point in the art units of a vehicle with this pose, in the world. */
function artToWorld(point: Point, pose: VehiclePose): Point {
  const { x, y, angle } = pose;
  const ahead = (point.x - ORIGIN_ART.x) / UNITS_PER_METRE;
  const up = ((ORIGIN_ART.y - point.y) / UNITS_PER_METRE) * rollOf(pose);
  return { x: x + ahead * Math.cos(angle) - up * Math.sin(angle), y: y + ahead * Math.sin(angle) + up * Math.cos(angle) };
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
  /** Every wheel turns inside a holder, so the holder can squash it from above whichever way up it is. */
  private readonly holders = new Map<AxleMountId, Container>();
  /** The axles with a bouncy wheel, which goes flat when it lands. */
  private readonly balls = new Set<AxleMountId>();
  /** One per gun, in the order the sim lists their aims (Guns.aims). */
  private readonly turrets: (Sprite | SillyGun)[] = [];
  /** The silly weapons among them. */
  private readonly sillies: SillyGun[] = [];
  private flicker = 0;
  /** Where the flame starts, in art units: at the booster, or at the front when it's pushing backwards. */
  private flameAt = { back: { x: 0, y: 0 }, front: { x: 0, y: 0 } };
  /** The helicopter's rotor blades, or null for a car. */
  private rotor: Sprite | null = null;
  private rotorTurn = 0;
  /** The saw's blade, if it has one. */
  private blade: Sprite | null = null;
  /** The magnet's rings, if it has one. */
  private pull: Graphics | null = null;
  private pullClock = 0;
  /** A propeller part's blades: every one of them turns, though only the first does anything. */
  private readonly propellers: Sprite[] = [];
  private propellerTurn = 0;
  /** The grabber's jaws and what's in them, if it has one. */
  private claw: { top: Sprite; bottom: Sprite; load: Graphics; turn: number } | null = null;
  private carrying = false;
  /** The Helper bots on it, and the empty pad that's under each. */
  private readonly helpers: { bot: Sprite; pad: Graphics }[] = [];
  /** The axles with tank tracks: they stay level with the car instead of turning. */
  private readonly tracked = new Set<AxleMountId>();
  /** The walking robot's leg pieces, in the order `legPieces` lists them. */
  private legs: Sprite[] = [];

  private popGun: PopGunView | null = null;

  constructor(
    private readonly build: Build,
    textures: TextureSet,
    private readonly calm = false,
  ) {
    this.body.scale.set(ART_TO_METRES);
    this.body.pivot.set(ORIGIN_ART.x, ORIGIN_ART.y);
    this.root.addChild(this.body);

    const placements = partPlacements(build);
    const guns = placements.filter((p) => isGun(p.part));
    const order = MOUNTS.drawOrder;
    const layerOf = (mount: MountId) => order.indexOf(mount);
    this.drawFlame(build, placements);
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
        if (p.part === 'magnet') this.addPull(p.rect);
        if (p.part === 'propeller') {
          this.addPropeller(textures, p.rect);
          continue;
        }
        if (p.part === 'grab') {
          this.addClaw(textures, p.rect);
          continue;
        }
        if (isSilly(p.part)) {
          const gun = new SillyGun(p.part, p.rect, textures, calm);
          this.turrets[guns.indexOf(p)] = gun;
          this.sillies.push(gun);
          this.body.addChild(gun.root);
          continue;
        }
        const sprite = artSprite(requireTexture(textures, p.part), p.rect.x, p.rect.y);
        if (p.part === 'helper') this.addHelperPad(sprite, p.rect);
        if (isGun(p.part)) {
          // Turns on the middle of its dome, where the sim fires from.
          sprite.anchor.set(PIVOT_IN_ART.x, PIVOT_IN_ART.y);
          sprite.position.set(p.rect.x + p.rect.w * PIVOT_IN_ART.x, p.rect.y + p.rect.h * PIVOT_IN_ART.y);
          this.turrets[guns.indexOf(p)] = sprite;
        }
        this.body.addChild(sprite);
      }
    }

    // A helicopter's turret points down too. In front of the cabin, you can
    // still see where it is aiming.
    if (helicopter && this.turrets.length > 0) this.body.addChild(...this.turrets.map((turret) => (turret instanceof SillyGun ? turret.root : turret)));

    for (const mount of ['rearAxle', 'frontAxle'] as const) {
      const rolling = build.parts[mount];
      if (!rolling || !isRolling(rolling)) continue;
      if (rolling === 'hover') this.addHoverGlow(mount);
      if (rolling === 'tracks') this.tracked.add(mount);
      // Wheels of every kind turn with the physics wheel; a hover pad stays level.
      const wheel = new Sprite(requireTexture(textures, rolling));
      wheel.anchor.set(0.5);
      wheel.scale.set(ART_TO_METRES / TEXTURE_SCALE);
      this.wheels.set(mount, wheel);
      if (rolling === 'ball') this.balls.add(mount);
      this.addHolder(mount, wheel);
    }
    this.flame.visible = false;
  }

  private addHelperPad(bot: Sprite, { x, y, w, h }: Rect): void {
    const { wide, tall, pole } = HELPER_PAD;
    const pad = new Graphics({ position: { x: x + w / 2, y: y + h }, visible: false });
    pad.rect(-9, -pole, 18, pole).fill('#454e63');
    pad.roundRect(-wide / 2, -pole - tall, wide, tall, 6).fill('#ffd23a').stroke({ color: '#8a6a10', width: 4 });
    pad.circle(0, -pole - tall / 2, 4).fill('#141a33');
    this.helpers.push({ bot, pad });
    this.body.addChild(pad);
  }

  /** Out driving, the Helper bot flies beside the vehicle (gadgets/helper.ts). Only its pad is left behind. */
  sendHelpersOut(): void {
    for (const { bot, pad } of this.helpers) {
      bot.visible = false;
      pad.visible = true;
    }
  }

  /** Flattened on the spot by something heavy: 0 not at all, 1 as flat as it gets. Wheels and all, and its feet stay on the ground. */
  squash(flatness: number, { x, y }: { x: number; y: number }): void {
    const [wide, tall] = [1 + SQUASHED.longer * flatness, 1 - SQUASHED.lower * flatness];
    const foot = -y + CAR_RIDE_HEIGHT;
    this.root.scale.set(wide, tall);
    this.root.position.set(x * (1 - wide), foot * (1 - tall));
  }

  /** The blade turns on its own, behind the arm that holds it. */
  private addSaw(textures: TextureSet, rect: Rect): void {
    this.blade = artSprite(requireTexture(textures, 'saw-blade'), rect.x + SAW_HUB_ART.x, rect.y + SAW_HUB_ART.y);
    this.blade.anchor.set(0.5);
    this.body.addChild(this.blade, artSprite(requireTexture(textures, 'saw-arm'), rect.x, rect.y));
  }

  /** Drawn from the middle of the gap between the magnet's poles. */
  private addPull(rect: Rect): void {
    this.pull = new Graphics({ position: { x: rect.x + rect.w * 0.8, y: rect.y + rect.h / 2 } });
    this.body.addChild(this.pull);
  }

  private updatePull(g: Graphics, dt: number): void {
    // With Reduce Motion on the rings hang still.
    this.pullClock += this.calm ? 0 : dt * MAGNET_PULL.perSecond;
    g.clear();
    for (let i = 0; i < MAGNET_PULL.rings; i++) {
      const near = (this.pullClock + (i + 0.5) / MAGNET_PULL.rings) % 1;
      const r = 26 + MAGNET_PULL.reach * (1 - near);
      g.arc(0, 0, r, -MAGNET_PULL.spread, MAGNET_PULL.spread).stroke({ color: MAGNET_PULL.colour, width: MAGNET_PULL.width, alpha: 0.75 * Math.sin(near * Math.PI), cap: 'round' });
    }
  }

  private addPropeller(textures: TextureSet, rect: Rect): void {
    const whole = requireTexture(textures, 'propeller');
    const blades = artSprite(pictureOf(whole, PROPELLER_BLADES), rect.x + rect.w / 2, rect.y);
    blades.anchor.set(0.5, 0);
    this.propellers.push(blades);
    this.body.addChild(blades, artSprite(pictureOf(whole, PROPELLER_POLE), rect.x + PROPELLER_POLE.x, rect.y));
  }

  /** Two jaws that turn on one pin, and what they're holding between them. */
  private addClaw(textures: TextureSet, rect: Rect): void {
    const jaw = (name: string): Sprite => {
      const sprite = artSprite(requireTexture(textures, name), rect.x + CLAW.hub.x, rect.y + CLAW.hub.y);
      sprite.anchor.set(CLAW.hub.x / 150, CLAW.hub.y / 130);
      return sprite;
    };
    const load = new Graphics();
    const r = LOAD.radius;
    load.poly([-r, 6, -r * 0.7, -r * 0.8, 4, -r, r * 0.9, -r * 0.55, r, r * 0.4, r * 0.35, r, -r * 0.6, r * 0.85]).fill(LOAD.face).stroke({ color: LOAD.edge, width: 6, join: 'round' });
    load.circle(-9, -11, 7).fill(LOAD.light);
    load.position.set(rect.x + rect.w * CLAW_IN_ART.x, rect.y + rect.h * CLAW_IN_ART.y);
    load.visible = false;
    this.claw = { top: jaw('grab-jaw-top'), bottom: jaw('grab-jaw-bottom'), load, turn: CLAW.open };
    this.body.addChild(artSprite(requireTexture(textures, 'grab-arm'), rect.x, rect.y), load, this.claw.top, this.claw.bottom, artSprite(requireTexture(textures, 'grab-pin'), rect.x, rect.y));
  }

  /** Whether the claw is holding something. It's part of every pose sent, so the other player sees it too. */
  carry(carrying: boolean): void {
    this.carrying = carrying;
  }

  /** The jaws snap shut on what they take, and open again when it's thrown. */
  private moveClaw(dt: number): void {
    if (!this.claw) return;
    const to = this.carrying ? CLAW.shut : CLAW.open;
    this.claw.turn += (to - this.claw.turn) * (this.calm ? 1 : Math.min(1, dt * CLAW.quick));
    this.claw.top.rotation = -this.claw.turn;
    this.claw.bottom.rotation = this.claw.turn;
    this.claw.load.visible = this.carrying;
  }

  private addHolder(mount: AxleMountId, wheel: Sprite): void {
    const holder = new Container();
    holder.addChild(wheel);
    this.holders.set(mount, holder);
    this.root.addChild(holder);
  }

  /**
   * Turns the wheel, and flattens it edge on while the vehicle turns over. A
   * ball goes flat against the ground, keeping its bottom where it was, and bulges sideways.
   */
  private updateWheel(wheel: VehiclePose['wheels'][number], angle: number, roll: number): void {
    const sprite = this.wheels.get(wheel.mount);
    const holder = this.holders.get(wheel.mount);
    if (!sprite || !holder) return;
    const squash = this.calm || !this.balls.has(wheel.mount) ? 0 : ballSquash(wheel.compression);
    const sink = squash * BALL_RADIUS_M * Math.sign(roll);
    holder.position.set(wheel.x + Math.sin(angle) * sink, -wheel.y + Math.cos(angle) * sink);
    holder.rotation = -angle;
    holder.scale.set(1 + squash * 0.7, (1 - squash) * roll);
    const level = this.hovering.has(wheel.mount) || this.tracked.has(wheel.mount);
    sprite.rotation = level ? 0 : (angle - wheel.angle) * Math.sign(roll);
  }

  /** The soft light a hover pad floats on, in the art's own blue. Drawn in centimetres so it stays round. */
  private addHoverGlow(mount: AxleMountId): void {
    const glow = new Graphics();
    for (const [w, h, alpha] of [[62, 20, 0.16], [48, 14, 0.22], [32, 8, 0.35]] as const) glow.ellipse(0, 0, w, h).fill({ color: HOVER_GLOW, alpha });
    glow.scale.set(0.01);
    this.hovering.set(mount, glow);
    this.root.addChild(glow);
  }

  private updateHoverGlow(glow: Graphics, wheel: VehiclePose['wheels'][number], angle: number, roll: number): void {
    const below = HOVER_GLOW_BELOW_M * roll;
    glow.position.set(wheel.x + Math.sin(angle) * below, -wheel.y + Math.cos(angle) * below);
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
    legPieces(soles, footTilt(pose.angle) * Math.sign(rollOf(pose))).forEach((piece, i) => placeLeg(this.legs[i]!, piece));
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

  /** The booster's flames, one for each nozzle, in the shape from the explore reference picture, at the back of the booster wherever this body carries it. */
  private drawFlame(build: Build, placements: readonly Placement[]): void {
    const part = placements.find((p) => p.part === 'booster' || p.part === 'twin');
    if (!part) return;
    const booster = part.rect;
    const { nozzles, inside, long, tall } = FLAMES[part.part === 'twin' ? 'twin' : 'booster'];
    for (const nozzle of nozzles) {
      const jet = (points: readonly (readonly [number, number])[]) => points.flatMap(([x, y]) => [x * long, nozzle * booster.h + y * tall]);
      this.flame.poly(jet([[0, -18.2], [-65, -15.6], [-96.2, 0], [-65, 15.6], [0, 18.2]])).fill('#ff9d1f');
      this.flame.poly(jet([[0, -9.1], [-36.4, -7.8], [-54.6, 0], [-36.4, 7.8], [0, 9.1]])).fill('#fff2a8');
    }
    const nose = placements.find((p) => p.mount === 'nose')?.rect;
    const y = booster.y + booster.h / 2;
    this.flameAt = { back: { x: booster.x + inside * booster.w, y }, front: { x: nose ? nose.x + nose.w - FLAME_INSIDE_NOSE : frontOf(build), y: nose ? nose.y + nose.h / 2 : y } };
  }

  /**
   * Points each turret (0 = straight ahead, π = straight back, radians
   * anticlockwise). Aiming backwards it flips over, so the dome stays on top.
   */
  aimTurrets(aims: readonly number[]): void {
    this.turrets.forEach((turret, i) => {
      const aim = aims[i] ?? 0;
      if (turret instanceof SillyGun) {
        turret.aim(aim);
        return;
      }
      turret.rotation = -aim;
      turret.scale.y = (Math.cos(aim) < 0 ? -1 : 1) / TEXTURE_SCALE;
    });
  }

  /** An empty gun is grey and hangs its barrel. A ruined one has fallen off. Call after `aimTurrets`. */
  showGuns(states: readonly GunState[]): void {
    states.forEach((state, i) => {
      const turret = this.turrets[i];
      if (!turret) return;
      const drawn = turret instanceof SillyGun ? turret.root : turret;
      drawn.visible = state !== 'ruined';
      drawn.tint = state === 'empty' ? EMPTY_TINT : 0xffffff;
      if (state !== 'empty') return;
      if (turret instanceof SillyGun) turret.aim(HANGING);
      else Object.assign(turret, { rotation: -HANGING });
    });
  }

  /** Shows the pop-gun pointing this way, or puts it away. */
  showPopGun(aim: number | null, dt: number): void {
    if (aim === null && !this.popGun) return;
    if (!this.popGun) {
      this.popGun = new PopGunView(this.build, this.calm);
      this.body.addChild(this.popGun.root);
    }
    this.popGun.update(aim, dt);
  }

  /** The silly weapon of this kind nearest to where a shot came from, and how far off it is, metres. */
  gunNear(kind: SillyId, from: Point): { gun: SillyGun; away: number } | null {
    const all = this.sillies.filter((gun) => gun.kind === kind).map((gun) => ({ gun, away: Math.hypot(gun.at.x - from.x, gun.at.y - from.y) }));
    return all.reduce<(typeof all)[number] | null>((best, one) => (best && best.away <= one.away ? best : one), null);
  }

  /** Where the ropes and springs of what it fires are fixed. */
  tethers(): Tether[] {
    return this.root.visible ? this.sillies.flatMap((gun) => gun.tether ?? []) : [];
  }

  update(pose: VehiclePose, dt: number): void {
    this.hoverClock += dt;
    const roll = rollOf(pose);
    this.body.position.set(pose.x, -pose.y);
    this.body.rotation = -pose.angle;
    this.body.scale.y = ART_TO_METRES * roll;
    for (const wheel of pose.wheels) {
      this.updateWheel(wheel, pose.angle, roll);
      const glow = this.hovering.get(wheel.mount);
      if (glow) this.updateHoverGlow(glow, wheel, pose.angle, roll);
      const spring = this.springs.get(wheel.mount);
      if (spring) spring.scale.y = (1 - wheel.compression * 1.6) / TEXTURE_SCALE;
    }
    this.spinRotor(pose, dt);
    this.spinPropellers(pose, dt);
    this.moveClaw(dt);
    for (const gun of this.sillies) gun.update(dt, artToWorld(gun.mouth(), pose));
    if (this.blade && !this.calm) this.blade.rotation += SAW_SPIN * dt;
    if (this.pull) this.updatePull(this.pull, dt);
    this.moveLegs(pose);
    this.flame.visible = pose.boosting;
    if (pose.boosting) {
      this.flicker += dt * 40;
      const left = pose.boostingLeft === true;
      const { x, y } = left ? this.flameAt.front : this.flameAt.back;
      this.flame.position.set(x, y);
      // Drawn pointing back; turned round, it comes out of the front.
      this.flame.scale.set((left ? -1 : 1) * (0.85 + 0.25 * Math.abs(Math.sin(this.flicker))), 1);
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

  private spinPropellers(pose: VehiclePose, dt: number): void {
    if (this.calm || this.propellers.length === 0) return;
    this.propellerTurn += (pose.lifting ? PROPELLER_SPIN.held : PROPELLER_SPIN.idle) * dt;
    for (const blades of this.propellers) blades.scale.x = (0.25 + 0.75 * Math.abs(Math.cos(this.propellerTurn))) / TEXTURE_SCALE;
  }

  /**
   * Every picture the car is made of (chassis, parts, wheels, springs), each
   * with where it is right now, in the coordinates of the layer the car is
   * drawn on. The explosion copies these and throws them apart.
   */
  pieces(): CarPiece[] {
    const layer = this.root.parent;
    if (!layer) return [];
    const sprites = [...this.body.children, ...this.wheels.values()].filter((child): child is Sprite => child instanceof Sprite && child.visible);
    const guns = this.sillies.map(({ whole, middle }): CarPiece => {
      const at = layer.toLocal(this.body.toGlobal(middle));
      const { scale, rotation } = this.body;
      return { texture: whole, anchor: { x: 0.5, y: 0.5 }, x: at.x, y: at.y, rotation, scaleX: scale.x / TEXTURE_SCALE, scaleY: scale.y / TEXTURE_SCALE };
    });
    const others = sprites.map((sprite) => {
      const parent = sprite.parent!;
      const at = layer.toLocal(parent.toGlobal(sprite.position));
      return {
        texture: sprite.texture,
        anchor: { x: sprite.anchor.x, y: sprite.anchor.y },
        x: at.x,
        y: at.y,
        // In a mirror, everything turns the other way.
        rotation: parent.rotation + sprite.rotation * Math.sign(parent.scale.y),
        scaleX: sprite.scale.x * parent.scale.x,
        scaleY: sprite.scale.y * parent.scale.y,
      };
    });
    return [...others, ...guns];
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
