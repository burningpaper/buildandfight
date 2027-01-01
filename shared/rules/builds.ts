/**
 * A player's garage: each vehicle keeps its own parts, springs and paint, and
 * a change to one never touches the others (Stage 126). One of them is the
 * vehicle in use.
 *
 * A vehicle with nothing kept yet, such as a walker found a moment ago,
 * starts from the parts everybody has.
 */
import { BODIES, bodyOf, demoBuild, type Body, type Build } from '../build.ts';
import { AXLES, canFit, fit, sanitiseBuild, switchBody } from './build.ts';
import type { PrizeId } from '../parts.ts';

export type Builds = Partial<Record<Body, Build>>;

export interface Garage {
  /** The one in use: always the same as its entry in `builds`. */
  build: Build;
  builds: Builds;
}

/** What each vehicle is before anybody has changed it. Every part on it is one that everybody owns. */
export const firstBuild = (body: Body): Build => switchBody(demoBuild(), body);

export const newGarage = (): Garage => ({ build: demoBuild(), builds: { car: demoBuild() } });

/** This build is now that vehicle's, and that vehicle is the one in use. The others are left alone. */
export function withBuild<G extends Garage>(garage: G, build: Build): G {
  return { ...garage, build, builds: { ...garage.builds, [bodyOf(build)]: build } };
}

/** Every vehicle without the parts this player no longer has, such as a weapon that was ruined. */
export function withOnly<G extends Garage>(garage: G, owned: ReadonlySet<PrizeId>): G {
  const builds: Builds = {};
  for (const body of BODIES) if (garage.builds[body]) builds[body] = sanitiseBuild(garage.builds[body], owned);
  return { ...garage, builds, build: sanitiseBuild(garage.build, owned) };
}

/** The vehicle with this body, as it was left. */
export const buildFor = (garage: Garage, body: Body): Build => garage.builds[body] ?? firstBuild(body);

/** Whether two builds have the same body, parts, springs and paint, in whatever order they were put on. */
export function sameBuild(a: Build, b: Build): boolean {
  const inOrder = (o: object = {}) => Object.entries(o).filter(([, value]) => value).sort(([x], [y]) => (x < y ? -1 : 1));
  const all = (build: Build) => JSON.stringify([bodyOf(build), inOrder(build.parts), inOrder(build.springs), inOrder(build.paint)]);
  return all(a) === all(b);
}

/**
 * Makes a garage read from a save safe. Saves from before Stage 126 have one
 * build that all the vehicles shared: each starts from that, so nobody loses
 * a thing, and they go their own ways from there.
 */
export function sanitiseGarage(raw: { build?: unknown; builds?: unknown }, owned: ReadonlySet<PrizeId>): Garage {
  if (raw.build === undefined) return newGarage();
  const build = sanitiseBuild(raw.build, owned);
  const kept = raw.builds && typeof raw.builds === 'object' && !Array.isArray(raw.builds) ? (raw.builds as Record<string, unknown>) : null;
  const builds: Builds = {};
  for (const body of BODIES) {
    if (body === 'walker' && !owned.has('walker')) continue;
    if (!kept) builds[body] = fromShared(build, body);
    else if (kept[body] && typeof kept[body] === 'object') builds[body] = sanitiseBuild({ ...kept[body], body }, owned);
  }
  return withBuild({ build, builds }, build);
}

/** Only a car keeps its wheels in an old save, so one saved as something else gets plain ones. */
function fromShared(build: Build, body: Body): Build {
  let next = switchBody(build, body);
  if (body !== 'car' || bodyOf(build) === 'car') return next;
  for (const axle of AXLES) if (canFit('wheel', axle, next)) next = fit(next, 'wheel', axle);
  return next;
}
