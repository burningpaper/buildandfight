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

  it('holds a height in the middle when asked to, wherever the car is', () => {
    for (const height of [1, 7]) {
      const camera = new Camera(15);
      camera.resize(1194, 834);
      camera.snapTo(0, height);
      for (let i = 0; i < 300; i++) camera.follow(0, height, 0, 1 / 60, height, 0, 4);
      expect(camera.toScreen(0, 4).y).toBeCloseTo(834 / 2, 0);
    }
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

describe('the camera with something chasing you', () => {
  it.each([[1194, 834], [844, 390]])('shows that far behind you, and no less of what is ahead (%i by %i)', (width, height) => {
    const settle = (behind: number) => {
      const camera = new Camera(13);
      camera.resize(width, height);
      camera.snapTo(0, 0);
      for (let t = 0; t < 8; t += 1 / 60) camera.follow(0, 0, 14, 1 / 60, 0, behind);
      return camera;
    };
    const usual = settle(0);
    const chased = settle(13.5);
    expect(chased.leftEdge()).toBeLessThan(-13.4);
    expect(chased.leftEdge() + chased.visibleWidth()).toBeCloseTo(usual.leftEdge() + usual.visibleWidth(), 1);
  });
});

describe('the camera in a boss fight', () => {
  const settle = (carX: number, bossX: number, width = 1194, height = 834) => {
    const camera = new Camera(13);
    camera.resize(width, height);
    camera.snapTo(carX, 0.7);
    for (let t = 0; t < 5; t += 1 / 60) camera.followFight({ x: carX, y: 0.7 }, bossX, 1 / 60);
    return camera;
  };

  it.each([
    ['side by side', 20, 26],
    ['from the dip', 11.5, 26],
    ['from the flag', 0, 26],
    ['with the boss behind the car', 11.5, -6.5],
  ])('shows both the car and the boss, %s', (_name, carX, bossX) => {
    for (const [width, height] of [[1194, 834], [844, 390]] as const) {
      const camera = settle(carX, bossX, width, height);
      for (const x of [carX - 1.6, carX + 1.6, bossX - 2, bossX + 2]) {
        expect(camera.toScreen(x, 1).x).toBeGreaterThan(0);
        expect(camera.toScreen(x, 1).x).toBeLessThan(width);
      }
    }
  });
});

describe('the camera while you go round a loop', () => {
  it.each([[1194, 834], [844, 390]])('shows the whole loop in the middle, and then follows the car again (%i by %i)', (width, height) => {
    const camera = new Camera(13);
    camera.resize(width, height);
    camera.snapTo(-8, 0);
    for (let t = 0; t < 3; t += 1 / 60) camera.hold({ x: 0, y: 7.5, height: 18 }, 1 / 60);
    const middle = camera.toScreen(0, 7.5);
    expect(middle.x).toBeCloseTo(width / 2, -1);
    expect(middle.y).toBeCloseTo(height / 2, -1);
    expect(camera.toScreen(0, 15).y).toBeGreaterThan(0);
    expect(camera.bottomEdge()).toBeLessThan(0);
    for (let t = 0; t < 4; t += 1 / 60) camera.follow(3, 0, 0, 1 / 60);
    expect(camera.toScreen(3, 0).x).toBeCloseTo(width * 0.38, -1);
    expect(camera.pixelsPerMetre).toBeCloseTo(height / 13, 0);
  });
});
