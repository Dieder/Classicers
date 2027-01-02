import type {
  ColorCipherDifficultyId,
  ColorCipherLeaderboardEntry,
  MastermindGuess,
  PegColor,
} from '../../types/game';
import {
  PEG_MAP,
  evaluateGuess,
  generateRandomSecret,
  getAvailablePegColors,
} from './logic';

export const MAX_HINT_CREDITS = 10;
export const DEFAULT_COLORCIPHER_DIFFICULTY: ColorCipherDifficultyId = 'normal';

export const HINT_COSTS = {
  color_check: 1,
  smart_suggestion: 2,
  position_reveal: 3,
} as const;

export type HintType = keyof typeof HINT_COSTS;

export interface ColorCipherDifficultyConfig {
  id: ColorCipherDifficultyId;
  level: 1 | 2 | 3 | 4 | 5 | 6;
  label: string;
  badgeLabel: string;
  badgeBgClass: string;
  badgeTextClass: string;
  badgeBorderClass: string;
  accentHex: string;
  codeLength: number;
  colorCount: number;
  allowDuplicates: boolean;
  maxGuesses: number;
  startingHintCredits: number;
  multiplier: number;
  statsField:
    | 'colorCipherBeginner'
    | 'colorCipherEasy'
    | 'colorCipherNormal'
    | 'colorCipherHard'
    | 'colorCipherExpert'
    | 'colorCipherMaster';
}

export const COLORCIPHER_DIFFICULTY_ORDER: ColorCipherDifficultyId[] = [
  'beginner',
  'easy',
  'normal',
  'hard',
  'expert',
  'master',
];

export const COLORCIPHER_DIFFICULTIES: Record<ColorCipherDifficultyId, ColorCipherDifficultyConfig> = {
  beginner: {
    id: 'beginner',
    level: 1,
    label: 'Beginner',
    badgeLabel: 'Beginner',
    badgeBgClass: 'bg-emerald-600/20',
    badgeTextClass: 'text-emerald-300',
    badgeBorderClass: 'border-emerald-500/60',
    accentHex: '#10B981',
    codeLength: 3,
    colorCount: 5,
    allowDuplicates: false,
    maxGuesses: 10,
    startingHintCredits: 6,
    multiplier: 1.0,
    statsField: 'colorCipherBeginner',
  },
  easy: {
    id: 'easy',
    level: 2,
    label: 'Easy',
    badgeLabel: 'Easy',
    badgeBgClass: 'bg-cyan-600/20',
    badgeTextClass: 'text-cyan-300',
    badgeBorderClass: 'border-cyan-500/60',
    accentHex: '#06B6D4',
    codeLength: 4,
    colorCount: 6,
    allowDuplicates: false,
    maxGuesses: 10,
    startingHintCredits: 5,
    multiplier: 1.5,
    statsField: 'colorCipherEasy',
  },
  normal: {
    id: 'normal',
    level: 3,
    label: 'Normal',
    badgeLabel: 'Normal',
    badgeBgClass: 'bg-blue-600/20',
    badgeTextClass: 'text-blue-300',
    badgeBorderClass: 'border-blue-500/60',
    accentHex: '#3B82F6',
    codeLength: 4,
    colorCount: 6,
    allowDuplicates: true,
    maxGuesses: 10,
    startingHintCredits: 4,
    multiplier: 2.0,
    statsField: 'colorCipherNormal',
  },
  hard: {
    id: 'hard',
    level: 4,
    label: 'Hard',
    badgeLabel: 'Hard',
    badgeBgClass: 'bg-orange-600/20',
    badgeTextClass: 'text-orange-300',
    badgeBorderClass: 'border-orange-500/60',
    accentHex: '#F97316',
    codeLength: 5,
    colorCount: 7,
    allowDuplicates: true,
    maxGuesses: 10,
    startingHintCredits: 3,
    multiplier: 3.0,
    statsField: 'colorCipherHard',
  },
  expert: {
    id: 'expert',
    level: 5,
    label: 'Expert',
    badgeLabel: 'Expert',
    badgeBgClass: 'bg-purple-600/20',
    badgeTextClass: 'text-purple-300',
    badgeBorderClass: 'border-purple-500/60',
    accentHex: '#A855F7',
    codeLength: 6,
    colorCount: 8,
    allowDuplicates: true,
    maxGuesses: 12,
    startingHintCredits: 2,
    multiplier: 4.0,
    statsField: 'colorCipherExpert',
  },
  master: {
    id: 'master',
    level: 6,
    label: 'Master',
    badgeLabel: 'Master',
    badgeBgClass: 'bg-amber-500/20',
    badgeTextClass: 'text-amber-300',
    badgeBorderClass: 'border-amber-400/70',
    accentHex: '#F59E0B',
    codeLength: 7,
    colorCount: 9,
    allowDuplicates: true,
    maxGuesses: 12,
    startingHintCredits: 1,
    multiplier: 5.0,
    statsField: 'colorCipherMaster',
  },
};

export const COLORCIPHER_DIFFICULTY_LIST: ColorCipherDifficultyConfig[] =
  COLORCIPHER_DIFFICULTY_ORDER.map((id) => COLORCIPHER_DIFFICULTIES[id]);

export interface HintHistoryEntry {
  id: string;
  type: HintType;
  cost: number;
  summary: string;
  color?: PegColor;
  present?: boolean;
  position?: number;
  suggestedCode?: PegColor[];
  remainingCandidates?: number;
  isOnlySolution?: boolean;
  timestampMs: number;
}

export interface RoundScoreBreakdown {
  baseScore: number;
  efficiencyBonus: number;
  hintPenalty: number;
  multiplier: number;
  rawScore: number;
  roundScore: number;
  guessesUsed: number;
  creditsSpent: number;
}

export interface CreditRewardResult {
  earned: number;
  nextCredits: number;
  cappedAtMax: boolean;
  reasons: string[];
}

export interface RoundState {
  roundNumber: number;
  secretCode: PegColor[];
  submittedGuesses: MastermindGuess[];
  remainingGuesses: number;
  creditsSpent: number;
  hintsUsedCount: number;
  revealedPositions: Partial<Record<number, PegColor>>;
  checkedColors: Partial<Record<PegColor, boolean>>;
  hintHistory: HintHistoryEntry[];
  pendingSuggestion: {
    code: PegColor[];
    remainingCandidates: number;
    isOnlySolution: boolean;
    strategyLabel: string;
  } | null;
  status: 'playing' | 'solved' | 'failed';
  scoreBreakdown: RoundScoreBreakdown | null;
  creditReward: CreditRewardResult | null;
}

export type SurvivalRunStatus =
  | 'idle'
  | 'playing'
  | 'paused'
  | 'round_complete'
  | 'ended';

export interface SurvivalRun {
  runId: string;
  playerId: string;
  difficulty: ColorCipherDifficultyId;
  currentRound: number;
  completedRounds: number;
  totalScore: number;
  hintCredits: number;
  totalHintsUsed: number;
  totalGuessesUsed: number;
  currentStreak: number;
  bestStreak: number;
  status: SurvivalRunStatus;
  endedVoluntarily: boolean;
  startedAt: number;
  completedAt: number | null;
}

export function createRunId(): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
  return `cc-${Date.now()}-${rand}`;
}

export function createRoundState(
  roundNumber: number,
  config: ColorCipherDifficultyConfig,
  customSecret?: PegColor[],
): RoundState {
  return {
    roundNumber,
    secretCode:
      customSecret && customSecret.length === config.codeLength
        ? [...customSecret]
        : generateRandomSecret(config.codeLength, config.colorCount, config.allowDuplicates),
    submittedGuesses: [],
    remainingGuesses: config.maxGuesses,
    creditsSpent: 0,
    hintsUsedCount: 0,
    revealedPositions: {},
    checkedColors: {},
    hintHistory: [],
    pendingSuggestion: null,
    status: 'playing',
    scoreBreakdown: null,
    creditReward: null,
  };
}

export function createSurvivalRun(
  playerId: string,
  difficulty: ColorCipherDifficultyId = DEFAULT_COLORCIPHER_DIFFICULTY,
): { run: SurvivalRun; round: RoundState } {
  const config = COLORCIPHER_DIFFICULTIES[difficulty];
  const run: SurvivalRun = {
    runId: createRunId(),
    playerId,
    difficulty,
    currentRound: 1,
    completedRounds: 0,
    totalScore: 0,
    hintCredits: config.startingHintCredits,
    totalHintsUsed: 0,
    totalGuessesUsed: 0,
    currentStreak: 0,
    bestStreak: 0,
    status: 'playing',
    endedVoluntarily: false,
    startedAt: Date.now(),
    completedAt: null,
  };
  const round = createRoundState(1, config);
  return { run, round };
}

export function isLegalCode(code: PegColor[], config: ColorCipherDifficultyConfig): boolean {
  if (code.length !== config.codeLength) return false;
  const allowed = new Set(getAvailablePegColors(config.colorCount).map((c) => c.id));
  const seen = new Set<PegColor>();
  for (const peg of code) {
    if (!allowed.has(peg)) return false;
    if (!config.allowDuplicates) {
      if (seen.has(peg)) return false;
      seen.add(peg);
    }
  }
  return true;
}

export function calculateRoundScore(
  config: ColorCipherDifficultyConfig,
  guessesUsed: number,
  creditsSpent: number,
): RoundScoreBreakdown {
  const baseScore = 100;
  const safeGuesses = Math.max(1, Math.min(config.maxGuesses, Math.round(guessesUsed)));
  const safeCredits = Math.max(0, Math.round(creditsSpent));
  const efficiencyBonus = Math.max(0, config.maxGuesses - safeGuesses) * 10;
  const hintPenalty = safeCredits * 20;
  const rawScore = Math.max(0, baseScore + efficiencyBonus - hintPenalty);
  const roundScore = Math.round(rawScore * config.multiplier);
  return {
    baseScore,
    efficiencyBonus,
    hintPenalty,
    multiplier: config.multiplier,
    rawScore,
    roundScore,
    guessesUsed: safeGuesses,
    creditsSpent: safeCredits,
  };
}

export function calculateCreditReward(
  creditsSpentInRound: number,
  guessesUsed: number,
  currentCredits: number,
): CreditRewardResult {
  const reasons: string[] = ['Round solved (+1)'];
  let earned = 1;
  if (creditsSpentInRound === 0) {
    earned += 1;
    reasons.push('No hints used (+1)');
  }
  if (guessesUsed <= 4) {
    earned += 1;
    reasons.push('Solved in ≤ 4 guesses (+1)');
  }
  const safeCurrent = Math.max(0, Math.min(MAX_HINT_CREDITS, currentCredits));
  const nextCredits = Math.min(MAX_HINT_CREDITS, safeCurrent + earned);
  const actualEarned = nextCredits - safeCurrent;
  return {
    earned: actualEarned,
    nextCredits,
    cappedAtMax: safeCurrent + earned > MAX_HINT_CREDITS,
    reasons,
  };
}

export function submitSurvivalGuess(
  run: SurvivalRun,
  round: RoundState,
  guess: PegColor[],
): { run: SurvivalRun; round: RoundState; error?: string } {
  if (run.status !== 'playing' || round.status !== 'playing') {
    return { run, round, error: 'Round is not active.' };
  }
  const config = COLORCIPHER_DIFFICULTIES[run.difficulty];
  if (!isLegalCode(guess, config)) {
    return {
      run,
      round,
      error: config.allowDuplicates
        ? `Fill all ${config.codeLength} slots with available colors.`
        : `Fill all ${config.codeLength} slots with unique colors (no duplicates).`,
    };
  }

  const { exact, partial } = evaluateGuess(round.secretCode, guess);
  const entry: MastermindGuess = { pegs: [...guess], exact, partial, scored: true };
  const nextGuesses = [...round.submittedGuesses, entry];
  const guessesUsed = nextGuesses.length;
  const remainingGuesses = Math.max(0, config.maxGuesses - guessesUsed);

  if (exact === config.codeLength) {
    const scoreBreakdown = calculateRoundScore(config, guessesUsed, round.creditsSpent);
    const creditReward = calculateCreditReward(
      round.creditsSpent,
      guessesUsed,
      run.hintCredits,
    );
    const nextStreak = run.currentStreak + 1;

    return {
      run: {
        ...run,
        completedRounds: run.completedRounds + 1,
        totalScore: run.totalScore + scoreBreakdown.roundScore,
        hintCredits: creditReward.nextCredits,
        totalGuessesUsed: run.totalGuessesUsed + 1,
        currentStreak: nextStreak,
        bestStreak: Math.max(run.bestStreak, nextStreak),
        status: 'round_complete',
      },
      round: {
        ...round,
        submittedGuesses: nextGuesses,
        remainingGuesses,
        pendingSuggestion: null,
        status: 'solved',
        scoreBreakdown,
        creditReward,
      },
    };
  }

  if (remainingGuesses === 0) {
    return {
      run: {
        ...run,
        totalGuessesUsed: run.totalGuessesUsed + 1,
        currentStreak: 0,
        status: 'ended',
        endedVoluntarily: false,
        completedAt: Date.now(),
      },
      round: {
        ...round,
        submittedGuesses: nextGuesses,
        remainingGuesses: 0,
        pendingSuggestion: null,
        status: 'failed',
      },
    };
  }

  return {
    run: {
      ...run,
      totalGuessesUsed: run.totalGuessesUsed + 1,
    },
    round: {
      ...round,
      submittedGuesses: nextGuesses,
      remainingGuesses,
      pendingSuggestion: null,
    },
  };
}

export function advanceToNextRound(
  run: SurvivalRun,
  customSecret?: PegColor[],
): { run: SurvivalRun; round: RoundState } {
  const config = COLORCIPHER_DIFFICULTIES[run.difficulty];
  const nextRoundNum = run.completedRounds + 1;
  return {
    run: {
      ...run,
      currentRound: nextRoundNum,
      status: 'playing',
    },
    round: createRoundState(nextRoundNum, config, customSecret),
  };
}

export function endSurvivalRunVoluntarily(run: SurvivalRun, round: RoundState): {
  run: SurvivalRun;
  round: RoundState;
} {
  if (run.status === 'ended' || run.status === 'idle') return { run, round };
  return {
    run: {
      ...run,
      status: 'ended',
      endedVoluntarily: true,
      completedAt: Date.now(),
    },
    round: {
      ...round,
      status: round.status === 'playing' ? 'failed' : round.status,
      pendingSuggestion: null,
    },
  };
}

// ==================================================
// UNIFIED HINT CREDIT SYSTEM
// ==================================================

export function applyColorCheckHint(
  run: SurvivalRun,
  round: RoundState,
  color: PegColor,
): { run: SurvivalRun; round: RoundState; error?: string; present?: boolean } {
  const cost = HINT_COSTS.color_check;
  const config = COLORCIPHER_DIFFICULTIES[run.difficulty];
  if (run.status !== 'playing' || round.status !== 'playing') {
    return { run, round, error: 'Hints are only available during an active round.' };
  }
  const allowed = getAvailablePegColors(config.colorCount).map((p) => p.id);
  if (!allowed.includes(color)) {
    return { run, round, error: 'Selected color is not available on this difficulty.' };
  }
  if (round.checkedColors[color] !== undefined) {
    return { run, round, error: 'This color was already checked in the current round.' };
  }
  if (run.hintCredits < cost) {
    return { run, round, error: `Not enough hint credits (requires ${cost}).` };
  }

  const present = round.secretCode.includes(color);
  const label = PEG_MAP[color].label.toUpperCase();
  const summary = present
    ? `YES, ${label} is in the code.`
    : `NO, ${label} is not in the code.`;

  const historyEntry: HintHistoryEntry = {
    id: `hint-${Date.now()}-${round.hintHistory.length + 1}`,
    type: 'color_check',
    cost,
    summary,
    color,
    present,
    timestampMs: Date.now(),
  };

  return {
    present,
    run: {
      ...run,
      hintCredits: run.hintCredits - cost,
      totalHintsUsed: run.totalHintsUsed + 1,
    },
    round: {
      ...round,
      creditsSpent: round.creditsSpent + cost,
      hintsUsedCount: round.hintsUsedCount + 1,
      checkedColors: { ...round.checkedColors, [color]: present },
      hintHistory: [...round.hintHistory, historyEntry],
    },
  };
}

export function applyPositionRevealHint(
  run: SurvivalRun,
  round: RoundState,
  position: number,
): { run: SurvivalRun; round: RoundState; error?: string; color?: PegColor } {
  const cost = HINT_COSTS.position_reveal;
  const config = COLORCIPHER_DIFFICULTIES[run.difficulty];
  if (run.status !== 'playing' || round.status !== 'playing') {
    return { run, round, error: 'Hints are only available during an active round.' };
  }
  if (position < 0 || position >= config.codeLength || !Number.isInteger(position)) {
    return { run, round, error: 'Invalid position selected.' };
  }
  if (round.revealedPositions[position] !== undefined) {
    return { run, round, error: 'This position has already been revealed.' };
  }
  if (run.hintCredits < cost) {
    return { run, round, error: `Not enough hint credits (requires ${cost}).` };
  }

  const color = round.secretCode[position];
  const summary = `Position ${position + 1} is ${PEG_MAP[color].label.toUpperCase()}.`;

  const historyEntry: HintHistoryEntry = {
    id: `hint-${Date.now()}-${round.hintHistory.length + 1}`,
    type: 'position_reveal',
    cost,
    summary,
    position,
    color,
    timestampMs: Date.now(),
  };

  return {
    color,
    run: {
      ...run,
      hintCredits: run.hintCredits - cost,
      totalHintsUsed: run.totalHintsUsed + 1,
    },
    round: {
      ...round,
      creditsSpent: round.creditsSpent + cost,
      hintsUsedCount: round.hintsUsedCount + 1,
      revealedPositions: { ...round.revealedPositions, [position]: color },
      checkedColors: { ...round.checkedColors, [color]: true },
      hintHistory: [...round.hintHistory, historyEntry],
    },
  };
}

// ==================================================
// SMART DEDUCTION ALGORITHM (NEVER READS secretCode)
// ==================================================

export function isCodeConsistent(
  candidate: PegColor[],
  round: Pick<RoundState, 'submittedGuesses' | 'revealedPositions' | 'checkedColors'>,
  config: ColorCipherDifficultyConfig,
): boolean {
  if (!isLegalCode(candidate, config)) return false;

  // Revealed position constraints
  for (const [idxStr, requiredColor] of Object.entries(round.revealedPositions)) {
    if (!requiredColor) continue;
    const idx = Number(idxStr);
    if (candidate[idx] !== requiredColor) return false;
  }

  // Color check constraints
  for (const [colorStr, isPresent] of Object.entries(round.checkedColors)) {
    if (isPresent === undefined) continue;
    const color = colorStr as PegColor;
    const exists = candidate.includes(color);
    if (isPresent && !exists) return false;
    if (!isPresent && exists) return false;
  }

  // All previous guess feedbacks
  for (const g of round.submittedGuesses) {
    if (!g.scored) continue;
    const { exact, partial } = evaluateGuess(candidate, g.pegs);
    if (exact !== g.exact || partial !== g.partial) return false;
  }

  return true;
}

function estimateTotalSpace(config: ColorCipherDifficultyConfig): number {
  if (!config.allowDuplicates) {
    let total = 1;
    for (let i = 0; i < config.codeLength; i++) {
      total *= config.colorCount - i;
    }
    return total;
  }
  return Math.pow(config.colorCount, config.codeLength);
}

function enumerateExactConsistent(
  round: Pick<RoundState, 'submittedGuesses' | 'revealedPositions' | 'checkedColors'>,
  config: ColorCipherDifficultyConfig,
  maxKeep: number,
): { candidates: PegColor[][]; complete: boolean } {
  const colors = getAvailablePegColors(config.colorCount).map((p) => p.id);
  const requiredPresent = Object.entries(round.checkedColors)
    .filter(([, present]) => present === true)
    .map(([c]) => c as PegColor);
  const forbidden = new Set(
    Object.entries(round.checkedColors)
      .filter(([, present]) => present === false)
      .map(([c]) => c as PegColor),
  );

  const candidates: PegColor[][] = [];
  const current: PegColor[] = new Array(config.codeLength);
  const used = new Set<PegColor>();
  let truncated = false;

  const backtrack = (pos: number) => {
    if (candidates.length >= maxKeep) {
      truncated = true;
      return;
    }
    if (pos === config.codeLength) {
      // Quick check for required present colors
      for (const req of requiredPresent) {
        if (!current.includes(req)) return;
      }
      // Check all previous guesses
      for (const g of round.submittedGuesses) {
        if (!g.scored) continue;
        const { exact, partial } = evaluateGuess(current, g.pegs);
        if (exact !== g.exact || partial !== g.partial) return;
      }
      candidates.push([...current]);
      return;
    }

    const revealed = round.revealedPositions[pos];
    if (revealed) {
      if (!config.allowDuplicates && used.has(revealed)) return;
      current[pos] = revealed;
      if (!config.allowDuplicates) used.add(revealed);
      backtrack(pos + 1);
      if (!config.allowDuplicates) used.delete(revealed);
      return;
    }

    for (const color of colors) {
      if (forbidden.has(color)) continue;
      if (!config.allowDuplicates && used.has(color)) continue;
      current[pos] = color;
      if (!config.allowDuplicates) used.add(color);
      backtrack(pos + 1);
      if (!config.allowDuplicates) used.delete(color);
      if (truncated) return;
    }
  };

  backtrack(0);
  return { candidates, complete: !truncated };
}

/**
 * Bounded randomized + constraint-guided sampler for large search spaces (Hard/Expert/Master).
 * Never peeks at round.secretCode; only uses submittedGuesses, revealedPositions, checkedColors.
 */
function sampleLargeConsistentCandidates(
  round: Pick<RoundState, 'submittedGuesses' | 'revealedPositions' | 'checkedColors'>,
  config: ColorCipherDifficultyConfig,
  targetCount = 160,
): { candidates: PegColor[][]; complete: boolean } {
  const colors = getAvailablePegColors(config.colorCount).map((p) => p.id);
  const forbidden = new Set(
    Object.entries(round.checkedColors)
      .filter(([, present]) => present === false)
      .map(([c]) => c as PegColor),
  );
  const allowedColors = colors.filter((c) => !forbidden.has(c));
  const requiredPresent = Object.entries(round.checkedColors)
    .filter(([, present]) => present === true)
    .map(([c]) => c as PegColor);

  const seenKeys = new Set<string>();
  const found: PegColor[][] = [];
  const start = Date.now();
  const timeBudgetMs = 28;
  const maxAttempts = 20000;

  // Deterministic pseudo-random helper seeded lightly from public clue state
  let seed = 1337 + round.submittedGuesses.length * 7919 + Object.keys(round.checkedColors).length * 97;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x100000000;
  };

  const addIfNew = (code: PegColor[]) => {
    const key = code.join(',');
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    found.push(code);
  };

  // Phase 1: Random sampling respecting revealed positions & forbidden colors
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    if (found.length >= targetCount) break;
    if ((attempt & 255) === 0 && Date.now() - start > timeBudgetMs) break;

    const candidate: PegColor[] = new Array(config.codeLength);
    const used = new Set<PegColor>();
    let valid = true;

    for (let i = 0; i < config.codeLength; i++) {
      const rev = round.revealedPositions[i];
      if (rev) {
        candidate[i] = rev;
        used.add(rev);
      } else {
        const pool = config.allowDuplicates
          ? allowedColors
          : allowedColors.filter((c) => !used.has(c));
        if (pool.length === 0) {
          valid = false;
          break;
        }
        const pick = pool[Math.floor(nextRand() * pool.length)];
        candidate[i] = pick;
        used.add(pick);
      }
    }
    if (!valid) continue;

    // Quickly inject any missing required present colors into unrevealed random slots
    for (const req of requiredPresent) {
      if (!candidate.includes(req)) {
        const openSlots: number[] = [];
        for (let i = 0; i < config.codeLength; i++) {
          if (!round.revealedPositions[i]) openSlots.push(i);
        }
        if (openSlots.length === 0) {
          valid = false;
          break;
        }
        const slot = openSlots[Math.floor(nextRand() * openSlots.length)];
        candidate[slot] = req;
      }
    }
    if (!valid) continue;

    if (isCodeConsistent(candidate, round, config)) {
      addIfNew(candidate);
    }
  }

  // Phase 2: If sampling struggled (tight constraints!), run bounded constraint-guided backtracking
  if (found.length === 0) {
    return enumerateExactConsistent(round, config, targetCount);
  }

  // Phase 3: Check if we can confirm a single unique solution when only 1 was sampled
  if (found.length === 1 && estimateTotalSpace(config) <= 50000) {
    const exact = enumerateExactConsistent(round, config, 4);
    if (exact.candidates.length > 0) return exact;
  }

  return { candidates: found, complete: false };
}

function buildStrongOpener(
  round: Pick<RoundState, 'revealedPositions' | 'checkedColors'>,
  config: ColorCipherDifficultyConfig,
): PegColor[] {
  const colors = getAvailablePegColors(config.colorCount).map((p) => p.id);
  const forbidden = new Set(
    Object.entries(round.checkedColors)
      .filter(([, p]) => p === false)
      .map(([c]) => c as PegColor),
  );
  const required = Object.entries(round.checkedColors)
    .filter(([, p]) => p === true)
    .map(([c]) => c as PegColor);

  const usable = [
    ...required,
    ...colors.filter((c) => !forbidden.has(c) && !required.includes(c)),
  ];
  const fallback = usable.length > 0 ? usable : colors;

  const guess: PegColor[] = new Array(config.codeLength);
  const used = new Set<PegColor>();
  for (let i = 0; i < config.codeLength; i++) {
    const rev = round.revealedPositions[i];
    if (rev) {
      guess[i] = rev;
      used.add(rev);
    }
  }

  if (config.allowDuplicates) {
    // Knuth-style balanced pair opener (e.g. AABB / AABBC / AABBCC)
    const openIndices = Array.from({ length: config.codeLength }, (_, i) => i).filter(
      (i) => !guess[i],
    );
    openIndices.forEach((slotIdx, seqIdx) => {
      const colorIdx = Math.floor(seqIdx / 2) % fallback.length;
      guess[slotIdx] = fallback[colorIdx];
    });
  } else {
    // All-distinct opener maximizes color discovery when duplicates aren't allowed
    let ptr = 0;
    for (let i = 0; i < config.codeLength; i++) {
      if (guess[i]) continue;
      while (ptr < fallback.length && used.has(fallback[ptr])) ptr++;
      const pick = fallback[ptr % fallback.length];
      guess[i] = pick;
      used.add(pick);
      ptr++;
    }
  }

  return guess;
}

function scoreGuessPartition(
  guess: PegColor[],
  consistentSet: PegColor[][],
): { worstCase: number; entropy: number } {
  const buckets = new Map<string, number>();
  for (const secret of consistentSet) {
    const { exact, partial } = evaluateGuess(secret, guess);
    const key = `${exact}:${partial}`;
    buckets.set(key, (buckets.get(key) ?? 0) + 1);
  }
  const n = consistentSet.length;
  let worstCase = 0;
  let entropy = 0;
  for (const count of buckets.values()) {
    if (count > worstCase) worstCase = count;
    const p = count / n;
    entropy -= p * Math.log2(p);
  }
  return { worstCase, entropy };
}

export interface SmartSuggestionResult {
  code: PegColor[];
  remainingCandidates: number;
  isOnlySolution: boolean;
  strategyLabel: string;
}

/**
 * Real deduction & minimax/information-gain analyzer.
 * Strictly NEVER reads round.secretCode.
 */
export function computeSmartSuggestion(
  round: Pick<RoundState, 'submittedGuesses' | 'revealedPositions' | 'checkedColors'>,
  config: ColorCipherDifficultyConfig,
): SmartSuggestionResult {
  const scoredGuesses = round.submittedGuesses.filter((g) => g.scored);

  // Fast high-information opener when no guesses have been submitted yet
  if (scoredGuesses.length === 0) {
    const opener = buildStrongOpener(round, config);
    const estSpace = estimateTotalSpace(config);
    return {
      code: opener,
      remainingCandidates: estSpace,
      isOnlySolution: false,
      strategyLabel: config.allowDuplicates
        ? 'Balanced information opener'
        : 'All-unique color opener',
    };
  }

  const totalSpace = estimateTotalSpace(config);
  const { candidates, complete } =
    totalSpace <= 12000
      ? enumerateExactConsistent(round, config, 1200)
      : sampleLargeConsistentCandidates(round, config, 160);

  if (candidates.length === 0) {
    return {
      code: buildStrongOpener(round, config),
      remainingCandidates: 0,
      isOnlySolution: false,
      strategyLabel: 'Constraint recovery guess',
    };
  }

  if (candidates.length === 1 && complete) {
    return {
      code: candidates[0],
      remainingCandidates: 1,
      isOnlySolution: true,
      strategyLabel: 'Only consistent solution remaining',
    };
  }

  // Evaluate candidate guesses via minimax worst-case partition + Shannon entropy tie-break
  const evalSet = candidates.length > 180 ? candidates.slice(0, 120) : candidates;
  const candidateKeys = new Set(candidates.map((c) => c.join(',')));

  let probePool: PegColor[][] = candidates.length > 160 ? candidates.slice(0, 90) : [...candidates];

  // For small exact spaces, also add a few extra non-candidate informative probes (classic Knuth spirit)
  if (totalSpace <= 1500 && candidates.length >= 2 && candidates.length <= 50) {
    const colors = getAvailablePegColors(config.colorCount).map((p) => p.id);
    const seen = new Set(probePool.map((p) => p.join(',')));
    // Add diverse probe codes honoring legality (excluding already-tested guesses)
    const guessedKeys = new Set(scoredGuesses.map((g) => g.pegs.join(',')));
    let added = 0;
    for (let i = 0; i < colors.length && added < 36; i++) {
      for (let j = i; j < colors.length && added < 36; j++) {
        if (!config.allowDuplicates && i === j) continue;
        const probe: PegColor[] = [];
        for (let pos = 0; pos < config.codeLength; pos++) {
          if (config.allowDuplicates) {
            probe.push(pos < Math.ceil(config.codeLength / 2) ? colors[i] : colors[j]);
          } else {
            probe.push(colors[(i + pos) % colors.length]);
          }
        }
        const key = probe.join(',');
        if (!seen.has(key) && !guessedKeys.has(key) && isLegalCode(probe, config)) {
          probePool.push(probe);
          seen.add(key);
          added++;
        }
      }
    }
  }

  const guessedKeys = new Set(scoredGuesses.map((g) => g.pegs.join(',')));
  probePool = probePool.filter((g) => !guessedKeys.has(g.join(',')));
  if (probePool.length === 0) probePool = [...candidates];

  let bestGuess = probePool[0];
  let bestWorstCase = Number.POSITIVE_INFINITY;
  let bestIsCandidate = candidateKeys.has(bestGuess.join(','));
  let bestEntropy = -1;

  for (const probe of probePool) {
    const { worstCase, entropy } = scoreGuessPartition(probe, evalSet);
    const inConsistentSet = candidateKeys.has(probe.join(','));
    const isBetter =
      worstCase < bestWorstCase ||
      (worstCase === bestWorstCase && inConsistentSet && !bestIsCandidate) ||
      (worstCase === bestWorstCase &&
        inConsistentSet === bestIsCandidate &&
        entropy > bestEntropy + 1e-6);

    if (isBetter) {
      bestGuess = probe;
      bestWorstCase = worstCase;
      bestIsCandidate = inConsistentSet;
      bestEntropy = entropy;
    }
  }

  return {
    code: bestGuess,
    remainingCandidates: candidates.length,
    isOnlySolution: false,
    strategyLabel: complete
      ? `Minimax partition over ${candidates.length} possible codes`
      : `Bounded deduction over ${candidates.length}+ sampled codes`,
  };
}

export function applySmartSuggestionHint(
  run: SurvivalRun,
  round: RoundState,
): { run: SurvivalRun; round: RoundState; error?: string; suggestion?: SmartSuggestionResult } {
  const cost = HINT_COSTS.smart_suggestion;
  const config = COLORCIPHER_DIFFICULTIES[run.difficulty];
  if (run.status !== 'playing' || round.status !== 'playing') {
    return { run, round, error: 'Hints are only available during an active round.' };
  }
  if (run.hintCredits < cost) {
    return { run, round, error: `Not enough hint credits (requires ${cost}).` };
  }

  const suggestion = computeSmartSuggestion(round, config);
  const labelCode = suggestion.code.map((c) => PEG_MAP[c].label).join(' · ');
  const summary = suggestion.isOnlySolution
    ? `Only possible solution: ${labelCode}`
    : `Suggested guess: ${labelCode} (${suggestion.strategyLabel})`;

  const historyEntry: HintHistoryEntry = {
    id: `hint-${Date.now()}-${round.hintHistory.length + 1}`,
    type: 'smart_suggestion',
    cost,
    summary,
    suggestedCode: suggestion.code,
    remainingCandidates: suggestion.remainingCandidates,
    isOnlySolution: suggestion.isOnlySolution,
    timestampMs: Date.now(),
  };

  return {
    suggestion,
    run: {
      ...run,
      hintCredits: run.hintCredits - cost,
      totalHintsUsed: run.totalHintsUsed + 1,
    },
    round: {
      ...round,
      creditsSpent: round.creditsSpent + cost,
      hintsUsedCount: round.hintsUsedCount + 1,
      pendingSuggestion: suggestion,
      hintHistory: [...round.hintHistory, historyEntry],
    },
  };
}

// ==================================================
// RANKING & TIE-BREAKERS (SHARED WITH LEADERBOARD)
// ==================================================

export function compareColorCipherEntries(
  a: ColorCipherLeaderboardEntry,
  b: ColorCipherLeaderboardEntry,
): number {
  if (b.score !== a.score) return b.score - a.score;
  if (b.rounds !== a.rounds) return b.rounds - a.rounds;
  if (a.hintsUsed !== b.hintsUsed) return a.hintsUsed - b.hintsUsed;
  if (a.guessesUsed !== b.guessesUsed) return a.guessesUsed - b.guessesUsed;
  return a.completedAtMs - b.completedAtMs;
}

export function isBetterColorCipherEntry(
  incoming: ColorCipherLeaderboardEntry,
  existing: ColorCipherLeaderboardEntry | undefined,
): boolean {
  if (!existing) return incoming.score > 0 || incoming.rounds > 0;
  return compareColorCipherEntries(incoming, existing) < 0;
}

// ==================================================
// LOCAL PERSONAL BEST CACHE (NON-AUTHORITATIVE)
// ==================================================

const LOCAL_PB_KEY = 'classicers_colorcipher_pb_v1';

export type ColorCipherPersonalBests = Partial<
  Record<ColorCipherDifficultyId, ColorCipherLeaderboardEntry>
>;

export function loadLocalColorCipherBests(): ColorCipherPersonalBests {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_PB_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as ColorCipherPersonalBests;
  } catch {
    return {};
  }
}

export function saveLocalColorCipherBest(
  difficulty: ColorCipherDifficultyId,
  entry: ColorCipherLeaderboardEntry,
): ColorCipherPersonalBests {
  const all = loadLocalColorCipherBests();
  if (isBetterColorCipherEntry(entry, all[difficulty])) {
    all[difficulty] = entry;
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(LOCAL_PB_KEY, JSON.stringify(all));
      } catch {
        // Ignore storage quota errors
      }
    }
  }
  return all;
}
