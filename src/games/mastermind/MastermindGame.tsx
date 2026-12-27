import { useEffect, useRef, useState } from 'react';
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

function PegCircle({
  color,
  size = 'md',
  active = false,
  onClick,
  ariaLabel,
}: {
  color: PegColor | null;
  size?: 'sm' | 'md' | 'lg';
  active?: boolean;
  onClick?: () => void;
  ariaLabel?: string;
}) {
  const dims =
    size === 'lg'
      ? 'w-11 h-11 text-sm'
      : size === 'md'
        ? 'w-9 h-9 text-xs'
        : 'w-7 h-7 text-[11px]';

  if (!color) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={!onClick}
        aria-label={ariaLabel ?? 'Empty peg slot'}
        className={`${dims} rounded-full bg-[#2B1D14] border-2 ${
          active ? 'border-[#E9C982] ring-2 ring-[#E9C982]/40' : 'border-[#4E3628]'
        } transition-transform ${onClick ? 'cursor-pointer hover:border-[#C5A568]' : 'cursor-default'}`}
      />
    );
  }

  const meta = PEG_MAP[color];
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      aria-label={ariaLabel ?? meta.label}
      style={{
        backgroundColor: meta.hex,
        borderColor: active ? '#E9C982' : meta.border,
        color: meta.text,
      }}
      className={`${dims} rounded-full border-2 flex items-center justify-center font-bold shadow-sm transition-transform animate-piece-pop ${
        active ? 'ring-2 ring-[#E9C982]/50 scale-105' : ''
      } ${onClick ? 'cursor-pointer' : 'cursor-default'}`}
    >
      {meta.glyph}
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
  const [selectedSlot, setSelectedSlot] = useState(0);
  const [busy, setBusy] = useState(false);

  const recordedRef = useRef<string | null>(null);

  const guesses = isOnline ? room.state.guesses : aiGuesses;
  const pendingGuessIdx = guesses.findIndex((g) => !g.scored);
  const pendingGuess = pendingGuessIdx >= 0 ? guesses[pendingGuessIdx] : null;
  const maxTurns = isOnline ? room.state.maxTurns || MAX_TURNS : MAX_TURNS;

  const isGameOver = isOnline
    ? room.status === 'finished' || room.status === 'abandoned'
    : aiStatus !== 'playing';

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

  function pickColor(color: PegColor) {
    if (!isOnline && myRole === 'codemaker' && !codemakerReady) {
      const next = [...aiSecret];
      next[selectedSlot] = color;
      setAiSecret(next);
      setSelectedSlot((s) => (s + 1) % CODE_LENGTH);
      sfx.select();
      return;
    }

    setDraft((prev) => {
      const next = [...prev];
      next[selectedSlot] = color;
      return next;
    });
    setSelectedSlot((s) => (s + 1) % CODE_LENGTH);
    sfx.select();
  }

  function clearDraft() {
    setDraft([null, null, null, null]);
    setSelectedSlot(0);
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
    setSelectedSlot(realIdx);
  }

  const canCodebreakerSubmit =
    !isGameOver &&
    myRole === 'codebreaker' &&
    draft.every((v) => v !== null) &&
    pendingGuess === null &&
    (!isOnline || (room.status === 'playing' && room.turnUid === user.uid));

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
      statusText = myRole === 'codemaker' ? 'Confirm feedback pegs for latest guess' : 'Waiting for Codemaker to score guess';
    } else {
      statusText = myRole === 'codebreaker' ? `Submit guess ${guesses.length + 1} of ${maxTurns}` : `Waiting for ${opponentName} to guess`;
    }
  } else if (myRole === 'codemaker' && !codemakerReady) {
    statusText = 'Pick your 4-peg secret code';
  } else if (aiStatus === 'cracked') {
    statusText = myRole === 'codebreaker' ? `Cracked in ${guesses.length} tries!` : `AI cracked your code in ${guesses.length} tries`;
  } else if (aiStatus === 'failed') {
    statusText = myRole === 'codebreaker' ? 'Out of guesses — code revealed' : 'Your code held all 10 turns!';
  } else {
    statusText = myRole === 'codebreaker' ? `Guess ${guesses.length + 1} of ${maxTurns}` : 'AI is deducing your code...';
  }

  return (
    <div className="max-w-5xl mx-auto">
      <RoomLobbyBar
        title="Mastermind"
        subtitle={
          isOnline
            ? `Room ${room.id} · You are ${myRole === 'codemaker' ? 'Codemaker' : 'Codebreaker'}`
            : `vs House AI · ${myRole === 'codemaker' ? 'You make the code' : 'Crack the code'}`
        }
        room={room}
        statusText={statusText}
        canResign={isOnline && (room.status === 'waiting' || room.status === 'playing')}
        onBack={onBack}
        onResign={isOnline ? () => void resignOrAbandonRoom({ room, userUid: user.uid }) : undefined}
      />

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,520px)_1fr] gap-8 items-start">
        {/* Walnut pegboard */}
        <div className="felt-surface p-5 sm:p-7 rounded-2xl shadow-inner flex justify-center">
          <div className="walnut-frame w-full max-w-md rounded-xl p-4 sm:p-5 shadow-2xl">
            {/* Hidden code shield */}
            <div className="flex items-center justify-between pb-4 mb-4 border-b border-[#5A4030]">
              <div className="flex items-center gap-2.5">
                {Array.from({ length: CODE_LENGTH }).map((_, idx) => {
                  const color = revealedSecret ? revealedSecret[idx] : null;
                  if (color) {
                    return <PegCircle key={idx} color={color} size="md" ariaLabel={`Secret peg ${idx + 1}: ${PEG_MAP[color].label}`} />;
                  }
                  return (
                    <div
                      key={idx}
                      className="w-9 h-9 rounded-full bg-[#241811] border border-[#6E513F] flex items-center justify-center text-[#C5A568] font-mono text-sm font-semibold"
                      aria-label="Hidden peg"
                    >
                      ?
                    </div>
                  );
                })}
              </div>
              <span className="text-xs font-medium text-[#D8C5A2] whitespace-nowrap">
                {revealedSecret ? (myRole === 'codemaker' && !isGameOver ? 'Your code' : 'Secret code') : 'Hidden code'}
              </span>
            </div>

            {/* 10 guess rows (bottom-up visually feels great, or top-down numbered 1..10) */}
            <div className="space-y-2">
              {Array.from({ length: maxTurns }).map((_, rowIdx) => {
                const entry = guesses[rowIdx];
                const isActiveInput =
                  !entry &&
                  rowIdx === guesses.length &&
                  myRole === 'codebreaker' &&
                  !isGameOver &&
                  (!isOnline || room.status === 'playing');

                return (
                  <div
                    key={rowIdx}
                    className={`flex items-center justify-between px-3 py-2 rounded-lg transition-colors ${
                      isActiveInput ? 'bg-[#4E3527]' : 'bg-[#332218]'
                    }`}
                  >
                    <span className="font-mono text-xs text-[#BFA888] w-5 tabular-nums">
                      {rowIdx + 1}
                    </span>

                    <div className="flex items-center gap-2.5">
                      {Array.from({ length: CODE_LENGTH }).map((_, colIdx) => {
                        if (entry) {
                          return <PegCircle key={colIdx} color={entry.pegs[colIdx]} size="md" />;
                        }
                        if (isActiveInput) {
                          return (
                            <PegCircle
                              key={colIdx}
                              color={draft[colIdx]}
                              size="md"
                              active={selectedSlot === colIdx}
                              onClick={() => setSelectedSlot(colIdx)}
                              ariaLabel={`Draft slot ${colIdx + 1}`}
                            />
                          );
                        }
                        return <PegCircle key={colIdx} color={null} size="md" />;
                      })}
                    </div>

                    {/* 2x2 feedback key pegs */}
                    <div
                      className="grid grid-cols-2 gap-1 w-9 h-9 p-1.5 rounded-md bg-[#261811]"
                      aria-label={
                        entry?.scored
                          ? `${entry.exact} exact, ${entry.partial} color only`
                          : 'Feedback pegs'
                      }
                    >
                      {Array.from({ length: 4 }).map((_, kIdx) => {
                        let pegClass = 'bg-[#4A3528]';
                        if (entry?.scored) {
                          if (kIdx < entry.exact) pegClass = 'bg-[#111111] ring-1 ring-[#E9C982]';
                          else if (kIdx < entry.exact + entry.partial) pegClass = 'bg-[#F5F1E6]';
                        }
                        return <span key={kIdx} className={`w-2.5 h-2.5 rounded-full ${pegClass}`} />;
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right controls panel */}
        <aside className="space-y-5">
          {/* Codemaker initial setup for AI mode */}
          {!isOnline && myRole === 'codemaker' && !codemakerReady && (
            <div className="bg-white border border-[#D4CEC1] rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold text-[#17201C]">
                  Your secret code
                </h2>
                <button
                  type="button"
                  onClick={() => setAiSecret(generateRandomSecret())}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#0F4C35] hover:underline cursor-pointer"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  Randomize
                </button>
              </div>
              <div className="flex items-center gap-3">
                {aiSecret.map((c, idx) => (
                  <PegCircle
                    key={idx}
                    color={c}
                    size="lg"
                    active={selectedSlot === idx}
                    onClick={() => setSelectedSlot(idx)}
                  />
                ))}
              </div>
              <div className="grid grid-cols-3 gap-2">
                {PEG_COLORS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => pickColor(p.id)}
                    className="flex items-center gap-2 px-2.5 py-2 rounded-lg border border-[#D4CEC1] hover:border-[#0F4C35] text-xs font-medium text-[#17201C] cursor-pointer"
                  >
                    <span
                      className="w-4 h-4 rounded-full border shrink-0 flex items-center justify-center text-[9px] font-bold"
                      style={{ backgroundColor: p.hex, borderColor: p.border, color: p.text }}
                    >
                      {p.glyph}
                    </span>
                    {p.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setCodemakerReady(true)}
                className="w-full py-2.5 px-4 rounded-lg bg-[#0F4C35] text-white text-sm font-semibold hover:bg-[#0B3A28] transition-colors cursor-pointer"
              >
                Lock Code & Start AI
              </button>
            </div>
          )}

          {/* Codebreaker palette */}
          {myRole === 'codebreaker' && !isGameOver && (!isOnline || room.status === 'playing') && (
            <div className="bg-white border border-[#D4CEC1] rounded-xl p-5 space-y-4">
              <h2 className="font-display text-lg font-semibold text-[#17201C]">
                Select peg colors
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {PEG_COLORS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => pickColor(p.id)}
                    disabled={pendingGuess !== null}
                    className="flex items-center gap-2 px-3 py-2.5 rounded-lg bg-[#F9F7F2] border border-[#D4CEC1] hover:border-[#0F4C35] disabled:opacity-50 text-xs font-medium text-[#17201C] cursor-pointer"
                  >
                    <span
                      className="w-5 h-5 rounded-full border shrink-0 flex items-center justify-center text-[10px] font-bold"
                      style={{ backgroundColor: p.hex, borderColor: p.border, color: p.text }}
                    >
                      {p.glyph}
                    </span>
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={undoSlot}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border border-[#D4CEC1] text-xs font-medium text-[#2F3B35] hover:border-[#0F4C35] cursor-pointer"
                >
                  <Delete className="w-3.5 h-3.5" />
                  Undo
                </button>
                <button
                  type="button"
                  onClick={clearDraft}
                  className="px-3 py-2.5 rounded-lg border border-[#D4CEC1] text-xs font-medium text-[#2F3B35] hover:border-[#0F4C35] cursor-pointer"
                >
                  Clear
                </button>
                <button
                  type="button"
                  disabled={!canCodebreakerSubmit || busy}
                  onClick={() => void submitGuess()}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-lg bg-[#0F4C35] text-white text-sm font-semibold hover:bg-[#0B3A28] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  {busy ? 'Sending...' : 'Submit guess'}
                </button>
              </div>
            </div>
          )}

          {/* Codemaker online clue confirmation */}
          {isOnline && myRole === 'codemaker' && pendingGuess && hostSecret && (
            <div className="bg-white border border-[#D4CEC1] rounded-xl p-5 space-y-3">
              <h2 className="font-display text-lg font-semibold text-[#17201C]">
                Score opponent’s guess
              </h2>
              {(() => {
                const { exact, partial } = evaluateGuess(hostSecret, pendingGuess.pegs);
                return (
                  <p className="text-sm text-[#4D5A54]">
                    Computed clue:{' '}
                    <span className="font-semibold text-[#17201C]">{exact} exact</span> (black) ·{' '}
                    <span className="font-semibold text-[#17201C]">{partial} color only</span> (white)
                  </p>
                );
              })()}
              <button
                type="button"
                disabled={busy}
                onClick={() => void confirmOnlineScore()}
                className="w-full py-2.5 px-4 rounded-lg bg-[#0F4C35] text-white text-sm font-semibold hover:bg-[#0B3A28] disabled:opacity-50 cursor-pointer"
              >
                {busy ? 'Sending clue...' : 'Confirm & Send Clue'}
              </button>
            </div>
          )}

          {/* Clue key legend */}
          <div className="bg-white border border-[#D4CEC1] rounded-xl p-5 space-y-3 text-sm">
            <h2 className="font-display text-lg font-semibold text-[#17201C]">Key pegs</h2>
            <div className="flex items-center gap-3">
              <span className="w-3.5 h-3.5 rounded-full bg-[#111111] ring-1 ring-[#D4AF63] shrink-0" />
              <span className="text-[#2F3B35]">
                <strong>Black peg:</strong> Right color in the exact slot
              </span>
            </div>
            <div className="flex items-center gap-3">
              <span className="w-3.5 h-3.5 rounded-full bg-[#F5F1E6] border border-[#9E9584] shrink-0" />
              <span className="text-[#2F3B35]">
                <strong>White peg:</strong> Right color in a different slot
              </span>
            </div>
            <p className="text-xs text-[#64706A] pt-1">
              Key peg order does not correspond to slot order. Duplicate colors are allowed.
            </p>
          </div>

          {isGameOver && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleRematch()}
              className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-lg bg-[#0F4C35] text-white text-sm font-semibold hover:bg-[#0B3A28] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {isOnline && room.rematchRoomId ? (
                <>
                  <Users className="w-4 h-4" />
                  Join rematch table
                </>
              ) : (
                <>
                  <RotateCcw className="w-4 h-4" />
                  Play again
                </>
              )}
            </button>
          )}
        </aside>
      </div>
    </div>
  );
}
