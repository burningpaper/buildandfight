/** Who hears me: with two friends, one dropping out mustn't cut off the other. */
import { describe, expect, it } from 'vitest';
import type { Connection } from '../../client/src/net/connection.ts';
import { RoomClient } from '../../client/src/net/roomClient.ts';
import type { ProfileId } from '../../shared/profile.ts';
import type { MoveState } from '../../shared/protocol.ts';
import type { RobotNews } from '../../shared/robotMessages.ts';

/** Player 1's side of a room with these friends, and what it sent. */
function roomWith(friends: Partial<Record<ProfileId, 'here' | 'dropped'>>) {
  const listeners = new Map<string, (message: unknown) => void>();
  const sent: string[] = [];
  const connection = {
    on: (t: string, listener: (message: unknown) => void) => (listeners.set(t, listener), () => {}),
    onStatus: () => () => {},
    send: ({ t }: { t: string }) => (sent.push(t), true),
  };
  const client = new RoomClient(connection as unknown as Connection);
  const members = [{ profile: 'p1', connected: true }, ...Object.entries(friends).map(([profile, how]) => ({ profile, connected: how === 'here' }))];
  listeners.get('room')!({ room: { code: 'KQXF', members }, you: 'p1', now: 0 });
  client.sendMove({} as MoveState);
  client.sendRobotNews({} as RobotNews);
  return { client, sent };
}

describe('talking to the friends in a room', () => {
  it('goes on while any friend is connected, whichever has dropped out', () => {
    expect(roomWith({ p2: 'dropped', p3: 'here' }).sent).toEqual(['move', 'robotEvents']);
    expect(roomWith({ p2: 'here', p3: 'dropped' }).sent).toEqual(['move', 'robotEvents']);
  });

  it('stops when nobody is there to hear', () => {
    expect(roomWith({ p2: 'dropped', p3: 'dropped' }).sent).toEqual([]);
    expect(roomWith({}).sent).toEqual([]);
  });

  it('lists every friend, but never me', () => {
    expect(roomWith({ p2: 'dropped', p3: 'here' }).client.partners().map((friend) => friend.profile)).toEqual(['p2', 'p3']);
  });
});
