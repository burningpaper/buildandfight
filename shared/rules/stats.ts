/**
 * The three garage bars: speed, firepower and toughness, each 0–100.
 * They come from the same numbers the physics and combat use, so a bar that
 * goes up means the car really did get faster or tougher.
 */
import { countPart, isHelicopter, type Build } from '../build.ts';
import { CHASSIS_MASS_KG, PARTS, PART_IDS, ROTOR_MASS_KG } from '../parts.ts';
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

export function totalMassKg(build: Build): number {
  const body = CHASSIS_MASS_KG + (isHelicopter(build) ? ROTOR_MASS_KG : 0);
  return body + PART_IDS.reduce((sum, id) => sum + countPart(build, id) * PARTS[id].massKg, 0);
}

export function buildStats(build: Build, tuning: Tuning): BuildStats {
  const stats = carStats(build, tuning);
  if (!isHelicopter(build)) return stats;
  // No wheels: rate it as the same build on two wheels, a bit slower, and
  // going nowhere without an engine to turn the rotor.
  const speed = countPart(build, 'engine') === 0 ? 0 : carStats(build, tuning, 2).speed * HELICOPTER_SPEED;
  return { ...stats, speed: clampPercent(speed) };
}

function carStats(build: Build, tuning: Tuning, wheelsOverride?: number): BuildStats {
  const wheels = wheelsOverride ?? countPart(build, 'wheel') + countPart(build, 'paddle') + countPart(build, 'spikes');
  const torque = wheels * (tuning.baseTorquePerWheel + countPart(build, 'engine') * tuning.engineTorquePerWheel);
  const pull = torque / totalMassKg(build); // N·m per kg: how hard the car pulls itself along
  const speed = wheels === 0 ? 0 : 10 + pull * 12 + countPart(build, 'booster') * 15 + countPart(build, 'wing') * 4;
  const firepower = countPart(build, 'cannon') * 34 + countPart(build, 'drill') * 30;
  const toughness = 20 + (1 - damageMultiplier(build)) * 120 + countPart(build, 'cabin') * 10;
  return { speed: clampPercent(speed), firepower: clampPercent(firepower), toughness: clampPercent(toughness) };
}
