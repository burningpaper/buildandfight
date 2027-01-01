/**
 * What's special to one level: Cloud Islands' windmills, Dino Volcano's lava,
 * Whispering Woods' river, Giant's Playroom's toys, Train Yard's trains, Deep
 * Sea's bubbles and Skyscraper Site's cranes. No level has more than one of these.
 *
 * Each view draws its own things from its own part of the run. Here they all
 * get the same few handles, so the drive screen needn't know which it has.
 */
import type { Container } from 'pixi.js';
import type { Build } from '../../../shared/build.ts';
import type { VehiclePose } from '../../../shared/sim/vehicle.ts';
import type { LevelData } from '../../../shared/level/types.ts';
import type { ExploreEvent, ExploreRun } from '../../../shared/sim/exploreRun.ts';
import type { Held } from './camera.ts';
import { CityView } from './cityView.ts';
import { CloudsView } from './cloudsView.ts';
import type { GroundPaint } from './ground/groundView.ts';
import { PlayroomView } from './playroomView.ts';
import { SeaView } from './seaView.ts';
import type { View } from './space.ts';
import { TrainView } from './trainView.ts';
import { VolcanoView } from './volcanoView.ts';
import { world2View } from './world2/index.ts';
import { WoodsView } from './woodsView.ts';

/** The part of the level on screen, its height too. Metres, y up. */
export interface Screen extends View {
  bottom: number;
  height: number;
}

/** A vehicle on the road just now: mine, or a friend's as their device tells it. */
export interface SeenVehicle {
  pose: VehiclePose;
  build: Build;
}

export interface PlaceView {
  /** Behind the whole level. */
  behind?: Container;
  /** In front of the vehicles, but behind the shells. */
  front?: Container;
  /** Among the level's own things: under its ground, and just over it. */
  dressing?: { under: Container; over: Container };
  /** `vehicles`: everybody who is here and not wrecked, me first. */
  update(run: ExploreRun, dt: number, view: Screen, vehicles: readonly SeenVehicle[]): void;
  show?(event: ExploreEvent): void;
  /** How much has to be in view behind the car just now, metres, because something's coming from there. */
  behindInView?(run: ExploreRun): number;
  /** A height to hold in the middle of the screen just now, because what's above matters as much as what's below. */
  middleOfView?(run: ExploreRun): number | undefined;
  /** Something to keep in the middle of the screen just now, in place of the car: a loop it's going round. */
  holdInView?(run: ExploreRun): Held | null;
  /** For what isn't gone once its containers are. */
  destroy?(): void;
}

/** How each of World 2's levels makes its own (world2/). */
export type MakePlaceView = (level: LevelData, calm: boolean, paint: GroundPaint) => PlaceView;

/** The view for what's special to this level, or null if nothing is. */
export function placeViewFor(level: LevelData, calm: boolean, paint: GroundPaint): PlaceView | null {
  const world2 = world2View(level.id);
  if (world2) return world2(level, calm, paint);
  if (level.id === 'train-yard') return new TrainView(level, calm);
  if (level.id === 'deep-sea') return new SeaView(level, calm);
  if (level.id === 'skyscraper-site') return new CityView(level, calm);
  if (level.gusts) return clouds(new CloudsView(level, calm));
  if (level.lava) return volcano(new VolcanoView(calm, paint));
  if (level.bridges) return woods(new WoodsView(level, calm));
  if (level.toys || level.marbleRuns) return playroom(new PlayroomView(level, calm));
  return null;
}

function clouds(view: CloudsView): PlaceView {
  return {
    behind: view.behind,
    front: view.front,
    update: (run, dt, seen) => view.update(run.gusts, (id) => run.isChestOpen(id), dt, seen),
  };
}

function volcano(view: VolcanoView): PlaceView {
  return {
    behind: view.behind,
    update: (run, dt, seen) => view.update(run.lava, run.pillars, dt, seen),
    destroy: () => view.destroy(),
  };
}

function woods(view: WoodsView): PlaceView {
  return {
    behind: view.behind,
    front: view.front,
    update: (run, dt, seen) => view.update(run.bridges.bridges, run.vines.vines, dt, seen),
    destroy: () => view.destroy(),
  };
}

function playroom(view: PlayroomView): PlaceView {
  return {
    front: view.front,
    dressing: { under: view.under, over: view.over },
    update: (run, dt, seen) => view.update(run.marbles.runs, dt, seen),
    show(event) {
      if (event.type === 'marbleLanded' || event.type === 'marbleTurned') view.marbleKnocked(event.x, event.y);
      else if (event.type === 'marbleBroken') view.marbleBroken(event.x, event.y, event.colour);
      else if (event.type === 'marbleSwitched') view.switched(event.id);
    },
    destroy: () => view.destroy(),
  };
}
