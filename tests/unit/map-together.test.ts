import { describe, expect, it } from 'vitest';
import { mapView, newPick, playedAt, restartReachesWinners } from '../../client/src/game/mapTogether.ts';
import type { RoomMember } from '../../shared/protocol.ts';
import { PLAYER_COLOURS } from '../../shared/names.ts';
import { emptyBuild } from '../../shared/build.ts';

function partner(over: Partial<RoomMember> = {}): RoomMember {
  return {
    profile: 'p2',
    name: 'Sam',
    colour: '#3d8bff',
    difficulty: 'hard', ready: false,
    connected: true,
    place: 'map',
    level: null,
    finishedLevels: [],
    build: emptyBuild(),
    ...over,
  };
}

describe('the map alone', () => {
  it('opens the first level for a new player, and nothing is finished', () => {
    const view = mapView([], [], 'hard');
    expect([...view.open]).toEqual(['green-hills']);
    expect(view.finished.size).toBe(0);
    expect(view.friends).toEqual([]);
  });

  it('marks finished levels', () => {
    expect(mapView(['green-hills'], [], 'hard').finished.has('green-hills')).toBe(true);
  });
});

describe('the map together', () => {
  it("shares the other player's opened levels, but not their finished marks", () => {
    const view = mapView([], [partner({ finishedLevels: ['green-hills'] })], 'hard');
    expect(view.open.has('green-hills')).toBe(true);
    expect(view.finished.size).toBe(0);
  });

  it('shows where the other player is driving', () => {
    expect(mapView([], [partner({ place: 'level', level: 'green-hills' })], 'hard').friends).toEqual([{ name: 'Sam', colour: '#3d8bff', level: 'green-hills' }]);
  });

  it("doesn't put them on a stop while they're on the map or in the garage", () => {
    expect(mapView([], [partner({ place: 'garage', level: null })], 'hard').friends[0]!.level).toBeNull();
  });

  it('leaves out a player who has dropped out', () => {
    expect(mapView([], [partner({ connected: false })], 'hard').friends).toEqual([]);
  });

  it('shows both friends, and a level opened by either', () => {
    const third = partner({ profile: 'p3', name: 'Robin', colour: PLAYER_COLOURS.p3, place: 'level', level: 'dusty-dunes', finishedLevels: ['green-hills'] });
    const view = mapView([], [partner({ place: 'level', level: 'green-hills' }), third], 'hard');
    expect(view.friends.map(({ name, level }) => [name, level])).toEqual([['Sam', 'green-hills'], ['Robin', 'dusty-dunes']]);
    expect(view.open.has('dusty-dunes')).toBe(true);
  });
});

describe('following a pick', () => {
  it('ignores the pick from the last trip', () => {
    expect(newPick({ level: 'green-hills', by: 'p2', n: 3 }, 3)).toBeNull();
  });

  it('follows a new one', () => {
    const pick = { level: 'green-hills' as const, by: 'p2' as const, n: 4 };
    expect(newPick(pick, 3)).toBe(pick);
  });

  it('has nothing to follow before anyone picks', () => {
    expect(newPick(null, 0)).toBeNull();
  });
});

describe('the level started again while your win card is up', () => {
  it("leaves you your win when it's the other player's doing", () => {
    expect(restartReachesWinners('green-hills', false)).toBe(false);
  });

  it('takes you along when you asked for it', () => {
    expect(restartReachesWinners('green-hills', true)).toBe(true);
  });

  it("is a new boss fight for both, whoever tapped Play again", () => {
    expect(restartReachesWinners('clankosaurus', false)).toBe(true);
    expect(restartReachesWinners('clankosaurus', true)).toBe(true);
  });
});

describe('how hard it is', () => {
  const sam = partner({ difficulty: 'easy' });
  const robin = partner({ profile: 'p3', name: 'Robin', difficulty: 'medium' });

  it('needs no explaining alone', () => {
    expect(mapView([], [], 'easy')).toMatchObject({ difficulty: 'easy', playedAt: null, robotsAt: 'easy' });
  });

  it('together names whoever makes it easier', () => {
    expect(mapView([], [sam], 'hard')).toMatchObject({ difficulty: 'hard', playedAt: 'Playing on Easy, because Sam is', robotsAt: 'easy' });
    expect(playedAt('medium', [partner()])).toBe('Playing on Medium, because you are');
    expect(playedAt('hard', [sam, partner({ name: 'Alex', difficulty: 'easy' })])).toBe('Playing on Easy, because Sam and Alex are');
    expect(playedAt('easy', [sam, robin])).toBe('Playing on Easy, because you and Sam are');
  });

  it('together at the same one blames nobody', () => {
    expect(playedAt('medium', [robin])).toBe("You're both playing on Medium");
    expect(playedAt('hard', [partner(), partner()])).toBe("You're all playing on Hard");
  });

  it('still counts a friend whose Wi-Fi has dropped, as the server does', () => {
    expect(playedAt('hard', [partner({ difficulty: 'easy', connected: false })])).toBe('Playing on Easy, because Sam is');
  });
});
