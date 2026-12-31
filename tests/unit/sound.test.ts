import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NewShots, cuesFor } from '../../client/src/audio/cues.ts';
import { Crowd, MOST_VOICES, carried } from '../../client/src/audio/hearing.ts';
import { LONGEST_RECORDING_S, LOUDNESS, PEAK, level, loudness, tidyRecording } from '../../client/src/audio/loudness.ts';
import { SILLY_IDS } from '../../shared/sim/silly/index.ts';
import { RECIPES, SOUND_NAMES } from '../../client/src/audio/recipes.ts';
import { matchRecordings } from '../../client/src/audio/recordings.ts';
import { SAMPLE_RATE, Sketch } from '../../client/src/audio/sketch.ts';
import type { ExploreEvent } from '../../shared/sim/exploreRun.ts';
import { ROBOTS, type RobotKind } from '../../shared/sim/robots/index.ts';

const most = (samples: Float32Array) => samples.reduce((peak, value) => Math.max(peak, Math.abs(value)), 0);
const nowhere = () => undefined;

describe.each(SOUND_NAMES)('the %s sound', (name) => {
  const samples = level(RECIPES[name].make().samples, SAMPLE_RATE);

  it('is all real numbers, and never clips', () => {
    expect(samples.every(Number.isFinite)).toBe(true);
    expect(most(samples)).toBeLessThanOrEqual(PEAK);
  });

  it('can be heard on a small speaker, as loud as the rest', () => {
    // Rounding off the peaks takes a little away.
    expect(loudness(samples, SAMPLE_RATE)).toBeGreaterThan(LOUDNESS * 0.75);
    expect(loudness(samples, SAMPLE_RATE)).toBeLessThan(LOUDNESS * 1.05);
  });

  it('starts at once, so it goes with what you see', () => {
    const begins = samples.findIndex((value) => Math.abs(value) > most(samples) * 0.1) / SAMPLE_RATE;
    expect(begins).toBeLessThan(0.03);
  });

  it('has died away by its end, so it is not cut off', () => {
    const tail = samples.slice(-Math.round(0.08 * SAMPLE_RATE), -Math.round(0.03 * SAMPLE_RATE));
    expect(most(tail)).toBeLessThan(0.08);
    expect(Math.abs(samples.at(-1)!)).toBe(0);
  });

  it('is the same every time it is made', () => {
    expect(level(RECIPES[name].make().samples, SAMPLE_RATE)).toEqual(samples);
  });
});

describe('the sounds together', () => {
  it('has your own explosion loudest, and landing shots quietest', () => {
    const byVolume = [...SOUND_NAMES].sort((a, b) => RECIPES[b].volume - RECIPES[a].volume);
    expect(byVolume[0]).toBe('explosion');
    expect(byVolume.at(-1)).toBe('thud');
  });

  it('takes up little memory', () => {
    const bytes = SOUND_NAMES.reduce((sum, name) => sum + RECIPES[name].make().samples.byteLength, 0);
    expect(bytes).toBeLessThan(6_000_000);
  });

  it('lists every file name in the family’s instructions, and no others', () => {
    const readme = readFileSync(new URL('../../sounds/README.md', import.meta.url), 'utf8');
    expect([...readme.matchAll(/^\| `(\w+)` \|/gm)].map((row) => row[1]).sort()).toEqual([...SOUND_NAMES].sort());
    expect(existsSync(new URL('../../sounds', import.meta.url))).toBe(true);
  });
});

describe('recordings', () => {
  /** A Voice Memo: a second of faint hiss, a quiet noise, another second of hiss. */
  const memo = (seconds: number) => {
    const noise = new Sketch(seconds).tone({ from: 500, gain: 0.05, decay: 100 }).samples;
    const hiss = new Sketch(1).tone({ from: 700, gain: 0.0005, decay: 100 }).samples;
    return Float32Array.from([...hiss, ...noise, ...hiss]);
  };

  it('loses the quiet before and after, and is as loud as the made sounds', () => {
    const tidy = tidyRecording([memo(0.5)], SAMPLE_RATE)!;
    expect(tidy.length / SAMPLE_RATE).toBeGreaterThan(0.45);
    expect(tidy.length / SAMPLE_RATE).toBeLessThan(0.6);
    expect(loudness(tidy, SAMPLE_RATE)).toBeCloseTo(LOUDNESS, 1);
  });

  it('is cut short if it goes on and on', () => {
    expect(tidyRecording([memo(6)], SAMPLE_RATE)!.length).toBeLessThanOrEqual(LONGEST_RECORDING_S * SAMPLE_RATE);
  });

  it('mixes stereo down', () => {
    expect(tidyRecording([memo(0.5), memo(0.5)], SAMPLE_RATE)).toEqual(tidyRecording([memo(0.5)], SAMPLE_RATE));
  });

  it('is turned down if there is nothing in it', () => {
    expect(tidyRecording([new Float32Array(1000)], SAMPLE_RATE)).toBeNull();
    expect(tidyRecording([], SAMPLE_RATE)).toBeNull();
  });

  it('is matched by name, whatever the capitals, and strays are pointed out', () => {
    const { urls, strays } = matchRecordings({ '../sounds/Explosion.M4A': '/a', '../sounds/robotpop.wav': '/b', '../sounds/boom.mp3': '/c', '../sounds/cannon.txt': '/d', '../sounds/explosion.mp3': '/e' });
    expect(urls.explosion).toEqual({ file: 'Explosion.M4A', url: '/a' });
    expect(urls.robotPop?.url).toBe('/b');
    expect(strays).toEqual(['boom.mp3', 'cannon.txt', 'explosion.mp3']);
  });
});

describe('what is heard when', () => {
  const at = { x: 3, y: 1 };

  it('gives a bigger robot a deeper bang', () => {
    const bang = (kind: RobotKind) => cuesFor([{ type: 'robotDestroyed', id: 'r', kind, drop: false, ...at }], nowhere)[0]!;
    for (const kind of Object.keys(ROBOTS) as RobotKind[]) expect(bang(kind).at).toMatchObject(at);
    expect(bang('zipbug').sound).toBe('robotPop');
    expect(bang('snapjaw').sound).toBe('robotBoom');
    expect(bang('snapjaw').pitch!).toBeLessThan(bang('blockhead').pitch!);
  });

  it('plays only the ting when a shield stops a shot', () => {
    const hit: ExploreEvent = { type: 'shellHit', targetId: 'r', damage: 10, ...at };
    expect(cuesFor([hit], nowhere).map((cue) => cue.sound)).toEqual(['clang']);
    expect(cuesFor([hit, { type: 'robotBlocked', id: 'r', ...at }], nowhere).map((cue) => cue.sound)).toEqual(['ting']);
  });

  it('puts a warning where the robot is', () => {
    expect(cuesFor([{ type: 'robotWarning', id: 'r7', attack: 'ram' }], (id) => (id === 'r7' ? at : undefined))).toEqual([{ sound: 'warning', at }]);
  });

  it('gives every silly weapon a sound of its own, once however many shots come out', () => {
    const shot = { kind: 'popcorn' as const, x: 1, y: 1, vx: 1, vy: 0, fromX: 1, fromY: 1, target: null };
    const spray = [0, 1, 2].map((n) => ({ type: 'sillyFired' as const, shot: { ...shot, n } }));
    expect(cuesFor(spray, nowhere).map((cue) => cue.sound)).toEqual(['popcorn']);
    const fires = SILLY_IDS.map((kind) => cuesFor([{ type: 'sillyFired', shot: { ...shot, kind, n: 0 } }], nowhere)[0]!.sound);
    expect(new Set(fires).size).toBe(SILLY_IDS.length);
  });

  it('makes a bigger hit louder', () => {
    const [small, big] = cuesFor([{ type: 'hurt', amount: 3, health: 90 }, { type: 'hurt', amount: 40, health: 50 }], nowhere);
    expect(small!.gain!).toBeLessThan(big!.gain!);
    expect(big!.gain).toBe(1);
  });

  it('hears each bullet and rocket once', () => {
    const shots = new NewShots();
    const bullets = [{ x: 1, y: 1 }];
    expect(shots.listen(bullets, [])).toEqual([{ sound: 'blaster', at: { x: 1, y: 1 } }]);
    expect(shots.listen(bullets, [])).toEqual([]);
    expect(shots.listen([...bullets, { x: 2, y: 1 }], [{ x: 5, y: 1 }]).map((cue) => cue.sound)).toEqual(['blaster', 'rocket']);
  });
});

describe('how it reaches you', () => {
  const ear = { x: 100, y: 0, reach: 10 };

  it('fades with distance, to nothing well off the screen', () => {
    const gains = [100, 105, 110, 115, 120, 300].map((x) => carried({ x, y: 0 }, ear).gain);
    expect(gains[0]).toBe(1);
    expect(gains).toEqual([...gains].sort((a, b) => b - a));
    expect(gains[2]).toBeCloseTo(0.7);
    expect(gains.slice(-2)).toEqual([0, 0]);
  });

  it('comes from the side it happened on', () => {
    expect(carried({ x: 92, y: 0 }, ear).pan).toBeLessThan(0);
    expect(carried({ x: 108, y: 0 }, ear).pan).toBeGreaterThan(0);
    expect(carried(undefined, ear)).toEqual({ gain: 1, pan: 0 });
  });

  it('lets no sound pile up on itself', () => {
    const crowd = new Crowd();
    const limits = { most: 2, gap: 0.1 };
    expect(crowd.admit('cannon', 0, 1, limits)).toBe(true);
    expect(crowd.admit('cannon', 0.05, 1, limits)).toBe(false);
    expect(crowd.admit('cannon', 0.2, 1, limits)).toBe(true);
    expect(crowd.admit('cannon', 0.4, 1, limits)).toBe(false);
    expect(crowd.admit('clang', 0.4, 1, limits)).toBe(true);
    expect(crowd.admit('cannon', 1.1, 1, limits)).toBe(true);
  });

  it('has room for only so many at once', () => {
    const crowd = new Crowd();
    const admitted = Array.from({ length: 50 }, (_, i) => crowd.admit(SOUND_NAMES[i % SOUND_NAMES.length]!, i * 0.001, 5, { most: 50, gap: 0 }));
    expect(admitted.filter(Boolean)).toHaveLength(MOST_VOICES);
  });
});
