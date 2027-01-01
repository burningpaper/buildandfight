/** What a gadget draws round a vehicle, mine or a friend's. World metres, y down. */
import type { Container } from 'pixi.js';
import type { Build } from '../../../../shared/build.ts';
import type { VehiclePose } from '../../../../shared/sim/vehicle.ts';
import type { TextureSet } from '../textures.ts';

export interface GadgetView {
  /** Behind the vehicle. */
  behind?: Container;
  /** In front of it. */
  front?: Container;
  /** `shown` is what the gadget said (Gadget.shows). Returns how solid the vehicle looks, 0 to 1; nothing means quite solid. */
  update(shown: readonly number[], pose: VehiclePose, dt: number): number | void;
}

export type MakeGadgetView = (build: Build, textures: TextureSet, calm: boolean) => GadgetView;
