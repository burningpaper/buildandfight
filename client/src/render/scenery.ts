/**
 * Things to look at that nothing touches: Dusty Dunes' cacti and the
 * dinosaur skeleton the paddle-wheel chest sits in, and Frozen Peak's pines.
 * (Cloud Islands' windmills turn, so they're in cloudsView.ts.)
 * Traced from the design's LevelDesert and LevelIce artboards, where a car
 * is about 67 px to the metre.
 */
import { Graphics } from 'pixi.js';
import type { LevelData } from '../../../shared/level/types.ts';

type SceneryItem = NonNullable<LevelData['scenery']>[number];

/** The artboard's pixels per metre (its car is 4 m long and 269 px). */
const PX_PER_M = 67;
const BONE = '#fff5df';
const BONE_SHADE = '#a8733c';
const CACTUS = '#2f8f5b';
const CACTUS_LIGHT = '#7fd09a';
/** Drawn in centimetres, then scaled down, so small round things stay round. */
const CM = 100;

export function drawScenery(items: readonly SceneryItem[]): Graphics {
  const g = new Graphics();
  g.scale.set(1 / CM);
  for (const item of items) {
    if (item.kind === 'cactus') drawCactus(g, item);
    else if (item.kind === 'pine') drawPine(g, item);
    else if (item.kind === 'skeleton') drawSkeleton(g, item);
  }
  return g;
}

/** Converts artboard px, around an anchor point at the artboard's (ax, ay), to world drawing units. */
function placer(item: SceneryItem, ax: number, ay: number): (px: number, py: number) => [number, number] {
  const k = item.scale / PX_PER_M;
  return (px, py) => [(item.x + (px - ax) * k) * CM, -(item.y + (ay - py) * k) * CM];
}

/**
 * A snowy pine, from the Ice artboard: a brown trunk under two green tiers,
 * each with snow on top. Anchored at the foot of the trunk.
 */
function drawPine(g: Graphics, item: SceneryItem): void {
  const at = placer(item, 0, 0);
  const poly = (points: [number, number][], colour: string) => g.poly(points.flatMap(([x, y]) => at(x, y))).fill(colour);
  poly([[-6, 2], [6, 2], [6, -20], [-6, -20]], '#6b4529');
  poly([[0, -96], [50, -18], [-50, -18]], '#2f7f77');
  poly([[0, -130], [40, -66], [-40, -66]], '#2f7f77');
  poly([[0, -130], [20, -98], [4, -104], [-18, -98]], '#ffffff');
  poly([[0, -76], [30, -48], [4, -56], [-28, -48]], '#ffffff');
}

/** A saguaro: a trunk with two arms, and a light stripe down it. */
function drawCactus(g: Graphics, item: SceneryItem): void {
  const at = placer(item, 0, 0);
  const width = ((24 * item.scale) / PX_PER_M) * CM;
  const line = (points: [number, number][], colour: string, w: number) => {
    const [first, ...rest] = points.map(([x, y]) => at(x, y));
    g.moveTo(...first!);
    for (const point of rest) g.lineTo(...point);
    g.stroke({ color: colour, width: w, cap: 'round', join: 'round' });
  };
  line([[0, 0], [0, -110]], CACTUS, width);
  line([[0, -40], [-34, -40], [-34, -76]], CACTUS, width);
  line([[0, -56], [32, -56], [32, -92]], CACTUS, width);
  line([[-6, -10], [-6, -104]], CACTUS_LIGHT, width / 6);
}

/**
 * The skeleton lies along the ground: a spine, four ribs arching over the
 * chest, and the skull at the right with its empty eye. The chest sits under
 * the third rib (artboard x 900).
 */
function drawSkeleton(g: Graphics, item: SceneryItem): void {
  const at = placer(item, 900, 560);
  const k = (item.scale / PX_PER_M) * CM;
  const bone = (from: [number, number], control: [number, number], to: [number, number], width: number) => {
    g.moveTo(...at(...from));
    g.quadraticCurveTo(...at(...control), ...at(...to));
    g.stroke({ color: BONE, width: width * k, cap: 'round', join: 'round' });
  };
  bone([740, 560], [700, 330], [800, 300], 22);
  bone([820, 560], [790, 320], [890, 290], 22);
  bone([900, 560], [880, 330], [980, 304], 22);
  bone([980, 560], [970, 350], [1062, 330], 22);
  bone([700, 560], [860, 540], [1100, 556], 26);
  // The skull.
  g.moveTo(...at(1080, 560));
  g.quadraticCurveTo(...at(1064, 470), ...at(1130, 470));
  g.quadraticCurveTo(...at(1194, 474), ...at(1194, 520));
  g.lineTo(...at(1194, 560));
  g.closePath();
  g.fill(BONE);
  g.circle(...at(1132, 512), 14 * k).fill(BONE_SHADE);
}
