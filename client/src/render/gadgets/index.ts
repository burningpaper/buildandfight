/** Everything a vehicle's gadgets draw, mine or a friend's. */
import { Container } from 'pixi.js';
import { countPart, type Build } from '../../../../shared/build.ts';
import { GADGET_IDS, type GadgetId, type GadgetsShown } from '../../../../shared/sim/gadgets/index.ts';
import type { VehiclePose } from '../../../../shared/sim/vehicle.ts';
import type { TextureSet } from '../textures.ts';
import type { GadgetView, MakeGadgetView } from './gadgetView.ts';
import { ghostView } from './ghost.ts';
import { lampView } from './lamp.ts';
import { helperView } from './helper.ts';
import { rewindView } from './rewind.ts';
import { ramView } from './ram.ts';
import { flipView } from './flip.ts';
import { hullView } from './hull.ts';

const VIEWS: Record<GadgetId, MakeGadgetView | null> = {
  ghost: ghostView,
  lamp: lampView,
  helper: helperView,
  rewind: rewindView,
  ram: ramView,
  flip: flipView,
  hull: hullView,
};

export class GadgetViews {
  readonly behind = new Container();
  readonly front = new Container();
  private readonly views: [GadgetId, GadgetView][];

  constructor(build: Build, textures: TextureSet, calm: boolean) {
    this.views = GADGET_IDS.filter((id) => countPart(build, id) > 0).flatMap((id) => {
      const view = VIEWS[id]?.(build, textures, calm);
      return view ? [[id, view] as [GadgetId, GadgetView]] : [];
    });
    for (const [, view] of this.views) {
      if (view.behind) this.behind.addChild(view.behind);
      if (view.front) this.front.addChild(view.front);
    }
  }

  /** Returns how solid the vehicle looks, 0 to 1. */
  update(shown: GadgetsShown, pose: VehiclePose, dt: number): number {
    return Math.min(1, ...this.views.map(([id, view]) => view.update(shown[id] ?? [], pose, dt) ?? 1));
  }

  destroy(): void {
    this.behind.destroy({ children: true });
    this.front.destroy({ children: true });
  }
}
