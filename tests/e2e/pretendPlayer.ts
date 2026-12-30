import type { LevelId } from '../../shared/level/levels.ts';
import { WebSocket } from 'ws';
import { SOCKET_PATH } from '../../shared/config.ts';
import { demoBuild } from '../../shared/build.ts';
import type { ProfileId } from '../../shared/profile.ts';
import type { ClientMessage, ServerMessage } from '../../shared/protocol.ts';

/** A player with no screen, who talks to the server directly. */
export class PretendPlayer {
  private readonly inbox: ServerMessage[] = [];
  private constructor(private readonly socket: WebSocket) {
    socket.on('message', (data) => this.inbox.push(JSON.parse(String(data)) as ServerMessage));
  }

  static async connect(baseURL: string, profile: ProfileId): Promise<PretendPlayer> {
    const socket = new WebSocket(baseURL.replace(/^http/, 'ws') + SOCKET_PATH);
    const player = new PretendPlayer(socket);
    await new Promise((resolve, reject) => socket.once('open', resolve).once('error', reject));
    player.say({ t: 'hello', profile, device: `pretend-${profile}` });
    await player.hears((m) => m.t === 'profile');
    return player;
  }

  say(message: ClientMessage): void {
    this.socket.send(JSON.stringify(message));
  }

  /** Waits for a message like this, or finds one already here. */
  async hears(wanted: (message: ServerMessage) => boolean, seconds = 10): Promise<ServerMessage> {
    for (const end = Date.now() + seconds * 1000; Date.now() < end; ) {
      const found = this.inbox.filter(wanted).at(-1);
      if (found) return found;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    throw new Error('the server never said it');
  }

  leave(): void {
    this.socket.close();
  }
}

/** Player 1 has finished every level up to the arena, so it's open. */
export const openTheArena = (baseURL: string): Promise<void> => finishLevels(baseURL, ['green-hills', 'dusty-dunes', 'frozen-peak', 'cloud-islands', 'moon-base']);

/** The same, for Big Grudge's stadium. */
export const openTheStadium = (baseURL: string): Promise<void> => finishLevels(baseURL, ['green-hills', 'dusty-dunes', 'frozen-peak', 'giants-playroom']);

async function finishLevels(baseURL: string, levels: readonly LevelId[]): Promise<void> {
  const player = await PretendPlayer.connect(baseURL, 'p1');
  for (const level of levels) {
    player.say({ t: 'finishLevel', level });
    await player.hears((m) => m.t === 'collection' && m.collection.finishedLevels.includes(level));
  }
  player.leave();
}

/** Player 1's vehicle as it is in a new game, whatever the tests before this one built. */
export async function startingBuild(baseURL: string): Promise<void> {
  const player = await PretendPlayer.connect(baseURL, 'p1');
  const build = demoBuild();
  player.say({ t: 'build', build });
  // Asking who we are again: the answer comes after the build is saved.
  player.say({ t: 'hello', profile: 'p1', device: 'pretend-p1' });
  await player.hears((m) => m.t === 'profile' && JSON.stringify(m.profile.build.parts) === JSON.stringify(build.parts));
  player.leave();
}
