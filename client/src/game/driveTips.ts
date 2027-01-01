/**
 * The words said while driving: what just happened ("Checkpoint!"), and what
 * to do about something new ("Rolling logs! Hop over!"). Advice suits the
 * build being driven, and is given once in each drive.
 */
import type { GadgetEvent } from '../../../shared/sim/gadgets/index.ts';
import type { TwistEvent } from '../../../shared/sim/twists/index.ts';
import { twistWords } from './twistWords/index.ts';
import { wordFor } from './twistWords/wordFor.ts';
import { isHelicopter, isWalker, type Build } from '../../../shared/build.ts';
import { isGun, type PartId } from '../../../shared/parts.ts';
import type { LevelData } from '../../../shared/level/types.ts';
import type { BossAttack, BossKind } from '../../../shared/sim/boss/index.ts';
import type { ExploreEvent, ExploreRun } from '../../../shared/sim/exploreRun.ts';
import type { RobotAttack } from '../../../shared/sim/robots/index.ts';
import { type RobotGroup, GROUP_OF, matchAgainst } from '../../../shared/weaponStrengths.ts';
import { GROUP_WORDS } from '../ui/robotGroups.ts';
import { VINE } from '../../../shared/sim/vines.ts';

/** What to do about each of the boss's attacks, said the first time it warns of one. */
type BossTips = Partial<Record<BossAttack, { car: string; helicopter: string }>>;
const CLANKOSAURUS_TIPS: BossTips = {
  stomp: { car: 'Back away!', helicopter: 'Get off the ground!' },
  spit: { car: 'Move! Scrap is coming!', helicopter: 'Move! Scrap is coming!' },
  sweep: { car: 'Its tail! Back away!', helicopter: 'Its tail! Fly up!' },
  charge: { car: 'Hide in the dip!', helicopter: 'Fly over it!' },
  pounce: { car: 'It is jumping! Get out from under it!', helicopter: 'It is jumping! Fly clear!' },
  roar: { car: 'It is calling for help!', helicopter: 'It is calling for help!' },
};
const BIG_GRUDGE_TIPS: BossTips = {
  charge: { car: 'Hide in the pit!', helicopter: 'Fly over him!' },
  pounce: { car: 'He is jumping! Get out from under him!', helicopter: 'He is jumping! Fly clear!' },
  spit: { car: 'Move! Dirt is coming!', helicopter: 'Move! Dirt is coming!' },
  snap: { car: 'His jaw! Back away!', helicopter: 'His jaw! Fly up!' },
  flame: { car: 'Fire! Stay low!', helicopter: 'Fire! Get out from over him!' },
};
const BOSS_TIPS: Record<BossKind, BossTips> = { clankosaurus: CLANKOSAURUS_TIPS, 'big-grudge': BIG_GRUDGE_TIPS };

/** What to do about each new kind of robot, said the first time one nearby warns. */
const ROBOT_TIPS: Partial<Record<RobotAttack, { car: string; helicopter: string }>> = {
  clatter: { car: 'Chomp! Dodge it until it runs down!', helicopter: 'Chomp! Dodge it until it runs down!' },
  rivets: { car: 'Rivets! Dodge, then hit it as it reloads!', helicopter: 'Rivets! Dodge, then hit it as it reloads!' },
  zap: { car: 'Lightning! Get off the glowing ground!', helicopter: 'Lightning! Get out from under the cloud!' },
  beam: { car: 'A beam! Drive out from under it!', helicopter: 'A beam! Fly out from under it!' },
  erupt: { car: 'The ground is bubbling! Move!', helicopter: 'The ground is bubbling! Fly on!' },
};
/** A warning further off than this is somebody else's to dodge, metres. */
const ROBOT_NOTICE_M = 20;

/** Seconds between "Keep driving!" reminders while sinking. */
const SINK_WARNING_EVERY = 1.6;
/** How far down, from 0 to 1, a sinking car is before it's told. */
const SINK_WARNING_DEPTH = 0.25;
/** How far before the first platform's edge, in metres, it's time to say "Wait for a train". */
const TRAIN_NOTICE_M = 16;

/** How near a cache is worth a word, metres. */
const CACHE_NOTICE_M = 9;
const SAME_LEVEL_M = 1.5;

const CLOSE_WEAPONS = ['drill', 'saw', 'grab'];

/** The name of the level is on the screen this long (levelCards.ts), and a little over. */
const TITLE_CARD_SECONDS = 4.5;

export class DriveTips {
  /** What's been said, and won't be again. */
  private readonly told = new Set<string>();
  private readonly fitted: readonly PartId[];
  private readonly flies: boolean;
  private readonly walks: boolean;
  private readonly hops: boolean;
  /** Logs come from ahead: only the front wheel meets them. */
  private readonly monsterInFront: boolean;
  private time = 0;
  /** The first robots a weapon of this car's turned out to be weak against. */
  private weakAgainst: RobotGroup | null = null;
  private sinkWarnedAt = -Infinity;
  /** Set when the sand or the clouds swallow the car, so "Go!" doesn't talk over it. */
  private justSwallowed = false;

  constructor(
    build: Build,
    private readonly level: Pick<LevelData, 'id' | 'lava' | 'railways' | 'caches' | 'boss'>,
    private readonly run: Pick<ExploreRun, 'wrecked' | 'fences' | 'car' | 'isCacheOpen' | 'robots'>,
    private readonly say: (text: string, seconds?: number) => void,
    /** Whether a robot that names a player means the one with this screen. */
    private readonly isMe: (player: string | undefined) => boolean,
  ) {
    this.fitted = Object.values(build.parts);
    this.flies = isHelicopter(build);
    this.walks = isWalker(build);
    this.monsterInFront = build.parts.frontAxle === 'monster';
    this.hops = Boolean(build.springs.rearAxle || build.springs.frontAxle);
  }

  /** Call every frame with how far along the car is drawn, for advice about places. */
  update(x: number): void {
    this.askForWeapon();
    this.sayWeak();
    this.pointOutCache();
    // Coming to the first platform's edge: nobody has to drive over the gap.
    const line = this.level.railways?.[0];
    if (line && x > line.from[0] - TRAIN_NOTICE_M && x < line.from[0]) this.once('train', 'Wait for a train, then ride it!', 2.6);
  }

  private bossTip(attack: BossAttack): void {
    const tip = this.level.boss && BOSS_TIPS[this.level.boss.kind][attack];
    if (tip) this.once(`boss ${attack}`, tip[this.flies ? 'helicopter' : 'car'], 1.6);
  }

  /** The first warning of each new robot says how to dodge it. The second of a Stormpuff's, how to beat it. */
  private robotTip(id: string, attack: RobotAttack): void {
    const tip = ROBOT_TIPS[attack];
    const robot = this.run.robots.robots.find((r) => r.id === id);
    if (!tip || !robot || Math.abs(robot.x - this.run.car.pose().x) > ROBOT_NOTICE_M) return;
    if (attack === 'zap' && this.told.has('robot zap')) this.once('blow', this.cloudAdvice(), 2.4);
    this.once(`robot ${attack}`, tip[this.flies ? 'helicopter' : 'car'], 2.2);
  }

  /** Friends' hits are told here too: it's only for me if a weapon of mine is weak against that robot. */
  private weakTip(id: string): void {
    const kind = this.run.robots.robots.find((r) => r.id === id)?.kind;
    if (!kind || !this.fitted.some((part) => isGun(part) && matchAgainst(part, kind) === 'weak')) return;
    this.weakAgainst ??= GROUP_OF[kind];
  }

  /** Said once the level's title card is out of the way, however early the hit was. */
  private sayWeak(): void {
    if (!this.weakAgainst || this.time < TITLE_CARD_SECONDS) return;
    this.once('weak', `That weapon is weak against ${GROUP_WORDS[this.weakAgainst]}. Try another in the garage!`, 3);
  }

  private cloudAdvice(): string {
    if (this.fitted.includes('booster') || this.fitted.includes('twin')) return 'Boost past it to blow its cloud away!';
    return this.flies ? 'Fly past it fast to blow its cloud away!' : 'Keep shooting! Its cloud soaks up hits!';
  }

  /** Call every frame with how deep the car is in the sand, from 0 to 1. */
  sinking(depth: number, dt: number): void {
    this.time += dt;
    if (depth <= SINK_WARNING_DEPTH || this.time - this.sinkWarnedAt <= SINK_WARNING_EVERY) return;
    this.sinkWarnedAt = this.time;
    this.say('Sinking! Keep driving! ▶', 1.4);
  }

  note(event: ExploreEvent): void {
    switch (event.type) {
      case 'fightStarted':
        this.once('fence', 'Beat the robots to open the fence!', 2.6);
        break;
      case 'fenceOpened':
        this.say('The fence is down! Go!', 1.8);
        break;
      case 'checkpoint':
        this.say('Checkpoint!');
        break;
      case 'wreckingBallHit':
        this.once('ball', 'Bonk! Go when it swings away!', 2.2);
        break;
      case 'grabbed':
        if (event.what !== 'nothing') this.once('throw', 'Got it! Grab again to throw!', 2);
        break;
      case 'robotDestroyed':
        if (event.kind === 'snapjaw') this.say('The road is open!', 1.6);
        break;
      case 'robotHurt':
        if (event.match === 'weak') this.weakTip(event.id);
        break;
      case 'robotWarning':
        this.robotTip(event.id, event.attack);
        break;
      case 'robotAttacked':
        if ((event.attack === 'grab' || event.attack === 'beam') && this.isMe(event.player)) this.say('Wiggle free! ◀ ▶', 1.6);
        break;
      case 'snowballRumble':
        this.say('A giant snowball! Keep going!', 2);
        break;
      case 'logRumble':
        this.once('log', this.logAdvice(), 2.4);
        break;
      case 'marbleComing':
        this.once('marble', this.marbleAdvice(), 2.4);
        break;
      case 'marbleSwitched':
        this.once('switch', event.way === 1 ? 'Now the marbles roll at the robots!' : 'Now the marbles roll at you!', 2.2);
        break;
      case 'signalFlashing':
        this.once('signal', this.shoots() ? 'A signal! Shoot it or hold back!' : 'A signal! Hold back!', 2.6);
        break;
      case 'lowBridgeAhead':
        this.once('bridge', this.flies ? 'Low bridge! Fly lower!' : 'Low bridge! Get down off the boxes!', 2.6);
        break;
      case 'jetCaught':
        this.once('bubbles', 'Bubbles lift you up!', 2);
        break;
      case 'rideAhead':
        this.say('Stop in the bubbles to reach the ship!', 2.6);
        break;
      case 'jellyWarning':
        this.once('jellyfish', 'Keep away from glowing jellyfish!', 2.4);
        break;
      case 'vineCut':
        this.say(`Tasty fruit! +${VINE.heals} health`, 1.4);
        break;
      case 'meteorWarning':
        this.once('meteor', this.level.lava ? 'Lava bombs! Watch for the glowing marks!' : 'Meteors! Watch for the shadows!', 2);
        break;
      case 'lavaRising':
        // Each valley's lava is a new surprise.
        this.once(`lava ${event.id}`, 'The lava is rising! Keep moving!', 1.8);
        break;
      case 'pickupTaken':
        if (!this.run.wrecked) this.say('+25 health', 1);
        break;
      case 'twist':
      case 'gadget':
        this.wordTip(event);
        break;
      case 'bossWarning':
        this.bossTip(event.attack);
        break;
      case 'sunk':
        this.swallowed('The sand swallowed you! Back to the flag.');
        break;
      case 'fell':
        this.swallowed('Into the clouds! Back to the flag.');
        break;
      case 'splashed':
        this.swallowed(twistWords(this.level.id).splashed?.tip?.car ?? 'Splash! Back to the flag.');
        break;
      case 'dropped':
        this.swallowed('Mind the gap! Back to the flag.');
        break;
      case 'lavaTouched':
        this.swallowed('Hot, hot, hot! Back to the flag.');
        break;
      case 'respawned':
        if (!this.justSwallowed) this.say('Go!', 0.8);
        this.justSwallowed = false;
        break;
    }
  }

  /** What a twist or a gadget says, in words that suit this vehicle. */
  private wordTip(event: TwistEvent | GadgetEvent): void {
    const word = wordFor(event, this.level.id);
    if (word?.putBack) this.swallowed(word.putBack);
    const tip = word?.tip;
    if (!tip) return;
    const words = (this.flies ? tip.helicopter : this.walks ? tip.walker : undefined) ?? tip.car;
    this.once(`${event.type} ${event.what}`, words, tip.seconds ?? 2.4);
  }

  private once(what: string, words: string, seconds: number): void {
    if (this.told.has(what)) return;
    this.told.add(what);
    this.say(words, seconds);
  }

  private swallowed(words: string): void {
    this.justSwallowed = true;
    this.say(words, 2);
  }

  private shoots(): boolean {
    return this.fitted.some(isGun);
  }

  /** At a shut fence with nothing to fight with: say what's missing. */
  private askForWeapon(): void {
    if (this.told.has('weapon') || this.fitted.some((part) => isGun(part) || CLOSE_WEAPONS.includes(part))) return;
    const { x, y } = this.run.car.pose();
    if (this.run.fences.holdingUp(x, y)) this.once('weapon', 'You need a weapon! Fit one in the garage.', 4);
  }

  /** The purple ones are off the road on purpose. Seeing one is half the fun, but turning round for it takes telling. */
  private pointOutCache(): void {
    for (const { id, x, y, ammo } of this.level.caches) {
      if (ammo || this.told.has(`cache ${id}`) || this.run.isCacheOpen(id)) continue;
      const me = this.run.car.pose();
      const up = y - me.y;
      // Level with it, they've found their own way.
      if (Math.abs(me.x - x) > CACHE_NOTICE_M || Math.abs(up) > CACHE_NOTICE_M || Math.abs(up) < SAME_LEVEL_M) continue;
      this.once(`cache ${id}`, up > 0 ? 'A secret box! Drive past, then turn round!' : 'A secret box! Look down below!', 3);
    }
  }

  private logAdvice(): string {
    if (this.fitted.includes('saw')) return 'Rolling logs! Saw through them!';
    if (this.monsterInFront) return 'Rolling logs! Drive right over them!';
    if (this.flies) return 'Rolling logs! Shoot them or fly over!';
    return this.hops ? 'Rolling logs! Shoot them or hop over!' : 'Rolling logs! Shoot them!';
  }

  private marbleAdvice(): string {
    if (this.flies) return this.shoots() ? 'Marbles! Fly over or shoot them back!' : 'Marbles! Fly over them!';
    if (this.hops) return this.shoots() ? 'Marbles! Hop them or shoot them back!' : 'Marbles! Hop over them!';
    return this.shoots() ? 'Marbles! Shoot them back!' : 'Marbles! Get out of the way!';
  }
}
