import { describe, expect, it } from 'vitest';
import { MOST_DELAY_MS, REMOTE_DELAY_MS, REMOTE_STALE_MS, RemoteTrack } from '../../client/src/game/remoteTrack.ts';
import { RideAlong } from '../../client/src/game/rideAlong.ts';
import { arrowPoints, edgePoint, nameTags } from '../../client/src/ui/partnerArrow.ts';
import type { MoveState } from '../../shared/protocol.ts';
import type { Ride } from '../../shared/sim/movers.ts';
import { DISTANCES, Journey, Line, dice, type Distance } from '../support/farAway.ts';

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

describe('smoothing a friend who is far away', () => {
  const FRAME = 1000 / 60;

  /** They drive at a steady 10 m/s, and I look 60 times a second. How far they're drawn each frame, and how far behind, ms. */
  function watch(distances: [Distance, Distance], seconds: number, lostFor?: { from: number; to: number }) {
    const up = new Journey(new Line(distances[0], dice(1)));
    const down = new Journey(new Line(distances[1], dice(2)));
    const track = new RemoteTrack();
    const frames: { now: number; moved: number; behind: number }[] = [];
    let now = 0;
    let sent = -1;
    let last: number | null = null;
    for (let frame = 0; now < seconds * 1000; now = ++frame * FRAME) {
      if (Math.floor(now / 50) > sent) {
        sent = Math.floor(now / 50);
        const state = move(now / 100, 5_000_000 + now);
        up.send(now, () => down.send(now, () => track.push(state, now)));
      }
      const lost = lostFor && now > lostFor.from && now < lostFor.to;
      if (!lost) up.deliver(now);
      down.deliver(now);
      const x = track.sample(now)?.x ?? null;
      if (x !== null && last !== null) frames.push({ now, moved: x - last, behind: now - x * 100 });
      last = x;
    }
    return frames;
  }

  const A_FRAME_M = FRAME / 100;
  const stoodStill = (frames: { moved: number }[]) => frames.filter(({ moved }) => moved < A_FRAME_M * 0.1).length / frames.length;
  const behind = (frames: { behind: number }[]) => frames.map((f) => f.behind).sort((a, b) => a - b)[frames.length >> 1]!;

  it.each(['homeWifi', 'southAfrica'] as const)('%s: a tenth of a second and the journey, as it always was', (name) => {
    const distance = DISTANCES[name];
    const frames = watch([distance, distance], 60).slice(60);
    expect(stoodStill(frames)).toBe(0);
    for (const frame of frames) expect(frame.behind).toBeLessThan(REMOTE_DELAY_MS + distance.roundTrip + 2 * FRAME);
  });

  it('London: learns to hide a stall, and never leaps', () => {
    const { london } = DISTANCES;
    const frames = watch([london, london], 120).slice(60);
    expect(Math.max(...frames.map((f) => f.moved))).toBeLessThan(A_FRAME_M * 1.6);
    const learned = frames.filter((f) => f.now > 20_000);
    expect(stoodStill(learned)).toBeLessThan(0.01);
    expect(behind(learned)).toBeLessThan(london.roundTrip + MOST_DELAY_MS + 2 * FRAME);
  });

  it("a phone's long stalls make it wait, and then hurry, but not fall further and further behind", () => {
    const { phoneToLondon } = DISTANCES;
    const frames = watch([phoneToLondon, phoneToLondon], 120).slice(60);
    expect(Math.max(...frames.map((f) => f.moved))).toBeLessThan(A_FRAME_M * 1.6);
    expect(behind(frames)).toBeLessThan(phoneToLondon.roundTrip + MOST_DELAY_MS + 2 * FRAME);
  });

  it('goes back to a tenth of a second once the line has been good for a while', () => {
    const quiet = { ...DISTANCES.homeWifi, wanders: 0 };
    const frames = watch([quiet, quiet], 60, { from: 5000, to: 5250 });
    const at = (ms: number) => frames.find((f) => f.now >= ms)!.behind;
    expect(at(4000)).toBeLessThan(REMOTE_DELAY_MS + 2 * FRAME);
    expect(at(8000)).toBeGreaterThan(250);
    expect(at(30_000)).toBeLessThan(REMOTE_DELAY_MS + 2 * FRAME);
    expect(Math.min(...frames.map((f) => f.moved))).toBeGreaterThanOrEqual(0);
  });

  it("doesn't play back all it missed after ten seconds in a tunnel", () => {
    const frames = watch([DISTANCES.southAfrica, DISTANCES.southAfrica], 30, { from: 5000, to: 15_000 });
    expect(frames.find((f) => f.now > 15_200)!.behind).toBeLessThan(MOST_DELAY_MS + 100);
  });

  it('has their shots wait for the car, but only when it is further behind than usual', () => {
    const track = new RemoteTrack();
    expect(track.wait(0)).toBe(0);
    for (let t = 0; t <= 1000; t += 50) {
      track.push(move(0, t), t);
      track.sample(t);
      expect(track.wait(t)).toBe(0);
    }
    for (let t = 1017; t < 1300; t += 17) track.sample(t);
    track.push(move(0, 1050), 1300); // a quarter of a second late
    track.push(move(0, 1300), 1300);
    track.sample(1300);
    expect(track.wait(1300)).toBeGreaterThan(150);
  });
});

describe('a friend on something that moves', () => {
  /** A cart at 10 m/s that I see where it is now, and a friend on it that I see half a second late. */
  const cart = (now: number) => ({ placeOf: (ride: Ride) => (ride.id === 'cart' ? { x: now / 100 + ride.x, y: ride.y } : null) });
  const was = (now: number, riding = true): MoveState => ({ ...move((now - 500) / 100 + 1, now), y: 1, ...(riding ? { ride: { id: 'cart', x: 1, y: 1 } } : {}) });
  const settle = (along: RideAlong, riding: boolean, from = 0) => {
    for (let now = from; now < from + 2000; now += 16) along.place(was(now, riding), cart(now), 0.016);
  };

  it('is drawn on it, in the same spot', () => {
    const along = new RideAlong();
    settle(along, true);
    const { x, y } = along.place(was(2000), cart(2000), 0.016);
    expect(x).toBeCloseTo(21, 4);
    expect(y).toBeCloseTo(1, 4);
  });

  it('glides across when they get on or off', () => {
    const along = new RideAlong();
    settle(along, false);
    let last = along.place(was(2000, false), cart(2000), 0.016).x;
    expect(last).toBeCloseTo(16);
    for (let now = 2016; now < 6000; now += 16) {
      const { x } = along.place(was(now, now < 4000), cart(now), 0.016);
      expect(Math.abs(x - last - 0.16)).toBeLessThan(0.7); // 5 m in all
      last = x;
    }
    expect(last).toBeCloseTo((5984 - 500) / 100 + 1, 2);
  });

  it('is left alone on the ground, on a ride this level has not got, or on one that has gone round again', () => {
    const along = new RideAlong();
    expect(along.place(move(5, 0), cart(0), 0.016).x).toBe(5);
    expect(along.place({ ...move(5, 0), ride: { id: 'no-such-cart', x: 0, y: 0 } }, cart(0), 0.016).x).toBe(5);
    expect(along.place({ ...move(5, 0), ride: { id: 'cart', x: 0, y: 0 } }, cart(-9000), 0.016).x).toBe(5);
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
