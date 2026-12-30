/**
 * How much tougher things are for each number of players in the level: for one,
 * for two, for three. More guns land more hits, so the same fight needs more
 * health to stay a fight.
 */
export type ForPlayers = readonly [alone: number, two: number, three: number];

/** The figure for this many players. More than the list knows of get its last. */
export function forPlayers(figures: ForPlayers, players: number): number {
  return figures[Math.max(1, Math.min(figures.length, players)) - 1]!;
}
