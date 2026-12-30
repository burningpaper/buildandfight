/** The weapon pieces' pictures (art/pieces), as image URLs. They look the same whoever finds them. */
import type { PieceId } from '../../../shared/pieces.ts';

const PIECES = import.meta.glob('../../../art/pieces/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

export function pieceUrl(piece: PieceId): string {
  const svg = PIECES[`../../../art/pieces/${piece}.svg`];
  if (!svg) throw new Error(`no picture of the piece ${piece}`);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
