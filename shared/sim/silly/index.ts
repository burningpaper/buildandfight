/** The ten silly weapons, by part. Adding one is adding its file and a line here. */
import { banana } from './banana.ts';
import { pie } from './pie.ts';
import { snowman } from './snowman.ts';
import { plunger } from './plunger.ts';
import { bubble } from './bubble.ts';
import { punch } from './punch.ts';
import { slime } from './slime.ts';
import { boombox } from './boombox.ts';
import { quack } from './quack.ts';
import { popcorn } from './popcorn.ts';
import type { SillyId, SillyWeapon } from './types.ts';

export type { SillyHit, SillyId, SillyShot, SillyWeapon } from './types.ts';

export const SILLY: Record<SillyId, SillyWeapon> = { banana, pie, snowman, plunger, bubble, punch, slime, boombox, quack, popcorn };

export const SILLY_IDS = Object.keys(SILLY) as SillyId[];

export const isSilly = (part: string | undefined): part is SillyId => part !== undefined && Object.hasOwn(SILLY, part);
