/** Starting the game when it's already running: a clear message, and nothing touched. */
import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createServer, type AddressInfo, type Server } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { HOST } from '../../server/port.ts';
import { tempDir } from '../support/fakeServer.ts';

describe('starting when the port is taken', () => {
  let other: Server;
  let port: number;
  beforeEach(async () => {
    other = createServer();
    await new Promise<void>((resolve) => other.listen(0, HOST, resolve));
    port = (other.address() as AddressInfo).port;
  });
  afterEach(() => new Promise((resolve) => other.close(resolve)));

  async function run(script: string, ...args: string[]): Promise<{ code: unknown; said: string }> {
    const env = { ...process.env, PORT: String(port), DATA_DIR: await tempDir() };
    return new Promise((resolve) => {
      execFile(process.execPath, ['--import', 'tsx', script, ...args], { env }, (error, _out, said) => resolve({ code: error?.code ?? 0, said }));
    });
  }

  it.each([['the check before building', 'server/checkPort.ts'], ['the server itself', 'server/index.ts', '--dev']])('%s says so and stops', async (_name, script, ...args) => {
    const { code, said } = await run(script, ...args);
    expect(code).toBe(1);
    expect(said).toContain(`Port ${port} is busy`);
    expect(said).not.toContain('    at ');
  });

  it('the check passes when the port is free', async () => {
    await new Promise((resolve) => other.close(resolve));
    expect(await run('server/checkPort.ts')).toEqual({ code: 0, said: '' });
  });

  it('npm run play checks before it builds', async () => {
    const { scripts } = JSON.parse(await readFile('package.json', 'utf8')) as { scripts: { play: string } };
    expect(scripts.play).toMatch(/^tsx server\/checkPort\.ts && vite build && /);
  });
});

describe('starting for the internet', () => {
  it('says what is wrong and stops, rather than stand open with no passcode', async () => {
    const env = { ...process.env, ONLINE: '1', PASSCODE: '', PORT: '0', DATA_DIR: await tempDir() };
    const { code, said } = await new Promise<{ code: unknown; said: string }>((resolve) => {
      execFile(process.execPath, ['--import', 'tsx', 'server/index.ts', '--dev'], { env, timeout: 20_000 }, (error, _out, err) => resolve({ code: error?.code ?? 0, said: err }));
    });
    expect(code).toBe(1);
    expect(said).toContain('needs a passcode');
    expect(said).not.toContain('    at ');
  });
});
