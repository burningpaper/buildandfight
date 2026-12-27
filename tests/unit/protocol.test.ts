import { describe, expect, it } from 'vitest';
import { parseClient } from '../../shared/protocol.ts';

const move = {
  x: 1, y: 2, angle: 0, vx: 0, vy: 0, boosting: false, boostCharge: 1, grounded: true,
  place: 'hills', firing: false, health: 100, sentAt: 1,
  wheels: [{ mount: 'rearAxle', x: 0, y: 0, angle: 0, compression: 0 }],
};

describe('parseClient', () => {
  it('accepts well-formed messages', () => {
    expect(parseClient(JSON.stringify({ t: 'hello', profile: 'p1', device: 'abc' }))).toEqual({ t: 'hello', profile: 'p1', device: 'abc' });
    expect(parseClient(JSON.stringify({ t: 'move', state: move }))?.t).toBe('move');
    expect(parseClient(JSON.stringify({ t: 'hitBoss', target: 'core', damage: 10 }))?.t).toBe('hitBoss');
  });

  it.each([
    'nope',
    '{}',
    '{"t":"hello","profile":"p3","device":"x"}',
    '{"t":"move","state":{"x":"1"}}',
    JSON.stringify({ t: 'move', state: { ...move, x: null } }),
    JSON.stringify({ t: 'move', state: { ...move, wheels: [{}, {}, {}] } }),
    '{"t":"hitBoss","target":"tail","damage":5}',
    '{"t":"hitBoss","target":"core","damage":-5}',
    '{"t":"openChest","chestId":' + JSON.stringify('x'.repeat(100)) + '}',
    '{"t":"launchMissiles"}',
  ])('rejects %s', (text) => {
    expect(parseClient(text)).toBeNull();
  });
});
