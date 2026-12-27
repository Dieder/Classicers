import type {
  GalagaDifficulty,
  GalagaHighScore,
  GalagaLocalStats,
  GalagaMode,
  GalagaSettings,
} from './types';

const SETTINGS_KEY = 'tablehouse_galaga_settings_v1';
const SCORES_KEY = 'tablehouse_galaga_scores_v1';
const STATS_KEY = 'tablehouse_galaga_stats_v1';

const VALID_MODES: GalagaMode[] = ['CLASSIC', 'ARCADE', 'ENDLESS'];
const VALID_DIFFS: GalagaDifficulty[] = ['BEGINNER', 'EASY', 'NORMAL', 'HARD', 'EXPERT'];

export const DEFAULT_SETTINGS: GalagaSettings = {
  masterVolume: 0.7,
  musicVolume: 0.35,
  sfxVolume: 0.75,
  muted: false,
  reducedMotion: false,
  highContrast: false,
  autoFire: false,
  controlSensitivity: 1.0,
};

export const DEFAULT_STATS: GalagaLocalStats = {
  gamesPlayed: 0,
  highestScore: 0,
  highestStage: 0,
  totalEnemiesDestroyed: 0,
  totalShotsFired: 0,
  totalShotsHit: 0,
  totalFightersCaptured: 0,
  totalFightersRescued: 0,
  totalChallengingCompleted: 0,
  totalPerfectChallenging: 0,
  totalPlaytimeSeconds: 0,
};

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

export function loadGalagaSettings(): GalagaSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<GalagaSettings>;
    return {
      masterVolume: clampNum(parsed.masterVolume, 0, 1, DEFAULT_SETTINGS.masterVolume),
      musicVolume: clampNum(parsed.musicVolume, 0, 1, DEFAULT_SETTINGS.musicVolume),
      sfxVolume: clampNum(parsed.sfxVolume, 0, 1, DEFAULT_SETTINGS.sfxVolume),
      muted: typeof parsed.muted === 'boolean' ? parsed.muted : DEFAULT_SETTINGS.muted,
      reducedMotion:
        typeof parsed.reducedMotion === 'boolean'
          ? parsed.reducedMotion
          : DEFAULT_SETTINGS.reducedMotion,
      highContrast:
        typeof parsed.highContrast === 'boolean'
          ? parsed.highContrast
          : DEFAULT_SETTINGS.highContrast,
      autoFire: typeof parsed.autoFire === 'boolean' ? parsed.autoFire : DEFAULT_SETTINGS.autoFire,
      controlSensitivity: clampNum(
        parsed.controlSensitivity,
        0.5,
        1.8,
        DEFAULT_SETTINGS.controlSensitivity,
      ),
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveGalagaSettings(settings: GalagaSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}

function emptyScoreBuckets(): Record<GalagaMode, GalagaHighScore[]> {
  return { CLASSIC: [], ARCADE: [], ENDLESS: [] };
}

export function loadGalagaHighScores(): Record<GalagaMode, GalagaHighScore[]> {
  try {
    const raw = window.localStorage.getItem(SCORES_KEY);
    if (!raw) return emptyScoreBuckets();
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const result = emptyScoreBuckets();

    for (const mode of VALID_MODES) {
      const list = Array.isArray(parsed[mode]) ? (parsed[mode] as unknown[]) : [];
      result[mode] = list
        .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
        .map((item, idx) => ({
          id: typeof item.id === 'string' ? item.id : `${mode}-${idx}`,
          playerName: typeof item.playerName === 'string' ? item.playerName.slice(0, 40) : 'Player',
          score: Math.max(0, Math.floor(clampNum(item.score, 0, 10000000, 0))),
          stageReached: Math.max(1, Math.floor(clampNum(item.stageReached, 1, 9999, 1))),
          difficulty: VALID_DIFFS.includes(item.difficulty as GalagaDifficulty)
            ? (item.difficulty as GalagaDifficulty)
            : 'NORMAL',
          mode,
          accuracy: Math.floor(clampNum(item.accuracy, 0, 100, 0)),
          date: typeof item.date === 'string' ? item.date : new Date().toISOString(),
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 10);
    }
    return result;
  } catch {
    return emptyScoreBuckets();
  }
}

export function saveGalagaHighScore(entry: {
  playerName: string;
  score: number;
  stageReached: number;
  difficulty: GalagaDifficulty;
  mode: GalagaMode;
  accuracy: number;
}): Record<GalagaMode, GalagaHighScore[]> {
  const buckets = loadGalagaHighScores();
  if (entry.score > 0) {
    buckets[entry.mode].push({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      playerName: entry.playerName.slice(0, 40) || 'Player',
      score: Math.floor(entry.score),
      stageReached: Math.max(1, Math.floor(entry.stageReached)),
      difficulty: entry.difficulty,
      mode: entry.mode,
      accuracy: Math.min(100, Math.max(0, Math.round(entry.accuracy))),
      date: new Date().toISOString(),
    });
    buckets[entry.mode].sort((a, b) => b.score - a.score);
    buckets[entry.mode] = buckets[entry.mode].slice(0, 10);
    try {
      window.localStorage.setItem(SCORES_KEY, JSON.stringify(buckets));
    } catch {
      // Ignore storage errors
    }
  }
  return buckets;
}

export function loadGalagaLocalStats(): GalagaLocalStats {
  try {
    const raw = window.localStorage.getItem(STATS_KEY);
    if (!raw) return { ...DEFAULT_STATS };
    const parsed = JSON.parse(raw) as Partial<GalagaLocalStats>;
    return {
      gamesPlayed: Math.floor(clampNum(parsed.gamesPlayed, 0, 1e8, 0)),
      highestScore: Math.floor(clampNum(parsed.highestScore, 0, 1e8, 0)),
      highestStage: Math.floor(clampNum(parsed.highestStage, 0, 1e5, 0)),
      totalEnemiesDestroyed: Math.floor(clampNum(parsed.totalEnemiesDestroyed, 0, 1e9, 0)),
      totalShotsFired: Math.floor(clampNum(parsed.totalShotsFired, 0, 1e9, 0)),
      totalShotsHit: Math.floor(clampNum(parsed.totalShotsHit, 0, 1e9, 0)),
      totalFightersCaptured: Math.floor(clampNum(parsed.totalFightersCaptured, 0, 1e7, 0)),
      totalFightersRescued: Math.floor(clampNum(parsed.totalFightersRescued, 0, 1e7, 0)),
      totalChallengingCompleted: Math.floor(clampNum(parsed.totalChallengingCompleted, 0, 1e7, 0)),
      totalPerfectChallenging: Math.floor(clampNum(parsed.totalPerfectChallenging, 0, 1e7, 0)),
      totalPlaytimeSeconds: Math.floor(clampNum(parsed.totalPlaytimeSeconds, 0, 1e9, 0)),
    };
  } catch {
    return { ...DEFAULT_STATS };
  }
}

export function updateGalagaLocalStats(run: {
  score: number;
  stageReached: number;
  enemiesDestroyed: number;
  shotsFired: number;
  shotsHit: number;
  fightersCaptured: number;
  fightersRescued: number;
  challengingCompleted: number;
  perfectChallenging: number;
  playtimeSeconds: number;
}): GalagaLocalStats {
  const prev = loadGalagaLocalStats();
  const next: GalagaLocalStats = {
    gamesPlayed: prev.gamesPlayed + 1,
    highestScore: Math.max(prev.highestScore, Math.floor(run.score)),
    highestStage: Math.max(prev.highestStage, Math.floor(run.stageReached)),
    totalEnemiesDestroyed: prev.totalEnemiesDestroyed + Math.max(0, Math.floor(run.enemiesDestroyed)),
    totalShotsFired: prev.totalShotsFired + Math.max(0, Math.floor(run.shotsFired)),
    totalShotsHit: prev.totalShotsHit + Math.max(0, Math.floor(run.shotsHit)),
    totalFightersCaptured: prev.totalFightersCaptured + Math.max(0, Math.floor(run.fightersCaptured)),
    totalFightersRescued: prev.totalFightersRescued + Math.max(0, Math.floor(run.fightersRescued)),
    totalChallengingCompleted:
      prev.totalChallengingCompleted + Math.max(0, Math.floor(run.challengingCompleted)),
    totalPerfectChallenging:
      prev.totalPerfectChallenging + Math.max(0, Math.floor(run.perfectChallenging)),
    totalPlaytimeSeconds: prev.totalPlaytimeSeconds + Math.max(0, Math.floor(run.playtimeSeconds)),
  };
  try {
    window.localStorage.setItem(STATS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}
