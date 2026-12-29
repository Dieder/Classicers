import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Delete, RotateCcw, Shuffle, Users } from 'lucide-react';
import type { User } from 'firebase/auth';
import { RoomLobbyBar } from '../../components/RoomLobbyBar';
import {
  CODE_LENGTH,
  MAX_TURNS,
  PEG_COLORS,
  PEG_MAP,
  chooseMastermindAiGuess,
  evaluateGuess,
  generateRandomSecret,
} from './logic';
import {
  createGameRoom,
  fetchMastermindSecret,
  linkRematchRoom,
  recordMatchResult,
  resignOrAbandonRoom,
  submitRoomMove,
} from '../../lib/firestoreService';
import { sfx } from '../../lib/sound';
import type {
  GameRoom,
  MastermindGuess,
  MastermindState,
  PegColor,
} from '../../types/game';

interface MastermindGameProps {
  user: User;
  mode: 'ai' | 'room';
  aiRole?: 'codebreaker' | 'codemaker';
  room?: GameRoom<MastermindState> | null;
  onBack: () => void;
  onOpenRoom: (roomId: string) => void;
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

const COLOR_ORDER: PegColor[] = PEG_COLORS.map((p) => p.id);

function nextCycleColor(current: PegColor | null): PegColor {
  if (!current) return COLOR_ORDER[0];
  const idx = COLOR_ORDER.indexOf(current);
  return COLOR_ORDER[(idx + 1) % COLOR_ORDER.length];
}

function GlossyPeg({
  color,
  size = 'md',
  highlighted = false,
  dimmed = false,
  showGlyph = false,
  ariaLabel,
  onClick,
  onPointerDown,
  holeIndex,
  isSecretHole = false,
}: {
  color: PegColor | null;
  size?: 'sm' | 'md' | 'lg';
  highlighted?: boolean;
  dimmed?: boolean;
  showGlyph?: boolean;
  ariaLabel?: string;
  onClick?: () => void;
  onPointerDown?: (e: React.PointerEvent<HTMLElement>) => void;
  holeIndex?: number;
  isSecretHole?: boolean;
}) {
  const dims =
    size === 'lg'
      ? 'w-12 h-12 sm:w-14 sm:h-14 text-base'
      : size === 'md'
        ? 'w-10 h-10 sm:w-11 sm:h-11 text-sm'
        : 'w-8 h-8 text-xs';

  const dataAttrs =
    holeIndex !== undefined
      ? isSecretHole
        ? { 'data-mm-secret-index': String(holeIndex) }
        : { 'data-mm-hole-index': String(holeIndex) }
      : {};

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
        boxShadow: highlighted
          ? `0 0 0 3px #F6D88B, 0 6px 14px rgba(0,0,0,0.45), inset 0 -3px 6px rgba(0,0,0,0.35)`
          : `0 4px 8px rgba(0,0,0,0.42), inset 0 -3px 6px rgba(0,0,0,0.32)`,
      }}
      className={`${dims} rounded-full flex items-center justify-center font-bold select-none transition-transform duration-150 shrink-0 ${
        dimmed ? 'opacity-35 scale-90' : 'opacity-100'
      } ${
        interactive
          ? 'cursor-grab active:cursor-grabbing hover:scale-105'
          : 'cursor-default'
      }`}
    >
      {showGlyph ? <span className="drop-shadow-sm">{meta.glyph}</span> : null}
    </button>
  );
}

export function MastermindGame({
  user,
  mode,
  aiRole = 'codebreaker',
  room,
  onBack,
  onOpenRoom,
}: MastermindGameProps) {
  const isOnline = mode === 'room' && !!room;
  const isHost = isOnline ? room.hostId === user.uid : aiRole === 'codemaker';
  const myRole: 'codemaker' | 'codebreaker' = isOnline
    ? isHost
      ? 'codemaker'
      : 'codebreaker'
    : aiRole;
  const opponentName = isOnline
    ? (isHost ? room.guestName : room.hostName) || 'Waiting for player'
    : 'House AI';

  // Local AI state
  const [aiSecret, setAiSecret] = useState<PegColor[]>(() => generateRandomSecret());
  const [codemakerReady, setCodemakerReady] = useState(aiRole !== 'codemaker');
  const [aiGuesses, setAiGuesses] = useState<MastermindGuess[]>([]);
  const [aiStatus, setAiStatus] = useState<'playing' | 'cracked' | 'failed'>('playing');

  // Protected host secret loaded from Firestore subcollection
  const [hostSecret, setHostSecret] = useState<PegColor[] | null>(null);
  const [draft, setDraft] = useState<(PegColor | null)[]>([null, null, null, null]);
  const [busy, setBusy] = useState(false);

  // Unified mouse/touch drag state
  const [drag, setDrag] = useState<ActiveDrag | null>(null);
  const [hoveredHole, setHoveredHole] = useState<number | null>(null);
  const dragRef = useRef<ActiveDrag | null>(null);
  const skipClickRef = useRef(false);
  const recordedRef = useRef<string | null>(null);

  const guesses = isOnline ? room.state.guesses : aiGuesses;
  const pendingGuessIdx = guesses.findIndex((g) => !g.scored);
  const pendingGuess = pendingGuessIdx >= 0 ? guesses[pendingGuessIdx] : null;
  const maxTurns = isOnline ? room.state.maxTurns || MAX_TURNS : MAX_TURNS;

  const isGameOver = isOnline
    ? room.status === 'finished' || room.status === 'abandoned'
    : aiStatus !== 'playing';

  const isPickingSecret = !isOnline && myRole === 'codemaker' && !codemakerReady;
  const canEditDraft =
    !isGameOver &&
    myRole === 'codebreaker' &&
    pendingGuess === null &&
    (!isOnline || room.status === 'playing');
  const canInteractPalette = isPickingSecret || canEditDraft;

  const attemptsLeft = Math.max(0, maxTurns - guesses.length);

  const revealedSecret: PegColor[] | null = isOnline
    ? room.state.revealedSecret.length === 4
      ? (room.state.revealedSecret as PegColor[])
      : myRole === 'codemaker'
        ? hostSecret
        : null
    : myRole === 'codemaker' || isGameOver
      ? aiSecret
      : null;

  // Fetch host secret in online Mastermind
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
    if (recordedRef.current === room.id) return;
    recordedRef.current = room.id;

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

  // Automated AI codebreaker when human is Codemaker
  useEffect(() => {
    if (isOnline || myRole !== 'codemaker' || !codemakerReady || aiStatus !== 'playing') return;
    const timer = window.setTimeout(() => {
      const nextPegs = chooseMastermindAiGuess(aiGuesses);
      const { exact, partial } = evaluateGuess(aiSecret, nextPegs);
      const entry: MastermindGuess = { pegs: nextPegs, exact, partial, scored: true };
      const nextHistory = [...aiGuesses, entry];
      setAiGuesses(nextHistory);
      sfx.place();

      if (exact === CODE_LENGTH) {
        setAiStatus('cracked');
        sfx.lose();
        void recordMatchResult({
          user,
          gameType: 'mastermind',
          mode: 'ai',
          difficulty: 'codemaker',
          opponentName: 'House AI',
          result: 'loss',
          scoreLabel: `AI cracked it in ${nextHistory.length}/${MAX_TURNS}`,
        });
      } else if (nextHistory.length >= MAX_TURNS) {
        setAiStatus('failed');
        sfx.win();
        void recordMatchResult({
          user,
          gameType: 'mastermind',
          mode: 'ai',
          difficulty: 'codemaker',
          opponentName: 'House AI',
          result: 'win',
          scoreLabel: 'Code held all 10 turns',
        });
      }
    }, 650);
    return () => window.clearTimeout(timer);
  }, [isOnline, myRole, codemakerReady, aiStatus, aiGuesses, aiSecret, user]);

  const setHoleColor = useCallback(
    (index: number, color: PegColor) => {
      if (isPickingSecret) {
        setAiSecret((prev) => {
          const next = [...prev];
          next[index] = color;
          return next;
        });
        sfx.place();
        return;
      }
      if (!canEditDraft) return;
      setDraft((prev) => {
        const next = [...prev];
        next[index] = color;
        return next;
      });
      sfx.place();
    },
    [isPickingSecret, canEditDraft],
  );

  const swapOrMoveHole = useCallback(
    (fromIndex: number, toIndex: number) => {
      if (fromIndex === toIndex) return;
      if (isPickingSecret) {
        setAiSecret((prev) => {
          const next = [...prev];
          [next[fromIndex], next[toIndex]] = [next[toIndex], next[fromIndex]];
          return next;
        });
        sfx.place();
        return;
      }
      if (!canEditDraft) return;
      setDraft((prev) => {
        const next = [...prev];
        [next[fromIndex], next[toIndex]] = [next[toIndex], next[fromIndex]];
        return next;
      });
      sfx.place();
    },
    [isPickingSecret, canEditDraft],
  );

  const cycleHoleColor = useCallback(
    (index: number) => {
      if (isPickingSecret) {
        setAiSecret((prev) => {
          const next = [...prev];
          next[index] = nextCycleColor(prev[index]);
          return next;
        });
        sfx.select();
        return;
      }
      if (!canEditDraft) return;
      setDraft((prev) => {
        const next = [...prev];
        next[index] = nextCycleColor(prev[index]);
        return next;
      });
      sfx.select();
    },
    [isPickingSecret, canEditDraft],
  );

  const quickPlaceColor = useCallback(
    (color: PegColor) => {
      if (isPickingSecret) {
        setAiSecret((prev) => [...prev.slice(1), color]);
        sfx.select();
        return;
      }
      if (!canEditDraft) return;
      setDraft((prev) => {
        const emptyIdx = prev.findIndex((v) => v === null);
        if (emptyIdx === -1) return prev;
        const next = [...prev];
        next[emptyIdx] = color;
        return next;
      });
      sfx.select();
    },
    [isPickingSecret, canEditDraft],
  );

  const findHoleAtPoint = useCallback(
    (clientX: number, clientY: number): number | null => {
      if (typeof document === 'undefined') return null;
      const attr = isPickingSecret ? 'data-mm-secret-index' : 'data-mm-hole-index';
      const elements = document.elementsFromPoint(clientX, clientY);
      for (const el of elements) {
        const node = el.closest(`[${attr}]`);
        if (node) {
          const raw = node.getAttribute(attr);
          if (raw !== null) {
            const parsed = Number.parseInt(raw, 10);
            if (!Number.isNaN(parsed) && parsed >= 0 && parsed < CODE_LENGTH) {
              return parsed;
            }
          }
        }
      }
      return null;
    },
    [isPickingSecret],
  );

  // Global pointer listeners for smooth mouse & touch drag-and-drop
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
      if (moved) {
        setHoveredHole(findHoleAtPoint(e.clientX, e.clientY));
      }
    };

    const handleUp = (e: PointerEvent) => {
      const current = dragRef.current;
      dragRef.current = null;
      setDrag(null);
      setHoveredHole(null);

      if (!current) return;

      if (!current.moved) {
        // Treat short tap/click cleanly without double-firing onClick
        skipClickRef.current = true;
        window.setTimeout(() => {
          skipClickRef.current = false;
        }, 0);
        if (current.source === 'slot' && current.fromIndex !== undefined) {
          cycleHoleColor(current.fromIndex);
        } else {
          quickPlaceColor(current.color);
        }
        return;
      }

      skipClickRef.current = true;
      window.setTimeout(() => {
        skipClickRef.current = false;
      }, 0);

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
    if (!canInteractPalette || e.button > 0) return;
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
    if (!canInteractPalette || e.button > 0) return;
    if (!color) {
      // Empty hole simply cycles immediately on click
      return;
    }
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
    setDraft([null, null, null, null]);
  }

  function undoSlot() {
    const filledIdx = [...draft].reverse().findIndex((v) => v !== null);
    if (filledIdx < 0) return;
    const realIdx = CODE_LENGTH - 1 - filledIdx;
    setDraft((prev) => {
      const next = [...prev];
      next[realIdx] = null;
      return next;
    });
  }

  const canCodebreakerSubmit =
    canEditDraft &&
    draft.every((v) => v !== null) &&
    (!isOnline || room.turnUid === user.uid);

  async function submitGuess() {
    if (!canCodebreakerSubmit) return;
    const pegs = draft as PegColor[];

    if (isOnline) {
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

    const { exact, partial } = evaluateGuess(aiSecret, pegs);
    const nextGuesses: MastermindGuess[] = [
      ...aiGuesses,
      { pegs, exact, partial, scored: true },
    ];
    setAiGuesses(nextGuesses);
    clearDraft();
    sfx.place();

    if (exact === CODE_LENGTH) {
      setAiStatus('cracked');
      sfx.win();
      void recordMatchResult({
        user,
        gameType: 'mastermind',
        mode: 'ai',
        difficulty: 'codebreaker',
        opponentName: 'House AI',
        result: 'win',
        scoreLabel: `Cracked in ${nextGuesses.length}/${MAX_TURNS}`,
      });
    } else if (nextGuesses.length >= MAX_TURNS) {
      setAiStatus('failed');
      sfx.lose();
      void recordMatchResult({
        user,
        gameType: 'mastermind',
        mode: 'ai',
        difficulty: 'codebreaker',
        opponentName: 'House AI',
        result: 'loss',
        scoreLabel: 'Out of guesses',
      });
    }
  }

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

  function restartAi() {
    setAiSecret(generateRandomSecret());
    setAiGuesses([]);
    setAiStatus('playing');
    setCodemakerReady(aiRole !== 'codemaker');
    clearDraft();
  }

  async function handleRematch() {
    if (!isOnline) {
      restartAi();
      return;
    }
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

  let statusText = '';
  if (isOnline) {
    if (room.status === 'waiting') statusText = 'Waiting for Codebreaker';
    else if (room.status === 'abandoned') statusText = 'Table closed';
    else if (room.status === 'finished') statusText = room.winReason || 'Match finished';
    else if (pendingGuess) {
      statusText = myRole === 'codemaker' ? 'Confirm clue pegs' : 'Waiting for clue...';
    } else {
      statusText = myRole === 'codebreaker' ? `Attempt ${guesses.length + 1} of ${maxTurns}` : `Waiting for ${opponentName}`;
    }
  } else if (isPickingSecret) {
    statusText = 'Set your 4-peg secret code';
  } else if (aiStatus === 'cracked') {
    statusText = myRole === 'codebreaker' ? `Cracked in ${guesses.length}!` : `AI cracked it in ${guesses.length}`;
  } else if (aiStatus === 'failed') {
    statusText = myRole === 'codebreaker' ? 'Out of attempts' : 'Your code held!';
  } else {
    statusText = myRole === 'codebreaker' ? `Attempts left: ${attemptsLeft}` : 'AI is thinking...';
  }

  return (
    <div className="max-w-lg mx-auto">
      <RoomLobbyBar
        title="Mastermind"
        subtitle={
          isOnline
            ? `Room ${room.id} · ${myRole === 'codemaker' ? 'Codemaker' : 'Codebreaker'}`
            : `vs House AI · ${myRole === 'codemaker' ? 'Codemaker' : 'Codebreaker'}`
        }
        room={room}
        statusText={statusText}
        canResign={isOnline && (room.status === 'waiting' || room.status === 'playing')}
        onBack={onBack}
        onResign={isOnline ? () => void resignOrAbandonRoom({ room, userUid: user.uid }) : undefined}
      />

      {/* Focused single-column board */}
      <div className="walnut-frame rounded-2xl p-4 sm:p-5 shadow-2xl space-y-4">
        {/* Top bar: Secret code + compact legend */}
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#5A4030]">
          <div className="flex items-center gap-2.5">
            {Array.from({ length: CODE_LENGTH }).map((_, idx) => {
              if (isPickingSecret) {
                return (
                  <GlossyPeg
                    key={idx}
                    color={aiSecret[idx]}
                    size="md"
                    isSecretHole
                    holeIndex={idx}
                    highlighted={hoveredHole === idx}
                    dimmed={Boolean(drag?.moved && drag.source === 'slot' && drag.fromIndex === idx)}
                    onPointerDown={(e) => startSlotDrag(idx, aiSecret[idx], e)}
                    onClick={() => handleHoleClick(idx)}
                    ariaLabel={`Secret slot ${idx + 1}: ${PEG_MAP[aiSecret[idx]].label}. Drag to swap or click to change color.`}
                  />
                );
              }
              const color = revealedSecret ? revealedSecret[idx] : null;
              if (color) {
                return (
                  <GlossyPeg
                    key={idx}
                    color={color}
                    size="md"
                    ariaLabel={`Secret peg ${idx + 1}: ${PEG_MAP[color].label}`}
                  />
                );
              }
              return (
                <div
                  key={idx}
                  className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#1C120C] border border-[#6E513F] flex items-center justify-center text-[#D8B978] font-mono text-sm font-bold shadow-inner"
                  aria-label="Hidden peg"
                >
                  ?
                </div>
              );
            })}
          </div>

          <div className="text-right space-y-1 shrink-0">
            <p className="text-xs font-semibold text-[#F1E4C8]">
              {isPickingSecret ? 'Your secret' : revealedSecret ? 'Secret code' : 'Hidden code'}
            </p>
            <div className="flex items-center justify-end gap-2 text-[11px] text-[#CBB792]">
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

        {/* Codemaker secret controls */}
        {isPickingSecret && (
          <div className="flex items-center justify-between gap-2 pb-2">
            <button
              type="button"
              onClick={() => setAiSecret(generateRandomSecret())}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#2A1B12] border border-[#664A36] text-xs font-medium text-[#E9D7B6] hover:border-[#E9C982] cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5" />
              Random
            </button>
            <button
              type="button"
              onClick={() => setCodemakerReady(true)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-lg bg-[#167A51] text-white text-sm font-semibold hover:bg-[#116240] cursor-pointer"
            >
              <Check className="w-4 h-4" />
              Lock Code & Start
            </button>
          </div>
        )}

        {/* Attempt rows */}
        <div className="space-y-1.5">
          {Array.from({ length: maxTurns }).map((_, rowIdx) => {
            const entry = guesses[rowIdx];
            const isActiveRow =
              !entry &&
              rowIdx === guesses.length &&
              myRole === 'codebreaker' &&
              !isGameOver &&
              (!isOnline || room.status === 'playing');

            return (
              <div
                key={rowIdx}
                className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl transition-all ${
                  isActiveRow
                    ? 'bg-[#4D3425] ring-1 ring-[#E9C982]/60 shadow-md'
                    : 'bg-[#2E1F16]/85'
                }`}
              >
                <span className="font-mono text-xs text-[#BFA888] w-5 text-center tabular-nums">
                  {rowIdx + 1}
                </span>

                <div className="flex items-center gap-2 sm:gap-3">
                  {Array.from({ length: CODE_LENGTH }).map((_, colIdx) => {
                    if (entry) {
                      return (
                        <GlossyPeg
                          key={colIdx}
                          color={entry.pegs[colIdx]}
                          size="md"
                          ariaLabel={`Attempt ${rowIdx + 1}, slot ${colIdx + 1}: ${PEG_MAP[entry.pegs[colIdx]].label}`}
                        />
                      );
                    }
                    if (isActiveRow) {
                      const pegColor = draft[colIdx];
                      return (
                        <GlossyPeg
                          key={colIdx}
                          color={pegColor}
                          size="md"
                          holeIndex={colIdx}
                          highlighted={hoveredHole === colIdx}
                          dimmed={Boolean(drag?.moved && drag.source === 'slot' && drag.fromIndex === colIdx)}
                          onPointerDown={(e) => startSlotDrag(colIdx, pegColor, e)}
                          onClick={() => handleHoleClick(colIdx)}
                          ariaLabel={
                            pegColor
                              ? `Slot ${colIdx + 1}: ${PEG_MAP[pegColor].label}. Click to change color or drag to swap.`
                              : `Empty slot ${colIdx + 1}. Drop a color here or click to fill.`
                          }
                        />
                      );
                    }
                    return <GlossyPeg key={colIdx} color={null} size="md" />;
                  })}
                </div>

                {/* Right side: Submit button when active row is filled, else 2×2 key pegs */}
                {isActiveRow && canCodebreakerSubmit ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void submitGuess()}
                    aria-label="Submit attempt"
                    className="w-11 h-10 rounded-lg bg-[#167A51] hover:bg-[#116240] active:scale-95 text-white flex items-center justify-center shadow-md transition-all cursor-pointer disabled:opacity-50"
                  >
                    <Check className="w-5 h-5" />
                  </button>
                ) : (
                  <div
                    className="grid grid-cols-2 gap-1 w-11 h-10 p-1.5 rounded-lg bg-[#20140E] border border-[#432E21] place-items-center"
                    aria-label={
                      entry?.scored
                        ? `${entry.exact} exact, ${entry.partial} color only`
                        : 'Feedback pegs'
                    }
                  >
                    {Array.from({ length: 4 }).map((_, kIdx) => {
                      let pegClass = 'bg-[#3C2A1F]';
                      if (entry?.scored) {
                        if (kIdx < entry.exact) pegClass = 'bg-[#111111] ring-1 ring-[#E9C982]';
                        else if (kIdx < entry.exact + entry.partial) pegClass = 'bg-[#F5F1E6]';
                      }
                      return <span key={kIdx} className={`w-2.5 h-2.5 rounded-full ${pegClass}`} />;
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Bottom tactile color tray — drag directly to holes or click a hole to cycle */}
        {canInteractPalette && (
          <div className="pt-3 border-t border-[#5A4030] space-y-3">
            <div className="flex items-center justify-between text-xs text-[#E4D4B4]">
              <span className="font-medium">
                {isPickingSecret
                  ? 'Drag colors onto your secret code'
                  : 'Drag colors to holes · Click a hole to change'}
              </span>
              {!isPickingSecret && (
                <span className="font-mono font-semibold text-[#F6D88B] tabular-nums">
                  {attemptsLeft} left
                </span>
              )}
            </div>

            <div className="flex items-center justify-center gap-2.5 sm:gap-3.5 py-1">
              {PEG_COLORS.map((p) => (
                <GlossyPeg
                  key={p.id}
                  color={p.id}
                  size="lg"
                  showGlyph={false}
                  onPointerDown={(e) => startPaletteDrag(p.id, e)}
                  ariaLabel={`${p.label} peg. Drag onto an attempt hole or tap to place.`}
                />
              ))}
            </div>

            {!isPickingSecret && (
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
            )}
          </div>
        )}

        {/* Codemaker online clue confirmation */}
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

        {/* Game Over CTA */}
        {isGameOver && (
          <div className="pt-3 border-t border-[#5A4030] text-center space-y-3">
            <p className="font-display text-xl font-semibold text-[#F6D88B]">
              {statusText}
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleRematch()}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#167A51] text-white text-sm font-semibold hover:bg-[#116240] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {isOnline && room.rematchRoomId ? (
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
