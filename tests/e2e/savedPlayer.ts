/**
 * Somebody new, with a save of their own written straight into the server's
 * folder: finding everything a test needs would take hours, and nobody can say
 * beforehand which piece a purple chest will hold.
 */
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, type Page } from '@playwright/test';
import type { Profile } from '../../shared/profile.ts';
import { PretendPlayer } from './pretendPlayer.ts';

const SAVES = `.e2e-data${process.env.E2E_PORT ? `/${process.env.E2E_PORT}` : ''}`;
let players = 0;
const made: string[] = [];

export interface SavedPlayer {
  id: string;
  name: string;
}

export async function savedPlayer(save: Partial<Profile>): Promise<SavedPlayer> {
  const name = `Bea${process.pid}x${++players}`;
  const id = `p${name.toLowerCase()}`;
  await writeFile(path.join(SAVES, `${id}.json`), JSON.stringify({ name, ...save }));
  made.push(id);
  return { id, name };
}

/** Picks them on the start screen, on a device that counts as the same one as their PretendPlayer (see `choosePlayer`). */
export async function chooseSaved(page: Page, { id, name }: SavedPlayer): Promise<void> {
  await page.evaluate((device) => localStorage.setItem('bnf.device', device), `pretend-${id}`);
  await page.getByLabel("Who's playing?").selectOption({ label: name });
}

/** After the browsers are closed. There's only room for twenty players, and other tests need some of it. */
export async function deleteSavedPlayers(baseURL: string): Promise<void> {
  for (const id of made.splice(0)) {
    await expect(async () => {
      const player = await PretendPlayer.connect(baseURL, 'p3');
      player.say({ t: 'deletePlayer', profile: id });
      await player.hears((m) => m.t === 'playerDeleted' && m.profile === id, 1).finally(() => player.leave());
    }).toPass({ timeout: 10_000 });
  }
}
