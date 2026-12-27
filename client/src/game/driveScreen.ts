/**
 * Exploring a level: my car in Green Hills. Pixi draws the world; HTML
 * buttons drive it; a fixed-step loop runs the physics; the events each step
 * returns (checkpoint, rock smashed, wreck, respawn) become what you see.
 */
import { Container, type Application, type Ticker } from 'pixi.js';
import type { Build } from '../../../shared/build.ts';
import type { PartId } from '../../../shared/parts.ts';
import type { LevelData } from '../../../shared/level/greenHills.ts';
import type { ExploreEvent } from '../../../shared/sim/exploreRun.ts';
import { NO_CONTROLS } from '../../../shared/sim/vehicle.ts';
import { tuning } from '../../../shared/tuning.ts';
import { TouchControls, type ActionButton } from '../input/controls.ts';
import { Backdrop } from '../render/backdrop.ts';
import { Camera } from '../render/camera.ts';
import { LevelView } from '../render/levelView.ts';
import { partTextures, worldTextures } from '../render/textures.ts';
import { VehicleView } from '../render/vehicleView.ts';
import { onVisibilityChange } from '../shell/deviceShell.ts';
import { DebugPanel, debugEnabled } from '../ui/debugPanel.ts';
import { DriveNotices } from '../ui/driveNotices.ts';
import { FoundPart } from '../ui/foundPart.ts';
import { DriveSession } from './driveSession.ts';
import { FixedStep } from './fixedStep.ts';

/** Action buttons appear only for parts that are fitted (spec §6). */
export function actionsFor(build: Build): ActionButton[] {
  const actions: ActionButton[] = [];
  if (build.parts.back === 'booster') actions.push({ control: 'boost', label: 'Boost', part: 'booster' });
  if (Object.values(build.springs).some(Boolean)) actions.push({ control: 'hop', label: 'Hop', part: 'spring' });
  return actions;
}

/** The small button that returns to the garage at any time (spec §6). */
export function garageButton(onGarage: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'garage-button';
  button.setAttribute('aria-label', 'Back to the garage');
  button.innerHTML = `<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path d="M3 11L12 4L21 11V20H15V14H9V20H3Z" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/></svg>`;
  button.addEventListener('click', onGarage);
  return button;
}

/** How the drive screen talks to the server about chests (a ProfileClient fits). */
export interface ChestLink {
  /** Chests already open for this player when the drive starts. */
  opened: readonly string[];
  /** Asks the server to open a chest; it answers through onOpened. */
  open(chestId: string): void;
  onOpened(listener: (result: { chestId: string; found: PartId | null }) => void): () => void;
}

export interface DriveScreenOptions {
  app: Application;
  ui: HTMLElement;
  build: Build;
  colour: string;
  level: LevelData;
  startCheckpoint?: number;
  onGarage(): void;
  /** Told about rocks I smash, so the other player loses them too. */
  onRockSmashed?(id: string): void;
  chests?: ChestLink;
  /** Told each time a new checkpoint is reached. */
  onCheckpoint?(index: number): void;
  /** "Fit it now" on a found part: off to the garage with it. */
  onFitNow?(part: PartId): void;
}

export class DriveScreen {
  private readonly session: DriveSession;
  private readonly backdrop: Backdrop;
  private readonly world = new Container();
  private readonly camera = new Camera();
  private readonly carView: VehicleView;
  private readonly levelView: LevelView;
  private readonly notices: DriveNotices;
  private found: FoundPart | null = null;
  private readonly stopChests: () => void;
  private readonly controls: TouchControls;
  private readonly loop = new FixedStep(() => tuning.step);
  private readonly debug: DebugPanel | null;
  private readonly stopVisibility: () => void;
  private readonly tick = (ticker: Ticker) => this.frame(ticker.deltaMS / 1000);
  private readonly resize = () => this.layout();
  private time = 0;

  static async create(options: DriveScreenOptions): Promise<DriveScreen> {
    const [parts, world] = await Promise.all([partTextures(options.colour), worldTextures()]);
    return new DriveScreen(options, parts, world);
  }

  private constructor(
    private readonly options: DriveScreenOptions,
    parts: Awaited<ReturnType<typeof partTextures>>,
    worldArt: Awaited<ReturnType<typeof worldTextures>>,
  ) {
    const { app, ui, build, colour, level } = options;
    const opened = options.chests?.opened ?? [];
    this.session = new DriveSession(build, level, tuning, 'me', options.startCheckpoint, opened);
    this.backdrop = new Backdrop(worldArt);
    this.levelView = new LevelView(level, worldArt);
    this.world.addChild(this.levelView.root);
    this.carView = new VehicleView(build, parts);
    this.world.addChild(this.carView.root);
    for (let i = 1; i <= this.session.run.lastCheckpoint; i++) this.levelView.raiseFlag(i);
    for (const id of opened) this.levelView.openChest(id, false);
    this.stopChests = options.chests?.onOpened((result) => this.chestOpened(result.chestId, result.found)) ?? (() => {});
    app.stage.addChild(this.backdrop.root, this.world);

    this.controls = new TouchControls(actionsFor(build), colour);
    ui.appendChild(this.controls.element);
    ui.appendChild(garageButton(options.onGarage));
    this.notices = new DriveNotices(() => this.handle([this.session.backToCheckpoint()]));
    ui.appendChild(this.notices.element);
    app.canvas.hidden = false;
    this.debug = debugEnabled() ? new DebugPanel(tuning) : null;
    if (this.debug) ui.appendChild(this.debug.element);

    const spawn = this.session.run.spawnPoint();
    this.camera.snapTo(spawn.x, spawn.y);
    this.layout();
    window.addEventListener('resize', this.resize);
    app.ticker.add(this.tick);
    this.stopVisibility = onVisibilityChange((visible) => {
      this.controls.releaseAll();
      if (visible) {
        this.loop.reset();
        app.ticker.start();
      } else {
        app.ticker.stop();
      }
    });
  }

  private layout(): void {
    const { width, height } = this.options.app.screen;
    this.backdrop.resize(width, height);
    this.camera.resize(width, height);
  }

  private frame(dt: number): void {
    this.time += dt;
    // While the found-a-part moment is up, the car waits with no buttons held.
    const held = this.found ? NO_CONTROLS : this.controls.read();
    const blend = this.loop.advance(dt, (step) => this.handle(this.session.step(held, step)));
    const pose = this.session.pose(blend);
    const { run } = this.session;
    this.carView.root.visible = !run.wrecked;
    this.carView.update(pose, dt);
    this.levelView.update(dt);
    this.notices.wreckCountdown(run.wreckSecondsLeft);
    this.notices.showRescue(run.stuck);
    this.notices.update(dt);
    this.camera.follow(pose.x, pose.y, pose.vx, dt);
    this.camera.apply(this.world);
    this.backdrop.update(this.camera.x, this.camera.pixelsPerMetre, this.time);
    this.controls.setCharge('boost', this.session.car.boostCharge());
    this.debug?.tick(dt);
  }

  private handle(events: ExploreEvent[]): void {
    for (const event of events) {
      switch (event.type) {
        case 'checkpoint':
          this.levelView.raiseFlag(event.index);
          this.notices.say('Checkpoint!');
          this.options.onCheckpoint?.(event.index);
          break;
        case 'chestTouched':
          this.levelView.openChest(event.id, true);
          this.options.chests?.open(event.id);
          break;
        case 'rockSmashed':
          this.levelView.smashRock(event.id);
          this.options.onRockSmashed?.(event.id);
          break;
        case 'wrecked':
          this.notices.wreckCountdown(this.session.run.wreckSecondsLeft);
          break;
        case 'respawned': {
          const spawn = this.session.run.spawnPoint();
          this.camera.snapTo(spawn.x, spawn.y);
          this.notices.say('Go!', 0.8);
          break;
        }
      }
    }
  }

  /** The server's answer to a chest: a part to celebrate, or nothing new. */
  private chestOpened(chestId: string, found: PartId | null): void {
    this.session.run.markChestOpen(chestId);
    this.levelView.openChest(chestId, false);
    if (!found || this.found) return;
    this.controls.releaseAll();
    this.found = new FoundPart(found, this.options.colour, (choice) => {
      this.found = null;
      if (choice === 'fitNow') this.options.onFitNow?.(found);
    });
    this.options.ui.appendChild(this.found.element);
    this.found.focus();
  }

  destroy(): void {
    this.stopChests();
    this.found?.close();
    this.found = null;
    const { app } = this.options;
    app.ticker.remove(this.tick);
    window.removeEventListener('resize', this.resize);
    this.stopVisibility();
    this.controls.destroy();
    this.debug?.element.remove();
    this.notices.element.remove();
    app.stage.removeChild(this.backdrop.root, this.world);
    this.backdrop.root.destroy({ children: true });
    this.world.destroy({ children: true });
  }
}
