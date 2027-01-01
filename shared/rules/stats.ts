/**
 * The three garage bars: speed, firepower and toughness, each 0–100.
 * They come from the same numbers the physics and combat use, so a bar that
 * goes up means the car really did get faster or tougher.
 */
import { countPart, engineCount, isHelicopter, isWalker, type Build } from '../build.ts';
import { CHASSIS_MASS_KG, LEGS_MASS_KG, PARTS, PART_IDS, ROLLING_PARTS, ROTOR_MASS_KG } from '../parts.ts';
import { WEAPON_IDS } from '../pieces.ts';
import type { Tuning } from '../tuning.ts';
import { damageMultiplier } from './damage.ts';

export interface BuildStats {
  speed: number;
  firepower: number;
  toughness: number;
}

const clampPercent = (value: number) => Math.round(Math.max(0, Math.min(100, value)));

/** Helicopters are a bit slower than cars with the same parts. */
const HELICOPTER_SPEED = 0.85;
/** Legs are slower still. */
const WALKER_SPEED = 0.75;

export function totalMassKg(build: Build): number {
  const body = CHASSIS_MASS_KG + (isHelicopter(build) ? ROTOR_MASS_KG : 0) + (isWalker(build) ? LEGS_MASS_KG : 0);
  return body + PART_IDS.reduce((sum, id) => sum + countPart(build, id) * PARTS[id].massKg, 0);
}

export function buildStats(build: Build, tuning: Tuning): BuildStats {
  const stats = carStats(build, tuning);
  if (!isHelicopter(build) && !isWalker(build)) return stats;
  // No wheels: rate it as the same build on two wheels, a bit slower, and
  // going nowhere without an engine to turn the rotor or work the legs.
  const speed = engineCount(build) === 0 ? 0 : carStats(build, tuning, 2).speed * (isWalker(build) ? WALKER_SPEED : HELICOPTER_SPEED);
  return { ...stats, speed: clampPercent(speed) };
}

function carStats(build: Build, tuning: Tuning, wheelsOverride?: number): BuildStats {
  const wheels = wheelsOverride ?? ROLLING_PARTS.reduce((sum, part) => sum + countPart(build, part), 0);
  const torque = wheels * (tuning.baseTorquePerWheel + engineCount(build) * tuning.engineTorquePerWheel);
  const pull = torque / totalMassKg(build); // N·m per kg: how hard the car pulls itself along
  const speed = wheels === 0 ? 0 : 10 + pull * 12 + countPart(build, 'booster') * 15 + countPart(build, 'twin') * 22 - countPart(build, 'tracks') * 4 + countPart(build, 'wing') * 4;
  const firepower = countPart(build, 'cannon') * 34 + WEAPON_IDS.reduce((sum, weapon) => sum + countPart(build, weapon) * 42, 0) + countPart(build, 'drill') * 30 + countPart(build, 'saw') * 34 + countPart(build, 'grab') * 30 + countPart(build, 'ram') * 34 + countPart(build, 'helper') * 20;
  const toughness = 20 + (1 - damageMultiplier(build)) * 120 + countPart(build, 'cabin') * 10;
  return { speed: clampPercent(speed), firepower: clampPercent(firepower), toughness: clampPercent(toughness) };
}
