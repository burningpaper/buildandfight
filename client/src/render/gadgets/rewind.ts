/**
 * What the Rewind button shows as it works.
 *
 * Ready, the button on the vehicle glows. As it winds you back, two big
 * arrows hang over you, lines streak by, and see-through pictures of where
 * you've just been trail behind; then a purple bubble, for as long as nothing
 * can hurt you. Used, the button goes dark until the next flag.
 *
 * With Reduce Motion on the bubble and the glow are still, and no lines
 * streak by. Drawn in centimetres (see space.ts).
 */
import { Container, Graphics } from 'pixi.js';
import type { Build } from '../../../../shared/build.ts';
import { UNITS_PER_METRE } from '../../../../shared/mounts.ts';
import { partPlacements } from '../../../../shared/placements.ts';
import { ORIGIN_ART, type VehiclePose } from '../../../../shared/sim/vehicle.ts';
import { LiveLayer } from '../living/live.ts';
import { CM } from '../space.ts';
import type { MakeGadgetView } from './gadgetView.ts';

const PURPLE = 0x9f7bff;
const PALE = 0xe4d9ff;
/** In art units: the button's middle is a little above its picture's, and its size. */
const BUTTON = { up: 4, radius: 42 } as const;
const SEE_THROUGH = 0.55;
/** Where it's just been: this many, this far apart at least, metres. */
const TRAIL = { most: 9, every: 0.7 } as const;
const BADGE_UP = 190;
/** The last part of being safe, when the bubble goes. */
const FADES = 0.25;

export const rewindView: MakeGadgetView | null = (build, _textures, calm) => {
  const back = new LiveLayer();
  const front = new LiveLayer();
  for (const { root } of [back, front]) root.scale.set(1 / CM);
  const button = new ButtonLight(build);
  const over = new Container();
  over.addChild(button.root, front.root);
  let trail: { x: number; y: number }[] = [];
  let clock = 0;

  return {
    behind: back.root,
    front: over,
    update([winding = 0, ready = 1, safe = 0], pose, dt) {
      if (!calm) clock += dt;
      back.begin();
      front.begin();
      button.update(pose, ready > 0, clock);
      const [cx, cy] = [pose.x * CM, -pose.y * CM];
      if (winding <= 0) {
        trail = [];
        if (safe > 0) bubble(front, cx, cy, Math.min(1, safe / FADES), clock);
        return 1;
      }
      const last = trail.at(-1);
      if (!last || Math.hypot(pose.x - last.x, pose.y - last.y) > TRAIL.every) trail = [...trail, { x: pose.x, y: pose.y }].slice(-TRAIL.most);
      trail.forEach(({ x, y }, i) => back.glow(x * CM, -y * CM, 130, PURPLE, (0.5 * (i + 1)) / trail.length));
      back.glow(cx, cy, 300, PURPLE, 0.9);
      if (!calm) streaks(front, cx, cy, clock);
      arrows(front.g, cx, cy - BADGE_UP, winding);
      return SEE_THROUGH;
    },
  };
};

/** Lines rushing by, forwards, as you go backwards. */
function streaks(layer: LiveLayer, cx: number, cy: number, clock: number): void {
  for (let i = 0; i < 9; i++) {
    const along = ((clock * 2.6 + i * 0.37) % 1) * 2 - 1;
    const y = cy - 110 + i * 27;
    const long = 60 + (i % 3) * 30;
    layer.line([[cx + along * 260 - long / 2, y], [cx + along * 260 + long / 2, y]], PALE, 6, 0.7 * (1 - Math.abs(along)));
  }
}

/** The button, big, over the vehicle, and a clock hand's ring round it running back. */
function arrows(g: Graphics, x: number, y: number, left: number): void {
  g.circle(x, y, 62).fill({ color: 0x141a33, alpha: 0.85 }).circle(x, y, 50).fill(0x7a4ff0);
  for (const side of [-4, 32]) g.poly([x + side, y - 26, x + side, y + 26, x + side - 32, y]);
  g.fill(0xffffff);
  const top = -Math.PI / 2;
  g.moveTo(x, y - 56).arc(x, y, 56, top, top - left * Math.PI * 2, true).stroke({ color: PALE, width: 9 });
}

function bubble(layer: LiveLayer, cx: number, cy: number, strength: number, clock: number): void {
  const size = 1 + 0.03 * Math.sin(clock * 6);
  layer.glow(cx, cy, 240, PURPLE, 0.45 * strength);
  layer.g.ellipse(cx, cy, 185 * size, 138 * size).fill({ color: PURPLE, alpha: 0.12 * strength }).stroke({ color: PALE, width: 8, alpha: 0.85 * strength });
  layer.line([[cx - 120, cy - 84], [cx - 70, cy - 112]], 0xffffff, 10, 0.8 * strength);
}

/** Over the button's own picture on the vehicle: a glow while it's ready, and a dark pane over it once it's used. */
class ButtonLight {
  readonly root = new Container();
  private readonly halo = new Graphics();
  private readonly pane = new Graphics();

  constructor(build: Build) {
    this.root.scale.set(1 / UNITS_PER_METRE);
    this.root.pivot.set(ORIGIN_ART.x, ORIGIN_ART.y);
    for (const { rect } of partPlacements(build).filter(({ part }) => part === 'rewind')) {
      const [x, y] = [rect.x + rect.w / 2, rect.y + rect.h / 2 - BUTTON.up];
      this.halo.circle(x, y, BUTTON.radius + 9).stroke({ color: PURPLE, width: 14, alpha: 0.45 }).circle(x, y, BUTTON.radius + 2).stroke({ color: PALE, width: 5 });
      this.pane.circle(x, y, BUTTON.radius).fill({ color: 0x141a33, alpha: 0.72 });
    }
    this.root.addChild(this.halo, this.pane);
  }

  update({ x, y, angle }: VehiclePose, ready: boolean, clock: number): void {
    this.root.position.set(x, -y);
    this.root.rotation = -angle;
    this.pane.visible = !ready;
    this.halo.visible = ready;
    this.halo.alpha = 0.75 + 0.25 * Math.sin(clock * 3);
  }
}
