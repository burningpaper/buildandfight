/**
 * Crystal Caverns (level 16), laid out one section at a time.
 * Metres, x right, y up. About 1,150 m.
 *
 * An old mine, deep under the hills. The road keeps coming to the edge of a
 * chasm, and the only way over is a runaway mine cart. Drive on when one
 * creeps out from under your feet, sit tight, and drive off at the far side.
 *
 * Some of the caves sparkle; some are dark but for the crystals. Boingos wait
 * on rocks under the rails and jump on beside you. Seven energy fences hold
 * the stations, never a cart or an edge.
 *
 *   a fight at the mine's mouth · the first cart, slow and short · a fight
 *   · the steep one, with a crystal spike at the bottom · the dark cave: a
 *   fight among the worms · the slow one, with Boingos under it · a fight on
 *   the hill · the one that jumps its broken rails · a fight
 *   · two carts in the dark, and the prize on a rock between them · a fight · the long
 *   gallery, with a Rivetron on a rock and spikes overhead · a fight · the
 *   runaway: steep, over a gap, past the last Boingos · Snapjaw and the gate
 */
import { LevelBuilder } from '../builder.ts';
import { bumpy, climb, gateRun, hill, meadow } from '../sections/hills.ts';
import type { LevelDark } from '../sections/manor.ts';
import { CART, ROOF_M, cartLine, type CartLineOptions, type LevelCartLine, type LevelGlow, type LevelSpike } from '../sections/mine.ts';
import type { LevelData } from '../types.ts';

/** How much of the light is gone: where it sparkles, and where it doesn't. */
const DARK = { mouth: 0.16, sparkling: 0.1, dark: 0.66, darkest: 0.72, dim: 0.42 } as const;
/** The flag at a station, this far in from the edge where you drive off. */
const FLAG_IN = 8;

function buildCrystalCaverns() {
  const b = new LevelBuilder('crystal-caverns', -12, 0, 'rock');
  const lines: LevelCartLine[] = [];
  const spikes: LevelSpike[] = [];
  const glows: LevelGlow[] = [];
  const dark: LevelDark[] = [{ from: -12, share: DARK.mouth }];
  const cart = (options: CartLineOptions) => {
    const made = cartLine(b, options);
    lines.push(made.line);
    return made;
  };
  type Line = ReturnType<typeof cart>;
  /** A robot on a rock under the rails, this far along the line. */
  const waiting = (kind: 'boingo' | 'rivetron', { id, from, isleY }: Line, along: number) =>
    b.robotAt({ id: `${kind}-at-${id}-${along}`, kind, x: from + along, y: isleY(along) + 0.1 });
  const spike = (x: number, floor: number, every: number, start = 0) => spikes.push({ id: `spike-${spikes.length + 1}`, x, y: floor + ROOF_M, bottom: floor, every, start });
  const spikeOver = ({ from, deckAt }: Line, along: number, every: number, start = 0) => spike(from + along, deckAt(from + along), every, start);
  const spikeOnRoad = (x: number, every: number, start = 0) => spike(x, b.heightAt(x), every, start);
  const glow = (...xs: number[]) => {
    for (const x of xs) glows.push({ x, y: b.heightAt(x), scale: 0.8 + (glows.length % 3) * 0.25, colour: (glows.length % 4) as LevelGlow['colour'] });
  };
  /** Crystals on the chasm's far walls and under its roof, so a ride in the dark has something to light it. */
  const glowOver = ({ from, deckAt }: Line, ...alongs: number[]) => {
    for (const along of alongs) glows.push({ x: from + along, y: deckAt(from + along) + ROOF_M - 1.5, scale: 1.1, colour: (glows.length % 4) as LevelGlow['colour'], hangs: true });
  };
  const flat = (length: number, humps = 0) => meadow(b, { length, humps, humpWidth: 18, humpHeight: 0.8 });

  // ------------------------------------------------ the mine's mouth, and the first cart
  const mouth = flat(94, 2);
  b.flag('start', 0);
  b.swarm(mouth.start + 38, 2);
  b.robot('boingo', mouth.start + 45).robot('buzzbolt', mouth.start + 51);
  b.fight('mouth-fence', mouth.start + 20, mouth.start + 58);
  b.ammoBox('mine-mouth', mouth.start + 63);
  b.flag('first-cart', mouth.start + 70);
  glow(4, 22, 44, 62, mouth.end - 5);
  const first = cart({ id: 'first', legs: [{ along: 10, up: 0, speed: 6 }, { along: 14, up: -1.5, speed: 7 }, { along: 16, up: 0, speed: CART.creep }] });
  glowOver(first, 20);

  // ------------------------------------------------ a fight, a purple chest, and the steep one
  dark.push({ from: first.to, share: DARK.sparkling });
  const second = flat(86, 2);
  b.flag('old-rails', first.to + FLAG_IN);
  b.swarm(second.start + 21, 2);
  b.robot('rumbleball', second.start + 28).robot('moltworm', second.start + 34);
  b.fight('rails-fence', first.to + FLAG_IN + 1, second.start + 43);
  b.flag('steep-cart', second.start + 54);
  b.cacheOnLedge('ore-shelf', second.start + 62);
  // The first one, over the road, where there's time to see what it does.
  spikeOnRoad(second.start + 74, 8);
  glow(first.to + 2, second.start + 10, second.start + 30, second.start + 48, second.start + 68, second.end - 4);
  const steep = cart({
    id: 'steep',
    legs: [{ along: 6, up: -0.5, speed: 6, slope: -14 }, { along: 16, up: -5.2, speed: 12.5, slope: -20 }, { along: 10, up: -1.8, speed: 12.5 }, { along: 14, up: 0, speed: 11 }, { along: 18, up: 0, speed: CART.creep }],
  });
  spikeOver(steep, 50, 7);
  glowOver(steep, 12, 34);

  // ------------------------------------------------ the dark cave, and the slow one with Boingos under it
  dark.push({ from: steep.to - 6, share: DARK.dark });
  const worms = flat(74, 1);
  b.flag('dark-cave', steep.to + FLAG_IN);
  b.robot('moltworm', worms.start + 18);
  b.swarm(worms.start + 23, 2);
  b.robot('buzzbolt', worms.start + 30).robot('moltworm', worms.start + 36);
  b.fight('dark-fence', steep.to + FLAG_IN + 1, worms.start + 45);
  b.ammoBox('end-of-the-dark-cave', worms.start + 50.3);
  b.flag('slow-cart', worms.start + 56);
  glow(steep.to + 3, worms.start + 5, worms.start + 15, worms.start + 27, worms.start + 39, worms.start + 51, worms.start + 62, worms.end - 3);
  const slow = cart({
    id: 'slow',
    legs: [{ along: 8, up: 0, speed: 4.5 }, { along: 36, up: 0, speed: 4.5 }, { along: 8, up: 0, speed: CART.creep }],
    isles: [[14, 22], [32, 40]],
  });
  waiting('boingo', slow, 18);
  waiting('boingo', slow, 36);
  glowOver(slow, 10, 27, 44);

  // ------------------------------------------------ up the hill, and over the broken rails
  dark.push({ from: slow.to, share: DARK.dim });
  const mound = hill(b, { height: 3, top: 44, flat: 6 });
  const ledge = flat(34);
  b.flag('crystal-hill', slow.to + FLAG_IN);
  b.robot('stormpuff', mound.topStart + 10).robot('boingo', mound.topStart + 15);
  b.swarm(mound.topStart + 19);
  b.robot('moltworm', mound.topStart + 24);
  b.fight('hill-fence', mound.topStart, mound.topStart + 41, mound.top);
  b.flag('broken-rails', ledge.start);
  b.ammoBox('before-the-broken-rails', ledge.start + 15.3);
  b.cacheOnLedge('lamp-room', ledge.start + 8);
  glow(slow.to + 2, mound.topStart + 3, mound.topStart + 24, mound.topStart + 39, ledge.start + 12, ledge.end - 4);
  const jump = cart({
    id: 'jump',
    legs: [
      { along: 14, up: -1, speed: 9 }, { along: 6, up: 0.8, speed: 9, slope: 16 }, { along: 10.4, up: 0, speed: 9, slope: -16, jump: true },
      { along: 6, up: -0.8, speed: 9 }, { along: 14, up: 0, speed: 5 }, { along: 10, up: 0, speed: 5 }, { along: 6, up: 0, speed: CART.creep },
    ],
    isles: [[48, 56]],
  });
  waiting('boingo', jump, 52);
  glowOver(jump, 8, 40);

  // ------------------------------------------------ the treasure cave: a fight, and the prize
  dark.push({ from: jump.to, share: DARK.sparkling });
  const treasure = flat(48, 1);
  b.flag('treasure-cave', jump.to + FLAG_IN);
  b.robot('moltworm', treasure.start + 17);
  b.swarm(treasure.start + 22, 1);
  b.robot('buzzbolt', treasure.start + 27).robot('boingo', treasure.start + 33);
  b.fight('treasure-fence', jump.to + FLAG_IN + 1, treasure.start + 43);
  const bumps = bumpy(b);
  const shore = flat(12);
  b.flag('two-carts', bumps.start + 3);
  b.ammoBox('past-the-treasure-cave', bumps.start + 8);
  glow(jump.to + 3, treasure.start + 6, treasure.start + 20, treasure.start + 38, bumps.start + 2, bumps.end - 3, shore.end - 4);

  // ------------------------------------------------ two carts in the dark, and a rock to change on
  dark.push({ from: shore.end - 10, share: DARK.darkest });
  const inTheDark = cart({ id: 'dark', legs: [{ along: 10, up: 0, speed: 7 }, { along: 12, up: -1.2, speed: 7 }, { along: 12, up: 0, speed: CART.creep }] });
  const rock = flat(14);
  b.flag('the-rock', inTheDark.to + FLAG_IN);
  b.chest({ id: 'lamp-chest', x: inTheDark.to + FLAG_IN + 8, y: b.y, part: 'lamp' });
  glow(inTheDark.to + 3, rock.end - 3);
  const quick = cart({
    id: 'quick',
    legs: [{ along: 6, up: -0.5, speed: 6, slope: -14 }, { along: 12, up: -3.6, speed: 11, slope: -18 }, { along: 8, up: -1.3, speed: 11 }, { along: 14, up: 0, speed: CART.creep }],
  });
  spikeOver(inTheDark, 24, 6.5, 2);
  spikeOver(quick, 33, 7.5, 1);
  glowOver(inTheDark, 9, 26);
  glowOver(quick, 8, 24);

  // ------------------------------------------------ up to the long gallery
  const up = climb(b, { height: 6, top: 84, flat: 4 });
  dark.push({ from: up.topStart, share: DARK.dim });
  b.flag('gallery', quick.to + FLAG_IN);
  b.ammoBox('foot-of-the-gallery', quick.to + FLAG_IN + 5.5);
  b.robot('moltworm', up.topStart + 23);
  b.swarm(up.topStart + 28, 1);
  b.robot('blockhead', up.topStart + 41);
  b.fight('gallery-fence', up.topStart, up.topStart + 50, up.top);
  b.flag('long-cart', up.topStart + 60);
  b.cacheOnLedge('high-shelf', up.topStart + 67);
  glow(quick.to + 3, up.topStart + 4, up.topStart + 22, up.topStart + 40, up.topStart + 72, up.topEnd - 3);
  const gallery = cart({
    id: 'gallery',
    legs: [{ along: 10, up: 0, speed: 6 }, { along: 44, up: -2, speed: 6 }, { along: 10, up: 0, speed: CART.creep }],
    isles: [[18, 26], [40, 48]],
  });
  waiting('rivetron', gallery, 22);
  waiting('boingo', gallery, 44);
  spikeOver(gallery, 33, 7, 3);
  spikeOver(gallery, 55, 6, 1);
  glowOver(gallery, 8, 30, 54);

  // ------------------------------------------------ the last station, and the runaway
  dark.push({ from: gallery.to, share: DARK.dark });
  const engine = climb(b, { height: 4, top: 70, flat: 4 });
  b.flag('engine-room', gallery.to + FLAG_IN);
  b.robot('moltworm', engine.topStart + 15);
  b.swarm(engine.topStart + 19, 2);
  b.robot('boingo', engine.topStart + 24).robot('rumbleball', engine.topStart + 31).robot('buzzbolt', engine.topStart + 36);
  b.fight('engine-fence', engine.topStart, engine.topStart + 44, engine.top);
  b.ammoBox('past-the-engine-room', engine.topStart + 49);
  b.flag('runaway', engine.topStart + 54);
  glow(gallery.to + 3, engine.topStart + 3, engine.topStart + 15, engine.topStart + 31, engine.topStart + 48, engine.topStart + 60, engine.topEnd - 3);
  const runaway = cart({
    id: 'runaway',
    legs: [
      { along: 6, up: -0.5, speed: 6, slope: -14 }, { along: 18, up: -5.9, speed: 12.5, slope: -20 }, { along: 9, up: -1.6, speed: 12 }, { along: 6, up: 0.9, speed: 11, slope: 16 },
      { along: 13, up: 0, speed: 11, slope: -16, jump: true }, { along: 6, up: -0.9, speed: 11 }, { along: 15, up: 0, speed: 5 }, { along: 14, up: 0, speed: 5 }, { along: 6, up: 0, speed: CART.creep },
    ],
    isles: [[72, 82]],
  });
  waiting('boingo', runaway, 75);
  waiting('boingo', runaway, 79);
  spikeOver(runaway, 30, 6, 0);
  spikeOver(runaway, 64, 7, 2.5);
  glowOver(runaway, 14, 46, 70, 86);

  // ------------------------------------------------ Snapjaw and the gate
  dark.push({ from: runaway.to - 4, share: DARK.sparkling });
  const last = gateRun(b, { length: 58, flag: 'before-the-boss' });
  b.robot('snapjaw', last.start + 48.5, 0, 'snapjaw-gate');
  glow(runaway.to + 3, last.start + 6, last.start + 24, last.start + 38, last.start + 54);

  const level: LevelData = { ...b.build(), mine: { lines, spikes, glows, dark } };
  return { level, lines: { first, steep, slow, jump, dark: inTheDark, quick, gallery, runaway } };
}

const built = buildCrystalCaverns();

export const CRYSTAL_CAVERNS: LevelData | null = built.level;

/** The cart lines, named so tests can talk about them. */
export const CAVERNS = built.lines;
