/** Looking after the game on the internet: putting a version up, fetching the saves, and what runs there. */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer, request, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { tellInsideOnly } from '../../server/inside.ts';
import { defaultProfile } from '../../shared/profile.ts';
import { fetchSaves } from '../../tools/online/fetchSaves.ts';
import { release } from '../../tools/online/release.ts';
import { run as realRun, type Run } from '../../tools/online/run.ts';
import { setPasscode } from '../../tools/online/setPasscode.ts';
import { tempDir } from '../support/fakeServer.ts';

const quiet = () => {};

/** Answers as `says` has it, by how the command starts, and remembers what was run. An Error is a command that fails. */
function pretend(says: Record<string, string | Error>): Run & { ran: string[] } {
  const ran: string[] = [];
  const ask = (program: string, args: string[]): Promise<string> => {
    const command = [program, ...args].join(' ');
    ran.push(command);
    const [, answer] = Object.entries(says).find(([start]) => command.startsWith(start)) ?? [];
    return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer ?? '');
  };
  return { ran, ask, watch: async (program, args) => void (await ask(program, args)), tell: async (program, args, secret) => void (await ask(program, [...args, `<${secret}>`])) };
}

describe('putting a version up', () => {
  const ALL_WELL = { 'git status': '', 'git rev-list': '130\n', 'git rev-parse': '1a2b3c4\n', 'fly machine list': '[{"id":"x"}]', 'fly ssh': '0\n' };
  const deployed = ({ ran }: { ran: string[] }) => ran.filter((command) => command.startsWith('fly deploy'));

  it('checks the game, then that nobody is playing, and only then puts it up, under its number', async () => {
    const run = pretend(ALL_WELL);
    await release([], run, quiet);
    const order = ['npm test', 'fly ssh', 'fly deploy'].map((start) => run.ran.findIndex((command) => command.startsWith(start)));
    expect(order.every((at) => at >= 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(deployed(run)).toEqual(['fly deploy --ha=false --remote-only --image-label v130-1a2b3c4']);
  });

  it.each([
    ['work that is not committed', { 'git status': ' M client/src/app.ts\n' }, "aren't committed"],
    ['a mistake in the code', { 'npm run typecheck': new Error('no') }, "doesn't pass"],
    ['a failing test', { 'npm test': new Error('no') }, "doesn't pass"],
    ['somebody playing', { 'fly ssh': '1\n' }, 'Somebody is playing'],
    ['three of them playing', { 'fly ssh': '3\n' }, '3 players are playing'],
    ['no way to tell', { 'fly ssh': new Error('no') }, "Can't tell"],
    ['an answer that makes no sense', { 'fly ssh': 'hello' }, '--even-if-playing'],
  ])('refuses with %s', async (_name, trouble, words) => {
    const run = pretend({ ...ALL_WELL, ...trouble });
    await expect(release([], run, quiet)).rejects.toThrow(words);
    expect(deployed(run)).toEqual([]);
  });

  it('the very first time there is nobody to ask', async () => {
    const run = pretend({ ...ALL_WELL, 'fly machine list': '[]', 'fly ssh': new Error('no') });
    await release([], run, quiet);
    expect(deployed(run)).toHaveLength(1);
  });

  it('goes back to an earlier version, without checking this one, but not while somebody is playing', async () => {
    const run = pretend({ ...ALL_WELL, 'git status': ' M half-done.ts', 'npm test': new Error('no') });
    await release(['v128-dd58a6a'], run, quiet);
    expect(deployed(run)).toEqual(['fly deploy --ha=false --image registry.fly.io/buildandfight:v128-dd58a6a']);
    await expect(release(['v128-dd58a6a'], pretend({ ...ALL_WELL, 'fly ssh': '2' }), quiet)).rejects.toThrow('playing');
  });

  it('can be told to go ahead when the game is broken', async () => {
    const run = pretend({ ...ALL_WELL, 'fly ssh': new Error('no') });
    await release(['v128-dd58a6a', '--even-if-playing'], run, quiet);
    expect(deployed(run)).toHaveLength(1);
  });

  it.each([['v128'], ['latest'], ['--force'], ['v1-abcdef0', 'v2-abcdef0']])('does not guess what %s means', async (...args) => {
    const run = pretend(ALL_WELL);
    await expect(release(args, run, quiet)).rejects.toThrow('Say nothing');
    expect(run.ran).toEqual([]);
  });
});

describe('setting the passcode', () => {
  const typing = (...answers: string[]) => () => Promise.resolve(answers.shift()!);

  it('hands it over without putting it in the command', async () => {
    const run = pretend({});
    await setPasscode(typing('Wobbly purple rhino', 'wobbly purple rhino'), run, quiet);
    expect(run.ran).toEqual(['fly secrets set PASSCODE=- <Wobbly purple rhino>']);
  });

  it.each([
    ['one that is easy to guess', ['password123', 'password123'], 'easy to guess'],
    ['words run together', ['wobblypurplerhino', 'wobblypurplerhino'], 'spaces between them'],
    ['two that differ', ['wobbly purple rhino', 'wobbly purple hippo'], "aren't the same"],
    ['nothing', ['', ''], 'needs a passcode'],
  ])('refuses %s', async (_name, answers, words) => {
    const run = pretend({});
    await expect(setPasscode(typing(...answers), run, quiet)).rejects.toThrow(words);
    expect(run.ran).toEqual([]);
  });

  it('really does reach the other program, and not through its arguments', async () => {
    const check = "let s='';process.stdin.on('data',(d)=>s+=d).on('end',()=>process.exit(s==='three odd words'?0:1))";
    await realRun.tell(process.execPath, ['-e', check], 'three odd words');
    await expect(realRun.tell(process.execPath, ['-e', check], 'something else')).rejects.toThrow('ended with 1');
  });
});

describe('fetching the saves', () => {
  /** What the pretend host has. */
  function host(files: Record<string, string>): Run {
    return {
      ask: async (_program, args) => {
        const folder = args.at(-1)!;
        await mkdir(folder);
        for (const [name, text] of Object.entries(files)) await writeFile(path.join(folder, name), text);
        return '';
      },
      watch: () => Promise.resolve(),
      tell: () => Promise.resolve(),
    };
  }
  const save = (id: string, name: string) => JSON.stringify({ ...defaultProfile(id), name });

  it('puts them in a folder of their own, and says whose they are', async () => {
    const into = path.join(await tempDir(), 'fetched');
    const said: string[] = [];
    const folder = await fetchSaves(into, 0, host({ 'p1.json': save('p1', 'Ada'), 'p2.json': save('p2', 'Bo'), 'p1.json.bak': 'old' }), (line) => said.push(line));
    expect(path.dirname(folder)).toBe(into);
    expect(said.join()).toContain('2 saves');
    expect(said.join()).toContain('Ada, Bo');
  });

  it('says so if one is damaged, or if there are none', async () => {
    const into = await tempDir();
    await expect(fetchSaves(into, 0, host({ 'p1.json': save('p1', 'Ada').slice(0, 40) }), quiet)).rejects.toThrow('p1 came down damaged');
    await expect(fetchSaves(into, 1, host({}), quiet)).rejects.toThrow('No saves');
  });
});

describe('asking how many are playing', () => {
  let http: Server;
  beforeEach(async () => {
    http = createServer();
    await new Promise<void>((resolve) => http.listen(0, '127.0.0.1', resolve));
  });
  afterEach(() => new Promise((resolve) => http.close(resolve)));

  function ask(addressHeader: string | null, headers: Record<string, string> = {}): Promise<string> {
    const serve = tellInsideOnly(() => 2, addressHeader, (_req, res) => Promise.resolve(void res.end('the door')));
    http.removeAllListeners('request').on('request', (req, res) => void serve(req, res));
    return new Promise((resolve, reject) => {
      const req = request({ host: '127.0.0.1', port: (http.address() as AddressInfo).port, path: '/playing', headers, agent: false }, (res) => {
        res.on('data', (data: Buffer) => resolve(data.toString()));
      });
      req.on('error', reject).end();
    });
  }

  it('is answered on the same computer, and nowhere else', async () => {
    expect(await ask('fly-client-ip')).toBe('2');
    expect(await ask('fly-client-ip', { 'Fly-Client-IP': '203.0.113.1' })).toBe('the door');
  });

  it('is never answered if there is no telling who is outside', async () => {
    expect(await ask(null)).toBe('the door');
  });
});

describe('the watchdog', () => {
  const start = (then: string) =>
    spawn(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', `import { startWatchdog } from './server/watchdog.ts'; startWatchdog({ lookEveryMs: 100, looks: 4 }); ${then}`], { stdio: ['ignore', 'ignore', 'pipe'] });

  it('ends a program that hangs, and says why', async () => {
    const program = start('setTimeout(() => { for (;;); }, 300);');
    let said = '';
    program.stderr.on('data', (data: Buffer) => (said += data.toString()));
    const [, signal] = (await once(program, 'close')) as [number | null, string | null];
    expect(signal).toBe('SIGKILL');
    expect(said).toContain('stopped answering');
  }, 20_000);

  it('leaves alone one that is only busy, and does not keep it from ending', async () => {
    const program = start('let n = 0; const t = setInterval(() => { const end = Date.now() + 150; while (Date.now() < end); if (++n === 10) clearInterval(t); }, 50);');
    const [code, signal] = (await once(program, 'close')) as [number | null, string | null];
    expect([code, signal]).toEqual([0, null]);
  }, 20_000);
});

describe('what leaves this computer', () => {
  it('is only what is named, and never the saves, the design or the tests', async () => {
    const lines = (await readFile('.dockerignore', 'utf8')).split('\n').filter((line) => line && !line.startsWith('#'));
    expect(lines[0]).toBe('*');
    const allowed = lines.filter((line) => line.startsWith('!')).map((line) => line.slice(1));
    expect(allowed).toEqual(['package.json', 'package-lock.json', 'tsconfig.json', 'vite.config.ts', 'art', 'client', 'server', 'shared', 'tools/online/start.sh']);
  });

  it('starts with its lock on, and with one computer that never sleeps', async () => {
    expect(await readFile('Dockerfile', 'utf8')).toMatch(/^ENV ONLINE=1$/m);
    const fly = await readFile('fly.toml', 'utf8');
    for (const line of ['auto_stop_machines = "off"', 'force_https = true', 'DATA_DIR = "/data"', 'destination = "/data"']) expect(fly).toContain(line);
    expect(fly).not.toMatch(/^\s*PASSCODE/m);
  });
});
