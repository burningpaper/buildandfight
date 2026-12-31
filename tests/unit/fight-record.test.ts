/** Writing down how fights went (Stage 70). */
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FightNotes } from '../../client/src/game/fightNotes.ts';
import { FightLog } from '../../server/fightLog.ts';
import { parseFightRecord, type FightRecord } from '../../shared/fightRecord.ts';
import { defaultProfile } from '../../shared/profile.ts';
import { parseClient } from '../../shared/protocol.ts';

const GOOD: FightRecord = { level: 'green-hills', fence: 'meadow-fence', won: true, seconds: 21.5, wrecks: 1, damage: 130, together: false, difficulty: 'medium' };

describe('a fight record', () => {
  it('comes through as a message, without anything extra', () => {
    expect(parseClient(JSON.stringify({ t: 'fightRecord', record: { ...GOOD, extra: 'x' } }))).toEqual({ t: 'fightRecord', record: GOOD });
  });

  it.each([{ level: 'nowhere' }, { fence: '../../etc' }, { fence: 'x'.repeat(40) }, { seconds: -1 }, { wrecks: 'lots' }, { damage: Infinity }, { won: 1 }, { difficulty: 'impossible' }, { difficulty: undefined }])('is refused with %j', (wrong) => {
    expect(parseFightRecord({ ...GOOD, ...wrong })).toBeNull();
  });
});

describe('FightNotes', () => {
  it('counts one fight from waking the pack to the fence opening', () => {
    const told: FightRecord[] = [];
    const notes = new FightNotes('green-hills', 'easy', () => true, (r) => told.push(r));
    notes.note({ type: 'hurt', amount: 50, health: 50 });
    notes.note({ type: 'fightStarted', id: 'a' });
    notes.note({ type: 'hurt', amount: 20, health: 30 });
    notes.note({ type: 'wrecked' });
    for (let i = 0; i < 20; i++) notes.step(0.1);
    notes.note({ type: 'fenceOpened', id: 'a', x: 0, y: 0 });
    notes.stop();
    expect(told).toEqual([{ level: 'green-hills', fence: 'a', won: true, seconds: 2, wrecks: 1, damage: 20, together: true, difficulty: 'easy' }]);
  });

  it('a fight left half way was not won', () => {
    const told: FightRecord[] = [];
    const notes = new FightNotes('green-hills', 'easy', () => false, (r) => told.push(r));
    notes.note({ type: 'fightStarted', id: 'a' });
    notes.stop();
    expect(told[0]).toMatchObject({ fence: 'a', won: false });
  });
});

describe('FightLog', () => {
  const dirs: string[] = [];
  const folder = async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'fights-'));
    dirs.push(dir);
    return dir;
  };
  afterEach(async () => {
    vi.restoreAllMocks();
    await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true })));
  });

  it('adds one line a fight, with who and in what', async () => {
    const log = new FightLog(path.join(await folder(), 'new'), () => new Date(0));
    await log.write(defaultProfile('p1'), GOOD);
    await log.write(defaultProfile('p2'), GOOD);
    const lines = (await readFile(log.file, 'utf8')).trim().split('\n').map((line) => JSON.parse(line) as Record<string, unknown>);
    expect(lines.map((line) => line.player)).toEqual(['p1', 'p2']);
    expect(lines[0]).toMatchObject({ at: '1970-01-01T00:00:00.000Z', body: 'car', ...GOOD });
  });

  it('a failed write is logged, and hurts nobody', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const file = path.join(await folder(), 'a-file');
    await writeFile(file, '');
    await expect(new FightLog(file).write(defaultProfile('p1'), GOOD)).resolves.toBeUndefined();
    expect(error).toHaveBeenCalled();
  });
});
