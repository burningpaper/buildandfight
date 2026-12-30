import { expect, type Page, type WebSocketRoute } from '@playwright/test';
import { SOCKET_PATH } from '../../shared/config.ts';
import type { ClientMessage, ServerMessage } from '../../shared/protocol.ts';

/** A hand on one page's connection to the server. Only holds connections made after `tapTheWire`: reload the page. */
class Wire {
  lost = 0;
  private broken = false;
  private dead: WebSocketRoute | null = null;
  private losing: ClientMessage['t'] | null = null;
  private readonly heard: ServerMessage[] = [];
  private page: WebSocketRoute | null = null;
  private server: WebSocketRoute | null = null;

  carry(page: WebSocketRoute): void {
    if (this.broken) {
      void page.close();
      return;
    }
    const server = page.connectToServer();
    this.page = page;
    this.server = server;
    page.onMessage((text) => {
      if (this.dead === page) return;
      if (this.losing === (JSON.parse(String(text)) as ClientMessage).t) {
        this.losing = null;
        this.lost++;
      } else {
        server.send(text);
      }
    });
    server.onMessage((text) => {
      if (this.dead === page) return;
      this.heard.push(JSON.parse(String(text)) as ServerMessage);
      page.send(text);
    });
  }

  /** The Wi-Fi goes, and stays gone until `mend`. */
  async cut(): Promise<void> {
    this.broken = true;
    await Promise.all([this.page?.close(), this.server?.close()]);
  }

  /** This connection dies without either end noticing, as when an iPad sleeps. A new one works. */
  goQuiet(): void {
    this.dead = this.page;
  }

  mend(): void {
    this.broken = false;
  }

  /** The next message like this never reaches the server. */
  lose(type: ClientMessage['t']): void {
    this.losing = type;
  }

  /** Waits until the server has said something like this. */
  async hears(wanted: (message: ServerMessage) => boolean): Promise<void> {
    await expect.poll(() => this.heard.some(wanted)).toBe(true);
  }

  /** Everything the server has said since the page's connection was tapped. */
  allHeard(): readonly ServerMessage[] {
    return this.heard;
  }

  /** Says something to the page as if the server had. */
  tell(message: ServerMessage): void {
    this.page!.send(JSON.stringify(message));
  }

  tellRoomAgain(): void {
    this.tell(this.heard.filter((m) => m.t === 'room').at(-1)!);
  }
}

export async function tapTheWire(page: Page): Promise<Wire> {
  const wire = new Wire();
  await page.routeWebSocket((url) => url.pathname === SOCKET_PATH, (route) => wire.carry(route));
  return wire;
}
