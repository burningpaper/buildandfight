/** Runs other programs, for the commands that look after the game on the internet. */
import { spawn } from 'node:child_process';

/** Something a person can put right, said without a stack trace. */
export class CannotDoThat extends Error {}

export interface Run {
  /** What it said, once it's done. Throws if it failed. */
  ask(program: string, args: string[]): Promise<string>;
  /** Shows what it says as it goes. Throws if it failed. */
  watch(program: string, args: string[]): Promise<void>;
  /** Gives it something to read that mustn't be in its arguments, where anybody on this computer could see it. */
  tell(program: string, args: string[], secret: string): Promise<void>;
}

export const run: Run = {
  ask: (program, args) => start(program, args, false),
  watch: async (program, args) => void (await start(program, args, true)),
  tell: async (program, args, secret) => void (await start(program, args, false, secret)),
};

/** No shell in between, so nothing in an argument can be taken for a command. */
function start(program: string, args: string[], show: boolean, toRead?: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(program, args, { stdio: show ? 'inherit' : [toRead === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'] });
    child.stdin?.on('error', () => {}); // It ended without reading it: `close` says how.
    child.stdin?.end(toRead);
    let said = '';
    let complained = '';
    child.stdout?.on('data', (chunk: Buffer) => (said += chunk.toString()));
    child.stderr?.on('data', (chunk: Buffer) => (complained += chunk.toString()));
    child.on('error', (error: NodeJS.ErrnoException) => {
      reject(error.code === 'ENOENT' ? new CannotDoThat(`"${program}" isn't on this computer, or can't be found.`) : error);
    });
    child.on('close', (code) => {
      if (code === 0) resolve(said);
      else reject(new Error(`${[program, ...args].join(' ')} ended with ${code}${complained ? `: ${complained.trim()}` : ''}`));
    });
  });
}

/** For the last line of a command: says what went wrong, in words if it's something a person can put right. */
export async function asCommand(job: () => Promise<void>): Promise<void> {
  try {
    await job();
  } catch (error) {
    console.error(error instanceof CannotDoThat ? `\n  ${error.message}\n` : error);
    process.exitCode = 1;
  }
}
