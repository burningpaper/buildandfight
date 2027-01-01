/** Starting a level again: who goes where, and which flags and lives they keep. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { App, Screen } from '../../client/src/app.ts';
import type { DriveScreenOptions } from '../../client/src/game/driveScreen.ts';
import { Journey, type Restart } from '../../client/src/game/journey.ts';
import type { Difficulty } from '../../shared/difficulty.ts';
import type { LevelId } from '../../shared/level/levels.ts';
import type { PrizeId } from '../../shared/parts.ts';
import type { LevelPick, Place, RoomMember } from '../../shared/protocol.ts';
import { emptyArsenal } from '../../shared/rules/ammo.ts';
import { LIVES } from '../../shared/sim/exploreRun.ts';

/** What's on screen, and what it was made with. */
const shown = vi.hoisted(() => ({ name: '', options: null as unknown, bothReady: () => {} }));
const fake = vi.hoisted(() => (name: string) =>
  class {
    constructor(...made: unknown[]) {
      shown.name = name;
      shown.options = made.at(-1); // the options come last, after the app if it's given
    }
    update() {}
    say() {}
    destroy() {}
  });
vi.mock('../../client/src/screens/startScreen.ts', () => ({ StartScreen: fake('start') }));
vi.mock('../../client/src/screens/togetherScreen.ts', () => ({ TogetherScreen: fake('together') }));
vi.mock('../../client/src/screens/garageScreen.ts', () => ({ GarageScreen: fake('garage') }));
vi.mock('../../client/src/screens/mapScreen.ts', () => ({ MapScreen: fake('map') }));
vi.mock('../../client/src/ui/partnerStrip.ts', () => ({ PartnerStrip: class { destroy() {} } }));
vi.mock('../../client/src/game/garageReady.ts', () => ({
  GarageReady: class {
    constructor(_room: unknown, _garage: unknown, go: () => void) {
      shown.bothReady = go;
    }
    destroy() {}
  },
}));
vi.mock('../../client/src/game/driveScreen.ts', () => ({
  DriveScreen: { create: (options: unknown) => Object.assign(shown, { name: 'drive', options }) && { destroy() {} } },
}));

const HILLS: LevelId = 'green-hills';
const OTHER: LevelId = 'dusty-dunes';
const BOSS: LevelId = 'clankosaurus';

/** A boss's prize the player has yet to hear about. */
const untold: PrizeId[] = [];

let me: Pick<RoomMember, 'profile' | 'place' | 'level'>;
let restartAsked: ReturnType<typeof vi.fn>;
let up: Screen | null = null;
let serverSays: (restart: Restart) => void;
let pick: (level: LevelId) => void;
let startedOver: (id: 'p1') => void;
let roomAnswers: () => void;
/** The player's own, the friends', and what the room says each level is played at. */
let myDifficulty: Difficulty;
let friendsDifficulties: Difficulty[];
let roomSays: (difficulties: Partial<Record<LevelId, Difficulty>>) => void;
const drive = () => shown.options as DriveScreenOptions;
const friend = (level: LevelId, livesGone = false) => serverSays({ level, by: 'p2', name: 'Sam', livesGone });
const mine = (level: LevelId, livesGone = false) => serverSays({ level, by: 'p1', name: 'Alex', livesGone });

/** Player 1, just reloaded: in this place, at the third flag with two lives left. */
function begin({ place = 'level', level = HILLS, together = true, answered = true }: { place?: Place; level?: LevelId; together?: boolean; answered?: boolean } = {}): void {
  up = null;
  me = { profile: 'p1', place: 'garage', level: null };
  restartAsked = vi.fn(() => together);
  const listeners = new Set<(update: object) => void>();
  const state = { pick: null as LevelPick | null, difficulties: {} as Partial<Record<LevelId, Difficulty>> };
  const roomChanged = () => listeners.forEach((listener) => listener({ room: state }));
  pick = (chosen) => {
    state.pick = { level: chosen, by: 'p2', n: (state.pick?.n ?? 0) + 1 };
    roomChanged();
    vi.advanceTimersByTime(2000);
  };
  roomSays = (difficulties) => {
    state.difficulties = difficulties;
    roomChanged();
  };
  const room = {
    room: together ? state : null,
    code: together ? 'KQXF' : null,
    onChange: (listener: (update: object) => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    onRestart: (listener: typeof serverSays) => (serverSays = listener),
    join: roomChanged,
    leave: () => {},
    me: () => me,
    partners: () => friendsDifficulties.map((difficulty) => ({ difficulty, finishedLevels: [] })),
    setReady: (_ready: boolean, where: Place, which: LevelId | null = null) => (me = { profile: 'p1', place: where, level: which }),
    restartLevel: restartAsked,
  };
  const player = { id: 'p1', profile: { name: 'Alex', get difficulty() { return myDifficulty; }, finishedLevels: [], openedChests: [], foundPieces: [], openedCaches: [], foundParts: [], ...emptyArsenal() }, onChange: () => () => {}, finishLevel: () => {}, takeUntoldPrize: () => untold.splice(0)[0] ?? null };
  const app = {
    onStartedOver: (_id: 'p1') => {},
    room,
    ui: { appendChild: () => {} },
    choosePlayer: () => player,
    leavePlayer: () => {},
    requirePlayer: () => player,
    show: (make: (wanted: () => boolean) => Screen) => {
      up?.destroy();
      up = make(() => true);
    },
  };
  if (!answered) room.join = () => {};
  roomAnswers = roomChanged;
  new Journey(app as unknown as App).rejoin({ profile: 'p1', code: 'KQXF', place, level, checkpoint: 3, lives: 2 });
  startedOver = (id) => app.onStartedOver(id);
}

beforeEach(() => {
  myDifficulty = 'medium';
  friendsDifficulties = [];
  vi.useFakeTimers();
  vi.stubGlobal('document', { createElement: () => ({ remove() {} }) });
  vi.stubGlobal('sessionStorage', { setItem() {}, removeItem() {} });
  return () => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  };
});

describe('a pit stop in a boss fight', () => {
  /** To the garage and straight back. */
  function pitStop(): void {
    drive().onGarage();
    shown.bothReady();
    pick(BOSS);
  }

  it('leaves the boss as hurt as he was, and the vehicle too', () => {
    begin({ level: BOSS });
    expect(drive()).toMatchObject({ bossLeft: 1, health: 100 });
    drive().onBossFight!(0.6, 80);
    drive().onBossFight!(0.4, 35);
    pitStop();
    expect(drive()).toMatchObject({ bossLeft: 0.4, health: 35, startCheckpoint: 3 });
    expect(drive().notice).toContain('still hurt');
    expect(drive().lives!.left).toBe(2);
    // Straight out again, without a shot: nothing is forgotten.
    pitStop();
    expect(drive()).toMatchObject({ bossLeft: 0.4, health: 35 });
  });

  it('after a wreck starts with a whole vehicle', () => {
    begin({ level: BOSS });
    drive().onBossFight!(0.4, 10);
    drive().lives!.onLost(1, 0.4);
    pitStop();
    expect(drive()).toMatchObject({ bossLeft: 0.4, health: 100 });
  });

  it('is forgotten once he is beaten, or the fight is started again', () => {
    begin({ level: BOSS });
    drive().onBossFight!(0.1, 50);
    drive().finish!.onFinished();
    drive().onBossFight!(0, 50);
    pitStop();
    expect(drive()).toMatchObject({ bossLeft: 1, health: 100 });
    drive().onBossFight!(0.3, 50);
    mine(BOSS);
    expect(drive()).toMatchObject({ bossLeft: 1, health: 100 });
  });
});

describe("a boss's prize", () => {
  it('is marked New! in the garage, for someone who left before hearing about it', () => {
    begin();
    untold.push('monster');
    drive().onGarage();
    expect(shown.name).toBe('garage');
    expect(shown.options).toMatchObject({ newPart: 'monster' });
  });

  it('goes to the garage picked, with "Fit them now"', () => {
    begin();
    drive().onFitNow!('monster');
    expect(shown.options).toMatchObject({ newPart: 'monster' });
  });

  it('is told once in the drive, and then is old news in the garage', () => {
    begin();
    untold.push('monster');
    expect(drive().takeUntoldPrize!()).toBe('monster');
    expect(drive().takeUntoldPrize!()).toBeNull();
    drive().onGarage();
    expect(shown.options).toMatchObject({ newPart: undefined });
  });
});

describe('coming back after a reload', () => {
  it('drives on from the same flag with the same lives', () => {
    begin();
    expect(shown.name).toBe('drive');
    expect(drive().startCheckpoint).toBe(3);
    expect(drive().lives!.left).toBe(2);
  });
});

describe('"Start the level again"', () => {
  it('asks the room when together, and starts afresh when it answers', () => {
    begin();
    drive().onRestart!();
    expect(restartAsked).toHaveBeenCalledWith(HILLS);
    expect(drive().startCheckpoint).toBe(3);
    mine(HILLS);
    expect(drive()).toMatchObject({ startCheckpoint: 0, lives: { left: LIVES }, notice: undefined });
  });

  it('starts afresh at once when nobody can be asked', () => {
    begin({ together: false });
    drive().onRestart!();
    expect(drive()).toMatchObject({ startCheckpoint: 0, lives: { left: LIVES } });
  });

  it('by the other player says who did it', () => {
    begin();
    friend(HILLS);
    expect(drive()).toMatchObject({ startCheckpoint: 0, notice: 'Sam started the level again' });
  });

  it('in a level I am not in changes nothing', () => {
    begin();
    friend(OTHER);
    expect(drive().startCheckpoint).toBe(3);
  });

  it('by the other player, once I have won, sends me to the map', () => {
    begin();
    drive().finish!.onFinished();
    friend(HILLS);
    expect(shown.name).toBe('map');
  });

  it('by the other player, once we have beaten the boss, is a new fight', () => {
    begin({ level: BOSS });
    drive().finish!.onFinished();
    friend(BOSS);
    expect(shown.name).toBe('drive');
    expect(drive().notice).toBe('Sam started the level again');
  });
});

describe('when lives run out', () => {
  it('mine send me back at once if nobody can be told', () => {
    begin({ together: false });
    drive().lives!.onGone();
    expect(drive()).toMatchObject({ startCheckpoint: 0, lives: { left: LIVES }, notice: `${LIVES} explosions! Back to the start.` });
  });

  it.each([[BOSS, 'Clankosaurus'], ['big-grudge', 'Big Grudge']] as const)('the boss of %s stays as hurt as we left it, and we are told so', (level, name) => {
    begin({ level, together: false });
    drive().lives!.onGone(0.4);
    expect(drive()).toMatchObject({ bossLeft: 0.4, notice: `${LIVES} explosions! Back to the start. ${name} is still hurt!` });
    // Again by choice: whole.
    drive().onRestart!();
    expect(drive().bossLeft).toBe(1);
  });

  it('a friend out of lives leaves me the same hurt boss', () => {
    begin({ level: BOSS });
    serverSays({ level: BOSS, by: 'p2', name: 'Sam', livesGone: true, bossLeft: 0.4 });
    expect(drive()).toMatchObject({ bossLeft: 0.4, notice: `Sam exploded ${LIVES} times! Back to the start. Clankosaurus is still hurt!` });
    friend(BOSS);
    expect(drive().bossLeft).toBe(1);
  });

  it('leaving with none left still says how hurt the boss was, for whoever stays', () => {
    begin({ level: BOSS });
    drive().lives!.onLost(0, 0.3);
    drive().onGarage();
    expect(restartAsked).toHaveBeenCalledExactlyOnceWith(BOSS, true, 0.3);
  });

  it("the other player's send me back too, and say why", () => {
    begin();
    friend(HILLS, true);
    expect(drive()).toMatchObject({ startCheckpoint: 0, notice: `Sam exploded ${LIVES} times! Back to the start.` });
  });

  it('in another level take my flag there, but not my drive here', () => {
    begin({ level: OTHER });
    drive().onMap!();
    pick(HILLS);
    const here = shown.options;
    friend(OTHER, true);
    expect(shown.options).toBe(here);
    drive().onMap!();
    pick(OTHER);
    expect(drive().startCheckpoint).toBe(0);
  });

  it('leave me my win: off to the map', () => {
    begin();
    drive().finish!.onFinished();
    friend(HILLS, true);
    expect(shown.name).toBe('map');
  });

  it('while I am in the garage, are explained when I next drive there, once', () => {
    begin();
    drive().onGarage();
    friend(HILLS, true);
    expect(shown.name).toBe('garage');
    shown.bothReady();
    pick(HILLS);
    expect(drive()).toMatchObject({ startCheckpoint: 0, notice: `Sam exploded ${LIVES} times! Back to the start.` });
    drive().onMap!();
    pick(HILLS);
    expect(drive().notice).toBeUndefined();
  });
});

describe('leaving a drive', () => {
  it('with no lives left still starts the level again, for the other player too', () => {
    begin();
    drive().lives!.onLost(0);
    drive().onGarage();
    expect(restartAsked).toHaveBeenCalledExactlyOnceWith(HILLS, true, undefined);
  });

  it('for the garage keeps my flag and lives', () => {
    begin();
    drive().onGarage();
    shown.bothReady();
    pick(HILLS);
    expect(drive()).toMatchObject({ startCheckpoint: 3, lives: { left: 2 } });
  });

  it('with lives left costs nothing', () => {
    begin();
    drive().lives!.onLost(1);
    drive().onMap!();
    expect(restartAsked).not.toHaveBeenCalled();
  });

  it('having paid up, the news of it coming back does not send me anywhere', () => {
    begin();
    drive().lives!.onLost(0);
    drive().onGarage();
    mine(HILLS, true);
    expect(shown.name).toBe('garage');
  });
});

describe('starting the whole game again', () => {
  const notice = () => (shown.options as { notice?: string }).notice;

  it('takes me out of a level to the start screen, and says why', () => {
    begin();
    startedOver('p1');
    expect(shown.name).toBe('start');
    expect(notice()).toBe("Alex's game was started again.");
  });

  it('carries over no flags, and no lost lives', () => {
    begin();
    startedOver('p1');
    (shown.options as { playAlone(id: 'p1'): void }).playAlone('p1');
    shown.bothReady();
    pick(HILLS);
    expect(drive()).toMatchObject({ startCheckpoint: 0, lives: { left: LIVES } });
  });

  it('from the start screen itself leaves it as it is', () => {
    begin();
    startedOver('p1');
    shown.name = 'the same start screen';
    startedOver('p1');
    expect(shown.name).toBe('the same start screen');
  });

  it('while getting back into a game after a reload stays at the start', () => {
    begin({ answered: false });
    startedOver('p1');
    roomAnswers();
    vi.advanceTimersByTime(20_000);
    expect(shown.name).toBe('start');
    expect(notice()).toBeDefined();
  });
});

describe('how hard a level is', () => {
  /** Long enough to put a wrong difficulty right. */
  const wait = () => vi.advanceTimersByTime(400);

  it("alone is the player's own", () => {
    begin({ together: false });
    expect(drive().difficulty).toBe('medium');
  });

  it('together is the easiest of us, or what the level is already played at', () => {
    friendsDifficulties = ['hard', 'easy'];
    begin();
    expect(drive().difficulty).toBe('easy');
    drive().onMap!();
    roomSays({ [OTHER]: 'hard' });
    pick(OTHER);
    expect(drive().difficulty).toBe('hard');
  });

  it('never changes in the middle of a drive, but a restart picks up the new one', () => {
    begin({ together: false });
    const before = shown.options;
    myDifficulty = 'easy';
    wait();
    expect(shown.options).toBe(before);
    expect(drive().difficulty).toBe('medium');
    drive().onRestart!();
    expect(drive().difficulty).toBe('easy');
  });

  it("a friend's change leaves the drive alone while the level is played as it was", () => {
    begin();
    roomSays({ [HILLS]: 'medium' });
    const before = shown.options;
    friendsDifficulties = ['easy'];
    roomSays({ [HILLS]: 'medium', [OTHER]: 'easy' });
    wait();
    expect(shown.options).toBe(before);
  });

  it('is put right from the same flag, with the same lives, if the room says otherwise', () => {
    begin();
    drive().onCheckpoint!(4);
    roomSays({ [HILLS]: 'easy' });
    expect(drive().difficulty).toBe('medium');
    wait();
    expect(drive()).toMatchObject({ difficulty: 'easy', startCheckpoint: 4, lives: { left: 2 }, notice: 'Playing on Easy now' });
  });

  it('put right keeps the boss as hurt as this go at it began', () => {
    begin({ level: BOSS });
    serverSays({ level: BOSS, by: 'p2', name: 'Sam', livesGone: true, bossLeft: 0.4 });
    roomSays({ [BOSS]: 'easy' });
    wait();
    expect(drive()).toMatchObject({ difficulty: 'easy', bossLeft: 0.4 });
  });

  it('new for a level that starts again starts it only once', () => {
    begin();
    roomSays({ [HILLS]: 'easy' });
    friend(HILLS);
    const restarted = shown.options;
    expect(drive()).toMatchObject({ difficulty: 'easy', startCheckpoint: 0 });
    wait();
    expect(shown.options).toBe(restarted);
  });

  it('is left alone once the level is won, or has been left', () => {
    begin();
    drive().finish!.onFinished();
    const won = shown.options;
    roomSays({ [HILLS]: 'easy' });
    wait();
    expect(shown.options).toBe(won);

    begin();
    roomSays({ [HILLS]: 'easy' });
    drive().onGarage();
    wait();
    expect(shown.name).toBe('garage');
  });
});
