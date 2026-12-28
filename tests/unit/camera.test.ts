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
