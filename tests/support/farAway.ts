/**
 * Pretends the server is a long way off. Only the tests know about it: the
 * game has no switch for it, and nothing outside tests/ may import this.
 *
 * `Journey` works out when each message arrives. `Road` uses it for real
 * connections: a relay that pages connect to, with the real server behind it.
 * tests/support/pair.ts uses it for pretend devices, in pretend time.
 *
 * Messages on one connection always arrive in the order they were sent, as
 * TCP has it. A lost packet doesn't lose anything either: everything after it
 * waits until it has been sent again, and then arrives all at once.
 */
import { connect, createServer, type AddressInfo, type Server, type Socket } from 'node:net';

export interface Distance {
  /** There and back, ms, on average. */
  roundTrip: number;
  /** There and back can take this much more or less, ms. */
  wanders: number;
  /** Now and then nothing arrives for this long, ms... */
  stall: number;
  /** ...about this often, ms. */
  stallEvery: number;
}

export const DISTANCES = {
  homeWifi: { roundTrip: 6, wanders: 4, stall: 0, stallEvery: 10_000 },
  southAfrica: { roundTrip: 35, wanders: 15, stall: 0, stallEvery: 10_000 },
  london: { roundTrip: 190, wanders: 35, stall: 250, stallEvery: 10_000 },
  phoneToLondon: { roundTrip: 260, wanders: 80, stall: 600, stallEvery: 10_000 },
} as const satisfies Record<string, Distance>;

/** Random numbers from 0 up to 1 that come out the same every time. */
export function dice(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** One player's line to the server. Both ways stall together. */
export class Line {
  private stallFrom: number;

  constructor(readonly distance: Distance, private readonly random: () => number, now = 0) {
    this.stallFrom = now + this.untilStall();
  }

  private untilStall(): number {
    return this.distance.stallEvery * (0.5 + this.random());
  }

  /** When something sent at `now` arrives, if nothing sent before it is in the way. */
  arrival(now: number): number {
    const { roundTrip, wanders, stall } = this.distance;
    const arrives = now + (roundTrip + (this.random() * 2 - 1) * wanders) / 2;
    while (arrives > this.stallFrom + stall) this.stallFrom += stall + this.untilStall();
    return arrives > this.stallFrom ? this.stallFrom + stall : arrives;
  }
}

/** One way along a line: things arrive late, but never out of order. */
export class Journey {
  private readonly onTheWay: { arrives: number; job: () => void }[] = [];
  private last = -Infinity;

  constructor(private readonly line: Line) {}

  /** Does `job` when something sent at `now` arrives: see `deliver`. */
  send(now: number, job: () => void): void {
    this.last = Math.max(this.last, this.line.arrival(now));
    this.onTheWay.push({ arrives: this.last, job });
  }

  /** When the next thing arrives, if anything is on its way. */
  get next(): number | null {
    return this.onTheWay[0]?.arrives ?? null;
  }

  /** Everything that has arrived by `now`, in order. */
  deliver(now: number): void {
    while (this.onTheWay[0] && this.onTheWay[0].arrives <= now) this.onTheWay.shift()!.job();
  }
}

/** A road to the real server, that pages take by opening `url`. */
export class Road {
  private readonly sockets = new Set<Socket>();
  private readonly journeys = new Set<Journey>();
  private signal: 'good' | 'lost' | 'cut' = 'good';

  private constructor(private readonly server: Server) {}

  /** On any free port, unless it's told which. */
  static async open(toPort: number, distance: Distance, port = 0, seed = 1): Promise<Road> {
    const random = dice(seed);
    const server = createServer((page) => {
      if (road.signal === 'cut') {
        page.destroy();
        return;
      }
      const game = connect(toPort, 'localhost');
      const line = new Line(distance, random, performance.now());
      road.carry(page, game, new Journey(line));
      road.carry(game, page, new Journey(line));
    });
    const road = new Road(server);
    await new Promise<void>((resolve, reject) => server.once('error', reject).listen(port, 'localhost', resolve));
    return road;
  }

  get url(): string {
    return `http://localhost:${(this.server.address() as AddressInfo).port}`;
  }

  /** Passes everything on from one end to the other. */
  private carry(from: Socket, to: Socket, journey: Journey): void {
    const pass = (job: () => void) => {
      const waiting = journey.next !== null;
      journey.send(performance.now(), job);
      if (!waiting) this.deliver(journey);
    };
    this.sockets.add(from);
    this.journeys.add(journey);
    from.setNoDelay(true);
    from.on('data', (data) => pass(() => to.writable && to.write(data)));
    from.on('close', () => {
      this.sockets.delete(from);
      pass(() => {
        to.end();
        this.journeys.delete(journey);
      });
    });
    from.on('error', () => from.destroy());
  }

  /** Whatever has arrived, and then again when the next thing does. */
  private deliver(journey: Journey): void {
    if (this.signal === 'lost') return;
    journey.deliver(performance.now());
    if (journey.next !== null) setTimeout(() => this.deliver(journey), Math.max(1, journey.next - performance.now()));
  }

  /** As in a tunnel: nothing gets through until `mend`, and neither end is told. */
  loseSignal(): void {
    this.signal = 'lost';
  }

  /** The connection breaks, both ends notice, and there's no other until `mend`. */
  cut(): void {
    this.signal = 'cut';
    for (const socket of this.sockets) socket.destroy();
  }

  mend(): void {
    this.signal = 'good';
    for (const journey of this.journeys) this.deliver(journey);
  }

  async close(): Promise<void> {
    this.cut();
    await new Promise((resolve) => this.server.close(resolve));
  }
}
