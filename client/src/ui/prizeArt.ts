/**
 * The prize pictures from the design's level map (art/prizes, cut by
 * `npm run extract-prizes`), as image URLs in the player orange.
 */
const PRIZES = import.meta.glob('../../../art/prizes/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

export function prizeUrl(name: string): string {
  const svg = PRIZES[`../../../art/prizes/${name}.svg`];
  if (!svg) throw new Error(`no prize picture ${name}`);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.replaceAll('currentColor', '#ff7a1a'))}`;
}
