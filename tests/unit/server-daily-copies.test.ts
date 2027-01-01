/** A copy of every save for each day: made once, whole or not at all, and the newest thirty kept. */
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { DAYS_KEPT, DailyCopies, LOOK_EVERY_MS, copiedDays, dayOf } from '../../server/dailyCopies.ts';
import { ProfileStore } from '../../server/profileStore.ts';
import { fakeTimers, fullDisk, tempDir } from '../support/fakeServer.ts';

const BROKEN = '{ this is not json';
const HOUR = 60 * 60 * 1000;

describe('daily copies', () => {
  let errors: MockInstance;
  let dir: string;
  let now: Date;
  beforeEach(async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    dir = await tempDir();
    now = new Date(2027, 0, 1, 15);
  });
  afterEach(() => vi.restoreAllMocks());

  const inData = (...parts: string[]) => path.join(dir, ...parts);
  const read = (...parts: string[]) => readFile(inData(...parts), 'utf8');
  const inCopies = async () => (await readdir(inData('copies'))).sort();
  const named = (id: string, name: string) => new ProfileStore(dir).update(id, (p) => ({ ...p, name }));
  /** Looks once, with a timer that never goes off. */
  const look = (options = {}) => new DailyCopies(dir, { now: () => now, schedule: () => () => {}, ...options }).start();

  it("names a day as it is where the computer is, and not in London", () => {
    expect(dayOf(new Date(2027, 0, 5, 0, 1))).toBe('2027-01-05');
    expect(dayOf(new Date(2027, 11, 31, 23, 59))).toBe('2027-12-31');
  });

  it('copies every save exactly, and the notes about fights', async () => {
    await named('p1', 'Sam');
    await named('pabc123', 'Max');
    await writeFile(inData('fights.jsonl'), '{"fence":1}\n');
    await look();
    expect((await readdir(inData('copies', '2027-01-01'))).sort()).toEqual(['fights.jsonl', 'p1.json', 'pabc123.json']);
    for (const file of ['p1.json', 'pabc123.json', 'fights.jsonl']) expect(await read('copies', '2027-01-01', file)).toBe(await read(file));
    expect(await inCopies()).toEqual(['2027-01-01']);
    expect(errors).not.toHaveBeenCalled();
  });

  it("leaves out spare copies, kept saves and folders, and isn't taken for a player", async () => {
    await named('p1', 'Sam');
    const store = new ProfileStore(dir);
    await store.backUp();
    await store.keep('p1', 1);
    await look();
    expect(await readdir(inData('copies', '2027-01-01'))).toEqual(['p1.json']);
    expect((await new ProfileStore(dir).list()).map((p) => p.id)).toEqual(['p1']);
  });

  it('never touches the copy of a day that has one', async () => {
    await named('p1', 'Morning');
    await look();
    await named('p1', 'Evening');
    await look();
    expect(await read('copies', '2027-01-01', 'p1.json')).toContain('Morning');
  });

  it('makes the next one when the day changes, and only then', async () => {
    const timers = fakeTimers();
    const start = now.getTime();
    await named('p1', 'Sam');
    await look({ now: () => new Date(start + timers.now()), schedule: timers.schedule });
    const anHourLater = async () => {
      timers.advance(LOOK_EVERY_MS);
      await vi.waitFor(() => expect(timers.pending()).toBe(1));
    };
    for (let hour = 0; hour < 8; hour++) await anHourLater();
    expect(await inCopies()).toEqual(['2027-01-01']);
    await anHourLater();
    expect(await inCopies()).toEqual(['2027-01-01', '2027-01-02']);
  });

  it.each([BROKEN, '', 'null', '[]'])('a damaged save is reported, and the rest are still copied: %j', async (damaged) => {
    await writeFile(inData('p1.json'), damaged);
    await named('p2', 'Max');
    await look();
    expect(await readdir(inData('copies', '2027-01-01'))).toEqual(['p2.json']);
    expect(errors).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('the save for p1 could not be read'), expect.anything());
    expect(await read('p1.json')).toBe(damaged);
  });

  it('makes no folder when there is nothing to copy', async () => {
    await look();
    expect(await copiedDays(dir)).toEqual([]);
    expect(await inCopies()).toEqual([]);
  });

  it('on a full disk: says so, leaves nothing half done, and tries again within the hour', async () => {
    const disk = fullDisk();
    const timers = fakeTimers();
    await named('p1', 'Sam');
    now = new Date(2026, 11, 31);
    await look();
    now = new Date(2027, 0, 1);
    disk.full = true;
    await look({ write: disk.write, schedule: timers.schedule });
    expect(errors).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('could not finish the copy'), expect.objectContaining({ code: 'ENOSPC' }));
    expect(await inCopies()).toEqual(['2026-12-31']);
    expect(await read('p1.json')).toContain('Sam');

    disk.full = false;
    timers.advance(HOUR);
    await vi.waitFor(async () => expect(await inCopies()).toEqual(['2026-12-31', '2027-01-01']));
  });

  it('starts afresh after being stopped halfway', async () => {
    await named('p1', 'Sam');
    await mkdir(inData('copies', 'unfinished.tmp'), { recursive: true });
    await writeFile(inData('copies', 'unfinished.tmp', 'p9.json'), '{"name":"half a sa');
    await look();
    expect(await inCopies()).toEqual(['2027-01-01']);
    expect(await readdir(inData('copies', '2027-01-01'))).toEqual(['p1.json']);
  });

  it('a copies folder that cannot be made stops nothing', async () => {
    await named('p1', 'Sam');
    await writeFile(inData('copies'), 'a file, and not a folder');
    await look();
    expect(errors).toHaveBeenCalledOnce();
  });

  it(`keeps the newest ${DAYS_KEPT} days, and deletes nothing that isn't a day's folder`, async () => {
    await named('p1', 'Sam');
    const others = ['2020-01-01-mine', '2020-1-1', 'before the holiday', '12020-01-01'];
    for (const name of others) await mkdir(inData('copies', name), { recursive: true });
    await writeFile(inData('copies', '2020-01-01'), "a file with a day's name");
    for (let i = 0; i < DAYS_KEPT + 3; i++) {
      now = new Date(2027, 0, 1 + i);
      await look();
    }
    const days = await copiedDays(dir);
    expect(days).toHaveLength(DAYS_KEPT);
    expect(days[0]).toBe('2027-02-02');
    expect(days.at(-1)).toBe('2027-01-04');
    expect(await inCopies()).toEqual([...days, ...others, '2020-01-01'].sort());
  });

  it('keeps old copies for as long as no new one can be made', async () => {
    await named('p1', 'Sam');
    await look();
    const disk = fullDisk();
    disk.full = true;
    now = new Date(2028, 5, 1);
    await look({ write: disk.write });
    expect(await copiedDays(dir)).toEqual(['2027-01-01']);
  });
});
