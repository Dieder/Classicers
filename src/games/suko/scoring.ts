import {
  DIFFICULTY_CONFIG,
  MISTAKE_PENALTY,
  type SukoDifficulty,
  type SukoScoreBreakdown,
  type SukoStats,
} from './types';

export function calculateSukoScore(params: {
  difficulty: SukoDifficulty;
  elapsedSeconds: number;
  hintsUsed: number;
  hintPenaltyTotal: number;
  mistakes: number;
  timerEnabled: boolean;
}): SukoScoreBreakdown {
  const cfg = DIFFICULTY_CONFIG[params.difficulty];
  const baseScore = cfg.baseScore;
  const noHintBonus = params.hintsUsed === 0 ? Math.round(baseScore * 0.25) : 0;
  const perfectBonus = params.mistakes === 0 ? Math.round(baseScore * 0.2) : 0;
  const timeBonus =
    params.timerEnabled && params.elapsedSeconds <= cfg.targetSeconds
      ? Math.round(baseScore * 0.15)
      : 0;
  const hintPenalties = Math.max(0, Math.round(params.hintPenaltyTotal));
  const mistakePenalties = Math.max(0, params.mistakes * MISTAKE_PENALTY);

  const raw =
    baseScore + timeBonus + noHintBonus + perfectBonus - hintPenalties - mistakePenalties;
  const finalScore = Math.max(0, raw);

  return {
    baseScore,
    timeBonus,
    noHintBonus,
    perfectBonus,
    hintPenalties,
    mistakePenalties,
    finalScore,
  };
}

export function evaluateNewAchievements(params: {
  stats: SukoStats;
  difficulty: SukoDifficulty;
  elapsedSeconds: number;
  hintsUsed: number;
  mistakes: number;
}): string[] {
  const unlocked = new Set(params.stats.unlockedAchievements);
  const newlyUnlocked: string[] = [];

  const check = (id: string, condition: boolean) => {
    if (condition && !unlocked.has(id)) {
      unlocked.add(id);
      newlyUnlocked.push(id);
    }
  };

  check('first_steps', params.stats.totalCompleted >= 1);
  check('getting_started', params.stats.totalCompleted >= 10);
  check('puzzle_master', params.stats.totalCompleted >= 100);
  check('no_help', params.hintsUsed === 0);
  check('perfect_logic', params.mistakes === 0);
  check('expert_solver', params.difficulty === 'EXPERT');
  check('daily_dedication', params.stats.currentDailyStreak >= 7);
  check('speed_solver', params.difficulty === 'EASY' && params.elapsedSeconds < 120);

  return newlyUnlocked;
}
