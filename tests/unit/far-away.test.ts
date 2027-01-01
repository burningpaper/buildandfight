/** The pretend distance the other tests lean on, and playing a fight across it (tests/support/farAway.ts). */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { CLANKOSAURUS_ARENA } from '../../shared/level/clankosaurus.ts';
import { levelData } from '../../shared/level/registry.ts';
import { DISTANCES, Journey, Line, dice } from '../support/farAway.ts';
import { Party } from '../support/pair.ts';
import { starterFull } from '../support/physicsHarness.ts';
import { dodger } from '../support/bossPilots.ts';
import { brawler } from '../support/pilots.ts';

describe('a pretend journey', () => {
  it.each(Object.entries(DISTANCES))('%s: everything arrives, late and in order, and stalls end in a burst', (_name, distance) => {
    const journey = new Journey(new Line(distance, dice(3)));
    const arrived: { sent: number; took: number }[] = [];
    let clock = 0;
    for (let now = 0; now < 62_000; now++) {
      clock = now;
      if (now % 50 === 0 && now < 60_000) journey.send(now, () => arrived.push({ sent: now, took: clock - now }));
      journey.deliver(now);
    }
    expect(arrived.map(({ sent }) => sent)).toEqual(Array.from({ length: 1200 }, (_, n) => n * 50));
    const took = arrived.map((a) => a.took).sort((a, b) => a - b);
    expect(took[600]).toBeGreaterThanOrEqual(distance.roundTrip / 2 - 1);
    expect(took[600]).toBeLessThan((distance.roundTrip + distance.wanders) / 2 + 2);
    expect(took.at(-1)! - took[0]!).toBeGreaterThan(distance.stall * 0.9);
  });
});

it('the game itself knows nothing of it', () => {
  const root = path.resolve(import.meta.dirname, '../..');
  for (const folder of ['client', 'server', 'shared']) {
    const files = readdirSync(path.join(root, folder), { recursive: true, encoding: 'utf8' }).filter((name) => name.endsWith('.ts'));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) expect(readFileSync(path.join(root, folder, file), 'utf8'), file).not.toMatch(/farAway|from '[^']*tests\//);
  }
});

describe.each(['london', 'phoneToLondon'] as const)('three players, each as far from the server as %s', (name) => {
  const party = (level: Parameters<typeof levelData>[0]) => new Party(levelData(level), [starterFull, starterFull, starterFull]).moveAway(DISTANCES[name]);

  it('fight one set of robots: each dies once on every screen, and the fence opens for all', () => {
    const three = party('green-hills');
    for (const device of three.devices) device.play = brawler;
    three.play(120, () => three.devices.every((d) => d.saw('fenceOpened').length > 0));
    three.play(2);
    const destroyed = three.devices.map((d) => d.saw('robotDestroyed').map((e) => e.id).sort());
    expect(destroyed[0]!.length).toBeGreaterThan(0);
    for (const list of destroyed) {
      expect(new Set(list).size).toBe(list.length);
      expect(list).toEqual(destroyed[0]);
    }
    for (const device of three.devices) expect(device.saw('fenceOpened').map((e) => e.id)).toContain('first-fence');
  });

  it('beat one Clankosaurus, once', () => {
    const three = new Party(CLANKOSAURUS_ARENA, [starterFull, starterFull, starterFull]).moveAway(DISTANCES[name]);
    for (const device of three.devices) device.play = dodger;
    three.play(1300, () => three.devices.every((d) => d.saw('levelFinished').length > 0));
    for (const device of three.devices) {
      expect(device.saw('bossDefeated')).toHaveLength(1);
      expect(device.saw('levelFinished')).toHaveLength(1);
    }
  });
});
