/** The Earth in Moon Base's sky, from the design's LevelMoon artboard, in its pixels, centred on (0, 0). */
import { FillGradient, type Graphics } from 'pixi.js';

const RADIUS = 86;
const SEA = '#3d8bff';
const LAND = '#46b35d';

export function drawEarth(g: Graphics): void {
  // The artboard's light: white from above, shadow below.
  const shade = new FillGradient({ type: 'linear', start: { x: 0, y: 0 }, end: { x: 0, y: 1 }, textureSpace: 'local' });
  shade.addColorStop(0, 'rgba(255,255,255,0.42)').addColorStop(0.35, 'rgba(255,255,255,0.05)');
  shade.addColorStop(0.6, 'rgba(0,0,0,0.06)').addColorStop(1, 'rgba(0,0,0,0.48)');
  g.circle(0, 0, RADIUS).fill(SEA);
  g.moveTo(-60, -50).quadraticCurveTo(-20, -76, 10, -50).quadraticCurveTo(40, -24, 0, 0).quadraticCurveTo(-40, 20, -70, 0).closePath().fill(LAND);
  g.moveTo(30, 10).quadraticCurveTo(70, 0, 76, 30).quadraticCurveTo(50, 70, 20, 50).closePath().fill(LAND);
  g.circle(0, 0, RADIUS).fill(shade);
}
