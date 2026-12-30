/**
 * Two real runs of a level on two pretend devices, joined by a pretend server
 * that names the runner and passes messages on as JSON, each checked as the
 * real server checks it.
 */
import { expect } from 'vitest';
import { SharedRobots, type RobotLink } from '../../client/src/game/sharedRobots.ts';
import type { Build } from '../../shared/build.ts';
import type { LevelData } from '../../shared/level/types.ts';
import type { ProfileId } from '../../shared/profile.ts';
import type { MoveState } from '../../shared/protocol.ts';
import { isRobotHit, isRobotNews, isRobotsUpdate, type RobotCopy, type RobotHit, type RobotNews, type RobotsUpdate } from '../../shared/robotMessages.ts';
import type { BossState } from '../../shared/sim/boss/index.ts';
import { ExploreRun, type ExploreEvent, type RunControls } from '../../shared/sim/exploreRun.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { bare } from './physicsHarness.ts';
import { STEP } from './play.ts';

export class Device {
  /** What this player holds, each step. */
  play: (run: ExploreRun) => RunControls = () => NO_CONTROLS;
  run: ExploreRun;
  shared: SharedRobots;
  seen: ExploreEvent[] = [];
  heard = new Map<string, RobotCopy>();
  heardBoss: BossState | null = null;
  asleep = false;
  sentHits: RobotHit[] = [];
  readonly on = {
    move: new Set<(from: ProfileId, state: MoveState) => void>(),
    robots: new Set<(update: RobotsUpdate, full: boolean) => void>(),
    news: new Set<(news: RobotNews) => void>(),
    hit: new Set<(hit: RobotHit) => void>(),
  };

  constructor(private readonly pair: Pair, readonly id: ProfileId, private readonly data: LevelData, private readonly build: Build, flag = 0) {
    [this.run, this.shared] = this.start(flag);
  }

  /** A new screen on the same level, as after "Start the level again". */
  restart(): void {
    this.shared.destroy();
    this.heard.clear();
    this.heardBoss = null;
    [this.run, this.shared] = this.start(0);
  }

  private start(flag: number): [ExploreRun, SharedRobots] {
    const run = new ExploreRun(this.build, this.data, defaultTuning(), this.id, flag);
    return [run, new SharedRobots(this.link(), run, this.data.id, this.id, (events) => this.seen.push(...events))];
  }

  private link(): RobotLink {
    const listen = <T>(set: Set<T>) => (listener: T) => {
      set.add(listener);
      return () => set.delete(listener);
    };
    const other = () => this.pair.other(this);
    return {
      runnerOf: () => this.pair.runner,
      robotsHeard: () => [...this.heard.values()],
      bossHeard: () => this.heardBoss,
      sendRobots: (update) => {
        const sent = overTheWire(update, isRobotsUpdate);
        if (this.pair.runner !== this.id) return;
        this.pair.sizes.push(JSON.stringify(update).length);
        for (const robot of sent.robots) other().heard.set(robot.id, robot);
        if (sent.boss) other().heardBoss = sent.boss;
        for (const listener of other().on.robots) listener(sent, false);
      },
      sendRobotNews: (news) => {
        const sent = overTheWire(news, isRobotNews);
        if (this.pair.runner === this.id) for (const listener of other().on.news) listener(sent);
      },
      sendRobotHit: (hit) => {
        this.sentHits.push(hit);
        const sent = overTheWire(hit, isRobotHit);
        if (this.pair.runner === other().id) for (const listener of other().on.hit) listener(sent);
      },
      onMove: listen(this.on.move),
      onRobots: listen(this.on.robots),
      onRobotNews: listen(this.on.news),
      onRobotHit: listen(this.on.hit),
    };
  }

  step(): void {
    if (this.asleep) return;
    this.shared.beforeStep(STEP);
    const events = this.run.step(this.play(this.run), STEP);
    this.seen.push(...events);
    this.shared.afterStep(STEP, events);
    const move = { ...this.run.car.pose(), place: 'level', level: this.data.id, health: this.run.health.value, ...this.run.asSeen() } as MoveState;
    for (const listener of this.pair.other(this).on.move) listener(this.id, move);
  }

  robot(id: string) {
    return this.run.robots.robots.find((r) => r.id === id)!;
  }

  saw(type: ExploreEvent['type']) {
    return this.seen.filter((e) => e.type === type);
  }
}

function overTheWire<T>(message: T, isValid: (v: unknown) => boolean): T {
  const received: unknown = JSON.parse(JSON.stringify(message));
  expect(isValid(received)).toBe(true);
  return received as T;
}

export class Pair {
  runner: ProfileId = 'p1';
  sizes: number[] = [];
  readonly one: Device;
  readonly two: Device;

  constructor(data: LevelData, flags: [number, number] = [0, 0], builds: [Build, Build] = [bare, bare]) {
    this.one = new Device(this, 'p1', data, builds[0], flags[0]);
    this.two = new Device(this, 'p2', data, builds[1], flags[1]);
  }

  other(device: Device): Device {
    return device === this.one ? this.two : this.one;
  }

  play(seconds: number, until: () => boolean = () => false): void {
    for (let t = 0; t < seconds && !until(); t += STEP) {
      this.one.step();
      this.two.step();
    }
  }
}
