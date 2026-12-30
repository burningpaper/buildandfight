/**
 * What drawing costs, and what it leaves behind: robots off the screen aren't
 * drawn, and a level's ground takes its buffers with it when it goes.
 */
import { Container, Mesh, MeshGeometry, Texture } from 'pixi.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { levelData } from '../../shared/level/registry.ts';
import { ExploreRun } from '../../shared/sim/exploreRun.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { demoBuild } from '../../shared/build.ts';
import { destroyWithShapes } from '../../client/src/render/ground/groundView.ts';
import { RobotRig } from '../../client/src/render/robotRig.ts';
import { RobotView } from '../../client/src/render/robotView.ts';
import type { TextureSet } from '../../client/src/render/textures.ts';

/** Every picture is a white square. */
class AnyArt extends Map<string, Texture> {
  override get(): Texture {
    return Texture.WHITE;
  }
}
const art: TextureSet = new AnyArt();

afterEach(() => vi.restoreAllMocks());

describe('robots', () => {
  const { robots } = new ExploreRun(demoBuild(), levelData('green-hills'), defaultTuning(), 'me');
  const drawn = () => vi.spyOn(RobotRig.prototype, 'update');

  it('are drawn only near the screen', () => {
    const update = drawn();
    const target = robots.robots[0]!;
    new RobotView(art, true).update(robots, 1 / 60, { left: target.x - 10, width: 20 });
    const seen = update.mock.calls.map(([robot]) => robot.x);
    expect(seen).toContain(target.x);
    for (const x of seen) expect(Math.abs(x - target.x)).toBeLessThan(15);
    expect(seen.length).toBeLessThan(robots.robots.length / 2);
  });

  it('come back when the screen reaches them', () => {
    const view = new RobotView(art, true);
    const far = robots.robots.at(-1)!;
    view.update(robots, 1 / 60, { left: 0, width: 20 });
    const update = drawn();
    view.update(robots, 1 / 60, { left: far.x - 10, width: 20 });
    expect(update.mock.calls.map(([robot]) => robot.id)).toContain(far.id);
  });

  it('are all drawn where there is no screen edge, as in the gallery', () => {
    const update = drawn();
    new RobotView(art, true).update(robots, 1 / 60);
    expect(update).toHaveBeenCalledTimes(robots.robots.filter((r) => r.state !== 'away').length);
  });
});

describe('the ground', () => {
  it('frees its buffers when the level closes', () => {
    const geometry = new MeshGeometry({ positions: new Float32Array(6), uvs: new Float32Array(6), indices: new Uint32Array(3) });
    const freed = geometry.buffers.map((buffer) => vi.spyOn(buffer, 'destroy'));
    const root = new Container();
    root.addChild(new Mesh({ geometry, texture: Texture.WHITE }));
    destroyWithShapes(root);
    for (const destroy of freed) expect(destroy).toHaveBeenCalled();
  });
});
