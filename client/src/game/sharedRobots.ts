/**
 * One set of robots on every screen (Stages 18 and 98).
 *
 * The server names one device in the level the "runner". Its squad fights
 * every car; this class tells the other devices how the robots are, ten times
 * a second, and what they did. On those the squad only follows:
 * robots ease to where they're said to be, and its hits go to the runner.
 *
 * Each device flies the bullets and rockets itself and decides whether its
 * own car is hit, so what you dodged on your screen stays dodged.
 *
 * If the runner goes away, the server names another device, which carries
 * on from the last it heard. If the connection itself is lost, a follower
 * that hears nothing for a few seconds runs the robots alone until it does.
 *
 * In the arena, the boss is shared the same way, by the same device.
 */
import type { LevelId } from '../../../shared/level/levels.ts';
import type { ProfileId } from '../../../shared/profile.ts';
import type { MoveState } from '../../../shared/protocol.ts';
import type { Blow, RobotCopy, RobotHit, RobotNews, RobotsUpdate } from '../../../shared/robotMessages.ts';
import { ANTI_AIR, FLYING_ABOVE_M, isRushing, type Claim, type Prey, type Robot, type RobotEvent } from '../../../shared/sim/robots/index.ts';
import type { BossEvent, BossState } from '../../../shared/sim/boss/index.ts';
import type { ExploreEvent, ExploreRun } from '../../../shared/sim/exploreRun.ts';

const ROBOTS_EVERY_S = 0.1;
const NEWS_EVERY_S = 0.05;
/** With no word from another car for this long, the robots forget it (its iPad is asleep). */
const PARTNER_SILENT_S = 3;
/** With no word from the runner for this long, a follower runs the robots itself. */
const RUNNER_SILENT_S = 4;
/** Coming into a level, how long to listen before saying how its robots are. */
const ARRIVING_S = 0.4;
/** Another car is drawn on from its last word by at most this long. */
const MOST_AHEAD_S = 0.2;

/** What sharing needs from the room (a RoomClient fits). */
export interface RobotLink {
  /** Who runs this level's robots, as the server last said. */
  runnerOf(level: LevelId): ProfileId | null;
  /** Everything the runner has said about this level's robots so far. */
  robotsHeard(): RobotCopy[];
  /** The last it said about the arena's boss. */
  bossHeard(): BossState | null;
  sendRobots(update: RobotsUpdate): void;
  sendRobotNews(news: RobotNews): void;
  sendRobotHit(hit: RobotHit): void;
  onMove(listener: (from: ProfileId, state: MoveState) => void): () => void;
  onRobots(listener: (update: RobotsUpdate, full: boolean) => void): () => void;
  onRobotNews(listener: (news: RobotNews) => void): () => void;
  onRobotHit(listener: (hit: RobotHit) => void): () => void;
}

const NEWS_EVENTS: ReadonlySet<string> = new Set<(RobotEvent | BossEvent)['type']>([
  'robotWoke', 'robotWarning', 'robotAttacked', 'robotHurt', 'robotTricked', 'robotBlocked',
  'robotStunned', 'robotLetGo', 'robotDestroyed', 'pickupTaken', 'rocketExploded',
  'bossWarning', 'bossLanded', 'bossStomped', 'bossSpat', 'bossSwept', 'bossSnapped', 'bossFlamed', 'bossCrashed',
  'bossRoared', 'bossHurt', 'shieldBroke', 'shieldClosed', 'bossDefeated',
]);

/** Worth telling the other devices. They see rockets burst and scrap land by themselves, unless a rocket was shot down. */
function isNews(event: ExploreEvent): event is RobotEvent | BossEvent {
  return NEWS_EVENTS.has(event.type) && (event.type !== 'rocketExploded' || event.shotDown);
}

const round = (n: number) => Math.round(n * 1000) / 1000;

/** Every device knows these from the level, so they aren't sent. */
const FROM_THE_LEVEL: ReadonlySet<string> = new Set<keyof Robot>(['kind', 'homeX', 'homeY', 'homeWay']);

function copyOf(robot: Robot): RobotCopy {
  const fields = Object.entries(robot).filter(([name]) => !FROM_THE_LEVEL.has(name));
  return Object.fromEntries(fields.map(([name, v]) => [name, typeof v === 'number' ? round(v) : v])) as unknown as RobotCopy;
}

const roundedBoss = (state: BossState): BossState =>
  JSON.parse(JSON.stringify(state, (_name, v: unknown) => (typeof v === 'number' ? round(v) : v))) as BossState;

/** Another player in this level, as they last said they were, and how long ago in seconds. */
interface Partner {
  id: ProfileId;
  state: MoveState;
  age: number;
}

export class SharedRobots {
  private readonly stops: (() => void)[];
  private readonly partners = new Map<ProfileId, Partner>();
  private runnerSilence = 0;
  /** Null until the first look at who runs the robots. */
  private running: boolean | null = null;
  /** Each robot as last sent, so only changes go out. */
  private readonly sent = new Map<string, string>();
  private bossSent = '';
  private readonly shotsSent = new WeakSet<object>();
  private news: Omit<RobotNews, 'level'> = { events: [], bullets: [], rockets: [], blows: [] };
  /** Damage this car did as a follower since it was last sent; a drill does a little every step. */
  private readonly drilled = new Map<string, number>();
  private robotsTimer = 0;
  private newsTimer = 0;

  constructor(
    private readonly link: RobotLink,
    private readonly run: ExploreRun,
    private readonly level: LevelId,
    private readonly me: ProfileId,
    /** Shows what happened, as for events of the run itself. */
    private readonly show: (events: ExploreEvent[]) => void,
  ) {
    run.robots.rocketName = `rocket-${me}`;
    this.stops = [
      link.onMove((from, state) => this.partnerMoved(from, state)),
      link.onRobots((update, full) => this.hearRobots(update, full)),
      link.onRobotNews((news) => this.hearNews(news)),
      link.onRobotHit((hit) => this.hearHit(hit)),
    ];
  }

  destroy(): void {
    for (const stop of this.stops) stop();
    this.run.partners = [];
  }

  /** Just before each physics step: who's in the level, and who runs the robots. */
  beforeStep(dt: number): void {
    this.runnerSilence += dt;
    const partners = [...this.partners.values()];
    for (const partner of partners) partner.age += dt;
    this.chooseRole();
    this.run.partners = partners.filter(({ age }) => age < PARTNER_SILENT_S).map((partner) => this.partnerPrey(partner));
  }

  /** Just after it: note what happened, and tell the other devices when it's time. */
  afterStep(dt: number, events: readonly ExploreEvent[]): void {
    const { robots, boss } = this.run;
    this.newsTimer += dt;
    if (!this.running) {
      this.tellHits([...robots.claims.splice(0), ...(boss?.claims.splice(0) ?? [])]);
      return;
    }
    this.news.events.push(...events.filter(isNews));
    this.collectShots(robots.bullets, this.news.bullets);
    this.collectShots(robots.rockets, this.news.rockets);
    if (this.newsTimer >= NEWS_EVERY_S) this.sendNews();
    this.robotsTimer += dt;
    if (this.robotsTimer >= ROBOTS_EVERY_S) this.sendRobots();
  }

  // ---------------------------------------------------------------- who runs them

  private chooseRole(): void {
    const runner = this.link.runnerOf(this.level);
    const mine = runner === null || runner === this.me || this.runnerSilence > RUNNER_SILENT_S;
    if (mine === this.running) return;
    if (mine) this.takeOver();
    else this.follow();
    this.running = mine;
  }

  private takeOver(): void {
    const justArrived = this.running === null;
    this.run.robots.lead();
    this.run.boss?.lead();
    // Say everything afresh: the server may still hold robots from an earlier go at this level.
    this.sayEverythingAgain();
    // Just arrived, wait a moment: how the robots were left may still be on its way.
    this.robotsTimer = justArrived ? -ARRIVING_S : ROBOTS_EVERY_S;
    // Shots already in the air were fired by the last runner, and are on every screen.
    for (const shot of [...this.run.robots.bullets, ...this.run.robots.rockets]) this.shotsSent.add(shot);
    this.news = { events: [], bullets: [], rockets: [], blows: [] };
  }

  private follow(): void {
    this.runnerSilence = 0;
    this.run.robots.follow(this.link.robotsHeard());
    this.run.boss?.follow(this.link.bossHeard());
  }

  private sayEverythingAgain(): void {
    this.sent.clear();
    this.bossSent = '';
  }

  // ---------------------------------------------------------------- telling

  private collectShots<T extends object>(flying: readonly T[], out: T[]): void {
    for (const shot of flying) {
      if (this.shotsSent.has(shot)) continue;
      this.shotsSent.add(shot);
      out.push({ ...shot });
    }
  }

  private sendNews(): void {
    this.newsTimer = 0;
    const { events, bullets, rockets, blows } = this.news;
    if (events.length + bullets.length + rockets.length + blows.length === 0) return;
    this.link.sendRobotNews({ level: this.level, ...this.news });
    this.news = { events: [], bullets: [], rockets: [], blows: [] };
  }

  /** Shells and flashes go at once; the drill's many small bites, and hits on the boss, go together. */
  private tellHits(hits: readonly Claim[]): void {
    for (const hit of hits) {
      if (hit.shell || hit.flash) this.link.sendRobotHit({ level: this.level, ...hit });
      else this.drilled.set(hit.id, (this.drilled.get(hit.id) ?? 0) + hit.damage);
    }
    if (this.newsTimer < NEWS_EVERY_S) return;
    this.newsTimer = 0;
    for (const [id, damage] of this.drilled) this.link.sendRobotHit({ level: this.level, id, damage, shell: null });
    this.drilled.clear();
  }

  /** Sent even when nothing changed: it's how the server knows this device is awake. */
  private sendRobots(): void {
    this.robotsTimer = 0;
    const changed: RobotCopy[] = [];
    for (const robot of this.run.robots.robots) {
      const copy = copyOf(robot);
      const text = JSON.stringify(copy);
      if (this.sent.get(robot.id) === text) continue;
      this.sent.set(robot.id, text);
      changed.push(copy);
    }
    const boss = this.changedBoss();
    this.link.sendRobots({ level: this.level, robots: changed, pickups: [...this.run.robots.pickups], ...(boss && { boss }), sentAt: Date.now() });
  }

  private changedBoss(): BossState | null {
    if (!this.run.boss) return null;
    const state = roundedBoss(this.run.boss.state);
    const text = JSON.stringify(state);
    if (text === this.bossSent) return null;
    this.bossSent = text;
    return state;
  }

  // ---------------------------------------------------------------- hearing

  private hearRobots(update: RobotsUpdate, full: boolean): void {
    if (update.level !== this.level) return;
    if (!full) this.runnerSilence = 0;
    // A full copy also comes just before being named runner: carry on from it.
    if (this.running && !full) return;
    this.run.robots.hear(update.robots, update.pickups);
    if (update.boss) this.run.boss?.hear(update.boss);
    // It may be older than what I last said (a reconnect), so say everything again.
    if (this.running) this.sayEverythingAgain();
  }

  private hearNews(news: RobotNews): void {
    if (news.level !== this.level || this.running) return;
    const { robots } = this.run;
    robots.bullets.push(...news.bullets);
    robots.rockets.push(...news.rockets);
    for (const event of news.events) if (event.type === 'bossSpat') this.run.boss?.addLumps(event.lumps);
    // A rocket shot down here is already gone, and has already burst.
    const fresh = news.events.filter((e) => e.type !== 'rocketExploded' || robots.dropRocket(e.id));
    this.show(fresh);
    for (const { to, blow } of news.blows) if (to === this.me) this.show(this.run.takeBlow(blow));
  }

  private hearHit(hit: RobotHit): void {
    if (hit.level !== this.level || !this.running) return;
    const events = hit.flash ? (this.run.robots.dazzle(hit.id) ?? []) : this.run.takeHit(hit.id, hit.damage, hit.shell ?? undefined, hit.weapon && { weapon: hit.weapon, ...(hit.trick ? { trick: true } : {}) });
    this.news.events.push(...events.filter(isNews));
    this.show(events);
  }

  // ---------------------------------------------------------------- the other cars

  private partnerMoved(from: ProfileId, state: MoveState): void {
    if (state.place !== 'level' || state.level !== this.level) {
      this.partners.delete(from);
      return;
    }
    const before = this.partners.get(from);
    this.partners.set(from, { id: from, state, age: 0 });
    if (before && state.respawns > before.state.respawns && this.running) this.run.partnerCameBack(from, state);
  }

  /** Another car as the robots see it. What they do to it is sent, and carried out over there. */
  private partnerPrey({ id, state, age }: Partner): Prey {
    const ahead = Math.min(age, MOST_AHEAD_S);
    const blow = (b: Blow) => this.news.blows.push({ to: id, blow: b });
    return {
      id,
      remote: true,
      x: state.x + state.vx * ahead,
      y: state.y,
      vx: state.vx,
      steer: state.steer,
      ...(state.roll !== undefined && state.roll < 0 ? { down: -1 as const } : {}),
      flying: state.height > FLYING_ABOVE_M,
      rushing: isRushing(state.boosting, state.height > FLYING_ABOVE_M, state.vx),
      flyingHigh: state.height > ANTI_AIR.highM,
      alive: () => !state.wrecked,
      ...(state.twist ? { twist: state.twist } : {}),
      drillBox: state.drillBox,
      saw: state.saw === true,
      magnet: state.magnet === true,
      monsterFront: state.monsterFront === true,
      monsterBack: state.monsterBack === true,
      hurt: (attack) => blow({ kind: 'hurt', attack }),
      heal: (amount) => blow({ kind: 'heal', amount }),
      shove: (vx, vy) => blow({ kind: 'shove', vx, vy }),
      // Its own device holds it: a held robot's copy says who it has.
      hold: () => {},
    };
  }
}
