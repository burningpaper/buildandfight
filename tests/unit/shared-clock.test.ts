/** The time both devices' trains and lifts keep to: the game server's. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Connection } from '../../client/src/net/connection.ts';
import { RoomClient } from '../../client/src/net/roomClient.ts';
import { Rooms } from '../../server/rooms.ts';
import { makeServer } from '../support/fakeServer.ts';

const DEVICE_TIME = 1_800_000_000_000;

function client() {
  const listeners = new Map<string, (message: unknown) => void>();
  let status: (s: string) => void = () => {};
  const connection = {
    on: (type: string, listener: (message: unknown) => void) => listeners.set(type, listener),
    onStatus: (listener: (s: string) => void) => (status = listener),
    send: () => {},
  };
  const room = new RoomClient(connection as unknown as Connection);
  return { room, hear: (now: unknown) => listeners.get('room')!({ room: null, you: 'p1', now }), drop: () => status('closed') };
}

describe("the server's clock", () => {
  beforeEach(() => void vi.useFakeTimers({ now: DEVICE_TIME, toFake: ['Date'] }));
  afterEach(() => void vi.useRealTimers());

  it('is told to everyone in a room', async () => {
    const { server, device } = await makeServer();
    server.rooms = new Rooms({ loadProfile: (id) => server['profiles'].load(id), now: () => DEVICE_TIME });
    const one = device();
    await one.say({ t: 'hello', profile: 'p1', device: 'a' });
    await one.say({ t: 'createRoom' });
    expect(one.last('room')!.now).toBe(DEVICE_TIME);
  });

  it('is what a device goes by, however wrong its own is', () => {
    const { room, hear } = client();
    expect(room.sharedSeconds()).toBeNull();
    hear(DEVICE_TIME + 90_000);
    vi.setSystemTime(DEVICE_TIME + 2_000);
    expect(room.sharedSeconds()).toBe(DEVICE_TIME / 1000 + 92);
  });

  it('trusts the message that took the least time to arrive', () => {
    const { room, hear } = client();
    hear(DEVICE_TIME - 400);
    hear(DEVICE_TIME - 20);
    hear(DEVICE_TIME - 700);
    expect(room.sharedSeconds()).toBe((DEVICE_TIME - 20) / 1000);
  });

  it('is not known from a server too old to say, or after the connection drops', () => {
    const { room, hear, drop } = client();
    hear(undefined);
    expect(room.sharedSeconds()).toBeNull();
    hear(DEVICE_TIME);
    drop();
    expect(room.sharedSeconds()).toBeNull();
  });
});
