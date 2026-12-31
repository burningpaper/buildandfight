/** "POW!" and "tink": shown, but never piling up. */
import { Text } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { MatchView } from '../../client/src/render/matchView.ts';

const STEP = 1 / 60;
function run(view: MatchView, seconds: number, each: () => void = () => {}): void {
  for (let t = 0; t < seconds; t += STEP) {
    each();
    view.update(STEP);
  }
}
const words = (view: MatchView) => view.root.children.filter((child) => child instanceof Text);

describe.each([false, true])('with Reduce Motion %s', (calm) => {
  it('shows a different word for strong and weak, then clears them away', () => {
    const view = new MatchView(calm);
    view.hit('a', 'strong', 0, 1);
    view.hit('b', 'weak', 5, 1);
    view.update(STEP);
    expect(words(view).filter((w) => w.visible).map((w) => w.text)).toEqual(['POW!', 'tink']);
    run(view, 1);
    expect(view.showing).toBe(0);
    expect(words(view).some((w) => w.visible)).toBe(false);
  });

  it('shows one at a time for a robot, however fast the popcorn', () => {
    const view = new MatchView(calm);
    let most = 0;
    run(view, 5, () => {
      view.hit('a', 'strong', 0, 1);
      most = Math.max(most, view.showing);
    });
    expect(most).toBe(1);
  });

  it('shows only a few for a whole pack, and uses the same words again', () => {
    const view = new MatchView(calm);
    let most = 0;
    run(view, 8, () => {
      for (let i = 0; i < 12; i++) view.hit(`robot-${i}`, i % 2 ? 'weak' : 'strong', i, 1);
      most = Math.max(most, view.showing);
    });
    expect(most).toBe(4);
    expect(words(view)).toHaveLength(4);
  });
});
