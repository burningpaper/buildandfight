/** A GameServer with fake devices, for testing message handling without a network. */
import { mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { GameServer, type Session } from '../../server/gameServer.ts';
import { ProfileStore } from '../../server/profileStore.ts';
import type { ClientMessage, ServerMessage } from '../../shared/protocol.ts';

export interface FakeDevice {
  session: Session;
  inbox: ServerMessage[];
  say(message: ClientMessage | string): Promise<void>;
  last<T extends ServerMessage['t']>(type: T): Extract<ServerMessage, { t: T }> | undefined;
  closed: boolean;
}

export async function tempDir(): Promise<string> {
  return mkdtemp(path.join(os.tmpdir(), 'build-and-fight-'));
}

export async function makeServer(dir?: string): Promise<{ server: GameServer; dir: string; device(): FakeDevice }> {
  const dataDir = dir ?? (await tempDir());
  const server = new GameServer(new ProfileStore(dataDir));
  return {
    server,
    dir: dataDir,
    device() {
      const inbox: ServerMessage[] = [];
      const device: FakeDevice = {
        inbox,
        closed: false,
        session: server.connect({
          send: (text) => inbox.push(JSON.parse(text) as ServerMessage),
          close: () => {
            device.closed = true;
          },
        }),
        say: (message) => server.receive(device.session, typeof message === 'string' ? message : JSON.stringify(message)),
        last: (type) => [...inbox].reverse().find((m) => m.t === type) as never,
      };
      return device;
    },
  };
}
