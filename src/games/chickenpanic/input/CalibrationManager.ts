import type { CalibrationData } from '../types';
import { DEFAULT_CALIBRATION } from '../game/storage';

export interface CalibrationSamples {
  neutralYs: number[];
  flapMinY: number;
  flapMaxY: number;
  turboYs: number[];
  fistOpenness: number[];
}

export function createCalibrationSamples(): CalibrationSamples {
  return {
    neutralYs: [],
    flapMinY: 1,
    flapMaxY: 0,
    turboYs: [],
    fistOpenness: [],
  };
}

export function computeCalibration(samples: CalibrationSamples): CalibrationData {
  const neutralY =
    samples.neutralYs.length > 0
      ? samples.neutralYs.reduce((a, b) => a + b, 0) / samples.neutralYs.length
      : DEFAULT_CALIBRATION.neutralY;

  const span = samples.flapMaxY > samples.flapMinY ? samples.flapMaxY - samples.flapMinY : 0.18;
  const flapAmplitude = Math.max(0.05, Math.min(0.22, span * 0.42));

  const turboHeightY =
    samples.turboYs.length > 0
      ? Math.max(0.16, Math.min(0.5, samples.turboYs.reduce((a, b) => a + b, 0) / samples.turboYs.length + 0.08))
      : DEFAULT_CALIBRATION.turboHeightY;

  const fistThreshold =
    samples.fistOpenness.length > 0
      ? Math.max(0.1, Math.min(0.26, samples.fistOpenness.reduce((a, b) => a + b, 0) / samples.fistOpenness.length + 0.03))
      : DEFAULT_CALIBRATION.fistThreshold;

  return {
    neutralY: Math.round(neutralY * 1000) / 1000,
    flapAmplitude: Math.round(flapAmplitude * 1000) / 1000,
    fistThreshold: Math.round(fistThreshold * 1000) / 1000,
    turboHeightY: Math.round(turboHeightY * 1000) / 1000,
    calibrated: true,
  };
}
