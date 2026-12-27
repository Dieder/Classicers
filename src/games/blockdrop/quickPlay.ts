import {
  BOARD_COLS,
  BOARD_HIDDEN_ROWS,
  BOARD_VISIBLE_ROWS,
  type AdventureProgress,
  type BlockDropDifficulty,
  type BlockDropMode,
  type BlockDropSettings,
  type Board,
  type PowerUpKind,
} from './types';

export interface QuickPlayConfiguration {
  mode: BlockDropMode;
  levelId: number;
  difficulty: BlockDropDifficulty;
  automaticHints: boolean;
  autoActivatePowerUps: boolean;
  isNewPlayer: boolean;
  hintOffsetSec: number; // negative = show hints earlier, positive = later
  speedMultiplierBias: number; // subtle per-level adjustment (0.88..1.12)
}

const SPECIAL_VALUE_WEIGHT: Record<string, number> = {
  CORE: 10,
  FROZEN: 6,
  STONE: 6,
  FIRE: 5,
  ELECTRIC: 5,
  BOMB: 4,
  MEGA_BOMB: 5,
  LINE_BOMB: 4,
  COLUMN_BOMB: 4,
  RAINBOW: 3,
  WILD: 3,
};

/**
 * Automatic difficulty selection matching the QuickPlayService design:
 * - New players always start friendly (BEGINNER)
 * - Frequent failures ease difficulty automatically (EASY)
 * - Strong average stars advance gently (HARD)
 * - Classic mode uses fixed NORMAL rules for fair competitive high scores
 */
export function calculateAutoDifficulty(
  progress: AdventureProgress,
  mode: BlockDropMode,
): BlockDropDifficulty {
  if (mode === 'CLASSIC') return 'NORMAL';
  const clearedLevels = Object.keys(progress.starsByLevel).length;
  if (clearedLevels === 0 && progress.unlockedLevel <= 1) return 'BEGINNER';
  if (progress.recentFailures >= 3) return 'EASY';

  const starValues = Object.values(progress.starsByLevel);
  const avgStars =
    starValues.length > 0 ? starValues.reduce((sum, v) => sum + v, 0) / starValues.length : 0;
  if (clearedLevels >= 3 && avgStars >= 2.5 && progress.recentFailures === 0) return 'HARD';
  return 'NORMAL';
}

export function buildQuickPlayConfig(
  progress: AdventureProgress,
  settings: BlockDropSettings,
  mode: BlockDropMode = 'ADVENTURE',
  overrideLevelId?: number,
): QuickPlayConfiguration {
  const clearedCount = Object.keys(progress.starsByLevel).length;
  const isNewPlayer = clearedCount === 0 && progress.unlockedLevel <= 1;
  const levelId =
    overrideLevelId !== undefined
      ? Math.max(1, Math.min(30, overrideLevelId))
      : Math.max(1, Math.min(30, progress.unlockedLevel));

  // Smart hint pacing: slightly earlier when player relies on hints, slightly later when clearing cleanly
  const hintBalance = progress.hintUsageCount - progress.cleanNoHintClears * 2;
  const hintOffsetSec = hintBalance >= 4 ? -2 : hintBalance <= -3 ? 3 : 0;

  // Single gentle adaptive speed step evaluated strictly between levels
  const speedMultiplierBias =
    mode === 'CLASSIC'
      ? 1.0
      : progress.speedAdjustment === -1
        ? 0.88
        : progress.speedAdjustment === 1
          ? 1.12
          : 1.0;

  return {
    mode,
    levelId,
    difficulty: calculateAutoDifficulty(progress, mode),
    automaticHints: settings.autoHintEnabled,
    autoActivatePowerUps: true,
    isNewPlayer,
    hintOffsetSec,
    speedMultiplierBias,
  };
}

/**
 * Evaluate player performance STRICTLY after a level ends.
 * Changes at most ONE adaptive difficulty parameter per run to avoid whiplash.
 */
export function evaluateAdaptiveProgress(
  cur: AdventureProgress,
  outcome: {
    victory: boolean;
    stars: number;
    hintsUsedThisRun: number;
    elapsedSec: number;
    tetrisCount: number;
  },
): AdventureProgress {
  const next: AdventureProgress = { ...cur };

  if (outcome.victory) {
    next.recentFailures = 0;
    if (outcome.hintsUsedThisRun === 0) {
      next.cleanNoHintClears = Math.min(10, cur.cleanNoHintClears + 1);
      next.hintUsageCount = Math.max(0, cur.hintUsageCount - 1);
    } else {
      next.hintUsageCount = Math.min(20, cur.hintUsageCount + Math.min(3, outcome.hintsUsedThisRun));
    }

    // Adjust at most ONE speed step if player is breezing through fast with high stars
    if (outcome.stars >= 3 && (outcome.elapsedSec < 55 || outcome.tetrisCount >= 2)) {
      if (cur.speedAdjustment < 1) {
        next.speedAdjustment = (cur.speedAdjustment + 1) as -1 | 0 | 1;
      }
    }
  } else {
    next.recentFailures = Math.min(10, cur.recentFailures + 1);
    if (outcome.hintsUsedThisRun > 0) {
      next.hintUsageCount = Math.min(20, cur.hintUsageCount + Math.min(3, outcome.hintsUsedThisRun));
    }
    // Ease speed gently after repeated losses (max one step at a time)
    if (next.recentFailures >= 2 && cur.speedAdjustment > -1) {
      next.speedAdjustment = (cur.speedAdjustment - 1) as -1 | 0 | 1;
    }
  }

  return next;
}

/** Power-ups that should activate immediately without forcing a manual choice. */
export function shouldAutoActivatePowerUp(kind: PowerUpKind): boolean {
  return kind !== 'BLOCK_SWAP';
}

/** Pick the highest-value row to clear automatically (favors filled rows & special objective blocks). */
export function getOptimalClearRow(board: Board): number {
  let bestRow = -1;
  let bestScore = -1;
  for (let r = BOARD_VISIBLE_ROWS + BOARD_HIDDEN_ROWS - 1; r >= BOARD_HIDDEN_ROWS; r--) {
    let score = 0;
    let filled = 0;
    for (let c = 0; c < BOARD_COLS; c++) {
      const cell = board[r][c];
      if (!cell) continue;
      filled++;
      score += 2 + (SPECIAL_VALUE_WEIGHT[cell.special] ?? 0);
    }
    // Slight preference for lower rows to relieve board pressure safely
    if (filled > 0) {
      score += (r - BOARD_HIDDEN_ROWS) * 0.15;
      if (score > bestScore) {
        bestScore = score;
        bestRow = r;
      }
    }
  }
  return bestRow;
}

/** Pick the highest-value column to clear automatically. */
export function getOptimalClearColumn(board: Board): number {
  let bestCol = Math.floor(BOARD_COLS / 2);
  let bestScore = -1;
  for (let c = 0; c < BOARD_COLS; c++) {
    let score = 0;
    for (let r = BOARD_HIDDEN_ROWS; r < BOARD_VISIBLE_ROWS + BOARD_HIDDEN_ROWS; r++) {
      const cell = board[r][c];
      if (!cell) continue;
      score += 2 + (SPECIAL_VALUE_WEIGHT[cell.special] ?? 0);
    }
    if (score > bestScore) {
      bestScore = score;
      bestCol = c;
    }
  }
  return bestCol;
}

/** Short contextual discovery tips shown DURING gameplay (never pre-game tutorials). */
export function getDiscoveryTipForLevel(levelId: number): string | null {
  switch (levelId) {
    case 1:
      return '←→ Bewegen · ↑ Draaien · Spatie Hard Drop';
    case 3:
      return 'Nieuw: Explosieve blokken! Maak de rij vol voor een 3×3 knal.';
    case 4:
      return 'Nieuw: Kettingreacties! Explosies naast elkaar zetten elkaar aan.';
    case 6:
      return 'Nieuw: IJsblokken! Ontdooi ze met explosies.';
    case 10:
      return 'Nieuw: Eindbaas! Raak de lichtende kernen met bommen.';
    case 11:
      return 'Nieuw: Vuurblokken! Blus ze met lijnen of bommen.';
    case 12:
      return 'Nieuw: Stijgende lava! Houd de onderkant laag.';
    case 16:
      return 'Nieuw: Stroomblokken! Vonken springen over naar buren.';
    case 21:
      return 'Nieuw: Zwaartekrachtshifts! Het tempo golft mee.';
    case 23:
      return 'Nieuw: Zijwind! Vallende blokken schuiven soms opzij.';
    default:
      return null;
  }
}

export function isTouchDeviceLikely(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(pointer: coarse)').matches ||
    window.innerWidth < 640
  );
}
