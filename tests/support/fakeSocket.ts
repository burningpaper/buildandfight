/** A browser's WebSocket with no network behind it: the test says when it opens, drops and hears something. */
import type { ClientMessage, ServerMessage } from '../../shared/protocol.ts';

export class FakeSocket extends EventTarget {
  static readonly OPEN = 1;
  static newest: FakeSocket;
  /** How many there have been. */
  static made = 0;
  readyState = 0;
  readonly sent: ClientMessage[] = [];
  closed = false;

  constructor() {
    super();
    FakeSocket.newest = this;
    FakeSocket.made++;
  }

  send(text: string): void {
    this.sent.push(JSON.parse(text) as ClientMessage);
  }

  /** As in a browser, the close event comes later, if at all. */
  close(): void {
    this.closed = true;
  }

  open(): void {
    this.readyState = FakeSocket.OPEN;
    this.dispatchEvent(new Event('open'));
  }

  drop(): void {
    this.readyState = 3;
    this.dispatchEvent(new Event('close'));
  }

  says(message: ServerMessage): void {
    this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(message) }));
  }
}
