/**
 * Things to look at that nothing touches: Dusty Dunes' cacti and the
 * dinosaur skeleton the paddle-wheel chest sits in, Frozen Peak's pines, and
 * Moon Base's glass domes and rocket.
 * (Cloud Islands' windmills turn, so they're in cloudsView.ts, and Giant's
 * Playroom's beach balls bounce, so they're in playroomToys.ts.)
 * Traced from the design's LevelDesert, LevelIce and LevelMoon artboards, where a car
 * is about 67 px to the metre.
 */
import { FillGradient, Graphics } from 'pixi.js';
import type { LevelData } from '../../../shared/level/types.ts';

type SceneryItem = NonNullable<LevelData['scenery']>[number];

/** The artboard's pixels per metre (its car is 4 m long and 269 px). */
const PX_PER_M = 67;
const BONE = '#fff5df';
const BONE_SHADE = '#a8733c';
const CACTUS = '#2f8f5b';
const CACTUS_LIGHT = '#7fd09a';
/** A full-size pine's height on the artboard, and how many tiers of branches it has. */
const PINE_PX = 145;
const PINE_TIERS = 6;
/** Drawn in centimetres, then scaled down, so small round things stay round. */
const CM = 100;

export function drawScenery(items: readonly SceneryItem[]): Graphics {
  const g = new Graphics();
  g.scale.set(1 / CM);
  for (const item of items) {
    if (item.kind === 'cactus') drawCactus(g, item);
    else if (item.kind === 'pine') drawPine(g, item);
    else if (item.kind === 'skeleton') drawSkeleton(g, item);
    else if (item.kind === 'dome') drawDome(g, item);
    else if (item.kind === 'rocket') drawRocket(g, item);
  }
  return g;
}

/** Converts artboard px, around an anchor point at the artboard's (ax, ay), to world drawing units. */
function placer(item: SceneryItem, ax: number, ay: number): (px: number, py: number) => [number, number] {
  const k = item.scale / PX_PER_M;
  return (px, py) => [(item.x + (px - ax) * k) * CM, -(item.y + (ay - py) * k) * CM];
}

/** A snowy pine, as the design paints it, standing with its foot in the snow. Anchored at the foot of the trunk. */
function drawPine(g: Graphics, item: SceneryItem): void {
  const at = placer(item, 0, 0);
  const poly = (points: [number, number][], colour: string) => g.poly(points.flatMap(([x, y]) => at(x, y))).fill(colour);
  const h = PINE_PX;
  poly([[-h * 0.025, 2], [h * 0.025, 2], [h * 0.025, -h * 0.14], [-h * 0.025, -h * 0.14]], '#4b3022');
  for (let i = 0; i < PINE_TIERS; i++) {
    const v = i / PINE_TIERS;
    const y = -h * (0.1 + v * 0.7);
    const w = h * 0.26 * (1 - v * 0.78);
    const top = y - h * 0.3 * (1 - v * 0.3);
    const tall = y - top;
    poly([[0, top], [w, y], [w * 0.5, y - 3], [w * 0.2, y + 5], [-w * 0.25, y - 2], [-w * 0.6, y + 4], [-w, y]], '#2f8a86');
    poly([[0, top], [-w * 0.1, y], [-w * 0.6, y + 4], [-w, y]], '#1d5f69');
    poly([[0, top], [w * 0.5, y - tall * 0.42], [w * 0.22, y - tall * 0.36], [0, y - tall * 0.5], [-w * 0.3, y - tall * 0.34], [-w * 0.56, y - tall * 0.38]], '#ffffff');
  }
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

/** Top to bottom shading, as the artboards' gradients do it. */
function shading(...stops: [number, string][]): FillGradient {
  const gradient = new FillGradient({ type: 'linear', start: { x: 0, y: 0 }, end: { x: 0, y: 1 }, textureSpace: 'local' });
  for (const [at, colour] of stops) gradient.addColorStop(at, colour);
  return gradient;
}
const glass = () => shading([0, '#e6f8ff'], [0.5, '#8fcdea'], [1, '#3d7c9e']);
const steel = () => shading([0, '#f4f7fc'], [0.4, '#aeb8ca'], [0.55, '#7d879c'], [1, '#4c556a']);

/** A glass dome on a steel ring (artboard: middle at x 98, standing on y 616). */
function drawDome(g: Graphics, item: SceneryItem): void {
  const at = placer(item, 98, 616);
  const k = (item.scale / PX_PER_M) * CM;
  const [cx, cy] = at(98, 608);
  g.moveTo(cx - 78 * k, cy).arc(cx, cy, 78 * k, Math.PI, 0).closePath().fill(glass());
  g.moveTo(...at(98, 530)).lineTo(...at(98, 604));
  g.moveTo(...at(44, 560)).quadraticCurveTo(...at(98, 580), ...at(152, 560));
  g.stroke({ color: '#ffffff', width: 4 * k, cap: 'round', alpha: 0.6 });
  g.roundRect(...at(10, 602), 176 * k, 14 * k, 6 * k).fill(steel());
}

/** The rocket, on its two legs (artboard: its own coordinates, feet at y 0). */
function drawRocket(g: Graphics, item: SceneryItem): void {
  const at = placer(item, 0, 0);
  const k = (item.scale / PX_PER_M) * CM;
  const hull = () => g.moveTo(...at(-34, -40)).quadraticCurveTo(...at(-44, -150), ...at(0, -214)).quadraticCurveTo(...at(44, -150), ...at(34, -40)).closePath();
  g.moveTo(...at(-40, 0)).lineTo(...at(-22, -44));
  g.moveTo(...at(40, 0)).lineTo(...at(22, -44));
  g.stroke({ color: '#aeb8ca', width: 9 * k, cap: 'round' });
  hull().fill('#f4f6fb');
  hull().fill(shading([0, 'rgba(255,255,255,0.42)'], [0.35, 'rgba(255,255,255,0.05)'], [0.6, 'rgba(0,0,0,0.06)'], [1, 'rgba(0,0,0,0.48)']));
  g.moveTo(...at(-19, -172)).quadraticCurveTo(...at(-8, -200), ...at(0, -214)).quadraticCurveTo(...at(8, -200), ...at(19, -172)).closePath().fill('#e23645');
  g.circle(...at(0, -124), 15 * k).fill(glass());
  for (const side of [-1, 1]) g.poly([at(34 * side, -80), at(58 * side, -36), at(32 * side, -44)].flat()).fill('#e23645');
}
