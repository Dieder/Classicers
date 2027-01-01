import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  Flame,
  Gamepad2,
  KeyRound,
  Lock,
  Play,
  Sparkles,
  Star,
  Swords,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { recordMatchResult } from '../../lib/firestoreService';
import { tqAudio } from './audio';
import { CoachDashboard } from './components/CoachDashboard';
import { TypingSession } from './components/TypingSession';
import { OPTIONAL_MODES, WORLDS } from './data/achievements';
import { getLessonById, LESSONS } from './data/lessons';
import { ComboForgeGame } from './games/ComboForgeGame';
import { DragonCastleGame } from './games/DragonCastleGame';
import { DuoDefenseGame } from './games/DuoDefenseGame';
import { GlitchLabGame } from './games/GlitchLabGame';
import { LetterRainGame, type WorldFinishPayload } from './games/LetterRainGame';
import { PirateTreasureGame } from './games/PirateTreasureGame';
import { PrecisionGateGame } from './games/PrecisionGateGame';
import { RitmeRunGame } from './games/RitmeRunGame';
import { ShadowMissionGame } from './games/ShadowMissionGame';
import { SpaceTypersGame } from './games/SpaceTypersGame';
import { TypeDetectiveGame } from './games/TypeDetectiveGame';
import { TypeRacerGame } from './games/TypeRacerGame';
import { WordForestGame } from './games/WordForestGame';
import {
  generateAdaptiveExercise,
  generateDailyBossPrompt,
  getCoachAdvice,
} from './learning/adaptiveEngine';
import {
  computePlayerLevel,
  evaluateAchievements,
  loadSave,
  markWeeklyProgress,
  persistSave,
  recordKeyAttempt,
  recordOptionalModeResult,
  syncWorldUnlocks,
  touchDailyStreak,
} from './learning/storage';
import type {
  CoachAdvice,
  DrillResult,
  ForgedGear,
  KeyboardVisibility,
  Language,
  LocalizedText,
  OptionalModeId,
  RouteMode,
  TypeQuestSave,
  WorldId,
} from './types';

interface TypeQuestGameProps {
  user: User;
  onBack: () => void;
}

type MainView = 'path' | 'worlds' | 'coach';

type ActiveActivity =
  | { kind: 'none' }
  | { kind: 'lesson'; lessonId: number }
  | { kind: 'adaptive'; data: { text: string; targetKeys: string[] } }
  | { kind: 'dailyBoss'; data: { text: string; targetKeys: string[] } }
  | { kind: 'precisionGate'; gateId: string }
  | { kind: 'world'; worldId: WorldId }
  | { kind: 'optional'; modeId: OptionalModeId };

export function TypeQuestGame({ user, onBack }: TypeQuestGameProps) {
  const [save, setSave] = useState<TypeQuestSave>(() => loadSave(user.uid));
  const [tab, setTab] = useState<MainView>('path');
  const [activity, setActivity] = useState<ActiveActivity>({ kind: 'none' });
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    tqAudio.muted = save.muted;
  }, [save.muted]);

  const commitSave = useCallback(
    (mutator: (draft: TypeQuestSave) => void) => {
      setSave((prev) => {
        const draft: TypeQuestSave = JSON.parse(JSON.stringify(prev));
        mutator(draft);
        persistSave(user.uid, draft);
        return draft;
      });
    },
    [user.uid],
  );

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((cur) => (cur === msg ? null : cur)), 3800);
  }, []);

  const lang = save.language;
  const levelInfo = useMemo(() => computePlayerLevel(save.xp), [save.xp]);
  const coach = useMemo(() => getCoachAdvice(save), [save]);
  const completedLessonsCount = useMemo(
    () => Object.values(save.lessons).filter((l) => l.completed).length,
    [save.lessons],
  );

  const lessonUnits = useMemo(() => {
    const map = new Map<string, typeof LESSONS>();
    for (const lesson of LESSONS) {
      const key = lang === 'nl' ? lesson.unit : lesson.unitEn;
      const arr = map.get(key) ?? [];
      arr.push(lesson);
      map.set(key, arr);
    }
    return Array.from(map.entries());
  }, [lang]);

  const handleKeyAttempt = useCallback(
    (targetChar: string, typedChar: string, elapsedMs: number) => {
      commitSave((draft) => {
        recordKeyAttempt(draft, targetChar, typedChar, elapsedMs);
      });
    },
    [commitSave],
  );

  const handleSetLang = (next: Language) => {
    commitSave((draft) => {
      draft.language = next;
    });
  };

  const handleSetKeyboardVisibility = (next: KeyboardVisibility) => {
    commitSave((draft) => {
      draft.keyboardVisibility = next;
    });
  };

  const handleToggleMute = () => {
    commitSave((draft) => {
      draft.muted = !draft.muted;
    });
  };

  const handleTogglePreviewUnlock = () => {
    commitSave((draft) => {
      draft.unlockedAllWorldsPreview = !draft.unlockedAllWorldsPreview;
      syncWorldUnlocks(draft);
    });
  };

  const handleSetRouteMode = (next: RouteMode) => {
    commitSave((draft) => {
      draft.routeMode = next;
    });
  };

  const handleEquipCosmetic = useCallback(
    (hex: string, title: LocalizedText | null) => {
      commitSave((draft) => {
        draft.activeCosmeticHex = hex;
        draft.activeTitle = title;
      });
      showNotice(
        lang === 'nl'
          ? `Titel geactiveerd: ${title?.nl ?? 'Standaard'}`
          : `Title equipped: ${title?.en ?? 'Default'}`,
      );
    },
    [commitSave, lang, showNotice],
  );

  const handleOpenAdaptive = () => {
    const data = generateAdaptiveExercise(save.keyStats, lang);
    setActivity({ kind: 'adaptive', data });
  };

  const handleOpenDailyBoss = () => {
    const data = generateDailyBossPrompt(save);
    setActivity({ kind: 'dailyBoss', data: { text: data.text, targetKeys: data.focusKeys } });
  };

  const handleCoachAction = (action: CoachAdvice['action']) => {
    if (action.type === 'lesson') {
      setActivity({ kind: 'lesson', lessonId: action.lessonId });
    } else if (action.type === 'adaptive') {
      handleOpenAdaptive();
    } else if (action.type === 'dailyBoss') {
      handleOpenDailyBoss();
    } else if (action.type === 'optional') {
      setActivity({ kind: 'optional', modeId: action.modeId });
    } else {
      setActivity({ kind: 'world', worldId: action.worldId });
    }
  };

  const handleCompleteLesson = useCallback(
    (lessonId: number, result: DrillResult) => {
      const lesson = getLessonById(lessonId);
      commitSave((draft) => {
        touchDailyStreak(draft);
        const existing = draft.lessons[lessonId] ?? {
          completed: false,
          bestAccuracy: 0,
          bestWpm: 0,
          stars: 0,
          attempts: 0,
        };
        existing.attempts += 1;
        existing.bestAccuracy = Math.max(existing.bestAccuracy, result.accuracy);
        existing.bestWpm = Math.max(existing.bestWpm, result.wpm);
        if (result.passed) {
          existing.completed = true;
          existing.stars = Math.max(existing.stars, result.starsEarned);
          draft.dailyGoal.lessonsCompleted += 1;
        }
        draft.dailyGoal.bestAccuracyToday = Math.max(
          draft.dailyGoal.bestAccuracyToday,
          result.accuracy,
        );
        draft.lessons[lessonId] = existing;
        draft.xp += result.xpEarned;
        draft.bestWpm = Math.max(draft.bestWpm, result.wpm);
        draft.maxCombo = Math.max(draft.maxCombo, result.maxCombo);

        draft.recentSessions = [
          {
            timestamp: Date.now(),
            kind: 'lesson' as const,
            label: `${draft.language === 'nl' ? 'Les' : 'Lesson'} ${lesson.id}: ${lesson.title[draft.language]}`,
            accuracy: result.accuracy,
            wpm: result.wpm,
            passed: result.passed,
          },
          ...draft.recentSessions,
        ].slice(0, 20);

        const unlockedWorlds = syncWorldUnlocks(draft);
        const newAch = evaluateAchievements(draft);
        result.newAchievements = newAch;

        if (unlockedWorlds.length > 0) {
          const wCfg = WORLDS.find((w) => w.id === unlockedWorlds[0]);
          if (wCfg) {
            showNotice(
              draft.language === 'nl'
                ? `Nieuwe wereld vrijgespeeld: ${wCfg.title.nl}!`
                : `New world unlocked: ${wCfg.title.en}!`,
            );
          }
        }
      });

      if (result.passed) {
        void recordMatchResult({
          user,
          gameType: 'typequest',
          mode: 'solo',
          difficulty: 'standard',
          opponentName: `Les ${lesson.id} · ${lesson.title.nl}`,
          result: 'win',
          scoreLabel: `${result.accuracy.toFixed(1)}% · ${result.wpm} WPM`,
        }).catch(() => {});
      }
    },
    [commitSave, showNotice, user],
  );

  const handleCompleteAdaptive = useCallback(
    (result: DrillResult) => {
      commitSave((draft) => {
        touchDailyStreak(draft);
        draft.xp += result.xpEarned;
        draft.bestWpm = Math.max(draft.bestWpm, result.wpm);
        draft.maxCombo = Math.max(draft.maxCombo, result.maxCombo);
        draft.dailyGoal.bestAccuracyToday = Math.max(
          draft.dailyGoal.bestAccuracyToday,
          result.accuracy,
        );
        draft.recentSessions = [
          {
            timestamp: Date.now(),
            kind: 'adaptive' as const,
            label: draft.language === 'nl' ? 'Adaptieve training' : 'Adaptive drill',
            accuracy: result.accuracy,
            wpm: result.wpm,
            passed: result.passed,
          },
          ...draft.recentSessions,
        ].slice(0, 20);
        result.newAchievements = evaluateAchievements(draft);
      });
    },
    [commitSave],
  );

  const handleCompleteDailyBoss = useCallback(
    (result: DrillResult) => {
      commitSave((draft) => {
        touchDailyStreak(draft);
        draft.dailyBoss.bestAccuracy = Math.max(draft.dailyBoss.bestAccuracy, result.accuracy);
        if (result.passed) draft.dailyBoss.completed = true;
        draft.dailyGoal.bestAccuracyToday = Math.max(
          draft.dailyGoal.bestAccuracyToday,
          result.accuracy,
        );
        draft.xp += result.xpEarned;
        draft.bestWpm = Math.max(draft.bestWpm, result.wpm);
        draft.maxCombo = Math.max(draft.maxCombo, result.maxCombo);
        draft.recentSessions = [
          {
            timestamp: Date.now(),
            kind: 'bonus' as const,
            label: draft.language === 'nl' ? 'Dagelijkse boss' : 'Daily boss',
            accuracy: result.accuracy,
            wpm: result.wpm,
            passed: result.passed,
          },
          ...draft.recentSessions,
        ].slice(0, 20);
        result.newAchievements = evaluateAchievements(draft);
      });
    },
    [commitSave],
  );

  const handleCompletePrecisionGate = useCallback(
    (gateId: string, passed: boolean, accuracy: number) => {
      if (!passed) return;
      commitSave((draft) => {
        touchDailyStreak(draft);
        if (!draft.precisionGatesCleared.includes(gateId)) {
          draft.precisionGatesCleared.push(gateId);
          draft.xp += 150;
        }
        syncWorldUnlocks(draft);
        draft.recentSessions = [
          {
            timestamp: Date.now(),
            kind: 'bonus' as const,
            label: draft.language === 'nl' ? 'Precisiepoort' : 'Precision Gate',
            accuracy,
            wpm: 0,
            passed: true,
          },
          ...draft.recentSessions,
        ].slice(0, 20);
        evaluateAchievements(draft);
      });
      showNotice(
        lang === 'nl'
          ? 'Precisiepoort geopend! Geheime kamer vrijgespeeld.'
          : 'Precision Gate opened! Secret room unlocked.',
      );
    },
    [commitSave, lang, showNotice],
  );

  const handleFinishWorld = useCallback(
    (
      worldId: WorldId,
      payload: WorldFinishPayload & { circuitIdx?: number; elapsedSec?: number },
    ) => {
      const world = WORLDS.find((w) => w.id === worldId)!;
      commitSave((draft) => {
        touchDailyStreak(draft);
        const wp = draft.worlds[worldId];
        wp.played += 1;
        wp.bestScore = Math.max(wp.bestScore, payload.score);
        if (payload.completed) wp.completed = true;
        if (
          worldId === 'racewereld' &&
          payload.completed &&
          payload.circuitIdx !== undefined &&
          payload.elapsedSec !== undefined &&
          payload.elapsedSec > 0
        ) {
          const prev = draft.ghostRaces[payload.circuitIdx];
          if (!prev || payload.elapsedSec < prev.elapsedSec) {
            draft.ghostRaces[payload.circuitIdx] = {
              wpm: payload.wpm,
              accuracy: payload.accuracy,
              elapsedSec: payload.elapsedSec,
            };
          }
        }
        draft.dailyGoal.minigamesPlayed += 1;
        draft.dailyGoal.bestAccuracyToday = Math.max(
          draft.dailyGoal.bestAccuracyToday,
          payload.accuracy,
        );
        draft.xp += payload.completed ? 120 : 35;
        draft.bestWpm = Math.max(draft.bestWpm, payload.wpm);
        draft.maxCombo = Math.max(draft.maxCombo, payload.maxCombo);
        markWeeklyProgress(draft, worldId);
        syncWorldUnlocks(draft);
        draft.recentSessions = [
          {
            timestamp: Date.now(),
            kind: 'world' as const,
            label: `${world.title[draft.language]} · ${world.gameTitle[draft.language]}`,
            accuracy: payload.accuracy,
            wpm: payload.wpm,
            score: payload.score,
            passed: payload.completed,
          },
          ...draft.recentSessions,
        ].slice(0, 20);
        evaluateAchievements(draft);
      });

      if (payload.score > 0) {
        void recordMatchResult({
          user,
          gameType: 'typequest',
          mode: 'solo',
          difficulty: 'challenge',
          opponentName: `${world.title.nl} · ${world.gameTitle.nl}`,
          result: payload.completed ? 'win' : 'loss',
          scoreLabel: `${payload.score.toLocaleString()} pts · ${payload.accuracy}% · ${payload.wpm} WPM`,
        }).catch(() => {});
      }
    },
    [commitSave, user],
  );

  const handleFinishOptional = useCallback(
    (
      modeId: OptionalModeId,
      payload: WorldFinishPayload & { ghostTypist?: boolean; gear?: ForgedGear },
    ) => {
      const cfg = OPTIONAL_MODES.find((m) => m.id === modeId)!;
      commitSave((draft) => {
        touchDailyStreak(draft);
        recordOptionalModeResult(
          draft,
          modeId,
          payload.score,
          payload.accuracy,
          payload.wpm,
          payload.maxCombo,
          payload.completed,
        );
        if (payload.ghostTypist) {
          draft.ghostTypistEarned = true;
        }
        if (payload.gear) {
          draft.forgedGear = [payload.gear, ...draft.forgedGear].slice(0, 12);
        }
        draft.xp += payload.completed ? 110 : 35;
        syncWorldUnlocks(draft);
        draft.recentSessions = [
          {
            timestamp: Date.now(),
            kind: 'bonus' as const,
            label: cfg.title[draft.language],
            accuracy: payload.accuracy,
            wpm: payload.wpm,
            score: payload.score,
            passed: payload.completed,
          },
          ...draft.recentSessions,
        ].slice(0, 20);
        evaluateAchievements(draft);
      });

      if (payload.ghostTypist) {
        showNotice(
          lang === 'nl'
            ? 'Badge vrijgespeeld: Ghost Typist!'
            : 'Badge unlocked: Ghost Typist!',
        );
      } else if (payload.gear) {
        showNotice(
          lang === 'nl'
            ? `Gesmeed: ${payload.gear.name.nl} (${payload.gear.quality})`
            : `Forged: ${payload.gear.name.en} (${payload.gear.quality})`,
        );
      }

      if (payload.score > 0) {
        void recordMatchResult({
          user,
          gameType: 'typequest',
          mode: 'solo',
          difficulty: 'challenge',
          opponentName: cfg.title.nl,
          result: payload.completed ? 'win' : 'loss',
          scoreLabel: `${payload.score.toLocaleString()} pts · ${payload.accuracy}% · ${payload.wpm} WPM`,
        }).catch(() => {});
      }
    },
    [commitSave, lang, showNotice, user],
  );

  const isLessonUnlocked = (lessonId: number) => {
    if (lessonId === 1) return true;
    return Boolean(save.lessons[lessonId - 1]?.completed);
  };

  return (
    <div className="min-h-full h-full w-full bg-[#0B1117] text-slate-100 overflow-y-auto">
      {/* Clean 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-[#0B1117]/95 border-b border-[#1D2836]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          {/* Zone 1: Back + Wordmark */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              Classicers
            </button>
            <span className="text-slate-700" aria-hidden="true">/</span>
            <span className="text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0">
              Type<span className="text-emerald-400">Quest</span>
            </span>
          </div>

          {/* Zone 2: Single-line Nav Tabs */}
          <nav className="flex items-center gap-1 sm:gap-5 text-xs sm:text-sm font-medium">
            {([
              { id: 'path', label: lang === 'nl' ? 'Lessen' : 'Lessons' },
              { id: 'worlds', label: lang === 'nl' ? 'Werelden' : 'Worlds' },
              { id: 'coach', label: lang === 'nl' ? 'Coach' : 'Coach' },
            ] as const).map((item) => {
              const active = activity.kind === 'none' && tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActivity({ kind: 'none' });
                    setTab(item.id);
                  }}
                  className={`px-2 py-1 border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-emerald-400 text-white'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Language + Sound + XP */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div className="inline-flex items-center bg-[#131B24] border border-[#233040] rounded-lg p-0.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => handleSetLang('nl')}
                className={`px-2 py-0.5 rounded cursor-pointer ${
                  lang === 'nl' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                NL
              </button>
              <button
                type="button"
                onClick={() => handleSetLang('en')}
                className={`px-2 py-0.5 rounded cursor-pointer ${
                  lang === 'en' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                EN
              </button>
            </div>

            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={save.muted ? 'Unmute sound' : 'Mute sound'}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#131B24] cursor-pointer"
            >
              {save.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <div className="hidden sm:flex items-center gap-2 text-xs font-mono tabular-nums text-slate-200">
              <span>Lvl {levelInfo.level}</span>
              <span className="text-slate-600">·</span>
              <span className="inline-flex items-center gap-1 text-amber-300">
                <Flame className="w-3.5 h-3.5" />
                {save.streakDays}
              </span>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 pb-14 space-y-6">
        {notice && (
          <div className="rounded-lg bg-emerald-500/15 border border-emerald-400/50 px-4 py-2.5 text-sm font-medium text-emerald-200">
            {notice}
          </div>
        )}

        {/* Active Lesson / Adaptive Drill / Daily Boss / Precision Gate */}
        {activity.kind === 'lesson' && (
          <TypingSession
            mode="lesson"
            lesson={getLessonById(activity.lessonId)}
            routeMode={save.routeMode}
            lang={lang}
            keyboardVisibility={save.keyboardVisibility}
            onChangeKeyboardVisibility={handleSetKeyboardVisibility}
            onKeyAttempt={handleKeyAttempt}
            onComplete={(res) => handleCompleteLesson(activity.lessonId, res)}
            onBack={() => setActivity({ kind: 'none' })}
            hasNextLesson={activity.lessonId < LESSONS.length}
            onNextLesson={() =>
              setActivity({ kind: 'lesson', lessonId: activity.lessonId + 1 })
            }
          />
        )}

        {activity.kind === 'adaptive' && (
          <TypingSession
            mode="adaptive"
            adaptiveData={activity.data}
            lang={lang}
            keyboardVisibility={save.keyboardVisibility}
            onChangeKeyboardVisibility={handleSetKeyboardVisibility}
            onKeyAttempt={handleKeyAttempt}
            onComplete={handleCompleteAdaptive}
            onBack={() => setActivity({ kind: 'none' })}
          />
        )}

        {activity.kind === 'dailyBoss' && (
          <TypingSession
            mode="dailyBoss"
            adaptiveData={activity.data}
            lang={lang}
            keyboardVisibility={save.keyboardVisibility}
            onChangeKeyboardVisibility={handleSetKeyboardVisibility}
            onKeyAttempt={handleKeyAttempt}
            onComplete={handleCompleteDailyBoss}
            onBack={() => setActivity({ kind: 'none' })}
          />
        )}

        {activity.kind === 'precisionGate' && (
          <PrecisionGateGame
            save={save}
            lang={lang}
            gateId={activity.gateId}
            onKeyAttempt={handleKeyAttempt}
            onComplete={(passed, acc) => handleCompletePrecisionGate(activity.gateId, passed, acc)}
            onBack={() => setActivity({ kind: 'none' })}
          />
        )}

        {/* Active World Game */}
        {activity.kind === 'world' && activity.worldId === 'letterland' && (
          <LetterRainGame
            save={save}
            lang={lang}
            onKeyAttempt={handleKeyAttempt}
            onFinish={(p) => handleFinishWorld('letterland', p)}
            onBack={() => {
              setActivity({ kind: 'none' });
              setTab('worlds');
            }}
          />
        )}
        {activity.kind === 'world' && activity.worldId === 'woordenbos' && (
          <WordForestGame
            save={save}
            lang={lang}
            onKeyAttempt={handleKeyAttempt}
            onFinish={(p) => handleFinishWorld('woordenbos', p)}
            onBack={() => {
              setActivity({ kind: 'none' });
              setTab('worlds');
            }}
          />
        )}
        {activity.kind === 'world' && activity.worldId === 'ruimtemissie' && (
          <SpaceTypersGame
            save={save}
            lang={lang}
            onKeyAttempt={handleKeyAttempt}
            onFinish={(p) => handleFinishWorld('ruimtemissie', p)}
            onBack={() => {
              setActivity({ kind: 'none' });
              setTab('worlds');
            }}
          />
        )}
        {activity.kind === 'world' && activity.worldId === 'pirateneiland' && (
          <PirateTreasureGame
            save={save}
            lang={lang}
            onKeyAttempt={handleKeyAttempt}
            onFinish={(p) => handleFinishWorld('pirateneiland', p)}
            onBack={() => {
              setActivity({ kind: 'none' });
              setTab('worlds');
            }}
          />
        )}
        {activity.kind === 'world' && activity.worldId === 'racewereld' && (
          <TypeRacerGame
            save={save}
            lang={lang}
            onKeyAttempt={handleKeyAttempt}
            onFinish={(p) => handleFinishWorld('racewereld', p)}
            onBack={() => {
              setActivity({ kind: 'none' });
              setTab('worlds');
            }}
          />
        )}
        {activity.kind === 'world' && activity.worldId === 'drakenkasteel' && (
          <DragonCastleGame
            save={save}
            lang={lang}
            onKeyAttempt={handleKeyAttempt}
            onFinish={(p) => handleFinishWorld('drakenkasteel', p)}
            onBack={() => {
              setActivity({ kind: 'none' });
              setTab('worlds');
            }}
          />
        )}

        {/* Active Optional Bonus Mode */}
        {activity.kind === 'optional' && activity.modeId === 'glitchlab' && (
          <GlitchLabGame
            save={save}
            lang={lang}
            onKeyAttempt={handleKeyAttempt}
            onFinish={(p) => handleFinishOptional('glitchlab', p)}
            onBack={() => {
              setActivity({ kind: 'none' });
              setTab('worlds');
            }}
          />
        )}
        {activity.kind === 'optional' && activity.modeId === 'ritmerun' && (
          <RitmeRunGame
            save={save}
            lang={lang}
            onKeyAttempt={handleKeyAttempt}
            onFinish={(p) => handleFinishOptional('ritmerun', p)}
            onBack={() => {
              setActivity({ kind: 'none' });
              setTab('worlds');
            }}
          />
        )}
        {activity.kind === 'optional' && activity.modeId === 'schaduwmissie' && (
          <ShadowMissionGame
            save={save}
            lang={lang}
            onKeyAttempt={handleKeyAttempt}
            onFinish={(p) => handleFinishOptional('schaduwmissie', p)}
            onBack={() => {
              setActivity({ kind: 'none' });
              setTab('worlds');
            }}
          />
        )}
        {activity.kind === 'optional' && activity.modeId === 'comboforge' && (
          <ComboForgeGame
            save={save}
            lang={lang}
            onKeyAttempt={handleKeyAttempt}
            onFinish={(p) => handleFinishOptional('comboforge', p)}
            onBack={() => {
              setActivity({ kind: 'none' });
              setTab('worlds');
            }}
          />
        )}
        {activity.kind === 'optional' && activity.modeId === 'duodefense' && (
          <DuoDefenseGame
            save={save}
            lang={lang}
            onKeyAttempt={handleKeyAttempt}
            onFinish={(p) => handleFinishOptional('duodefense', p)}
            onBack={() => {
              setActivity({ kind: 'none' });
              setTab('worlds');
            }}
          />
        )}
        {activity.kind === 'optional' && activity.modeId === 'typedetective' && (
          <TypeDetectiveGame
            save={save}
            lang={lang}
            onKeyAttempt={handleKeyAttempt}
            onFinish={(p) => handleFinishOptional('typedetective', p)}
            onBack={() => {
              setActivity({ kind: 'none' });
              setTab('worlds');
            }}
          />
        )}

        {/* MAIN HUB VIEWS */}
        {activity.kind === 'none' && tab === 'path' && (
          <div className="space-y-6">
            {/* Hero / Coach CTA */}
            <section className="rounded-xl border border-[#233040] bg-[#131B24] p-5 sm:p-7 space-y-5">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                <div className="space-y-2 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <span>
                      {lang === 'nl'
                        ? `${completedLessonsCount}/30 lessen voltooid · Doel: ≥ 95% nauwkeurigheid · Dagreeks: ${save.streakDays} dagen`
                        : `${completedLessonsCount}/30 lessons cleared · Target: ≥ 95% accuracy · Streak: ${save.streakDays} days`}
                    </span>
                    {save.activeTitle && (
                      <span
                        className="font-semibold"
                        style={{ color: save.activeCosmeticHex }}
                      >
                        · {save.activeTitle[lang]}
                      </span>
                    )}
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white [text-wrap:balance]">
                    {coach.headline}
                  </h1>
                  <p className="text-sm text-slate-300 leading-relaxed">{coach.detail}</p>
                </div>
                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCoachAction(coach.action)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-4 h-4 fill-slate-950" />
                    {coach.actionLabel}
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenDailyBoss}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-rose-500/20 border border-rose-400/40 hover:bg-rose-500/30 text-rose-200 font-medium text-sm cursor-pointer whitespace-nowrap"
                  >
                    <Swords className="w-4 h-4" />
                    {lang === 'nl' ? 'Dagelijkse boss' : 'Daily boss'}
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenAdaptive}
                    className="px-4 py-2.5 rounded-lg bg-[#1A2532] hover:bg-[#233142] text-slate-100 font-medium text-sm cursor-pointer whitespace-nowrap"
                  >
                    {lang === 'nl' ? 'Adaptieve training' : 'Adaptive drill'}
                  </button>
                </div>
              </div>

              {/* Route Choice toggle */}
              <div className="pt-4 border-t border-white/5 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-slate-400">
                  {lang === 'nl'
                    ? 'Routekeuze voor lessen: rustiger precisietempo of extra tempouitdaging.'
                    : 'Lesson route choice: calmer precision pacing or extra tempo challenge.'}
                </div>
                <div className="inline-flex items-center bg-[#0B1117] border border-[#233040] rounded-lg p-1 text-xs font-medium">
                  <button
                    type="button"
                    onClick={() => handleSetRouteMode('precision')}
                    className={`px-3 py-1 rounded-md cursor-pointer transition-colors ${
                      save.routeMode === 'precision'
                        ? 'bg-emerald-500 text-slate-950 font-semibold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {lang === 'nl' ? 'Precisieroute' : 'Precision route'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetRouteMode('tempo')}
                    className={`px-3 py-1 rounded-md cursor-pointer transition-colors ${
                      save.routeMode === 'tempo'
                        ? 'bg-amber-400 text-slate-950 font-semibold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {lang === 'nl' ? 'Temporoute' : 'Tempo route'}
                  </button>
                </div>
              </div>
            </section>

            {/* All 30 lessons grouped by unit */}
            <div className="space-y-6">
              {lessonUnits.map(([unitName, unitLessons]) => {
                const maxLessonId = unitLessons[unitLessons.length - 1].id;
                const minLessonId = unitLessons[0].id;
                const unitOptionalModes = OPTIONAL_MODES.filter(
                  (m) => m.afterLessonId >= minLessonId && m.afterLessonId <= maxLessonId,
                );
                const showPrecisionGate = minLessonId <= 12 && maxLessonId >= 12;

                return (
                  <section key={unitName} className="space-y-3">
                    <div className="flex items-baseline justify-between border-b border-[#1E2A38] pb-2">
                      <h2 className="text-base font-semibold text-white">{unitName}</h2>
                      <span className="text-xs font-mono text-slate-400 tabular-nums">
                        {lang === 'nl' ? 'Lessen' : 'Lessons'} {minLessonId}–{maxLessonId}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      {unitLessons.map((lesson) => {
                        const progress = save.lessons[lesson.id];
                        const unlocked = isLessonUnlocked(lesson.id);
                        const completed = Boolean(progress?.completed);

                        return (
                          <button
                            key={lesson.id}
                            type="button"
                            disabled={!unlocked}
                            onClick={() => setActivity({ kind: 'lesson', lessonId: lesson.id })}
                            className={`text-left rounded-xl border p-4 transition-colors flex flex-col justify-between gap-3 ${
                              !unlocked
                                ? 'bg-[#0E151D] border-[#1B2531] opacity-55 cursor-not-allowed'
                                : completed
                                  ? 'bg-[#0F1E1A] border-emerald-500/40 hover:border-emerald-400 cursor-pointer'
                                  : 'bg-[#131B24] border-[#263547] hover:border-emerald-400 cursor-pointer'
                            }`}
                          >
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="font-mono text-slate-400">
                                  {lang === 'nl' ? 'Les' : 'Lesson'} {lesson.id}
                                </span>
                                {unlocked ? (
                                  <div className="flex items-center gap-0.5">
                                    {[1, 2, 3].map((n) => (
                                      <Star
                                        key={n}
                                        className={`w-3.5 h-3.5 ${
                                          (progress?.stars ?? 0) >= n
                                            ? 'text-amber-400 fill-amber-400'
                                            : 'text-slate-700'
                                        }`}
                                      />
                                    ))}
                                  </div>
                                ) : (
                                  <Lock className="w-3.5 h-3.5 text-slate-500" />
                                )}
                              </div>
                              <div className="font-semibold text-sm text-white">
                                {lesson.title[lang]}
                              </div>
                              <p className="text-xs text-slate-400 line-clamp-2">
                                {lesson.description[lang]}
                              </p>
                            </div>

                            <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 tabular-nums pt-2 border-t border-white/5">
                              <span>
                                {progress
                                  ? `${progress.bestAccuracy.toFixed(0)}% · ${progress.bestWpm} WPM`
                                  : `≥ ${lesson.targetAccuracy}% · ${lesson.targetWpm} WPM`}
                              </span>
                              {lesson.unlocksWorld && (
                                <span className="text-amber-300 font-sans font-medium">
                                  {lang === 'nl' ? 'Opent wereld' : 'Unlocks world'}
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {/* Optional bonus missions & Precision Gate tied to this lesson stage */}
                    {(unitOptionalModes.length > 0 || showPrecisionGate) && (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
                        {unitOptionalModes.map((mode) => {
                          const mp = save.optionalModes[mode.id];
                          return (
                            <button
                              key={mode.id}
                              type="button"
                              onClick={() => setActivity({ kind: 'optional', modeId: mode.id })}
                              className="text-left rounded-xl border border-[#233040] hover:border-slate-400 bg-[#101722] p-3.5 flex items-center justify-between gap-3 cursor-pointer transition-colors"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 text-[11px] font-medium" style={{ color: mode.accentHex }}>
                                  <Sparkles className="w-3 h-3 shrink-0" />
                                  <span>{lang === 'nl' ? 'Optionele bonus' : 'Optional bonus'}</span>
                                </div>
                                <div className="text-sm font-semibold text-white truncate mt-0.5">
                                  {mode.title[lang]}
                                </div>
                                <div className="text-[11px] text-slate-400 truncate">
                                  {mode.subtitle[lang]}
                                </div>
                              </div>
                              <span className="text-xs font-mono text-slate-300 shrink-0">
                                {mp?.completed ? '✓' : '→'}
                              </span>
                            </button>
                          );
                        })}

                        {showPrecisionGate && (
                          <button
                            type="button"
                            onClick={() => setActivity({ kind: 'precisionGate', gateId: 'gate_12' })}
                            className="text-left rounded-xl border border-amber-500/40 hover:border-amber-400 bg-[#1B1710] p-3.5 flex items-center justify-between gap-3 cursor-pointer transition-colors"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 text-[11px] font-medium text-amber-300">
                                <KeyRound className="w-3 h-3 shrink-0" />
                                <span>{lang === 'nl' ? 'Geheime route' : 'Secret route'}</span>
                              </div>
                              <div className="text-sm font-semibold text-white truncate mt-0.5">
                                {lang === 'nl' ? 'Precisiepoort' : 'Precision Gate'}
                              </div>
                              <div className="text-[11px] text-slate-400 truncate">
                                {lang === 'nl' ? 'Zonder tijdslimiet · 100% foutloos' : 'Untimed · 100% flawless'}
                              </div>
                            </div>
                            <span className="text-xs font-mono text-amber-300 shrink-0">
                              {save.precisionGatesCleared.includes('gate_12') ? '✓' : '→'}
                            </span>
                          </button>
                        )}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          </div>
        )}

        {activity.kind === 'none' && tab === 'worlds' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h1 className="text-2xl font-bold text-white">
                  {lang === 'nl' ? 'De zes spelwerelden' : 'The Six Game Worlds'}
                </h1>
                <p className="text-sm text-slate-400 mt-1">
                  {lang === 'nl'
                    ? 'Speel nieuwe werelden vrij via het lestracé om je snelheid en reflexen te testen.'
                    : 'Unlock new worlds through the lesson path to put your reflexes under pressure.'}
                </p>
              </div>

              <button
                type="button"
                onClick={handleTogglePreviewUnlock}
                className="px-3.5 py-2 rounded-lg bg-[#131B24] border border-[#233040] text-xs font-medium text-slate-300 hover:text-white cursor-pointer whitespace-nowrap"
              >
                {save.unlockedAllWorldsPreview
                  ? lang === 'nl'
                    ? 'Vergrendeling herstellen'
                    : 'Restore progression locks'
                  : lang === 'nl'
                    ? 'Alle werelden testen'
                    : 'Try all worlds'}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {WORLDS.map((w) => {
                const wp = save.worlds[w.id];
                const unlocked = wp?.unlocked || save.unlockedAllWorldsPreview;
                return (
                  <div
                    key={w.id}
                    className={`rounded-xl border p-5 flex flex-col justify-between gap-4 ${
                      unlocked
                        ? 'bg-[#131B24] border-[#263547]'
                        : 'bg-[#0E151D] border-[#1B2531] opacity-70'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono text-slate-400">
                          {lang === 'nl' ? `Wereld ${w.order}` : `World ${w.order}`} · {w.skill[lang]}
                        </span>
                        {!unlocked && <Lock className="w-3.5 h-3.5 text-slate-500" />}
                      </div>

                      <h2 className="text-xl font-semibold text-white">
                        {w.title[lang]}
                      </h2>
                      <div className="text-xs font-medium" style={{ color: w.accentHex }}>
                        {w.gameTitle[lang]}
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        {w.description[lang]}
                      </p>
                    </div>

                    <div className="space-y-3 pt-2 border-t border-white/5">
                      <div className="flex items-center justify-between text-xs font-mono text-slate-400 tabular-nums">
                        <span>
                          {wp?.bestScore > 0
                            ? `${lang === 'nl' ? 'Record' : 'Best'}: ${wp.bestScore.toLocaleString()} pts`
                            : wp?.completed
                              ? lang === 'nl' ? 'Voltooid' : 'Cleared'
                              : lang === 'nl' ? 'Nog niet gespeeld' : 'Not played yet'}
                        </span>
                        {!unlocked && (
                          <span className="font-sans">
                            {lang === 'nl' ? `Na les ${w.unlockLessonId}` : `After lesson ${w.unlockLessonId}`}
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={!unlocked}
                        onClick={() => setActivity({ kind: 'world', worldId: w.id })}
                        className={`w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-semibold transition-colors ${
                          unlocked
                            ? 'text-slate-950 hover:brightness-110 cursor-pointer'
                            : 'bg-[#17212E] text-slate-500 cursor-not-allowed'
                        }`}
                        style={unlocked ? { backgroundColor: w.accentHex } : undefined}
                      >
                        <Gamepad2 className="w-4 h-4" />
                        {unlocked
                          ? lang === 'nl' ? 'Speel wereld' : 'Play world'
                          : lang === 'nl' ? `Vrijspeel bij les ${w.unlockLessonId}` : `Unlocks at lesson ${w.unlockLessonId}`}
                      </button>

                      {OPTIONAL_MODES.filter((m) => m.parentWorld === w.id).map((side) => (
                        <button
                          key={side.id}
                          type="button"
                          onClick={() => setActivity({ kind: 'optional', modeId: side.id })}
                          className="w-full py-2 px-3 rounded-lg bg-[#0D131B] border border-[#233040] hover:border-slate-400 text-xs font-medium text-slate-200 flex items-center justify-between gap-2 cursor-pointer transition-colors"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <Sparkles className="w-3.5 h-3.5" style={{ color: side.accentHex }} />
                            {side.title[lang]}
                          </span>
                          <span className="text-slate-400">{lang === 'nl' ? 'Bonus →' : 'Bonus →'}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* All 6 Optional Bonus Missions & Side Quests */}
            <div className="pt-4 space-y-4">
              <div>
                <h2 className="text-xl font-bold text-white">
                  {lang === 'nl' ? 'Optionele bonusmissies & zij-opdrachten' : 'Optional bonus missions & side quests'}
                </h2>
                <p className="text-sm text-slate-400 mt-1">
                  {lang === 'nl'
                    ? 'Zes extra spelmodi die je elk moment kunt spelen voor variatie, nauwkeurigheid en cosmetische beloningen.'
                    : 'Six extra game modes playable anytime for variety, accuracy, and cosmetic rewards.'}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {OPTIONAL_MODES.map((m) => {
                  const mp = save.optionalModes[m.id];
                  return (
                    <div
                      key={m.id}
                      className="rounded-xl border border-[#263547] bg-[#131B24] p-5 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono text-slate-400">{m.goal[lang]}</span>
                          {mp?.completed && (
                            <span className="text-emerald-400 font-semibold">
                              {lang === 'nl' ? 'Voltooid' : 'Cleared'}
                            </span>
                          )}
                        </div>
                        <h3 className="text-lg font-semibold text-white">{m.title[lang]}</h3>
                        <div className="text-xs font-medium" style={{ color: m.accentHex }}>
                          {m.subtitle[lang]}
                        </div>
                        <p className="text-xs text-slate-400 leading-relaxed">{m.description[lang]}</p>
                      </div>

                      <div className="space-y-2 pt-2 border-t border-white/5">
                        <div className="flex items-center justify-between text-xs font-mono text-slate-400 tabular-nums">
                          <span>
                            {mp?.bestScore > 0
                              ? `${lang === 'nl' ? 'Record' : 'Best'}: ${mp.bestScore.toLocaleString()} pts`
                              : lang === 'nl' ? 'Nog niet gespeeld' : 'Not played yet'}
                          </span>
                          <span>{lang === 'nl' ? `Vanaf les ${m.afterLessonId}` : `Tip: L${m.afterLessonId}`}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActivity({ kind: 'optional', modeId: m.id })}
                          className="w-full py-2.5 rounded-lg text-sm font-semibold text-slate-950 hover:brightness-110 cursor-pointer transition-colors"
                          style={{ backgroundColor: m.accentHex }}
                        >
                          {lang === 'nl' ? `Start ${m.title.nl}` : `Play ${m.title.en}`}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {activity.kind === 'none' && tab === 'coach' && (
          <CoachDashboard
            save={save}
            onAction={handleCoachAction}
            onEquipCosmetic={handleEquipCosmetic}
          />
        )}
      </main>
    </div>
  );
}
