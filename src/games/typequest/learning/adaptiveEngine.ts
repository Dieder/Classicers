import { LESSONS } from '../data/lessons';
import { MEDIUM_WORDS, SIMPLE_WORDS } from '../data/wordBanks';
import type { CoachAdvice, KeyStats, Language, TypeQuestSave } from '../types';

export interface WeakKeyInfo {
  key: string;
  attempts: number;
  errorRate: number;
  avgTimeMs: number;
  score: number; // higher = weaker
  topConfusion: string | null;
}

export function getWeakKeys(keyStats: Record<string, KeyStats>, limit = 5): WeakKeyInfo[] {
  const entries: WeakKeyInfo[] = [];

  for (const [key, stat] of Object.entries(keyStats)) {
    const attempts = stat.hits + stat.errors;
    if (attempts < 3) continue;
    if (key === ' ') continue;

    const errorRate = stat.errors / attempts;
    const avgTimeMs = stat.hits > 0 ? stat.totalTimeMs / stat.hits : 600;
    const slowPenalty = Math.max(0, (avgTimeMs - 260) / 900);
    const weaknessScore = errorRate * 2.4 + slowPenalty * 0.65;

    let topConfusion: string | null = null;
    let bestCount = 0;
    for (const [wrong, count] of Object.entries(stat.confusedWith)) {
      if (count > bestCount) {
        bestCount = count;
        topConfusion = wrong;
      }
    }

    entries.push({
      key,
      attempts,
      errorRate,
      avgTimeMs,
      score: weaknessScore,
      topConfusion,
    });
  }

  return entries
    .filter((e) => e.errorRate > 0.03 || e.avgTimeMs > 420)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

/**
 * Generates targeted adaptive practice strings using the student's weakest keys:
 * e.g. for r, t, y -> "rt tr ry yr", "rit rit rit", "trein trui"
 */
export function generateAdaptiveExercise(
  keyStats: Record<string, KeyStats>,
  lang: Language,
): { text: string; targetKeys: string[] } {
  const weak = getWeakKeys(keyStats, 4);
  const targets = weak.length > 0 ? weak.map((w) => w.key.toLowerCase()) : ['r', 't', 'y'];

  // 1) Bigram pairs
  const pairs: string[] = [];
  for (let i = 0; i < targets.length; i++) {
    for (let j = i + 1; j < targets.length && pairs.length < 6; j++) {
      pairs.push(`${targets[i]}${targets[j]}`, `${targets[j]}${targets[i]}`);
    }
  }
  if (pairs.length === 0 && targets.length === 1) {
    pairs.push(`${targets[0]}${targets[0]}`, `f${targets[0]}`, `${targets[0]}j`);
  }

  // 2) Real words containing weak keys
  const pool = [...SIMPLE_WORDS[lang], ...MEDIUM_WORDS[lang]];
  const scoredWords = pool
    .map((word) => {
      const lower = word.toLowerCase();
      let hits = 0;
      for (const ch of targets) {
        if (lower.includes(ch)) hits++;
      }
      return { word, hits };
    })
    .filter((w) => w.hits > 0)
    .sort((a, b) => b.hits - a.hits);

  const selectedWords: string[] = [];
  const topRepeat = scoredWords[0]?.word;
  if (topRepeat) {
    selectedWords.push(topRepeat, topRepeat);
  }
  for (const item of scoredWords.slice(1, 9)) {
    selectedWords.push(item.word);
  }

  // Fallback words if exotic punctuation was weak
  while (selectedWords.length < 6) {
    selectedWords.push(SIMPLE_WORDS[lang][selectedWords.length % SIMPLE_WORDS[lang].length]);
  }

  const line1 = pairs.slice(0, 6).join(' ');
  const line2 = selectedWords.slice(0, 7).join(' ');
  return {
    text: `${line1} ${line2}`.trim(),
    targetKeys: targets,
  };
}

/**
 * Picks a random letter/word weighted toward the student's weak keys for minigames.
 */
export function pickAdaptiveChar(
  allowedChars: string[],
  keyStats: Record<string, KeyStats>,
): string {
  if (allowedChars.length === 0) return 'f';
  const weights = allowedChars.map((ch) => {
    const stat = keyStats[ch.toLowerCase()];
    if (!stat) return 1.0;
    const total = stat.hits + stat.errors;
    if (total < 2) return 1.0;
    const errRate = stat.errors / total;
    return 1 + errRate * 4.5;
  });
  const sum = weights.reduce((a, b) => a + b, 0);
  let roll = Math.random() * sum;
  for (let i = 0; i < allowedChars.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return allowedChars[i];
  }
  return allowedChars[0];
}

export function buildUnlockedCharPool(save: TypeQuestSave): string[] {
  const keys = new Set<string>(['a', 's', 'd', 'f', 'j', 'k', 'l']);
  for (const lesson of LESSONS) {
    if (save.lessons[lesson.id]?.completed) {
      for (const k of lesson.newKeys) {
        if (k.length === 1 && /[a-z]/i.test(k)) {
          keys.add(k.toLowerCase());
        }
      }
    }
  }
  return Array.from(keys);
}

/**
 * Rule-based Personal AI Typing Coach (no LLM required).
 */
export function getCoachAdvice(save: TypeQuestSave): CoachAdvice {
  const lang = save.language;
  const weakKeys = getWeakKeys(save.keyStats, 3);
  const nextLesson = LESSONS.find((l) => !save.lessons[l.id]?.completed) ?? LESSONS[LESSONS.length - 1];
  const last = save.recentSessions[0];

  // 1) Detect rushing (fast speed but accuracy dropped below 95%)
  if (last && last.accuracy < 95 && last.wpm >= 22) {
    return {
      tone: 'warning',
      headline:
        lang === 'nl'
          ? 'Je typt sneller dan je controle'
          : 'You are outrunning your accuracy',
      detail:
        lang === 'nl'
          ? `Vorige sessie: ${Math.round(last.wpm)} WPM met ${Math.round(last.accuracy)}%. Rem 10% af — nauwkeurigheid boven 95% wint altijd sneller op lange termijn.`
          : `Last session: ${Math.round(last.wpm)} WPM at ${Math.round(last.accuracy)}%. Ease off 10% — crossing 95% accuracy builds faster speed long-term.`,
      actionLabel:
        lang === 'nl' ? 'Start adaptieve precisietraining' : 'Start adaptive precision drill',
      action: { type: 'adaptive' },
    };
  }

  // 2) Flag specific confused/weak letters
  if (weakKeys.length >= 2 && (weakKeys[0].errorRate >= 0.14 || weakKeys[0].attempts >= 8)) {
    const kList = weakKeys.map((w) => w.key.toUpperCase()).join(', ');
    const conf = weakKeys[0].topConfusion
      ? lang === 'nl'
        ? ` Je verwart '${weakKeys[0].key.toUpperCase()}' het vaakst met '${weakKeys[0].topConfusion.toUpperCase()}'.`
        : ` You confuse '${weakKeys[0].key.toUpperCase()}' most often with '${weakKeys[0].topConfusion.toUpperCase()}'.`
      : '';
    return {
      tone: 'challenge',
      headline:
        lang === 'nl'
          ? `Focusletters ontdekt: ${kList}`
          : `Focus keys spotted: ${kList}`,
      detail:
        (lang === 'nl'
          ? `Ik heb automatisch een korte herhaaloefening klaargezet voor ${kList}.`
          : `I built a targeted drill automatically to reinforce ${kList}.`) + conf,
      actionLabel:
        lang === 'nl' ? 'Oefen zwakke letters' : 'Drill weak keys',
      action: { type: 'adaptive' },
    };
  }

  // 3) Daily goal encouragement — alternate minigame for motivation
  if (save.dailyGoal.lessonsCompleted >= 1 && save.dailyGoal.minigamesPlayed === 0) {
    return {
      tone: 'celebrate',
      headline:
        lang === 'nl'
          ? 'Sterke les! Tijd voor een challenge'
          : 'Solid lesson! Time for a challenge',
      detail:
        lang === 'nl'
          ? 'Speel vandaag 1 spelwereld om je dagdoel te halen en je reflexen te testen.'
          : 'Play 1 game world today to finish your daily goal and test your reflexes.',
      actionLabel:
        lang === 'nl' ? 'Speel Letterregen' : 'Play Letter Rain',
      action: { type: 'world', worldId: 'letterland' },
    };
  }

  // 4) Default: push the next curriculum lesson
  return {
    tone: 'nominal',
    headline:
      lang === 'nl'
        ? `Klaar voor les ${nextLesson.id}: ${nextLesson.title.nl}`
        : `Ready for lesson ${nextLesson.id}: ${nextLesson.title.en}`,
    detail:
      lang === 'nl'
        ? `Doel: minimaal 95% nauwkeurigheid. Richtsnelheid: ${nextLesson.targetWpm} WPM.`
        : `Target: at least 95% accuracy. Pace guide: ${nextLesson.targetWpm} WPM.`,
    actionLabel:
      lang === 'nl' ? `Start les ${nextLesson.id}` : `Start lesson ${nextLesson.id}`,
    action: { type: 'lesson', lessonId: nextLesson.id },
  };
}

/**
 * Returns ALL keys learned so far (including Shift capitals, punctuation, digits)
 * so Glitch Lab never spawns unlearned keys.
 */
export function buildFullLearnedKeyPool(save: TypeQuestSave): {
  letters: string[];
  hasCaps: boolean;
  hasPunct: boolean;
  hasDigits: boolean;
} {
  const letters = new Set<string>(['a', 's', 'd', 'f', 'j', 'k', 'l']);
  let hasCaps = false;
  let hasPunct = false;
  let hasDigits = false;

  for (const lesson of LESSONS) {
    if (!save.lessons[lesson.id]?.completed) continue;
    for (const k of lesson.newKeys) {
      if (k === 'Shift') hasCaps = true;
      else if (['.', ',', '?', '!', ';'].includes(k)) hasPunct = true;
      else if (/^\d$/.test(k)) hasDigits = true;
      else if (k.length === 1 && /[a-z]/i.test(k)) letters.add(k.toLowerCase());
    }
  }
  return {
    letters: Array.from(letters),
    hasCaps,
    hasPunct,
    hasDigits,
  };
}

/**
 * Generates short adaptive hack codes strictly from learned keys,
 * weighted toward weak keys.
 */
export function generateLearnedCode(save: TypeQuestSave, length = 6): string {
  const pool = buildFullLearnedKeyPool(save);
  const learnedPuncts: string[] = [];
  const learnedDigits: string[] = [];
  for (const lesson of LESSONS) {
    if (!save.lessons[lesson.id]?.completed) continue;
    for (const k of lesson.newKeys) {
      if (['.', ',', '?', '!', ';'].includes(k) && !learnedPuncts.includes(k)) {
        learnedPuncts.push(k);
      } else if (/^\d$/.test(k) && !learnedDigits.includes(k)) {
        learnedDigits.push(k);
      }
    }
  }
  let out = '';

  for (let i = 0; i < length; i++) {
    if (learnedDigits.length > 0 && i === length - 2) {
      out += learnedDigits[Math.floor(Math.random() * learnedDigits.length)];
    } else if (learnedPuncts.length > 0 && i === length - 1 && Math.random() < 0.65) {
      out += learnedPuncts[Math.floor(Math.random() * learnedPuncts.length)];
    } else {
      const ch = pickAdaptiveChar(pool.letters, save.keyStats);
      out += pool.hasCaps && i === 0 && Math.random() < 0.7 ? ch.toUpperCase() : ch;
    }
  }
  return out;
}

/**
 * Generates a daily rotating boss sequence using the player's current weak keys.
 */
export function generateDailyBossPrompt(save: TypeQuestSave): {
  title: string;
  text: string;
  focusKeys: string[];
} {
  const lang = save.language;
  const drill = generateAdaptiveExercise(save.keyStats, lang);
  const extra = lang === 'nl'
    ? 'Rustig en scherp: nul haast, maximale controle.'
    : 'Steady and sharp: zero rush, pure control.';
  return {
    title: lang === 'nl' ? 'Dagelijkse Boss' : 'Daily Boss',
    text: `${drill.text} ${extra}`,
    focusKeys: drill.targetKeys,
  };
}

/**
 * Picks a golden bonus word containing hard learned letter pairs / weak keys.
 */
export function pickGoldenWord(save: TypeQuestSave, lang: Language): string {
  const pool = [...SIMPLE_WORDS[lang], ...MEDIUM_WORDS[lang]];
  const weak = getWeakKeys(save.keyStats, 3).map((w) => w.key.toLowerCase());
  const hardCombos = lang === 'nl' ? ['sch', 'ui', 'ij', 'rt', 'tr', 'gr'] : ['th', 'ch', 'qu', 'rt', 'str', 'gr'];

  const matching = pool.filter((w) => {
    const low = w.toLowerCase();
    return (
      weak.some((k) => low.includes(k)) ||
      hardCombos.some((pair) => low.includes(pair))
    );
  });
  const source = matching.length > 0 ? matching : pool;
  return source[Math.floor(Math.random() * source.length)];
}
