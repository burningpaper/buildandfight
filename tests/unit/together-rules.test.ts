import { describe, expect, it } from 'vitest';
import { partnerLetsUsGo } from '../../client/src/game/garageReady.ts';
import { partnerLines } from '../../client/src/ui/partnerStrip.ts';
import { defaultProfile } from '../../shared/profile.ts';
import type { RoomMember } from '../../shared/protocol.ts';
import { ownedParts } from '../../shared/rules/collection.ts';

function partner(changes: Partial<RoomMember> = {}): RoomMember {
  const p = defaultProfile('p2');
  return { profile: 'p2', name: 'Sam', colour: p.colour, ready: false, connected: true, place: 'garage', build: p.build, ...changes };
}

const mine = ownedParts(defaultProfile('p1'));

describe('leaving a two-player garage', () => {
  it('waits for a partner who is still building', () => {
    expect(partnerLetsUsGo(partner())).toBe(false);
  });

  it('goes when the partner is ready, away exploring, dropped out, or gone', () => {
    expect(partnerLetsUsGo(partner({ ready: true }))).toBe(true);
    expect(partnerLetsUsGo(partner({ place: 'hills' }))).toBe(true);
    expect(partnerLetsUsGo(partner({ connected: false }))).toBe(true);
    expect(partnerLetsUsGo(null)).toBe(true);
  });
});

describe('what the partner strip says', () => {
  it('says they are building, and what they have that you do not', () => {
    expect(partnerLines(partner(), mine)).toEqual({ title: 'Sam is building too', line: 'Their vehicle changes as they build.' });
    const withDrill = partner({ build: { ...partner().build, parts: { ...partner().build.parts, nose: 'drill' } } });
    expect(partnerLines(withDrill, mine).line).toBe("They found the drill. You haven't yet.");
  });

  it('follows them from ready to exploring to dropping out', () => {
    expect(partnerLines(partner({ ready: true }), mine).title).toBe('Sam is ready!');
    expect(partnerLines(partner({ place: 'hills' }), mine).title).toBe('Sam is out exploring');
    expect(partnerLines(partner({ connected: false }), mine).title).toBe('Sam dropped out');
    expect(partnerLines(null, mine).title).toBe('Playing on your own');
  });
});
