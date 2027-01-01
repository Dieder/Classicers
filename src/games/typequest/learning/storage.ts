import { ACHIEVEMENTS, OPTIONAL_MODES, WORLDS } from '../data/achievements';
import type {
  AchievementDef,
  OptionalModeId,
  SecretRoomState,
  TypeQuestSave,
  WeeklyExpeditionState,
  WorldId,
} from '../types';

export function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getWeekKey(): string {
  const now = new Date();
  const d = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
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

export function createDefaultWeeklyExpedition(): WeeklyExpeditionState {
  return {
    weekKey: getWeekKey(),
    rewardClaimed: false,
    items: [
      {
        id: 'exp_letter',
        target: 'letterland',
        label: { nl: 'Speel Letterregen', en: 'Play Letter Rain' },
        done: false,
      },
      {
        id: 'exp_ritme',
        target: 'ritmerun',
        label: { nl: 'Voltooi RitmeRun', en: 'Play RhythmRun' },
        done: false,
      },
      {
        id: 'exp_shadow',
        target: 'schaduwmissie',
        label: { nl: 'Speel Schaduwmissie', en: 'Play Shadow Mission' },
        done: false,
      },
      {
        id: 'exp_duo',
        target: 'duodefense',
        label: { nl: 'Verdedig in Duo Defense', en: 'Play Duo Defense' },
        done: false,
      },
      {
        id: 'exp_glitch',
        target: 'glitchlab',
        label: { nl: 'Hack Glitch Lab', en: 'Play Glitch Lab' },
        done: false,
      },
    ],
  };
}

export function createDefaultSecretRooms(): SecretRoomState[] {
  return [
    {
      id: 'room_emerald_core',
      title: { nl: 'Smaragdkamer', en: 'Emerald Chamber' },
      cosmeticTitle: { nl: 'Smaragd Focus', en: 'Emerald Focus' },
      cosmeticHex: '#10B981',
      unlocked: false,
      completed: false,
    },
    {
      id: 'room_cipher_vault',
      title: { nl: 'Cijferkluis', en: 'Cipher Vault' },
      cosmeticTitle: { nl: 'Cyber Hacker', en: 'Cyber Hacker' },
      cosmeticHex: '#06B6D4',
      unlocked: false,
      completed: false,
    },
    {
      id: 'room_amber_echo',
      title: { nl: 'Amber Echo', en: 'Amber Echo' },
      cosmeticTitle: { nl: 'Gouden Vonk', en: 'Golden Spark' },
      cosmeticHex: '#F59E0B',
      unlocked: false,
      completed: false,
    },
  ];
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
  const optionalModes = {} as TypeQuestSave['optionalModes'];
  for (const m of OPTIONAL_MODES) {
    optionalModes[m.id] = {
      played: 0,
      bestScore: 0,
      bestAccuracy: 0,
      completed: false,
    };
  }

  return {
    version: 2,
    language: 'nl',
    keyboardVisibility: 'full',
    routeMode: 'precision',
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
    optionalModes,
    keyStats: {},
    achievements: [],
    dailyGoal: {
      dateKey: today,
      lessonsCompleted: 0,
      minigamesPlayed: 0,
      bestAccuracyToday: 0,
      claimedRewards: false,
    },
    dailyBoss: {
      dateKey: today,
      completed: false,
      bestAccuracy: 0,
    },
    weeklyExpedition: createDefaultWeeklyExpedition(),
    ghostRaces: {},
    forgedGear: [],
    precisionGatesCleared: [],
    secretRooms: createDefaultSecretRooms(),
    activeCosmeticHex: '#10B981',
    activeTitle: null,
    ghostTypistEarned: false,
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
    const today = getTodayKey();
    const currentWeek = getWeekKey();

    const merged: TypeQuestSave = {
      ...base,
      ...parsed,
      worlds: { ...base.worlds, ...(parsed.worlds ?? {}) },
      optionalModes: { ...base.optionalModes, ...(parsed.optionalModes ?? {}) },
      lessons: { ...(parsed.lessons ?? {}) },
      keyStats: { ...(parsed.keyStats ?? {}) },
      ghostRaces: { ...(parsed.ghostRaces ?? {}) },
      forgedGear: Array.isArray(parsed.forgedGear) ? parsed.forgedGear : [],
      precisionGatesCleared: Array.isArray(parsed.precisionGatesCleared)
        ? parsed.precisionGatesCleared
        : [],
      secretRooms:
        Array.isArray(parsed.secretRooms) && parsed.secretRooms.length > 0
          ? parsed.secretRooms
          : createDefaultSecretRooms(),
      achievements: Array.isArray(parsed.achievements) ? parsed.achievements : [],
      recentSessions: Array.isArray(parsed.recentSessions) ? parsed.recentSessions : [],
      dailyGoal:
        parsed.dailyGoal?.dateKey === today
          ? parsed.dailyGoal
          : {
              dateKey: today,
              lessonsCompleted: 0,
              minigamesPlayed: 0,
              bestAccuracyToday: 0,
              claimedRewards: false,
            },
      dailyBoss:
        parsed.dailyBoss?.dateKey === today
          ? parsed.dailyBoss
          : { dateKey: today, completed: false, bestAccuracy: 0 },
      weeklyExpedition:
        parsed.weeklyExpedition?.weekKey === currentWeek
          ? parsed.weeklyExpedition
          : createDefaultWeeklyExpedition(),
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
  // Secret room unlock rules tied to precision gates & world clears
  const completedLessons = Object.values(save.lessons).filter((l) => l.completed).length;
  if (save.secretRooms[0] && (save.precisionGatesCleared.length >= 1 || completedLessons >= 6)) {
    save.secretRooms[0].unlocked = true;
  }
  if (save.secretRooms[1] && (save.optionalModes.glitchlab?.played >= 1 || completedLessons >= 15)) {
    save.secretRooms[1].unlocked = true;
  }
  if (save.secretRooms[2] && (save.worlds.pirateneiland?.completed || save.forgedGear.length >= 1)) {
    save.secretRooms[2].unlocked = true;
  }
  return newlyUnlocked;
}

export function markWeeklyProgress(save: TypeQuestSave, targetId: string): boolean {
  const currentWeek = getWeekKey();
  if (save.weeklyExpedition.weekKey !== currentWeek) {
    save.weeklyExpedition = createDefaultWeeklyExpedition();
  }
  let updated = false;
  for (const item of save.weeklyExpedition.items) {
    if (item.target === targetId && !item.done) {
      item.done = true;
      updated = true;
    }
  }
  const allDone = save.weeklyExpedition.items.every((i) => i.done);
  if (allDone && !save.weeklyExpedition.rewardClaimed) {
    save.weeklyExpedition.rewardClaimed = true;
    save.xp += 200;
  }
  return updated;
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
  if (save.dailyBoss.dateKey !== today) {
    save.dailyBoss = {
      dateKey: today,
      completed: false,
      bestAccuracy: 0,
    };
  }
}

export function evaluateAchievements(save: TypeQuestSave): AchievementDef[] {
  const completedLessons = Object.values(save.lessons).filter((l) => l.completed).length;
  const anyWorldCleared = Object.values(save.worlds).some((w) => w.completed);
  const dragonCleared = save.worlds.drakenkasteel?.completed ?? false;
  const anyGoldAcc = Object.values(save.lessons).some((l) => l.bestAccuracy >= 95);
  const masterSmith = save.forgedGear.some(
    (g) => g.quality === 'meesterwerk' || g.quality === 'legendarisch',
  );
  const caseClosed = save.optionalModes.typedetective?.completed ?? false;
  const weeklyDone = save.weeklyExpedition.items.every((i) => i.done);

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
    ghost_typist: save.ghostTypistEarned,
    master_smith: masterSmith,
    case_closed: caseClosed,
    weekly_expedition: weeklyDone,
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

export function recordOptionalModeResult(
  save: TypeQuestSave,
  modeId: OptionalModeId,
  score: number,
  accuracy: number,
  wpm: number,
  maxCombo: number,
  completed: boolean,
): void {
  const cur = save.optionalModes[modeId] ?? {
    played: 0,
    bestScore: 0,
    bestAccuracy: 0,
    completed: false,
  };
  cur.played += 1;
  cur.bestScore = Math.max(cur.bestScore, score);
  cur.bestAccuracy = Math.max(cur.bestAccuracy, accuracy);
  if (completed) cur.completed = true;
  save.optionalModes[modeId] = cur;
  save.bestWpm = Math.max(save.bestWpm, wpm);
  save.maxCombo = Math.max(save.maxCombo, maxCombo);
  save.dailyGoal.minigamesPlayed += 1;
  save.dailyGoal.bestAccuracyToday = Math.max(save.dailyGoal.bestAccuracyToday, accuracy);
  markWeeklyProgress(save, modeId);
}
