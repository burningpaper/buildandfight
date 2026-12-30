/**
 * Picking up where you left off after the page reloads (spec §9: "If one
 * device drops out and comes back, it rejoins with nothing lost").
 *
 * Safari on an iPad often reloads a tab that sat in the background. So while
 * a player is in a game together, this tab remembers the game code, who was
 * playing, where they were and their last checkpoint. Session storage is per
 * tab and is cleared when the tab closes, which is the lifetime we want.
 */
import { FIRST_LEVEL, isLevelId, type LevelId } from '../../../shared/level/levels.ts';
import { isProfileId, type ProfileId } from '../../../shared/profile.ts';
import type { Place } from '../../../shared/protocol.ts';
import { normaliseRoomCode } from '../../../shared/roomCode.ts';
import { LIVES } from '../../../shared/sim/exploreRun.ts';

const KEY = 'bnf.resume';

export interface Resume {
  profile: ProfileId;
  code: string;
  place: Place;
  /** The level being driven (or last driven), and the last checkpoint reached in it. */
  level: LevelId;
  checkpoint: number;
  lives: number;
}

export function saveResume(resume: Resume): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(resume));
  } catch (error) {
    console.warn("[resume] couldn't remember the game for a reload:", (error as Error).message);
  }
}

export function clearResume(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Storage switched off: there's nothing to clear.
  }
}

export function loadResume(): Resume | null {
  let raw: unknown;
  try {
    raw = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
  } catch {
    return null;
  }
  return parseResume(raw);
}

/** Checks a stored resume; anything odd means "start from the beginning". */
export function parseResume(raw: unknown): Resume | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const code = typeof r.code === 'string' ? normaliseRoomCode(r.code) : null;
  // 'hills' is what a tab saved before there was more than one level.
  const place = r.place === 'hills' ? 'level' : r.place === 'garage' || r.place === 'map' || r.place === 'level' ? r.place : null;
  const level = isLevelId(r.level) ? r.level : FIRST_LEVEL;
  const checkpoint = typeof r.checkpoint === 'number' && Number.isInteger(r.checkpoint) && r.checkpoint >= 0 ? r.checkpoint : 0;
  // Anything odd, or a tab from before there were lives, has them all.
  const lives = typeof r.lives === 'number' && Number.isInteger(r.lives) && r.lives >= 0 && r.lives <= LIVES ? r.lives : LIVES;
  if (!isProfileId(r.profile) || !code || !place) return null;
  return { profile: r.profile, code, place, level, checkpoint, lives };
}
