/**
 * What every robot's rig is made of: the shape of a rig, pieces of art put
 * where the guide drew them, and the movements several robots share.
 */
import { Sprite, type Container } from 'pixi.js';
import type { Robot } from '../../../shared/sim/robots/index.ts';
import { ROBOT_TEXTURE_SCALE, requireTexture, robotArtBox, type TextureSet } from './textures.ts';

export const WARN = 0xff9a1f;

export interface RigFrame {
  dt: number;
  clock: number;
  /** Reduce Motion: no bobbing, shaking or pulsing. Wheels still turn as the robot really moves. */
  calm: boolean;
}

/** A circle in art units: an eye or a weak spot. */
export interface Spot {
  x: number;
  y: number;
  r: number;
}

export interface RigSpec {
  /** Art units to the metre, from the guide's drawing at 42 px per metre. */
  unitsPerMetre: number;
  /** The art point that sits on the robot's position… */
  originX: number;
  originY: number;
  /** …this many metres above the ground under it. */
  originHeight: number;
  eyes: Spot[];
  /** Its red target, if it has one; otherwise its eyes glow when it's open. */
  weakSpot: Spot | null;
  /** Its red light is out until its weak spot opens, so that glowing red always means "aim here". */
  lightGoesOut?: boolean;
  /** The art y of the top of its head, for dizzy stars and the health bar. */
  top: number;
}

/** A robot's numbers, and how to put it together. */
export interface RigPlan {
  spec: RigSpec;
  build(root: Container, textures: TextureSet): Moving;
}

/** What a kind's builder hands back: what moves, and how. */
export interface Moving {
  /** Where the glows are drawn; it moves with the face (Boingo's head rides its spring). */
  face: Container;
  /** `roll` is how far it moved this frame in metres, signed so that + turns a wheel clockwise in art. */
  animate(robot: Robot, frame: RigFrame, roll: number): void;
}

/** A piece of art as a sprite in art units, turning about (pivotX, pivotY). */
export function piece(textures: TextureSet, name: string, pivotX?: number, pivotY?: number): Sprite {
  const box = robotArtBox(name);
  const x = pivotX ?? box.x;
  const y = pivotY ?? box.y;
  const sprite = new Sprite(requireTexture(textures, name));
  sprite.scale.set(1 / ROBOT_TEXTURE_SCALE);
  sprite.anchor.set((x - box.x) / box.w, (y - box.y) / box.h);
  sprite.position.set(x, y);
  return sprite;
}

/** Moves `value` towards `target`, quickly but not in one jump. */
export function ease(value: number, target: number, dt: number, rate = 12): number {
  return value + (target - value) * Math.min(1, dt * rate);
}

/** Crouches before a leap, and stretches on the way up. `feet` is the art y that stays on the ground. */
export function crouchPose(feet: number): (root: Container, robot: Robot, frame: RigFrame) => void {
  let tall = 1;
  return (root, robot, { dt, clock, calm }) => {
    const target = !robot.leaping ? 1 : robot.state === 'warning' ? 0.68 + (calm ? 0 : 0.03 * Math.sin(clock * 40)) : 1.18;
    tall = ease(tall, target, dt, 16);
    root.scale.y = tall;
    root.y = (1 - tall) * feet;
  };
}

/** The scale that draws a piece at `size` times the size the guide drew it. */
export const atSize = (size: number): number => size / ROBOT_TEXTURE_SCALE;

/** 0 to 1, how far through something that takes `seconds` it is. */
export const progress = (timer: number, seconds: number): number => Math.min(1, Math.max(0, timer / seconds));
