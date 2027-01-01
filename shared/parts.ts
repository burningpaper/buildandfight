/**
 * The parts (spec §5, plus the level prizes from LEVELS.md §3) and the mounts that accept them (spec §5). This file is the
 * single source of truth for "can this part go there?": the garage UI, the
 * rules and the tests all ask it.
 */

export const PART_IDS = [
  'cabin', 'wheel', 'engine', 'cannon', 'booster', 'wing', 'armour', 'drill', 'spring', 'shield', 'paddle', 'spikes', 'turbo', 'hover', 'saw', 'ball', 'magnet', 'propeller', 'grab', 'laser', 'launcher', 'monster',
  'toffee', 'ghost', 'tracks', 'hull', 'lamp', 'helper', 'twin', 'rewind', 'ram', 'flip',
  'banana', 'pie', 'snowman', 'plunger', 'bubble', 'punch', 'slime', 'boombox', 'quack', 'popcorn',
] as const;
export type PartId = (typeof PART_IDS)[number];

export const MOUNT_IDS = [
  'rearDeck', 'middle', 'bonnet', 'cabinRoof', 'nose', 'back', 'rearAxle', 'frontAxle', 'rotor', 'belly',
] as const;
export type MountId = (typeof MOUNT_IDS)[number];
export type AxleMountId = 'rearAxle' | 'frontAxle';

export interface PartDef {
  id: PartId;
  name: string;
  massKg: number;
  /** Starter parts are always owned; chest parts must be found; built parts are made from pieces (pieces.ts); boss parts are won. */
  source: 'start' | 'chest' | 'built' | 'boss';
  /** Shown under the part in the tray and read out by screen readers. */
  does: string;
}

export const PARTS: Record<PartId, PartDef> = {
  cabin: { id: 'cabin', name: 'Cabin', massKg: 20, source: 'start', does: 'Holds the driver and adds a roof mount' },
  wheel: { id: 'wheel', name: 'Wheel', massKg: 8, source: 'start', does: 'Rolls, grips and drives the car along' },
  engine: { id: 'engine', name: 'Engine', massKg: 30, source: 'start', does: 'Adds climbing and pulling power' },
  cannon: { id: 'cannon', name: 'Cannon', massKg: 15, source: 'start', does: 'Fires forward' },
  booster: { id: 'booster', name: 'Booster', massKg: 12, source: 'start', does: 'Short rocket push, then recharges' },
  wing: { id: 'wing', name: 'Wing', massKg: 5, source: 'start', does: 'Steadies the car in the air' },
  armour: { id: 'armour', name: 'Armour', massKg: 25, source: 'start', does: 'Takes 40% off damage' },
  drill: { id: 'drill', name: 'Drill', massKg: 25, source: 'chest', does: 'Smashes cracked rocks and boss armour' },
  saw: { id: 'saw', name: 'Saw blade', massKg: 22, source: 'chest', does: 'Cuts through logs and vines, and grinds robots' },
  spring: { id: 'spring', name: 'Spring', massKg: 6, source: 'chest', does: 'Adds a Hop button' },
  shield: { id: 'shield', name: 'Shield', massKg: 20, source: 'chest', does: 'Takes 25% off damage and blocks scrap from the front' },
  paddle: { id: 'paddle', name: 'Paddle wheel', massKg: 11, source: 'chest', does: 'A wheel that sand can’t slow down' },
  spikes: { id: 'spikes', name: 'Spiked wheel', massKg: 10, source: 'chest', does: 'A wheel that grips on ice' },
  turbo: { id: 'turbo', name: 'Turbo rotor', massKg: 10, source: 'chest', does: 'Helicopters climb faster and fly higher' },
  hover: { id: 'hover', name: 'Hover pad', massKg: 9, source: 'chest', does: 'Floats over sand, ice and small gaps' },
  ball: { id: 'ball', name: 'Bouncy wheel', massKg: 8, source: 'chest', does: 'A wheel that bounces higher the further you fall' },
  magnet: { id: 'magnet', name: 'Magnet', massKg: 18, source: 'chest', does: 'Pulls in health and small robots, and grips trains' },
  propeller: { id: 'propeller', name: 'Propeller', massKg: 10, source: 'chest', does: 'Hold Float to come down slowly, or to swim up' },
  grab: { id: 'grab', name: 'Grabber', massKg: 22, source: 'chest', does: 'Grabs rocks and small robots, and throws them' },
  laser: { id: 'laser', name: 'Laser cannon', massKg: 15, source: 'built', does: 'A beam that never misses, and goes through every robot in line' },
  launcher: { id: 'launcher', name: 'Rocket launcher', massKg: 22, source: 'built', does: 'Slow rockets with a big blast. Keep your distance' },
  monster: { id: 'monster', name: 'Monster wheel', massKg: 24, source: 'boss', does: 'Huge and heavy. It squashes Zipbugs and logs flat' },
  // World 2's prizes. What each one does is in sim/gadgets/, or in vehicle.ts for those that roll or push.
  toffee: { id: 'toffee', name: 'Toffee tyre', massKg: 11, source: 'chest', does: 'A sticky wheel that clings to the steepest hills' },
  ghost: { id: 'ghost', name: 'Ghost engine', massKg: 30, source: 'chest', does: 'An engine. Get hit, and nothing can hurt you for a moment' },
  tracks: { id: 'tracks', name: 'Tank track', massKg: 22, source: 'chest', does: 'Slow and steady. Robots can’t shove you' },
  hull: { id: 'hull', name: 'Boat hull', massKg: 24, source: 'chest', does: 'Floats you across water' },
  lamp: { id: 'lamp', name: 'Crystal lamp', massKg: 10, source: 'chest', does: 'Lights up the dark and dazzles robots' },
  helper: { id: 'helper', name: 'Helper bot', massKg: 12, source: 'chest', does: 'Flies beside you and zaps robots' },
  twin: { id: 'twin', name: 'Turbo booster', massKg: 20, source: 'chest', does: 'A longer, harder rocket push' },
  rewind: { id: 'rewind', name: 'Rewind button', massKg: 8, source: 'chest', does: 'Undoes one wreck after every flag' },
  ram: { id: 'ram', name: 'Battering ram', massKg: 26, source: 'chest', does: 'Hit robots at full speed and they come off worse' },
  flip: { id: 'flip', name: 'Gravity flipper', massKg: 10, source: 'chest', does: 'Makes you light for two seconds, for huge floaty jumps' },
  banana: { id: 'banana', name: 'Banana Boomerang', massKg: 12, source: 'built', does: 'Hits on the way out, then again on the way back' },
  pie: { id: 'pie', name: 'Pie Thrower', massKg: 16, source: 'built', does: "Splat! A robot with cream in its eyes can't aim" },
  snowman: { id: 'snowman', name: 'Snowman Maker', massKg: 18, source: 'built', does: 'Turns robots into snowmen until they melt' },
  plunger: { id: 'plunger', name: 'Plunger Launcher', massKg: 16, source: 'built', does: 'Thwop! Sticks to robots and drags them to you' },
  bubble: { id: 'bubble', name: 'Bubble Blaster', massKg: 14, source: 'built', does: 'Traps small robots in bubbles, and slows big ones' },
  punch: { id: 'punch', name: 'Big Punch', massKg: 22, source: 'built', does: 'Boing! Knocks robots flying' },
  slime: { id: 'slime', name: 'Slime Squirter', massKg: 18, source: 'built', does: 'Covers robots in goo, so they go slow and sticky' },
  boombox: { id: 'boombox', name: 'Boom Box', massKg: 20, source: 'built', does: "Plays so loud that robots near you can't stop dancing" },
  quack: { id: 'quack', name: 'Quack Mines', massKg: 14, source: 'built', does: 'Drops rubber ducks. Quack... quack... BOOM!' },
  popcorn: { id: 'popcorn', name: 'Popcorn Popper', massKg: 16, source: 'built', does: 'Sprays hot popcorn everywhere. Best close up' },
};

/**
 * What a chest can hold: a part, or the walking robot, which is a whole body
 * to build on (build.ts) and so never sits on a mount.
 */
export type PrizeId = PartId | 'walker';

export const PRIZES: Record<PrizeId, { name: string; does: string }> = {
  ...PARTS,
  walker: { name: 'Walking robot', does: 'A new body with legs. It steps over things that stop a car' },
};

/** Parts that go on an axle and drive the car: a car needs one on each axle to leave the garage. */
export const ROLLING_PARTS: readonly PartId[] = ['wheel', 'paddle', 'spikes', 'hover', 'ball', 'monster', 'toffee', 'tracks'];

export function isRolling(part: PartId | undefined): boolean {
  return part !== undefined && ROLLING_PARTS.includes(part);
}

export const CHASSIS_MASS_KG = 100;
/** The helicopter's rotor and skids, which come with its body. */
export const ROTOR_MASS_KG = 20;
/** The walking robot's two legs, which come with its body. */
export const LEGS_MASS_KG = 30;

/** The guns that go on top, wherever a cannon does. */
const TOP_GUNS = ['cannon', 'laser', 'launcher', 'banana', 'pie', 'snowman', 'plunger', 'bubble', 'boombox', 'popcorn'] as const satisfies readonly PartId[];
export const NOSE_GUNS = ['punch', 'slime'] as const satisfies readonly PartId[];
export const BACK_GUNS = ['quack'] as const satisfies readonly PartId[];
/** What fires when you hold Fire: the weapons. A vehicle takes two kinds at most (rules/build.ts). */
export const GUNS = [...TOP_GUNS, ...NOSE_GUNS, ...BACK_GUNS] as const;
export type GunId = (typeof GUNS)[number];

export function isGun(part: PartId | undefined): part is GunId {
  return part !== undefined && (GUNS as readonly PartId[]).includes(part);
}

/** World 2's gadgets that sit on top. */
const TOP_GADGETS = ['ghost', 'lamp', 'helper', 'rewind', 'flip'] as const satisfies readonly PartId[];

const TOP_PARTS: readonly PartId[] = ['cabin', 'engine', ...TOP_GUNS, 'wing', 'propeller', ...TOP_GADGETS];

/** Which parts each mount accepts. Springs ride on axles in their own slot. */
export const MOUNT_ACCEPTS: Record<MountId, readonly PartId[]> = {
  rearDeck: TOP_PARTS,
  middle: TOP_PARTS,
  bonnet: TOP_PARTS,
  cabinRoof: ['engine', ...TOP_GUNS, 'wing', 'propeller', ...TOP_GADGETS],
  nose: ['armour', 'drill', 'saw', 'shield', 'magnet', 'grab', 'ram', ...NOSE_GUNS],
  back: ['booster', 'twin', ...BACK_GUNS],
  rearAxle: ['wheel', 'paddle', 'spikes', 'hover', 'ball', 'monster', 'toffee', 'tracks', 'spring'],
  frontAxle: ['wheel', 'paddle', 'spikes', 'hover', 'ball', 'monster', 'toffee', 'tracks', 'spring'],
  // The top of a helicopter's mast. A car has none (see `canFit`).
  rotor: ['turbo'],
  // Under a car, between its wheels.
  belly: ['hull'],
};

export const MOUNT_NAMES: Record<MountId, string> = {
  rearDeck: 'rear deck',
  middle: 'middle',
  bonnet: 'bonnet',
  cabinRoof: 'cabin roof',
  nose: 'nose',
  back: 'back',
  rearAxle: 'back axle',
  frontAxle: 'front axle',
  rotor: 'mast',
  belly: 'underneath',
};

export const STARTER_PARTS: readonly PartId[] = PART_IDS.filter((id) => PARTS[id].source === 'start');
export const CHEST_PARTS: readonly PartId[] = PART_IDS.filter((id) => PARTS[id].source === 'chest');

/** Everything a chest can give: what a player has to find for themselves. */
export const CHEST_PRIZES: readonly PrizeId[] = [...CHEST_PARTS, 'walker'];

/** What the bosses give up when they fall (LevelBoss.prize). */
export const BOSS_PRIZES: readonly PrizeId[] = PART_IDS.filter((id) => PARTS[id].source === 'boss');

export function isPartId(value: unknown): value is PartId {
  return typeof value === 'string' && (PART_IDS as readonly string[]).includes(value);
}

export function isMountId(value: unknown): value is MountId {
  return typeof value === 'string' && (MOUNT_IDS as readonly string[]).includes(value);
}
