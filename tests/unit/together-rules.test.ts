import { describe, expect, it } from 'vitest';
import { friendsIn, listNames } from '../../client/src/game/friends.ts';
import { GarageReady, stillBuilding } from '../../client/src/game/garageReady.ts';
import type { RoomClient } from '../../client/src/net/roomClient.ts';
import { freePlace, partnerLines } from '../../client/src/ui/partnerStrip.ts';
import { defaultProfile } from '../../shared/profile.ts';
import type { RoomMember } from '../../shared/protocol.ts';
import { ownedParts } from '../../shared/rules/collection.ts';
import { parseResume } from '../../client/src/net/resume.ts';

function partner(changes: Partial<RoomMember> = {}): RoomMember {
  const p = defaultProfile('p2');
  return { profile: 'p2', name: 'Sam', colour: p.colour, difficulty: 'hard', ready: false, connected: true, place: 'garage', level: null, finishedLevels: [], build: p.build, ...changes };
}

const mine = ownedParts(defaultProfile('p1'));

describe('leaving the garage together', () => {
  const third = (changes: Partial<RoomMember> = {}) => partner({ profile: 'p3', name: 'Robin', ...changes });
  const waitingFor = (...friends: RoomMember[]) => stillBuilding(friends).map((friend) => friend.name);

  it('waits for a friend who is still building', () => {
    expect(waitingFor(partner())).toEqual(['Sam']);
  });

  it('goes when the friend is ready, away exploring, dropped out, or gone', () => {
    expect(waitingFor(partner({ ready: true }))).toEqual([]);
    expect(waitingFor(partner({ place: 'level', level: 'green-hills' }))).toEqual([]);
    expect(waitingFor(partner({ connected: false }))).toEqual([]);
    expect(waitingFor()).toEqual([]);
  });

  it('waits for both of two friends, then only for the slow one', () => {
    expect(waitingFor(partner(), third())).toEqual(['Sam', 'Robin']);
    expect(waitingFor(partner({ ready: true }), third())).toEqual(['Robin']);
    expect(waitingFor(partner({ ready: true }), third({ connected: false }))).toEqual([]);
  });

  /** A garage with this player, whose friends change as told. */
  function garage(...first: RoomMember[]) {
    let friends = first;
    let changed = () => {};
    const said: (string | null)[] = [];
    const ready: boolean[] = [];
    let gone = 0;
    const room = { partners: () => friends, setReady: (r: boolean) => ready.push(r), onChange: (l: () => void) => ((changed = l), () => {}) };
    const go = new GarageReady(room as unknown as RoomClient, { setWaiting: (label) => said.push(label) }, () => gone++);
    return { go, said, ready, gone: () => gone, now: (...next: RoomMember[]) => ((friends = next), changed()) };
  }

  it('says who it is waiting for, and goes when the last is ready', () => {
    const { go, said, ready, gone, now } = garage(partner(), third());
    go.tapGo();
    expect(said.at(-1)).toBe('Waiting for Sam and Robin…');
    now(partner({ ready: true }), third());
    expect(said.at(-1)).toBe('Waiting for Robin…');
    expect(gone()).toBe(0);
    now(partner({ ready: true }), third({ ready: true }));
    expect(gone()).toBe(1);
    expect(ready).toEqual([false, true]);
  });

  it('waits for a third player who joins while we wait', () => {
    const { go, said, now } = garage(partner());
    go.tapGo();
    now(partner({ ready: true }), third());
    expect(said.at(-1)).toBe('Waiting for Robin…');
  });

  it('goes at once with nobody to wait for, and never says it was ready', () => {
    const { go, ready, gone } = garage(partner({ ready: true }));
    go.tapGo();
    expect(gone()).toBe(1);
    expect(ready).toEqual([false]);
  });
});

describe('what the partner strip says', () => {
  it('says they are building, and what they have that you do not', () => {
    expect(partnerLines(partner(), mine)).toEqual({ title: 'Sam is building too', line: 'Their vehicle changes as they build.' });
    const withDrill = partner({ build: { ...partner().build, parts: { ...partner().build.parts, nose: 'drill' } } });
    expect(partnerLines(withDrill, mine).line).toBe("They found the drill. You haven't yet.");
    const withLaser = partner({ build: { ...partner().build, parts: { ...partner().build.parts, bonnet: 'laser' } } });
    expect(partnerLines(withLaser, mine).line).toBe("They built the laser cannon. You haven't yet.");
    const onMonsterWheels = partner({ build: { ...partner().build, parts: { ...partner().build.parts, frontAxle: 'monster' } } });
    expect(partnerLines(onMonsterWheels, mine).line).toBe("They won the monster wheel. You haven't yet.");
  });

  it('follows them from ready to exploring to dropping out', () => {
    expect(partnerLines(partner({ ready: true }), mine).title).toBe('Sam is ready!');
    expect(partnerLines(partner({ place: 'level', level: 'green-hills' }), mine).title).toBe('Sam is out exploring');
    expect(partnerLines(partner({ connected: false }), mine).title).toBe('Sam dropped out');
  });

  it('offers a free place until there are three players', () => {
    expect(freePlace(0)).toBe('2 more can join:');
    expect(freePlace(1)).toBe('One more can join:');
    expect(freePlace(2)).toBeNull();
  });
});

describe('naming friends', () => {
  it('reads like a sentence for one, two or three', () => {
    expect(listNames(['Sam'])).toBe('Sam');
    expect(listNames(['You', 'Sam'])).toBe('You and Sam');
    expect(listNames(['You', 'Sam', 'Robin'])).toBe('You, Sam and Robin');
  });

  it('counts only connected friends in this level', () => {
    const here = partner({ place: 'level', level: 'green-hills' });
    const elsewhere = partner({ profile: 'p3', place: 'level', level: 'dusty-dunes' });
    expect(friendsIn('green-hills', [here, elsewhere])).toEqual([here]);
    expect(friendsIn('green-hills', [{ ...here, connected: false }])).toEqual([]);
  });
});

describe('remembering a game for a reload', () => {
  it('reads back a good save', () => {
    expect(parseResume({ profile: 'p2', code: 'kqxf', place: 'level', level: 'green-hills', checkpoint: 2, lives: 3 })).toEqual({
      profile: 'p2',
      code: 'KQXF',
      place: 'level',
      level: 'green-hills',
      checkpoint: 2,
      lives: 3,
    });
  });

  it('reads a save from before levels existed as Green Hills', () => {
    expect(parseResume({ profile: 'p2', code: 'KQXF', place: 'hills', checkpoint: 2 })).toMatchObject({ place: 'level', level: 'green-hills' });
  });

  it('has every life when it says nothing sensible about them', () => {
    const lives = (saved: unknown) => parseResume({ profile: 'p1', code: 'KQXF', place: 'level', level: 'green-hills', checkpoint: 1, lives: saved })!.lives;
    expect([undefined, 'lots', 99, -1, 2.5].map(lives)).toEqual([5, 5, 5, 5, 5]);
    expect([0, 1, 5].map(lives)).toEqual([0, 1, 5]);
  });

  it('ignores anything odd', () => {
    expect(parseResume(null)).toBeNull();
    expect(parseResume({ profile: 'P4', code: 'KQXF', place: 'hills', checkpoint: 0 })).toBeNull();
    expect(parseResume({ profile: 'p1', code: 'KO', place: 'hills', checkpoint: 0 })).toBeNull();
    expect(parseResume({ profile: 'p1', code: 'KQXF', place: 'moon', checkpoint: 0 })).toBeNull();
    expect(parseResume({ profile: 'p1', code: 'KQXF', place: 'garage', checkpoint: -4 })!.checkpoint).toBe(0);
    expect(parseResume({ profile: 'p1', code: 'KQXF', place: 'level', level: 'atlantis', checkpoint: 0 })!.level).toBe('green-hills');
  });
});
