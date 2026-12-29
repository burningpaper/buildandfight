/**
 * Flying dinosaurs a long way off: dark shapes flapping across Dino Volcano's
 * sky. Only scenery. Under Reduce Motion they hang still, wings out.
 */
import { Graphics } from 'pixi.js';

const FLOCK = [
  { start: 0.1, y: 215, size: 1, speed: 34, flap: 5 },
  { start: 0.17, y: 262, size: 0.7, speed: 34, flap: 6.2 },
  { start: 0.62, y: 330, size: 0.55, speed: 24, flap: 7 },
] as const;
const COLOUR = '#1d0a20';
/** How far off the edge of the screen they turn up again, artboard px. */
const OFF_SCREEN = 120;

export class Pterosaurs {
  readonly root = new Graphics();

  constructor(private readonly calm: boolean) {}

  /** `width` is the screen's, in artboard px. */
  update(time: number, width: number): void {
    const g = this.root.clear();
    const span = width + OFF_SCREEN * 2;
    for (const { start, y, size, speed, flap } of FLOCK) {
      const t = this.calm ? 0 : time;
      const x = ((start * span + t * speed) % span) - OFF_SCREEN;
      const beat = this.calm ? 0.4 : Math.sin(t * flap);
      const at = (dx: number, dy: number) => [x + dx * size, y + Math.sin(t * 0.7 + start * 20) * 12 + dy * size] as const;
      const tip = -30 * beat;
      // Body, with a long beak and a crest behind the head; then a wing each side.
      g.poly([...at(-26, 3), ...at(8, -5), ...at(20, -12), ...at(12, -22), ...at(27, -13), ...at(52, -6), ...at(25, -4), ...at(10, 6)]).fill(COLOUR);
      g.poly([...at(10, -2), ...at(-6, tip * 0.6 - 6), ...at(-44, tip), ...at(-24, 6), ...at(-12, 3)]).fill(COLOUR);
      g.poly([...at(8, -2), ...at(22, tip * 0.6 - 4), ...at(4, tip * 1.15), ...at(-8, 4)]).fill(COLOUR);
    }
  }
}
