import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BarChart3,
  BookOpen,
  Calendar,
  CheckCircle2,
  Eraser,
  Flame,
  HelpCircle,
  Lightbulb,
  Moon,
  Pause,
  Pencil,
  Play,
  Redo2,
  RotateCcw,
  Settings,
  Sun,
  Trophy,
  Undo2,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { useI18n } from '../../i18n/LanguageContext';
import { generateDailySukoPuzzle, generateSukoPuzzle } from './generator';
import { requestProgressiveHint } from './hints';
import { getTodayDateString } from './rng';
import { calculateSukoScore, evaluateNewAchievements } from './scoring';
import { validateBoard } from './solver';
import {
  isDailyCompleted,
  loadSukoSession,
  loadSukoSettings,
  loadSukoStats,
  recordDailyCompletion,
  saveSukoSession,
  saveSukoSettings,
  saveSukoStats,
} from './storage';
import {
  CIRCLE_DEFINITIONS,
  DIFFICULTY_CONFIG,
  DIFFICULTY_ORDER,
  REGION_META,
  STORAGE_SCHEMA_VERSION,
  SUKO_ACHIEVEMENTS,
  type SukoDifficulty,
  type SukoGameMode,
  type SukoHint,
  type SukoPuzzle,
  type SukoSession,
  type SukoSettings,
  type SukoStateName,
  type SukoStats,
} from './types';
import { fetchLeaderboard, recordMatchResult } from '../../lib/firestoreService';
import type { PlayerStats } from '../../types/game';

interface SukoGameProps {
  user: User;
  onBack: () => void;
}

type ModalPanel = null | 'daily' | 'stats' | 'settings' | 'howtoplay';

function formatTimer(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function SukoGame({ user, onBack }: SukoGameProps) {
  const { t } = useI18n();
  const [settings, setSettings] = useState<SukoSettings>(() => loadSukoSettings());
  const [stats, setStats] = useState<SukoStats>(() => loadSukoStats());
  const [session, setSession] = useState<SukoSession | null>(() => loadSukoSession());
  const [view, setView] = useState<SukoStateName>(() => {
    const saved = loadSukoSession();
    return saved && saved.status !== 'COMPLETED' ? 'MAIN_MENU' : 'MAIN_MENU';
  });

  const [selectedDiff, setSelectedDiff] = useState<SukoDifficulty>('EASY');
  const [selectedMode, setSelectedMode] = useState<SukoGameMode>('CHALLENGE');
  const [activeHint, setActiveHint] = useState<SukoHint | null>(null);
  const [focusedConstraint, setFocusedConstraint] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [newAchievements, setNewAchievements] = useState<string[]>([]);
  const [modal, setModal] = useState<ModalPanel>(null);
  const [cloudLeaders, setCloudLeaders] = useState<PlayerStats[]>([]);
  const seenPuzzleIdsRef = useRef<Set<string>>(new Set());

  const today = useMemo(() => getTodayDateString(), []);

  // Load synced Tablehouse Suko leaderboard
  useEffect(() => {
    fetchLeaderboard()
      .then((rows) => {
        setCloudLeaders(
          [...rows]
            .filter((r) => (r.sukoBest ?? 0) > 0)
            .sort((a, b) => (b.sukoBest ?? 0) - (a.sukoBest ?? 0))
            .slice(0, 10),
        );
      })
      .catch(() => {});
  }, []);

  // Persist settings
  useEffect(() => {
    saveSukoSettings(settings);
  }, [settings]);

  // Persist session & stats
  useEffect(() => {
    saveSukoSession(session);
  }, [session]);

  useEffect(() => {
    saveSukoStats(stats);
  }, [stats]);

  // Timer tick when actively playing
  useEffect(() => {
    if (!session || !settings.timerEnabled) return;
    if (view !== 'PLAYING' && view !== 'HINT_ACTIVE') return;
    const id = window.setInterval(() => {
      setSession((prev) =>
        prev && (prev.status === 'PLAYING' || prev.status === 'HINT_ACTIVE')
          ? { ...prev, elapsedSeconds: prev.elapsedSeconds + 1 }
          : prev,
      );
    }, 1000);
    return () => window.clearInterval(id);
  }, [view, settings.timerEnabled, session?.puzzle.id]);

  // Auto-pause on tab hidden
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden && (view === 'PLAYING' || view === 'HINT_ACTIVE')) {
        setView('PAUSED');
        setSession((prev) => (prev ? { ...prev, status: 'PAUSED' } : prev));
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [view]);

  // Validation analysis of active board
  const validation = useMemo(() => {
    if (!session) return null;
    return validateBoard(session.puzzle, session.entries);
  }, [session]);

  // Highlighted cells from focused circle/region or active hint
  const highlightedCells = useMemo(() => {
    const set = new Set<number>();
    if (!session) return set;
    if (activeHint) {
      activeHint.targetCells.forEach((c) => set.add(c));
    }
    if (focusedConstraint) {
      if (focusedConstraint.startsWith('circle-')) {
        const pos = focusedConstraint.replace('circle-', '');
        const def = CIRCLE_DEFINITIONS.find((d) => d.id === pos);
        def?.cells.forEach((c) => set.add(c));
      } else if (focusedConstraint.startsWith('region-')) {
        const regId = Number(focusedConstraint.replace('region-', ''));
        const reg = session.puzzle.regions.find((r) => r.id === regId);
        reg?.cells.forEach((c) => set.add(c));
      }
    }
    return set;
  }, [activeHint, focusedConstraint, session]);

  function startPuzzle(puzzle: SukoPuzzle, mode: SukoGameMode) {
    const cfg = DIFFICULTY_CONFIG[puzzle.difficulty];
    const nextSession: SukoSession = {
      schemaVersion: STORAGE_SCHEMA_VERSION,
      puzzle,
      mode,
      status: 'READY',
      entries: [...puzzle.givens],
      notes: Array.from({ length: 9 }, () => []),
      hintRevealedCells: [],
      elapsedSeconds: 0,
      hintsUsed: 0,
      hintsRemaining:
        mode === 'CASUAL' || !Number.isFinite(cfg.hintLimit) ? -1 : cfg.hintLimit,
      hintPenaltyTotal: 0,
      mistakes: 0,
      mistakeLimit:
        mode === 'CASUAL' || !Number.isFinite(cfg.defaultMistakeLimit)
          ? -1
          : cfg.defaultMistakeLimit,
      selectedCell: puzzle.givens.findIndex((v) => v === null),
      notesEnabled: false,
      undoStack: [],
      redoStack: [],
      activeHintLevel: 0,
      activeHintTargetKey: '',
    };
    setSession(nextSession);
    setActiveHint(null);
    setFocusedConstraint(null);
    setNewAchievements([]);
    setStatusNotice(null);
    setView('READY');
  }

  function launchNewGame(difficulty: SukoDifficulty, mode: SukoGameMode, isDaily = false) {
    setView('GENERATING');
    setModal(null);
    window.setTimeout(() => {
      try {
        const puzzle = isDaily
          ? generateDailySukoPuzzle(today, difficulty)
          : generateSukoPuzzle({
              difficulty,
              excludeIds: seenPuzzleIdsRef.current,
            });
        seenPuzzleIdsRef.current.add(puzzle.id);
        startPuzzle(puzzle, isDaily ? 'DAILY' : mode);
      } catch {
        setView('ERROR');
      }
    }, 30);
  }

  function finalizeWin(completedSession: SukoSession) {
    const breakdown = calculateSukoScore({
      difficulty: completedSession.puzzle.difficulty,
      elapsedSeconds: completedSession.elapsedSeconds,
      hintsUsed: completedSession.hintsUsed,
      hintPenaltyTotal: completedSession.hintPenaltyTotal,
      mistakes: completedSession.mistakes,
      timerEnabled: settings.timerEnabled,
    });

    const finished: SukoSession = {
      ...completedSession,
      status: 'COMPLETED',
      completedAt: new Date().toISOString(),
      finalScoreBreakdown: breakdown,
    };
    setSession(finished);
    setActiveHint(null);
    setView('COMPLETED');

    const prevBestTime = stats.bestTimeByDifficulty[completedSession.puzzle.difficulty];
    let updatedStats: SukoStats = {
      ...stats,
      totalCompleted: stats.totalCompleted + 1,
      byDifficulty: {
        ...stats.byDifficulty,
        [completedSession.puzzle.difficulty]:
          (stats.byDifficulty[completedSession.puzzle.difficulty] ?? 0) + 1,
      },
      totalTimeSeconds: stats.totalTimeSeconds + completedSession.elapsedSeconds,
      bestTimeSeconds:
        stats.bestTimeSeconds === null
          ? completedSession.elapsedSeconds
          : Math.min(stats.bestTimeSeconds, completedSession.elapsedSeconds),
      bestTimeByDifficulty: {
        ...stats.bestTimeByDifficulty,
        [completedSession.puzzle.difficulty]:
          prevBestTime === undefined
            ? completedSession.elapsedSeconds
            : Math.min(prevBestTime, completedSession.elapsedSeconds),
      },
      totalHintsUsed: stats.totalHintsUsed + completedSession.hintsUsed,
      totalMistakes: stats.totalMistakes + completedSession.mistakes,
      perfectCompletions:
        stats.perfectCompletions + (completedSession.mistakes === 0 ? 1 : 0),
      noHintCompletions:
        stats.noHintCompletions + (completedSession.hintsUsed === 0 ? 1 : 0),
      highestScore: Math.max(stats.highestScore, breakdown.finalScore),
    };

    if (completedSession.mode === 'DAILY' && completedSession.puzzle.dailyDate) {
      const dailyRes = recordDailyCompletion(updatedStats, {
        date: completedSession.puzzle.dailyDate,
        difficulty: completedSession.puzzle.difficulty,
        score: breakdown.finalScore,
        elapsedSeconds: completedSession.elapsedSeconds,
        hintsUsed: completedSession.hintsUsed,
        mistakes: completedSession.mistakes,
        completedAt: new Date().toISOString(),
      });
      updatedStats = dailyRes.stats;
    }

    const earned = evaluateNewAchievements({
      stats: updatedStats,
      difficulty: completedSession.puzzle.difficulty,
      elapsedSeconds: completedSession.elapsedSeconds,
      hintsUsed: completedSession.hintsUsed,
      mistakes: completedSession.mistakes,
    });
    if (earned.length > 0) {
      updatedStats = {
        ...updatedStats,
        unlockedAchievements: [...updatedStats.unlockedAchievements, ...earned],
      };
      setNewAchievements(earned);
    }

    setStats(updatedStats);

    void recordMatchResult({
      user,
      gameType: 'suko',
      mode: 'solo',
      difficulty: DIFFICULTY_CONFIG[completedSession.puzzle.difficulty].label,
      opponentName: completedSession.mode === 'DAILY' ? 'Daily Suko' : 'Suko Puzzle',
      result: 'win',
      scoreLabel: `${breakdown.finalScore.toLocaleString()} pts · ${formatTimer(completedSession.elapsedSeconds)}`,
      sukoScore: breakdown.finalScore,
    }).then(() => {
      fetchLeaderboard()
        .then((rows) => {
          setCloudLeaders(
            [...rows]
              .filter((r) => (r.sukoBest ?? 0) > 0)
              .sort((a, b) => (b.sukoBest ?? 0) - (a.sukoBest ?? 0))
              .slice(0, 10),
          );
        })
        .catch(() => {});
    });
  }

  function applyDigitInput(digit: number) {
    if (!session || (view !== 'READY' && view !== 'PLAYING' && view !== 'HINT_ACTIVE')) return;
    const cell = session.selectedCell;
    if (cell === null || session.puzzle.givens[cell] !== null) return;

    const pushUndo = {
      entries: [...session.entries],
      notes: session.notes.map((n) => [...n]),
    };

    if (session.notesEnabled) {
      if (session.entries[cell] !== null) return;
      const currentNotes = session.notes[cell];
      const nextCellNotes = currentNotes.includes(digit)
        ? currentNotes.filter((d) => d !== digit)
        : [...currentNotes, digit].sort((a, b) => a - b);
      const nextNotes = session.notes.map((n, idx) => (idx === cell ? nextCellNotes : n));
      setSession({
        ...session,
        status: 'PLAYING',
        notes: nextNotes,
        undoStack: [...session.undoStack.slice(-40), pushUndo],
        redoStack: [],
      });
      setView('PLAYING');
      return;
    }

    const nextEntries = [...session.entries];
    const nextValue = nextEntries[cell] === digit ? null : digit;
    nextEntries[cell] = nextValue;

    let nextNotes = session.notes.map((n, idx) => (idx === cell ? [] : [...n]));
    if (nextValue !== null && settings.autoRemoveNotes) {
      // Only auto-remove verified digits from notes when valid against puzzle constraints
      const check = validateBoard(session.puzzle, nextEntries);
      if (check.validPartial) {
        nextNotes = nextNotes.map((arr) => arr.filter((d) => d !== nextValue));
      }
    }

    let nextMistakes = session.mistakes;
    let mistakeNotice: string | null = null;
    if (nextValue !== null && settings.validationMode === 'STRICT') {
      const check = validateBoard(session.puzzle, nextEntries);
      if (!check.validPartial) {
        nextMistakes++;
        mistakeNotice =
          check.violatedConstraints[0]?.message ?? 'Duplicate digit creates a conflict.';
      }
    }

    const nextSession: SukoSession = {
      ...session,
      status: 'PLAYING',
      entries: nextEntries,
      notes: nextNotes,
      mistakes: nextMistakes,
      undoStack: [...session.undoStack.slice(-40), pushUndo],
      redoStack: [],
      activeHintLevel: 0,
      activeHintTargetKey: '',
    };

    setActiveHint(null);
    setStatusNotice(mistakeNotice);
    setSession(nextSession);
    setView('PLAYING');

    // Auto-detect win!
    const winCheck = validateBoard(nextSession.puzzle, nextSession.entries);
    if (winCheck.solved) {
      finalizeWin(nextSession);
    } else if (
      nextSession.mistakeLimit > 0 &&
      nextMistakes >= nextSession.mistakeLimit &&
      settings.validationMode === 'STRICT'
    ) {
      setStatusNotice(
        `Mistake limit (${nextSession.mistakeLimit}) reached — use Check or Undo to recover.`,
      );
    }
  }

  function handleErase() {
    if (!session || (view !== 'READY' && view !== 'PLAYING' && view !== 'HINT_ACTIVE')) return;
    const cell = session.selectedCell;
    if (cell === null || session.puzzle.givens[cell] !== null) return;
    if (session.entries[cell] === null && session.notes[cell].length === 0) return;

    const pushUndo = {
      entries: [...session.entries],
      notes: session.notes.map((n) => [...n]),
    };
    const nextEntries = [...session.entries];
    nextEntries[cell] = null;
    const nextNotes = session.notes.map((n, i) => (i === cell ? [] : n));

    setSession({
      ...session,
      status: 'PLAYING',
      entries: nextEntries,
      notes: nextNotes,
      undoStack: [...session.undoStack.slice(-40), pushUndo],
      redoStack: [],
      activeHintLevel: 0,
      activeHintTargetKey: '',
    });
    setActiveHint(null);
    setView('PLAYING');
  }

  function handleUndo() {
    if (!session || session.undoStack.length === 0) return;
    const prevSnap = session.undoStack[session.undoStack.length - 1];
    const currentSnap = {
      entries: [...session.entries],
      notes: session.notes.map((n) => [...n]),
    };
    setSession({
      ...session,
      entries: prevSnap.entries,
      notes: prevSnap.notes,
      undoStack: session.undoStack.slice(0, -1),
      redoStack: [...session.redoStack.slice(-40), currentSnap],
      activeHintLevel: 0,
      activeHintTargetKey: '',
    });
    setActiveHint(null);
  }

  function handleRedo() {
    if (!session || session.redoStack.length === 0) return;
    const nextSnap = session.redoStack[session.redoStack.length - 1];
    const currentSnap = {
      entries: [...session.entries],
      notes: session.notes.map((n) => [...n]),
    };
    setSession({
      ...session,
      entries: nextSnap.entries,
      notes: nextSnap.notes,
      undoStack: [...session.undoStack.slice(-40), currentSnap],
      redoStack: session.redoStack.slice(0, -1),
    });
    setActiveHint(null);
  }

  function handleRequestHint() {
    if (!session || (view !== 'READY' && view !== 'PLAYING' && view !== 'HINT_ACTIVE')) return;
    if (!settings.hintAssistance) {
      setStatusNotice('Hint assistance is turned off in Settings.');
      return;
    }
    if (session.hintsRemaining === 0) {
      setStatusNotice('No hints remaining for this puzzle. Switch to Casual Mode for unlimited hints.');
      return;
    }

    const result = requestProgressiveHint({
      puzzle: session.puzzle,
      entries: session.entries,
      currentHintLevel: session.activeHintLevel,
      currentTargetKey: session.activeHintTargetKey,
    });

    if (!result.hint) {
      setStatusNotice('No further hints needed.');
      return;
    }

    const hint = result.hint;
    let nextEntries = session.entries;
    let nextNotes = session.notes;
    let nextRevealed = session.hintRevealedCells;
    let nextUndo = session.undoStack;

    if (
      hint.type === 'REVEAL_NUMBER' &&
      hint.revealCell !== undefined &&
      hint.revealValue !== undefined
    ) {
      nextUndo = [
        ...session.undoStack.slice(-40),
        { entries: [...session.entries], notes: session.notes.map((n) => [...n]) },
      ];
      nextEntries = [...session.entries];
      nextEntries[hint.revealCell] = hint.revealValue;
      nextNotes = session.notes.map((arr, idx) =>
        idx === hint.revealCell ? [] : arr.filter((d) => d !== hint.revealValue),
      );
      if (!nextRevealed.includes(hint.revealCell)) {
        nextRevealed = [...nextRevealed, hint.revealCell];
      }
    }

    const consumeHint = hint.type !== 'CONTRADICTION';
    const nextSession: SukoSession = {
      ...session,
      status: 'HINT_ACTIVE',
      entries: nextEntries,
      notes: nextNotes,
      hintRevealedCells: nextRevealed,
      undoStack: nextUndo,
      hintsUsed: session.hintsUsed + (consumeHint ? 1 : 0),
      hintsRemaining:
        consumeHint && session.hintsRemaining > 0
          ? session.hintsRemaining - 1
          : session.hintsRemaining,
      hintPenaltyTotal: session.hintPenaltyTotal + hint.scorePenalty,
      activeHintLevel: result.nextLevel,
      activeHintTargetKey: result.targetKey,
    };

    setSession(nextSession);
    setActiveHint(hint);
    setStatusNotice(null);
    setView('HINT_ACTIVE');

    if (validateBoard(nextSession.puzzle, nextSession.entries).solved) {
      finalizeWin(nextSession);
    }
  }

  function handleCheckBoard() {
    if (!session) return;
    const res = validateBoard(session.puzzle, session.entries);
    if (res.solved) {
      finalizeWin(session);
      return;
    }
    if (res.validPartial) {
      const empties = session.entries.filter((v) => v === null).length;
      setStatusNotice(
        empties === 0
          ? 'Everything looks valid!'
          : `No conflicts detected so far. ${empties} cell${empties === 1 ? '' : 's'} left to solve.`,
      );
    } else {
      setStatusNotice(
        res.violatedConstraints[0]?.message ??
          'Duplicate digits detected. Each digit 1–9 may only appear once.',
      );
      if (settings.validationMode === 'STRICT') {
        setSession({ ...session, mistakes: session.mistakes + 1 });
      }
    }
  }

  function handleRestartPuzzle() {
    if (!session) return;
    startPuzzle(session.puzzle, session.mode);
  }

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (modal) return;
      if (view !== 'READY' && view !== 'PLAYING' && view !== 'HINT_ACTIVE' && view !== 'PAUSED') {
        return;
      }

      if (e.code === 'Escape') {
        e.preventDefault();
        if (view === 'PAUSED') {
          setView('PLAYING');
          setSession((prev) => (prev ? { ...prev, status: 'PLAYING' } : prev));
        } else {
          setView('PAUSED');
          setSession((prev) => (prev ? { ...prev, status: 'PAUSED' } : prev));
        }
        return;
      }

      if (view === 'PAUSED') return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }

      if (/^[1-9]$/.test(e.key)) {
        e.preventDefault();
        applyDigitInput(Number(e.key));
        return;
      }
      if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        handleErase();
        return;
      }
      if (e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setSession((prev) => (prev ? { ...prev, notesEnabled: !prev.notesEnabled } : prev));
        return;
      }
      if (e.key.toLowerCase() === 'h') {
        e.preventDefault();
        handleRequestHint();
        return;
      }

      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault();
        setSession((prev) => {
          if (!prev) return prev;
          const cur = prev.selectedCell ?? 4;
          const row = Math.floor(cur / 3);
          const col = cur % 3;
          let nr = row;
          let nc = col;
          if (e.key === 'ArrowUp') nr = (row + 2) % 3;
          if (e.key === 'ArrowDown') nr = (row + 1) % 3;
          if (e.key === 'ArrowLeft') nc = (col + 2) % 3;
          if (e.key === 'ArrowRight') nc = (col + 1) % 3;
          return { ...prev, selectedCell: nr * 3 + nc };
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const isDark = settings.theme === 'DARK';
  const showErrors =
    settings.validationMode !== 'RELAXED' || activeHint?.type === 'CONTRADICTION';
  const errorCellSet = new Set(showErrors && validation ? validation.errorCells : []);

  const surfaceCls = isDark
    ? 'bg-[#0F172A] border-[#1E293B] text-slate-100'
    : 'bg-[#F9F7F2] border-[#D4CEC1] text-[#17201C]';

  const mutedText = isDark ? 'text-slate-400' : 'text-[#5C6963]';

  const avgTime =
    stats.totalCompleted > 0 ? Math.round(stats.totalTimeSeconds / stats.totalCompleted) : 0;

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      {/* Header strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DED9CD] pb-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-[#2F3B35] bg-white border border-[#D4CEC1] rounded-lg hover:border-[#0F4C35] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            {t.quickGame.back}
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-semibold text-[#17201C] truncate">
              Suko Puzzle Challenge
            </h1>
            <p className="text-xs text-[#5C6963] truncate">
              3×3 number logic · 4 circle clues · 3 coloured regions
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              setSettings((prev) => ({
                ...prev,
                theme: prev.theme === 'LIGHT' ? 'DARK' : 'LIGHT',
              }))
            }
            aria-label="Toggle light or dark theme"
            className="p-2 rounded-lg bg-white border border-[#D4CEC1] text-[#2F3B35] hover:border-[#0F4C35] cursor-pointer"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setModal('daily')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium bg-white border border-[#D4CEC1] text-[#17201C] rounded-lg hover:border-[#0F4C35] whitespace-nowrap cursor-pointer"
          >
            <Calendar className="w-4 h-4 text-[#0F4C35]" />
            Daily
          </button>
          <button
            type="button"
            onClick={() => setModal('stats')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium bg-white border border-[#D4CEC1] text-[#17201C] rounded-lg hover:border-[#0F4C35] whitespace-nowrap cursor-pointer"
          >
            <BarChart3 className="w-4 h-4 text-[#B58A44]" />
            Stats
          </button>
          <button
            type="button"
            onClick={() => setModal('howtoplay')}
            aria-label="How to Play"
            className="p-2 rounded-lg bg-white border border-[#D4CEC1] text-[#2F3B35] hover:border-[#0F4C35] cursor-pointer"
          >
            <BookOpen className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setModal('settings')}
            aria-label="Settings"
            className="p-2 rounded-lg bg-white border border-[#D4CEC1] text-[#2F3B35] hover:border-[#0F4C35] cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Suko Cabinet Surface */}
      <div className={`border rounded-2xl p-5 sm:p-7 shadow-sm transition-colors ${surfaceCls}`}>
        {view === 'MAIN_MENU' && (
          <div className="max-w-2xl mx-auto py-4 space-y-7 text-center">
            <div className="space-y-2">
              <h2 className="font-display text-4xl font-semibold">Suko</h2>
              <p className={`text-sm max-w-md mx-auto ${mutedText}`}>
                Place digits 1 through 9 once each so all four intersection circles and three
                coloured regions match their target sums.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-md mx-auto">
              <button
                type="button"
                onClick={() => setView('DIFFICULTY_SELECTION')}
                className="py-3.5 px-5 rounded-xl bg-[#0F4C35] text-white text-sm font-semibold hover:bg-[#0B3A28] transition-colors cursor-pointer"
              >
                New Game
              </button>
              {session && session.status !== 'COMPLETED' ? (
                <button
                  type="button"
                  onClick={() => {
                    setView('PLAYING');
                    setSession((prev) => (prev ? { ...prev, status: 'PLAYING' } : prev));
                  }}
                  className="py-3.5 px-5 rounded-xl bg-[#E9C982] text-[#17201C] text-sm font-semibold hover:bg-[#DFB968] transition-colors cursor-pointer"
                >
                  Continue ({DIFFICULTY_CONFIG[session.puzzle.difficulty].label})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setModal('daily')}
                  className={`py-3.5 px-5 rounded-xl border text-sm font-semibold transition-colors cursor-pointer ${
                    isDark
                      ? 'bg-slate-800 border-slate-700 text-white hover:bg-slate-700'
                      : 'bg-white border-[#D4CEC1] text-[#17201C] hover:border-[#0F4C35]'
                  }`}
                >
                  Daily Challenge
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 gap-3 max-w-md mx-auto text-xs font-mono tabular-nums pt-2">
              <div className={`p-3 rounded-xl border ${isDark ? 'bg-slate-800/70 border-slate-700' : 'bg-white border-[#E3DDD0]'}`}>
                <span className={`block font-sans text-[11px] ${mutedText}`}>Solved</span>
                <span className="text-lg font-semibold">{stats.totalCompleted}</span>
              </div>
              <div className={`p-3 rounded-xl border ${isDark ? 'bg-slate-800/70 border-slate-700' : 'bg-white border-[#E3DDD0]'}`}>
                <span className={`block font-sans text-[11px] ${mutedText}`}>Best Score</span>
                <span className="text-lg font-semibold">{stats.highestScore.toLocaleString()}</span>
              </div>
              <div className={`p-3 rounded-xl border ${isDark ? 'bg-slate-800/70 border-slate-700' : 'bg-white border-[#E3DDD0]'}`}>
                <span className={`block font-sans text-[11px] ${mutedText}`}>Daily Streak</span>
                <span className="text-lg font-semibold inline-flex items-center gap-1">
                  <Flame className="w-4 h-4 text-orange-500" />
                  {stats.currentDailyStreak}
                </span>
              </div>
            </div>

            {cloudLeaders.length > 0 && (
              <div className="max-w-md mx-auto text-left pt-2">
                <h3 className={`text-xs font-semibold mb-2 flex items-center gap-1.5 ${mutedText}`}>
                  <Trophy className="w-3.5 h-3.5 text-[#B58A44]" />
                  Classicers Top Suko Scores
                </h3>
                <div className={`rounded-xl border divide-y text-xs ${isDark ? 'bg-slate-800/60 border-slate-700 divide-slate-700' : 'bg-white border-[#E3DDD0] divide-[#F0ECE2]'}`}>
                  {cloudLeaders.slice(0, 5).map((p, idx) => (
                    <div key={p.uid} className="px-3.5 py-2 flex items-center justify-between">
                      <span className="truncate font-medium">
                        <span className={`font-mono mr-2 ${mutedText}`}>#{idx + 1}</span>
                        {p.displayName}
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-[#0F4C35] dark:text-emerald-400">
                        {(p.sukoBest ?? 0).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {view === 'DIFFICULTY_SELECTION' && (
          <div className="max-w-2xl mx-auto space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-2xl font-semibold">Select Difficulty & Mode</h2>
                <p className={`text-xs mt-1 ${mutedText}`}>
                  Every generated puzzle is verified for exact uniqueness before starting.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setView('MAIN_MENU')}
                className={`text-xs font-medium underline cursor-pointer ${mutedText}`}
              >
                Back
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {DIFFICULTY_ORDER.map((diff) => {
                const cfg = DIFFICULTY_CONFIG[diff];
                const active = selectedDiff === diff;
                return (
                  <button
                    key={diff}
                    type="button"
                    onClick={() => {
                      setSelectedDiff(diff);
                      setSettings((prev) => ({
                        ...prev,
                        validationMode: cfg.defaultValidation,
                      }));
                    }}
                    className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
                      active
                        ? 'bg-[#0F4C35] border-[#0F4C35] text-white shadow-sm'
                        : isDark
                        ? 'bg-slate-800/70 border-slate-700 text-slate-100 hover:border-emerald-500'
                        : 'bg-white border-[#D4CEC1] text-[#17201C] hover:border-[#0F4C35]'
                    }`}
                  >
                    <div className="flex items-baseline justify-between">
                      <span className="font-semibold text-sm">{cfg.label}</span>
                      <span className={`font-mono text-xs ${active ? 'text-[#E9C982]' : mutedText}`}>
                        {cfg.baseScore} pts
                      </span>
                    </div>
                    <p className={`text-xs mt-1 ${active ? 'text-emerald-100' : mutedText}`}>
                      {cfg.tagline}
                    </p>
                    <p className={`text-[11px] font-mono mt-2 ${active ? 'text-emerald-200' : mutedText}`}>
                      Hints: {Number.isFinite(cfg.hintLimit) ? cfg.hintLimit : '∞'} · Target: {Math.round(cfg.targetSeconds / 60)}m
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div>
                <span className={`block text-xs font-semibold mb-2 ${mutedText}`}>Game Mode</span>
                <div className="grid grid-cols-2 gap-2">
                  {(['CHALLENGE', 'CASUAL'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setSelectedMode(m)}
                      className={`py-2.5 px-3 rounded-lg border text-xs font-semibold cursor-pointer ${
                        selectedMode === m
                          ? 'bg-[#0F4C35] border-[#0F4C35] text-white'
                          : isDark
                          ? 'bg-slate-800 border-slate-700 text-slate-200'
                          : 'bg-white border-[#D4CEC1] text-[#2F3B35]'
                      }`}
                    >
                      {m === 'CHALLENGE' ? 'Challenge (Rules)' : 'Casual (Unlimited)'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className={`block text-xs font-semibold mb-2 ${mutedText}`}>
                  Validation Mode
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(['RELAXED', 'STANDARD', 'STRICT'] as const).map((vm) => (
                    <button
                      key={vm}
                      type="button"
                      onClick={() => setSettings((prev) => ({ ...prev, validationMode: vm }))}
                      className={`py-2.5 px-2 rounded-lg border text-xs font-medium capitalize cursor-pointer ${
                        settings.validationMode === vm
                          ? 'bg-[#0F4C35] border-[#0F4C35] text-white'
                          : isDark
                          ? 'bg-slate-800 border-slate-700 text-slate-200'
                          : 'bg-white border-[#D4CEC1] text-[#2F3B35]'
                      }`}
                    >
                      {vm.toLowerCase()}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => launchNewGame(selectedDiff, selectedMode, false)}
              className="w-full py-3.5 rounded-xl bg-[#0F4C35] text-white text-sm font-semibold hover:bg-[#0B3A28] transition-colors cursor-pointer"
            >
              Generate & Play {DIFFICULTY_CONFIG[selectedDiff].label} Puzzle
            </button>
          </div>
        )}

        {view === 'GENERATING' && (
          <div className="py-20 text-center space-y-2">
            <p className="font-display text-2xl font-semibold">Generating unique puzzle...</p>
            <p className={`text-xs ${mutedText}`}>
              Verifying region connectivity and running uniqueness solver.
            </p>
          </div>
        )}

        {view === 'ERROR' && (
          <div className="py-16 text-center space-y-4">
            <p className="font-display text-2xl font-semibold text-rose-500">
              Generation error
            </p>
            <p className={`text-sm ${mutedText}`}>Could not build a puzzle right now. Try again.</p>
            <button
              type="button"
              onClick={() => setView('DIFFICULTY_SELECTION')}
              className="px-5 py-2.5 rounded-lg bg-[#0F4C35] text-white text-sm font-semibold cursor-pointer"
            >
              Back to Difficulty
            </button>
          </div>
        )}

        {(view === 'READY' || view === 'PLAYING' || view === 'HINT_ACTIVE' || view === 'PAUSED') &&
          session && (
            <div className="space-y-5">
              {/* Top Gameplay Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3 border-current/10">
                <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm font-mono tabular-nums">
                  <span className="font-sans font-semibold">
                    {DIFFICULTY_CONFIG[session.puzzle.difficulty].label}
                    {session.mode === 'DAILY' ? ' · Daily' : ''}
                    {session.mode === 'CASUAL' ? ' · Casual' : ''}
                  </span>
                  <span className={mutedText}>
                    Score:{' '}
                    <strong className={isDark ? 'text-white' : 'text-[#17201C]'}>
                      {Math.max(
                        0,
                        DIFFICULTY_CONFIG[session.puzzle.difficulty].baseScore -
                          session.hintPenaltyTotal -
                          session.mistakes * 35,
                      ).toLocaleString()}
                    </strong>
                  </span>
                  {settings.timerEnabled && (
                    <span className={mutedText}>
                      Time:{' '}
                      <strong className={isDark ? 'text-white' : 'text-[#17201C]'}>
                        {formatTimer(session.elapsedSeconds)}
                      </strong>
                    </span>
                  )}
                  <span className={mutedText}>
                    Mistakes:{' '}
                    <strong className={session.mistakes > 0 ? 'text-rose-500' : isDark ? 'text-white' : 'text-[#17201C]'}>
                      {session.mistakes}
                      {session.mistakeLimit > 0 ? `/${session.mistakeLimit}` : ''}
                    </strong>
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (view === 'PAUSED') {
                        setView('PLAYING');
                        setSession({ ...session, status: 'PLAYING' });
                      } else {
                        setView('PAUSED');
                        setSession({ ...session, status: 'PAUSED' });
                      }
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                      isDark
                        ? 'bg-slate-800 border-slate-700 text-white'
                        : 'bg-white border-[#D4CEC1] text-[#17201C]'
                    }`}
                  >
                    {view === 'PAUSED' ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                    {view === 'PAUSED' ? 'Resume' : 'Pause'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setView('MAIN_MENU')}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                      isDark
                        ? 'bg-slate-800 border-slate-700 text-slate-300'
                        : 'bg-white border-[#D4CEC1] text-[#4D5A54]'
                    }`}
                  >
                    Menu
                  </button>
                </div>
              </div>

              {view === 'PAUSED' ? (
                <div className="py-20 text-center space-y-4">
                  <h2 className="font-display text-3xl font-semibold">Paused</h2>
                  <p className={`text-sm ${mutedText}`}>Timer stopped and board hidden.</p>
                  <div className="flex justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setView('PLAYING');
                        setSession({ ...session, status: 'PLAYING' });
                      }}
                      className="px-6 py-2.5 rounded-xl bg-[#0F4C35] text-white text-sm font-semibold cursor-pointer"
                    >
                      Resume Game
                    </button>
                    <button
                      type="button"
                      onClick={handleRestartPuzzle}
                      className={`px-5 py-2.5 rounded-xl border text-sm font-medium cursor-pointer ${
                        isDark ? 'border-slate-700 text-slate-200' : 'border-[#D4CEC1] text-[#2F3B35]'
                      }`}
                    >
                      Restart
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
                  {/* Board Column */}
                  <div className="lg:col-span-6 space-y-4">
                    <div className="walnut-frame p-3 sm:p-4 rounded-2xl max-w-[400px] mx-auto shadow-xl">
                      <div
                        className="relative grid grid-cols-3 gap-1.5 aspect-square select-none"
                        role="grid"
                        aria-label="Suko 3 by 3 puzzle board"
                      >
                        {session.entries.map((val, idx) => {
                          const regId = session.puzzle.regionMap[idx];
                          const meta = REGION_META[regId];
                          const isGiven = session.puzzle.givens[idx] !== null;
                          const isHintRevealed = session.hintRevealedCells.includes(idx);
                          const isSelected = session.selectedCell === idx;
                          const isHighlighted = highlightedCells.has(idx);
                          const isError = errorCellSet.has(idx);
                          const cellNotes = session.notes[idx];

                          const bg = isDark
                            ? settings.highContrast
                              ? meta.hcDarkBg
                              : meta.darkBg
                            : settings.highContrast
                            ? meta.hcLightBg
                            : meta.lightBg;

                          const textCol = isDark ? meta.darkText : meta.lightText;
                          const row = Math.floor(idx / 3) + 1;
                          const col = (idx % 3) + 1;

                          return (
                            <button
                              key={idx}
                              type="button"
                              role="gridcell"
                              aria-label={`Row ${row} Column ${col}, ${meta.name} region, ${
                                val !== null ? `value ${val}${isGiven ? ' given' : ''}` : 'empty'
                              }`}
                              onClick={() => {
                                setFocusedConstraint(null);
                                setSession({ ...session, selectedCell: idx });
                              }}
                              style={{ backgroundColor: bg, color: textCol }}
                              className={`relative rounded-xl flex items-center justify-center transition-all cursor-pointer focus:outline-none ${
                                isSelected
                                  ? 'ring-4 ring-indigo-500 z-10 scale-[1.02]'
                                  : isError
                                  ? 'ring-3 ring-rose-500 z-10'
                                  : isHighlighted
                                  ? 'ring-3 ring-amber-400'
                                  : 'ring-1 ring-black/10 hover:brightness-95'
                              }`}
                            >
                              {settings.showRegionSymbols && (
                                <span
                                  aria-hidden="true"
                                  className="absolute top-1.5 left-2 text-[10px] opacity-65 font-bold"
                                >
                                  {meta.symbol}
                                </span>
                              )}

                              {val !== null ? (
                                <span
                                  className={`font-mono tabular-nums leading-none ${
                                    settings.largeText
                                      ? 'text-5xl sm:text-6xl'
                                      : 'text-4xl sm:text-5xl'
                                  } ${
                                    isGiven
                                      ? 'font-extrabold'
                                      : isHintRevealed
                                      ? 'font-bold text-indigo-700 dark:text-indigo-200 underline decoration-dotted'
                                      : 'font-semibold'
                                  }`}
                                >
                                  {val}
                                </span>
                              ) : cellNotes.length > 0 ? (
                                <div className="grid grid-cols-3 gap-0 w-full h-full p-2.5 pt-4 text-[10px] sm:text-[11px] font-mono font-bold opacity-80">
                                  {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
                                    <span key={d} className="flex items-center justify-center">
                                      {cellNotes.includes(d) ? d : ''}
                                    </span>
                                  ))}
                                </div>
                              ) : null}
                            </button>
                          );
                        })}

                        {/* Four overlapping circular sum clues positioned precisely at the grid intersections */}
                        {CIRCLE_DEFINITIONS.map((def, ci) => {
                          const clue = session.puzzle.circleSums.find(
                            (c) => c.position === def.id,
                          );
                          const target = clue?.target ?? 0;
                          const vals = def.cells.map((c) => session.entries[c]);
                          const curSum = vals.reduce<number>((a, b) => a + (b ?? 0), 0);
                          const filled = vals.every((v) => v !== null);
                          const matched = filled && curSum === target;
                          const violated =
                            showErrors &&
                            validation?.violatedConstraints.some(
                              (v) => v.id === `circle-${def.id}`,
                            );
                          const isCircleFocused = focusedConstraint === `circle-${def.id}`;

                          const leftPct = ci % 2 === 0 ? '33.333%' : '66.666%';
                          const topPct = ci < 2 ? '33.333%' : '66.666%';

                          return (
                            <button
                              key={def.id}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setFocusedConstraint((prev) =>
                                  prev === `circle-${def.id}` ? null : `circle-${def.id}`,
                                );
                              }}
                              aria-label={`${def.label}: target sum ${target}, current sum ${curSum}`}
                              style={{ left: leftPct, top: topPct }}
                              className={`absolute -translate-x-1/2 -translate-y-1/2 w-11 h-11 sm:w-12 sm:h-12 rounded-full font-mono text-base sm:text-lg font-extrabold flex items-center justify-center shadow-lg border-2 z-20 transition-transform cursor-pointer ${
                                matched
                                  ? 'bg-emerald-600 border-emerald-200 text-white'
                                  : violated
                                  ? 'bg-rose-600 border-rose-200 text-white'
                                  : isCircleFocused
                                  ? 'bg-indigo-600 border-indigo-200 text-white scale-110'
                                  : 'bg-[#FBF6EA] border-[#9E7535] text-[#2A1D0B] hover:scale-105'
                              }`}
                            >
                              {target}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Region Target Legend (clickable to highlight region cells) */}
                    <div className="grid grid-cols-3 gap-2.5 max-w-[400px] mx-auto">
                      {session.puzzle.regions.map((reg) => {
                        const meta = REGION_META[reg.id];
                        const curSum = reg.cells.reduce(
                          (acc, c) => acc + (session.entries[c] ?? 0),
                          0,
                        );
                        const filled = reg.cells.every((c) => session.entries[c] !== null);
                        const matched = filled && curSum === reg.target;
                        const violated =
                          showErrors &&
                          validation?.violatedConstraints.some((v) => v.id === `region-${reg.id}`);
                        const isFocused = focusedConstraint === `region-${reg.id}`;
                        const bg = isDark ? meta.darkBg : meta.lightBg;
                        const fg = isDark ? meta.darkText : meta.lightText;

                        return (
                          <button
                            key={reg.id}
                            type="button"
                            onClick={() =>
                              setFocusedConstraint((prev) =>
                                prev === `region-${reg.id}` ? null : `region-${reg.id}`,
                              )
                            }
                            style={{ backgroundColor: bg, color: fg }}
                            className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer ${
                              matched
                                ? 'border-emerald-500 ring-2 ring-emerald-400/50'
                                : violated
                                ? 'border-rose-500 ring-2 ring-rose-400/50'
                                : isFocused
                                ? 'border-indigo-500 ring-2 ring-indigo-400/60'
                                : 'border-black/15'
                            }`}
                          >
                            <span className="block text-[11px] font-semibold">
                              {meta.symbol} {meta.name}
                            </span>
                            <span className="font-mono text-xl font-extrabold tabular-nums leading-tight">
                              {reg.target}
                            </span>
                            <span className="block text-[10px] font-mono opacity-80 tabular-nums">
                              {curSum}/{reg.target}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Controls & Hint Column */}
                  <div className="lg:col-span-6 space-y-4">
                    {/* Active Hint / Status Banner */}
                    {activeHint && (
                      <div
                        className={`p-4 rounded-xl border text-sm space-y-2 ${
                          activeHint.type === 'CONTRADICTION'
                            ? 'bg-rose-50 border-rose-300 text-rose-900 dark:bg-rose-950/50 dark:border-rose-700 dark:text-rose-100'
                            : isDark
                            ? 'bg-indigo-950/55 border-indigo-700 text-indigo-100'
                            : 'bg-indigo-50 border-indigo-200 text-indigo-950'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold uppercase tracking-wide flex items-center gap-1.5">
                            <Lightbulb className="w-4 h-4" />
                            {activeHint.type === 'CONTRADICTION'
                              ? 'Conflict Detected'
                              : `Hint Level ${activeHint.level}/4 · ${activeHint.type.replace('_', ' ')}`}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setActiveHint(null);
                              setView('PLAYING');
                            }}
                            aria-label="Close hint"
                            className="p-1 rounded hover:bg-black/10 cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                        <p className="leading-relaxed">{activeHint.message}</p>
                        {activeHint.type !== 'CONTRADICTION' && activeHint.level < 4 && (
                          <button
                            type="button"
                            onClick={handleRequestHint}
                            className="text-xs font-semibold underline cursor-pointer"
                          >
                            Need a stronger hint? (Level {activeHint.level + 1})
                          </button>
                        )}
                      </div>
                    )}

                    {statusNotice && !activeHint && (
                      <div
                        className={`px-4 py-2.5 rounded-xl border text-xs font-medium ${
                          isDark
                            ? 'bg-slate-800 border-slate-700 text-amber-200'
                            : 'bg-amber-50 border-amber-200 text-amber-900'
                        }`}
                      >
                        {statusNotice}
                      </div>
                    )}

                    {/* Action Toolbar */}
                    <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                      <button
                        type="button"
                        onClick={handleUndo}
                        disabled={session.undoStack.length === 0}
                        className={`flex flex-col items-center justify-center gap-1 py-2.5 rounded-xl border text-[11px] font-medium disabled:opacity-40 cursor-pointer ${
                          isDark ? 'bg-slate-800 border-slate-700' : 'bg-white border-[#D4CEC1]'
                        }`}
                      >
                        <Undo2 className="w-4 h-4" />
                        Undo
                      </button>
                      <button
                        type="button"
                        onClick={handleRedo}
                        disabled={session.redoStack.length === 0}
                        className={`flex flex-col items-center justify-center gap-1 py-2.5 rounded-xl border text-[11px] font-medium disabled:opacity-40 cursor-pointer ${
                          isDark ? 'bg-slate-800 border-slate-700' : 'bg-white border-[#D4CEC1]'
                        }`}
                      >
                        <Redo2 className="w-4 h-4" />
                        Redo
                      </button>
                      <button
                        type="button"
                        onClick={handleErase}
                        className={`flex flex-col items-center justify-center gap-1 py-2.5 rounded-xl border text-[11px] font-medium cursor-pointer ${
                          isDark ? 'bg-slate-800 border-slate-700' : 'bg-white border-[#D4CEC1]'
                        }`}
                      >
                        <Eraser className="w-4 h-4" />
                        Erase
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSession({ ...session, notesEnabled: !session.notesEnabled })
                        }
                        className={`flex flex-col items-center justify-center gap-1 py-2.5 rounded-xl border text-[11px] font-medium cursor-pointer ${
                          session.notesEnabled
                            ? 'bg-indigo-600 border-indigo-600 text-white'
                            : isDark
                            ? 'bg-slate-800 border-slate-700'
                            : 'bg-white border-[#D4CEC1]'
                        }`}
                      >
                        <Pencil className="w-4 h-4" />
                        Notes
                      </button>
                      <button
                        type="button"
                        onClick={handleRequestHint}
                        className={`flex flex-col items-center justify-center gap-1 py-2.5 rounded-xl border text-[11px] font-medium cursor-pointer ${
                          isDark
                            ? 'bg-amber-900/40 border-amber-700 text-amber-200'
                            : 'bg-amber-50 border-amber-300 text-amber-900'
                        }`}
                      >
                        <HelpCircle className="w-4 h-4" />
                        Hint{session.hintsRemaining >= 0 ? ` (${session.hintsRemaining})` : ''}
                      </button>
                      <button
                        type="button"
                        onClick={handleCheckBoard}
                        className={`flex flex-col items-center justify-center gap-1 py-2.5 rounded-xl border text-[11px] font-medium cursor-pointer ${
                          isDark ? 'bg-slate-800 border-slate-700' : 'bg-white border-[#D4CEC1]'
                        }`}
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        Check
                      </button>
                      <button
                        type="button"
                        onClick={handleRestartPuzzle}
                        className={`flex flex-col items-center justify-center gap-1 py-2.5 rounded-xl border text-[11px] font-medium cursor-pointer ${
                          isDark ? 'bg-slate-800 border-slate-700' : 'bg-white border-[#D4CEC1]'
                        }`}
                      >
                        <RotateCcw className="w-4 h-4" />
                        Reset
                      </button>
                    </div>

                    {/* Number Keypad 1-9 */}
                    <div className="grid grid-cols-3 gap-2.5">
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => {
                        const usedCount = session.entries.filter((v) => v === d).length;
                        const isUsed = usedCount >= 1;
                        return (
                          <button
                            key={d}
                            type="button"
                            onClick={() => applyDigitInput(d)}
                            className={`h-14 sm:h-16 rounded-xl border font-mono text-2xl font-bold transition-all cursor-pointer relative ${
                              isUsed && !session.notesEnabled
                                ? isDark
                                  ? 'bg-slate-900/60 border-slate-800 text-slate-500'
                                  : 'bg-[#EDEAE2] border-[#DED9CD] text-[#9AA49F]'
                                : isDark
                                ? 'bg-slate-800 border-slate-700 text-white hover:border-indigo-400 active:scale-95'
                                : 'bg-white border-[#D4CEC1] text-[#17201C] hover:border-[#0F4C35] active:scale-95'
                            }`}
                          >
                            {d}
                            {session.notesEnabled && (
                              <span className="absolute top-1 right-2 text-[9px] font-sans font-semibold text-indigo-500">
                                note
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    <p className={`text-xs ${mutedText}`}>
                      Tip: Click any brass circle or region card to highlight its cells. Keys: 1–9,
                      Arrows, N (Notes), H (Hint), Ctrl+Z/Y, Esc (Pause).
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

        {view === 'COMPLETED' && session && session.finalScoreBreakdown && (
          <div className="max-w-md mx-auto py-6 text-center space-y-5">
            <div className="inline-flex w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div>
              <h2 className="font-display text-3xl font-semibold">Puzzle Solved!</h2>
              <p className={`text-sm mt-1 ${mutedText}`}>
                {DIFFICULTY_CONFIG[session.puzzle.difficulty].label}
                {session.mode === 'DAILY' ? ` · Daily Challenge (${session.puzzle.dailyDate})` : ''} ·{' '}
                {formatTimer(session.elapsedSeconds)}
              </p>
            </div>

            <div className={`rounded-xl border p-4 text-sm font-mono tabular-nums space-y-1.5 text-left ${isDark ? 'bg-slate-800 border-slate-700' : 'bg-white border-[#E3DDD0]'}`}>
              <div className="flex justify-between">
                <span className="font-sans">Base score</span>
                <span>{session.finalScoreBreakdown.baseScore}</span>
              </div>
              <div className="flex justify-between text-emerald-600">
                <span className="font-sans">No-hint bonus (+25%)</span>
                <span>+{session.finalScoreBreakdown.noHintBonus}</span>
              </div>
              <div className="flex justify-between text-emerald-600">
                <span className="font-sans">Perfect bonus (+20%)</span>
                <span>+{session.finalScoreBreakdown.perfectBonus}</span>
              </div>
              <div className="flex justify-between text-emerald-600">
                <span className="font-sans">Speed bonus (+15%)</span>
                <span>+{session.finalScoreBreakdown.timeBonus}</span>
              </div>
              {(session.finalScoreBreakdown.hintPenalties > 0 ||
                session.finalScoreBreakdown.mistakePenalties > 0) && (
                <div className="flex justify-between text-rose-500">
                  <span className="font-sans">Penalties</span>
                  <span>
                    -
                    {session.finalScoreBreakdown.hintPenalties +
                      session.finalScoreBreakdown.mistakePenalties}
                  </span>
                </div>
              )}
              <div className="border-t pt-2 mt-2 flex justify-between text-lg font-bold">
                <span className="font-sans">Final Score</span>
                <span>{session.finalScoreBreakdown.finalScore.toLocaleString()}</span>
              </div>
            </div>

            {newAchievements.length > 0 && (
              <div className="space-y-1.5 text-left">
                <p className="text-xs font-semibold text-[#B58A44] flex items-center gap-1.5">
                  <Award className="w-4 h-4" />
                  Achievements Unlocked
                </p>
                <div className="flex flex-wrap gap-2">
                  {newAchievements.map((id) => {
                    const def = SUKO_ACHIEVEMENTS.find((a) => a.id === id);
                    return (
                      <span
                        key={id}
                        className="px-2.5 py-1 rounded-lg bg-[#E9C982]/30 border border-[#B58A44]/40 text-xs font-semibold"
                      >
                        {def?.title ?? id}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => launchNewGame(session.puzzle.difficulty, session.mode === 'DAILY' ? 'CHALLENGE' : session.mode, false)}
                className="flex-1 py-3 rounded-xl bg-[#0F4C35] text-white text-sm font-semibold hover:bg-[#0B3A28] cursor-pointer"
              >
                Play Another
              </button>
              <button
                type="button"
                onClick={() => setView('DIFFICULTY_SELECTION')}
                className={`flex-1 py-3 rounded-xl border text-sm font-medium cursor-pointer ${
                  isDark ? 'border-slate-700 text-slate-200' : 'border-[#D4CEC1] text-[#17201C]'
                }`}
              >
                Difficulties
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Modals: Daily Challenge, Stats & Achievements, Settings, How to Play */}
      {modal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setModal(null)}
        >
          <div
            className="w-full max-w-lg bg-[#F9F7F2] border border-[#D4CEC1] rounded-2xl p-6 relative shadow-xl max-h-[85vh] overflow-y-auto text-[#17201C]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setModal(null)}
              aria-label="Close modal"
              className="absolute top-4 right-4 p-2 rounded-lg text-[#5C6963] hover:bg-[#ECE8DF] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            {modal === 'daily' && (
              <div className="space-y-4">
                <div>
                  <h2 className="font-display text-2xl font-semibold">Daily Challenges</h2>
                  <p className="text-xs text-[#5C6963] mt-1">
                    {today} · Same deterministic puzzle for every player · Streak:{' '}
                    <strong>{stats.currentDailyStreak} days</strong>
                  </p>
                </div>
                <div className="space-y-2">
                  {DIFFICULTY_ORDER.map((diff) => {
                    const cfg = DIFFICULTY_CONFIG[diff];
                    const done = isDailyCompleted(stats, today, diff);
                    return (
                      <div
                        key={diff}
                        className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-white border border-[#E3DDD0]"
                      >
                        <div>
                          <span className="font-semibold text-sm block">{cfg.label}</span>
                          <span className="text-xs text-[#5C6963]">
                            {done
                              ? `Completed · ${done.score.toLocaleString()} pts in ${formatTimer(done.elapsedSeconds)}`
                              : cfg.tagline}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => launchNewGame(diff, 'DAILY', true)}
                          className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                            done
                              ? 'bg-[#EDEAE2] text-[#2F3B35]'
                              : 'bg-[#0F4C35] text-white hover:bg-[#0B3A28]'
                          }`}
                        >
                          {done ? 'Replay' : 'Play'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {modal === 'stats' && (
              <div className="space-y-5">
                <h2 className="font-display text-2xl font-semibold">Statistics & Achievements</h2>
                <div className="grid grid-cols-3 gap-2.5 text-center font-mono tabular-nums text-xs">
                  <div className="p-3 rounded-xl bg-white border border-[#E3DDD0]">
                    <span className="block font-sans text-[#5C6963]">Completed</span>
                    <span className="text-xl font-bold">{stats.totalCompleted}</span>
                  </div>
                  <div className="p-3 rounded-xl bg-white border border-[#E3DDD0]">
                    <span className="block font-sans text-[#5C6963]">Avg Time</span>
                    <span className="text-xl font-bold">
                      {stats.totalCompleted > 0 ? formatTimer(avgTime) : '—'}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-white border border-[#E3DDD0]">
                    <span className="block font-sans text-[#5C6963]">Best Time</span>
                    <span className="text-xl font-bold">
                      {stats.bestTimeSeconds !== null ? formatTimer(stats.bestTimeSeconds) : '—'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-5 gap-1.5 text-center text-[11px]">
                  {DIFFICULTY_ORDER.map((d) => (
                    <div key={d} className="p-2 rounded-lg bg-white border border-[#E3DDD0]">
                      <span className="block font-semibold truncate">{DIFFICULTY_CONFIG[d].label}</span>
                      <span className="font-mono text-sm font-bold text-[#0F4C35]">
                        {stats.byDifficulty[d] ?? 0}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="text-xs font-mono tabular-nums text-[#5C6963] flex flex-wrap gap-x-4 gap-y-1">
                  <span>Perfect: {stats.perfectCompletions}</span>
                  <span>No-Hint: {stats.noHintCompletions}</span>
                  <span>Hints used: {stats.totalHintsUsed}</span>
                  <span>Longest streak: {stats.longestDailyStreak}</span>
                </div>

                <div>
                  <h3 className="text-xs font-semibold text-[#5C6963] mb-2">
                    Achievements ({stats.unlockedAchievements.length}/{SUKO_ACHIEVEMENTS.length})
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {SUKO_ACHIEVEMENTS.map((ach) => {
                      const unlocked = stats.unlockedAchievements.includes(ach.id);
                      return (
                        <div
                          key={ach.id}
                          className={`p-2.5 rounded-xl border text-xs ${
                            unlocked
                              ? 'bg-[#EEF4F0] border-[#0F4C35]/40'
                              : 'bg-white border-[#E3DDD0] opacity-60'
                          }`}
                        >
                          <span className="font-semibold block">{ach.title}</span>
                          <span className="text-[#5C6963]">{ach.description}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {modal === 'settings' && (
              <div className="space-y-4">
                <h2 className="font-display text-2xl font-semibold">Suko Settings</h2>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      ['timerEnabled', 'Show timer'],
                      ['autoRemoveNotes', 'Auto-remove notes'],
                      ['hintAssistance', 'Hint assistance'],
                      ['highContrast', 'High contrast'],
                      ['largeText', 'Large digits'],
                      ['showRegionSymbols', 'Region symbols (▲●■)'],
                    ] as const
                  ).map(([key, label]) => (
                    <label
                      key={key}
                      className="flex items-center gap-2 p-2.5 rounded-lg bg-white border border-[#E3DDD0] cursor-pointer text-xs font-medium"
                    >
                      <input
                        type="checkbox"
                        checked={settings[key]}
                        onChange={(e) =>
                          setSettings((prev) => ({ ...prev, [key]: e.target.checked }))
                        }
                        className="accent-[#0F4C35]"
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </div>
            )}

            {modal === 'howtoplay' && (
              <div className="space-y-3 text-sm text-[#2F3B35]">
                <h2 className="font-display text-2xl font-semibold text-[#17201C]">
                  How to Play Suko
                </h2>
                <ul className="list-disc pl-5 space-y-2">
                  <li>Fill the 3×3 grid with digits <strong>1 through 9</strong>, using each digit exactly once.</li>
                  <li>Each of the four <strong>brass circles</strong> shows the target sum of the four surrounding cells.</li>
                  <li>The three <strong>coloured regions</strong> (marked with ▲ Blue, ● Green, and ■ Orange) must each add up to their target shown below the board. Together they always total 45.</li>
                  <li>Press <strong>Hint</strong> repeatedly on the same step to escalate: Highlight (0 pts) → Explanation (-25) → Candidates (-50) → Reveal (-100).</li>
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
