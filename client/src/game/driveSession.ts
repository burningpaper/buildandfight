/**
 * The physics for one player's own car in a level, plus smooth drawing.
 *
 * This is "what my player did": the rules live in shared/sim/exploreRun.ts
 * (so the headless tests run the same code); this wrapper only keeps the last
 * two poses so the screen can draw between physics steps.
 */
import type { Build } from '../../../shared/build.ts';
import type { Difficulty } from '../../../shared/difficulty.ts';
import type { LevelData } from '../../../shared/level/types.ts';
import { ExploreRun, type ExploreEvent, type RunControls } from '../../../shared/sim/exploreRun.ts';
import type { Tanks } from '../../../shared/sim/tanks.ts';
import { blendPose } from '../../../shared/sim/poseBlend.ts';
import type { VehiclePose } from '../../../shared/sim/vehicle.ts';
import type { Tuning } from '../../../shared/tuning.ts';

export class DriveSession {
  readonly run: ExploreRun;
  private previous: VehiclePose;
  private current: VehiclePose;

  constructor(build: Build, level: LevelData, tuning: Tuning, owner: string, startCheckpoint = 0, openedChests: readonly string[] = [], openedCaches: readonly string[] = [], bossLeft = 1, difficulty: Difficulty, tanks?: Tanks) {
    this.run = new ExploreRun(build, level, tuning, owner, startCheckpoint, openedChests, openedCaches, bossLeft, difficulty, tanks);
    this.current = this.run.car.pose();
    this.previous = this.current;
  }

  get car() {
    return this.run.car;
  }

  step(controls: RunControls, dt: number): ExploreEvent[] {
    const events = this.run.step(controls, dt);
    this.previous = this.current;
    this.current = this.run.car.pose();
    if (events.some((event) => event.type === 'respawned')) this.previous = this.current;
    return events;
  }

  /** What the shared clock says now (ExploreRun.keepTime). */
  keepTime(sharedSeconds: number): ExploreEvent[] {
    const events = this.run.keepTime(sharedSeconds);
    if (events.length > 0) this.previous = this.current = this.run.car.pose();
    return events;
  }

  /** Back to the last checkpoint now (the "stuck" button). */
  backToCheckpoint(): ExploreEvent {
    const event = this.run.backToCheckpoint();
    this.current = this.run.car.pose();
    this.previous = this.current;
    return event;
  }

  /** The car's pose between the last two physics steps, for smooth drawing. */
  pose(blend: number): VehiclePose {
    return blendPose(this.previous, this.current, blend);
  }
}
