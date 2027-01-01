import { wrapAngle } from './angles.ts';
import type { FootPose } from './legs.ts';
import type { VehiclePose } from './vehicle.ts';

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Blends angles the short way round, so 179° to -179° doesn't spin backwards. */
export function lerpAngle(a: number, b: number, t: number): number {
  return a + wrapAngle(b - a) * t;
}

function blendFoot(from: FootPose | undefined, to: FootPose, t: number): FootPose {
  return from ? { x: lerp(from.x, to.x, t), y: lerp(from.y, to.y, t) } : to;
}

/** A pose part-way between two poses. Used for smooth drawing and for the other players' cars. */
export function blendPose(a: VehiclePose, b: VehiclePose, t: number): VehiclePose {
  return {
    ...b,
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    angle: lerpAngle(a.angle, b.angle, t),
    vx: lerp(a.vx, b.vx, t),
    vy: lerp(a.vy, b.vy, t),
    ...(a.roll !== undefined || b.roll !== undefined ? { roll: lerp(a.roll ?? 1, b.roll ?? 1, t) } : {}),
    ...(b.feet ? { feet: b.feet.map((foot, i) => blendFoot(a.feet?.[i], foot, t)) } : {}),
    wheels: b.wheels.map((wheel, i) => {
      const from = a.wheels[i];
      if (!from || from.mount !== wheel.mount) return wheel;
      return {
        ...wheel,
        x: lerp(from.x, wheel.x, t),
        y: lerp(from.y, wheel.y, t),
        angle: lerpAngle(from.angle, wheel.angle, t),
        compression: lerp(from.compression, wheel.compression, t),
      };
    }),
  };
}

/** The same pose, this much further right and up. */
export function movePose<T extends VehiclePose>(pose: T, dx: number, dy: number): T {
  const move = <P extends { x: number; y: number }>(at: P): P => ({ ...at, x: at.x + dx, y: at.y + dy });
  return { ...move(pose), wheels: pose.wheels.map(move), ...(pose.feet ? { feet: pose.feet.map(move) } : {}) };
}
