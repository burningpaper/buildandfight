/**
 * The one WebSocket to the server. It reconnects by itself (Wi-Fi blinks,
 * Safari sleeps), and messages sent while it is down wait in a short queue.
 * Position updates are never queued: an old position is worse than none.
 */
import { SOCKET_PATH } from '../../../shared/config.ts';
import { backToTheDoor } from './atTheDoor.ts';
import { parseServer, type ClientMessage, type ServerMessage } from '../../../shared/protocol.ts';

export type ConnectionStatus = 'connecting' | 'open' | 'closed';
type Handler<T extends ServerMessage['t']> = (message: Extract<ServerMessage, { t: T }>) => void;

const MAX_QUEUE = 50;
/** Friends are waiting while we try to get back, and there are only three of us to bother the server. */
const LONGEST_RETRY_MS = 2000;

type MessageTypes = ReadonlySet<ClientMessage['t']>;

/** The server has something to say to these, always. */
const ALWAYS_ANSWERED: MessageTypes = new Set<ClientMessage['t']>(['listPlayers', 'hello']);
/**
 * An internet connection can die without either end being told, and then it
 * looks open for minutes. If one of those gets no answer, and nothing else is
 * heard for this long either, we stop believing in it and make a new one.
 */
const NO_ANSWER_MS = 8000;

/**
 * Hidden for longer than this, the server may have given up on us (it does
 * after 20 to 30 seconds of silence), and a sleeping iPad doesn't notice.
 */
const LONG_SLEEP_MS = 20_000;

/**
 * No use after a reconnect. The first four are sent many times a second and
 * only true for a moment. Starting a level again, or picking one, would by then
 * interrupt whatever the others have gone on to do. RoomClient says where
 * we are again itself, and ProfileClient does the same with a build, a
 * difficulty, a goal and what's left in the weapons. A reload that overtook
 * that would fill a weapon the server thinks is fuller than it is. Starting the whole game again, and changing who the
 * players are, happen while you watch or not at all.
 */
const STALE_IF_LATE: MessageTypes = new Set<ClientMessage['t']>(['move', 'robots', 'robotEvents', 'hitRobot', 'restartLevel', 'pickLevel', 'ready', 'build', 'setDifficulty', 'setGoal', 'makeCharge', 'reload', 'ammoLeft', 'startOver', 'newPlayer', 'rename', 'deletePlayer', 'goodbye', 'listPlayers']);

/** The server ignores these from someone who isn't in a room. */
const ONLY_IN_ROOM: MessageTypes = new Set<ClientMessage['t']>(['move', 'robots', 'robotEvents', 'hitRobot', 'restartLevel', 'pickLevel', 'ready', 'rockSmashed']);

/**
 * These count without a room, but are better in one: the others hear
 * about a find, and may be the one who has the level open.
 */
const BETTER_IN_ROOM: MessageTypes = new Set<ClientMessage['t']>(['openChest', 'openCache', 'buildWeapon', 'finishLevel']);

export class Connection {
  private socket: WebSocket | null = null;
  /** The connection from before a long sleep, closed once the new one has taken its place. */
  private oldSocket: WebSocket | null = null;
  private queue: ClientMessage[] = [];
  /** We were in a room when the connection dropped, and aren't back in it yet. */
  private outOfRoom = false;
  private hiddenAt: number | null = null;
  private readonly handlers = new Map<string, Set<(m: ServerMessage) => void>>();
  private readonly statusListeners = new Set<(s: ConnectionStatus) => void>();
  private readonly openListeners = new Set<() => void>();
  private retryDelay = 500;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  /** Running while we wait to hear something, anything, from the server. */
  private answerTimer: ReturnType<typeof setTimeout> | null = null;
  status: ConnectionStatus = 'closed';

  constructor(private readonly url = defaultUrl()) {}

  start(): void {
    if (this.socket) return;
    this.setStatus('connecting');
    let socket: WebSocket;
    try {
      socket = new WebSocket(this.url);
    } catch (error) {
      console.error('[net] could not open a connection:', error);
      this.scheduleRetry();
      return;
    }
    this.socket = socket;
    // After a long sleep there's a new socket, and what the old one says no longer matters.
    const isCurrent = () => this.socket === socket;
    socket.addEventListener('open', () => {
      if (!isCurrent()) return;
      this.retryDelay = 500;
      this.setStatus('open');
      for (const listener of this.openListeners) listener();
      this.sendQueue();
      if (!this.outOfRoom) this.closeOldSocket();
    });
    socket.addEventListener('message', (event) => {
      if (!isCurrent()) return;
      this.stopWaitingForAnswer();
      const message = parseServer(String(event.data));
      if (!message) {
        console.warn('[net] dropped an unreadable message from the server');
        return;
      }
      for (const handler of this.handlers.get(message.t) ?? []) handler(message);
    });
    socket.addEventListener('close', () => {
      if (!isCurrent()) return;
      const neverOpened = this.status === 'connecting';
      this.socket = null;
      this.stopWaitingForAnswer();
      this.setStatus('closed');
      if (neverOpened) void backToTheDoor();
      this.scheduleRetry();
    });
    socket.addEventListener('error', () => {
      console.warn('[net] connection error; will retry');
    });
  }

  /** Safari has gone to the background, or the iPad to sleep. */
  hidden(): void {
    this.hiddenAt = Date.now();
  }

  /** Safari is back at the front: reconnect now, unless the connection is sure to have lasted. */
  wake(): void {
    const sleptFor = this.hiddenAt === null ? 0 : Date.now() - this.hiddenAt;
    this.hiddenAt = null;
    if (this.socket && sleptFor > LONG_SLEEP_MS) this.setSocketAside();
    if (this.socket) return;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.start();
  }

  /**
   * Done with this socket, but not closed yet. It may still work, and closing
   * it before we're back in the room would tell the others we'd left.
   */
  private setSocketAside(): void {
    this.closeOldSocket();
    this.oldSocket = this.socket;
    this.socket = null;
    this.stopWaitingForAnswer();
    this.setStatus('closed');
  }

  private waitForAnswer(): void {
    this.answerTimer ??= setTimeout(() => {
      console.warn('[net] no answer from the server; connecting again');
      this.setSocketAside();
      this.start();
    }, NO_ANSWER_MS);
  }

  private stopWaitingForAnswer(): void {
    if (this.answerTimer) clearTimeout(this.answerTimer);
    this.answerTimer = null;
  }

  private closeOldSocket(): void {
    this.oldSocket?.close();
    this.oldSocket = null;
  }

  /** The connection dropped while we were in a room: what the room should hear waits until `roomSettled`. */
  waitForRoom(): void {
    this.outOfRoom = true;
  }

  /** We're back in the room, or it's gone, and there's nobody to tell. */
  roomSettled(back: boolean): void {
    this.outOfRoom = false;
    if (!back) this.queue = this.queue.filter((message) => !ONLY_IN_ROOM.has(message.t));
    this.sendQueue();
    this.closeOldSocket();
  }

  private sendQueue(): void {
    for (const message of this.queue.splice(0)) this.send(message);
  }

  /** Connected, and if this is for the room, in it. */
  private canSend(type: ClientMessage['t']): boolean {
    if (this.socket?.readyState !== WebSocket.OPEN) return false;
    return !this.outOfRoom || !(ONLY_IN_ROOM.has(type) || BETTER_IN_ROOM.has(type));
  }

  private scheduleRetry(): void {
    if (this.retryTimer) return;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      this.start();
    }, this.retryDelay);
    this.retryDelay = Math.min(this.retryDelay * 2, LONGEST_RETRY_MS);
  }

  /** True if it went now; false if it's waiting for the connection or the room, or was no use late. */
  send(message: ClientMessage): boolean {
    if (this.canSend(message.t)) {
      this.socket!.send(JSON.stringify(message));
      if (ALWAYS_ANSWERED.has(message.t)) this.waitForAnswer();
      return true;
    }
    if (STALE_IF_LATE.has(message.t)) return false;
    this.queue.push(message);
    if (this.queue.length > MAX_QUEUE) this.queue.shift();
    return false;
  }

  on<T extends ServerMessage['t']>(type: T, handler: Handler<T>): () => void {
    let set = this.handlers.get(type);
    if (!set) {
      set = new Set();
      this.handlers.set(type, set);
    }
    const wrapped = handler as (m: ServerMessage) => void;
    set.add(wrapped);
    return () => set.delete(wrapped);
  }

  /** Runs every time the connection opens, including after a reconnect. */
  onOpen(listener: () => void): () => void {
    this.openListeners.add(listener);
    if (this.status === 'open') listener();
    return () => this.openListeners.delete(listener);
  }

  onStatus(listener: (status: ConnectionStatus) => void): () => void {
    this.statusListeners.add(listener);
    return () => this.statusListeners.delete(listener);
  }

  private setStatus(status: ConnectionStatus): void {
    this.status = status;
    for (const listener of this.statusListeners) listener(status);
  }
}

function defaultUrl(): string {
  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${location.host}${SOCKET_PATH}`;
}
