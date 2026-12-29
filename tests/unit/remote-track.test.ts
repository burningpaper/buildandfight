import { describe, expect, it } from 'vitest';
import { REMOTE_DELAY_MS, REMOTE_STALE_MS, RemoteTrack } from '../../client/src/game/remoteTrack.ts';
import { edgePoint } from '../../client/src/ui/partnerArrow.ts';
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
