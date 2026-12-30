/** Which look goes with which boss. Asking for one loads only that boss's art. */
import type { BossKind } from '../../../shared/sim/boss/index.ts';
import type { BossLook } from './bossLook.ts';
import { loadClankosaurus } from './clankosaurusLook.ts';
import { loadGrudge } from './grudgeLook.ts';

const LOADERS: Readonly<Record<BossKind, () => Promise<BossLook>>> = { clankosaurus: loadClankosaurus, 'big-grudge': loadGrudge };

export const loadBossLook = (kind: BossKind): Promise<BossLook> => LOADERS[kind]();
