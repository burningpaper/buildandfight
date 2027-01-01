/** A run with this twist, whatever level it's on: for trying one on a test track before its level exists. */
import type { Build } from '../../shared/build.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { switchBody } from '../../shared/rules/build.ts';
import { ExploreRun, type ExploreEvent } from '../../shared/sim/exploreRun.ts';
import type { Twist } from '../../shared/sim/twists/index.ts';
import type { AxleMountId, PartId } from '../../shared/parts.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { bare, heavyOneEngine, starterFull } from './physicsHarness.ts';

export function runWithTwist(build: Build, level: LevelData, twist: Twist): ExploreRun {
  return Object.assign(new ExploreRun(build, level, defaultTuning(), 'me'), { twist });
}

/** What the twist told in these events. */
export const toldIn = (events: readonly ExploreEvent[]): string[] => events.flatMap((e) => (e.type === 'twist' ? [e.what] : []));

const onAxles = (build: Build, rearAxle: PartId, frontAxle = rearAxle): Build =>
  ({ ...build, parts: { ...build.parts, ...({ rearAxle, frontAxle } satisfies Record<AxleMountId, PartId>) } });

/** As heavy as it gets, and as tall. */
const loaded = (cabinRoof: PartId): Build => ({
  parts: { middle: 'cabin', cabinRoof, rearDeck: 'engine', bonnet: 'engine', nose: 'armour', back: 'booster', rearAxle: 'wheel', frontAxle: 'wheel' },
  springs: { rearAxle: true, frontAxle: true },
});

/** Every kind of wheel, light and heavy, and the other two bodies. */
export const ALL_SORTS: Record<string, Build> = {
  'the lightest car': bare,
  'the starter car': starterFull,
  'a heavy car': heavyOneEngine,
  ...Object.fromEntries((['paddle', 'spikes', 'hover', 'ball', 'monster', 'toffee', 'tracks'] as const).flatMap((wheel) => [
    [`a light car on ${wheel}`, onAxles(bare, wheel)],
    [`a heavy, tall car on ${wheel}`, onAxles(loaded('popcorn'), wheel)],
  ])),
  'a car with one monster wheel': onAxles(starterFull, 'monster', 'wheel'),
  'the starter walker': switchBody(starterFull, 'walker'),
  'a heavy, tall walker': switchBody(loaded('pie'), 'walker'),
  'the starter helicopter': switchBody(starterFull, 'helicopter'),
  'a heavy, tall helicopter': switchBody(loaded('boombox'), 'helicopter'),
};
