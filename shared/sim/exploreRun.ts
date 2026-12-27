/**
 * One player's drive through a level: my car, the ground, the rocks, which
 * checkpoint I last passed, and the wreck-and-come-back rule (spec §7).
 *
 * No DOM here, so the headless tests drive exactly the code the iPad runs.
 * The screen reads the events each step returns and turns them into sound,
 * effects and messages for the other player.
 */
import type { World } from 'planck';
import type { Build } from '../build.ts';
import type { LevelData } from '../level/greenHills.ts';
import type { Tuning } from '../tuning.ts';
import { addLevel, type LevelBodies } from './levelWorld.ts';
import { createPhysicsWorld, stepWorld } from './physicsWorld.ts';
import { NO_CONTROLS, Vehicle, type Controls } from './vehicle.ts';

/** How long a wrecked car is gone before it comes back (spec §7). */
export const WRECK_SECONDS = 3;
/** Holding a drive button this long without getting anywhere counts as stuck. */
export const STUCK_SECONDS = 5;
/** "Getting anywhere" means moving at least this far, in metres. */
export const STUCK_DISTANCE = 0.75;
/**
 * A checkpoint counts when you cross its flag's x within a short stretch,
 * no more than 2 m below the flag (any height above is fine: you might be
 * flying). The lower road runs 5 m under the over-the-gap flag, so a car down
 * there doesn't count, even when it bounces on the hills further on.
 */
const CHECKPOINT_BELOW_Y = 2;
const CHECKPOINT_STRETCH = 6;
/** Cars spawn this far above the ground at a checkpoint. */
const SPAWN_HEIGHT = 1.2;
/**
 * A car touches a chest when its centre is within this distance sideways
 * (half a car plus half a chest)...
 */
export const CHEST_REACH_X = 2.4;
/**
 * ...and between level with the chest's base and this far above it. Level
 * matters: a car on the cave floor sits 0.4 m *below* the shelf chest, so it
 * has to hop up the step to get it, as the spec intends.
 */
export const CHEST_REACH_ABOVE = 2.5;

export type ExploreEvent =
  | { type: 'checkpoint'; index: number }
  | { type: 'rockSmashed'; id: string }
  | { type: 'chestTouched'; id: string }
  | { type: 'wrecked' }
  | { type: 'respawned' };

export class ExploreRun {
  readonly world: World;
  readonly car: Vehicle;
  readonly level: LevelBodies;
  private checkpointIndex = 0;
  private wreckTimeLeft = 0;
  private stuckSince = { x: 0, time: 0 };
  private time = 0;
  /** Chests already open for this player, or touched and waiting on the server. */
  private readonly openedChests: Set<string>;

  constructor(
    build: Build,
    readonly data: LevelData,
    readonly tuning: Tuning,
    owner: string,
    startCheckpoint = 0,
    openedChests: readonly string[] = [],
  ) {
    this.openedChests = new Set(openedChests);
    this.world = createPhysicsWorld(tuning);
    this.level = addLevel(this.world, data);
    this.checkpointIndex = clampIndex(data, startCheckpoint);
    this.car = new Vehicle(this.world, build, this.spawnPoint(), tuning, owner, -1);
    this.resetStuck();
  }

  get lastCheckpoint(): number {
    return this.checkpointIndex;
  }

  get wrecked(): boolean {
    return this.wreckTimeLeft > 0;
  }

  /** Seconds until a wrecked car comes back; 0 when it isn't wrecked. */
  get wreckSecondsLeft(): number {
    return this.wreckTimeLeft;
  }

  /** True when the player has been pushing for a while and getting nowhere. */
  get stuck(): boolean {
    return !this.wrecked && this.time - this.stuckSince.time >= STUCK_SECONDS;
  }

  spawnPoint(): { x: number; y: number } {
    const checkpoint = this.data.checkpoints[this.checkpointIndex]!;
    return { x: checkpoint.x, y: checkpoint.y + SPAWN_HEIGHT };
  }

  step(controls: Controls, dt: number): ExploreEvent[] {
    this.time += dt;
    this.world.setGravity({ x: 0, y: -this.tuning.gravity });
    const events: ExploreEvent[] = [];
    if (this.wrecked) {
      this.wreckTimeLeft -= dt;
      if (this.wreckTimeLeft <= 0) events.push(this.respawn());
    }
    this.car.setControls(this.wrecked ? NO_CONTROLS : controls);
    this.car.update(dt);
    stepWorld(this.world, this.tuning);
    if (this.wrecked) return events;

    this.drill(dt, events);
    this.touchChests(events);
    this.passCheckpoints(events);
    this.watchForStuck(controls);
    if (this.car.pose().y < this.data.bounds.bottom) events.push(this.wreck());
    return events;
  }

  /** Pops the car apart; it comes back at the last checkpoint after 3 seconds. */
  wreck(): ExploreEvent {
    this.wreckTimeLeft = WRECK_SECONDS;
    for (const body of this.car.bodies()) body.setActive(false);
    return { type: 'wrecked' };
  }

  /** Straight back to the last checkpoint: the "stuck" button. */
  backToCheckpoint(): ExploreEvent {
    this.wreckTimeLeft = 0;
    return this.respawn();
  }

  /** True once a chest is open for this player (or touched and on its way). */
  isChestOpen(id: string): boolean {
    return this.openedChests.has(id);
  }

  /** The server says this chest is open for me (say, opened on another screen). */
  markChestOpen(id: string): void {
    this.openedChests.add(id);
  }

  /** The other player smashed a rock: it goes for me too (spec §9). */
  removeRock(id: string): boolean {
    return this.level.smashRock(id);
  }

  private respawn(): ExploreEvent {
    this.wreckTimeLeft = 0;
    for (const body of this.car.bodies()) body.setActive(true);
    this.car.placeAt(this.spawnPoint());
    this.resetStuck();
    return { type: 'respawned' };
  }

  private drill(dt: number, events: ExploreEvent[]): void {
    const rockIds = new Set(this.car.drillTouching().filter((tag) => tag.kind === 'prop' && tag.id).map((tag) => tag.id!));
    for (const id of rockIds) {
      if (this.level.drillRock(id, dt)) events.push({ type: 'rockSmashed', id });
    }
  }

  /** Chest rule 2: touching a chest you haven't opened opens it. Once only. */
  private touchChests(events: ExploreEvent[]): void {
    const { x, y } = this.car.pose();
    for (const chest of this.data.chests) {
      if (this.openedChests.has(chest.id)) continue;
      const above = y - chest.y;
      if (Math.abs(x - chest.x) < CHEST_REACH_X && above >= 0 && above <= CHEST_REACH_ABOVE) {
        this.openedChests.add(chest.id);
        events.push({ type: 'chestTouched', id: chest.id });
      }
    }
  }

  private passCheckpoints(events: ExploreEvent[]): void {
    const { x, y } = this.car.pose();
    const checkpoints = this.data.checkpoints;
    for (let i = this.checkpointIndex + 1; i < checkpoints.length; i++) {
      const checkpoint = checkpoints[i]!;
      const crossing = x >= checkpoint.x && x < checkpoint.x + CHECKPOINT_STRETCH;
      if (crossing && y > checkpoint.y - CHECKPOINT_BELOW_Y) {
        this.checkpointIndex = i;
        events.push({ type: 'checkpoint', index: i });
      }
    }
  }

  private watchForStuck(controls: Controls): void {
    const { x } = this.car.pose();
    const pushing = controls.left || controls.right;
    if (!pushing || Math.abs(x - this.stuckSince.x) >= STUCK_DISTANCE) this.resetStuck();
  }

  private resetStuck(): void {
    this.stuckSince = { x: this.car.pose().x, time: this.time };
  }
}

function clampIndex(level: LevelData, index: number): number {
  return Math.max(0, Math.min(level.checkpoints.length - 1, Math.floor(index)));
}
