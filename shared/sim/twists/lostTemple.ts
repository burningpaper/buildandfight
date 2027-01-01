/**
 * What's special about driving in Lost Temple: giant boulders that chase you
 * along the temple's passages, and spike pits to jump.
 *
 * The rules that keep a boulder fair:
 *
 * - It always warns first. It rumbles on its ledge as you come, and only
 *   lands once you're past it, with a head start.
 * - It goes a little slower than you were going, so whoever keeps going gets
 *   away, on wheels, on legs or in the air. Whoever can't may hide in a dip:
 *   it goes by overhead, on its rails.
 * - Getting caught is one hit and a shove forwards, and then it's in pieces.
 *
 * Playing together, it has to be in the same place on every screen. The
 * device whose car sets it off decides when it lands and how fast it goes, to
 * suit the last and the slowest of the group, and says so to the others
 * (`says`); from then on the shared clock does the rest. If two set it off at
 * once, everybody goes by the earlier one. Only its own device decides that a
 * car was hit, and says that too: then it's in pieces for everybody.
 */
import type { LevelChase, LevelSpikePit } from '../../level/types.ts';
import { distanceToCar } from '../hazards.ts';
import type { Prey } from '../robots/index.ts';
import { BOULDER, boulderAt, endsAt, launchFor, readyAgain, type BoulderNow, type BoulderPhase, type Launch } from './boulder.ts';
import type { MakeTwist, Twist, TwistContext } from './twist.ts';

const CAUGHT = { damage: 25, shove: 7, shoveUp: 4 } as const;
/** Anyone this far behind whoever sets it off is in the group, metres, if they're on the move. */
const GROUP_M = 32;
const ON_THE_MOVE = 2;
/** A car can't have driven this far in one step: it was put there. */
const JUMPED_M = 3;
/** A boulder with its middle this far past mine is ahead of me. */
const AHEAD_M = 1;
/** Running into the back of it: a nudge, every so often. */
const BUMP = { shove: 4, everySeconds: 0.5 } as const;
/** Its lumps stick out, but only its middle counts. */
const KIND_M = 0.15;

/** The spikes' tips are this far under the rim, for the middle of a car... */
const SPIKES_DOWN_M = 1.7;
/**
 * ...and one that hangs across the pit for this long has fallen in too: its
 * middle is this far under the rim, or it has stopped this close over it, with
 * its wheels in the air.
 */
const HANGING = { down: 0.25, over: 0.7, stopped: 0.5, seconds: 0.8 } as const;

/** Your warning that there's a pit, or a dip to hide in, metres before it. */
const WARN_M = 15;
/** The rolling is heard this often. */
const ROAR_SECONDS = 0.35;
/** A boulder further off than this is somebody else's: my screen needn't shake for it. */
const NEAR_M = 45;

/** The numbers one chase is said in. */
const SAID = 5;

/** What each phase is called, when it begins. */
const NEWS: Partial<Record<BoulderPhase, string>> = { rumbling: 'rumble', rolling: 'landed', sinking: 'pit', gone: 'smashed' };

export interface Boulder {
  chase: LevelChase;
  launch: Launch | null;
  now: BoulderNow;
}

export class TempleTwist implements Twist {
  readonly boulders: Boulder[];
  private readonly pits: readonly LevelSpikePit[];
  /** Where my car was a step ago, or null if it has just been put somewhere. */
  private lastX: number | null = null;
  private bumpRest = 0;
  private hanging = 0;
  private roarIn = 0;
  /** The shared clock, for drawing. */
  time = 0;

  constructor(temple: { chases: LevelChase[]; pits: LevelSpikePit[] }) {
    this.boulders = temple.chases.map((chase) => ({ chase, launch: null, now: boulderAt(chase, null, 0) }));
    this.pits = temple.pits;
  }

  after(ctx: TwistContext): void {
    this.time = ctx.time;
    this.bumpRest -= ctx.dt;
    this.roarIn -= ctx.dt;
    for (const other of ctx.others) this.hear(other.twist ?? []);
    for (const boulder of this.boulders) {
      if (this.crosses(boulder.chase.trigger, ctx.me) && readyAgain(boulder.chase, boulder.launch, ctx.time)) boulder.launch = setOff(boulder.chase, ctx);
      this.roll(boulder, ctx);
      if (boulder.now.phase === 'rolling') this.meet(boulder, ctx);
    }
    for (const { from, y } of this.pits) if (this.crosses(from - WARN_M, ctx.me)) ctx.tell('pitAhead', from, y);
    this.fallIn(ctx);
    this.lastX = ctx.me.x;
  }

  reset(): void {
    this.lastX = null;
    this.hanging = 0;
  }

  /** What's known of each boulder that has been set off. Old news does no harm: it's over. */
  says(): number[] {
    return this.boulders.flatMap(({ launch }, i) => (launch ? [i, launch.start, launch.rumble, launch.pace, launch.broke] : []));
  }

  private hear(said: readonly number[]): void {
    for (let i = 0; i + SAID <= said.length; i += SAID) {
      const [which, start, rumble, pace, broke] = said.slice(i, i + SAID) as [number, number, number, number, number];
      const boulder = this.boulders[which];
      if (boulder) this.agree(boulder, { start, rumble, pace, broke });
    }
  }

  private agree(boulder: Boulder, theirs: Launch): void {
    const { chase, launch: mine } = boulder;
    const over = (launch: Launch) => this.time >= endsAt(chase, launch);
    if (mine?.start === theirs.start) {
      if (!mine.broke) mine.broke = theirs.broke;
    } else if (!over(theirs) && (!mine || over(mine) || theirs.start < mine.start)) {
      // If two of us set it off at once, the earlier one counts.
      boulder.launch = theirs;
    }
  }

  private crosses(x: number, me: Prey): boolean {
    return this.lastX !== null && me.alive() && this.lastX < x && me.x >= x && me.x - this.lastX < JUMPED_M;
  }

  /** Moves it to where the clock says, and tells of whatever has just begun. */
  private roll(boulder: Boulder, ctx: TwistContext): void {
    const { chase, now: before } = boulder;
    const tell = (what: string, x: number, y: number) => {
      if (Math.abs(x - ctx.me.x) < NEAR_M) ctx.tell(what, x, y, chase.id);
    };
    const now = boulderAt(chase, boulder.launch, ctx.time);
    boulder.now = now;
    const news = NEWS[now.phase];
    // Gone down the pit isn't smashed.
    if (news && now.phase !== before.phase && before.phase !== 'sinking') tell(news, now.x, now.y);
    if (now.phase !== 'rolling') return;
    for (const gate of chase.gates) if (before.x + BOULDER.radius < gate && now.x + BOULDER.radius >= gate) tell('gate', gate, now.y);
    for (const dip of chase.dips) if (this.crosses(dip.from - WARN_M, ctx.me)) tell('dip', dip.from, now.y);
    if (this.roarIn > 0) return;
    this.roarIn = ROAR_SECONDS;
    tell('rolling', now.x, now.y);
  }

  private meet(boulder: Boulder, { me, time, tell }: TwistContext): void {
    const launch = boulder.launch!;
    const { x, y } = boulder.now;
    if (!me.alive() || distanceToCar(x, y, me) > BOULDER.radius - KIND_M) return;
    if (x > me.x + AHEAD_M) return this.bump(me);
    if (time < launch.start + launch.rumble + BOULDER.grace) return;
    launch.broke = time;
    boulder.now = { ...boulder.now, phase: 'gone' };
    tell('caught', x, y, boulder.chase.id);
    me.hurt({ amount: CAUGHT.damage, from: { x, y }, shieldBlocks: false });
    me.shove(CAUGHT.shove, CAUGHT.shoveUp);
  }

  /** It's ahead of me, so it does no harm: only a nudge back. */
  private bump(me: Prey): void {
    if (this.bumpRest > 0) return;
    this.bumpRest = BUMP.everySeconds;
    me.shove(-BUMP.shove, 0);
  }

  private fallIn({ me, dt, tell, putBack }: TwistContext): void {
    const pit = me.alive() ? this.pits.find(({ from, to }) => me.x > from && me.x < to) : undefined;
    const under = pit ? pit.y - me.y : -Infinity;
    const stopped = Math.abs(me.vx) < HANGING.stopped;
    this.hanging = under > (stopped ? -HANGING.over : HANGING.down) ? this.hanging + dt : 0;
    if (under < SPIKES_DOWN_M && this.hanging < HANGING.seconds) return;
    this.hanging = 0;
    tell('spikes', me.x, me.y);
    putBack();
  }
}

/** Late enough, and slowly enough, for the last and the slowest of whoever is driving along together. */
function setOff(chase: LevelChase, { me, others, time }: TwistContext): Launch {
  const group = others.filter((other) => other.alive() && other.x < me.x && other.x > me.x - GROUP_M && other.vx > ON_THE_MOVE);
  const last = Math.min(me.x, ...group.map(({ x }) => x));
  const slowest = Math.min(...[me, ...group].map(({ vx }) => vx));
  return launchFor(chase, time, last, slowest);
}

export const lostTempleTwist: MakeTwist = (_world, level) => {
  if (!level.temple) throw new Error(`${level.id} has no temple in it`);
  return new TempleTwist(level.temple);
};
