/**
 * The car blowing up when it's wrecked (client/src/render/explosionView.ts):
 * its pieces fly up and apart, land, and fade; the screen shakes and settles;
 * with Reduce Motion on nothing flies or shakes.
 */
import { Texture } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { ExplosionView } from '../../client/src/render/explosionView.ts';
import type { CarPiece } from '../../client/src/render/vehicleView.ts';

const piece = (x: number, y: number): CarPiece => ({ texture: Texture.WHITE, anchor: { x: 0.5, y: 0.5 }, x, y, rotation: 0, scaleX: 0.01, scaleY: 0.01 });
const CAR = [piece(-1, -0.5), piece(0, -1), piece(1, -0.5), piece(-1.2, 0.3), piece(1.2, 0.3)];
const fixed = () => 0.7;

function sprites(view: ExplosionView) {
  return (view.root.children[0]!.children as { x: number; y: number; alpha: number }[]).map((s) => ({ x: s.x, y: s.y, alpha: s.alpha }));
}

function run(view: ExplosionView, seconds: number) {
  for (let t = 0; t < seconds; t += 1 / 60) view.update(1 / 60);
}

describe('a car blowing up', () => {
  it('throws every piece of the car up and away from the middle', () => {
    const view = new ExplosionView(false);
    view.blowUp(CAR, 0, 0, fixed);
    expect(sprites(view)).toHaveLength(CAR.length);
    run(view, 0.3);
    const after = sprites(view);
    after.forEach((s, i) => expect(s.y, `piece ${i}`).toBeLessThan(CAR[i]!.y));
    expect(after[0]!.x).toBeLessThan(CAR[0]!.x);
    expect(after[2]!.x).toBeGreaterThan(CAR[2]!.x);
  });

  it('lands the pieces, fades them out, and is gone before the car comes back (3 s)', () => {
    const view = new ExplosionView(false);
    view.blowUp(CAR, 0, 0, fixed);
    run(view, 1.5);
    for (const s of sprites(view)) expect(s.y).toBeLessThanOrEqual(0.7 + 1e-6);
    run(view, 1.2);
    expect(view.busy).toBe(false);
    expect(sprites(view)).toHaveLength(0);
  });

  it('shakes the screen hard at first, then settles', () => {
    const view = new ExplosionView(false);
    view.blowUp(CAR, 0, 0, fixed);
    expect(Math.abs(view.shakeOffset(() => 1).x)).toBeGreaterThan(0.2);
    run(view, 1);
    expect(view.shakeOffset(() => 1)).toEqual({ x: 0, y: 0 });
  });

  it('with Reduce Motion on, nothing flies and nothing shakes', () => {
    const view = new ExplosionView(true);
    view.blowUp(CAR, 0, 0, fixed);
    expect(view.shakeOffset(() => 1)).toEqual({ x: 0, y: 0 });
    run(view, 0.5);
    sprites(view).forEach((s, i) => expect({ x: s.x, y: s.y }).toEqual({ x: CAR[i]!.x, y: CAR[i]!.y }));
    run(view, 2.5);
    expect(view.busy).toBe(false);
  });

  it('clears everything at once when the car comes back', () => {
    const view = new ExplosionView(false);
    view.blowUp(CAR, 0, 0, fixed);
    run(view, 0.2);
    view.clear();
    expect(view.busy).toBe(false);
    expect(sprites(view)).toHaveLength(0);
  });
});
