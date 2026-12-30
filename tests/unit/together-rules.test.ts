import { describe, expect, it } from 'vitest';
import { partnerLetsUsGo } from '../../client/src/game/garageReady.ts';
import { partnerLines } from '../../client/src/ui/partnerStrip.ts';
import { defaultProfile } from '../../shared/profile.ts';
import type { RoomMember } from '../../shared/protocol.ts';
import { ownedParts } from '../../shared/rules/collection.ts';
import { parseResume } from '../../client/src/net/resume.ts';

function partner(changes: Partial<RoomMember> = {}): RoomMember {
  const p = defaultProfile('p2');
  return { profile: 'p2', name: 'Sam', colour: p.colour, ready: false, connected: true, place: 'garage', level: null, finishedLevels: [], build: p.build, ...changes };
}

const mine = ownedParts(defaultProfile('p1'));

describe('leaving a two-player garage', () => {
  it('waits for a partner who is still building', () => {
    expect(partnerLetsUsGo(partner())).toBe(false);
  });

  it('goes when the partner is ready, away exploring, dropped out, or gone', () => {
    expect(partnerLetsUsGo(partner({ ready: true }))).toBe(true);
    expect(partnerLetsUsGo(partner({ place: 'level', level: 'green-hills' }))).toBe(true);
    expect(partnerLetsUsGo(partner({ connected: false }))).toBe(true);
    expect(partnerLetsUsGo(null)).toBe(true);
  });
});

describe('what the partner strip says', () => {
  it('says they are building, and what they have that you do not', () => {
    expect(partnerLines(partner(), mine)).toEqual({ title: 'Sam is building too', line: 'Their vehicle changes as they build.' });
    const withDrill = partner({ build: { ...partner().build, parts: { ...partner().build.parts, nose: 'drill' } } });
    expect(partnerLines(withDrill, mine).line).toBe("They found the drill. You haven't yet.");
    const withLaser = partner({ build: { ...partner().build, parts: { ...partner().build.parts, bonnet: 'laser' } } });
    expect(partnerLines(withLaser, mine).line).toBe("They built the laser cannon. You haven't yet.");
  });

  it('follows them from ready to exploring to dropping out', () => {
    expect(partnerLines(partner({ ready: true }), mine).title).toBe('Sam is ready!');
    expect(partnerLines(partner({ place: 'level', level: 'green-hills' }), mine).title).toBe('Sam is out exploring');
    expect(partnerLines(partner({ connected: false }), mine).title).toBe('Sam dropped out');
    expect(partnerLines(null, mine).title).toBe('Playing on your own');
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
    expect(parseResume({ profile: 'p4', code: 'KQXF', place: 'hills', checkpoint: 0 })).toBeNull();
    expect(parseResume({ profile: 'p1', code: 'KO', place: 'hills', checkpoint: 0 })).toBeNull();
    expect(parseResume({ profile: 'p1', code: 'KQXF', place: 'moon', checkpoint: 0 })).toBeNull();
    expect(parseResume({ profile: 'p1', code: 'KQXF', place: 'garage', checkpoint: -4 })!.checkpoint).toBe(0);
    expect(parseResume({ profile: 'p1', code: 'KQXF', place: 'level', level: 'atlantis', checkpoint: 0 })!.level).toBe('green-hills');
  });
});
