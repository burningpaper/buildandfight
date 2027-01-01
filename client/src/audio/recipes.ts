/**
 * Every sound in the game: what it's for, how loud it is next to the others,
 * and how it's made. To change one, change its numbers here and listen at
 * `/?gallery=sounds`; to replace one, put a recording in `sounds/`.
 *
 * iPad and iPhone speakers can't play deep notes. A boom that's all bass is
 * silence on them, so every boom here has a crack and a crunch on top.
 */
import { Sketch } from './sketch.ts';

export interface Recipe {
  /** What it's called on the listening page. */
  label: string;
  /** When it's heard. */
  when: string;
  /** How loud, 0 to 1, next to the others. */
  volume: number;
  /** The most at once, and the least time between two, seconds. */
  most: number;
  gap: number;
  /** How much the pitch wanders from one to the next, so repeats don't sound like a machine. */
  wander: number;
  make(): Sketch;
}

const METAL = [1, 1.58, 2.24, 2.92, 4.15] as const;

const recipe = (r: Recipe): Recipe => r;

export const RECIPES = {
  cannon: recipe({
    label: 'Cannon', when: 'You fire your cannon', volume: 0.42, most: 4, gap: 0.05, wander: 0.05,
    make: () => new Sketch(0.4, 11)
      .tone({ from: 620, to: 95, slide: 0.035, gain: 1, decay: 0.09, wave: 'triangle' })
      .noise({ below: 5200, settle: 500, above: 180, gain: 0.8, decay: 0.045 })
      .crunch(1.8),
  }),
  laser: recipe({
    label: 'Laser cannon', when: 'You fire a laser cannon', volume: 0.36, most: 3, gap: 0.06, wander: 0.04,
    make: () => new Sketch(0.55, 31)
      .tone({ from: 3200, to: 520, slide: 0.09, gain: 0.6, decay: 0.11, wave: 'saw' })
      .tone({ from: 1600, to: 380, slide: 0.12, gain: 0.7, decay: 0.15, wave: 'triangle' })
      .noise({ below: 9000, settle: 3000, above: 1500, gain: 0.3, decay: 0.03 })
      .crunch(1.3),
  }),
  launch: recipe({
    label: 'Rocket launcher', when: 'You fire a rocket launcher', volume: 0.46, most: 3, gap: 0.08, wander: 0.05,
    make: () => new Sketch(1, 32)
      .tone({ from: 340, to: 120, slide: 0.05, gain: 1, decay: 0.08, wave: 'triangle' })
      .noise({ at: 0.04, below: 1200, settle: 3600, above: 300, gain: 0.9, attack: 0.04, decay: 0.24 })
      .crunch(1.6),
  }),
  clang: recipe({
    label: 'Clang', when: 'Your shot hits something', volume: 0.36, most: 4, gap: 0.05, wander: 0.09,
    make: () => new Sketch(0.45, 12)
      .ring({ pitch: 520, notes: METAL, gain: 0.5, decay: 0.09 })
      .noise({ below: 7000, settle: 2500, above: 700, gain: 0.45, decay: 0.018 }),
  }),
  ting: recipe({
    label: 'Ting', when: 'A shield stops your shot', volume: 0.36, most: 3, gap: 0.07, wander: 0.04,
    make: () => new Sketch(0.7, 13)
      .ring({ pitch: 1480, notes: [1, 1.51, 2.42, 3.1], gain: 0.5, decay: 0.16 })
      .tone({ from: 2600, to: 1500, slide: 0.03, gain: 0.25, decay: 0.05, wave: 'triangle' }),
  }),
  thud: recipe({
    label: 'Thud', when: 'A shot lands on the ground', volume: 0.2, most: 3, gap: 0.07, wander: 0.12,
    make: () => new Sketch(0.3, 14)
      .tone({ from: 300, to: 110, slide: 0.04, gain: 0.8, decay: 0.05 })
      .noise({ below: 1500, settle: 350, above: 160, gain: 0.8, decay: 0.05 }),
  }),
  blaster: recipe({
    label: 'Blaster', when: 'A robot shoots at you', volume: 0.3, most: 4, gap: 0.05, wander: 0.05,
    make: () => new Sketch(0.25, 15)
      .tone({ from: 2100, to: 330, slide: 0.045, gain: 0.7, decay: 0.05, wave: 'square' })
      .tone({ from: 1050, to: 240, slide: 0.05, gain: 0.5, decay: 0.06, wave: 'triangle' }),
  }),
  rocket: recipe({
    label: 'Rocket', when: 'A robot fires a rocket', volume: 0.4, most: 3, gap: 0.09, wander: 0.06,
    make: () => new Sketch(0.9, 16)
      .noise({ below: 900, settle: 4200, above: 350, gain: 0.8, attack: 0.03, decay: 0.2 })
      .tone({ from: 260, to: 780, slide: 0.25, gain: 0.3, attack: 0.02, decay: 0.16, wave: 'saw' })
      .crunch(1.3),
  }),
  blast: recipe({
    label: 'Rocket blast', when: 'A rocket goes off', volume: 0.55, most: 3, gap: 0.06, wander: 0.08,
    make: () => new Sketch(1, 17)
      .noise({ below: 6500, settle: 500, above: 140, gain: 1, decay: 0.11 })
      .tone({ from: 420, to: 70, slide: 0.06, gain: 0.9, decay: 0.13 })
      .crunch(2.2)
      .echo(0.3),
  }),
  warning: recipe({
    label: 'Look out', when: 'A robot is about to attack', volume: 0.24, most: 2, gap: 0.18, wander: 0.03,
    make: () => new Sketch(0.34, 18)
      .tone({ from: 780, gain: 0.6, attack: 0.004, decay: 0.045, wave: 'square' })
      .tone({ at: 0.11, from: 1170, gain: 0.6, attack: 0.004, decay: 0.05, wave: 'square' }),
  }),
  chomp: recipe({
    label: 'Chomp', when: 'A robot bites or grabs you', volume: 0.42, most: 2, gap: 0.12, wander: 0.08,
    make: () => new Sketch(0.4, 19)
      .noise({ below: 3800, settle: 900, above: 300, gain: 0.7, decay: 0.03 })
      .ring({ at: 0.045, pitch: 310, notes: METAL, gain: 0.6, decay: 0.06 })
      .noise({ at: 0.045, below: 5200, settle: 1200, above: 300, gain: 0.8, decay: 0.03 })
      .crunch(1.6),
  }),
  stomp: recipe({
    label: 'Stomp', when: 'A robot lands or slams the ground', volume: 0.5, most: 2, gap: 0.1, wander: 0.07,
    make: () => new Sketch(0.7, 20)
      .tone({ from: 260, to: 58, slide: 0.05, gain: 1, decay: 0.13 })
      .noise({ below: 2200, settle: 300, above: 120, gain: 0.8, decay: 0.08 })
      .debris({ at: 0.05, lasts: 0.3, bits: 7, pitch: 700, gain: 0.12, decay: 0.02 })
      .crunch(1.7),
  }),
  crash: recipe({
    label: 'Crash', when: 'A robot rams you', volume: 0.5, most: 2, gap: 0.12, wander: 0.07,
    make: () => new Sketch(0.9, 21)
      .noise({ below: 6000, settle: 1100, above: 200, gain: 0.9, decay: 0.07 })
      .ring({ pitch: 230, notes: METAL, gain: 0.7, decay: 0.12 })
      .debris({ at: 0.05, lasts: 0.5, bits: 9, pitch: 900, gain: 0.22, decay: 0.035 })
      .crunch(1.7),
  }),
  dryClick: recipe({
    label: 'Click! Empty', when: 'A weapon fires the last it had', volume: 0.5, most: 1, gap: 0.3, wander: 0.02,
    make: () => new Sketch(0.7, 70)
      .noise({ below: 6000, above: 1800, gain: 0.8, decay: 0.012 })
      .noise({ at: 0.12, below: 5000, above: 1500, gain: 0.7, decay: 0.012 })
      .tone({ at: 0.24, from: 392, to: 190, slide: 0.18, gain: 0.6, decay: 0.16, wave: 'triangle' }),
  }),
  ruined: recipe({
    label: 'Weapon ruined', when: 'A weapon fires its very last shot', volume: 0.6, most: 1, gap: 0.5, wander: 0,
    make: () => new Sketch(1.6, 71)
      .tone({ from: 240, to: 620, slide: 0.07, gain: 0.8, decay: 0.12, wave: 'triangle' })
      .noise({ at: 0.1, below: 6000, settle: 600, above: 200, gain: 0.8, decay: 0.09 })
      .debris({ at: 0.14, lasts: 1, bits: 16, pitch: 1500, gain: 0.35, decay: 0.05 })
      .tone({ at: 0.3, from: 392, to: 130, slide: 0.35, gain: 0.5, decay: 0.4, wave: 'triangle' }),
  }),
  hurt: recipe({
    label: 'Hurt', when: 'You lose health', volume: 0.42, most: 2, gap: 0.12, wander: 0.08,
    make: () => new Sketch(0.35, 22)
      .tone({ from: 440, to: 150, slide: 0.06, gain: 0.8, decay: 0.07, wave: 'saw' })
      .noise({ below: 3000, settle: 700, above: 250, gain: 0.7, decay: 0.035 })
      .crunch(2),
  }),
  robotPop: recipe({
    label: 'Small robot bursts', when: 'You beat a small robot', volume: 0.55, most: 3, gap: 0.06, wander: 0.08,
    make: () => new Sketch(1.1, 23)
      .noise({ below: 7000, settle: 700, above: 180, gain: 1, decay: 0.08 })
      .tone({ from: 700, to: 110, slide: 0.05, gain: 0.8, decay: 0.09, wave: 'triangle' })
      .crunch(1.9)
      .debris({ at: 0.09, lasts: 0.7, bits: 12, pitch: 1300, gain: 0.3, decay: 0.03 }),
  }),
  robotBoom: recipe({
    label: 'Big robot blows up', when: 'You beat a big robot', volume: 0.75, most: 2, gap: 0.08, wander: 0.05,
    make: () => new Sketch(1.8, 24)
      .noise({ below: 6500, settle: 380, above: 110, gain: 1, decay: 0.2 })
      .tone({ from: 380, to: 52, slide: 0.09, gain: 1, decay: 0.24 })
      .noise({ at: 0.13, below: 3500, settle: 400, above: 130, gain: 0.7, decay: 0.16 })
      .crunch(2.2)
      .debris({ at: 0.16, lasts: 1.1, bits: 18, pitch: 800, gain: 0.32, decay: 0.05 })
      .echo(0.25),
  }),
  explosion: recipe({
    label: 'Explosion', when: 'Your vehicle is wrecked', volume: 1, most: 2, gap: 0.2, wander: 0.04,
    make: () => new Sketch(2.6, 25)
      .noise({ below: 9000, above: 1200, gain: 0.7, decay: 0.03 })
      .noise({ below: 5000, settle: 320, above: 90, gain: 1, decay: 0.34 })
      .tone({ from: 320, to: 42, slide: 0.12, gain: 1, decay: 0.36 })
      .noise({ at: 0.2, below: 2600, settle: 300, above: 100, gain: 0.8, decay: 0.3 })
      .crunch(2.6)
      .debris({ at: 0.25, lasts: 1.7, bits: 26, pitch: 620, gain: 0.34, decay: 0.06 })
      .echo(0.32),
  }),
  fenceUp: recipe({
    label: 'Fence on', when: 'A fight starts', volume: 0.4, most: 1, gap: 0.5, wander: 0,
    make: () => new Sketch(1, 26)
      .tone({ from: 110, to: 520, slide: 0.22, gain: 0.6, attack: 0.03, decay: 0.24, wave: 'saw' })
      .tone({ from: 113, to: 526, slide: 0.22, gain: 0.5, attack: 0.03, decay: 0.24, wave: 'square' })
      .noise({ at: 0.04, below: 6000, above: 1800, gain: 0.25, decay: 0.12 }),
  }),
  fenceDown: recipe({
    label: 'Fence off', when: 'The last robot falls and the road opens', volume: 0.5, most: 1, gap: 0.5, wander: 0,
    make: () => new Sketch(1.5, 27)
      .tone({ from: 560, to: 70, slide: 0.18, gain: 0.45, decay: 0.2, wave: 'saw' })
      .tone({ at: 0.36, from: 523, gain: 0.5, attack: 0.005, decay: 0.12, wave: 'triangle' })
      .tone({ at: 0.48, from: 659, gain: 0.5, attack: 0.005, decay: 0.12, wave: 'triangle' })
      .tone({ at: 0.6, from: 1047, gain: 0.6, attack: 0.005, decay: 0.24, wave: 'triangle' }),
  }),
  health: recipe({
    label: 'Health', when: 'You pick up health', volume: 0.4, most: 1, gap: 0.2, wander: 0,
    make: () => new Sketch(0.8, 28)
      .tone({ from: 659, gain: 0.5, attack: 0.004, decay: 0.09, wave: 'triangle' })
      .tone({ at: 0.08, from: 880, gain: 0.5, attack: 0.004, decay: 0.09, wave: 'triangle' })
      .tone({ at: 0.16, from: 1319, gain: 0.6, attack: 0.004, decay: 0.18, wave: 'triangle' }),
  }),
  pump: recipe({
    label: 'Pump', when: 'Big Grudge pumps his tyre up again', volume: 0.4, most: 1, gap: 0.4, wander: 0.03,
    make: () => new Sketch(1, 33)
      .noise({ below: 3200, settle: 1800, above: 700, gain: 0.8, attack: 0.02, decay: 0.07 })
      .tone({ from: 190, to: 300, slide: 0.1, gain: 0.4, attack: 0.01, decay: 0.07, wave: 'triangle' })
      .noise({ at: 0.22, below: 4200, settle: 2300, above: 800, gain: 0.8, attack: 0.02, decay: 0.07 })
      .tone({ at: 0.22, from: 260, to: 400, slide: 0.1, gain: 0.4, attack: 0.01, decay: 0.07, wave: 'triangle' })
      .noise({ at: 0.44, below: 5400, settle: 3000, above: 900, gain: 0.8, attack: 0.02, decay: 0.09 })
      .tone({ at: 0.44, from: 350, to: 560, slide: 0.12, gain: 0.5, attack: 0.01, decay: 0.1, wave: 'triangle' }),
  }),
  // The silly weapons.
  banana: recipe({
    label: 'Banana Boomerang', when: 'You throw a banana', volume: 0.4, most: 2, gap: 0.1, wander: 0.06,
    make: () => new Sketch(0.7, 41)
      .tone({ from: 240, to: 520, slide: 0.05, gain: 0.7, decay: 0.06, wave: 'triangle' })
      .noise({ at: 0.05, below: 2600, settle: 1500, above: 700, gain: 0.7, attack: 0.03, decay: 0.05 })
      .noise({ at: 0.19, below: 2300, settle: 1300, above: 600, gain: 0.5, attack: 0.03, decay: 0.05 })
      .noise({ at: 0.33, below: 2000, settle: 1100, above: 500, gain: 0.35, attack: 0.03, decay: 0.05 }),
  }),
  bonk: recipe({
    label: 'Bonk', when: 'A banana or a glove hits a robot', volume: 0.45, most: 3, gap: 0.06, wander: 0.1,
    make: () => new Sketch(0.4, 42)
      .tone({ from: 760, to: 300, slide: 0.03, gain: 0.9, decay: 0.07, wave: 'triangle' })
      .noise({ below: 3200, settle: 700, above: 250, gain: 0.5, decay: 0.02 })
      .crunch(1.4),
  }),
  catapult: recipe({
    label: 'Pie Thrower', when: 'You throw a pie', volume: 0.42, most: 2, gap: 0.1, wander: 0.05,
    make: () => new Sketch(0.6, 43)
      .ring({ pitch: 190, notes: [1, 2.1, 3.3], gain: 0.8, decay: 0.09 })
      .noise({ at: 0.04, below: 2200, settle: 900, above: 400, gain: 0.7, attack: 0.03, decay: 0.09 })
      .crunch(1.4),
  }),
  splat: recipe({
    label: 'Splat', when: 'A pie or some slime lands', volume: 0.5, most: 3, gap: 0.07, wander: 0.14,
    make: () => new Sketch(0.6, 44)
      .noise({ below: 3600, settle: 420, above: 150, gain: 1, decay: 0.06 })
      .tone({ from: 420, to: 120, slide: 0.05, gain: 0.7, decay: 0.07 })
      .noise({ at: 0.09, below: 1500, settle: 500, above: 250, gain: 0.5, attack: 0.02, decay: 0.06 })
      .crunch(1.7),
  }),
  snow: recipe({
    label: 'Snowman Maker', when: 'You fire snowballs', volume: 0.36, most: 2, gap: 0.1, wander: 0.05,
    make: () => new Sketch(0.7, 45)
      .noise({ below: 7000, settle: 3200, above: 1200, gain: 0.9, attack: 0.02, decay: 0.12 })
      .tone({ from: 900, to: 420, slide: 0.12, gain: 0.3, attack: 0.02, decay: 0.12, wave: 'triangle' }),
  }),
  freeze: recipe({
    label: 'Frozen', when: 'A robot turns into a snowman', volume: 0.4, most: 2, gap: 0.12, wander: 0.05,
    make: () => new Sketch(1, 46)
      .ring({ pitch: 1760, notes: [1, 1.5, 2.01], gain: 0.4, decay: 0.14 })
      .ring({ at: 0.09, pitch: 2349, notes: [1, 1.5], gain: 0.35, decay: 0.16 })
      .noise({ below: 8000, settle: 4000, above: 2200, gain: 0.4, decay: 0.05 }),
  }),
  thwop: recipe({
    label: 'Plunger Launcher', when: 'You fire a plunger, or it sticks', volume: 0.46, most: 2, gap: 0.08, wander: 0.06,
    make: () => new Sketch(0.5, 47)
      .tone({ from: 180, to: 640, slide: 0.05, gain: 1, decay: 0.07, wave: 'triangle' })
      .noise({ below: 1800, settle: 900, above: 300, gain: 0.6, decay: 0.03 })
      .tone({ at: 0.09, from: 700, to: 260, slide: 0.03, gain: 0.5, decay: 0.05 })
      .crunch(1.5),
  }),
  bubbles: recipe({
    label: 'Bubble Blaster', when: 'You blow bubbles', volume: 0.38, most: 2, gap: 0.1, wander: 0.07,
    make: () => new Sketch(0.7, 48)
      .tone({ from: 420, to: 980, slide: 0.06, gain: 0.7, attack: 0.01, decay: 0.05 })
      .tone({ at: 0.1, from: 520, to: 1200, slide: 0.06, gain: 0.7, attack: 0.01, decay: 0.05 })
      .tone({ at: 0.19, from: 640, to: 1500, slide: 0.06, gain: 0.7, attack: 0.01, decay: 0.05 }),
  }),
  pop: recipe({
    label: 'Pop', when: 'A bubble pops, or popcorn lands', volume: 0.32, most: 4, gap: 0.04, wander: 0.2,
    make: () => new Sketch(0.2, 49)
      .tone({ from: 500, to: 1500, slide: 0.015, gain: 0.8, decay: 0.02 })
      .noise({ below: 6000, settle: 2500, above: 700, gain: 0.5, decay: 0.008 }),
  }),
  boing: recipe({
    label: 'Big Punch', when: 'You punch', volume: 0.46, most: 2, gap: 0.1, wander: 0.06,
    make: () => new Sketch(0.8, 50)
      .tone({ from: 260, to: 620, slide: 0.03, gain: 0.8, decay: 0.07, wave: 'triangle' })
      .tone({ at: 0.08, from: 720, to: 300, slide: 0.06, gain: 0.6, decay: 0.07, wave: 'triangle' })
      .tone({ at: 0.17, from: 560, to: 280, slide: 0.05, gain: 0.45, decay: 0.07, wave: 'triangle' })
      .tone({ at: 0.26, from: 460, to: 260, slide: 0.05, gain: 0.3, decay: 0.08, wave: 'triangle' }),
  }),
  squirt: recipe({
    label: 'Slime Squirter', when: 'You squirt slime', volume: 0.36, most: 2, gap: 0.1, wander: 0.08,
    make: () => new Sketch(0.6, 51)
      .noise({ below: 1500, settle: 2800, above: 500, gain: 0.9, attack: 0.02, decay: 0.09 })
      .tone({ from: 340, to: 210, slide: 0.12, gain: 0.5, attack: 0.02, decay: 0.09, wave: 'saw' })
      .crunch(1.3),
  }),
  boombox: recipe({
    label: 'Boom Box', when: 'You play the Boom Box', volume: 0.5, most: 2, gap: 0.15, wander: 0,
    make: () => new Sketch(1, 52)
      .tone({ from: 320, to: 75, slide: 0.05, gain: 1, decay: 0.11 })
      .noise({ below: 4000, settle: 1200, above: 300, gain: 0.5, decay: 0.02 })
      .tone({ at: 0.13, from: 392, gain: 0.35, attack: 0.004, decay: 0.07, wave: 'square' })
      .tone({ at: 0.26, from: 523, gain: 0.35, attack: 0.004, decay: 0.07, wave: 'square' })
      .tone({ at: 0.39, from: 659, gain: 0.35, attack: 0.004, decay: 0.1, wave: 'square' })
      .crunch(1.4),
  }),
  quack: recipe({
    label: 'Quack Mines', when: 'You drop a duck', volume: 0.44, most: 2, gap: 0.14, wander: 0.1,
    make: () => new Sketch(0.7, 53)
      .tone({ from: 560, to: 360, slide: 0.06, gain: 0.8, attack: 0.006, decay: 0.06, wave: 'saw' })
      .tone({ from: 1130, to: 760, slide: 0.06, gain: 0.5, attack: 0.006, decay: 0.05, wave: 'square' })
      .tone({ at: 0.2, from: 600, to: 340, slide: 0.07, gain: 0.8, attack: 0.006, decay: 0.08, wave: 'saw' })
      .tone({ at: 0.2, from: 1210, to: 700, slide: 0.07, gain: 0.5, attack: 0.006, decay: 0.07, wave: 'square' })
      .crunch(1.8),
  }),
  popcorn: recipe({
    label: 'Popcorn Popper', when: 'You fire popcorn', volume: 0.4, most: 2, gap: 0.08, wander: 0.06,
    make: () => new Sketch(0.6, 54)
      .noise({ below: 4500, settle: 1200, above: 350, gain: 0.8, decay: 0.03 })
      .debris({ at: 0.02, lasts: 0.3, bits: 10, pitch: 900, gain: 0.6, decay: 0.012 })
      .crunch(1.5),
  }),
  coin: recipe({
    label: 'Coin', when: 'You bump a power-up box', volume: 0.4, most: 2, gap: 0.06, wander: 0,
    make: () => new Sketch(0.6, 55)
      .tone({ from: 988, gain: 0.5, attack: 0.003, decay: 0.05, wave: 'square' })
      .tone({ at: 0.08, from: 1319, gain: 0.6, attack: 0.003, decay: 0.13, wave: 'square' }),
  }),
  rewind: recipe({
    label: 'Rewind', when: 'The Rewind button winds you back', volume: 0.5, most: 1, gap: 0.5, wander: 0,
    make: () => new Sketch(1.2, 56)
      .tone({ from: 1500, to: 260, slide: 0.3, gain: 0.6, attack: 0.01, decay: 0.32, wave: 'saw' })
      .noise({ below: 5200, settle: 1200, above: 500, gain: 0.5, attack: 0.02, decay: 0.3 })
      .debris({ at: 0.03, lasts: 0.6, bits: 14, pitch: 1500, gain: 0.35, decay: 0.014 })
      .tone({ at: 0.72, from: 420, to: 880, slide: 0.05, gain: 0.6, decay: 0.09, wave: 'triangle' }),
  }),
} satisfies Record<string, Recipe>;

export type SoundName = keyof typeof RECIPES;
export const SOUND_NAMES = Object.keys(RECIPES) as SoundName[];
