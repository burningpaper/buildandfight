import { describe, expect, it } from 'vitest';
import { REMOTE_DELAY_MS, REMOTE_STALE_MS, RemoteTrack } from '../../client/src/game/remoteTrack.ts';
import { arrowPoints, edgePoint, nameTags } from '../../client/src/ui/partnerArrow.ts';
import type { MoveState } from '../../shared/protocol.ts';

function move(x: number, sentAt: number): MoveState {
  return { x, y: 0, angle: 0, vx: 0, vy: 0, wheels: [], boosting: false, boostCharge: 1, grounded: true, place: 'level', level: 'green-hills', firing: false, health: 100, wrecked: false, steer: 0, height: 0, drillBox: null, respawns: 0, aims: [], shots: [], sentAt };
}

describe('smoothing the other car', () => {
  it('draws it 100 ms behind, between the updates either side', () => {
    const track = new RemoteTrack();
    // Their clock is far from ours; only the spacing matters.
    track.push(move(0, 50_000), 1000);
    track.push(move(1, 50_050), 1050);
    expect(track.sample(1000 + REMOTE_DELAY_MS + 25)!.x).toBeCloseTo(0.5);
  });

  it('places a late update by when it was sent, not when it arrived', () => {
    const track = new RemoteTrack();
    track.push(move(0, 0), 1000);
    track.push(move(1, 50), 1090); // 40 ms late
    track.push(move(2, 100), 1100);
    expect(track.sample(1150)!.x).toBeCloseTo(1);
  });

  it('holds the newest position when updates stop for a moment', () => {
    const track = new RemoteTrack();
    track.push(move(0, 0), 1000);
    track.push(move(3, 50), 1050);
    expect(track.sample(1500)!.x).toBe(3);
  });

  it('gives nothing once they go quiet (closed tab, back in the garage)', () => {
    const track = new RemoteTrack();
    expect(track.sample(0)).toBeNull();
    track.push(move(0, 0), 1000);
    expect(track.sample(1000 + REMOTE_STALE_MS + 1)).toBeNull();
  });

  it('starts afresh when their page reloads and its clock goes back', () => {
    const track = new RemoteTrack();
    track.push(move(0, 90_000), 1000);
    track.push(move(5, 10), 2000);
    expect(track.sample(2000 + REMOTE_DELAY_MS)!.x).toBe(5);
  });
});

describe('the arrow to the other player', () => {
  it('hides when they are on screen', () => {
    expect(edgePoint(400, 300, 800, 600, 50)).toBeNull();
  });

  it('sits on the right edge, pointing right, when they are ahead', () => {
    const p = edgePoint(2000, 300, 800, 600, 50)!;
    expect(p.x).toBeCloseTo(750);
    expect(p.y).toBeCloseTo(300);
    expect(p.angle).toBeCloseTo(0);
  });

  it('stays inside the screen when they are far up and behind', () => {
    const p = edgePoint(-3000, -5000, 800, 600, 50)!;
    expect(p.x).toBeGreaterThanOrEqual(50);
    expect(p.y).toBeCloseTo(50);
    expect(p.angle).toBeLessThan(-Math.PI / 2);
  });

  it('stays below the buttons at the top when they are straight overhead, and low when they are below', () => {
    expect(edgePoint(400, -900, 800, 600, 50, 120)!.y).toBeCloseTo(120);
    expect(edgePoint(400, 1500, 800, 600, 50, 120)!.y).toBeCloseTo(550);
  });
});

describe('arrows to two friends', () => {
  const SIZES = [[1194, 834], [1024, 768], [956, 340], [844, 390], [667, 375], [637, 220]] as const;
  const far = [{ x: 9000, y: 200 }, { x: -9000, y: 200 }, { x: 300, y: -5000 }, { x: 300, y: 5000 }, { x: 9000, y: -7000 }, { x: 9000, y: 7000 }];

  it('never hide each other or go off the screen, wherever the two are', () => {
    for (const [width, height] of SIZES) {
      for (const a of far) {
        for (const b of far) {
          for (const nudge of [0, 40, -40]) {
            const [one, two] = arrowPoints([a, { x: b.x + nudge, y: b.y + nudge }], width, height);
            const apart = Math.abs(one!.x - two!.x) >= 149 || Math.abs(one!.y - two!.y) >= 71;
            expect(apart, JSON.stringify({ width, height, one, two })).toBe(true);
            for (const arrow of [one!, two!]) {
              expect(arrow.x).toBeGreaterThanOrEqual(51);
              expect(arrow.x).toBeLessThanOrEqual(width - 51);
              expect(arrow.y).toBeGreaterThanOrEqual(77);
              expect(arrow.y).toBeLessThanOrEqual(height - 51);
            }
          }
        }
      }
    }
  });

  it('do not jump about when one friend overtakes the other', () => {
    const at = (dy: number) => arrowPoints([{ x: 5000, y: 400 }, { x: 5000, y: 400 + dy }], 1194, 834)[0]!.y;
    expect(Math.abs(at(1) - at(-1))).toBeLessThan(2);
  });

  it('leave a lone arrow where it was, and a friend on the screen without one', () => {
    const lone = edgePoint(5000, 400, 1194, 834, 52, 122);
    expect(arrowPoints([{ x: 5000, y: 400 }], 1194, 834)).toEqual([lone]);
    expect(arrowPoints([{ x: 100, y: 400 }, { x: 5000, y: 400 }, null], 1194, 834)).toEqual([null, lone, null]);
  });
});

describe("names over friends' vehicles", () => {
  const here = { x: 400, y: 300 };
  const arrow = { x: 52, y: 300, angle: Math.PI };

  it('are only needed with two friends, and only for one without an arrow', () => {
    expect(nameTags([here], [null], 834)).toEqual([null]);
    expect(nameTags([here, here], [arrow, null], 834)).toEqual([null, here]);
    expect(nameTags([null, here], [null, null], 834)).toEqual([null, here]);
  });

  it('sit one above the other when the vehicles are side by side, and below the panels', () => {
    const [a, b] = nameTags([{ x: 400, y: 60 }, { x: 420, y: 60 }], [null, null], 834);
    expect(b!.y - a!.y).toBeGreaterThanOrEqual(26);
    expect(a!.y).toBeGreaterThanOrEqual(122);
  });
});
