import { ACHIEVEMENTS, WORLDS } from '../data/achievements';
import type { AchievementDef, TypeQuestSave, WorldId } from '../types';

export function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getYesterdayKey(): string {
  const dt = new Date();
  dt.setDate(dt.getDate() - 1);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function storageKey(uid: string): string {
  return `typequest_save_v1_${uid}`;
}

export function createDefaultSave(): TypeQuestSave {
  const today = getTodayKey();
  const worlds = {} as TypeQuestSave['worlds'];
  for (const w of WORLDS) {
    worlds[w.id] = {
      unlocked: w.unlockLessonId === 0,
      played: 0,
      bestScore: 0,
      completed: false,
    };
  }
  return {
    version: 1,
    language: 'nl',
    keyboardVisibility: 'full',
    muted: false,
    xp: 0,
    streakDays: 0,
    lastActiveDate: '',
    totalCharsTyped: 0,
    totalErrors: 0,
    bestWpm: 0,
    maxCombo: 0,
    lessons: {},
    worlds,
    keyStats: {},
    achievements: [],
    dailyGoal: {
      dateKey: today,
      lessonsCompleted: 0,
      minigamesPlayed: 0,
      bestAccuracyToday: 0,
      claimedRewards: false,
    },
    recentSessions: [],
    unlockedAllWorldsPreview: false,
  };
}

export function loadSave(uid: string): TypeQuestSave {
  try {
    const raw = localStorage.getItem(storageKey(uid));
    if (!raw) return createDefaultSave();
    const parsed = JSON.parse(raw) as Partial<TypeQuestSave>;
    const base = createDefaultSave();
    const merged: TypeQuestSave = {
      ...base,
      ...parsed,
      worlds: { ...base.worlds, ...(parsed.worlds ?? {}) },
      lessons: { ...(parsed.lessons ?? {}) },
      keyStats: { ...(parsed.keyStats ?? {}) },
      achievements: Array.isArray(parsed.achievements) ? parsed.achievements : [],
      recentSessions: Array.isArray(parsed.recentSessions) ? parsed.recentSessions : [],
      dailyGoal:
        parsed.dailyGoal?.dateKey === getTodayKey()
          ? parsed.dailyGoal
          : {
              dateKey: getTodayKey(),
              lessonsCompleted: 0,
              minigamesPlayed: 0,
              bestAccuracyToday: 0,
              claimedRewards: false,
            },
    };
    syncWorldUnlocks(merged);
    return merged;
  } catch {
    return createDefaultSave();
  }
}

export function persistSave(uid: string, save: TypeQuestSave): void {
  try {
    localStorage.setItem(storageKey(uid), JSON.stringify(save));
  } catch {
    // Ignore storage quota issues safely
  }
}

export function syncWorldUnlocks(save: TypeQuestSave): WorldId[] {
  const newlyUnlocked: WorldId[] = [];
  for (const world of WORLDS) {
    const meetsLesson =
      world.unlockLessonId === 0 || Boolean(save.lessons[world.unlockLessonId]?.completed);
    if ((meetsLesson || save.unlockedAllWorldsPreview) && !save.worlds[world.id].unlocked) {
      save.worlds[world.id].unlocked = true;
      newlyUnlocked.push(world.id);
    }
  }
  return newlyUnlocked;
}

export function touchDailyStreak(save: TypeQuestSave): void {
  const today = getTodayKey();
  if (save.lastActiveDate === today) return;
  if (save.lastActiveDate === getYesterdayKey()) {
    save.streakDays = Math.max(1, save.streakDays + 1);
  } else {
    save.streakDays = 1;
  }
  save.lastActiveDate = today;
  if (save.dailyGoal.dateKey !== today) {
    save.dailyGoal = {
      dateKey: today,
      lessonsCompleted: 0,
      minigamesPlayed: 0,
      bestAccuracyToday: 0,
      claimedRewards: false,
    };
  }
}

export function evaluateAchievements(save: TypeQuestSave): AchievementDef[] {
  const completedLessons = Object.values(save.lessons).filter((l) => l.completed).length;
  const anyWorldCleared = Object.values(save.worlds).some((w) => w.completed);
  const dragonCleared = save.worlds.drakenkasteel?.completed ?? false;
  const anyGoldAcc = Object.values(save.lessons).some((l) => l.bestAccuracy >= 95);

  const checks: Record<string, boolean> = {
    first_lesson: completedLessons >= 1,
    gold_accuracy: anyGoldAcc,
    combo_master: save.maxCombo >= 25,
    wpm_20: save.bestWpm >= 20,
    wpm_40: save.bestWpm >= 40,
    wpm_60: save.bestWpm >= 60,
    world_cleared: anyWorldCleared,
    streak_7: save.streakDays >= 7,
    dragon_slayer: dragonCleared,
    all_lessons: completedLessons >= 30,
  };

  const newlyEarned: AchievementDef[] = [];
  for (const ach of ACHIEVEMENTS) {
    if (checks[ach.id] && !save.achievements.includes(ach.id)) {
      save.achievements.push(ach.id);
      save.xp += ach.xpBonus;
      newlyEarned.push(ach);
    }
  }
  return newlyEarned;
}

export function computePlayerLevel(xp: number): {
  level: number;
  currentXp: number;
  nextLevelXp: number;
  progressPct: number;
} {
  let level = 1;
  let remaining = xp;
  let cost = 200;
  while (remaining >= cost) {
    remaining -= cost;
    level++;
    cost = Math.round(200 + (level - 1) * 90);
  }
  return {
    level,
    currentXp: remaining,
    nextLevelXp: cost,
    progressPct: Math.min(100, Math.round((remaining / cost) * 100)),
  };
}

export function recordKeyAttempt(
  save: TypeQuestSave,
  targetChar: string,
  typedChar: string,
  elapsedMs: number,
): void {
  const key = targetChar === ' ' ? ' ' : targetChar.toLowerCase();
  if (!save.keyStats[key]) {
    save.keyStats[key] = {
      hits: 0,
      errors: 0,
      totalTimeMs: 0,
      confusedWith: {},
      lastPracticedAt: Date.now(),
    };
  }
  const st = save.keyStats[key];
  const isCorrect = typedChar === targetChar;
  st.lastPracticedAt = Date.now();
  save.totalCharsTyped += 1;

  if (isCorrect) {
    st.hits += 1;
    st.totalTimeMs += Math.min(2500, Math.max(40, elapsedMs));
  } else {
    st.errors += 1;
    save.totalErrors += 1;
    const wrongKey = typedChar.toLowerCase();
    st.confusedWith[wrongKey] = (st.confusedWith[wrongKey] ?? 0) + 1;
  }
}
