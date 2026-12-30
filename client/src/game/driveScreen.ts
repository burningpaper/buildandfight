/**
 * Exploring a level: my car in Green Hills. Pixi draws the world; HTML
 * buttons drive it; a fixed-step loop runs the physics; the events each step
 * returns (checkpoint, rock smashed, wreck, respawn) become what you see.
 */
import type { FightRecord } from '../../../shared/fightRecord.ts';
import { FightNotes } from './fightNotes.ts';
import { HitFlash } from '../ui/hitFlash.ts';
import { FenceView } from '../render/fenceView.ts';
import { PlayroomView } from '../render/playroomView.ts';
import { loadBlockLetters } from '../render/playroomToys.ts';
import { Container, type Application, type Ticker } from 'pixi.js';
import { countPart, isHelicopter, type Build } from '../../../shared/build.ts';
import type { BossAttack, BossEvent } from '../../../shared/sim/boss/index.ts';
import type { PrizeId } from '../../../shared/parts.ts';
import type { LevelData } from '../../../shared/level/types.ts';
import type { MoveState } from '../../../shared/protocol.ts';
import { LIVES, type ExploreEvent, type RunControls } from '../../../shared/sim/exploreRun.ts';
import { NO_CONTROLS } from '../../../shared/sim/vehicle.ts';
import { tuning } from '../../../shared/tuning.ts';
import type { RoomClient } from '../net/roomClient.ts';
import { TouchControls, type ActionButton } from '../input/controls.ts';
import { bossTextures, type BossTextures } from '../render/bossRig.ts';
import { BossFall } from '../render/bossFall.ts';
import { BossView } from '../render/bossView.ts';
import type { ChestOpened } from '../net/profileClient.ts';
import { airBubbleFor, type AirBubble } from '../render/airBubble.ts';
import { LivingBackdrop } from '../render/living/livingBackdrop.ts';
import { CloudsView } from '../render/cloudsView.ts';
import { DustView } from '../render/dustView.ts';
import { ExplosionView } from '../render/explosionView.ts';
import { HazardView } from '../render/hazardView.ts';
import { WoodsView } from '../render/woodsView.ts';
import { CityView } from '../render/cityView.ts';
import { SeaView } from '../render/seaView.ts';
import { TrainView } from '../render/trainView.ts';
import { VINE } from '../../../shared/sim/vines.ts';
import { VolcanoView } from '../render/volcanoView.ts';
import { themeFor } from '../render/themes.ts';
import { FRIEND_GAIN, NewShots, cuesFor, type Cue } from '../audio/cues.ts';
import type { SoundPlayer } from '../audio/soundPlayer.ts';
import { soundButton } from '../ui/soundButton.ts';
import { LevelCards } from '../ui/levelCards.ts';
import { Camera } from '../render/camera.ts';
import { LevelView } from '../render/levelView.ts';
import { paintColours } from '../../../shared/paint.ts';
import { partTextures, robotTextures, worldTextures } from '../render/textures.ts';
import { RobotView } from '../render/robotView.ts';
import { ShellView } from '../render/shellView.ts';
import { VehicleView } from '../render/vehicleView.ts';
import { onVisibilityChange, prefersReducedMotion } from '../shell/deviceShell.ts';
import { BossBar } from '../ui/bossBar.ts';
import { BossWin, type Winner } from '../ui/bossWin.ts';
import { DebugPanel, debugEnabled } from '../ui/debugPanel.ts';
import { DriveNotices } from '../ui/driveNotices.ts';
import { ConfirmRestart } from '../ui/confirmRestart.ts';
import { SharedRobots } from './sharedRobots.ts';
import { DropoutBanner } from '../ui/dropoutBanner.ts';
import { FoundPart } from '../ui/foundPart.ts';
import { LevelComplete } from '../ui/levelComplete.ts';
import { levelInfo, type LevelInfo } from '../../../shared/level/levels.ts';
import { HealthPanel } from '../ui/healthPanel.ts';
import { DriveSession } from './driveSession.ts';
import { FixedStep } from './fixedStep.ts';
import { PartnerCar } from './partnerCar.ts';

/** Spec §9: each device sends its car's position 20 times a second. */
const MOVE_INTERVAL = 1 / 20;
/** The server turns away a move with more shells than this. */
const MAX_SHOTS_TOLD = 16;

/** Action buttons appear only for parts that are fitted (spec §6). */
export function actionsFor(build: Build): ActionButton[] {
  const actions: ActionButton[] = [];
  if (build.parts.back === 'booster') actions.push({ control: 'boost', label: 'Boost', part: 'booster' });
  if (Object.values(build.parts).includes('cannon')) actions.push({ control: 'fire', label: 'Fire', part: 'cannon' });
  if (Object.values(build.springs).some(Boolean)) actions.push({ control: 'hop', label: 'Hop', part: 'spring' });
  if (build.parts.nose === 'grab') actions.push({ control: 'grab', label: 'Grab', part: 'grab' });
  // Last, so it sits under the right thumb.
  if (isHelicopter(build)) actions.push({ control: 'lift', label: 'Lift', part: 'propeller' });
  else if (countPart(build, 'propeller') > 0) actions.push({ control: 'lift', label: 'Float', part: 'propeller' });
  return actions;
}

/** A climbing helicopter blows dust off the ground when it's this close to it, metres. */
const DOWNDRAUGHT_REACH_M = 3;

/** What to do about each of the boss's attacks, said the first time it warns of one. */
const BOSS_TIPS: Record<BossAttack, { car: string; helicopter: string }> = {
  stomp: { car: 'Back away!', helicopter: 'Get off the ground!' },
  spit: { car: 'Move! Scrap is coming!', helicopter: 'Move! Scrap is coming!' },
  sweep: { car: 'Its tail! Back away!', helicopter: 'Its tail! Fly up!' },
  charge: { car: 'Hide in the dip!', helicopter: 'Fly over it!' },
  pounce: { car: 'It is jumping! Get out from under it!', helicopter: 'It is jumping! Fly clear!' },
  roar: { car: 'It is calling for help!', helicopter: 'It is calling for help!' },
};

/** How far a car is drawn into the sand when it's fully sunk, in metres. */
const SINK_DRAWN_M = 1;
/** Seconds between "Keep driving!" reminders while sinking. */
const SINK_WARNING_EVERY = 1.6;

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

/** Back to the level map, to pick another level. */
function mapButton(onMap: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'garage-button map-button';
  button.setAttribute('aria-label', 'Back to the map');
  button.innerHTML = `<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path d="M3 6.5L9 4L15 6.5L21 4V17.5L15 20L9 17.5L3 20Z" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><path d="M9 4V17.5M15 6.5V20" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>`;
  button.addEventListener('click', onMap);
  return button;
}

/** Starts the level again from the very beginning (after asking). */
function restartButton(onRestart: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'garage-button restart-button';
  button.setAttribute('aria-label', 'Start the level again');
  button.innerHTML = `<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path d="M5 12a7 7 0 1 0 2.1-5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M4 3.5V8.5H9" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  button.addEventListener('click', onRestart);
  return button;
}

/** How the drive screen talks to the server about chests (a ProfileClient fits). */
export interface ChestLink {
  /** Chests already open for this player when the drive starts. */
  opened: readonly string[];
  /** Asks the server to open a chest; it answers through onOpened. */
  open(chestId: string): void;
  onOpened(listener: (result: ChestOpened) => void): () => void;
}

export interface DriveScreenOptions {
  app: Application;
  ui: HTMLElement;
  sounds: SoundPlayer;
  build: Build;
  name: string;
  colour: string;
  level: LevelData;
  startCheckpoint?: number;
  onGarage(): void;
  /** Back to the level map. Without it, no map button. */
  onMap?(): void;
  /** Start the level again from the first flag. Without it, there's no restart button. */
  onRestart?(): void;
  /** Said as the level starts, such as who started it again. */
  notice?: string;
  chests?: ChestLink;
  /** Playing together: the other player's car, shared rocks, "found something!". */
  together?: RoomClient;
  /** Told each time a new checkpoint is reached. */
  onCheckpoint?(index: number): void;
  /** Lives in this level. Without it, there's no limit. */
  lives?: LivesLink;
  /** "Fit it now" on a found part: off to the garage with it. */
  onFitNow?(part: PrizeId): void;
  /** Told how each fight at a fence went. */
  onFight?(record: FightRecord): void;
  /** Reaching the gate. Without it, the level just carries on. */
  finish?: FinishLink;
}

/** What happens as lives are lost. */
export interface LivesLink {
  left: number;
  /** A wreck cost one. */
  onLost(left: number): void;
  /** None left, and the last explosion is over: start the level again. */
  onGone(): void;
}

/** What happens when the gate is reached. */
export interface FinishLink {
  /** The level this one opens, if it's been built; shown on the card. */
  next: LevelInfo | null;
  /** Called the moment the gate is reached, to save it. */
  onFinished(): void;
  /** The card's button: where to go now. */
  onContinue(): void;
}

function placeViewFor(level: LevelData, calm: boolean): TrainView | SeaView | CityView | null {
  if (level.id === 'train-yard') return new TrainView(level, calm);
  if (level.id === 'deep-sea') return new SeaView(level, calm);
  return level.id === 'skyscraper-site' ? new CityView(level, calm) : null;
}

export class DriveScreen {
  private readonly session: DriveSession;
  private readonly backdrop: LivingBackdrop;
  private readonly world = new Container();
  private readonly camera: Camera;
  private readonly carView: VehicleView;
  /** Under water, a car or walker rides in a bubble of air. */
  private readonly bubble: AirBubble | null;
  private readonly levelView: LevelView;
  private readonly dust: DustView;
  /** The car blowing apart when robots wreck it. */
  private readonly explosion = new ExplosionView(prefersReducedMotion());
  /** So the first meteor's advice is only given once. */
  private toldAboutMeteors = false;
  /** The level's snowballs, icicles and meteors. */
  private readonly hazardView = new HazardView(prefersReducedMotion());
  /** Windmills, wind and the sea of cloud, on Cloud Islands. */
  private readonly cloudsView: CloudsView | null;
  /** Lava and pillars, on Dino Volcano. */
  private readonly volcanoView: VolcanoView | null;
  /** The river, bridges, treehouse and vines, in Whispering Woods. */
  private readonly woodsView: WoodsView | null;
  /** The toys, marble runs and marbles, in Giant's Playroom. */
  private readonly playroomView: PlayroomView | null;
  /** What's special to Train Yard, Deep Sea or Skyscraper Site, whichever this is. */
  private readonly placeView: TrainView | SeaView | CityView | null;
  /** The energy fences, in a level with fights. */
  private readonly fenceView: FenceView | null;
  private readonly hitFlash = new HitFlash();
  private readonly fightNotes: FightNotes;
  private toldAboutFences = false;
  private toldToFitWeapon = false;
  private toldAboutLogs = false;
  private toldAboutMarbles = false;
  private toldAboutSwitch = false;
  /** Train Yard's three things to know. */
  private readonly trainsTold = new Set<'train' | 'signal' | 'bridge'>();
  private toldAboutBubbles = false;
  private toldAboutJellyfish = false;
  private toldAboutBalls = false;
  private toldToThrow = false;
  /** Valleys whose lava has been warned about. */
  private readonly lavaTold = new Set<string>();
  private readonly cards: LevelCards | null;
  /** The boss and its panel, in the arena. */
  private readonly bossView: BossView | null;
  private readonly bossBar: BossBar | null;
  /** The boss blowing apart, before the card says "You did it!". */
  private readonly bossFall: BossFall | null;
  private readonly tipsGiven = new Set<BossAttack>();
  /** When "Keep driving!" was last said, so a sinking car isn't told every frame. */
  private sinkWarnedAt = -Infinity;
  /** Set when the sand or the clouds swallow the car, so the respawn doesn't talk over it. */
  private justSwallowed = false;
  private readonly shellView = new ShellView(prefersReducedMotion());
  private readonly robotView: RobotView;
  private readonly healthPanel = new HealthPanel();
  private firing = false;
  private readonly notices: DriveNotices;
  private found: FoundPart | null = null;
  private complete: LevelComplete | BossWin | null = null;
  private confirm: ConfirmRestart | null = null;
  private readonly stopChests: () => void;
  private readonly controls: TouchControls;
  private readonly partner: PartnerCar | null = null;
  private sharedRobots: SharedRobots | null = null;
  /** Shells fired since the last move was sent. */
  private readonly shotsToTell: MoveState['shots'] = [];
  private readonly shellsNoted = new WeakSet<object>();
  private dropout: DropoutBanner | null = null;
  private readonly stopTogether: (() => void)[] = [];
  private readonly robotShots = new NewShots();
  private friendWrecked = false;
  private moveTimer = 0;
  private readonly loop = new FixedStep(() => tuning.step);
  private readonly debug: DebugPanel | null;
  private readonly stopVisibility: () => void;
  private readonly tick = (ticker: Ticker) => this.frame(ticker.deltaMS / 1000);
  /** Listens to Pixi, not the window: the window says so a frame before the canvas has its new size. */
  private readonly resize = () => this.layout();
  private time = 0;

  /** Null if, by the time the art has loaded, the drive isn't `wanted` any more. */
  static async create(options: DriveScreenOptions, wanted: () => boolean): Promise<DriveScreen | null> {
    const [parts, world, robots, boss] = await Promise.all([
      partTextures(paintColours(options.build, options.colour)),
      worldTextures(),
      robotTextures(),
      options.level.boss ? bossTextures() : null,
      options.level.toys ? loadBlockLetters() : null,
    ]);
    return wanted() ? new DriveScreen(options, parts, world, robots, boss) : null;
  }

  private constructor(
    private readonly options: DriveScreenOptions,
    parts: Awaited<ReturnType<typeof partTextures>>,
    worldArt: Awaited<ReturnType<typeof worldTextures>>,
    robotArt: Awaited<ReturnType<typeof robotTextures>>,
    bossArt: BossTextures | null,
  ) {
    const { app, ui, build, colour, level } = options;
    const opened = options.chests?.opened ?? [];
    this.session = new DriveSession(build, level, tuning, options.together?.you ?? 'me', options.startCheckpoint, opened);
    if (options.lives) this.session.run.lives = options.lives.left;
    const theme = themeFor(level.id);
    this.backdrop = new LivingBackdrop(level.id, prefersReducedMotion());
    this.camera = new Camera(theme.viewHeightM, theme.cameraPullsBack);
    this.levelView = new LevelView(level, worldArt, theme, prefersReducedMotion());
    this.cloudsView = level.gusts ? new CloudsView(level, prefersReducedMotion()) : null;
    this.volcanoView = level.lava ? new VolcanoView(prefersReducedMotion(), this.levelView.ground.paint) : null;
    this.woodsView = level.bridges ? new WoodsView(level, prefersReducedMotion()) : null;
    this.playroomView = level.toys || level.marbleRuns ? new PlayroomView(level, prefersReducedMotion()) : null;
    if (this.playroomView) this.levelView.dress(this.playroomView.under, this.playroomView.over);
    this.placeView = placeViewFor(level, prefersReducedMotion());
    this.fenceView = level.fights ? new FenceView(prefersReducedMotion(), level.tower) : null;
    this.fightNotes = new FightNotes(level.id, () => this.friendHere() !== null, (record) => options.onFight?.(record));
    this.dust = new DustView(theme.dust, prefersReducedMotion(), theme.dustDrifts);
    this.robotView = new RobotView(robotArt, prefersReducedMotion());
    if (this.cloudsView) this.world.addChild(this.cloudsView.behind);
    if (this.volcanoView) this.world.addChild(this.volcanoView.behind);
    if (this.woodsView) this.world.addChild(this.woodsView.behind);
    if (this.placeView) this.world.addChild(this.placeView.behind);
    this.bossView = bossArt ? new BossView(bossArt, prefersReducedMotion()) : null;
    this.bossFall = this.bossView ? new BossFall(this.bossView, this.explosion, prefersReducedMotion()) : null;
    this.world.addChild(this.levelView.root);
    if (this.bossView) this.world.addChild(this.bossView.root);
    if (this.fenceView) this.world.addChild(this.fenceView.root);
    this.world.addChild(this.robotView.root);
    if (options.together) {
      // Under my car, so mine is always the one in front.
      this.partner = new PartnerCar(options.together, level.id);
      this.world.addChild(this.partner.root);
    }
    this.carView = new VehicleView(build, parts, prefersReducedMotion());
    this.bubble = airBubbleFor(level.id, build, prefersReducedMotion());
    this.world.addChild(this.dust.root, this.carView.root, ...(this.bubble ? [this.bubble.root] : []), this.hazardView.root, this.explosion.root);
    // The pits' dark sand goes over the car, so a sinking car goes down into it.
    this.world.addChild(this.levelView.front);
    if (this.cloudsView) this.world.addChild(this.cloudsView.front);
    if (this.woodsView) this.world.addChild(this.woodsView.front);
    if (this.playroomView) this.world.addChild(this.playroomView.front);
    if (this.placeView) this.world.addChild(this.placeView.front);
    this.world.addChild(this.shellView.root);
    if (this.fenceView) this.world.addChild(this.fenceView.front);
    for (let i = 1; i <= this.session.run.lastCheckpoint; i++) this.levelView.raiseFlag(i);
    for (const id of opened) this.levelView.openChest(id, false);
    this.stopChests = options.chests?.onOpened((result) => this.chestOpened(result)) ?? (() => {});
    app.stage.addChild(this.backdrop.back, this.world, this.backdrop.front);

    ui.appendChild(this.hitFlash.element);
    this.controls = new TouchControls(actionsFor(build), paintColours(build, colour));
    ui.appendChild(this.controls.element);
    const top = document.createElement('div');
    top.className = options.together ? 'drive-top drive-top--together' : 'drive-top';
    top.appendChild(garageButton(options.onGarage));
    if (options.onMap) top.appendChild(mapButton(options.onMap));
    if (options.onRestart) top.appendChild(restartButton(() => this.askRestart()));
    top.appendChild(soundButton(options.sounds));
    ui.appendChild(top);
    ui.appendChild(this.healthPanel.element);
    const prizeFound = level.chests.length > 0 && level.chests.every((chest) => opened.includes(chest.id));
    // In the arena, the boss's own panel says all the cards would.
    this.bossBar = level.boss ? new BossBar() : null;
    // Starting again, why matters more than the level's name.
    this.cards = level.boss || options.notice ? null : new LevelCards(levelInfo(level.id), prizeFound);
    const panel = this.bossBar ?? this.cards;
    if (panel) ui.appendChild(panel.element);
    this.notices = new DriveNotices(() => this.handle([this.session.backToCheckpoint()]));
    ui.appendChild(this.notices.element);
    if (level.boss) this.notices.element.classList.add('drive-notices--boss');
    if (options.together) this.joinPartner(options.together);
    if (options.notice) this.notices.say(options.notice, 2.4);
    app.canvas.hidden = false;
    this.debug = debugEnabled() ? new DebugPanel(tuning) : null;
    if (this.debug) ui.appendChild(this.debug.element);

    const spawn = this.session.run.spawnPoint();
    this.camera.snapTo(spawn.x, spawn.y);
    this.layout();
    app.renderer.on('resize', this.resize);
    app.ticker.add(this.tick);
    // Stopped whenever a screen is left (App.show).
    app.ticker.start();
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

  /** Rocks the other player already smashed are gone, and so are ones they smash while I drive. */
  private joinPartner(room: RoomClient): void {
    for (const id of room.room?.smashedRocks ?? []) this.removeRock(id, false);
    this.options.ui.appendChild(this.partner!.arrow.element);
    this.dropout = new DropoutBanner(room, (text, seconds) => this.notices.say(text, seconds));
    this.options.ui.appendChild(this.dropout.element);
    const { run } = this.session;
    if (room.you) this.sharedRobots = new SharedRobots(room, run, this.options.level.id, room.you, (events) => this.handle(events));
    this.stopTogether.push(
      room.onMove((_from, state) => {
        if (state.place !== 'level' || state.level !== this.options.level.id) return;
        run.addPartnerShells(state.shots);
        this.hearFriend(state);
      }),
      room.onRockSmashed((id) => this.removeRock(id, true)),
      room.onFoundSomething((name) => this.notices.say(`${name} found something!`, 2.4)),
    );
  }

  /** The other player's cannon, and their wreck. */
  private hearFriend({ shots, wrecked, x, y }: MoveState): void {
    const cues: Cue[] = shots.map((shot) => ({ sound: 'cannon', at: { x: shot.x, y: shot.y }, gain: FRIEND_GAIN }));
    if (wrecked && !this.friendWrecked) cues.push({ sound: 'explosion', at: { x, y }, gain: FRIEND_GAIN });
    this.friendWrecked = wrecked;
    this.hear(cues);
  }

  private hear(cues: readonly Cue[]): void {
    if (cues.length === 0) return;
    this.options.sounds.play(cues, { x: this.camera.x, y: this.camera.y, reach: this.camera.visibleWidth() / 2 });
  }

  private removeRock(id: string, celebrate: boolean): void {
    if (this.session.run.removeRock(id)) this.levelView.smashRock(id, celebrate);
  }

  private sendMove(dt: number): void {
    const room = this.options.together;
    if (!room) return;
    this.moveTimer += dt;
    if (this.moveTimer < MOVE_INTERVAL) return;
    this.moveTimer %= MOVE_INTERVAL;
    const run = this.session.run;
    room.sendMove({ ...this.session.car.pose(), place: 'level', level: this.options.level.id, firing: this.firing && !run.wrecked, health: run.health.value, ...(this.options.lives ? { lives: run.lives } : {}), ...run.asSeen(), aims: [...run.cannons.aims], shots: this.shotsToTell.splice(0), sentAt: Date.now() });
  }

  private updateHealth(): void {
    const { build, name, colour, together } = this.options;
    const partner = together?.partner();
    const partnerHealth = partner
      ? { name: partner.name, colour: partner.colour, build: partner.build, health: this.partner?.latestHealth() ?? 100, lives: this.partner?.latestLives() ?? LIVES }
      : null;
    this.healthPanel.update({ name, colour, build, health: this.session.run.health.value, lives: Math.min(LIVES, this.session.run.lives) }, partnerHealth);
  }

  private layout(): void {
    const { width, height } = this.options.app.screen;
    this.backdrop.resize(width, height);
    this.camera.resize(width, height);
  }

  private frame(dt: number): void {
    this.time += dt;
    // While the found-a-part moment is up, the car waits with no buttons held.
    const held = this.found || this.confirm || this.complete ? { ...NO_CONTROLS, fire: false, grab: false } : this.controls.read();
    this.firing = held.fire;
    const blend = this.loop.advance(dt, (step) => this.step(held, step));
    const pose = this.session.pose(blend);
    const { run } = this.session;
    this.carView.root.visible = !run.wrecked;
    this.carView.carry(run.grabber?.holding != null);
    this.carView.update(pose, dt);
    this.bubble?.update(pose, { wrecked: run.wrecked, health: run.health.value }, dt);
    this.carView.aimTurrets(run.cannons.aims);
    this.showSinking(run.sinkDepth);
    this.kickUpDust(dt, pose);
    this.levelView.update(dt);
    this.shellView.update(run.shellsInSight(), dt);
    this.updateHealth();
    this.notices.wreckCountdown(run.wreckSecondsLeft, run.finished ? Infinity : run.lives);
    this.notices.showRescue(run.stuck);
    this.notices.update(dt);
    this.cards?.update(dt);
    if (run.boss) {
      this.bossView?.update(run.boss, dt);
      this.bossBar?.update(run.boss.state);
      this.camera.followFight(pose, run.boss.state.x, dt);
    } else {
      this.camera.follow(pose.x, pose.y, pose.vx, dt, run.heightOffGround());
    }
    this.camera.apply(this.world);
    const view = { left: this.camera.leftEdge(), width: this.camera.visibleWidth() };
    this.robotView.update(run.robots, dt, view);
    this.hazardView.update(run.hazards, dt, view);
    this.fenceView?.update(run.fences.fences, run.robots.robots, pose.x, dt, view, pose.y);
    this.hitFlash.update(run.health.value, run.wrecked);
    this.askForWeapon();
    this.tellOfTrains(pose.x);
    this.woodsView?.update(run.bridges.bridges, run.vines.vines, dt, view);
    this.playroomView?.update(run.marbles.runs, dt, view);
    this.placeView?.update(run, dt, view);
    this.cloudsView?.update(run.gusts, (id) => run.isChestOpen(id), dt, view);
    this.volcanoView?.update(run.lava, run.pillars, dt, view);
    this.bossFall?.update(dt);
    this.explosion.update(dt);
    const shake = this.explosion.shakeOffset();
    this.world.x += shake.x * this.world.scale.x;
    this.world.y += shake.y * this.world.scale.y;
    const { width, height } = this.options.app.screen;
    this.partner?.update(dt, this.camera, width, height);
    this.dropout?.update(dt);
    this.sendMove(dt);
    this.backdrop.update(this.camera.x, this.camera.usualPixelsPerMetre, this.time, this.options.level.tower ? Math.max(0, this.camera.y) : 0);
    this.controls.setCharge('boost', this.session.car.boostCharge());
    if (run.grabber) this.controls.setCharge('grab', run.grabber.charge);
    this.debug?.tick(dt);
  }

  private step(held: RunControls, dt: number): void {
    this.sharedRobots?.beforeStep(dt);
    this.keepTime();
    const events = this.session.step(held, dt);
    this.sharedRobots?.afterStep(dt, events);
    this.hear(this.robotShots.listen(this.session.run.robots.bullets, this.session.run.robots.rockets));
    this.fightNotes.step(dt);
    if (this.options.together) this.noteShots();
    this.handle(events);
  }

  /** Playing together, the trains and lifts keep to the server's clock. Alone, to their own. */
  private keepTime(): void {
    const now = this.options.together?.sharedSeconds() ?? null;
    if (now !== null) this.handle(this.session.keepTime(now));
  }

  /** Shells the other screen hasn't been told about go with the next move. */
  private noteShots(): void {
    for (const shell of this.session.run.shells) {
      if (this.shellsNoted.has(shell)) continue;
      this.shellsNoted.add(shell);
      if (this.shotsToTell.length >= MAX_SHOTS_TOLD) continue;
      this.shotsToTell.push({ x: shell.x, y: shell.y, vx: shell.vx, vy: shell.vy, ...(shell.rock ? { rock: true } : {}) });
    }
  }

  private handle(events: ExploreEvent[]): void {
    if (events.length === 0) return;
    const { level } = this.options;
    this.hear(cuesFor(events, (id) => this.session.run.robots.robots.find((robot) => robot.id === id)));
    for (const event of events) {
      this.showBossEvent(event);
      this.placeView?.show(event);
      this.fightNotes.note(event);
      switch (event.type) {
        case 'fightStarted':
          if (!this.toldAboutFences) this.notices.say('Beat the robots to open the fence!', 2.6);
          this.toldAboutFences = true;
          break;
        case 'fenceOpened':
          this.fenceView?.opened(event.id);
          this.notices.say('The fence is down! Go!', 1.8);
          break;
        case 'hurt':
          this.hitFlash.hit(event.amount);
          this.explosion.shakeScreen(Math.min(0.12, event.amount / 250));
          break;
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
          this.options.together?.smashRock(event.id);
          break;
        case 'fired':
          this.shellView.burst('flash', event.x, event.y);
          break;
        case 'shellLanded':
          this.shellView.burst('puff', event.x, event.y);
          break;
        case 'wreckingBallHit':
          this.explosion.shakeScreen(0.25);
          if (!this.toldAboutBalls) this.notices.say('Bonk! Go when it swings away!', 2.2);
          this.toldAboutBalls = true;
          break;
        case 'grabbed':
          if (event.what !== 'nothing') this.shellView.burst('spark', event.x, event.y);
          if (event.what !== 'nothing' && !this.toldToThrow) this.notices.say('Got it! Grab again to throw!', 2);
          this.toldToThrow ||= event.what !== 'nothing';
          break;
        case 'thrown':
          this.shellView.burst('puff', event.x, event.y);
          break;
        case 'shellHit':
          this.shellView.burst('spark', event.x, event.y);
          break;
        case 'robotDestroyed':
          this.robotView.pop(event.x, event.y, event.kind);
          if (event.kind === 'snapjaw') this.notices.say('The road is open!', 1.6);
          break;
        case 'robotAttacked':
          if (event.attack === 'grab' && this.isMe(event.player)) this.notices.say('Wiggle free! ◀ ▶', 1.6);
          break;
        case 'robotHurt':
          this.robotView.hurt(event.id);
          break;
        case 'robotBlocked':
          this.shellView.burst('puff', event.x, event.y);
          break;
        case 'snowballRumble':
          this.notices.say('A giant snowball! Keep going!', 2);
          this.explosion.shakeScreen(0.12);
          break;
        case 'snowballBurst':
          this.hazardView.snowballBurst(event.x, event.y);
          if (event.hit) this.explosion.shakeScreen(0.25);
          break;
        case 'logRumble':
          if (!this.toldAboutLogs) this.notices.say(this.logAdvice(), 2.4);
          this.toldAboutLogs = true;
          this.explosion.shakeScreen(0.06);
          break;
        case 'logBroken':
          this.hazardView.logBroken(event.x, event.y);
          if (event.hit) this.explosion.shakeScreen(0.2);
          break;
        case 'marbleComing':
          if (!this.toldAboutMarbles) this.notices.say(this.marbleAdvice(), 2.4);
          this.toldAboutMarbles = true;
          break;
        case 'marbleLanded':
        case 'marbleTurned':
          this.playroomView?.marbleKnocked(event.x, event.y);
          break;
        case 'marbleBroken':
          this.playroomView?.marbleBroken(event.x, event.y, event.colour);
          if (event.hit === 'car') this.explosion.shakeScreen(0.2);
          break;
        case 'marbleSwitched':
          this.playroomView?.switched(event.id);
          if (!this.toldAboutSwitch) this.notices.say(event.way === 1 ? 'Now the marbles roll at the robots!' : 'Now the marbles roll at you!', 2.2);
          this.toldAboutSwitch = true;
          break;
        case 'signalFlashing':
          this.sayOfTrains('signal', Object.values(this.options.build.parts).includes('cannon') ? 'A signal! Shoot it or hold back!' : 'A signal! Hold back!');
          break;
        case 'lowBridgeAhead':
          this.sayOfTrains('bridge', isHelicopter(this.options.build) ? 'Low bridge! Fly lower!' : 'Low bridge! Get down off the boxes!');
          break;
        case 'signalHit':
        case 'lowBridgeHit':
          this.explosion.shakeScreen(0.2);
          break;
        case 'jetCaught':
          if (!this.toldAboutBubbles) this.notices.say('Bubbles lift you up!', 2);
          this.toldAboutBubbles = true;
          break;
        case 'rideAhead':
          this.notices.say('Stop in the bubbles to reach the ship!', 2.6);
          break;
        case 'jellyWarning':
          if (!this.toldAboutJellyfish) this.notices.say('Keep away from glowing jellyfish!', 2.4);
          this.toldAboutJellyfish = true;
          break;
        case 'jellyZapped':
          if (event.hit) this.explosion.shakeScreen(0.2);
          break;
        case 'vineCut':
          this.hazardView.vineCut(event.x, event.y);
          this.notices.say(`Tasty fruit! +${VINE.heals} health`, 1.4);
          break;
        case 'icicleShatter':
          this.hazardView.icicleShatter(event.x, event.y);
          break;
        case 'meteorWarning':
          if (!this.toldAboutMeteors) this.notices.say(level.lava ? 'Lava bombs! Watch for the glowing marks!' : 'Meteors! Watch for the shadows!', 2);
          this.toldAboutMeteors = true;
          break;
        case 'meteorLanded':
          if (level.lava) this.hazardView.lavaBombLanded(event.x, event.y);
          else this.hazardView.meteorLanded(event.x, event.y);
          this.explosion.shakeScreen(event.hit ? 0.25 : 0.1);
          break;
        case 'rocketExploded':
          this.robotView.rocketBurst(event.x, event.y, event.shotDown);
          break;
        case 'levelFinished':
          this.levelFinished();
          break;
        case 'pickupTaken':
          if (!this.session.run.wrecked) this.notices.say('+25 health', 1);
          break;
        case 'wrecked': {
          const { run } = this.session;
          if (!run.finished) this.options.lives?.onLost(run.lives);
          this.notices.wreckCountdown(run.wreckSecondsLeft, run.finished ? Infinity : run.lives);
          const { x, y } = this.session.car.pose();
          this.explosion.blowUp(this.carView.pieces(), x, -y);
          break;
        }
        case 'livesGone':
          // This screen is about to be torn down, so let the frame finish first.
          queueMicrotask(() => this.options.lives?.onGone());
          break;
        case 'sunk':
          this.justSwallowed = true;
          this.notices.say('The sand swallowed you! Back to the flag.', 2);
          break;
        case 'fell':
          this.justSwallowed = true;
          this.notices.say('Into the clouds! Back to the flag.', 2);
          break;
        case 'splashed':
          this.justSwallowed = true;
          this.hazardView.splash(event.x, event.y);
          this.notices.say('Splash! Back to the flag.', 2);
          break;
        case 'dropped':
          this.justSwallowed = true;
          this.notices.say('Mind the gap! Back to the flag.', 2);
          break;
        case 'lavaRising':
          if (!this.lavaTold.has(event.id)) this.notices.say('The lava is rising! Keep moving!', 1.8);
          this.lavaTold.add(event.id);
          break;
        case 'lavaTouched':
          this.justSwallowed = true;
          this.hazardView.lavaSplash(event.x, event.y);
          this.notices.say('Hot, hot, hot! Back to the flag.', 2);
          break;
        case 'pillarFell':
          this.hazardView.pillarFell(event.x, event.y);
          break;
        case 'respawned': {
          this.explosion.clear();
          const spawn = this.session.run.spawnPoint();
          this.camera.snapTo(spawn.x, spawn.y);
          if (!this.justSwallowed) this.notices.say('Go!', 0.8);
          this.justSwallowed = false;
          break;
        }
      }
    }
  }

  /** At a shut fence with nothing to fight with: say what's missing. */
  private askForWeapon(): void {
    if (this.toldToFitWeapon || !this.heldUp()) return;
    this.toldToFitWeapon = true;
    const { parts } = this.options.build;
    if (Object.values(parts).some((part) => part === 'cannon' || part === 'drill' || part === 'saw' || part === 'grab')) return;
    this.notices.say('You need a cannon! Fit one in the garage.', 4);
  }

  /** Coming to the first platform's edge: nobody has to drive over the gap. */
  private tellOfTrains(x: number): void {
    const line = this.options.level.railways?.[0];
    if (line && x > line.from[0] - 16 && x < line.from[0]) this.sayOfTrains('train', 'Wait for a train, then ride it!');
  }

  private sayOfTrains(what: 'train' | 'signal' | 'bridge', words: string): void {
    if (this.trainsTold.has(what)) return;
    this.trainsTold.add(what);
    this.notices.say(words, 2.6);
  }

  private heldUp(): boolean {
    const { x, y } = this.session.car.pose();
    return this.session.run.fences.holdingUp(x, y) !== null;
  }

  /** What to do about a rolling log, with what's on this build. */
  private logAdvice(): string {
    const { build } = this.options;
    if (build.parts.nose === 'saw') return 'Rolling logs! Saw through them!';
    if (isHelicopter(build)) return 'Rolling logs! Shoot them or fly over!';
    return build.springs.rearAxle || build.springs.frontAxle ? 'Rolling logs! Shoot them or hop over!' : 'Rolling logs! Shoot them!';
  }

  /** What to do about a marble, with what's on this build. */
  private marbleAdvice(): string {
    const { build } = this.options;
    const shoots = Object.values(build.parts).includes('cannon');
    if (isHelicopter(build)) return shoots ? 'Marbles! Fly over or shoot them back!' : 'Marbles! Fly over them!';
    if (build.springs.rearAxle || build.springs.frontAxle) return shoots ? 'Marbles! Hop them or shoot them back!' : 'Marbles! Hop over them!';
    return shoots ? 'Marbles! Shoot them back!' : 'Marbles! Get out of the way!';
  }

  /** The boss's doings: bursts, shakes, and a tip the first time it warns of each attack. */
  private showBossEvent(event: ExploreEvent | BossEvent): void {
    const view = this.bossView;
    if (!view) return;
    switch (event.type) {
      case 'bossWarning': {
        if (this.tipsGiven.has(event.attack)) break;
        this.tipsGiven.add(event.attack);
        const tip = BOSS_TIPS[event.attack];
        this.notices.say(isHelicopter(this.options.build) ? tip.helicopter : tip.car, 1.6);
        break;
      }
      case 'bossHurt':
        view.hit(event.part);
        break;
      case 'shieldBroke':
        view.shieldBroke(event.x, event.y);
        this.explosion.shakeScreen(0.15);
        break;
      case 'bossStomped':
        view.thud(event.x);
        this.explosion.shakeScreen(0.3);
        break;
      case 'bossLanded':
        view.thud(event.x);
        this.explosion.shakeScreen(0.4);
        break;
      case 'bossCrashed':
        view.thud(event.x, 2);
        this.explosion.shakeScreen(0.45);
        break;
      case 'lumpLanded':
        view.lumpLanded(event.x, event.y);
        break;
      case 'bossDefeated':
        this.bossFall?.start(event.x);
        break;
    }
  }

  /**
   * A car in a sinking pit is drawn going down into the sand, up to a metre,
   * and told to keep driving once it's a quarter of the way.
   */
  private showSinking(depth: number): void {
    this.carView.root.y = depth * SINK_DRAWN_M;
    if (depth > 0.25 && this.time - this.sinkWarnedAt > SINK_WARNING_EVERY) {
      this.sinkWarnedAt = this.time;
      this.notices.say('Sinking! Keep driving! ▶', 1.4);
    }
  }

  /** Dust behind each wheel on sand. */
  private kickUpDust(dt: number, pose: ReturnType<DriveSession['pose']>): void {
    const rotor = this.session.car.rotor;
    const groundY = rotor?.groundY() ?? null;
    if (rotor && pose.lifting && groundY !== null && !this.session.run.wrecked) {
      const height = rotor.groundClearance() ?? Infinity;
      if (height < DOWNDRAUGHT_REACH_M) this.dust.blow(dt, { x: pose.x, y: groundY }, 1 - height / DOWNDRAUGHT_REACH_M);
    }
    const sandy = new Set(this.session.run.wrecked ? [] : this.session.car.wheelsKickingUp());
    const wheels = pose.wheels.filter((wheel) => sandy.has(wheel.mount));
    this.dust.update(dt, wheels, pose.vx);
  }

  /** The gate: save it, and show the level-complete card over everything else. */
  private levelFinished(): void {
    const { finish, level } = this.options;
    if (!finish || this.complete) return;
    finish.onFinished();
    if (this.bossFall) return this.bossFall.then(() => this.showBossWin());
    this.showComplete(
      new LevelComplete(levelInfo(level.id), finish.next, 'Back to the map', () => {
        this.complete = null;
        finish.onContinue();
      }),
    );
  }

  /** The boss is in bits. "Play again" starts the fight again for everyone in it. */
  private showBossWin(): void {
    const { onRestart, onGarage } = this.options;
    this.showComplete(new BossWin(this.winners(), (choice) => (choice === 'again' ? onRestart?.() : onGarage())));
  }

  private winners(): Winner[] {
    const { name, colour, build } = this.options;
    const friend = this.friendHere();
    return [{ name, colour, build }, ...(friend ? [friend] : [])];
  }

  /** The other player, if they're in this level too. */
  private friendHere() {
    const partner = this.options.together?.partner();
    return partner?.connected && partner.place === 'level' && partner.level === this.options.level.id ? partner : null;
  }

  private showComplete(card: LevelComplete | BossWin): void {
    this.found?.close();
    this.found = null;
    this.confirm?.close();
    this.confirm = null;
    this.controls.releaseAll();
    this.complete = card;
    this.options.ui.appendChild(this.complete.element);
    this.complete.focus();
  }

  /** Alone, robots only ever mean me. */
  private isMe(player: string | undefined): boolean {
    return player === undefined || !this.options.together || player === this.options.together.you;
  }

  private askRestart(): void {
    if (this.confirm || this.found || this.complete) return;
    this.controls.releaseAll();
    this.confirm = new ConfirmRestart((choice) => {
      this.confirm = null;
      if (choice === 'restart') this.options.onRestart?.();
    }, this.friendHere()?.name);
    this.options.ui.appendChild(this.confirm.element);
    this.confirm.focus();
  }

  /** The server's answer to a chest: a part to celebrate, or nothing new. */
  private chestOpened({ chestId, found, unknown }: ChestOpened): void {
    if (unknown) {
      // The game on the computer is older than this page. An empty chest would only be a puzzle.
      this.levelView.closeChest(chestId);
      this.notices.say('This chest is stuck! Stop the game on the computer, then start it again.', 6);
      return;
    }
    this.session.run.markChestOpen(chestId);
    this.levelView.openChest(chestId, false);
    if (!found || this.found || this.complete) return;
    this.controls.releaseAll();
    this.found = new FoundPart(found, this.options.colour, (choice) => {
      this.found = null;
      if (choice === 'fitNow') this.options.onFitNow?.(found);
    });
    this.options.ui.appendChild(this.found.element);
    this.found.focus();
  }

  destroy(): void {
    this.fightNotes.stop();
    this.stopChests();
    this.explosion.clear();
    for (const stop of this.stopTogether) stop();
    this.sharedRobots?.destroy();
    this.partner?.destroy();
    this.dropout?.destroy();
    this.found?.close();
    this.found = null;
    this.confirm?.close();
    this.confirm = null;
    this.complete?.close();
    this.complete = null;
    const { app } = this.options;
    app.ticker.remove(this.tick);
    app.renderer.off('resize', this.resize);
    this.stopVisibility();
    this.controls.destroy();
    this.debug?.element.remove();
    this.notices.element.remove();
    this.cards?.element.remove();
    this.bossBar?.element.remove();
    this.healthPanel.element.remove();
    this.hitFlash.element.remove();
    app.stage.removeChild(this.backdrop.back, this.world, this.backdrop.front);
    this.backdrop.destroy();
    this.volcanoView?.destroy();
    this.woodsView?.destroy();
    this.playroomView?.destroy();
    this.placeView?.destroy();
    this.bubble?.destroy();
    this.levelView.destroy();
    this.world.destroy({ children: true });
  }
}
