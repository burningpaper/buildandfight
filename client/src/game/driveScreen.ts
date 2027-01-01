/**
 * Exploring a level. Pixi draws the world; HTML
 * buttons drive it; a fixed-step loop runs the physics; the events each step
 * returns (checkpoint, rock smashed, wreck, respawn) become what you see.
 */
import type { FightRecord } from '../../../shared/fightRecord.ts';
import { AmmoWatch, type AmmoLink, type GunState } from './ammoWatch.ts';
import { FightNotes } from './fightNotes.ts';
import { HitFlash } from '../ui/hitFlash.ts';
import { FenceView } from '../render/fenceView.ts';
import { loadBlockLetters } from '../render/playroomToys.ts';
import { Container, type Application, type Ticker } from 'pixi.js';
import type { Build } from '../../../shared/build.ts';
import { PARTS, type PrizeId } from '../../../shared/parts.ts';
import { CHARGE_NAMES, AMMO_PART_NAMES, weaponOfAmmo, type AmmoPartId } from '../../../shared/ammo.ts';
import { hasEveryPiece, isWeaponId, weaponOf, type PieceId, type WeaponId } from '../../../shared/pieces.ts';
import type { Difficulty } from '../../../shared/difficulty.ts';
import type { LevelData } from '../../../shared/level/types.ts';
import type { ProfileId } from '../../../shared/profile.ts';
import type { MoveState } from '../../../shared/protocol.ts';
import { LIVES, type ExploreEvent, type RunControls } from '../../../shared/sim/exploreRun.ts';
import { ROBOTS, middleOf } from '../../../shared/sim/robots/index.ts';
import { ifQuick } from '../../../shared/sim/turrets.ts';
import { NO_CONTROLS } from '../../../shared/sim/vehicle.ts';
import { tuning } from '../../../shared/tuning.ts';
import type { RoomClient } from '../net/roomClient.ts';
import { TouchControls } from '../input/controls.ts';
import { showBossEvent } from '../render/bossEvents.ts';
import { BossFall } from '../render/bossFall.ts';
import type { BossLook } from '../render/bossLook.ts';
import { loadBossLook } from '../render/bossLooks.ts';
import { BossView } from '../render/bossView.ts';
import type { CacheOpened, ChestOpened } from '../net/profileClient.ts';
import { GadgetViews } from '../render/gadgets/index.ts';
import { wordFor } from './twistWords/wordFor.ts';
import { airBubbleFor, type AirBubble } from '../render/airBubble.ts';
import { LivingBackdrop } from '../render/living/livingBackdrop.ts';
import { DustView } from '../render/dustView.ts';
import { ExplosionView } from '../render/explosionView.ts';
import { HazardView } from '../render/hazardView.ts';
import { placeViewFor, type PlaceView } from '../render/placeViews.ts';
import { themeFor } from '../render/themes.ts';
import { FRIEND_GAIN, NewShots, cuesFor, shotSound, wordCues, type Cue } from '../audio/cues.ts';
import type { SoundPlayer } from '../audio/soundPlayer.ts';
import { soundButton } from '../ui/soundButton.ts';
import { LevelCards } from '../ui/levelCards.ts';
import { Camera } from '../render/camera.ts';
import { LevelView } from '../render/levelView.ts';
import { paintColours } from '../../../shared/paint.ts';
import { partTextures, robotTextures, worldTextures } from '../render/textures.ts';
import { RobotView } from '../render/robotView.ts';
import { CacheView } from '../render/cacheView.ts';
import { GunView } from '../render/gunView.ts';
import { SillyView } from '../render/sillyView.ts';
import { MatchView } from '../render/matchView.ts';
import { ShellView } from '../render/shellView.ts';
import { VehicleView } from '../render/vehicleView.ts';
import { onVisibilityChange, prefersReducedMotion } from '../shell/deviceShell.ts';
import { BossBar } from '../ui/bossBar.ts';
import type { Winner } from '../ui/bossWin.ts';
import { DebugPanel, debugEnabled } from '../ui/debugPanel.ts';
import { DriveNotices } from '../ui/driveNotices.ts';
import { actionsFor, garageButton, mapButton, restartButton } from '../ui/driveButtons.ts';
import { SharedRobots } from './sharedRobots.ts';
import { DropoutBanner } from '../ui/dropoutBanner.ts';
import { levelInfo, type LevelInfo } from '../../../shared/level/levels.ts';
import { ammoPartUrl } from '../ui/ammoArt.ts';
import { partFind, pieceFind, prizeFind } from '../ui/foundPart.ts';
import { HealthPanel } from '../ui/healthPanel.ts';
import { DriveCards } from './driveCards.ts';
import { DriveSession } from './driveSession.ts';
import { DriveTips } from './driveTips.ts';
import { FixedStep } from './fixedStep.ts';
import { friendsIn } from './friends.ts';
import { PartnerCars } from './partnerCars.ts';

/** Spec §9: each device sends its car's position 20 times a second. */
const MOVE_INTERVAL = 1 / 20;
/** Time to look at the win before its prize goes over it. */
const PRIZE_AFTER_MS = 2500;
/** The server turns away a move with more shells, beams or rockets than this. */
const MAX_SHOTS_TOLD = 16;

/** A climbing helicopter blows dust off the ground when it's this close to it, metres. */
const DOWNDRAUGHT_REACH_M = 3;

/** How far a car is drawn into the sand when it's fully sunk, in metres. */
const SINK_DRAWN_M = 1;

/** How the drive screen talks to the server about chests (a ProfileClient fits). */
export interface ChestLink {
  /** Chests already open for this player when the drive starts. */
  opened: readonly string[];
  /** Asks the server to open a chest; it answers through onOpened. */
  open(chestId: string): void;
  onOpened(listener: (result: ChestOpened) => void): () => void;
}

/** The same about the caches, the purple chests. */
export interface CacheLink {
  /** Caches already open for this player when the drive starts. */
  opened: readonly string[];
  open(cacheId: string): void;
  onOpened(listener: (result: CacheOpened) => void): () => void;
  /** Every piece this player has. */
  pieces(): readonly PieceId[];
  /** Whether they have both parts for a charge of this. */
  canMakeCharge(weapon: WeaponId): boolean;
  /** "Build it now" on the last piece: off to the workbench. */
  onBuildNow(weapon: WeaponId): void;
}

export interface DriveScreenOptions {
  app: Application;
  ui: HTMLElement;
  sounds: SoundPlayer;
  build: Build;
  name: string;
  colour: string;
  level: LevelData;
  /** Fixed for the whole drive. */
  difficulty: Difficulty;
  startCheckpoint?: number;
  onGarage(): void;
  /** Back to the level map. Without it, no map button. */
  onMap?(): void;
  /** The share of the boss's health an earlier go at it left. */
  bossLeft?: number;
  /** The vehicle's health as it starts, if it isn't full: back from a pit stop in a boss fight. */
  health?: number;
  /** Told how a boss fight stands whenever that changes: the share of the boss's health left, and the vehicle's health. */
  onBossFight?(bossLeft: number, health: number): void;
  /** The weapons' ammunition. Without it, nothing runs out. */
  ammo?: AmmoLink;
  /** Start the level again from the first flag. Without it, there's no restart button. */
  onRestart?(): void;
  /** Said as the level starts, such as who started it again. */
  notice?: string;
  chests?: ChestLink;
  caches?: CacheLink;
  /** Playing together: the friends' cars, shared rocks, "found something!". */
  together?: RoomClient;
  /** Told each time a new checkpoint is reached. */
  onCheckpoint?(index: number): void;
  /** Lives in this level. Without it, there's no limit. */
  lives?: LivesLink;
  /** "Fit it now" on a found part: off to the garage with it. */
  onFitNow?(part: PrizeId): void;
  /** Told how each fight at a fence went. */
  onFight?(record: FightRecord): void;
  /** The boss's prize this player hasn't been told about yet, or null. Asking counts as telling. */
  takeUntoldPrize?(): PrizeId | null;
  /** Reaching the gate. Without it, the level just carries on. */
  finish?: FinishLink;
}

/** What happens as lives are lost. */
export interface LivesLink {
  left: number;
  /** A wreck cost one. In the arena, `bossLeft` is the share of the boss's health still to go. */
  onLost(left: number, bossLeft?: number): void;
  /** None left, and the last explosion is over: start the level again. */
  onGone(bossLeft?: number): void;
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

export class DriveScreen {
  private readonly session: DriveSession;
  private readonly backdrop: LivingBackdrop;
  private readonly world = new Container();
  private readonly camera: Camera;
  private readonly carView: VehicleView;
  private readonly gadgetViews: GadgetViews;
  /** Under water, a car or walker rides in a bubble of air. */
  private readonly bubble: AirBubble | null;
  private readonly levelView: LevelView;
  private readonly dust: DustView;
  /** The car blowing apart when robots wreck it. */
  private readonly explosion = new ExplosionView(prefersReducedMotion());
  /** The level's snowballs, icicles and meteors. */
  private readonly hazardView = new HazardView(prefersReducedMotion());
  /** What's special to this level, if anything is. */
  private readonly placeView: PlaceView | null;
  /** The energy fences, in a level with fights. */
  private readonly fenceView: FenceView | null;
  private readonly hitFlash = new HitFlash();
  private readonly fightNotes: FightNotes;
  private readonly tips: DriveTips;
  /** The level's name and prize, shown as it starts. */
  private readonly levelCards: LevelCards | null;
  /** The boss and its panel, in the arena. */
  private readonly bossView: BossView | null;
  private readonly bossBar: BossBar | null;
  /** The boss blowing apart, before the card says "You did it!". */
  private readonly bossFall: BossFall | null;
  private readonly shellView = new ShellView(prefersReducedMotion());
  private readonly gunView = new GunView(prefersReducedMotion());
  private readonly sillyView: SillyView;
  /** "POW!" and "tink": how well a weapon suits the robot it hits. */
  private readonly matchView = new MatchView(prefersReducedMotion());
  private readonly cacheView: CacheView;
  private readonly robotView: RobotView;
  private readonly healthPanel = new HealthPanel();
  private readonly ammo: AmmoWatch | null;
  /** How the boss fight stood when last told. */
  private fightTold = '';
  private firing = false;
  private readonly notices: DriveNotices;
  private readonly cards: DriveCards;
  private readonly stopFinds: (() => void)[];
  /** Counting down to the prize, once the win's card is up. */
  private prizeTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly controls: TouchControls;
  private readonly friends: PartnerCars | null = null;
  private sharedRobots: SharedRobots | null = null;
  /** Shells fired since the last move was sent. */
  private readonly shotsToTell: MoveState['shots'] = [];
  private readonly beamsToTell: NonNullable<MoveState['beams']> = [];
  private readonly rocketsToTell: NonNullable<MoveState['rockets']> = [];
  private readonly silliesToTell: NonNullable<MoveState['sillies']> = [];
  private readonly shellsNoted = new WeakSet<object>();
  private dropout: DropoutBanner | null = null;
  private readonly stopTogether: (() => void)[] = [];
  private readonly robotShots = new NewShots();
  private readonly friendsWrecked = new Set<ProfileId>();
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
      options.level.boss ? loadBossLook(options.level.boss.kind) : null,
      options.level.toys ? loadBlockLetters() : null,
    ]);
    return wanted() ? new DriveScreen(options, parts, world, robots, boss) : null;
  }

  private constructor(
    private readonly options: DriveScreenOptions,
    parts: Awaited<ReturnType<typeof partTextures>>,
    worldArt: Awaited<ReturnType<typeof worldTextures>>,
    robotArt: Awaited<ReturnType<typeof robotTextures>>,
    bossLook: BossLook | null,
  ) {
    const { app, ui, build, colour, level } = options;
    const opened = options.chests?.opened ?? [];
    this.ammo = options.ammo ? new AmmoWatch(build, options.ammo, (text, seconds) => this.notices.say(text, seconds)) : null;
    this.session = new DriveSession(build, level, tuning, options.together?.you ?? 'me', options.startCheckpoint, opened, options.caches?.opened, options.bossLeft, options.difficulty, this.ammo?.tanks);
    if (options.health !== undefined) this.session.run.health.value = options.health;
    if (options.lives) this.session.run.lives = options.lives.left;
    const theme = themeFor(level.id);
    this.backdrop = new LivingBackdrop(level.id, prefersReducedMotion());
    this.camera = new Camera(theme.viewHeightM, theme.cameraPullsBack);
    this.levelView = new LevelView(level, worldArt, theme, prefersReducedMotion());
    this.placeView = placeViewFor(level, prefersReducedMotion(), this.levelView.ground.paint);
    this.cacheView = new CacheView(level, worldArt, prefersReducedMotion());
    this.levelView.dress(this.cacheView.ledges, this.cacheView.root);
    for (const id of options.caches?.opened ?? []) this.cacheView.open(id, false);
    const dressing = this.placeView?.dressing;
    if (dressing) this.levelView.dress(dressing.under, dressing.over);
    this.fenceView = level.fights ? new FenceView(prefersReducedMotion(), level.tower) : null;
    this.fightNotes = new FightNotes(level.id, this.session.run.difficulty, () => this.friendsHere().length > 0, (record) => options.onFight?.(record));
    this.dust = new DustView(theme.dust, prefersReducedMotion(), theme.dustDrifts);
    this.robotView = new RobotView(robotArt, prefersReducedMotion());
    this.sillyView = new SillyView(robotArt, prefersReducedMotion());
    if (this.placeView?.behind) this.world.addChild(this.placeView.behind);
    this.bossView = bossLook ? new BossView(bossLook, prefersReducedMotion()) : null;
    this.bossFall = this.bossView ? new BossFall(this.bossView, this.explosion, prefersReducedMotion()) : null;
    this.world.addChild(this.levelView.root);
    if (this.bossView) this.world.addChild(this.bossView.root);
    if (this.fenceView) this.world.addChild(this.fenceView.root);
    this.world.addChild(this.robotView.root);
    if (options.together) {
      // Under my car, so mine is always the one in front.
      this.friends = new PartnerCars(options.together, level.id);
      this.world.addChild(this.friends.root);
    }
    this.carView = new VehicleView(build, parts, prefersReducedMotion());
    this.carView.sendHelpersOut();
    this.gadgetViews = new GadgetViews(build, parts, prefersReducedMotion());
    this.bubble = airBubbleFor(level.id, build, prefersReducedMotion());
    this.world.addChild(this.dust.root, this.gadgetViews.behind, this.carView.root, this.gadgetViews.front, ...(this.bubble ? [this.bubble.root] : []), this.hazardView.root, this.explosion.root);
    // The pits' dark sand goes over the car, so a sinking car goes down into it.
    this.world.addChild(this.levelView.front);
    if (this.placeView?.front) this.world.addChild(this.placeView.front);
    this.world.addChild(this.shellView.root, this.gunView.root, this.sillyView.root, this.matchView.root);
    if (this.friends) this.world.addChild(this.friends.names);
    if (this.fenceView) this.world.addChild(this.fenceView.front);
    for (let i = 1; i <= this.session.run.lastCheckpoint; i++) this.levelView.raiseFlag(i);
    for (const id of opened) this.levelView.openChest(id, false);
    this.stopFinds = [options.chests?.onOpened((result) => this.chestOpened(result)), options.caches?.onOpened((result) => this.cacheOpened(result))].filter((stop) => stop !== undefined);
    app.stage.addChild(this.backdrop.back, this.world, this.backdrop.front);

    ui.appendChild(this.hitFlash.element);
    this.controls = new TouchControls(actionsFor(build, options.ammo?.hasLostOne), paintColours(build, colour));
    if (this.ammo) this.controls.putOver('fire', this.ammo.gauges.element);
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
    this.bossBar = this.session.run.boss ? new BossBar(this.session.run.boss.spec) : null;
    // Starting again, why matters more than the level's name.
    this.levelCards = level.boss || options.notice ? null : new LevelCards(levelInfo(level.id), prizeFound);
    const panel = this.bossBar ?? this.levelCards;
    if (panel) ui.appendChild(panel.element);
    this.notices = new DriveNotices(() => this.handle([this.session.backToCheckpoint()]));
    ui.appendChild(this.notices.element);
    this.tips = new DriveTips(build, level, this.session.run, (text, seconds) => this.notices.say(text, seconds), (player) => this.isMe(player));
    this.cards = new DriveCards(ui, () => this.controls.releaseAll());
    if (level.boss) this.notices.element.classList.add('drive-notices--boss');
    if (options.together) this.joinFriends(options.together);
    // A friend started the fight again before this player could be told.
    this.tellPrize();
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

  /** Rocks the others already smashed are gone, and so are ones they smash while I drive. */
  private joinFriends(room: RoomClient): void {
    for (const id of room.room?.smashedRocks ?? []) this.removeRock(id, false);
    this.options.ui.appendChild(this.friends!.arrows);
    this.dropout = new DropoutBanner(room, (text, seconds) => this.notices.say(text, seconds));
    this.options.ui.appendChild(this.dropout.element);
    const { run } = this.session;
    if (room.you) this.sharedRobots = new SharedRobots(room, run, this.options.level.id, room.you, (events) => this.handle(events));
    this.stopTogether.push(
      room.onMove((from, state) => {
        if (state.place !== 'level' || state.level !== this.options.level.id) return;
        this.friends!.showWithCar(from, () => {
          run.addPartnerShells(state.shots);
          run.addPartnerFire(state);
          this.hearFriend(from, state);
        });
      }),
      room.onRockSmashed((id) => this.removeRock(id, true)),
      room.onFoundSomething((name, built) => this.notices.say(built ? `${name} built a weapon!` : `${name} found something!`, 2.4)),
    );
  }

  /** A friend's cannon, and their wreck. */
  private hearFriend(from: ProfileId, { shots, wrecked, x, y }: MoveState): void {
    const cues: Cue[] = shots.map((shot) => ({ sound: 'cannon', at: { x: shot.x, y: shot.y }, ...shotSound(shot.power, FRIEND_GAIN) }));
    if (wrecked && !this.friendsWrecked.has(from)) cues.push({ sound: 'explosion', at: { x, y }, gain: FRIEND_GAIN });
    if (wrecked) this.friendsWrecked.add(from);
    else this.friendsWrecked.delete(from);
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
    room.sendMove({ ...this.session.car.pose(), place: 'level', level: this.options.level.id, firing: this.firing && !run.wrecked, health: run.health.value, ...(this.options.lives ? { lives: run.lives } : {}), ...run.asSeen(), aims: run.guns.aims.filter((_, i) => this.gunStates()[i] !== 'ruined'), shots: this.shotsToTell.splice(0), beams: this.beamsToTell.splice(0), rockets: this.rocketsToTell.splice(0), sillies: this.silliesToTell.splice(0), sentAt: Date.now() });
  }

  /** What each gun aboard is fit for. Nothing, if nothing runs out. */
  private gunStates(): GunState[] {
    return this.ammo?.states(this.session.run.guns.order) ?? [];
  }

  /** So a trip to the garage doesn't mend the boss. */
  private tellBossFight(bossLeft: number): void {
    const { health, wrecked } = this.session.run;
    const fight = `${bossLeft} ${health.value}`;
    if (wrecked || fight === this.fightTold) return;
    this.fightTold = fight;
    this.options.onBossFight?.(bossLeft, health.value);
  }

  /** A weapon has fired the last it had. A ruined one falls off with a puff. */
  private ranOut(weapon: WeaponId): void {
    if (!this.ammo) return;
    this.ammo.ranOut(weapon);
    const ruined = this.ammo.isRuined(weapon);
    this.hear([{ sound: ruined ? 'ruined' : 'dryClick' }]);
    if (!ruined) return;
    const { x, y } = this.session.car.pose();
    this.shellView.burst('puff', x, y + 1);
    this.explosion.shakeScreen(0.1);
  }

  private updateHealth(): void {
    const { build, name, colour } = this.options;
    this.healthPanel.update({ name, colour, build, health: this.session.run.health.value, lives: Math.min(LIVES, this.session.run.lives) }, this.friends?.health() ?? []);
  }

  private layout(): void {
    const { width, height } = this.options.app.screen;
    this.backdrop.resize(width, height);
    this.camera.resize(width, height);
  }

  private frame(dt: number): void {
    this.time += dt;
    // While a card is up, the car waits with no buttons held.
    const held = this.cards.open ? { ...NO_CONTROLS, fire: false, grab: false, flip: false } : this.controls.read();
    this.firing = held.fire;
    const blend = this.loop.advance(dt, (step) => this.step({ ...held, fireTapped: this.controls.takeFireTap() && !this.cards.open }, step));
    const pose = this.session.pose(blend);
    const { run } = this.session;
    this.carView.root.visible = !run.wrecked;
    this.carView.carry(run.grabber?.holding != null);
    this.carView.update(pose, dt);
    this.bubble?.update(pose, { wrecked: run.wrecked, health: run.health.value }, dt);
    this.carView.aimTurrets(run.guns.aims);
    this.carView.showGuns(this.gunStates());
    this.carView.showPopGun(run.guns.popGunAim, dt);
    this.ammo?.update();
    this.carView.squash(run.twist?.flatness?.(run.owner) ?? 0, pose);
    this.carView.root.y += run.sinkDepth * SINK_DRAWN_M;
    this.carView.root.alpha = this.gadgetViews.update(run.gadgetsShown(), pose, dt);
    this.gadgetViews.behind.visible = this.gadgetViews.front.visible = !run.wrecked;
    this.tips.sinking(run.sinkDepth, dt);
    this.kickUpDust(dt, pose);
    this.levelView.update(dt);
    this.cacheView.update(dt);
    this.shellView.update(run.shellsInSight(), dt);
    this.gunView.update(run.rocketsInSight(), dt);
    const tethers = [...(run.wrecked ? [] : this.carView.tethers()), ...(this.friends?.tethers() ?? [])];
    this.sillyView.update(run.silliesInSight(), dt, tethers);
    this.matchView.update(dt);
    this.updateHealth();
    this.notices.wreckCountdown(run.wreckSecondsLeft, run.finished ? Infinity : run.lives);
    this.notices.showRescue(run.stuck);
    this.notices.update(dt);
    this.levelCards?.update(dt);
    if (run.boss) {
      this.bossView?.update(run.boss, dt);
      this.bossBar?.update(run.boss.state);
      this.tellBossFight(run.boss.healthLeft);
      this.camera.followFight(pose, run.boss.state.x, dt);
    } else {
      const held = this.placeView?.holdInView?.(run);
      if (held) this.camera.hold(held, dt);
      else this.camera.follow(pose.x, pose.y, pose.vx, dt, run.heightOffGround(), this.placeView?.behindInView?.(run), this.placeView?.middleOfView?.(run));
    }
    this.camera.apply(this.world);
    const view = { left: this.camera.leftEdge(), width: this.camera.visibleWidth(), bottom: this.camera.bottomEdge(), height: this.options.app.screen.height / this.camera.pixelsPerMetre };
    this.robotView.update(run.robots, dt, view, tethers);
    this.hazardView.update(run.hazards, dt, view);
    this.fenceView?.update(run.fences.fences, run.robots.robots, pose.x, dt, view, pose.y);
    this.hitFlash.update(run.health.value, run.wrecked);
    this.tips.update(pose.x);
    this.placeView?.update(run, dt, view, [...(run.wrecked ? [] : [{ pose, build: this.options.build }]), ...(this.friends?.seen() ?? [])]);
    this.bossFall?.update(dt);
    this.explosion.update(dt);
    const shake = this.explosion.shakeOffset();
    this.world.x += shake.x * this.world.scale.x;
    this.world.y += shake.y * this.world.scale.y;
    const { width, height } = this.options.app.screen;
    this.friends?.update(dt, run.movers, this.camera, width, height);
    this.friends?.squash((id) => run.twist?.flatness?.(id) ?? 0);
    this.dropout?.update(dt);
    this.sendMove(dt);
    this.backdrop.update(this.camera.x, this.camera.usualPixelsPerMetre, this.time, this.options.level.tower ? Math.max(0, this.camera.y) : 0);
    this.controls.setCharge('boost', this.session.car.boostCharge());
    if (run.grabber) this.controls.setCharge('grab', run.grabber.charge);
    this.controls.setCharge('flip', run.gadgetsShown().flip?.[1] ?? 1);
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
      this.shotsToTell.push({ x: shell.x, y: shell.y, vx: shell.vx, vy: shell.vy, ...(shell.rock ? { rock: true } : {}), ...ifQuick(shell.power) });
    }
  }

  /** Beams, rockets and silly shots of mine: seen here, and told with the next move. */
  private showGuns(event: ExploreEvent): void {
    switch (event.type) {
      case 'beamFired': {
        const { x, y, toX, toY, power, friend } = event;
        this.gunView.beam(event);
        for (const hit of event.hits) this.shellView.burst('spark', hit.x, hit.y);
        if (!friend && this.beamsToTell.length < MAX_SHOTS_TOLD) this.beamsToTell.push({ x, y, toX, toY, ...ifQuick(power) });
        break;
      }
      case 'rocketLaunched': {
        const { x, y, vx, vy, target, power, friend } = event;
        this.shellView.burst('flash', x, y, power);
        if (!friend && this.rocketsToTell.length < MAX_SHOTS_TOLD) this.rocketsToTell.push({ x, y, vx, vy, target, ...ifQuick(power) });
        break;
      }
      case 'sillyFired': {
        const { kind, fromX: x, fromY: y } = event.shot;
        if (event.friend) this.friends?.fired(kind, { x, y });
        else this.carView.gunNear(kind, { x, y })?.gun.fire();
        if (!event.friend && this.silliesToTell.length < MAX_SHOTS_TOLD) this.silliesToTell.push(event.shot);
        break;
      }
      case 'sillyHit':
        this.sillyView.hit(event.kind, event.x, event.y, event.power);
        break;
      case 'sillyEnded':
        this.sillyView.ended(event.kind, event.x, event.y, event.power);
        if (event.kind === 'quack' && !event.friend) this.explosion.shakeScreen(0.08 * (event.power ?? 1));
        break;
      case 'rocketBurst':
        this.gunView.blast(event.x, event.y, event.armed, event.power);
        if (event.armed && !event.friend) this.explosion.shakeScreen(0.08 * (event.power ?? 1));
        break;
    }
  }

  private handle(events: ExploreEvent[]): void {
    if (events.length === 0) return;
    const { level } = this.options;
    this.hear(cuesFor(events, (id) => this.session.run.robots.robots.find((robot) => robot.id === id), level.boss?.kind));
    this.hear(wordCues(events, (event) => wordFor(event, level.id)));
    for (const event of events) {
      if (this.bossView && this.bossFall) showBossEvent(event, { view: this.bossView, fall: this.bossFall, explosion: this.explosion });
      this.showGuns(event);
      this.tips.note(event);
      this.placeView?.show?.(event);
      this.fightNotes.note(event);
      switch (event.type) {
        case 'fenceOpened':
          this.fenceView?.opened(event.id);
          break;
        case 'twist':
          this.explosion.shakeScreen(wordFor(event, level.id)?.shake ?? 0);
          break;
        case 'hurt':
          this.hitFlash.hit(event.amount);
          this.explosion.shakeScreen(Math.min(0.12, event.amount / 250));
          break;
        case 'checkpoint':
          this.levelView.raiseFlag(event.index);
          this.options.onCheckpoint?.(event.index);
          break;
        case 'chestTouched':
          this.levelView.openChest(event.id, true);
          this.options.chests?.open(event.id);
          break;
        case 'cacheTouched':
          this.cacheView.open(event.id, true);
          this.options.caches?.open(event.id);
          break;
        case 'rockSmashed':
          this.levelView.smashRock(event.id);
          this.options.together?.smashRock(event.id);
          break;
        case 'fired':
          this.shellView.burst('flash', event.x, event.y, event.power);
          break;
        case 'ranOut':
          if (isWeaponId(event.weapon)) this.ranOut(event.weapon);
          break;
        case 'shellLanded':
          this.shellView.burst('puff', event.x, event.y);
          break;
        case 'wreckingBallHit':
          this.explosion.shakeScreen(0.25);
          break;
        case 'grabbed':
          if (event.what !== 'nothing') this.shellView.burst('spark', event.x, event.y);
          break;
        case 'thrown':
          this.shellView.burst('puff', event.x, event.y);
          break;
        case 'shellHit':
          this.shellView.burst('spark', event.x, event.y);
          break;
        case 'robotDestroyed':
          this.robotView.pop(event.x, event.y, event.kind);
          break;
        case 'robotHurt':
          this.robotView.hurt(event.id);
          if (event.match) this.showMatch(event.id, event.match);
          break;
        case 'robotBlocked':
          this.shellView.burst('puff', event.x, event.y);
          break;
        case 'snowballRumble':
          this.explosion.shakeScreen(0.12);
          break;
        case 'snowballBurst':
          this.hazardView.snowballBurst(event.x, event.y);
          if (event.hit) this.explosion.shakeScreen(0.25);
          break;
        case 'logRumble':
          this.explosion.shakeScreen(0.06);
          break;
        case 'logBroken':
          this.hazardView.logBroken(event.x, event.y);
          if (event.hit) this.explosion.shakeScreen(0.2);
          break;
        case 'marbleBroken':
          if (event.hit === 'car') this.explosion.shakeScreen(0.2);
          break;
        case 'signalHit':
        case 'lowBridgeHit':
          this.explosion.shakeScreen(0.2);
          break;
        case 'jellyZapped':
          if (event.hit) this.explosion.shakeScreen(0.2);
          break;
        case 'vineCut':
          this.hazardView.vineCut(event.x, event.y);
          break;
        case 'icicleShatter':
          this.hazardView.icicleShatter(event.x, event.y);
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
        case 'wrecked': {
          const { run } = this.session;
          if (!run.finished) this.options.lives?.onLost(run.lives, run.boss?.healthLeft);
          this.notices.wreckCountdown(run.wreckSecondsLeft, run.finished ? Infinity : run.lives);
          const { x, y } = this.session.car.pose();
          this.explosion.blowUp(this.carView.pieces(), x, -y);
          break;
        }
        case 'livesGone':
          // This screen is about to be torn down, so let the frame finish first.
          queueMicrotask(() => this.options.lives?.onGone(this.session.run.boss?.healthLeft));
          break;
        case 'splashed':
          this.hazardView.splash(event.x, event.y, themeFor(level.id).splash);
          break;
        case 'lavaTouched':
          this.hazardView.lavaSplash(event.x, event.y);
          break;
        case 'pillarFell':
          this.hazardView.pillarFell(event.x, event.y);
          break;
        case 'respawned': {
          this.explosion.clear();
          const spawn = this.session.run.spawnPoint();
          this.camera.snapTo(spawn.x, spawn.y);
          break;
        }
      }
    }
  }

  /** At the robot's shoulder, so its face and its warnings still show. */
  private showMatch(id: string, match: 'strong' | 'weak'): void {
    const robot = this.session.run.robots.robots.find((r) => r.id === id);
    if (!robot) return;
    const { radius } = ROBOTS[robot.kind];
    this.matchView.hit(id, match, robot.x + radius + 0.3, middleOf(robot) + radius);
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
    if (!finish || this.cards.won) return;
    finish.onFinished();
    if (this.bossFall) this.bossFall.then(() => this.showBossWin());
    else this.cards.showLevelComplete(levelInfo(level.id), finish.next, () => finish.onContinue());
  }

  /** The boss is in bits. "Play again" starts the fight again for everyone in it. */
  private showBossWin(): void {
    const { onRestart, onGarage } = this.options;
    // Whoever is quick to leave is told about the prize first.
    this.cards.showBossWin(this.winners(), this.options.level.boss!.kind, (choice) => this.tellPrize(() => (choice === 'again' ? onRestart?.() : onGarage())));
    this.prizeTimer = setTimeout(() => this.tellPrize(), PRIZE_AFTER_MS);
  }

  /** The boss's prize, if this player has just won it for the first time, then `after`. */
  private tellPrize(after: () => void = () => {}): void {
    clearTimeout(this.prizeTimer);
    const prize = this.options.takeUntoldPrize?.() ?? null;
    if (!prize) return after();
    this.cards.showPrize(prizeFind(prize, this.options.colour), (choice) => (choice === 'fitNow' ? this.options.onFitNow?.(prize) : after()));
  }

  private winners(): Winner[] {
    const { name, colour, build } = this.options;
    return [{ name, colour, build }, ...this.friendsHere()];
  }

  /** The other players who are in this level too. */
  private friendsHere() {
    return friendsIn(this.options.level.id, this.options.together?.partners() ?? []);
  }

  /** Alone, robots only ever mean me. */
  private isMe(player: string | undefined): boolean {
    return player === undefined || !this.options.together || player === this.options.together.you;
  }

  private askRestart(): void {
    this.cards.askRestart({ friends: this.friendsHere().map((friend) => friend.name), boss: this.options.level.boss?.kind }, () => this.options.onRestart?.());
  }

  /** The server's answer to a chest: a part to celebrate, or nothing new. */
  private chestOpened({ chestId, found, unknown }: ChestOpened): void {
    if (unknown) {
      if (!this.options.level.chests.some((chest) => chest.id === chestId)) return; // It was a cache.
      // The game on the computer is older than this page. An empty chest would only be a puzzle.
      this.levelView.closeChest(chestId);
      this.notices.say('This chest is stuck! Stop the game on the computer, then start it again.', 6);
      return;
    }
    this.session.run.markChestOpen(chestId);
    this.levelView.openChest(chestId, false);
    if (found) this.cards.showFound(partFind(found, this.options.colour), () => this.options.onFitNow?.(found));
  }

  /** The same for a cache: a piece, ammunition, or the vehicle mended for someone with nothing to find in it. The answer can come late, and once is enough. */
  private cacheOpened({ cacheId, piece, ammo, repaired, unknown }: CacheOpened): void {
    const { caches } = this.options;
    if (unknown) {
      if (!this.options.level.caches.some((cache) => cache.id === cacheId)) return; // It was a chest.
      this.cacheView.close(cacheId);
      this.notices.say('This box is stuck! Stop the game on the computer, then start it again.', 6);
      return;
    }
    this.session.run.markCacheOpen(cacheId);
    this.cacheView.open(cacheId, false);
    if (repaired) {
      this.session.run.repair(cacheId);
      const blue = this.options.level.caches.some((cache) => cache.id === cacheId && cache.ammo);
      this.notices.say(blue ? 'Patched up a bit! Build a weapon to find ammo in these.' : 'All repaired!', 3);
    }
    if (ammo) this.foundAmmo(ammo);
    if (!piece || !caches) return;
    const weapon = weaponOf(piece);
    const pieces = caches.pieces();
    this.cards.showFound(pieceFind(piece, pieces), () => hasEveryPiece(pieces, weapon) && caches.onBuildNow(weapon));
  }

  /** There are six of these in a level, so it's only a word: nobody has to stop for it. */
  private foundAmmo(part: AmmoPartId): void {
    const weapon = weaponOfAmmo(part);
    const name = AMMO_PART_NAMES[part];
    const ready = this.options.caches?.canMakeCharge(weapon);
    this.notices.say(ready ? `${name}! Now you can make ${CHARGE_NAMES[weapon].toLowerCase()}!` : `${name}! Ammo for the ${PARTS[weapon].name.toLowerCase()}.`, 3, ammoPartUrl(part));
  }

  destroy(): void {
    this.fightNotes.stop();
    clearTimeout(this.prizeTimer);
    for (const stop of this.stopFinds) stop();
    this.explosion.clear();
    for (const stop of this.stopTogether) stop();
    this.sharedRobots?.destroy();
    this.friends?.destroy();
    this.dropout?.destroy();
    this.cards.close();
    const { app } = this.options;
    app.ticker.remove(this.tick);
    app.renderer.off('resize', this.resize);
    this.stopVisibility();
    this.controls.destroy();
    this.debug?.element.remove();
    this.notices.element.remove();
    this.levelCards?.element.remove();
    this.bossBar?.element.remove();
    this.healthPanel.element.remove();
    this.hitFlash.element.remove();
    app.stage.removeChild(this.backdrop.back, this.world, this.backdrop.front);
    this.backdrop.destroy();
    this.placeView?.destroy?.();
    this.bubble?.destroy();
    this.levelView.destroy();
    this.world.destroy({ children: true });
  }
}
