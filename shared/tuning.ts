/**
 * Every driving number in one place (spec §5 "Starting numbers").
 * `?debug=1` puts sliders on these, so the object is deliberately mutable;
 * tests take a fresh copy with `defaultTuning()` so they never see slider edits.
 */
export interface Tuning {
  gravity: number;
  /** Water's pull against a whole vehicle: force = this × speed. None out of the water (LEVELS.md §4). */
  drag: number;
  /** Fixed physics step, seconds. */
  step: number;
  wheelRadiusM: number;
  /** Wheel top spin, radians per second. */
  wheelTopSpin: number;
  /** Seconds to reach top spin from standing. */
  wheelSpinUpSeconds: number;
  /** Motor torque per wheel with no engine, N·m. */
  baseTorquePerWheel: number;
  /** Extra motor torque per wheel for each engine, N·m. Raised above the spec's 150 (agreed decision 2). */
  engineTorquePerWheel: number;
  /** Fraction of drive torque used to hold the car still when no button is pressed. */
  holdTorqueFraction: number;
  suspensionHz: number;
  suspensionDamping: number;
  tyreGrip: number;
  boosterForceN: number;
  boosterSeconds: number;
  boosterRechargeSeconds: number;
  /** The Turbo booster: harder, and for longer. It recharges as fast. */
  twinForceN: number;
  twinSeconds: number;
  hopSpeed: number;
  /**
   * In the air, holding left or right leans the car towards this angle
   * (degrees) rather than spinning it, so a child holding "right" through a
   * jump can never flip the car.
   */
  airTiltMaxDegrees: number;
  /** How firmly the car leans towards the tilt angle (rad/s² per radian). */
  airTiltGain: number;
  /** In the air with no button, how gently the car levels itself (rad/s² per radian). */
  airLevelGain: number;
  /** Extra levelling for each wing. */
  wingLevelGain: number;
  flipAfterSeconds: number;
  flipMaxSpeed: number;
  /** Tyre grip on sand (LEVELS.md §4). Paddle wheels keep the normal grip. */
  sandGrip: number;
  /** Sand's pull against a wheel: force = this × speed, shared out per wheel in the sand (LEVELS.md §4). */
  sandSlowdown: number;
  /** A paddle wheel's radius: the wheel's tyre plus most of its paddles. */
  paddleRadiusM: number;
  /** Tyre grip on ice (LEVELS.md §4). Spiked wheels keep the normal grip. */
  iceGrip: number;
  /** A spiked wheel's radius: the tyre plus the part of each spike that doesn't dig in. */
  spikesRadiusM: number;
  /** How high a hover pad's middle floats over the ground: it rides on a cushion of air this big. */
  hoverRadiusM: number;
  /** Hover pads carry a car this far past an edge before it starts to fall, metres. */
  hoverGlideM: number;
  /** A bouncy wheel's radius: the ball as it is drawn. */
  ballRadiusM: number;
  /** A toffee tyre's radius: the tyre, and the toffee it squashes flat. */
  toffeeRadiusM: number;
  /** Half the height of a tank track. */
  tracksRadiusM: number;
  /** Top speed on two tank tracks, as a share of the usual. */
  tracksTopSpeed: number;
  /** Grip of a toffee tyre on anything at all. */
  toffeeGrip: number;
  /** Monster wheels: the biggest there are. */
  monsterRadiusM: number;
  /** A car on a monster wheel takes this long to get up to speed, where others take `wheelSpinUpSeconds`. */
  monsterSpinUpSeconds: number;
  /** ...and its top speed is this share of theirs. */
  monsterTopSpeed: number;
  /** How much harder a pair of monster wheels pulls than plain ones. It has its own weight to carry up hills. */
  monsterPull: number;
  /** Bouncy wheels only bounce when the car lands harder than this, m/s, so ordinary bumps don't set them off. */
  bounceFromSpeed: number;
  /** How much of the height it fell a bounce gives back, 0 to 1. */
  bounceKeeps: number;
  /** The highest bounce, metres, however far the car fell. */
  bounceMaxM: number;
  /** A bounce smaller than this doesn't happen: the car just settles, metres. */
  bounceMinM: number;
  /** The highest bounce with a hop added to it, metres. */
  bounceHopMaxM: number;
  /**
   * Off the ground after a bounce, left and right lean the car only this far
   * (degrees), so one bounce lands flat enough for the next.
   */
  bounceTiltMaxDegrees: number;
  /** How long the wheels squash before they spring back, seconds. */
  bounceSquashSeconds: number;
  /** Top speed in a sinking pit (m/s). Faster than this, the sand holds you back. */
  sinkSpeed: number;
  /** ...while boosting, or on paddle wheels. */
  sinkFastSpeed: number;
  /** How hard the pit holds back a car going faster than that (per second). */
  sinkHold: number;
}

export function defaultTuning(): Tuning {
  return {
    gravity: 10,
    drag: 0,
    step: 1 / 60,
    wheelRadiusM: 57 / 160,
    wheelTopSpin: 40,
    wheelSpinUpSeconds: 0.6,
    baseTorquePerWheel: 120,
    engineTorquePerWheel: 250,
    holdTorqueFraction: 0.5,
    suspensionHz: 6,
    suspensionDamping: 0.7,
    tyreGrip: 1.2,
    boosterForceN: 2200,
    boosterSeconds: 1.2,
    boosterRechargeSeconds: 3,
    twinForceN: 2800,
    twinSeconds: 1.9,
    // Spec says 5 m/s; at 5 the hop up the cave's 1 m step only worked from one exact spot.
    hopSpeed: 6,
    airTiltMaxDegrees: 35,
    airTiltGain: 8,
    airLevelGain: 1.5,
    wingLevelGain: 3,
    flipAfterSeconds: 2,
    flipMaxSpeed: 0.6,
    sandGrip: 0.8,
    sandSlowdown: 45,
    // The paddles reach 72 art units out against the tyre's 57; letting them dig in a little keeps the car low.
    paddleRadiusM: 66 / 160,
    iceGrip: 0.25,
    // The spike tips reach 86 art units out against the tyre's 57; they dig in, so the car rides on about 72.
    spikesRadiusM: 72 / 160,
    hoverRadiusM: 60 / 160,
    // A 3 m gap (LEVELS.md §3), and a little over so the pad is safely across.
    hoverGlideM: 3.4,
    ballRadiusM: 60 / 160,
    toffeeRadiusM: 62 / 160,
    tracksRadiusM: 52 / 160,
    tracksTopSpeed: 0.72,
    toffeeGrip: 2.6,
    // Its knobs reach 92 art units out against the plain tyre's 57.
    monsterRadiusM: 92 / 160,
    monsterSpinUpSeconds: 3,
    // Still enough to get away from Frozen Peak's snowball. Any faster and some levels could be rushed.
    monsterTopSpeed: 0.85,
    monsterPull: 1.25,
    // What a car reaches falling 0.3 m.
    bounceFromSpeed: 2.5,
    bounceKeeps: 0.65,
    bounceMaxM: 3.5,
    bounceMinM: 0.15,
    // Under the 5 m wall beside Green Hills' booster gap, so it can't be hopped out of.
    bounceHopMaxM: 4.5,
    bounceTiltMaxDegrees: 12,
    bounceSquashSeconds: 0.08,
    sinkSpeed: 3,
    sinkFastSpeed: 6,
    sinkHold: 6,
  };
}

/** The live copy the game and the debug sliders share. */
export const tuning: Tuning = defaultTuning();

/** Slider ranges for `?debug=1`: [min, max, step]. */
export const TUNING_RANGES: Partial<Record<keyof Tuning, [number, number, number]>> = {
  wheelTopSpin: [10, 80, 1],
  wheelSpinUpSeconds: [0.1, 2, 0.05],
  baseTorquePerWheel: [20, 400, 5],
  engineTorquePerWheel: [0, 600, 10],
  holdTorqueFraction: [0, 1, 0.05],
  suspensionHz: [1, 12, 0.25],
  suspensionDamping: [0.05, 1.5, 0.05],
  tyreGrip: [0.2, 3, 0.05],
  boosterForceN: [0, 6000, 100],
  boosterSeconds: [0.2, 4, 0.1],
  boosterRechargeSeconds: [0.5, 10, 0.25],
  hopSpeed: [0, 12, 0.25],
  airTiltMaxDegrees: [0, 90, 1],
  airTiltGain: [0, 30, 0.5],
  airLevelGain: [0, 10, 0.25],
  wingLevelGain: [0, 15, 0.25],
  gravity: [2, 20, 0.5],
  bounceFromSpeed: [0, 8, 0.25],
  bounceKeeps: [0, 0.9, 0.05],
  bounceMaxM: [0, 8, 0.25],
  bounceHopMaxM: [0, 10, 0.25],
  bounceSquashSeconds: [0, 0.3, 0.02],
};
