/** The three chests in Green Hills and what each one holds (spec §7). */
import { HARDEST_CHEST_PART } from '../names.ts';
import type { PartId } from '../parts.ts';

export interface ChestDef {
  id: string;
  part: PartId;
}

export const CHESTS: readonly ChestDef[] = [
  { id: 'hilltop', part: 'drill' },
  { id: 'over-the-gap', part: 'spring' },
  { id: 'cave-step', part: HARDEST_CHEST_PART },
];

export function chestById(id: string): ChestDef | undefined {
  return CHESTS.find((chest) => chest.id === id);
}
