/** A GameServer with fake devices, for testing message handling without a network. */
import { mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { GameServer, type Session } from '../../server/gameServer.ts';
import { ProfileStore } from '../../server/profileStore.ts';
import { writeThrough } from '../../server/saveFiles.ts';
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

/** `random` decides what's in the caches: always 0 is the first piece still missing of the weapon worked towards. */
export async function makeServer(dir?: string, random: () => number = () => 0): Promise<{ server: GameServer; dir: string; device(): FakeDevice }> {
  const dataDir = dir ?? (await tempDir());
  const store = new ProfileStore(dataDir);
  await store.prepare();
  const server = new GameServer(store, null, random);
  return {
    server,
    dir: dataDir,
    device: () => deviceOn(server),
  };
}

export function deviceOn(server: GameServer): FakeDevice {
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
}

/** A disk that can be filled: then only half of a file fits, as on a real one. */
export function fullDisk() {
  const disk = {
    full: false,
    async write(file: string, text: string): Promise<void> {
      if (!disk.full) return writeThrough(file, text);
      await writeThrough(file, text.slice(0, text.length / 2));
      throw Object.assign(new Error('ENOSPC: no space left on device'), { code: 'ENOSPC' });
    },
  };
  return disk;
}

/** A fake clock: jobs run in order, at their own time, and may schedule more. */
export function fakeTimers() {
  let now = 0;
  let pending: { at: number; fn: () => void }[] = [];
  return {
    now: () => now,
    pending: () => pending.length,
    schedule(fn: () => void, ms: number) {
      const job = { at: now + ms, fn };
      pending.push(job);
      return () => {
        pending = pending.filter((j) => j !== job);
      };
    },
    advance(ms: number) {
      const end = now + ms;
      for (;;) {
        const next = pending.filter((j) => j.at <= end).sort((a, b) => a.at - b.at)[0];
        if (!next) break;
        pending = pending.filter((j) => j !== next);
        now = next.at;
        next.fn();
      }
      now = end;
    },
  };
}
