/** World 2's prizes that do something of their own. The tyres, the tracks and the turbo booster are in vehicle.ts. */
import { countPart, type Build } from '../../build.ts';
import type { Gadget, GadgetId, GadgetsShown, MakeGadget } from './gadget.ts';
import { ghost } from './ghost.ts';
import { lamp } from './lamp.ts';
import { helper } from './helper.ts';
import { rewind } from './rewind.ts';
import { ram } from './ram.ts';
import { flip } from './flip.ts';
import { hull } from './hull.ts';

export type { Gadget, GadgetContext, GadgetEvent, GadgetId, GadgetsShown, MakeGadget } from './gadget.ts';

const GADGETS: Record<GadgetId, MakeGadget | null> = { ghost, lamp, helper, rewind, ram, flip, hull };

export const GADGET_IDS = Object.keys(GADGETS) as GadgetId[];

/** One of each kind fitted: a second of the same adds nothing. */
export function gadgetsOn(build: Build): Gadget[] {
  return GADGET_IDS.filter((id) => countPart(build, id) > 0).flatMap((id) => GADGETS[id]?.(build) ?? []);
}

/** What each gadget shows right now, for drawing here and on the other screens. */
export function shownBy(gadgets: readonly Gadget[]): GadgetsShown {
  return Object.fromEntries(gadgets.flatMap((gadget) => (gadget.shows ? [[gadget.id, gadget.shows()]] : [])));
}

/** From the network: a few known names, each with a few numbers. */
export function isGadgetsShown(value: unknown): value is GadgetsShown {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  return Object.entries(value).every(([id, numbers]) => (GADGET_IDS as string[]).includes(id) && Array.isArray(numbers) && numbers.length <= 8 && numbers.every((n) => typeof n === 'number' && Number.isFinite(n)));
}
