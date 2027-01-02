import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Delete,
  Eye,
  Flag,
  Lightbulb,
  Lock,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { RoomLobbyBar } from '../../components/RoomLobbyBar';
import {
  CODE_LENGTH,
  MAX_TURNS,
  PEG_COLORS,
  PEG_MAP,
  evaluateGuess,
  generateRandomSecret,
  getAvailablePegColors,
} from './logic';
import {
  COLORCIPHER_DIFFICULTIES,
  COLORCIPHER_DIFFICULTY_LIST,
  DEFAULT_COLORCIPHER_DIFFICULTY,
  HINT_COSTS,
  MAX_HINT_CREDITS,
  advanceToNextRound,
  applyColorCheckHint,
  applyPositionRevealHint,
  applySmartSuggestionHint,
  compareColorCipherEntries,
  createSurvivalRun,
  endSurvivalRunVoluntarily,
  isBetterColorCipherEntry,
  loadLocalColorCipherBests,
  saveLocalColorCipherBest,
  submitSurvivalGuess,
  type ColorCipherPersonalBests,
  type HintType,
  type RoundState,
  type SurvivalRun,
} from './survival';
import {
  createGameRoom,
  fetchLeaderboard,
  fetchMastermindSecret,
  linkRematchRoom,
  recordMatchResult,
  resignOrAbandonRoom,
  submitRoomMove,
} from '../../lib/firestoreService';
import { sfx } from '../../lib/sound';
import type {
  ColorCipherDifficultyId,
  ColorCipherLeaderboardEntry,
  GameRoom,
  MastermindGuess,
  MastermindState,
  PegColor,
  PlayerStats,
} from '../../types/game';

interface MastermindGameProps {
  user: User;
  mode: 'ai' | 'room';
  aiRole?: 'codebreaker' | 'codemaker';
  room?: GameRoom<MastermindState> | null;
  onBack: () => void;
  onOpenRoom: (roomId: string) => void;
  onViewLeaderboard?: (difficulty: ColorCipherDifficultyId) => void;
}

interface ActiveDrag {
  color: PegColor;
  source: 'palette' | 'slot';
  fromIndex?: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  moved: boolean;
}

type PegSize = 'xs' | 'sm' | 'md' | 'lg';

function getBoardPegSize(codeLength: number): PegSize {
  if (codeLength <= 4) return 'md';
  if (codeLength <= 6) return 'sm';
  return 'xs';
}

function getFeedbackGridCols(codeLength: number): string {
  if (codeLength <= 4) return 'grid-cols-2 w-10 h-10 p-1';
  if (codeLength <= 6) return 'grid-cols-3 w-12 h-9 p-1';
  return 'grid-cols-4 w-14 h-9 p-1';
}

function nextCycleColor(current: PegColor | null, colorOrder: PegColor[]): PegColor {
  if (!current) return colorOrder[0];
  const idx = colorOrder.indexOf(current);
  return colorOrder[(idx + 1) % colorOrder.length];
}

function GlossyPeg({
  color,
  size = 'md',
  highlighted = false,
  dimmed = false,
  showGlyph = false,
  locked = false,
  statusMark,
  ariaLabel,
  onClick,
  onPointerDown,
  holeIndex,
}: {
  color: PegColor | null;
  size?: PegSize;
  highlighted?: boolean;
  dimmed?: boolean;
  showGlyph?: boolean;
  locked?: boolean;
  statusMark?: 'yes' | 'no' | null;
  ariaLabel?: string;
  onClick?: () => void;
  onPointerDown?: (e: React.PointerEvent<HTMLElement>) => void;
  holeIndex?: number;
}) {
  const dims =
    size === 'lg'
      ? 'w-11 h-11 sm:w-12 sm:h-12 text-base'
      : size === 'md'
        ? 'w-10 h-10 sm:w-11 sm:h-11 text-sm'
        : size === 'sm'
          ? 'w-8 h-8 sm:w-9 sm:h-9 text-xs'
          : 'w-7 h-7 sm:w-8 sm:h-8 text-[11px]';

  const dataAttrs = holeIndex !== undefined ? { 'data-mm-hole-index': String(holeIndex) } : {};
  const interactive = Boolean(onClick || onPointerDown);

  if (!color) {
    return (
      <button
        type="button"
        {...dataAttrs}
        onClick={onClick}
        onPointerDown={onPointerDown}
        disabled={!interactive}
        aria-label={ariaLabel ?? 'Empty hole'}
        style={{
          touchAction: onPointerDown ? 'none' : undefined,
          background:
            'radial-gradient(circle at 38% 35%, #4B3628 0%, #261910 62%, #140D08 100%)',
          boxShadow: highlighted
            ? 'inset 0 3px 6px rgba(0,0,0,0.75), 0 0 0 3px #F6D88B, 0 0 14px rgba(246,216,139,0.55)'
            : 'inset 0 3px 6px rgba(0,0,0,0.82), 0 1px 0 rgba(255,255,255,0.12)',
        }}
        className={`${dims} rounded-full transition-all duration-150 shrink-0 ${
          interactive
            ? 'cursor-pointer hover:scale-105 hover:ring-2 hover:ring-[#E9C982]/60'
            : 'cursor-default'
        }`}
      />
    );
  }

  const meta = PEG_MAP[color];
  const ringStyle = locked
    ? '0 0 0 2.5px #F6D88B, 0 0 12px rgba(246,216,139,0.5), inset 0 -3px 6px rgba(0,0,0,0.32)'
    : statusMark === 'yes'
      ? '0 0 0 2.5px #34D399, 0 0 10px rgba(52,211,153,0.45), inset 0 -3px 6px rgba(0,0,0,0.32)'
      : highlighted
        ? '0 0 0 3px #F6D88B, 0 6px 14px rgba(0,0,0,0.45), inset 0 -3px 6px rgba(0,0,0,0.35)'
        : '0 4px 8px rgba(0,0,0,0.42), inset 0 -3px 6px rgba(0,0,0,0.32)';

  return (
    <button
      type="button"
      {...dataAttrs}
      onClick={onClick}
      onPointerDown={onPointerDown}
      disabled={!interactive}
      aria-label={ariaLabel ?? meta.label}
      style={{
        touchAction: onPointerDown ? 'none' : undefined,
        background: `radial-gradient(circle at 32% 28%, rgba(255,255,255,0.62) 0%, rgba(255,255,255,0.14) 22%, ${meta.hex} 54%, ${meta.border} 100%)`,
        color: meta.text,
        boxShadow: ringStyle,
      }}
      className={`${dims} relative rounded-full flex items-center justify-center font-bold select-none transition-transform duration-150 shrink-0 ${
        dimmed || statusMark === 'no' ? 'opacity-35 scale-90' : 'opacity-100'
      } ${
        interactive
          ? 'cursor-grab active:cursor-grabbing hover:scale-105'
          : 'cursor-default'
      }`}
    >
      {showGlyph ? <span className="drop-shadow-sm">{meta.glyph}</span> : null}
      {locked && (
        <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#F6D88B] text-[#2A1B12] flex items-center justify-center shadow">
          <Lock className="w-2.5 h-2.5" />
        </span>
      )}
      {statusMark === 'yes' && (
        <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-emerald-500 text-white flex items-center justify-center text-[9px] font-black shadow">
          ✓
        </span>
      )}
      {statusMark === 'no' && (
        <span className="absolute inset-0 rounded-full flex items-center justify-center text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
          <X className="w-5 h-5 stroke-[3]" />
        </span>
      )}
    </button>
  );
}

function DifficultyBadge({
  difficulty,
  compact = false,
}: {
  difficulty: ColorCipherDifficultyId;
  compact?: boolean;
}) {
  const cfg = COLORCIPHER_DIFFICULTIES[difficulty];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border font-bold tracking-wide uppercase ${cfg.badgeBgClass} ${cfg.badgeTextClass} ${cfg.badgeBorderClass} ${
        compact ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-[11px]'
      }`}
    >
      <span
        className="w-2 h-2 rounded-full shrink-0"
        style={{ backgroundColor: cfg.accentHex }}
        aria-hidden="true"
      />
      {cfg.badgeLabel}
    </span>
  );
}

export function MastermindGame({
  user,
  mode,
  room,
  onBack,
  onOpenRoom,
  onViewLeaderboard,
}: MastermindGameProps) {
  const isOnline = mode === 'room' && !!room;
  const isHost = isOnline ? room.hostId === user.uid : false;
  const myRole: 'codemaker' | 'codebreaker' = isOnline
    ? isHost
      ? 'codemaker'
      : 'codebreaker'
    : 'codebreaker';
  const opponentName = isOnline
    ? (isHost ? room.guestName : room.hostName) || 'Waiting for player'
    : 'ColorCipher Survival';

  // === SURVIVAL STATE (primary mode when !isOnline) ===
  const [selectedDifficulty, setSelectedDifficulty] = useState<ColorCipherDifficultyId>(
    DEFAULT_COLORCIPHER_DIFFICULTY,
  );
  const [survivalRun, setSurvivalRun] = useState<SurvivalRun | null>(null);
  const [roundState, setRoundState] = useState<RoundState | null>(null);
  const [localBests, setLocalBests] = useState<ColorCipherPersonalBests>(() =>
    loadLocalColorCipherBests(),
  );
  const [leaderboardStats, setLeaderboardStats] = useState<PlayerStats[]>([]);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmEndOpen, setConfirmEndOpen] = useState(false);

  // Unified Hint Confirmation UI state
  const [pendingHintModal, setPendingHintModal] = useState<HintType | null>(null);
  const [hintColorPick, setHintColorPick] = useState<PegColor | null>(null);
  const [hintPosPick, setHintPosPick] = useState<number | null>(null);
  const [creditAnim, setCreditAnim] = useState<string | null>(null);

  // Auto-advance timer during Round Complete transition
  const [advanceSecondsLeft, setAdvanceSecondsLeft] = useState(4);

  // Online room protected secret
  const [hostSecret, setHostSecret] = useState<PegColor[] | null>(null);

  // Draft input row
  const activeDifficultyId = isOnline
    ? 'normal'
    : survivalRun?.difficulty ?? selectedDifficulty;
  const activeConfig = COLORCIPHER_DIFFICULTIES[activeDifficultyId];
  const activeCodeLength = isOnline ? CODE_LENGTH : activeConfig.codeLength;
  const activeColorMetas = useMemo(
    () => (isOnline ? PEG_COLORS : getAvailablePegColors(activeConfig.colorCount)),
    [isOnline, activeConfig.colorCount],
  );
  const activeColorIds = useMemo(
    () => activeColorMetas.map((p) => p.id),
    [activeColorMetas],
  );

  const [draft, setDraft] = useState<(PegColor | null)[]>(() =>
    Array(activeCodeLength).fill(null),
  );
  const [busy, setBusy] = useState(false);

  // Drag-and-drop state
  const [drag, setDrag] = useState<ActiveDrag | null>(null);
  const [hoveredHole, setHoveredHole] = useState<number | null>(null);
  const dragRef = useRef<ActiveDrag | null>(null);
  const skipClickRef = useRef(false);

  // Duplicate submission guards
  const recordedRoomRef = useRef<string | null>(null);
  const submittedRunIdsRef = useRef<Set<string>>(new Set());

  // Sync draft array length whenever code length changes
  useEffect(() => {
    setDraft(Array(activeCodeLength).fill(null));
  }, [activeCodeLength, survivalRun?.runId, roundState?.roundNumber]);

  // Load leaderboard snapshot on mount / when run ends to display rank & personal bests
  const refreshLeaderboardSnapshot = useCallback(async () => {
    try {
      const rows = await fetchLeaderboard();
      setLeaderboardStats(rows);
    } catch {
      // Offline / unauthenticated fallback relies on local personal best cache
    }
  }, []);

  useEffect(() => {
    if (isOnline) return;
    void refreshLeaderboardSnapshot();
  }, [isOnline, refreshLeaderboardSnapshot]);

  // Compute merged personal bests (local + Firestore)
  const myFirestoreStats = useMemo(
    () => leaderboardStats.find((s) => s.uid === user.uid),
    [leaderboardStats, user.uid],
  );

  const getPersonalBest = useCallback(
    (diffId: ColorCipherDifficultyId): ColorCipherLeaderboardEntry | undefined => {
      const field = COLORCIPHER_DIFFICULTIES[diffId].statsField;
      const remote = myFirestoreStats?.[field];
      const local = localBests[diffId];
      if (!remote) return local;
      if (!local) return remote;
      return isBetterColorCipherEntry(remote, local) ? remote : local;
    },
    [localBests, myFirestoreStats],
  );

  // Fetch host secret in online ColorCipher
  useEffect(() => {
    if (!isOnline || myRole !== 'codemaker') return;
    let cancelled = false;
    fetchMastermindSecret(room.id)
      .then((code) => {
        if (!cancelled && code) setHostSecret(code);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isOnline, myRole, room?.id]);

  // Record finished online match once
  useEffect(() => {
    if (!isOnline || room.status !== 'finished') return;
    if (recordedRoomRef.current === room.id) return;
    recordedRoomRef.current = room.id;

    const result = room.winnerId === user.uid ? 'win' : 'loss';
    if (result === 'win') sfx.win();
    else sfx.lose();

    void recordMatchResult({
      user,
      gameType: 'mastermind',
      mode: 'online',
      difficulty: '',
      opponentName,
      result,
      scoreLabel: room.winReason || (result === 'win' ? 'Victory' : 'Code held'),
      roomId: room.id,
    });
  }, [isOnline, room, user, opponentName]);

  // Record ended Survival run EXACTLY ONCE (never counts voluntary end as a victory!)
  useEffect(() => {
    if (isOnline || !survivalRun || survivalRun.status !== 'ended') return;
    if (submittedRunIdsRef.current.has(survivalRun.runId)) return;
    submittedRunIdsRef.current.add(survivalRun.runId);

    const completedAtMs = survivalRun.completedAt ?? Date.now();
    const isVictoryEligible = !survivalRun.endedVoluntarily && survivalRun.completedRounds > 0;

    let colorCipherRun:
      | { difficulty: ColorCipherDifficultyId; entry: ColorCipherLeaderboardEntry }
      | undefined;

    if (survivalRun.completedRounds > 0) {
      const entry: ColorCipherLeaderboardEntry = {
        score: survivalRun.totalScore,
        rounds: survivalRun.completedRounds,
        hintsUsed: survivalRun.totalHintsUsed,
        guessesUsed: survivalRun.totalGuessesUsed,
        completedAtMs,
      };
      colorCipherRun = { difficulty: survivalRun.difficulty, entry };
      setLocalBests(saveLocalColorCipherBest(survivalRun.difficulty, entry));
    }

    const diffLabel = COLORCIPHER_DIFFICULTIES[survivalRun.difficulty].label;
    const scoreLabel = survivalRun.endedVoluntarily
      ? `${diffLabel} · Ended early (${survivalRun.completedRounds}r)`
      : `${diffLabel} · ${survivalRun.completedRounds}r · ${survivalRun.totalScore} pts`;

    void recordMatchResult({
      user,
      gameType: 'mastermind',
      mode: 'ai',
      difficulty: survivalRun.difficulty,
      opponentName: `Survival · ${diffLabel}`,
      result: isVictoryEligible ? 'win' : 'loss',
      scoreLabel,
      colorCipherRun,
    }).finally(() => {
      void refreshLeaderboardSnapshot();
    });
  }, [isOnline, survivalRun, user, refreshLeaderboardSnapshot]);

  // Auto-advance countdown on Round Complete transition
  useEffect(() => {
    if (isOnline || !survivalRun || survivalRun.status !== 'round_complete') return;
    setAdvanceSecondsLeft(4);
    const interval = window.setInterval(() => {
      setAdvanceSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isOnline, survivalRun?.status, survivalRun?.completedRounds]);

  const handleAdvanceNextRound = useCallback(() => {
    setSurvivalRun((prevRun) => {
      if (!prevRun || prevRun.status !== 'round_complete') return prevRun;
      const next = advanceToNextRound(prevRun);
      setRoundState(next.round);
      return next.run;
    });
    setPendingHintModal(null);
    setActionError(null);
    setCreditAnim(null);
  }, []);

  useEffect(() => {
    if (
      !isOnline &&
      survivalRun?.status === 'round_complete' &&
      advanceSecondsLeft === 0
    ) {
      handleAdvanceNextRound();
    }
  }, [isOnline, survivalRun?.status, advanceSecondsLeft, handleAdvanceNextRound]);

  // Live rank on current difficulty after run ends
  const liveDifficultyRank = useMemo(() => {
    if (!survivalRun || survivalRun.completedRounds === 0) return null;
    const field = COLORCIPHER_DIFFICULTIES[survivalRun.difficulty].statsField;
    const entries: Array<{ uid: string; entry: ColorCipherLeaderboardEntry }> = [];
    for (const row of leaderboardStats) {
      const e = row[field];
      if (e && (e.score > 0 || e.rounds > 0)) {
        entries.push({ uid: row.uid, entry: e });
      }
    }
    const thisEntry: ColorCipherLeaderboardEntry = {
      score: survivalRun.totalScore,
      rounds: survivalRun.completedRounds,
      hintsUsed: survivalRun.totalHintsUsed,
      guessesUsed: survivalRun.totalGuessesUsed,
      completedAtMs: survivalRun.completedAt ?? Date.now(),
    };
    const existingIdx = entries.findIndex((x) => x.uid === user.uid);
    if (existingIdx >= 0) {
      if (isBetterColorCipherEntry(thisEntry, entries[existingIdx].entry)) {
        entries[existingIdx] = { uid: user.uid, entry: thisEntry };
      }
    } else {
      entries.push({ uid: user.uid, entry: thisEntry });
    }
    entries.sort((a, b) => compareColorCipherEntries(a.entry, b.entry));
    const idx = entries.findIndex((x) => x.uid === user.uid);
    return idx >= 0 ? { rank: idx + 1, total: entries.length } : null;
  }, [leaderboardStats, survivalRun, user.uid]);

  // Online room derived values
  const guesses = isOnline ? room.state.guesses : roundState?.submittedGuesses ?? [];
  const pendingGuessIdx = guesses.findIndex((g) => !g.scored);
  const pendingGuess = pendingGuessIdx >= 0 ? guesses[pendingGuessIdx] : null;
  const maxTurns = isOnline ? room.state.maxTurns || MAX_TURNS : activeConfig.maxGuesses;

  const isGameOver = isOnline
    ? room.status === 'finished' || room.status === 'abandoned'
    : survivalRun?.status === 'ended';

  const canEditDraft = isOnline
    ? !isGameOver && myRole === 'codebreaker' && pendingGuess === null && room.status === 'playing'
    : survivalRun?.status === 'playing' && roundState?.status === 'playing';

  const attemptsLeft = Math.max(0, maxTurns - guesses.length);

  const revealedSecretOnline: PegColor[] | null = isOnline
    ? room.state.revealedSecret.length === CODE_LENGTH
      ? (room.state.revealedSecret as PegColor[])
      : myRole === 'codemaker'
        ? hostSecret
        : null
    : null;

  const revealFullSecretSurvival =
    !isOnline &&
    !!roundState &&
    (survivalRun?.status === 'round_complete' || survivalRun?.status === 'ended');

  // Check duplicates in current draft when !allowDuplicates
  const duplicateDraftIndices = useMemo(() => {
    const dupes = new Set<number>();
    if (isOnline || activeConfig.allowDuplicates) return dupes;
    const seen = new Map<PegColor, number[]>();
    draft.forEach((c, idx) => {
      if (!c) return;
      const arr = seen.get(c) ?? [];
      arr.push(idx);
      seen.set(c, arr);
    });
    for (const positions of seen.values()) {
      if (positions.length > 1) positions.forEach((p) => dupes.add(p));
    }
    return dupes;
  }, [draft, isOnline, activeConfig.allowDuplicates]);

  // === BOARD INTERACTION HANDLERS ===
  const setHoleColor = useCallback(
    (index: number, color: PegColor) => {
      if (!canEditDraft) return;
      setActionError(null);
      setDraft((prev) => {
        const next = [...prev];
        next[index] = color;
        return next;
      });
      sfx.place();
    },
    [canEditDraft],
  );

  const swapOrMoveHole = useCallback(
    (fromIndex: number, toIndex: number) => {
      if (fromIndex === toIndex || !canEditDraft) return;
      setActionError(null);
      setDraft((prev) => {
        const next = [...prev];
        [next[fromIndex], next[toIndex]] = [next[toIndex], next[fromIndex]];
        return next;
      });
      sfx.place();
    },
    [canEditDraft],
  );

  const cycleHoleColor = useCallback(
    (index: number) => {
      if (!canEditDraft) return;
      setActionError(null);
      setDraft((prev) => {
        const next = [...prev];
        next[index] = nextCycleColor(prev[index], activeColorIds);
        return next;
      });
      sfx.select();
    },
    [canEditDraft, activeColorIds],
  );

  const quickPlaceColor = useCallback(
    (color: PegColor) => {
      if (!canEditDraft) return;
      setActionError(null);
      setDraft((prev) => {
        const emptyIdx = prev.findIndex((v) => v === null);
        if (emptyIdx === -1) return prev;
        const next = [...prev];
        next[emptyIdx] = color;
        return next;
      });
      sfx.select();
    },
    [canEditDraft],
  );

  const findHoleAtPoint = useCallback(
    (clientX: number, clientY: number): number | null => {
      if (typeof document === 'undefined') return null;
      const elements = document.elementsFromPoint(clientX, clientY);
      for (const el of elements) {
        const node = el.closest('[data-mm-hole-index]');
        if (node) {
          const raw = node.getAttribute('data-mm-hole-index');
          if (raw !== null) {
            const parsed = Number.parseInt(raw, 10);
            if (!Number.isNaN(parsed) && parsed >= 0 && parsed < activeCodeLength) {
              return parsed;
            }
          }
        }
      }
      return null;
    },
    [activeCodeLength],
  );

  useEffect(() => {
    if (!drag) return;

    const handleMove = (e: PointerEvent) => {
      const current = dragRef.current;
      if (!current) return;
      const dist = Math.hypot(e.clientX - current.startX, e.clientY - current.startY);
      const moved = current.moved || dist > 6;
      const updated: ActiveDrag = {
        ...current,
        x: e.clientX,
        y: e.clientY,
        moved,
      };
      dragRef.current = updated;
      setDrag(updated);
      if (moved) setHoveredHole(findHoleAtPoint(e.clientX, e.clientY));
    };

    const handleUp = (e: PointerEvent) => {
      const current = dragRef.current;
      dragRef.current = null;
      setDrag(null);
      setHoveredHole(null);
      if (!current) return;

      skipClickRef.current = true;
      window.setTimeout(() => {
        skipClickRef.current = false;
      }, 0);

      if (!current.moved) {
        if (current.source === 'slot' && current.fromIndex !== undefined) {
          cycleHoleColor(current.fromIndex);
        } else {
          quickPlaceColor(current.color);
        }
        return;
      }

      const targetHole = findHoleAtPoint(e.clientX, e.clientY);
      if (targetHole !== null) {
        if (current.source === 'palette') {
          setHoleColor(targetHole, current.color);
        } else if (current.fromIndex !== undefined) {
          swapOrMoveHole(current.fromIndex, targetHole);
        }
      }
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };
  }, [drag !== null, findHoleAtPoint, cycleHoleColor, quickPlaceColor, setHoleColor, swapOrMoveHole]);

  function startPaletteDrag(color: PegColor, e: React.PointerEvent<HTMLElement>) {
    if (!canEditDraft || e.button > 0) return;
    e.preventDefault();
    const next: ActiveDrag = {
      color,
      source: 'palette',
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      moved: false,
    };
    dragRef.current = next;
    setDrag(next);
  }

  function startSlotDrag(index: number, color: PegColor | null, e: React.PointerEvent<HTMLElement>) {
    if (!canEditDraft || e.button > 0 || !color) return;
    e.preventDefault();
    const next: ActiveDrag = {
      color,
      source: 'slot',
      fromIndex: index,
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      moved: false,
    };
    dragRef.current = next;
    setDrag(next);
  }

  function handleHoleClick(index: number) {
    if (skipClickRef.current) return;
    cycleHoleColor(index);
  }

  function clearDraft() {
    setDraft(Array(activeCodeLength).fill(null));
    setActionError(null);
  }

  function undoSlot() {
    const filledIdx = [...draft].reverse().findIndex((v) => v !== null);
    if (filledIdx < 0) return;
    const realIdx = activeCodeLength - 1 - filledIdx;
    setDraft((prev) => {
      const next = [...prev];
      next[realIdx] = null;
      return next;
    });
    setActionError(null);
  }

  function loadSuggestedCode(code: PegColor[]) {
    if (!canEditDraft) return;
    setDraft([...code.slice(0, activeCodeLength)]);
    setActionError(null);
    sfx.select();
  }

  // === SURVIVAL LIFECYCLE ===
  function startSurvivalRun(difficulty: ColorCipherDifficultyId = selectedDifficulty) {
    const { run, round } = createSurvivalRun(user.uid, difficulty);
    setSelectedDifficulty(difficulty);
    setSurvivalRun(run);
    setRoundState(round);
    setDraft(Array(COLORCIPHER_DIFFICULTIES[difficulty].codeLength).fill(null));
    setPendingHintModal(null);
    setConfirmEndOpen(false);
    setActionError(null);
    setCreditAnim(null);
    sfx.select();
  }

  function returnToDifficultySelector() {
    setSurvivalRun(null);
    setRoundState(null);
    setPendingHintModal(null);
    setConfirmEndOpen(false);
    setActionError(null);
    setCreditAnim(null);
  }

  function togglePause() {
    if (!survivalRun) return;
    if (survivalRun.status === 'playing') {
      setSurvivalRun({ ...survivalRun, status: 'paused' });
      setPendingHintModal(null);
    } else if (survivalRun.status === 'paused') {
      setSurvivalRun({ ...survivalRun, status: 'playing' });
    }
  }

  function confirmVoluntaryEnd() {
    if (!survivalRun || !roundState) return;
    const ended = endSurvivalRunVoluntarily(survivalRun, roundState);
    setSurvivalRun(ended.run);
    setRoundState(ended.round);
    setConfirmEndOpen(false);
    setPendingHintModal(null);
    sfx.lose();
  }

  // === SUBMIT GUESS ===
  const canCodebreakerSubmit =
    canEditDraft &&
    draft.every((v) => v !== null) &&
    duplicateDraftIndices.size === 0 &&
    (!isOnline || room.turnUid === user.uid);

  async function submitGuess() {
    if (!canEditDraft || draft.some((v) => v === null)) return;
    if (!isOnline && duplicateDraftIndices.size > 0) {
      setActionError('Duplicate colors are not allowed on this difficulty.');
      return;
    }

    const pegs = draft as PegColor[];

    if (isOnline) {
      if (room.turnUid !== user.uid) return;
      setBusy(true);
      try {
        sfx.place();
        const nextGuesses: MastermindGuess[] = [
          ...room.state.guesses,
          { pegs, exact: 0, partial: 0, scored: false },
        ];
        await submitRoomMove({
          roomId: room.id,
          state: { ...room.state, guesses: nextGuesses },
          turnUid: room.hostId,
          nextMoveCount: room.moveCount + 1,
          status: 'playing',
        });
        clearDraft();
      } finally {
        setBusy(false);
      }
      return;
    }

    if (!survivalRun || !roundState) return;
    const outcome = submitSurvivalGuess(survivalRun, roundState, pegs);
    if (outcome.error) {
      setActionError(outcome.error);
      return;
    }

    setActionError(null);
    setPendingHintModal(null);
    setSurvivalRun(outcome.run);
    setRoundState(outcome.round);
    clearDraft();
    sfx.place();

    if (outcome.round.status === 'solved') {
      sfx.win();
      const earned = outcome.round.creditReward?.earned ?? 0;
      if (earned > 0) {
        setCreditAnim(`+${earned} HINT CREDIT${earned === 1 ? '' : 'S'}`);
      } else if (outcome.round.creditReward?.cappedAtMax) {
        setCreditAnim('MAX 10 CREDITS');
      }
    } else if (outcome.run.status === 'ended') {
      sfx.lose();
    }
  }

  // === HINT EXECUTION (WITH CONFIRMATION) ===
  const uncheckedColors = useMemo(() => {
    if (!roundState) return [] as PegColor[];
    return activeColorIds.filter((c) => roundState.checkedColors[c] === undefined);
  }, [activeColorIds, roundState]);

  const unrevealedPositions = useMemo(() => {
    if (!roundState) return [] as number[];
    const list: number[] = [];
    for (let i = 0; i < activeCodeLength; i++) {
      if (roundState.revealedPositions[i] === undefined) list.push(i);
    }
    return list;
  }, [activeCodeLength, roundState]);

  function openHintConfirmation(type: HintType) {
    if (!survivalRun || !roundState || survivalRun.status !== 'playing') return;
    if (survivalRun.hintCredits < HINT_COSTS[type]) return;
    setActionError(null);
    if (type === 'color_check') {
      if (uncheckedColors.length === 0) return;
      setHintColorPick(uncheckedColors[0]);
    } else if (type === 'position_reveal') {
      if (unrevealedPositions.length === 0) return;
      setHintPosPick(unrevealedPositions[0]);
    }
    setPendingHintModal(type);
  }

  function confirmApplyHint() {
    if (!survivalRun || !roundState || !pendingHintModal) return;

    if (pendingHintModal === 'color_check') {
      if (!hintColorPick) return;
      const res = applyColorCheckHint(survivalRun, roundState, hintColorPick);
      if (res.error) {
        setActionError(res.error);
        return;
      }
      setSurvivalRun(res.run);
      setRoundState(res.round);
      setPendingHintModal(null);
      sfx.select();
      return;
    }

    if (pendingHintModal === 'position_reveal') {
      if (hintPosPick === null) return;
      const res = applyPositionRevealHint(survivalRun, roundState, hintPosPick);
      if (res.error) {
        setActionError(res.error);
        return;
      }
      setSurvivalRun(res.run);
      setRoundState(res.round);
      setPendingHintModal(null);
      sfx.select();
      return;
    }

    if (pendingHintModal === 'smart_suggestion') {
      const res = applySmartSuggestionHint(survivalRun, roundState);
      if (res.error) {
        setActionError(res.error);
        return;
      }
      setSurvivalRun(res.run);
      setRoundState(res.round);
      setPendingHintModal(null);
      sfx.select();
    }
  }

  // === ONLINE CODEMAKER SCORE CONFIRM ===
  async function confirmOnlineScore() {
    if (!isOnline || myRole !== 'codemaker' || !pendingGuess || !hostSecret) return;
    setBusy(true);
    try {
      const { exact, partial } = evaluateGuess(hostSecret, pendingGuess.pegs);
      const nextGuesses = room.state.guesses.map((g, i) =>
        i === pendingGuessIdx ? { ...g, exact, partial, scored: true } : g,
      );
      const cracked = exact === CODE_LENGTH;
      const outOfTurns = nextGuesses.length >= maxTurns;
      const finished = cracked || outOfTurns;

      sfx.place();
      await submitRoomMove({
        roomId: room.id,
        state: {
          ...room.state,
          guesses: nextGuesses,
          revealedSecret: finished ? hostSecret : [],
        },
        turnUid: finished ? '' : room.guestId,
        nextMoveCount: room.moveCount + 1,
        status: finished ? 'finished' : 'playing',
        winnerId: cracked ? room.guestId : outOfTurns ? room.hostId : '',
        winReason: cracked
          ? `Code cracked in ${nextGuesses.length}/${maxTurns}`
          : outOfTurns
            ? 'Code held all 10 turns'
            : '',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleOnlineRematch() {
    if (!isOnline) return;
    if (room.rematchRoomId) {
      onOpenRoom(room.rematchRoomId);
      return;
    }
    setBusy(true);
    try {
      const secret = generateRandomSecret();
      const nextRoom = await createGameRoom({
        user,
        gameType: 'mastermind',
        visibility: room.visibility,
        mastermindSecret: secret,
      });
      await linkRematchRoom(room.id, nextRoom.id);
      onOpenRoom(nextRoom.id);
    } finally {
      setBusy(false);
    }
  }

  const pegSize = getBoardPegSize(activeCodeLength);
  const feedbackGridClass = getFeedbackGridCols(activeCodeLength);

  // Status text
  let statusText = '';
  if (isOnline) {
    if (room.status === 'waiting') statusText = 'Waiting for Codebreaker';
    else if (room.status === 'abandoned') statusText = 'Table closed';
    else if (room.status === 'finished') statusText = room.winReason || 'Match finished';
    else if (pendingGuess) {
      statusText = myRole === 'codemaker' ? 'Confirm clue pegs' : 'Waiting for clue...';
    } else {
      statusText =
        myRole === 'codebreaker'
          ? `Attempt ${guesses.length + 1} of ${maxTurns}`
          : `Waiting for ${opponentName}`;
    }
  } else if (!survivalRun) {
    statusText = 'Survival Mode · Choose Difficulty';
  } else if (survivalRun.status === 'paused') {
    statusText = 'Run Paused';
  } else if (survivalRun.status === 'round_complete') {
    statusText = `Round ${survivalRun.completedRounds} Completed!`;
  } else if (survivalRun.status === 'ended') {
    statusText = survivalRun.endedVoluntarily ? 'Run Ended Early' : 'Survival Ended';
  } else {
    statusText = `Round ${survivalRun.currentRound} · ${attemptsLeft} guesses left`;
  }

  // ==================================================
  // PRE-RUN DIFFICULTY SELECTOR (SURVIVAL DEFAULT)
  // ==================================================
  if (!isOnline && !survivalRun) {
    const selectedCfg = COLORCIPHER_DIFFICULTIES[selectedDifficulty];
    const selectedPb = getPersonalBest(selectedDifficulty);

    return (
      <div className="max-w-2xl mx-auto">
        <RoomLobbyBar
          title="ColorCipher"
          subtitle="Survival Mode"
          room={null}
          statusText={statusText}
          canResign={false}
          onBack={onBack}
        />

        <div className="walnut-frame rounded-2xl p-4 sm:p-6 shadow-2xl space-y-5">
          <div className="text-center space-y-1.5 border-b border-[#5A4030] pb-4">
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#E9C982]">
              Survival Challenge
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#F6EBD4]">
              Choose Difficulty
            </h2>
            <p className="text-xs sm:text-sm text-[#D6C3A1] max-w-md mx-auto">
              Solve as many secret codes as possible before your survival run ends.
              Difficulty locks once a run starts.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {COLORCIPHER_DIFFICULTY_LIST.map((cfg) => {
              const isSelected = selectedDifficulty === cfg.id;
              const pb = getPersonalBest(cfg.id);
              return (
                <button
                  key={cfg.id}
                  type="button"
                  onClick={() => {
                    setSelectedDifficulty(cfg.id);
                    sfx.select();
                  }}
                  className={`text-left rounded-xl p-3 border transition-all cursor-pointer space-y-2 ${
                    isSelected
                      ? 'bg-[#4D3425] border-[#F6D88B] ring-1 ring-[#F6D88B]/70 shadow-lg'
                      : 'bg-[#281A12]/90 border-[#523929] hover:border-[#8B6A50] hover:bg-[#332217]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <DifficultyBadge difficulty={cfg.id} compact />
                    <span className="font-mono text-xs font-bold text-[#F6D88B]">
                      ×{cfg.multiplier.toFixed(1)}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[11px] text-[#DECBAE]">
                    <span>
                      <strong className="text-[#F8EED8]">{cfg.codeLength}</strong> positions
                    </span>
                    <span>
                      <strong className="text-[#F8EED8]">{cfg.colorCount}</strong> colors
                    </span>
                    <span>
                      <strong className="text-[#F8EED8]">{cfg.maxGuesses}</strong> guesses
                    </span>
                    <span>
                      <strong className="text-[#F8EED8]">{cfg.startingHintCredits}</strong> credits
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[10px] pt-1 border-t border-[#4B3325] text-[#C8B28E]">
                    <span>{cfg.allowDuplicates ? 'Duplicates allowed' : 'Unique colors only'}</span>
                    {pb ? (
                      <span className="font-mono text-emerald-300 font-semibold">
                        PB {pb.score}
                      </span>
                    ) : (
                      <span className="opacity-70">No PB yet</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected difficulty preview palette */}
          <div className="rounded-xl bg-[#24160F] border border-[#4D3527] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <DifficultyBadge difficulty={selectedCfg.id} />
                <span className="text-xs text-[#E4D4B4]">
                  {selectedCfg.codeLength} pegs · {selectedCfg.colorCount} colors ·{' '}
                  {selectedCfg.allowDuplicates ? 'repeats allowed' : 'no repeats'}
                </span>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {getAvailablePegColors(selectedCfg.colorCount).map((p) => (
                  <GlossyPeg key={p.id} color={p.id} size="xs" ariaLabel={p.label} />
                ))}
              </div>
            </div>

            {selectedPb && (
              <div className="text-left sm:text-right shrink-0">
                <p className="text-[10px] uppercase tracking-wider text-[#BFA888]">
                  Personal Best
                </p>
                <p className="font-mono text-sm font-bold text-[#F6D88B]">
                  {selectedPb.score} pts · {selectedPb.rounds}r
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <button
              type="button"
              onClick={() => startSurvivalRun(selectedDifficulty)}
              className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-6 rounded-xl bg-[#167A51] hover:bg-[#116240] active:scale-[0.99] text-white text-sm sm:text-base font-bold shadow-lg transition-all cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              Start Survival Run
            </button>
            {onViewLeaderboard && (
              <button
                type="button"
                onClick={() => onViewLeaderboard(selectedDifficulty)}
                className="inline-flex items-center justify-center gap-1.5 py-3 px-4 rounded-xl bg-[#2A1B12] border border-[#664A36] hover:border-[#E9C982] text-[#F1E4C8] text-sm font-semibold transition-colors cursor-pointer"
              >
                <Trophy className="w-4 h-4 text-[#F6D88B]" />
                Leaderboard
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ==================================================
  // ACTIVE BOARD (SURVIVAL OR ONLINE ROOM)
  // ==================================================
  const containerWidth = activeCodeLength >= 6 ? 'max-w-xl' : 'max-w-lg';

  return (
    <div className={`${containerWidth} mx-auto space-y-3`}>
      <RoomLobbyBar
        title="ColorCipher"
        subtitle={
          isOnline
            ? `Room ${room.id} · ${myRole === 'codemaker' ? 'Codemaker' : 'Codebreaker'}`
            : `Survival · Round ${survivalRun?.currentRound ?? 1}`
        }
        room={room}
        statusText={statusText}
        canResign={isOnline && (room.status === 'waiting' || room.status === 'playing')}
        onBack={onBack}
        onResign={isOnline ? () => void resignOrAbandonRoom({ room, userUid: user.uid }) : undefined}
      />

      {/* Survival HUD Bar */}
      {!isOnline && survivalRun && (
        <div className="walnut-frame rounded-xl px-3 py-2.5 shadow-xl flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <DifficultyBadge difficulty={survivalRun.difficulty} compact />
            <div className="flex items-center gap-3 text-xs">
              <div>
                <span className="text-[#BFA888] mr-1">RND</span>
                <span className="font-mono font-bold text-[#F6EBD4] tabular-nums">
                  {survivalRun.currentRound}
                </span>
              </div>
              <div>
                <span className="text-[#BFA888] mr-1">SCORE</span>
                <span className="font-mono font-bold text-[#F6D88B] tabular-nums">
                  {survivalRun.totalScore}
                </span>
              </div>
              <div>
                <span className="text-[#BFA888] mr-1">CREDITS</span>
                <span className="font-mono font-bold text-emerald-300 tabular-nums">
                  {survivalRun.hintCredits}/{MAX_HINT_CREDITS}
                </span>
              </div>
              <div className="hidden sm:block">
                <span className="text-[#BFA888] mr-1">STREAK</span>
                <span className="font-mono font-bold text-[#F6EBD4] tabular-nums">
                  {survivalRun.currentStreak}
                </span>
              </div>
            </div>
          </div>

          {(survivalRun.status === 'playing' || survivalRun.status === 'paused') && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={togglePause}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#2A1B12] border border-[#5B4130] hover:border-[#E9C982] text-xs font-semibold text-[#F1E4C8] cursor-pointer"
              >
                {survivalRun.status === 'paused' ? (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    Resume
                  </>
                ) : (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    Pause
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setConfirmEndOpen(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#3A1E1B] border border-[#7A3B34] hover:border-red-400 text-xs font-semibold text-red-200 cursor-pointer"
              >
                <Flag className="w-3.5 h-3.5" />
                End
              </button>
            </div>
          )}
        </div>
      )}

      {/* Voluntary End Confirmation */}
      {confirmEndOpen && (
        <div className="rounded-xl bg-[#2F1A17] border border-red-400/60 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-lg">
          <div className="text-xs text-[#F6DFDB]">
            <strong className="block text-red-200 mb-0.5">End this survival run?</strong>
            Ending early saves your completed rounds score, but does not count as a victory.
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmEndOpen(false)}
              className="px-3 py-1.5 rounded-lg bg-[#2A1B12] border border-[#664A36] text-xs font-semibold text-[#F1E4C8] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={confirmVoluntaryEnd}
              className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-xs font-bold text-white cursor-pointer"
            >
              End Run
            </button>
          </div>
        </div>
      )}

      {/* Focused Walnut Board */}
      <div className="relative walnut-frame rounded-2xl p-3.5 sm:p-5 shadow-2xl space-y-3.5 overflow-hidden">
        {/* Top bar: Secret code (shows revealed positions via lock ring) */}
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#5A4030]">
          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
            {Array.from({ length: activeCodeLength }).map((_, idx) => {
              const revealedColor = isOnline
                ? revealedSecretOnline?.[idx] ?? null
                : revealFullSecretSurvival
                  ? roundState?.secretCode[idx] ?? null
                  : roundState?.revealedPositions[idx] ?? null;

              const isHintLocked =
                !isOnline &&
                !revealFullSecretSurvival &&
                roundState?.revealedPositions[idx] !== undefined;

              if (revealedColor) {
                return (
                  <GlossyPeg
                    key={idx}
                    color={revealedColor}
                    size={pegSize}
                    locked={isHintLocked}
                    ariaLabel={`Position ${idx + 1}: ${PEG_MAP[revealedColor].label}`}
                  />
                );
              }
              const boxDims =
                pegSize === 'md'
                  ? 'w-10 h-10 sm:w-11 sm:h-11 text-sm'
                  : pegSize === 'sm'
                    ? 'w-8 h-8 sm:w-9 sm:h-9 text-xs'
                    : 'w-7 h-7 sm:w-8 sm:h-8 text-[11px]';
              return (
                <div
                  key={idx}
                  className={`${boxDims} rounded-full bg-[#1C120C] border border-[#6E513F] flex items-center justify-center text-[#D8B978] font-mono font-bold shadow-inner shrink-0`}
                  aria-label={`Hidden position ${idx + 1}`}
                >
                  ?
                </div>
              );
            })}
          </div>

          <div className="text-right space-y-1 shrink-0">
            <p className="text-[11px] sm:text-xs font-semibold text-[#F1E4C8]">
              {revealFullSecretSurvival || revealedSecretOnline ? 'Secret code' : 'Hidden code'}
            </p>
            <div className="flex items-center justify-end gap-2 text-[10px] sm:text-[11px] text-[#CBB792]">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#111111] ring-1 ring-[#E9C982]" />
                exact
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#F5F1E6]" />
                color
              </span>
            </div>
          </div>
        </div>

        {/* Attempt rows */}
        <div className="space-y-1.5">
          {Array.from({ length: maxTurns }).map((_, rowIdx) => {
            const entry = guesses[rowIdx];
            const isActiveRow =
              !entry &&
              rowIdx === guesses.length &&
              myRole === 'codebreaker' &&
              !isGameOver &&
              (!isOnline ? survivalRun?.status === 'playing' : room.status === 'playing');

            return (
              <div
                key={rowIdx}
                className={`flex items-center justify-between gap-1.5 sm:gap-2 px-2 sm:px-2.5 py-1.5 rounded-xl transition-all ${
                  isActiveRow
                    ? 'bg-[#4D3425] ring-1 ring-[#E9C982]/60 shadow-md'
                    : 'bg-[#2E1F16]/85'
                }`}
              >
                <span className="font-mono text-[11px] text-[#BFA888] w-4 sm:w-5 text-center tabular-nums shrink-0">
                  {rowIdx + 1}
                </span>

                <div className="flex items-center gap-1.5 sm:gap-2.5 justify-center flex-1 min-w-0">
                  {Array.from({ length: activeCodeLength }).map((_, colIdx) => {
                    if (entry) {
                      return (
                        <GlossyPeg
                          key={colIdx}
                          color={entry.pegs[colIdx]}
                          size={pegSize}
                          ariaLabel={`Attempt ${rowIdx + 1}, slot ${colIdx + 1}: ${PEG_MAP[entry.pegs[colIdx]].label}`}
                        />
                      );
                    }
                    if (isActiveRow) {
                      const pegColor = draft[colIdx];
                      const isDup = duplicateDraftIndices.has(colIdx);
                      return (
                        <div key={colIdx} className="relative flex flex-col items-center">
                          <GlossyPeg
                            color={pegColor}
                            size={pegSize}
                            holeIndex={colIdx}
                            highlighted={hoveredHole === colIdx || isDup}
                            dimmed={Boolean(
                              drag?.moved && drag.source === 'slot' && drag.fromIndex === colIdx,
                            )}
                            onPointerDown={(e) => startSlotDrag(colIdx, pegColor, e)}
                            onClick={() => handleHoleClick(colIdx)}
                            ariaLabel={
                              pegColor
                                ? `Slot ${colIdx + 1}: ${PEG_MAP[pegColor].label}. Click to change or drag to swap.`
                                : `Empty slot ${colIdx + 1}. Drop a color here or click to fill.`
                            }
                          />
                          {!isOnline && roundState?.revealedPositions[colIdx] !== undefined && (
                            <span
                              className="w-1.5 h-1.5 rounded-full bg-[#F6D88B] mt-0.5"
                              title="Position revealed above"
                            />
                          )}
                        </div>
                      );
                    }
                    return <GlossyPeg key={colIdx} color={null} size={pegSize} />;
                  })}
                </div>

                {/* Right side: Submit button when active row is filled, else feedback key pegs */}
                {isActiveRow && canCodebreakerSubmit ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void submitGuess()}
                    aria-label="Submit attempt"
                    className="w-10 sm:w-12 h-9 sm:h-10 rounded-lg bg-[#167A51] hover:bg-[#116240] active:scale-95 text-white flex items-center justify-center shadow-md transition-all cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    <Check className="w-5 h-5" />
                  </button>
                ) : (
                  <div
                    className={`grid ${feedbackGridClass} gap-1 rounded-lg bg-[#20140E] border border-[#432E21] place-items-center shrink-0`}
                    aria-label={
                      entry?.scored
                        ? `${entry.exact} exact, ${entry.partial} color only`
                        : 'Feedback pegs'
                    }
                  >
                    {Array.from({ length: activeCodeLength }).map((_, kIdx) => {
                      let pegClass = 'bg-[#3C2A1F]';
                      if (entry?.scored) {
                        if (kIdx < entry.exact) pegClass = 'bg-[#111111] ring-1 ring-[#E9C982]';
                        else if (kIdx < entry.exact + entry.partial) pegClass = 'bg-[#F5F1E6]';
                      }
                      return (
                        <span
                          key={kIdx}
                          className={`w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full ${pegClass}`}
                        />
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Inline error feedback */}
        {actionError && (
          <p className="text-xs font-medium text-amber-200 bg-amber-950/60 border border-amber-500/40 rounded-lg px-3 py-2 text-center">
            {actionError}
          </p>
        )}

        {/* Palette & draft controls */}
        {canEditDraft && (
          <div className="pt-3 border-t border-[#5A4030] space-y-3">
            <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs text-[#E4D4B4]">
              <span className="font-medium">
                {!isOnline && !activeConfig.allowDuplicates
                  ? 'Unique colors only · Drag or click holes'
                  : 'Drag colors to holes · Click a hole to cycle'}
              </span>
              <span className="font-mono font-semibold text-[#F6D88B] tabular-nums shrink-0">
                {attemptsLeft} left
              </span>
            </div>

            <div className="flex items-center justify-center gap-2 sm:gap-2.5 flex-wrap py-1">
              {activeColorMetas.map((p) => {
                const checkStatus =
                  !isOnline && roundState?.checkedColors[p.id] !== undefined
                    ? roundState.checkedColors[p.id]
                      ? 'yes'
                      : 'no'
                    : null;
                return (
                  <GlossyPeg
                    key={p.id}
                    color={p.id}
                    size="lg"
                    statusMark={checkStatus}
                    onPointerDown={(e) => startPaletteDrag(p.id, e)}
                    ariaLabel={`${p.label}${
                      checkStatus === 'yes'
                        ? ' (confirmed in code)'
                        : checkStatus === 'no'
                          ? ' (not in code)'
                          : ''
                    }`}
                  />
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={undoSlot}
                  disabled={draft.every((v) => v === null)}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#2A1B12] border border-[#5B4130] text-xs font-medium text-[#E9D7B6] hover:border-[#E9C982] disabled:opacity-40 cursor-pointer"
                >
                  <Delete className="w-3.5 h-3.5" />
                  Undo
                </button>
                <button
                  type="button"
                  onClick={clearDraft}
                  disabled={draft.every((v) => v === null)}
                  className="px-3 py-2 rounded-lg bg-[#2A1B12] border border-[#5B4130] text-xs font-medium text-[#E9D7B6] hover:border-[#E9C982] disabled:opacity-40 cursor-pointer"
                >
                  Clear
                </button>
              </div>

              <button
                type="button"
                disabled={!canCodebreakerSubmit || busy}
                onClick={() => void submitGuess()}
                className="inline-flex items-center justify-center gap-1.5 px-5 py-2 rounded-lg bg-[#167A51] text-white text-sm font-semibold hover:bg-[#116240] disabled:opacity-40 transition-colors cursor-pointer"
              >
                <Check className="w-4 h-4" />
                {busy ? 'Checking...' : 'Check'}
              </button>
            </div>
          </div>
        )}

        {/* UNIFIED HINT CREDIT PANEL (SURVIVAL) */}
        {!isOnline && survivalRun && roundState && survivalRun.status === 'playing' && (
          <div className="pt-3 border-t border-[#5A4030] space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-[#F6D88B]">
                <Lightbulb className="w-3.5 h-3.5" />
                Hint System
              </span>
              <span className="font-mono font-bold text-emerald-300">
                {survivalRun.hintCredits}/{MAX_HINT_CREDITS} credits
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={
                  survivalRun.hintCredits < HINT_COSTS.color_check || uncheckedColors.length === 0
                }
                onClick={() => openHintConfirmation('color_check')}
                className="rounded-lg bg-[#24160F] border border-[#5A4030] hover:border-emerald-400/70 disabled:opacity-40 px-2 py-2 text-center transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                <Lightbulb className="w-3.5 h-3.5 mx-auto text-emerald-300 mb-0.5" />
                <span className="block text-[11px] font-bold text-[#F1E4C8] leading-tight">
                  Color Check
                </span>
                <span className="block text-[10px] font-mono text-[#CBB792]">1 credit</span>
              </button>

              <button
                type="button"
                disabled={survivalRun.hintCredits < HINT_COSTS.smart_suggestion}
                onClick={() => openHintConfirmation('smart_suggestion')}
                className="rounded-lg bg-[#24160F] border border-[#5A4030] hover:border-sky-400/70 disabled:opacity-40 px-2 py-2 text-center transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                <Sparkles className="w-3.5 h-3.5 mx-auto text-sky-300 mb-0.5" />
                <span className="block text-[11px] font-bold text-[#F1E4C8] leading-tight">
                  Smart Suggest
                </span>
                <span className="block text-[10px] font-mono text-[#CBB792]">2 credits</span>
              </button>

              <button
                type="button"
                disabled={
                  survivalRun.hintCredits < HINT_COSTS.position_reveal ||
                  unrevealedPositions.length === 0
                }
                onClick={() => openHintConfirmation('position_reveal')}
                className="rounded-lg bg-[#24160F] border border-[#5A4030] hover:border-[#F6D88B] disabled:opacity-40 px-2 py-2 text-center transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                <Eye className="w-3.5 h-3.5 mx-auto text-[#F6D88B] mb-0.5" />
                <span className="block text-[11px] font-bold text-[#F1E4C8] leading-tight">
                  Reveal Pos
                </span>
                <span className="block text-[10px] font-mono text-[#CBB792]">3 credits</span>
              </button>
            </div>

            {/* Inline Hint Confirmation Panel */}
            {pendingHintModal && (
              <div className="rounded-xl bg-[#1D120C] border border-[#F6D88B]/70 p-3 space-y-2.5 shadow-lg">
                <div className="flex items-start justify-between gap-2">
                  <div className="text-xs text-[#F1E4C8]">
                    <p className="font-bold text-[#F6D88B]">
                      {pendingHintModal === 'color_check'
                        ? 'Confirm Color Check (1 credit)'
                        : pendingHintModal === 'smart_suggestion'
                          ? 'Confirm Smart Suggestion (2 credits)'
                          : 'Confirm Position Reveal (3 credits)'}
                    </p>
                    <p className="text-[11px] text-[#CBB792] mt-0.5">
                      {pendingHintModal === 'color_check'
                        ? 'Reveals whether the selected color is in the code (no count).'
                        : pendingHintModal === 'smart_suggestion'
                          ? 'Deduces a strong next guess using your clues. Never auto-submits.'
                          : 'Locks and reveals the exact color at the chosen slot above.'}
                    </p>
                  </div>
                  <span className="font-mono text-[11px] text-emerald-300 shrink-0">
                    {survivalRun.hintCredits} →{' '}
                    {survivalRun.hintCredits - HINT_COSTS[pendingHintModal]}
                  </span>
                </div>

                {pendingHintModal === 'color_check' && (
                  <div className="flex items-center gap-2 flex-wrap justify-center py-1">
                    {uncheckedColors.map((c) => (
                      <GlossyPeg
                        key={c}
                        color={c}
                        size="sm"
                        highlighted={hintColorPick === c}
                        onClick={() => setHintColorPick(c)}
                        ariaLabel={`Check ${PEG_MAP[c].label}`}
                      />
                    ))}
                  </div>
                )}

                {pendingHintModal === 'position_reveal' && (
                  <div className="flex items-center gap-1.5 flex-wrap justify-center py-1">
                    {unrevealedPositions.map((pos) => (
                      <button
                        key={pos}
                        type="button"
                        onClick={() => setHintPosPick(pos)}
                        className={`px-2.5 py-1.5 rounded-lg border text-xs font-mono font-bold cursor-pointer ${
                          hintPosPick === pos
                            ? 'bg-[#F6D88B] text-[#2A1B12] border-[#F6D88B]'
                            : 'bg-[#2E1F16] text-[#E4D4B4] border-[#5A4030] hover:border-[#F6D88B]/60'
                        }`}
                      >
                        Slot {pos + 1}
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setPendingHintModal(null)}
                    className="px-3 py-1.5 rounded-lg bg-[#2A1B12] border border-[#5B4130] text-xs font-semibold text-[#E9D7B6] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={confirmApplyHint}
                    className="px-3.5 py-1.5 rounded-lg bg-[#167A51] hover:bg-[#116240] text-xs font-bold text-white cursor-pointer"
                  >
                    Spend {HINT_COSTS[pendingHintModal]} credit
                    {HINT_COSTS[pendingHintModal] > 1 ? 's' : ''}
                  </button>
                </div>
              </div>
            )}

            {/* Latest Smart Suggestion Card */}
            {roundState.pendingSuggestion && (
              <div className="rounded-xl bg-[#162738] border border-sky-400/50 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-sky-200 inline-flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5" />
                    {roundState.pendingSuggestion.isOnlySolution
                      ? 'Deduced Unique Solution'
                      : 'Smart Suggestion'}
                  </span>
                  <span className="text-[10px] text-sky-300/90 font-mono">
                    {roundState.pendingSuggestion.remainingCandidates} consistent
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5">
                    {roundState.pendingSuggestion.code.map((c, idx) => (
                      <GlossyPeg key={idx} color={c} size="xs" ariaLabel={PEG_MAP[c].label} />
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => loadSuggestedCode(roundState.pendingSuggestion!.code)}
                    className="px-2.5 py-1 rounded-lg bg-sky-500 hover:bg-sky-400 text-[#0B1927] text-xs font-bold cursor-pointer"
                  >
                    Load into Row
                  </button>
                </div>
                <p className="text-[10px] text-sky-200/80">
                  {roundState.pendingSuggestion.strategyLabel}
                </p>
              </div>
            )}

            {/* Compact Current-Round Hint History */}
            {roundState.hintHistory.length > 0 && (
              <div className="space-y-1 max-h-24 overflow-y-auto pr-1">
                {[...roundState.hintHistory].reverse().map((h) => (
                  <div
                    key={h.id}
                    className="text-[11px] text-[#E4D4B4] bg-[#24160F]/80 border border-[#493225] rounded-md px-2.5 py-1 flex items-center justify-between gap-2"
                  >
                    <span className="truncate">{h.summary}</span>
                    <span className="font-mono text-[10px] text-[#BFA888] shrink-0">-{h.cost}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Online Codemaker clue confirmation */}
        {isOnline && myRole === 'codemaker' && pendingGuess && hostSecret && (
          <div className="pt-3 border-t border-[#5A4030] space-y-2.5">
            {(() => {
              const { exact, partial } = evaluateGuess(hostSecret, pendingGuess.pegs);
              return (
                <p className="text-xs text-[#E4D4B4] text-center">
                  Clue for opponent:{' '}
                  <strong className="text-white">{exact} exact</strong> ·{' '}
                  <strong className="text-white">{partial} color</strong>
                </p>
              );
            })()}
            <button
              type="button"
              disabled={busy}
              onClick={() => void confirmOnlineScore()}
              className="w-full py-2.5 px-4 rounded-lg bg-[#167A51] text-white text-sm font-semibold hover:bg-[#116240] disabled:opacity-50 cursor-pointer"
            >
              {busy ? 'Sending clue...' : 'Send Clue'}
            </button>
          </div>
        )}

        {/* Online Game Over CTA */}
        {isOnline && isGameOver && (
          <div className="pt-3 border-t border-[#5A4030] text-center space-y-3">
            <p className="font-display text-xl font-semibold text-[#F6D88B]">{statusText}</p>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleOnlineRematch()}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#167A51] text-white text-sm font-semibold hover:bg-[#116240] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {room.rematchRoomId ? (
                <>
                  <Users className="w-4 h-4" />
                  Join rematch
                </>
              ) : (
                <>
                  <RotateCcw className="w-4 h-4" />
                  Play again
                </>
              )}
            </button>
          </div>
        )}

        {/* PAUSED OVERLAY */}
        {!isOnline && survivalRun?.status === 'paused' && (
          <div className="absolute inset-0 z-20 bg-[#140D08]/88 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="w-full max-w-xs rounded-2xl bg-[#2B1C13] border border-[#6E513F] p-5 text-center space-y-4 shadow-2xl">
              <Pause className="w-8 h-8 text-[#F6D88B] mx-auto" />
              <div>
                <h3 className="font-display text-2xl font-bold text-[#F6EBD4]">Paused</h3>
                <p className="text-xs text-[#CBB792] mt-1">
                  Round {survivalRun.currentRound} · Score {survivalRun.totalScore}
                </p>
              </div>
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={togglePause}
                  className="w-full py-2.5 rounded-xl bg-[#167A51] hover:bg-[#116240] text-white text-sm font-bold cursor-pointer"
                >
                  Resume Run
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSurvivalRun({ ...survivalRun, status: 'playing' });
                    setConfirmEndOpen(true);
                  }}
                  className="w-full py-2 rounded-xl bg-[#3A1E1B] border border-[#7A3B34] text-red-200 text-xs font-semibold cursor-pointer"
                >
                  End Run
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ROUND COMPLETE TRANSITION OVERLAY */}
        {!isOnline &&
          survivalRun?.status === 'round_complete' &&
          roundState?.scoreBreakdown &&
          roundState?.creditReward && (
            <div className="absolute inset-0 z-20 bg-[#140D08]/90 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="w-full max-w-sm rounded-2xl bg-[#2C1D14] border-2 border-[#F6D88B]/80 p-5 text-center space-y-4 shadow-2xl">
                <div className="space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-emerald-300">
                    Code Cracked!
                  </p>
                  <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-[#F6D88B]">
                    ROUND {survivalRun.completedRounds} COMPLETED!
                  </h3>
                </div>

                <div className="flex items-center justify-center gap-1.5 flex-wrap">
                  {roundState.secretCode.map((c, idx) => (
                    <GlossyPeg key={idx} color={c} size="sm" ariaLabel={PEG_MAP[c].label} />
                  ))}
                </div>

                {/* Score breakdown */}
                <div className="rounded-xl bg-[#1E130D] border border-[#4F3728] p-3 text-xs space-y-1.5">
                  <div className="flex justify-between text-[#DECBAE]">
                    <span>Base score</span>
                    <span className="font-mono font-semibold">
                      +{roundState.scoreBreakdown.baseScore}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#DECBAE]">
                    <span>
                      Efficiency bonus ({activeConfig.maxGuesses - roundState.scoreBreakdown.guessesUsed}{' '}
                      left)
                    </span>
                    <span className="font-mono font-semibold text-emerald-300">
                      +{roundState.scoreBreakdown.efficiencyBonus}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#DECBAE]">
                    <span>Hint penalty ({roundState.scoreBreakdown.creditsSpent} credits)</span>
                    <span className="font-mono font-semibold text-amber-300">
                      -{roundState.scoreBreakdown.hintPenalty}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#DECBAE]">
                    <span>Difficulty multiplier</span>
                    <span className="font-mono font-semibold">
                      ×{roundState.scoreBreakdown.multiplier.toFixed(1)}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm font-bold text-[#F6D88B] pt-1.5 border-t border-[#4B3325]">
                    <span>Round score</span>
                    <span className="font-mono">+{roundState.scoreBreakdown.roundScore}</span>
                  </div>
                </div>

                {/* Animated credit reward banner */}
                <div className="rounded-xl bg-emerald-950/70 border border-emerald-500/50 px-3 py-2 space-y-1">
                  <p className="font-mono text-sm font-extrabold text-emerald-300 tracking-wide">
                    {creditAnim || `+${roundState.creditReward.earned} HINT CREDITS`}
                  </p>
                  <p className="text-[10px] text-emerald-200/85">
                    {roundState.creditReward.reasons.join(' · ')}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 text-xs text-[#CBB792]">
                  <span>
                    Total Score:{' '}
                    <strong className="font-mono text-[#F6EBD4]">{survivalRun.totalScore}</strong>
                  </span>
                  <span>Next round in {advanceSecondsLeft}s</span>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleAdvanceNextRound}
                    className="flex-1 py-2.5 rounded-xl bg-[#167A51] hover:bg-[#116240] text-white text-sm font-bold cursor-pointer"
                  >
                    Next Round Now
                  </button>
                  <button
                    type="button"
                    onClick={confirmVoluntaryEnd}
                    className="px-3 py-2.5 rounded-xl bg-[#2A1B12] border border-[#5B4130] text-[#E4D4B4] text-xs font-semibold cursor-pointer"
                  >
                    End
                  </button>
                </div>
              </div>
            </div>
          )}

        {/* SURVIVAL ENDED SCREEN */}
        {!isOnline && survivalRun?.status === 'ended' && (
          <div className="absolute inset-0 z-20 bg-[#140D08]/92 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
            <div className="w-full max-w-sm rounded-2xl bg-[#2B1C13] border-2 border-[#7E5D46] p-5 text-center space-y-4 shadow-2xl">
              <div className="space-y-1.5">
                <DifficultyBadge difficulty={survivalRun.difficulty} />
                <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-[#F6D88B]">
                  SURVIVAL ENDED
                </h3>
                {survivalRun.endedVoluntarily && (
                  <p className="text-[11px] text-amber-300">
                    Run ended early — not counted as a victory.
                  </p>
                )}
              </div>

              {roundState && (
                <div className="space-y-1">
                  <p className="text-[10px] uppercase tracking-wider text-[#BFA888]">
                    Final round secret code
                  </p>
                  <div className="flex items-center justify-center gap-1.5 flex-wrap">
                    {roundState.secretCode.map((c, idx) => (
                      <GlossyPeg key={idx} color={c} size="sm" ariaLabel={PEG_MAP[c].label} />
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-[#1E130D] border border-[#4F3728] p-2.5">
                  <span className="block text-[10px] text-[#BFA888] uppercase">Rounds</span>
                  <span className="font-mono text-lg font-extrabold text-[#F6EBD4]">
                    {survivalRun.completedRounds}
                  </span>
                </div>
                <div className="rounded-lg bg-[#1E130D] border border-[#4F3728] p-2.5">
                  <span className="block text-[10px] text-[#BFA888] uppercase">Total Score</span>
                  <span className="font-mono text-lg font-extrabold text-[#F6D88B]">
                    {survivalRun.totalScore}
                  </span>
                </div>
                <div className="rounded-lg bg-[#1E130D] border border-[#4F3728] p-2.5">
                  <span className="block text-[10px] text-[#BFA888] uppercase">Guesses Used</span>
                  <span className="font-mono text-base font-bold text-[#F1E4C8]">
                    {survivalRun.totalGuessesUsed}
                  </span>
                </div>
                <div className="rounded-lg bg-[#1E130D] border border-[#4F3728] p-2.5">
                  <span className="block text-[10px] text-[#BFA888] uppercase">Hints Used</span>
                  <span className="font-mono text-base font-bold text-[#F1E4C8]">
                    {survivalRun.totalHintsUsed}
                  </span>
                </div>
              </div>

              <div className="rounded-lg bg-[#20140E] border border-[#563C2B] px-3 py-2 flex items-center justify-between text-xs">
                <span className="text-[#CBB792]">
                  Best Streak:{' '}
                  <strong className="font-mono text-[#F6EBD4]">{survivalRun.bestStreak}</strong>
                </span>
                <span className="text-[#CBB792]">
                  PB:{' '}
                  <strong className="font-mono text-emerald-300">
                    {getPersonalBest(survivalRun.difficulty)?.score ?? survivalRun.totalScore}
                  </strong>
                </span>
              </div>

              {liveDifficultyRank && (
                <div className="rounded-lg bg-[#342F31] border border-[#E6AD4B]/70 px-3 py-2 text-xs font-bold text-[#F6D88B] inline-flex items-center justify-center gap-1.5 w-full">
                  <Trophy className="w-3.5 h-3.5" />
                  Rank #{liveDifficultyRank.rank} of {liveDifficultyRank.total} on ColorCipher -{' '}
                  {COLORCIPHER_DIFFICULTIES[survivalRun.difficulty].label}
                </div>
              )}

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => startSurvivalRun(survivalRun.difficulty)}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#167A51] hover:bg-[#116240] text-white text-sm font-bold cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  Play Again
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={returnToDifficultySelector}
                    className="py-2 rounded-xl bg-[#2A1B12] border border-[#664A36] hover:border-[#E9C982] text-[#F1E4C8] text-xs font-semibold cursor-pointer"
                  >
                    Difficulty
                  </button>
                  {onViewLeaderboard ? (
                    <button
                      type="button"
                      onClick={() => onViewLeaderboard(survivalRun.difficulty)}
                      className="py-2 rounded-xl bg-[#3A2D1A] border border-[#A17C3D] hover:border-[#F6D88B] text-[#F6D88B] text-xs font-semibold cursor-pointer"
                    >
                      Leaderboard
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onBack}
                      className="py-2 rounded-xl bg-[#2A1B12] border border-[#664A36] text-[#F1E4C8] text-xs font-semibold cursor-pointer"
                    >
                      Menu
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Floating dragged peg following cursor/finger */}
      {drag && drag.moved && (
        <div
          className="fixed z-50 pointer-events-none"
          style={{
            left: drag.x,
            top: drag.y,
            transform: 'translate(-50%, -50%) scale(1.12)',
          }}
        >
          <div
            className="w-12 h-12 rounded-full"
            style={{
              background: `radial-gradient(circle at 32% 28%, rgba(255,255,255,0.72) 0%, rgba(255,255,255,0.16) 22%, ${PEG_MAP[drag.color].hex} 54%, ${PEG_MAP[drag.color].border} 100%)`,
              boxShadow: '0 10px 24px rgba(0,0,0,0.5), 0 0 0 2px rgba(246,216,139,0.75)',
            }}
          />
        </div>
      )}
    </div>
  );
}
