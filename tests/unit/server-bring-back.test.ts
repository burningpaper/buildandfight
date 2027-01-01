/** Putting saves back from a day's copy. It's for a bad day, so above all it must never make things worse. */
import { execFile } from 'node:child_process';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { createServer, type AddressInfo } from 'node:net';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { bringBack, type BringBackOptions } from '../../server/bringBack.ts';
import { DailyCopies } from '../../server/dailyCopies.ts';
import { HOST } from '../../server/port.ts';
import { ProfileStore } from '../../server/profileStore.ts';
import { replaceFile } from '../../server/saveFiles.ts';
import { tempDir } from '../support/fakeServer.ts';

const DAY = '2027-01-01';
const KEPT = 'before-bringing-back-2027-01-03T00-00-00-000Z';

describe('bringing saves back', () => {
  let dir: string;
  let said: string[];
  beforeEach(async () => {
    dir = await tempDir();
    said = [];
    await change('p1', { name: 'Sam', foundParts: ['drill'] });
    await change('p2', { name: 'Max', foundParts: ['spring'] });
    await new DailyCopies(dir, { now: () => new Date(2027, 0, 1, 12), schedule: () => () => {} }).start();
    await change('p1', { foundParts: [] });
    await change('p2', { foundParts: [] });
  });

  const change = (id: string, to: object) => new ProfileStore(dir).update(id, (p) => ({ ...p, ...to }));
  const parts = async (id: string) => (await new ProfileStore(dir).load(id)).foundParts;
  const read = (file: string) => readFile(path.join(dir, file), 'utf8');
  const kept = async () => (await readdir(dir)).filter((f) => f.includes('before-bringing-back')).sort();
  const run = (args: string[], options: Partial<BringBackOptions> = {}) =>
    bringBack(args, { dataDir: dir, isGameRunning: () => Promise.resolve(false), now: () => Date.UTC(2027, 0, 3), say: (line) => said.push(line), ...options });
  const all = () => said.join('\n');

  it('lists the days and who is in each, even while the game is running', async () => {
    expect(await run([], { isGameRunning: () => Promise.resolve(true) })).toBe(0);
    expect(all()).toContain(`${DAY}  Sam (p1), Max (p2)`);
  });

  it('says so when there are no copies yet', async () => {
    expect(await run([], { dataDir: await tempDir() })).toBe(0);
    expect(all()).toContain('There are no copies yet');
  });

  it.each([['name', 'Sam'], ['name in any case', 'sAM'], ['id', 'p1']])('brings back one player by %s, and leaves the others alone', async (_how, who) => {
    const before = await read('p1.json');
    expect(await run([DAY, who])).toBe(0);
    expect(await parts('p1')).toEqual(['drill']);
    expect(await parts('p2')).toEqual([]);
    expect(await kept()).toEqual([`p1.${KEPT}.json`]);
    expect(await read(`p1.${KEPT}.json`)).toBe(before);
    expect(all()).toContain(`Sam (p1) is back as on ${DAY}. What they had until now is kept in p1.${KEPT}.json.`);
  });

  it('brings back everybody, and leaves somebody new alone', async () => {
    await change('pnew', { name: 'Zoe', foundParts: ['shield'] });
    expect(await run([DAY])).toBe(0);
    expect(await parts('p1')).toEqual(['drill']);
    expect(await parts('p2')).toEqual(['spring']);
    expect(await parts('pnew')).toEqual(['shield']);
    expect(await kept()).toHaveLength(2);
    expect(all()).toContain(`Zoe (pnew) isn't in the copy for ${DAY}, and was left alone.`);
  });

  it('finds a player with two words in their name, and by a name they took later', async () => {
    await change('p1', { name: 'Captain Sam' });
    expect(await run([DAY, 'captain', 'sam'])).toBe(0);
    expect(all()).toContain('Sam (p1, now called Captain Sam) is back');
  });

  it('brings back a player deleted since', async () => {
    await new ProfileStore(dir).delete('p1', 1);
    expect(await run([DAY, 'Sam'])).toBe(0);
    expect(await parts('p1')).toEqual(['drill']);
    expect(await kept()).toEqual([]);
  });

  it('brings a good save back over a damaged one, and keeps the damaged one as it was', async () => {
    await writeFile(path.join(dir, 'p1.json'), '{ broken');
    expect(await run([DAY, 'Sam'])).toBe(0);
    expect(await parts('p1')).toEqual(['drill']);
    expect(await read(`p1.${KEPT}.json`)).toBe('{ broken');
  });

  describe('changes nothing', () => {
    async function refuses(args: string[], why: string, options: Partial<BringBackOptions> = {}) {
      const before = await readdir(dir);
      const save = await read('p1.json');
      expect(await run(args, options)).toBe(1);
      expect(all()).toContain(why);
      expect(await readdir(dir)).toEqual(before);
      expect(await read('p1.json')).toBe(save);
    }

    it('while the game is running', () => refuses([DAY], 'The game is running', { isGameRunning: () => Promise.resolve(true) }));
    it.each(['2026-12-31', 'yesterday', '..', `../copies/${DAY}`, 'unfinished.tmp'])('for a day without a copy: %s', (day) => refuses([day], "There's no copy for"));
    it("for somebody who isn't in it", () => refuses([DAY, 'Zoe'], 'Nobody called "Zoe"'));
    it('when two could be meant', async () => {
      await change('p1', { name: 'Ben' });
      await change('p2', { name: 'Sam' });
      await refuses([DAY, 'Sam'], 'could be more than one player');
    });
    it('from a copy that has gone bad', async () => {
      await writeFile(path.join(dir, 'copies', DAY, 'p1.json'), '{ broken');
      await refuses([DAY, 'Sam'], "The copy of p1 from 2027-01-01 can't be read");
    });
  });

  it('a full disk leaves the save as it was', async () => {
    const before = await read('p1.json');
    const writing = { write: () => Promise.reject(new Error('ENOSPC')), rename: () => Promise.resolve() };
    await expect(run([DAY, 'Sam'], { writing })).rejects.toThrow('ENOSPC');
    expect(await read('p1.json')).toBe(before);
    expect(await read(`p1.${KEPT}.json`)).toBe(before);
  });

  it('the kept save can itself be put back by hand', async () => {
    const before = await read('p1.json');
    await run([DAY, 'Sam']);
    await replaceFile(path.join(dir, 'p1.json'), await read(`p1.${KEPT}.json`));
    expect(await read('p1.json')).toBe(before);
  });

  it('the real command respects DATA_DIR and PORT, and sees a running game', async () => {
    await mkdir(path.join(dir, 'copies'), { recursive: true });
    const game = createServer();
    await new Promise<void>((resolve) => game.listen(0, HOST, resolve));
    const env = { ...process.env, DATA_DIR: dir, PORT: String((game.address() as AddressInfo).port) };
    const command = (...args: string[]) =>
      new Promise<{ code: unknown; out: string }>((resolve) => {
        execFile(process.execPath, ['--import', 'tsx', 'server/bringBackCommand.ts', ...args], { env }, (error, out) => resolve({ code: error?.code ?? 0, out }));
      });
    try {
      expect(await command(DAY, 'Sam')).toEqual({ code: 1, out: expect.stringContaining('The game is running') });
      expect(await parts('p1')).toEqual([]);
    } finally {
      await new Promise((resolve) => game.close(resolve));
    }
    expect(await command(DAY, 'Sam')).toEqual({ code: 0, out: expect.stringContaining('Sam (p1) is back') });
    expect(await parts('p1')).toEqual(['drill']);
  });
});
