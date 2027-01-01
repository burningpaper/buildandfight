/**
 * What the silly weapons do to a robot, on screen (shared/sim/robots/tricks.ts
 * says what each does to it): cream in its eyes, a snowman where it stood, a
 * plunger stuck on it, a bubble round it, goo all over it. A trick can be
 * told by its shape as well as its colour.
 *
 * Everything is worked out from the robot itself, its size and where its eyes
 * are, so it fits all eleven kinds and nothing has to be remembered. Drawn
 * over the robots, in metres, y down.
 */
import { Container, Graphics } from 'pixi.js';
import { FLYING_KINDS, ROBOTS, TRICKS, TRICK_SECONDS, type Robot, type TrickId } from '../../../shared/sim/robots/index.ts';
import type { RigFrame } from './rigParts.ts';
import { round } from './robotMarks.ts';
import type { RobotRig } from './robotRig.ts';
import type { Tether } from './sillyGun.ts';
import { circle, drawRope } from './sillyLines.ts';
import { MUSIC_COLOURS } from './sillyView.ts';
import { SpritePool } from './spritePool.ts';
import type { TextureSet } from './textures.ts';

const GOO = { dark: 0x4fae1f, light: 0x8fe34a } as const;
const DAZZLE = { lid: 0x243a6e, light: 0xd9fbff, spark: 0x7df3ff } as const;
const SLUSH = 0xd8ecfb;
/** A snowman begins to shake and drip this long before it melts, seconds. */
const MELT_SECONDS = 0.9;
/** The last moments of cream and goo, when they fade away. */
const FADE_SECONDS = 0.4;
/** Beats of the music, radians a second: a step to each side in under a second. */
const BEAT = 7.5;
/** The rope to a plunger whose launcher can't be seen, metres. */
const LOOSE_ROPE_M = 3;

/** The space a robot fills, metres above its ground: a flyer's starts in the air. */
export function bodySpan(robot: Robot, height: number): { bottom: number; top: number; middle: number } {
  const { radius, centreHeight } = ROBOTS[robot.kind];
  const bottom = FLYING_KINDS.includes(robot.kind) ? centreHeight - radius : 0;
  return { bottom, top: height, middle: (bottom + height) / 2 };
}

/** How far over a punched robot has tumbled, radians the way it's flying: twice round, then it sits up, dizzy. */
export function tumble(trickTime: number, calm: boolean): number {
  const gone = Math.max(0, TRICK_SECONDS.flung - trickTime);
  if (gone >= TRICKS.flingSeconds) return 0.3;
  return calm ? 0.5 : (gone / TRICKS.flingSeconds) * Math.PI * 4;
}

/** A spark with four points. */
function star(g: Graphics, x: number, y: number, r: number, alpha: number): void {
  g.star(x, y, 4, r, r * 0.35).fill({ color: DAZZLE.spark, alpha });
}

/** A robot being drawn, and what a trick needs to know of it. */
interface Subject {
  robot: Robot;
  rig: RobotRig;
  frame: RigFrame;
  radius: number;
  /** The middle of what shots hit, y down. */
  middle: { x: number; y: number };
  /** The ground under it, y down. */
  ground: number;
  /** 1, going to 0 as the trick wears off. */
  fade: number;
}

export class TrickView {
  readonly root = new Container();
  private readonly under = new Graphics();
  private readonly over = new Graphics();
  private readonly pool: SpritePool;
  private tethers: readonly Tether[] = [];
  private readonly draw: Record<TrickId, (it: Subject) => void> = {
    creamed: (it) => this.creamed(it),
    frozen: (it) => this.frozen(it),
    dragged: (it) => this.dragged(it),
    bubbled: (it) => this.bubbled(it),
    bubbly: (it) => this.bubbly(it),
    flung: (it) => this.flung(it),
    slimed: (it) => this.slimed(it),
    dancing: (it) => this.dancing(it),
    dazzled: (it) => this.dazzled(it),
  };

  /** `way`: -1 for robots on a ceiling, who are drawn the other way up. */
  constructor(
    textures: TextureSet,
    private readonly way: 1 | -1 = 1,
  ) {
    this.pool = new SpritePool(textures);
    this.root.addChild(this.under, this.pool.root, this.over);
  }

  /** Before the robots are drawn. `tethers`: where every plunger's rope is fixed. */
  start(tethers: readonly Tether[]): void {
    this.tethers = tethers;
    this.under.clear();
    this.over.clear();
    this.pool.start();
  }

  /** After its rig has been drawn, which it may tip over or hide. */
  show(robot: Robot, rig: RobotRig, frame: RigFrame): void {
    if (robot.trick === null) return;
    const { radius, centreHeight } = ROBOTS[robot.kind];
    this.draw[robot.trick]({
      robot, rig, frame, radius,
      middle: { x: robot.x, y: -(robot.y + robot.lift + centreHeight) },
      ground: -robot.y,
      fade: Math.min(1, Math.max(0, robot.trickTime / FADE_SECONDS)),
    });
  }

  finish(): void {
    this.pool.finish();
  }

  /** The pie on its face, sliding down and dripping. */
  private creamed({ robot, rig, frame, radius, fade }: Subject): void {
    const eyes = rig.eyesOf(robot);
    const [left, right] = [Math.min(...eyes.map((e) => e.x - e.r)), Math.max(...eyes.map((e) => e.x + e.r))];
    const x = (left + right) / 2;
    const width = Math.max(radius * 1.25, (right - left) * 1.5);
    const slid = frame.calm ? 0 : (1 - robot.trickTime / TRICK_SECONDS.creamed) * width * 0.12;
    const y = eyes.reduce((sum, eye) => sum + eye.y, 0) / eyes.length + slid;
    this.pool.draw('cream', { x, y, width, alpha: fade });
    if (frame.calm) return;
    for (const [i, side] of [-0.14, 0.2].entries()) {
      const fallen = (frame.clock * 0.8 + i * 0.5) % 1;
      circle(this.over, x + side * width, y + width * (0.55 + 0.6 * fallen ** 2), width * 0.07).fill({ color: 0xfffaf0, alpha: fade * (1 - fallen) });
    }
  }

  /** The robot is inside: only its eyes still glow. */
  private frozen({ robot, rig, frame, radius }: Subject): void {
    rig.root.visible = false;
    const feet = -(robot.y + robot.lift + bodySpan(robot, rig.height).bottom);
    const melting = 1 - Math.min(1, robot.trickTime / MELT_SECONDS);
    const shake = melting > 0 && !frame.calm ? Math.sin(frame.clock * 55) * 0.05 * radius * (1 + melting) : 0;
    if (melting > 0) {
      const puddle = radius * (0.7 + 0.9 * melting);
      round(this.under, robot.x, feet, puddle, 0.13).fill({ color: SLUSH, alpha: 0.9 });
      for (const [i, side] of [-0.75, 0.7, 0.3].entries()) {
        const fallen = frame.calm ? 0.5 : (frame.clock * 1.6 + i * 0.37) % 1;
        circle(this.over, robot.x + side * radius, feet - radius * (1.1 - fallen), radius * 0.08).fill(SLUSH);
      }
    }
    // The picture is 142 wide and 174 tall.
    const tall = radius * 2.1 + 0.35;
    this.pool.draw('snowman', { x: robot.x + shake, y: feet, width: tall * (142 / 174), flip: robot.facing > 0, stretch: 1 - 0.14 * melting });
  }

  /** The plunger is on the side it's being pulled from. */
  private dragged({ robot, rig, radius, middle, frame }: Subject): void {
    const way = robot.trickWay;
    const at = { x: middle.x + way * radius * 0.85, y: middle.y };
    const width = 0.55 + radius * 0.4;
    const stickEnd = { x: at.x + way * width * 0.7, y: at.y };
    const tether = this.launcherFor(stickEnd, way);
    if (tether) tether.out = true;
    drawRope(this.under, stickEnd, tether ? { x: tether.x, y: -tether.y * this.way } : { x: stickEnd.x + way * LOOSE_ROPE_M, y: stickEnd.y }, 0.04);
    this.pool.draw('plunger', { x: at.x, y: at.y, width, flip: way > 0 });
    rig.lean(robot, way * (0.14 + (frame.calm ? 0 : 0.05 * Math.sin(frame.clock * 30))), 0);
  }

  /** The nearest plunger launcher on the side it's being pulled to. */
  private launcherFor(from: { x: number; y: number }, way: number): Tether | null {
    const away = (t: Tether) => Math.hypot(t.x - from.x, -t.y * this.way - from.y);
    return this.tethers.filter((t) => t.kind === 'plunger' && (t.x - from.x) * way > 0).reduce<Tether | null>((best, t) => (best && away(best) <= away(t) ? best : t), null);
  }

  private bubbled({ robot, rig, frame, radius }: Subject): void {
    const { top, bottom, middle } = bodySpan(robot, rig.height);
    const r = Math.max(radius * 1.35, ((top - bottom) / 2) * 1.2);
    const y = -(robot.y + robot.lift + middle);
    if (robot.trickTime <= TRICKS.popSeconds) {
      const gone = 1 - robot.trickTime / TRICKS.popSeconds;
      circle(this.over, robot.x, y, r * (1 + (frame.calm ? 0 : 0.3 * gone))).stroke({ color: 0xffffff, width: 0.08, alpha: 1 - gone });
      return;
    }
    const wobble = frame.calm ? 0 : 0.035 * Math.sin(frame.clock * 5);
    // The bubble itself is 112 of the picture's 120.
    this.pool.draw('bubble', { x: robot.x, y, width: 2 * r * (120 / 112) * (1 + wobble), stretch: (1 - wobble) / (1 + wobble) });
    if (!frame.calm) rig.lean(robot, 0.22 * Math.sin(frame.clock * 2.4), middle);
  }

  /** Too big for one, so it's covered in little ones. */
  private bubbly({ rig, robot, radius, frame, fade }: Subject): void {
    const { top, bottom, middle } = bodySpan(robot, rig.height);
    for (let i = 0; i < 11; i++) {
      // Spread evenly over it, like the seeds of a sunflower.
      const a = i * 2.4;
      const out = Math.sqrt((i + 0.6) / 11);
      const bob = frame.calm ? 0 : 0.06 * Math.sin(frame.clock * 3 + i);
      const y = -(robot.y + robot.lift + middle + Math.sin(a) * out * ((top - bottom) / 2) + bob);
      this.pool.draw('bubble', { x: robot.x + Math.cos(a) * out * radius * 1.15, y, width: radius * (0.42 + 0.14 * (i % 4)), alpha: fade });
    }
  }

  /** Head over heels, and then it sits there seeing stars (robotRig.ts). */
  private flung({ robot, rig, frame }: Subject): void {
    const flying = TRICK_SECONDS.flung - robot.trickTime < TRICKS.flingSeconds;
    rig.lean(robot, robot.trickWay * tumble(robot.trickTime, frame.calm), flying ? ROBOTS[robot.kind].centreHeight : 0);
  }

  /** Goo over its head, running down it into a puddle. Its eyes still show. */
  private slimed({ robot, rig, frame, radius, middle, ground, fade }: Subject): void {
    const width = radius * 2.5;
    const top = middle.y - radius * 1.08;
    round(this.under, robot.x, ground, radius * 1.45, 0.13).fill({ color: GOO.dark, alpha: fade });
    round(this.under, robot.x - radius * 0.2, ground - 0.02, radius * 0.95, 0.08).fill({ color: GOO.light, alpha: fade });
    for (const [i, side] of [-0.55, 0.05, 0.6].entries()) this.drip(robot.x + side * radius, middle.y + radius * 0.45, ground, radius * 0.11, frame.calm ? 0.35 : (frame.clock * 0.45 + i * 0.35) % 1, fade);
    this.pool.draw('goo', { x: robot.x, y: top, width, alpha: fade });
    for (const eye of rig.eyesOf(robot)) {
      const r = Math.min(eye.r, radius * 0.28);
      circle(this.over, eye.x, eye.y, r * 1.25).fill({ color: 0x141a33, alpha: fade });
      circle(this.over, eye.x, eye.y, r).fill({ color: 0xff3b4b, alpha: fade });
      circle(this.over, eye.x, eye.y, r * 0.45).fill({ color: 0xffe9a8, alpha: fade });
    }
  }

  /** A slow drop: it swells, hangs, and falls. */
  private drip(x: number, from: number, ground: number, size: number, t: number, alpha: number): void {
    const y = from + (ground - from) * Math.max(0, (t - 0.4) / 0.6) ** 2;
    circle(this.over, x, y, size * Math.min(1, t / 0.4)).fill({ color: GOO.dark, alpha });
  }

  /** Its eyes are screwed up, with sparks of the lamp's light going round them. */
  private dazzled({ robot, rig, frame, radius, fade }: Subject): void {
    for (const eye of rig.eyesOf(robot)) {
      circle(this.over, eye.x, eye.y, eye.r * 1.3).fill({ color: DAZZLE.lid, alpha: fade });
      const [w, h] = [eye.r * 0.8, eye.r * 0.5];
      // > for one facing right, < for one facing left.
      this.over.moveTo(eye.x - w * robot.facing, eye.y - h).lineTo(eye.x + w * robot.facing * 0.6, eye.y).lineTo(eye.x - w * robot.facing, eye.y + h)
        .stroke({ color: DAZZLE.light, width: Math.max(0.05, eye.r * 0.3), alpha: fade, cap: 'round', join: 'round' });
    }
    const top = -(robot.y + robot.lift + rig.height) - 0.25;
    for (let i = 0; i < 3; i++) {
      const turn = (frame.calm ? 0 : frame.clock * 4) + (i * Math.PI * 2) / 3;
      star(this.over, robot.x + Math.cos(turn) * radius, top + Math.sin(turn) * radius * 0.25, 0.2, fade);
    }
  }

  /** From side to side, with a hop on every beat. */
  private dancing({ robot, rig, frame, radius }: Subject): void {
    const beat = frame.clock * BEAT;
    const { top, bottom } = bodySpan(robot, rig.height);
    rig.lean(robot, frame.calm ? 0.2 : 0.3 * Math.sin(beat), bottom);
    if (!frame.calm) rig.root.y -= Math.abs(Math.cos(beat)) * 0.16;
    const head = -(robot.y + robot.lift + top);
    MUSIC_COLOURS.forEach((tint, i) => {
      const t = frame.calm ? 0.35 : (frame.clock * 0.7 + i / 3) % 1;
      const sway = frame.calm ? 0 : 0.15 * Math.sin(t * 9 + i);
      this.pool.draw('note', { x: robot.x + (i - 1) * radius * 1.1 + sway, y: head + 0.25 - t * 0.9, width: 0.24 + radius * 0.16, turn: sway, alpha: Math.sin(Math.PI * t), tint });
    });
  }
}
