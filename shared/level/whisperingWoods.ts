/**
 * Whispering Woods (LEVELS.md, level 2), laid out one section at a time.
 * Metres, x right, y up. About 1,100 m.
 *
 * An old wood with a river winding through it. You cross on rope bridges that
 * sag and sway, or leap where there isn't one. The hills have logs stacked on
 * top, which roll down at you. It comes after Green Hills, so it's a little
 * harder than that, and kinder than the desert.
 *
 * The road, left to right:
 *
 *   the edge of the wood · a little bridge · one log on a hill
 *   · the long bridge to the treehouse, with the saw blade in a chest under it
 *   · a leap to an island, and a bridge off it · two logs · a calm glade
 *   · bumps · the longest bridge · three logs on the big hill
 *   · two leaps in a row · one last hill, one last bridge · Snapjaw and the gate
 */
import { LevelBuilder } from './builder.ts';
import { bumpy, gateRun, hill, meadow } from './sections/hills.ts';
import { bridge, leap, logHill } from './sections/woods.ts';
import type { LevelData } from './types.ts';

/** Zipbugs in a row, 1.3 m apart. */
function swarm(b: LevelBuilder, x: number, count = 3): void {
  for (let i = 0; i < count; i++) b.robot('zipbug', x + i * 1.3);
}

/** Red spotted mushrooms by the road: x, and how big. */
function mushrooms(b: LevelBuilder, ...places: [number, number][]): void {
  for (const [x, scale] of places) b.scenery('mushroom', x, b.heightAt(x), scale);
}

function buildWhisperingWoods() {
  const b = new LevelBuilder('whispering-woods', -12, 0, 'grass');
  const bridges: ReturnType<typeof bridge>[] = [];
  const leaps: ReturnType<typeof leap>[] = [];
  const hills: ReturnType<typeof logHill>[] = [];

  // ------------------------------------------------ the edge of the wood, and a little bridge to try
  const edge = meadow(b, { length: 66, humps: 2, humpWidth: 16, humpHeight: 0.7 });
  b.flag('start', 0);
  swarm(b, 22);
  b.robot('buzzbolt', 34).robot('boingo', 42, 0.5);
  mushrooms(b, [-5, 1.1], [13, 0.8], [48, 1.2]);
  bridges.push(bridge(b, { id: 'little-bridge', width: 13 }));

  // ------------------------------------------------ the first log
  const second = meadow(b, { length: 58, humps: 2, humpWidth: 18, humpHeight: 0.6 });
  b.flag('over-the-river', second.start + 14);
  b.robot('buzzbolt', second.start + 30).robot('boingo', second.start + 36, 0.5);
  swarm(b, second.start + 42);
  mushrooms(b, [second.start + 8, 0.9], [second.start + 50, 1.3]);
  hills.push(logHill(b, { height: 5, top: 26, flat: 14, logs: 1 }));
  b.robot('blockhead', hills[0]!.topEnd - 4).robot('buzzbolt', hills[0]!.topEnd - 9);

  // ------------------------------------------------ the long bridge to the treehouse
  const third = meadow(b, { length: 44, humps: 1, humpWidth: 16, humpHeight: 0.5 });
  b.flag('to-the-treehouse', third.start + 12);
  b.robot('rumbleball', third.start + 30).robot('buzzbolt', third.start + 36);
  bridges.push(bridge(b, { id: 'treehouse-bridge', width: 24, rise: 0.5 }));
  const grove = meadow(b, { length: 70, humps: 1, humpWidth: 34, humpHeight: 0.4 });
  b.flag('treehouse', grove.start + 5);
  const treehouse = grove.start + 16;
  b.scenery('treehouse', treehouse, b.heightAt(treehouse), 1);
  b.chest({ id: 'treehouse', x: grove.start + 22, y: b.heightAt(grove.start + 22), part: 'saw' });
  b.vine(grove.start + 32);
  b.robot('buzzbolt', grove.start + 42).robot('blockhead', grove.start + 50);
  swarm(b, grove.start + 56);
  mushrooms(b, [grove.start + 9, 1.2], [grove.start + 37, 0.9], [grove.start + 64, 1.1]);

  // ------------------------------------------------ a leap to an island, and a bridge off it
  leaps.push(leap(b, { id: 'first-leap', width: 3 }));
  const island = meadow(b, { length: 30, humps: 0, humpWidth: 1, humpHeight: 0 });
  b.robot('boingo', island.start + 14, 0.5).robot('buzzbolt', island.start + 20);
  mushrooms(b, [island.start + 8, 1]);
  bridges.push(bridge(b, { id: 'island-bridge', width: 18 }));

  // ------------------------------------------------ two logs
  const fourth = meadow(b, { length: 40, humps: 1, humpWidth: 18, humpHeight: 0.6 });
  b.flag('off-the-island', fourth.start + 7);
  b.robot('rumbleball', fourth.start + 25).robot('boingo', fourth.start + 32, 0.5);
  hills.push(logHill(b, { height: 6, top: 30, flat: 14, logs: 2 }));
  b.robot('buzzbolt', hills[1]!.topEnd - 14).robot('blockhead', hills[1]!.topEnd - 5);
  swarm(b, hills[1]!.topEnd - 12);

  // ------------------------------------------------ a calm glade, then bumps
  const glade = meadow(b, { length: 48, humps: 2, humpWidth: 18, humpHeight: 0.7 });
  b.flag('glade', glade.start + 12);
  b.vine(glade.start + 24);
  mushrooms(b, [glade.start + 18, 1.4], [glade.start + 30, 0.8], [glade.start + 40, 1]);
  const bumps = bumpy(b);
  b.robot('buzzbolt', bumps.start + 6).robot('boingo', bumps.start + 14, 0.5);
  swarm(b, bumps.start + 18, 2);

  // ------------------------------------------------ the longest bridge
  const fifth = meadow(b, { length: 34, humps: 0, humpWidth: 1, humpHeight: 0 });
  b.flag('longest-bridge', fifth.start + 20);
  bridges.push(bridge(b, { id: 'longest-bridge', width: 34, rise: -0.5 }));
  const sixth = meadow(b, { length: 50, humps: 2, humpWidth: 18, humpHeight: 0.6 });
  b.robot('buzzbolt', sixth.start + 8).robot('boingo', sixth.start + 18, 0.5);
  b.robot('blockhead', sixth.start + 28);
  mushrooms(b, [sixth.start + 4, 1.2], [sixth.start + 44, 1]);

  // ------------------------------------------------ the big hill: three logs
  const before = meadow(b, { length: 20, humps: 0, humpWidth: 1, humpHeight: 0 });
  b.flag('big-hill', before.start + 4);
  hills.push(logHill(b, { height: 7, top: 34, flat: 14, logs: 3 }));
  b.robot('rumbleball', hills[2]!.topEnd - 16).robot('buzzbolt', hills[2]!.topEnd - 10);
  swarm(b, hills[2]!.topEnd - 6);

  // ------------------------------------------------ two leaps in a row
  const seventh = meadow(b, { length: 40, humps: 0, humpWidth: 1, humpHeight: 0 });
  b.flag('two-leaps', seventh.start + 6);
  b.vine(seventh.start + 14);
  b.robot('buzzbolt', seventh.start + 24);
  leaps.push(leap(b, { id: 'second-leap', width: 3 }));
  const stone = meadow(b, { length: 22, humps: 0, humpWidth: 1, humpHeight: 0 });
  b.robot('boingo', stone.start + 12, 0.5);
  leaps.push(leap(b, { id: 'third-leap', width: 3 }));

  // ------------------------------------------------ one last hill, one last bridge
  const eighth = meadow(b, { length: 36, humps: 1, humpWidth: 18, humpHeight: 0.6 });
  b.flag('over-the-leaps', eighth.start + 9);
  b.robot('buzzbolt', eighth.start + 24);
  mushrooms(b, [eighth.start + 14, 1.1]);
  const lastHill = hill(b, { height: 4, top: 18, flat: 8 });
  b.robot('boingo', lastHill.topStart + 5, 0.5).robot('blockhead', lastHill.topStart + 14);
  bridges.push(bridge(b, { id: 'last-bridge', width: 20 }));
  const ninth = meadow(b, { length: 66, humps: 2, humpWidth: 18, humpHeight: 0.7 });
  b.flag('last-stretch', ninth.start + 6);
  b.vine(ninth.start + 13);
  b.robot('buzzbolt', ninth.start + 26);
  swarm(b, ninth.start + 38);
  b.robot('boingo', ninth.start + 48, 0.5).robot('rumbleball', ninth.start + 58);
  mushrooms(b, [ninth.start + 20, 1], [ninth.start + 44, 1.3]);

  // ------------------------------------------------ Snapjaw and the gate
  const last = gateRun(b, { length: 60, flag: 'before-the-boss' });
  b.robot('snapjaw', last.start + 48.5, 0, 'snapjaw-gate');
  mushrooms(b, [last.start + 25, 1.2]);

  return { level: b.build(), places: { edge, bridges, leaps, hills, treehouse } };
}

const built = buildWhisperingWoods();

export const WHISPERING_WOODS: LevelData = built.level;

/** Key places, named so tests can talk about them. */
export const WOODS = built.places;
