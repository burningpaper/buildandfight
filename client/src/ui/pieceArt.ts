/** The pictures of weapon pieces (art/pieces), as image URLs. */
import type { PieceId } from '../../../shared/pieces.ts';

const PIECES = import.meta.glob('../../../art/pieces/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

export function pieceUrl(piece: PieceId): string {
  const svg = PIECES[`../../../art/pieces/${piece}.svg`];
  if (!svg) throw new Error(`no picture of ${piece}`);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
