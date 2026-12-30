/**
 * A friend's name over their vehicle. Drawn with the world, not as part of
 * the page like the arrows: it moves every frame, and a moving piece of page
 * over the canvas cost more than drawing the vehicle under it.
 */
import { Container, Graphics, Text } from 'pixi.js';

const NAVY = '#141a33';
const HEIGHT = 22;
/** From the point it names up to the middle of the tag, px. */
const LIFT = 13;

export class NameTag {
  readonly root = new Container();
  private readonly pill = new Graphics();
  private readonly text = new Text({
    text: '',
    resolution: 2,
    anchor: 0.5,
    style: { fontFamily: ['Nunito', 'system-ui', 'sans-serif'], fontSize: 14, fontWeight: '800', fill: '#ffffff' },
  });
  private drawn = '';

  constructor() {
    this.root.visible = false;
    this.pill.y = this.text.y = -LIFT;
    this.root.addChild(this.pill, this.text);
  }

  setName(name: string, colour: string): void {
    if (this.drawn === name + colour) return;
    this.drawn = name + colour;
    this.text.text = name;
    const width = this.text.width + 20;
    this.pill
      .clear()
      .roundRect(-width / 2, -HEIGHT / 2, width, HEIGHT, HEIGHT / 2)
      .fill(NAVY)
      .stroke({ width: 2, color: colour, alignment: 1 });
  }

  /** Points at a place in the world, y down, or hides. The tag is the same size however far the camera pulls back. */
  show(at: { x: number; y: number } | null, metresPerPixel: number): void {
    this.root.visible = at !== null;
    if (!at) return;
    this.root.position.set(at.x, at.y);
    this.root.scale.set(metresPerPixel);
  }
}
