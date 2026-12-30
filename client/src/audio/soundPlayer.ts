/**
 * Plays the game's sounds.
 *
 * An iPad allows no sound until the first tap, so nothing exists until then.
 * On that tap the sounds are made, one at a time so the page never hitches,
 * and by the time a level opens they're all ready. If anything about sound
 * goes wrong the game carries on without it.
 */
import { onVisibilityChange } from '../shell/deviceShell.ts';
import type { Cue } from './cues.ts';
import { Crowd, carried, type Ear } from './hearing.ts';
import { level, tidyRecording } from './loudness.ts';
import { RECIPES, SOUND_NAMES, type SoundName } from './recipes.ts';
import { RECORDINGS } from './recordings.ts';
import { SAMPLE_RATE } from './sketch.ts';

const KEY = 'bnf.sound';
/** Safari counts these as a tap; `pointerdown` and `touchstart` aren't enough. */
const TAPS = ['pointerup', 'touchend', 'click', 'keydown'] as const;
/** Turning the sound on or off takes this long, so it doesn't click, seconds. */
const FADE_S = 0.03;
/** Everything together, before the limiter. */
const MASTER = 0.9;

interface Output {
  context: AudioContext;
  master: GainNode;
}

export class SoundPlayer {
  private output: Output | null = null;
  private broken = false;
  private readonly made = new Map<SoundName, AudioBuffer>();
  /** Recordings that couldn't be read, once `ready`. */
  readonly unreadable = new Set<SoundName>();
  private readonly crowd = new Crowd();
  private isMuted = loadMuted();
  /** Settles once every sound is made and every recording read. */
  private loading: Promise<void> | null = null;

  /** Listens for the first tap, and for coming back from another app. */
  install(): void {
    for (const tap of TAPS) document.addEventListener(tap, () => this.wake(), { capture: true, passive: true });
    onVisibilityChange((visible) => {
      if (!this.output) return;
      // iPads stop our sound for a phone call or another app; the next tap brings it back if this can't.
      void (visible ? this.output.context.resume() : this.output.context.suspend()).catch(() => {});
    });
  }

  get muted(): boolean {
    return this.isMuted;
  }

  setMuted(muted: boolean): void {
    this.isMuted = muted;
    saveMuted(muted);
    if (this.output) this.output.master.gain.setTargetAtTime(muted ? 0 : MASTER, this.output.context.currentTime, FADE_S);
  }

  /** Starts sound up, or back up. Only works from a tap. */
  wake(): void {
    if (this.broken) return;
    try {
      this.output ??= open(this.isMuted);
    } catch (error) {
      this.broken = true;
      console.warn('[sound] this browser has no sound; carrying on without it', error);
      return;
    }
    const { context } = this.output;
    if (context.state !== 'running') context.resume().catch((error: unknown) => console.warn('[sound] not allowed to start yet', error));
    void this.ready();
  }

  /** Resolves when every sound can be played. */
  ready(): Promise<void> {
    if (!this.output) return Promise.resolve();
    return (this.loading ??= this.load(this.output.context));
  }

  /** Plays what happened, as heard from `ear`. */
  play(cues: readonly Cue[], ear: Ear): void {
    for (const cue of cues) {
      const { gain, pan } = carried(cue.at, ear);
      this.sound(cue.sound, gain * (cue.gain ?? 1), pan, cue.pitch ?? 1);
    }
  }

  private sound(name: SoundName, gain: number, pan: number, pitch: number): void {
    const { output } = this;
    const buffer = this.made.get(name);
    if (!output || !buffer || this.isMuted || gain < 0.01 || output.context.state !== 'running') return;
    const { volume, most, gap, wander } = RECIPES[name];
    const rate = pitch * (1 + (Math.random() * 2 - 1) * wander);
    const { context, master } = output;
    if (!this.crowd.admit(name, context.currentTime, buffer.duration / rate, { most, gap })) return;
    const source = new AudioBufferSourceNode(context, { buffer, playbackRate: rate });
    const loud = new GainNode(context, { gain: volume * gain });
    source.connect(loud).connect(new StereoPannerNode(context, { pan })).connect(master);
    source.start();
  }

  private async load(context: AudioContext): Promise<void> {
    if (RECORDINGS.strays.length > 0) console.warn('[sound] these files in sounds/ aren\'t used; check their names:', RECORDINGS.strays.join(', '));
    for (const name of SOUND_NAMES) {
      const samples = level(RECIPES[name].make().samples, SAMPLE_RATE);
      this.made.set(name, bufferOf(context, samples, SAMPLE_RATE));
      await pause();
    }
    await Promise.all(SOUND_NAMES.map((name) => this.loadRecording(context, name)));
  }

  /** Swaps in a recording. If it can't be read, the made sound stays. */
  private async loadRecording(context: AudioContext, name: SoundName): Promise<void> {
    const recording = RECORDINGS.urls[name];
    if (!recording) return;
    try {
      const response = await fetch(recording.url);
      if (!response.ok) throw new Error(`the server answered ${response.status}`);
      const decoded = await context.decodeAudioData(await response.arrayBuffer());
      const channels = Array.from({ length: decoded.numberOfChannels }, (_, i) => decoded.getChannelData(i));
      const samples = tidyRecording(channels, decoded.sampleRate);
      if (!samples) throw new Error('there is nothing to hear in it');
      this.made.set(name, bufferOf(context, samples, decoded.sampleRate));
    } catch (error) {
      this.unreadable.add(name);
      console.warn(`[sound] couldn't use sounds/${recording.file}; using the made sound`, error);
    }
  }
}

function open(muted: boolean): Output {
  const context = new AudioContext();
  const master = new GainNode(context, { gain: muted ? 0 : MASTER });
  // A limiter: ten explosions at once are loud, not broken.
  const limiter = new DynamicsCompressorNode(context, { threshold: -10, knee: 8, ratio: 12, attack: 0.003, release: 0.18 });
  master.connect(limiter).connect(context.destination);
  return { context, master };
}

function bufferOf(context: AudioContext, samples: Float32Array<ArrayBuffer>, sampleRate: number): AudioBuffer {
  const buffer = context.createBuffer(1, samples.length, sampleRate);
  buffer.copyToChannel(samples, 0);
  return buffer;
}

const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function loadMuted(): boolean {
  try {
    return localStorage.getItem(KEY) === 'off';
  } catch {
    return false; // Storage switched off: start with sound on.
  }
}

function saveMuted(muted: boolean): void {
  try {
    localStorage.setItem(KEY, muted ? 'off' : 'on');
  } catch (error) {
    console.warn("[sound] couldn't remember the sound setting:", (error as Error).message);
  }
}
