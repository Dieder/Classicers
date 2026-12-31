import type { DifficultyConfig, DifficultyId } from '../types';

export const DIFFICULTY_CONFIGS: Record<DifficultyId, DifficultyConfig> = {
  EASY: {
    id: 'EASY',
    label: 'Easy',
    description: 'Relaxed flight speed, extra lives, forgiving skies.',
    speedMultiplier: 0.82,
    spawnRateMultiplier: 1.25,
    gravityMultiplier: 0.88,
    lives: 5,
    scoreMultiplier: 0.85,
    bossHpMultiplier: 0.8,
  },
  NORMAL: {
    id: 'NORMAL',
    label: 'Normal',
    description: 'Classic cartoon chaos with balanced corn and feathers.',
    speedMultiplier: 1,
    spawnRateMultiplier: 1,
    gravityMultiplier: 1,
    lives: 3,
    scoreMultiplier: 1,
    bossHpMultiplier: 1,
  },
  HARD: {
    id: 'HARD',
    label: 'Hard',
    description: 'Faster barns, trickier crows, furious roosters.',
    speedMultiplier: 1.24,
    spawnRateMultiplier: 0.8,
    gravityMultiplier: 1.08,
    lives: 3,
    scoreMultiplier: 1.35,
    bossHpMultiplier: 1.35,
  },
  CHAOS: {
    id: 'CHAOS',
    label: 'Chaos',
    description: 'Pure poultry pandemonium for fearless flappers.',
    speedMultiplier: 1.48,
    spawnRateMultiplier: 0.66,
    gravityMultiplier: 1.15,
    lives: 2,
    scoreMultiplier: 1.8,
    bossHpMultiplier: 1.65,
  },
};

export const DIFFICULTY_LIST: DifficultyConfig[] = [
  DIFFICULTY_CONFIGS.EASY,
  DIFFICULTY_CONFIGS.NORMAL,
  DIFFICULTY_CONFIGS.HARD,
  DIFFICULTY_CONFIGS.CHAOS,
];
