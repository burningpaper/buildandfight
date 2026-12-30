/** What the players see and hear of the weapons they build. */
import { describe, expect, it } from 'vitest';
import { FRIEND_GAIN, cuesFor } from '../../client/src/audio/cues.ts';
import { actionsFor } from '../../client/src/ui/driveButtons.ts';
import { pieceFind } from '../../client/src/ui/foundPart.ts';
import { pieceUrl } from '../../client/src/ui/pieceArt.ts';
import { PIECE_IDS } from '../../shared/pieces.ts';
import type { ExploreEvent } from '../../shared/sim/exploreRun.ts';

const heard = (...events: object[]) => cuesFor(events as ExploreEvent[], () => undefined).map(({ sound, gain }) => (gain ? `${sound} ${gain}` : sound));
const beam = { type: 'beamFired', x: 0, y: 0, toX: 9, toY: 0, hits: [] };

describe('the sounds of a laser cannon and a rocket launcher', () => {
  it('a beam, and one clang however many robots it goes through', () => {
    const hit = { targetId: 'a', damage: 10, x: 5, y: 0 };
    expect(heard(beam)).toEqual(['laser']);
    expect(heard({ ...beam, hits: [hit, hit, hit] })).toEqual(['laser', 'clang']);
  });

  it('stopped by a shield, a ting and no clang', () => {
    expect(heard({ ...beam, hits: [{ targetId: 'a', damage: 10, x: 5, y: 0 }] }, { type: 'robotBlocked', x: 5, y: 0 })).toEqual(['laser', 'ting']);
  });

  it('a rocket goes off with a blast, or only a thud before it is armed', () => {
    const burst = { type: 'rocketBurst', x: 0, y: 0, hits: [] };
    expect(heard({ type: 'rocketLaunched', x: 0, y: 0 }, { ...burst, armed: true }, { ...burst, armed: false })).toEqual(['launch', 'blast', 'thud']);
  });

  it("a friend's are quieter", () => {
    expect(heard({ ...beam, friend: true })).toEqual([`laser ${FRIEND_GAIN}`]);
  });
});

describe('the Fire button', () => {
  it.each(['cannon', 'laser', 'launcher'] as const)('is there with a %s, and wears its picture', (gun) => {
    expect(actionsFor({ parts: { middle: gun }, springs: {} })).toEqual([{ control: 'fire', label: 'Fire', part: gun }]);
  });

  it('is only one button for two kinds of gun', () => {
    expect(actionsFor({ parts: { middle: 'laser', bonnet: 'launcher' }, springs: {} })).toHaveLength(1);
  });
});

describe('the card for a piece', () => {
  it('counts the pieces of its own weapon only', () => {
    expect(pieceFind('laser-2', ['laser-2', 'laser-1', 'launcher-1'])).toMatchObject({ name: 'Mirror', does: 'Piece 2 of 4 for the laser cannon' });
  });

  it('offers to build it with the last one', () => {
    expect(pieceFind('laser-4', ['laser-1', 'laser-2', 'laser-3', 'laser-4'])).toMatchObject({ does: "That's every piece of the laser cannon!", now: 'Build it now' });
  });

  it('has a picture for every piece', () => {
    for (const piece of PIECE_IDS) expect(pieceUrl(piece)).toMatch(/^data:image\/svg/);
  });
});
