import type {
  SpaceInvadersDifficulty,
  SpaceInvadersHighScore,
  SpaceInvadersLocalStats,
  SpaceInvadersMode,
  SpaceInvadersSettings,
} from './types';

const SETTINGS_KEY = 'tablehouse_spaceinvaders_settings_v1';
const SCORES_KEY = 'tablehouse_spaceinvaders_scores_v1';
const STATS_KEY = 'tablehouse_spaceinvaders_stats_v1';

const VALID_MODES: SpaceInvadersMode[] = ['CLASSIC', 'ARCADE', 'ENDLESS'];
const VALID_DIFFS: SpaceInvadersDifficulty[] = ['BEGINNER', 'EASY', 'NORMAL', 'HARD', 'EXPERT'];

export const DEFAULT_SETTINGS: SpaceInvadersSettings = {
  masterVolume: 0.7,
  musicVolume: 0.35,
  sfxVolume: 0.75,
  muted: false,
  reducedMotion: false,
  highContrast: false,
  autoFire: false,
  controlSensitivity: 1.0,
};

export const DEFAULT_STATS: SpaceInvadersLocalStats = {
  gamesPlayed: 0,
  highestScore: 0,
  highestWave: 0,
  totalEnemiesDestroyed: 0,
  totalUfosDestroyed: 0,
  totalBossesDefeated: 0,
  totalShotsFired: 0,
  totalShotsHit: 0,
  totalPlaytimeSeconds: 0,
};

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

export function loadSpaceInvadersSettings(): SpaceInvadersSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<SpaceInvadersSettings>;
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

export function saveSpaceInvadersSettings(settings: SpaceInvadersSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota or sandbox errors
  }
}

function emptyScoreBuckets(): Record<SpaceInvadersMode, SpaceInvadersHighScore[]> {
  return { CLASSIC: [], ARCADE: [], ENDLESS: [] };
}

export function loadSpaceInvadersHighScores(): Record<SpaceInvadersMode, SpaceInvadersHighScore[]> {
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
          waveReached: Math.max(1, Math.floor(clampNum(item.waveReached, 1, 9999, 1))),
          difficulty: VALID_DIFFS.includes(item.difficulty as SpaceInvadersDifficulty)
            ? (item.difficulty as SpaceInvadersDifficulty)
            : 'NORMAL',
          mode,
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

export function saveSpaceInvadersHighScore(entry: {
  playerName: string;
  score: number;
  waveReached: number;
  difficulty: SpaceInvadersDifficulty;
  mode: SpaceInvadersMode;
}): Record<SpaceInvadersMode, SpaceInvadersHighScore[]> {
  const buckets = loadSpaceInvadersHighScores();
  if (entry.score > 0) {
    buckets[entry.mode].push({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      playerName: entry.playerName.slice(0, 40) || 'Player',
      score: Math.floor(entry.score),
      waveReached: Math.max(1, Math.floor(entry.waveReached)),
      difficulty: entry.difficulty,
      mode: entry.mode,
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

export function loadSpaceInvadersLocalStats(): SpaceInvadersLocalStats {
  try {
    const raw = window.localStorage.getItem(STATS_KEY);
    if (!raw) return { ...DEFAULT_STATS };
    const parsed = JSON.parse(raw) as Partial<SpaceInvadersLocalStats>;
    return {
      gamesPlayed: Math.floor(clampNum(parsed.gamesPlayed, 0, 1e8, 0)),
      highestScore: Math.floor(clampNum(parsed.highestScore, 0, 1e8, 0)),
      highestWave: Math.floor(clampNum(parsed.highestWave, 0, 1e5, 0)),
      totalEnemiesDestroyed: Math.floor(clampNum(parsed.totalEnemiesDestroyed, 0, 1e9, 0)),
      totalUfosDestroyed: Math.floor(clampNum(parsed.totalUfosDestroyed, 0, 1e8, 0)),
      totalBossesDefeated: Math.floor(clampNum(parsed.totalBossesDefeated, 0, 1e7, 0)),
      totalShotsFired: Math.floor(clampNum(parsed.totalShotsFired, 0, 1e9, 0)),
      totalShotsHit: Math.floor(clampNum(parsed.totalShotsHit, 0, 1e9, 0)),
      totalPlaytimeSeconds: Math.floor(clampNum(parsed.totalPlaytimeSeconds, 0, 1e9, 0)),
    };
  } catch {
    return { ...DEFAULT_STATS };
  }
}

export function updateSpaceInvadersLocalStats(run: {
  score: number;
  waveReached: number;
  enemiesDestroyed: number;
  ufosDestroyed: number;
  bossesDefeated: number;
  shotsFired: number;
  shotsHit: number;
  playtimeSeconds: number;
}): SpaceInvadersLocalStats {
  const prev = loadSpaceInvadersLocalStats();
  const next: SpaceInvadersLocalStats = {
    gamesPlayed: prev.gamesPlayed + 1,
    highestScore: Math.max(prev.highestScore, Math.floor(run.score)),
    highestWave: Math.max(prev.highestWave, Math.floor(run.waveReached)),
    totalEnemiesDestroyed: prev.totalEnemiesDestroyed + Math.max(0, Math.floor(run.enemiesDestroyed)),
    totalUfosDestroyed: prev.totalUfosDestroyed + Math.max(0, Math.floor(run.ufosDestroyed)),
    totalBossesDefeated: prev.totalBossesDefeated + Math.max(0, Math.floor(run.bossesDefeated)),
    totalShotsFired: prev.totalShotsFired + Math.max(0, Math.floor(run.shotsFired)),
    totalShotsHit: prev.totalShotsHit + Math.max(0, Math.floor(run.shotsHit)),
    totalPlaytimeSeconds: prev.totalPlaytimeSeconds + Math.max(0, Math.floor(run.playtimeSeconds)),
  };
  try {
    window.localStorage.setItem(STATS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}
