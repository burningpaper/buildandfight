/** The shape of a level, as data: every level is built from these. Metres, x right, y up. */
import type { BossKind } from '../sim/boss/spec.ts';
import type { PrizeId } from '../parts.ts';
import type { Surface } from '../sim/physicsWorld.ts';
import type { RobotPlacement } from '../sim/robots/index.ts';
import type { GroundPoint } from './features.ts';
import type { LevelId } from './levels.ts';
import type { LevelPirates } from './sections/ships.ts';
import type { LevelFunfair } from './sections/funfair.ts';
import type { LevelFactory } from './sections/factory.ts';
import type { LevelManor } from './sections/manor.ts';
import type { LevelPixels } from './sections/pixels.ts';
import type { LevelMine } from './sections/mine.ts';
import type { LevelTower } from './tower.ts';

export interface LevelChain {
  id: string;
  points: GroundPoint[];
  loop?: boolean;
  /** Sand slows wheels and grips less (LEVELS.md §4). Ordinary ground when left out. */
  surface?: Surface;
  /** Holds vehicles up from above only, left to right, so a lift can carry them up through it (Skyscraper Site). */
  oneWay?: boolean;
}

export interface LevelStroke {
  points: GroundPoint[];
  /** Grass and rock in Green Hills; sand, sinking sand and rock in the desert; snow and ice on Frozen Peak. */
  style: 'grass' | 'rock' | 'sand' | 'sinking' | 'snow' | 'ice';
}

export interface LevelRock {
  id: string;
  /** Convex pieces; smashing the rock removes them all. */
  parts: GroundPoint[][];
  health: number;
}

export interface LevelMarker {
  id: string;
  x: number;
  y: number;
}

/** A chest and the part inside it. Chest ids are unique across every level. */
export interface LevelChest extends LevelMarker {
  part: PrizeId;
  /** It floats in the sky (Cloud Islands) instead of standing on the ground. */
  sky?: boolean;
}

/** A purple chest, or a blue one. Its id, too, is unique across every level. The server decides what's in it when it's opened. */
export interface LevelCache extends LevelMarker {
  /** A blue one: it only ever holds ammunition. */
  ammo?: true;
}

/**
 * A ledge beside the road, for a cache to stand on. It runs from its far end
 * down to its foot on the road, against the way the road goes: whoever drives
 * on passes in front of it, and whoever turns round drives up it (sim/ledges.ts).
 */
export interface LevelLedge {
  id: string;
  /** Its top, left to right. */
  points: GroundPoint[];
  /** The end that meets the road. */
  foot: 'left' | 'right';
}

/**
 * A giant snowball (Frozen Peak). When a car passes `trigger` it rumbles at
 * `from`, then rolls down after the car until it bursts at `to`.
 */
export interface LevelSnowball {
  id: string;
  trigger: number;
  from: number;
  to: number;
}

/**
 * A log that rolls downhill at you (Whispering Woods). When a car passes
 * `trigger` it rumbles at `from`, then rolls to `to`, whichever way that is,
 * and falls to bits there.
 */
export interface LevelLog {
  id: string;
  trigger: number;
  from: number;
  to: number;
  /** Seconds it waits after the trigger, so that several can come one after another. */
  wait?: number;
}

/**
 * A giant toy that is part of the road (Giant's Playroom). The road itself is
 * made of chains, like everywhere else; this says what to draw there, and its
 * edges match them.
 */
export type LevelToy =
  /** A ramp. `from` to `to` is the line along its top, where wheels go. Its rubber is at the right-hand end. */
  | { kind: 'pencil'; from: GroundPoint; to: GroundPoint }
  /** One book lying flat, its pages showing at the right. Stacks are several of these. */
  | { kind: 'book'; left: number; right: number; bottom: number; top: number }
  | { kind: 'block'; left: number; bottom: number; size: number; letter: string };

/**
 * An orange track overhead that marbles come down (Giant's Playroom). While a
 * car is between `trigger` and `until`, one sets off every `every` seconds.
 */
export interface LevelMarbleRun {
  id: string;
  /** The middle line of the track, from where marbles come into view to its open end. */
  track: GroundPoint[];
  trigger: number;
  until: number;
  every: number;
  /** A marble rolling left breaks here... */
  leftEnd: number;
  /** ...and one rolling right, sent back or switched, breaks here. */
  rightEnd: number;
  /** A switch to shoot or bump, that changes which way the next marbles roll. */
  switch?: { x: number; y: number };
}

/** A rope bridge from bank to bank (Whispering Woods). */
export interface LevelBridge {
  id: string;
  from: GroundPoint;
  to: GroundPoint;
}

/** Deep water from `from` to `to`, its surface at `y`. Fall in and you're back at the last flag. */
export interface LevelWater {
  id: string;
  from: number;
  to: number;
  y: number;
}

/** An icicle hanging with its root at (x, y), under an overhang. */
export interface LevelIcicle {
  id: string;
  x: number;
  y: number;
}

/**
 * A spot where meteors land (Moon Base). Each time a car comes near, a shadow
 * grows on the ground at `x`, and then the meteor falls on it. Dino Volcano's
 * lava bombs are the same thing, thrown out of the volcano in an arc.
 */
export interface LevelMeteor {
  id: string;
  x: number;
  lavaBomb?: boolean;
}

/**
 * A stone pillar standing in a lava valley (Dino Volcano). `top` is its cap,
 * left to right; its sides go straight down from both ends. One that crumbles
 * cracks when a car lands on it, falls, and grows back.
 */
export interface LevelPillar {
  id: string;
  top: GroundPoint[];
  crumbles: boolean;
}

/**
 * Lava lying in a valley from `from` to `to` (Dino Volcano). It waits at
 * `low` until a car comes in, then rises, never past `high`, which is below
 * every flag.
 */
export interface LevelLava {
  id: string;
  from: number;
  to: number;
  low: number;
  high: number;
}

/** A fight that holds the road: an energy fence at (x, y) that opens once every one of `robots` is beaten. */
export interface LevelFight extends LevelMarker {
  robots: string[];
  /** The flag before the fight. It doesn't stop the pack, which chases on back as far as the road goes (robots/road.ts). */
  back: number;
}

/** A loop the loop (Funfair Frenzy, sim/loop.ts): a circle standing on flat road at (x, y), its lowest point. Nothing in it is solid. */
export interface LevelLoop extends LevelMarker {
  radius: number;
  /** The share of a vehicle's top speed that gets it round; the usual when left out. */
  need?: number;
}

/** What turns a vehicle upside down, or back again. `x` is its middle, `y` the floor or ceiling it lies on. */
export interface LevelGravityPad extends LevelMarker {
  width: number;
  on: 'floor' | 'ceiling';
  /** Lit for a while, then dark for a while, by the shared clock: dark, you drive straight over it. Always lit without one. */
  beat?: { lit: number; dark: number; start: number };
}

/** A stretch where gravity pads work (The Mothership, sim/upsideDown.ts). Past either end, down is always down. */
export interface LevelUpsideDown {
  id: string;
  from: number;
  to: number;
  pads: LevelGravityPad[];
}

/**
 * A gust of wind (Cloud Islands) that carries a car along its path, left to
 * right. Each point is where the middle of the car goes.
 */
export interface LevelGust {
  id: string;
  path: GroundPoint[];
  /** Blows for `blow` seconds, then rests for `rest`. A gust without this never stops. */
  puffs?: { blow: number; rest: number };
}

/** How a platform, or something hanging over the road, moves. Where it is depends only on the time (movers.ts). */
export type LevelMotion =
  /** Along a straight line at a steady speed (m/s), and round to the start again: a train, from tunnel to tunnel. `start` is how far along it is at the beginning, metres. */
  | { kind: 'loop'; from: GroundPoint; to: GroundPoint; speed: number; start?: number }
  /** From stop to stop and back again, waiting `wait` seconds at each and taking `travel` seconds between them: a lift, a crane. */
  | { kind: 'shuttle'; stops: readonly GroundPoint[]; travel: number; wait: number; start?: number }
  /** Hanging from `pivot`, swinging this far to either side. `period` is there and back again, seconds. */
  | { kind: 'swing'; pivot: GroundPoint; length: number; degrees: number; period: number; start?: number }
  /**
   * Round and round `middle`, up the right-hand side: a big wheel's cabin. It
   * stops `stops` times on the way, for `wait` seconds each, the first time at
   * `degrees` over the right-hand side, and takes `travel` seconds in between.
   */
  | { kind: 'circle'; middle: GroundPoint; radius: number; stops: number; degrees: number; travel: number; wait: number; start?: number }
  /** Along rails that dip and climb, from the first mark to the last, and round to the start again: a mine cart. `start` is how long ago it set off at the beginning, seconds. */
  | { kind: 'rails'; marks: readonly LevelRailMark[]; start?: number };

/** Where a mine cart is `t` seconds after setting off, and how fast it's going there. Between two marks it goes smoothly from one to the other. */
export interface LevelRailMark {
  t: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

/** A platform that moves, and carries whatever stands on it. */
export interface LevelMover {
  id: string;
  /**
   * Train Yard's: the two engines, a flat wagon, one loaded with containers to
   * drive along the top of, the ramp wagons up to and down from those, and the
   * high bridge, which stays where it is but lets anyone under it pass.
   * `cabin` is a big wheel's (Funfair Frenzy).
   */
  look: 'engine' | 'greenEngine' | 'wagon' | 'goodsWagon' | 'rampUp' | 'rampDown' | 'steelBridge' | 'steelRamp' | 'goodsLift' | 'lift' | 'crane' | 'girder' | 'cabin' | 'mineCart';
  /** Its top, left to right, measured from the point that moves. */
  top: GroundPoint[];
  motion: LevelMotion;
  /** Part of a tower of one-way floors, and keeps to their rule (oneWayFloors.ts). */
  storey?: boolean;
}

/** Somewhere to fall: between trains, or off a tower. Below `y` here, you're back at the last flag, unharmed. */
export interface LevelDrop {
  id: string;
  from: number;
  to: number;
  y: number;
  /** ...but not below this, where there's another floor. */
  low?: number;
}

/**
 * A signal arm over the railway line (Train Yard). It flashes, then drops
 * across the tops of the wagons, then lifts again, over and over.
 */
export interface LevelSignal {
  id: string;
  x: number;
  /** The height of the wagon tops under it. */
  y: number;
  /** Seconds it's up (the flashing is the end of that) and down, and where in that it starts. */
  up: number;
  down: number;
  start?: number;
}

/**
 * A low bridge over the line (Train Yard). There's room under it on a flat
 * wagon, but not up on the containers, nor flying high. It flashes at anyone
 * coming who is too tall.
 */
export interface LevelTunnel {
  id: string;
  from: number;
  to: number;
  /** The height of the wagon tops through it. */
  y: number;
}

/** A railway line, for drawing: its trains are `movers`. Heights are of the wagon tops. */
export interface LevelRailway {
  from: GroundPoint;
  to: GroundPoint;
  /** What it lies on: gravel, a steel bridge over a canyon, or the high bridge's girders. */
  bed: 'gravel' | 'canyon' | 'highBridge';
  /** Engine sheds hide where the trains come from and go to. The high bridge has one at neither end or both. */
  sheds: boolean;
}

/** Bubbles that carry you up, from the vent at (x, y) until your middle is at `top` (Deep Sea). */
export interface LevelJet {
  id: string;
  x: number;
  y: number;
  top: number;
  width: number;
  /** The top of it spills this much further to the right, onto whatever it lifts you up to, metres. */
  spill?: number;
  /** It lets whoever is steering drive on through. Stop in it and it takes you all the way up. */
  stopToRide?: boolean;
  /** Blows for `blow` seconds, then rests for `rest`, `start` seconds into that at the beginning. A jet without this never stops. */
  puffs?: { blow: number; rest: number; start?: number };
}

/** Water that pushes along at `push` m/s: against you when negative (Deep Sea). */
export interface LevelCurrent {
  id: string;
  from: number;
  to: number;
  low: number;
  high: number;
  push: number;
}

/** A jellyfish that drifts about, glows, then zaps whoever is near (Deep Sea). */
export interface LevelJelly {
  id: string;
  motion: LevelMotion;
  colour: 'purple' | 'pink' | 'pale';
  /** How far it is between two zaps at the beginning, seconds. */
  start?: number;
}

/** The sunken ship: its middle, at the height of the floor you drive in along, and how long that is (Deep Sea). */
export interface LevelShip {
  x: number;
  y: number;
  length: number;
}

/** Things that grow on the bottom, to look at (Deep Sea). */
export interface LevelPlant {
  kind: 'weed' | 'coral';
  x: number;
  y: number;
  scale: number;
  colour: 'green' | 'pink' | 'orange' | 'purple';
}

/** A block of jelly (Sugar Rush): whoever lands on it is thrown back up, and over to whatever is next. */
export interface LevelJellyBlock {
  id: string;
  from: number;
  to: number;
  /** How far whoever lands on it sinks in: its skin stands a little over this. */
  y: number;
  colour: 'green' | 'pink' | 'yellow' | 'purple' | 'blue';
  /** It stands in a river. The others are set into the road. */
  standing: boolean;
  /** Where it throws you, going left and going right. */
  left: GroundPoint;
  right: GroundPoint;
}

/** Sugar Rush's sweets: what bounces, what sticks, and what's good to eat. */
export interface LevelSweets {
  jellies: LevelJellyBlock[];
  /** Puddles of sticky toffee, each the ground it lies on, left to right. */
  toffee: GroundPoint[][];
  /** Flying doughnuts to eat. */
  doughnuts: LevelMarker[];
}

/** A wrecking ball, swinging at a steady beat (Skyscraper Site). */
export interface LevelWreckingBall {
  id: string;
  radius: number;
  motion: Extract<LevelMotion, { kind: 'swing' }>;
}

/** A level's own driving numbers, used in place of the usual ones (shared/tuning.ts). */
export interface LevelPhysics {
  gravity: number;
  /** Long jumps give a car time to tip right over, so it may lean less in the air. */
  airTiltMaxDegrees: number;
  /** Under water: less grip, and the water holds you back. */
  tyreGrip?: number;
  drag?: number;
}

/**
 * A passage a giant boulder rolls through after you (Lost Temple). It rests on
 * a ledge over the start of `path`. When a car passes `trigger` it rumbles,
 * drops, and rolls along to the far end.
 */
export interface LevelChase {
  id: string;
  /** A little before the ledge, so the boulder comes down behind you. */
  trigger: number;
  /** What its underside rolls along, left to right: the road, and stone rails over the pits and the dips. */
  path: GroundPoint[];
  /** Dips in the road to hide in: it goes by on the rails, overhead. */
  dips: { from: number; to: number }[];
  /** Stone gates that drop shut just before it, and that it smashes to bits. */
  gates: number[];
  /** How fast it goes, as a share of how fast you were going when you set it off. */
  haste: number;
  /** It shatters against a doorway too small for it, or falls down a pit. */
  end: 'door' | 'pit';
}

/** Something that throws at one spot, over and over (sim/twists/lobs.ts): a ship's cannon, a castle's catapult. */
export interface LevelLob {
  id: string;
  from: { x: number; y: number };
  /** Where it comes down: on a ship's deck, or on land at height `y`. */
  to: { x: number; y: number; deck?: string };
  /** Seconds from one shot to the next, and how far into that it is at the beginning. */
  every: number;
  start: number;
}

/** A spike pit from rim to rim, `y` the height of the lower one. Fall in and you're back at the last flag. */
export interface LevelSpikePit {
  id: string;
  from: number;
  to: number;
  y: number;
}

/**
 * A drawbridge over a moat (Castle Siege). It turns about `hinge`; down, its
 * other end lies at `tip`, on the far bank or the near one.
 */
export interface LevelDrawbridge {
  id: string;
  hinge: GroundPoint;
  tip: GroundPoint;
  /** How long it stays down at a time, seconds, and how far into its round it is at the beginning. */
  down: number;
  start: number;
}

/** A gatehouse over the road from `from` to `to`, whose height there is `y`. A helicopter has to come down to get through. */
export interface LevelGatehouse {
  id: string;
  from: number;
  to: number;
  y: number;
}

/** Castle Siege's own things. */
export interface LevelCastle {
  bridges: LevelDrawbridge[];
  gatehouses: LevelGatehouse[];
  catapults: LevelLob[];
  /** Torches beside the road, to look at. */
  torches: GroundPoint[];
  /** Water to draw, bank to bank. Falling in is the rule of `water`. */
  moats: { from: number; to: number; y: number }[];
}

/** The boss of an arena: where its feet are, and where its charge ends, at the far wall. */
export interface LevelBoss {
  kind: BossKind;
  x: number;
  y: number;
  chargeTo: number;
  /** ...and to here when it charges the other way. */
  chargeBackTo: number;
  /** The flat stretches it paces on and lands on, each from one x to another. */
  flats: readonly (readonly [number, number])[];
  /** What everyone in the fight wins when it falls, the first time. */
  prize?: PrizeId;
}

/** A squashed car on the stadium floor: `x` is its middle, `y` the floor. The ground itself goes over it. */
export interface LevelWreck {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LevelData {
  id: LevelId;
  chains: LevelChain[];
  strokes: LevelStroke[];
  /** Solid earth to draw, back to front. */
  earth: GroundPoint[][];
  /** The shaded sides of floating islands, drawn over the earth (Cloud Islands). */
  earthShade?: GroundPoint[][];
  /** Dark hollows drawn over the earth. */
  caves: GroundPoint[][];
  rocks: LevelRock[];
  chests: LevelChest[];
  /** The purple chests with weapon pieces in, and the blue ones with ammunition: where, but not what, as the server decides. */
  caches: LevelCache[];
  /** Ledges beside the road, up to some of the caches. */
  ledges?: LevelLedge[];
  checkpoints: LevelMarker[];
  /** Robots to fight, from small to large (Milestone 4). */
  robots: RobotPlacement[];
  /** Fences across the road, left to right, and the pack that holds each one shut. */
  fights?: LevelFight[];
  /** Reaching it finishes the level. The arena has none: there, beating the boss does. */
  gate: { x: number; y: number } | null;
  trees: { x: number; y: number; scale: number }[];
  /** Other things to look at, drawn behind the cars: they don't touch anything. */
  scenery?: { kind: 'cactus' | 'skeleton' | 'pine' | 'windmill' | 'dome' | 'rocket' | 'mushroom' | 'treehouse' | 'beachBall'; x: number; y: number; scale: number }[];
  /** The level's own dangers, besides robots (Frozen Peak's snowball and icicles, Moon Base's meteors). */
  hazards?: { snowballs: LevelSnowball[]; icicles: LevelIcicle[]; meteors?: LevelMeteor[]; logs?: LevelLog[] };
  /** Stones to cross the lava valleys on, and the lava in them (Dino Volcano). */
  pillars?: LevelPillar[];
  lava?: LevelLava[];
  /** Rope bridges, and the water under them (Whispering Woods). */
  bridges?: LevelBridge[];
  water?: LevelWater[];
  /** Giant toys to drive on, and marble runs overhead (Giant's Playroom). */
  toys?: LevelToy[];
  marbleRuns?: LevelMarbleRun[];
  /** Vines hanging over the road, for a saw to cut. */
  vines?: LevelMarker[];
  /** Wind to ride from island to island (Cloud Islands). */
  gusts?: LevelGust[];
  loops?: LevelLoop[];
  upsideDowns?: LevelUpsideDown[];
  /** Ships, what rolls about on them, and the cannons that fire at you (Pirate Cove). */
  pirates?: LevelPirates;
  /** Conveyor belts and presses (Robot Factory). */
  factory?: LevelFactory;
  /** The top of the sea of cloud. Fall this low and you're back at the last flag. */
  cloudSeaY?: number;
  /** Platforms that move, and the drops beside them (Train Yard, Skyscraper Site). */
  movers?: LevelMover[];
  drops?: LevelDrop[];
  /** What to duck on the trains. */
  signals?: LevelSignal[];
  tunnels?: LevelTunnel[];
  /** The lines the trains run on. */
  railways?: LevelRailway[];
  /** The whole level is under water, up to `surfaceY` (Deep Sea). */
  sea?: { surfaceY: number; jets: LevelJet[]; currents: LevelCurrent[]; jellies: LevelJelly[]; ship: LevelShip; plants: LevelPlant[] };
  wreckingBalls?: LevelWreckingBall[];
  /** Creaky floors, lamps, and how dark it is (Spooky Manor). */
  manor?: LevelManor;
  /** Mine carts' rails, falling crystals, glowing ones, and how dark it is (Crystal Caverns). */
  mine?: LevelMine;
  /** Jelly, toffee and doughnuts (Sugar Rush). */
  sweets?: LevelSweets;
  /** Blocky platforms, spring blocks and power-up boxes (Pixel Planet). */
  pixels?: LevelPixels;
  /** Bumper cars, strong-man hammers and big wheels (Funfair Frenzy). */
  funfair?: LevelFunfair;
  /** Floors one above another, instead of one road (Skyscraper Site). */
  tower?: LevelTower;
  /** Boulders to outrun, and spike pits to jump (Lost Temple). */
  temple?: { chases: LevelChase[]; pits: LevelSpikePit[] };
  /** Drawbridges, gatehouses and catapults (Castle Siege). */
  castle?: LevelCastle;
  /** How high above the ground a helicopter may fly here, metres. Ground levels leave it out (4 m). */
  flightCeilingM?: number;
  boss?: LevelBoss;
  /** How things move here, where it isn't as usual: on the moon, low gravity. */
  physics?: LevelPhysics;
  /** Segments allowed to be steeper than 25°: the faces of walls, steps and edges. */
  walls: [GroundPoint, GroundPoint][];
  bounds: { left: number; right: number; bottom: number };
  /** Squashed cars to draw, in Big Grudge's stadium. */
  wrecks?: readonly LevelWreck[];
}
