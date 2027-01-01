/**
 * Whispering Woods (LEVELS.md, level 2), laid out one section at a time.
 * Metres, x right, y up. About 1,265 m.
 *
 * An old wood with a river winding through it. You cross on rope bridges that
 * sag and sway, or leap where there isn't one. The hills have logs stacked on
 * top, which roll down at you. It comes after Green Hills, so it's a little
 * harder than that, and kinder than the desert.
 *
 * Seven energy fences hold the road, each until its pack is beaten. They stand
 * on open meadow, short of the rivers and of where the logs roll, because a
 * fight means backing away. On the crossings and hills there's hardly anyone.
 *
 * The road, left to right:
 *
 *   the edge of the wood, and a small fight · a little bridge · a fight
 *   · one log on a hill
 *   · the long bridge to the treehouse, with the saw blade in a chest under it,
 *     and a fight behind it
 *   · a leap to an island, and a bridge off it · a fight · two logs
 *   · a calm glade · bumps · the longest bridge · a fight
 *   · three logs on the big hill · a fight · two leaps in a row
 *   · one last hill, one last bridge · the last fight · Snapjaw and the gate
 */
import { LevelBuilder } from './builder.ts';
import { bumpy, gateRun, hill, meadow } from './sections/hills.ts';
import { bridge, leap, logHill } from './sections/woods.ts';
import type { LevelData } from './types.ts';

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
  // A small pack, so the first fence explains itself.
  b.swarm(22);
  b.robot('buzzbolt', 30);
  b.fight('edge-fence', 1, 41);
  b.ammoBox('wood-edge', 47);
  mushrooms(b, [-5, 1.1], [13, 0.8], [48, 1.2]);
  bridges.push(bridge(b, { id: 'little-bridge', width: 13 }));

  // ------------------------------------------------ the first log
  const second = meadow(b, { length: 68, humps: 2, humpWidth: 18, humpHeight: 0.6 });
  b.flag('over-the-river', second.start + 14);
  b.robot('buzzbolt', second.start + 34).robot('boingo', second.start + 40, 0.5);
  b.swarm(second.start + 44);
  // The log wakes 10 m before the meadow ends: past the fence, so not in the fight.
  b.fight('river-fence', second.start + 15, second.start + 54);
  mushrooms(b, [second.start + 8, 0.9], [second.start + 62, 1.3]);
  hills.push(logHill(b, { height: 5, top: 26, flat: 14, logs: 1 }));
  // Past the logs: the flag for the fight before the hill.
  b.flag('first-log', hills[0]!.topStart + 7);
  b.ammoBox('first-log-hilltop', hills[0]!.topStart + 14);
  b.robot('buzzbolt', hills[0]!.topEnd - 3);

  // ------------------------------------------------ the long bridge to the treehouse
  const third = meadow(b, { length: 38, humps: 1, humpWidth: 16, humpHeight: 0.5 });
  b.flag('to-the-treehouse', third.start + 12);
  // Where the log ends up, once it has.
  b.cacheOnLedge('foot-of-the-log-hill', third.start + 9);
  b.robot('buzzbolt', third.start + 26);
  bridges.push(bridge(b, { id: 'treehouse-bridge', width: 24, rise: 0.5 }));
  const grove = meadow(b, { length: 84, humps: 1, humpWidth: 34, humpHeight: 0.4 });
  b.flag('treehouse', grove.start + 5);
  const treehouse = grove.start + 16;
  b.scenery('treehouse', treehouse, b.heightAt(treehouse), 1);
  b.chest({ id: 'treehouse', x: grove.start + 22, y: b.heightAt(grove.start + 22), part: 'saw' });
  b.vine(grove.start + 32);
  // Few friends for a Blockhead: its shield makes for a long fight already.
  b.swarm(grove.start + 44);
  b.robot('blockhead', grove.start + 54);
  // The rest of the grove is the run-up to the leap.
  b.fight('treehouse-fence', grove.start + 6, grove.start + 64);
  mushrooms(b, [grove.start + 9, 1.2], [grove.start + 37, 0.9], [grove.start + 74, 1.1]);

  // ------------------------------------------------ a leap to an island, and a bridge off it
  leaps.push(leap(b, { id: 'first-leap', width: 3 }));
  const island = meadow(b, { length: 30, humps: 0, humpWidth: 1, humpHeight: 0 });
  b.robot('buzzbolt', island.start + 18);
  b.ammoBox('between-the-rivers', island.start + 10);
  mushrooms(b, [island.start + 8, 1]);
  bridges.push(bridge(b, { id: 'island-bridge', width: 18 }));

  // ------------------------------------------------ two logs
  const fourth = meadow(b, { length: 68, humps: 1, humpWidth: 18, humpHeight: 0.6 });
  b.flag('off-the-island', fourth.start + 6);
  b.robot('buzzbolt', fourth.start + 30).robot('boingo', fourth.start + 35, 0.5);
  b.swarm(fourth.start + 38, 2);
  b.robot('rumbleball', fourth.start + 43);
  b.fight('two-logs-fence', fourth.start + 7, fourth.start + 54);
  hills.push(logHill(b, { height: 6, top: 30, flat: 14, logs: 2 }));
  b.flag('two-logs', hills[1]!.topStart + 8);
  b.robot('buzzbolt', hills[1]!.topEnd - 5);
  b.swarm(hills[1]!.topEnd - 4, 2);

  // ------------------------------------------------ a calm glade, then bumps
  const glade = meadow(b, { length: 42, humps: 2, humpWidth: 18, humpHeight: 0.7 });
  b.flag('glade', glade.start + 12);
  b.vine(glade.start + 24);
  b.cacheOnLedge('over-the-glade', glade.start + 21);
  b.ammoBox('end-of-the-glade', glade.start + 34);
  mushrooms(b, [glade.start + 18, 1.4], [glade.start + 30, 0.8], [glade.start + 38, 1]);
  const bumps = bumpy(b);
  b.robot('buzzbolt', bumps.start + 6).robot('boingo', bumps.start + 14, 0.5);
  b.swarm(bumps.start + 18, 2);

  // ------------------------------------------------ the longest bridge
  const fifth = meadow(b, { length: 34, humps: 0, humpWidth: 1, humpHeight: 0 });
  b.flag('longest-bridge', fifth.start + 20);
  bridges.push(bridge(b, { id: 'longest-bridge', width: 34, rise: -0.5 }));
  const sixth = meadow(b, { length: 59, humps: 2, humpWidth: 18, humpHeight: 0.6 });
  b.flag('far-bank', sixth.start + 7);
  b.robot('buzzbolt', sixth.start + 30).robot('boingo', sixth.start + 35, 0.5);
  b.swarm(sixth.start + 39);
  b.fight('far-bank-fence', sixth.start + 8, sixth.start + 54);
  b.ammoBox('past-the-far-bank', sixth.start + 58.7);
  mushrooms(b, [sixth.start + 4, 1.2], [sixth.start + 56, 1]);

  // ------------------------------------------------ the big hill: three logs
  const before = meadow(b, { length: 20, humps: 0, humpWidth: 1, humpHeight: 0 });
  b.flag('big-hill', before.start + 4);
  hills.push(logHill(b, { height: 7, top: 34, flat: 14, logs: 3 }));
  b.robot('buzzbolt', hills[2]!.topEnd - 10);
  b.swarm(hills[2]!.topEnd - 6, 2);

  // ------------------------------------------------ two leaps in a row
  const seventh = meadow(b, { length: 70, humps: 0, humpWidth: 1, humpHeight: 0 });
  b.flag('two-leaps', seventh.start + 6);
  b.vine(seventh.start + 14);
  b.swarm(seventh.start + 28);
  b.robot('blockhead', seventh.start + 40);
  b.fight('leaps-fence', seventh.start + 7, seventh.start + 52);
  leaps.push(leap(b, { id: 'second-leap', width: 3 }));
  meadow(b, { length: 22, humps: 0, humpWidth: 1, humpHeight: 0 });
  leaps.push(leap(b, { id: 'third-leap', width: 3 }));

  // ------------------------------------------------ one last hill, one last bridge
  const eighth = meadow(b, { length: 36, humps: 1, humpWidth: 18, humpHeight: 0.6 });
  b.flag('over-the-leaps', eighth.start + 9);
  b.robot('buzzbolt', eighth.start + 24);
  b.ammoBox('past-the-leaps', eighth.start + 32);
  mushrooms(b, [eighth.start + 14, 1.1]);
  const lastHill = hill(b, { height: 4, top: 18, flat: 8 });
  b.robot('boingo', lastHill.topStart + 8, 0.5);
  bridges.push(bridge(b, { id: 'last-bridge', width: 20 }));
  const ninth = meadow(b, { length: 68, humps: 2, humpWidth: 18, humpHeight: 0.7 });
  b.flag('last-stretch', ninth.start + 6);
  b.vine(ninth.start + 13);
  b.robot('buzzbolt', ninth.start + 30);
  b.swarm(ninth.start + 35);
  b.robot('boingo', ninth.start + 42, 0.5).robot('rumbleball', ninth.start + 48);
  b.fight('last-fence', ninth.start + 7, ninth.start + 59);
  mushrooms(b, [ninth.start + 20, 1], [ninth.start + 44, 1.3]);

  // ------------------------------------------------ Snapjaw and the gate
  const last = gateRun(b, { length: 60, flag: 'before-the-boss' });
  b.cacheOnLedge('last-clearing', last.start + 17.6);
  b.robot('snapjaw', last.start + 48.5, 0, 'snapjaw-gate');
  mushrooms(b, [last.start + 25, 1.2]);

  return { level: b.build(), places: { edge, bridges, leaps, hills, treehouse } };
}

const built = buildWhisperingWoods();

export const WHISPERING_WOODS: LevelData = built.level;

/** Key places, named so tests can talk about them. */
export const WOODS = built.places;
