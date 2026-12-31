/**
 * How hard the fights are: every number to turn after a play session is here.
 *
 * Playtesting (2026-12-29) found that robots could be outrun and that being
 * hit hardly mattered, so a level could be finished on speed alone. A level
 * with fights in it (`LevelData.fights`) plays by these rules instead: a
 * fence holds the road until its pack is beaten, no robot can be shaken off,
 * and they hit harder. Levels without fights keep the older numbers in
 * kinds.ts until they get theirs.
 */
export const FIGHTING = {
  /** Everything robots do to a car hurts this many times as much. */
  damageTimes: 1.5,
  /**
   * Robots take turns: after one starts an attack, this long before another
   * may. It's what makes six robots at once a fight you can read, not a
   * pile-on. Lower is harder, and this is the strongest number here. Snapjaw
   * doesn't wait. Nor does a Blockhead, because its shield only drops when it
   * attacks, but the others wait for it.
   */
  secondsBetweenAttacks: 4.35,
  /** Bites, bumps and spikes take turns with each other, too. */
  secondsBetweenBites: 2,
  /** Whoever is left of a pack is back to full health after a wreck. Beaten robots stay beaten. */
  survivorsHeal: true,
  /** ...but only this many times at one fence. After that the damage stays, so nobody is held there for ever. */
  healsPerFight: 2,
  /** The whole pack wakes when a car comes this close to its fence, if it hasn't already, metres. */
  wakeAtFence: 12,

  // How fast they come after you, m/s. The players' cars do 14 to 16.
  zipbugSpeed: 20,
  buzzboltSpeed: 19,
  /** Boingo's catching-up hops: metres each. One takes 0.85 s with its rest. */
  boingoHop: 16,
  /** ...and how far down it dares to hop. */
  boingoHopDown: 8,
  rumbleballFollowSpeed: 17,
  /** Blockheads guard their fence: slow, and never further than this from where they stood, metres. */
  blockheadSpeed: 2.5,
  blockheadPost: 6,
  /** Its shield stays down this long after a salvo, so one cannon can win in good time. From 3.2 up it would never close. */
  blockheadPeekSeconds: 2.5,
  /** ...and it has this much of its usual health, for the same reason. */
  blockheadHealthTimes: 0.65,

  /** A robot backs off from a player who is off its road for this long, seconds: longer than it takes to notice, shorter than it takes to win. */
  hideAfterSeconds: 0.3,
  /** Hiding is being this far from everybody: past the reach of every gun, and of the stray shells that fly on past what they were aimed at, metres. */
  hideM: 38,
  /** A Blockhead backs off faster than it comes on, m/s. Its rockets still reach. */
  blockheadHideSpeed: 6,
};
