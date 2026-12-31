import { describe, expect, it } from 'vitest';
import { parseClient } from '../../shared/protocol.ts';

const move = {
  x: 1, y: 2, angle: 0, vx: 0, vy: 0, boosting: false, boostCharge: 1, grounded: true,
  place: 'level', level: 'green-hills', firing: false, health: 100, sentAt: 1,
  wrecked: false, steer: 0, height: 0, drillBox: null, respawns: 0, aims: [0.5], shots: [{ x: 1, y: 2, vx: 3, vy: 4 }],
  wheels: [{ mount: 'rearAxle', x: 0, y: 0, angle: 0, compression: 0 }],
};

describe('parseClient', () => {
  it('accepts well-formed messages', () => {
    expect(parseClient(JSON.stringify({ t: 'hello', profile: 'p1', device: 'abc' }))).toEqual({ t: 'hello', profile: 'p1', device: 'abc' });
    expect(parseClient(JSON.stringify({ t: 'move', state: move }))?.t).toBe('move');
    const walking = { ...move, wheels: [], feet: [{ x: 1, y: 0 }, { x: 2, y: 0.3 }] };
    expect(parseClient(JSON.stringify({ t: 'move', state: walking }))).toEqual({ t: 'move', state: walking });
    const throwing = { ...move, magnet: true, carrying: false, shots: [{ x: 1, y: 2, vx: 3, vy: 4, rock: true }] };
    expect(parseClient(JSON.stringify({ t: 'move', state: throwing }))).toEqual({ t: 'move', state: throwing });
    expect(parseClient(JSON.stringify({ t: 'hitRobot', hit: { level: 'clankosaurus', id: 'boss-core', damage: 10, shell: null } }))?.t).toBe('hitRobot');
    const shining = { ...move, beams: [{ x: 1, y: 2, toX: 20, toY: 3 }], rockets: [{ x: 1, y: 2, vx: 3, vy: 4, target: 'zipbug-1' }, { x: 1, y: 2, vx: 3, vy: 4, target: null }] };
    expect(parseClient(JSON.stringify({ t: 'move', state: shining }))).toEqual({ t: 'move', state: shining });
    const tapping = { ...move, shots: [{ x: 1, y: 2, vx: 3, vy: 4, power: 0.3 }], beams: [{ x: 1, y: 2, toX: 20, toY: 3, power: 1 }] };
    expect(parseClient(JSON.stringify({ t: 'move', state: tapping }))).toEqual({ t: 'move', state: tapping });
    expect(parseClient(JSON.stringify({ t: 'openCache', cacheId: 'under-the-road' }))).toEqual({ t: 'openCache', cacheId: 'under-the-road' });
    expect(parseClient(JSON.stringify({ t: 'setGoal', goal: 'laser', startedAt: 5, extra: 1 }))).toEqual({ t: 'setGoal', goal: 'laser', startedAt: 5 });
    expect(parseClient(JSON.stringify({ t: 'setGoal', goal: null }))).toEqual({ t: 'setGoal', goal: null });
    expect(parseClient(JSON.stringify({ t: 'buildWeapon', weapon: 'laser' }))).toEqual({ t: 'buildWeapon', weapon: 'laser' });
    expect(parseClient(JSON.stringify({ t: 'finishLevel', level: 'green-hills' }))).toEqual({ t: 'finishLevel', level: 'green-hills' });
    expect(parseClient(JSON.stringify({ t: 'ready', ready: true, place: 'level', level: 'green-hills' }))?.t).toBe('ready');
  });

  it.each([
    'nope',
    '{}',
    '{"t":"hello","profile":"../p1","device":"x"}',
    '{"t":"move","state":{"x":"1"}}',
    JSON.stringify({ t: 'move', state: { ...move, x: null } }),
    JSON.stringify({ t: 'move', state: { ...move, wheels: [{}, {}, {}] } }),
    JSON.stringify({ t: 'move', state: { ...move, feet: [{ x: 1 }] } }),
    JSON.stringify({ t: 'move', state: { ...move, feet: Array(3).fill({ x: 1, y: 1 }) } }),
    '{"t":"hitBoss","target":"core","damage":5}',
    '{"t":"hitRobot","hit":{"level":"clankosaurus","id":"boss-core","damage":-5,"shell":null}}',
    '{"t":"openChest","chestId":' + JSON.stringify('x'.repeat(100)) + '}',
    '{"t":"launchMissiles"}',
    '{"t":"finishLevel","level":"atlantis"}',
    '{"t":"ready","ready":true,"place":"hills","level":null}',
    JSON.stringify({ t: 'move', state: { ...move, level: 'atlantis' } }),
    JSON.stringify({ t: 'move', state: { ...move, steer: 5 } }),
    JSON.stringify({ t: 'move', state: { ...move, magnet: 'yes' } }),
    JSON.stringify({ t: 'move', state: { ...move, shots: [{ x: 1, y: 2, vx: 3, vy: 4, rock: 1 }] } }),
    JSON.stringify({ t: 'move', state: { ...move, drillBox: { left: 1 } } }),
    JSON.stringify({ t: 'move', state: { ...move, shots: [{ x: 1 }] } }),
    JSON.stringify({ t: 'move', state: { ...move, shots: [{ x: 1, y: 2, vx: 3, vy: 4, power: 50 }] } }),
    JSON.stringify({ t: 'move', state: { ...move, beams: [{ x: 1, y: 2, toX: 20, toY: 3, power: 'lots' }] } }),
    JSON.stringify({ t: 'move', state: { ...move, rockets: [{ x: 1, y: 2, vx: 3, vy: 4, target: null, power: 0 }] } }),
    JSON.stringify({ t: 'move', state: { ...move, beams: [{ x: 1, y: 2, toX: 3 }] } }),
    JSON.stringify({ t: 'move', state: { ...move, beams: Array(17).fill({ x: 1, y: 2, toX: 3, toY: 4 }) } }),
    JSON.stringify({ t: 'move', state: { ...move, beams: 'pew' } }),
    JSON.stringify({ t: 'move', state: { ...move, rockets: [{ x: 1, y: 2, vx: 3, vy: 4 }] } }),
    JSON.stringify({ t: 'move', state: { ...move, rockets: [{ x: 1, y: 2, vx: 3, vy: 4, target: 'x'.repeat(100) }] } }),
    '{"t":"openCache"}',
    '{"t":"setGoal"}',
    '{"t":"setGoal","goal":"drill"}',
    '{"t":"setGoal","goal":["laser"]}',
    '{"t":"setGoal","goal":"laser","startedAt":"now"}',
    '{"t":"openCache","cacheId":' + JSON.stringify('x'.repeat(100)) + '}',
    '{"t":"buildWeapon","weapon":"cannon"}',
    JSON.stringify({ t: 'move', state: { ...move, shots: Array(100).fill(move.shots[0]) } }),
  ])('rejects %s', (text) => {
    expect(parseClient(text)).toBeNull();
  });
});
