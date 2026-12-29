/**
 * The one WebSocket to the server. It reconnects by itself (Wi-Fi blinks,
 * Safari sleeps), and messages sent while it is down wait in a short queue.
 * Position updates are never queued: an old position is worse than none.
 */
import { SOCKET_PATH } from '../../../shared/config.ts';
import { parseServer, type ClientMessage, type ServerMessage } from '../../../shared/protocol.ts';

export type ConnectionStatus = 'connecting' | 'open' | 'closed';
type Handler<T extends ServerMessage['t']> = (message: Extract<ServerMessage, { t: T }>) => void;

const MAX_QUEUE = 50;

/** Sent many times a second and only true for a moment: no use to anyone after a reconnect. */
const STALE_IF_LATE: ReadonlySet<ClientMessage['t']> = new Set<ClientMessage['t']>(['move', 'robots', 'robotEvents', 'hitRobot']);

export class Connection {
  private socket: WebSocket | null = null;
  private readonly queue: ClientMessage[] = [];
  private readonly handlers = new Map<string, Set<(m: ServerMessage) => void>>();
  private readonly statusListeners = new Set<(s: ConnectionStatus) => void>();
  private readonly openListeners = new Set<() => void>();
  private retryDelay = 500;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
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
    socket.addEventListener('open', () => {
      this.retryDelay = 500;
      this.setStatus('open');
      for (const listener of this.openListeners) listener();
      for (const message of this.queue.splice(0)) socket.send(JSON.stringify(message));
    });
    socket.addEventListener('message', (event) => {
      const message = parseServer(String(event.data));
      if (!message) {
        console.warn('[net] dropped an unreadable message from the server');
        return;
      }
      for (const handler of this.handlers.get(message.t) ?? []) handler(message);
    });
    socket.addEventListener('close', () => {
      this.socket = null;
      this.setStatus('closed');
      this.scheduleRetry();
    });
    socket.addEventListener('error', () => {
      console.warn('[net] connection error; will retry');
    });
  }

  /** Reconnect now, for example when Safari comes back to the front. */
  wake(): void {
    if (this.socket) return;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.start();
  }

  private scheduleRetry(): void {
    if (this.retryTimer) return;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      this.start();
    }, this.retryDelay);
    this.retryDelay = Math.min(this.retryDelay * 2, 5000);
  }

  send(message: ClientMessage): void {
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(message));
      return;
    }
    if (STALE_IF_LATE.has(message.t)) return;
    // Only the newest build matters; drop older queued ones.
    if (message.t === 'build') {
      const index = this.queue.findIndex((m) => m.t === 'build');
      if (index >= 0) this.queue.splice(index, 1);
    }
    this.queue.push(message);
    if (this.queue.length > MAX_QUEUE) this.queue.shift();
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
