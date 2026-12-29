import { describe, expect, it } from 'vitest';
import { Camera } from '../../client/src/render/camera.ts';

/** A camera that has been following something still for a while. */
function settled(height: number, visibleHeight?: number): Camera {
  const camera = new Camera(visibleHeight);
  camera.resize(1194, 834);
  camera.snapTo(0, height);
  for (let i = 0; i < 300; i++) camera.follow(0, height, 0, 1 / 60, height);
  return camera;
}

describe('the camera', () => {
  it('keeps a car in the same place on the screen', () => {
    expect(settled(0).toScreen(0, 0).y).toBeCloseTo(834 * 0.62, 0);
  });

  it.each([
    { name: 'a ground level', visible: undefined, ceiling: 6 },
    { name: 'Cloud Islands', visible: 13, ceiling: 8 },
  ])('shows the ground under a helicopter at the ceiling of $name', ({ visible, ceiling }) => {
    const camera = settled(ceiling, visible);
    expect(camera.bottomEdge()).toBeLessThan(0);
    // And the helicopter itself stays well below the top edge.
    expect(camera.toScreen(0, ceiling).y).toBeGreaterThan(834 * 0.25);
  });
});

describe('the camera on the moon', () => {
  function jumpTo(height: number, pullsBack: boolean) {
    const camera = new Camera(13, pullsBack);
    camera.resize(1194, 834);
    camera.snapTo(0, height);
    for (let t = 0; t < 4; t += 1 / 60) camera.follow(0, height, 0, 1 / 60, height);
    return camera;
  }

  it('pulls back so the ground under a high jump stays in view', () => {
    expect(jumpTo(12, false).bottomEdge()).toBeGreaterThan(0);
    const camera = jumpTo(12, true);
    expect(camera.bottomEdge()).toBeLessThan(0);
    expect(camera.toScreen(0, 12).y).toBeGreaterThan(80);
  });

  it('is at its usual distance on the ground, and never pulls back too far', () => {
    expect(jumpTo(0.7, true).pixelsPerMetre).toBeCloseTo(834 / 13, 1);
    expect(jumpTo(60, true).pixelsPerMetre).toBeGreaterThan(834 / 13 / 1.61);
  });
});
