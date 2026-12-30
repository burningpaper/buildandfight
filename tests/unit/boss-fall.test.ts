/** The boss blowing apart, and when the celebration starts (client/src/render/bossFall.ts). */
import { describe, expect, it, vi } from 'vitest';
import { BossFall } from '../../client/src/render/bossFall.ts';
import type { BossLook } from '../../client/src/render/bossLook.ts';
import { BIG_GRUDGE } from '../../shared/sim/boss/index.ts';

const look = { spec: BIG_GRUDGE, bangs: [0, 0.3, 0.6, 0.9].map((at) => ({ at, along: 1, up: 2 })) } as unknown as BossLook;

function falling(calm = false) {
  const breakApart = vi.fn(() => []);
  const blowUp = vi.fn();
  const celebrate = vi.fn();
  const fall = new BossFall({ breakApart, look }, { blowUp }, calm);
  const wait = (seconds: number) => {
    for (let t = 0; t < seconds; t += 1 / 60) fall.update(1 / 60);
  };
  return { fall, breakApart, blowUp, celebrate, wait };
}

describe('the boss falls', () => {
  it('goes off in a chain, breaks apart once, and only then celebrates, once', () => {
    const { fall, breakApart, blowUp, celebrate, wait } = falling();
    fall.start(26);
    fall.then(celebrate);
    wait(1);
    expect(blowUp).toHaveBeenCalledTimes(4);
    expect(breakApart).not.toHaveBeenCalled();
    wait(1);
    expect(blowUp).toHaveBeenCalledTimes(5);
    // Apart from low down in the middle of him.
    expect(blowUp).toHaveBeenLastCalledWith([], 26, -BIG_GRUDGE.body.height / 3);
    expect(breakApart).toHaveBeenCalledTimes(1);
    expect(celebrate).not.toHaveBeenCalled();
    wait(5);
    expect(celebrate).toHaveBeenCalledTimes(1);
  });

  it('is one still puff under Reduce Motion', () => {
    const { fall, blowUp, celebrate, wait } = falling(true);
    fall.start(26);
    fall.then(celebrate);
    wait(5);
    expect(blowUp).toHaveBeenCalledTimes(1);
    expect(celebrate).toHaveBeenCalledTimes(1);
  });

  it('still plays when news of the last hit comes just after the win', () => {
    const { fall, blowUp, celebrate, wait } = falling();
    fall.then(celebrate);
    wait(0.1);
    fall.start(26);
    wait(1);
    expect(celebrate).not.toHaveBeenCalled();
    wait(4);
    expect(blowUp).toHaveBeenCalledTimes(5);
    expect(celebrate).toHaveBeenCalledTimes(1);
  });

  it('celebrates at once when it was beaten before I came back', () => {
    const { fall, breakApart, blowUp, celebrate, wait } = falling();
    fall.then(celebrate);
    wait(0.6);
    expect(celebrate).toHaveBeenCalledTimes(1);
    expect(breakApart).toHaveBeenCalledTimes(1);
    expect(blowUp).not.toHaveBeenCalled();
  });
});
