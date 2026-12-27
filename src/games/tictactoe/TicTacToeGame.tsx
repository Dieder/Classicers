import { useEffect, useRef, useState } from 'react';
import { RotateCcw, Users } from 'lucide-react';
import type { User } from 'firebase/auth';
import { RoomLobbyBar } from '../../components/RoomLobbyBar';
import { checkTttWinner, chooseTttAiMove } from './ai';
import {
  createGameRoom,
  linkRematchRoom,
  recordMatchResult,
  resignOrAbandonRoom,
  submitRoomMove,
} from '../../lib/firestoreService';
import { sfx } from '../../lib/sound';
import type { Difficulty, GameRoom, TicTacToeState } from '../../types/game';

interface TicTacToeGameProps {
  user: User;
  mode: 'ai' | 'room';
  difficulty?: Difficulty;
  room?: GameRoom<TicTacToeState> | null;
  onBack: () => void;
  onOpenRoom: (roomId: string) => void;
}

function BrassX() {
  return (
    <svg viewBox="0 0 80 80" className="w-16 h-16 sm:w-20 sm:h-20 animate-piece-pop" aria-hidden="true">
      <path
        d="M19 19L61 61M61 19L19 61"
        stroke="#D4AF63"
        strokeWidth="12"
        strokeLinecap="round"
      />
      <path
        d="M19 19L61 61M61 19L19 61"
        stroke="#E9C982"
        strokeWidth="5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function IvoryO() {
  return (
    <svg viewBox="0 0 80 80" className="w-16 h-16 sm:w-20 sm:h-20 animate-piece-pop" aria-hidden="true">
      <circle cx="40" cy="40" r="24" fill="none" stroke="#F4EFE2" strokeWidth="11" />
      <circle cx="40" cy="40" r="24" fill="none" stroke="#FFFFFF" strokeWidth="3.5" opacity="0.7" />
    </svg>
  );
}

export function TicTacToeGame({
  user,
  mode,
  difficulty = 'medium',
  room,
  onBack,
  onOpenRoom,
}: TicTacToeGameProps) {
  const isOnline = mode === 'room' && !!room;
  const isHost = isOnline ? room.hostId === user.uid : true;
  const myMark: 'X' | 'O' = isOnline ? (isHost ? 'X' : 'O') : 'X';
  const opponentName = isOnline
    ? (isHost ? room.guestName : room.hostName) || 'Waiting for player'
    : `House AI (${difficulty})`;

  // AI local state
  const [aiBoard, setAiBoard] = useState<string[]>(() => Array(9).fill(''));
  const [aiTurn, setAiTurn] = useState<'X' | 'O'>('X');
  const [aiResult, setAiResult] = useState<{ winner: 'X' | 'O' | 'draw' | null; line: number[] }>({
    winner: null,
    line: [],
  });
  const [sessionScore, setSessionScore] = useState({ wins: 0, draws: 0, losses: 0 });
  const [rematchBusy, setRematchBusy] = useState(false);

  const recordedRef = useRef<string | null>(null);
  const aiTimerRef = useRef<number | null>(null);

  const board = isOnline ? room.state.board : aiBoard;
  const winningLine = isOnline ? room.state.winningLine : aiResult.line;
  const isGameOver = isOnline
    ? room.status === 'finished' || room.status === 'abandoned'
    : aiResult.winner !== null;
  const isMyTurn = isOnline
    ? room.status === 'playing' && room.turnUid === user.uid
    : aiTurn === 'X' && aiResult.winner === null;

  // Record finished online room match once per room
  useEffect(() => {
    if (!isOnline || room.status !== 'finished') return;
    if (recordedRef.current === room.id) return;
    recordedRef.current = room.id;

    const result =
      room.winnerId === 'draw' ? 'draw' : room.winnerId === user.uid ? 'win' : 'loss';
    if (result === 'win') sfx.win();
    else if (result === 'draw') sfx.draw();
    else sfx.lose();

    void recordMatchResult({
      user,
      gameType: 'tictactoe',
      mode: 'online',
      difficulty: '',
      opponentName,
      result,
      scoreLabel: room.winReason || (result === 'win' ? 'Three in a row' : result === 'draw' ? 'Draw' : 'Defeat'),
      roomId: room.id,
    });
  }, [isOnline, room, user, opponentName]);

  // AI turn trigger
  useEffect(() => {
    if (isOnline || aiTurn !== 'O' || aiResult.winner !== null) return;
    aiTimerRef.current = window.setTimeout(() => {
      const idx = chooseTttAiMove(aiBoard, difficulty, 'O');
      if (idx < 0) return;
      const next = [...aiBoard];
      next[idx] = 'O';
      const check = checkTttWinner(next);
      setAiBoard(next);
      setAiResult(check);
      sfx.place();

      if (check.winner) {
        const result = check.winner === 'X' ? 'win' : check.winner === 'O' ? 'loss' : 'draw';
        setSessionScore((prev) => ({
          wins: prev.wins + (result === 'win' ? 1 : 0),
          draws: prev.draws + (result === 'draw' ? 1 : 0),
          losses: prev.losses + (result === 'loss' ? 1 : 0),
        }));
        if (result === 'win') sfx.win();
        else if (result === 'draw') sfx.draw();
        else sfx.lose();
        void recordMatchResult({
          user,
          gameType: 'tictactoe',
          mode: 'ai',
          difficulty,
          opponentName,
          result,
          scoreLabel:
            check.winner === 'X' ? 'You aligned three' : check.winner === 'O' ? 'AI aligned three' : 'Draw',
        });
      } else {
        setAiTurn('X');
      }
    }, 520);
    return () => {
      if (aiTimerRef.current) window.clearTimeout(aiTimerRef.current);
    };
  }, [isOnline, aiTurn, aiBoard, aiResult.winner, difficulty, user, opponentName]);

  async function handleCellClick(idx: number) {
    if (!isMyTurn || isGameOver || board[idx] !== '') return;

    if (isOnline) {
      const nextBoard = [...room.state.board];
      nextBoard[idx] = myMark;
      const check = checkTttWinner(nextBoard);
      sfx.place();
      const nextTurnUid = isHost ? room.guestId : room.hostId;
      await submitRoomMove({
        roomId: room.id,
        state: { board: nextBoard, winningLine: check.line },
        turnUid: check.winner ? '' : nextTurnUid,
        nextMoveCount: room.moveCount + 1,
        status: check.winner ? 'finished' : 'playing',
        winnerId:
          check.winner === 'draw'
            ? 'draw'
            : check.winner
              ? user.uid
              : '',
        winReason:
          check.winner === 'draw'
            ? 'Board full — draw'
            : check.winner
              ? `${user.displayName?.split(' ')[0] || 'Player'} aligned three`
              : '',
      });
      return;
    }

    const next = [...aiBoard];
    next[idx] = 'X';
    const check = checkTttWinner(next);
    setAiBoard(next);
    setAiResult(check);
    sfx.place();
    if (check.winner) {
      const result = check.winner === 'X' ? 'win' : check.winner === 'draw' ? 'draw' : 'loss';
      setSessionScore((prev) => ({
        wins: prev.wins + (result === 'win' ? 1 : 0),
        draws: prev.draws + (result === 'draw' ? 1 : 0),
        losses: prev.losses + (result === 'loss' ? 1 : 0),
      }));
      if (result === 'win') sfx.win();
      else if (result === 'draw') sfx.draw();
      void recordMatchResult({
        user,
        gameType: 'tictactoe',
        mode: 'ai',
        difficulty,
        opponentName,
        result,
        scoreLabel: check.winner === 'X' ? 'You aligned three' : 'Draw',
      });
    } else {
      setAiTurn('O');
    }
  }

  function restartAiMatch() {
    if (aiTimerRef.current) window.clearTimeout(aiTimerRef.current);
    setAiBoard(Array(9).fill(''));
    setAiTurn('X');
    setAiResult({ winner: null, line: [] });
  }

  async function handleRematch() {
    if (!isOnline) {
      restartAiMatch();
      return;
    }
    if (room.rematchRoomId) {
      onOpenRoom(room.rematchRoomId);
      return;
    }
    setRematchBusy(true);
    try {
      const nextRoom = await createGameRoom({
        user,
        gameType: 'tictactoe',
        visibility: room.visibility,
      });
      await linkRematchRoom(room.id, nextRoom.id);
      onOpenRoom(nextRoom.id);
    } finally {
      setRematchBusy(false);
    }
  }

  let statusText = '';
  let outcomeBanner = '';
  if (isOnline) {
    if (room.status === 'waiting') {
      statusText = 'Waiting for opponent';
    } else if (room.status === 'abandoned') {
      statusText = 'Table closed';
      outcomeBanner = 'This table has been closed.';
    } else if (room.status === 'finished') {
      statusText = 'Match finished';
      if (room.winnerId === 'draw') outcomeBanner = 'Match drawn — evenly matched.';
      else if (room.winnerId === user.uid) outcomeBanner = `Victory! ${room.winReason || 'You won.'}`;
      else outcomeBanner = `Defeat. ${room.winReason || `${opponentName} won.`}`;
    } else {
      statusText = isMyTurn ? `Your turn (${myMark})` : `${opponentName}’s turn`;
    }
  } else {
    if (aiResult.winner === 'X') {
      statusText = 'Match finished';
      outcomeBanner = 'You win with three in a row.';
    } else if (aiResult.winner === 'O') {
      statusText = 'Match finished';
      outcomeBanner = 'House AI wins this round.';
    } else if (aiResult.winner === 'draw') {
      statusText = 'Match finished';
      outcomeBanner = 'Draw — all nine squares filled.';
    } else {
      statusText = isMyTurn ? 'Your turn (X)' : 'House AI is thinking...';
    }
  }

  return (
    <div className="max-w-4xl mx-auto">
      <RoomLobbyBar
        title="Tic-Tac-Toe"
        subtitle={isOnline ? `Room ${room.id} · You play ${myMark}` : `vs House AI (${difficulty}) · You play X`}
        room={room}
        statusText={statusText}
        canResign={isOnline && (room.status === 'waiting' || room.status === 'playing')}
        onBack={onBack}
        onResign={
          isOnline
            ? () => void resignOrAbandonRoom({ room, userUid: user.uid })
            : undefined
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-8 items-start">
        <div className="felt-surface rounded-2xl p-6 sm:p-10 flex flex-col items-center justify-center shadow-inner">
          <div className="walnut-frame p-4 sm:p-5 rounded-xl shadow-2xl">
            <div
              className="grid grid-cols-3 gap-2 sm:gap-2.5 bg-[#D4AF63]/65 p-0.5 rounded-md"
              role="grid"
              aria-label="Tic-Tac-Toe board"
            >
              {board.map((cell, idx) => {
                const isWinning = winningLine.includes(idx);
                const playable = isMyTurn && !isGameOver && cell === '';
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={!playable}
                    onClick={() => void handleCellClick(idx)}
                    aria-label={`Square ${idx + 1}${cell ? `, occupied by ${cell}` : ', empty'}`}
                    className={`w-24 h-24 sm:w-28 sm:h-28 rounded-sm flex items-center justify-center transition-colors ${
                      isWinning
                        ? 'bg-[#205E43] ring-2 ring-[#E9C982]'
                        : playable
                          ? 'bg-[#3B271C] hover:bg-[#4F3527] cursor-pointer'
                          : 'bg-[#3B271C] cursor-default'
                    }`}
                  >
                    {cell === 'X' && <BrassX />}
                    {cell === 'O' && <IvoryO />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-6 text-center min-h-[28px]">
            {outcomeBanner ? (
              <p className="font-display text-xl text-[#F4E6C5]">{outcomeBanner}</p>
            ) : (
              <p className="text-sm font-medium text-white/90">{statusText}</p>
            )}
          </div>
        </div>

        <aside className="space-y-5">
          <div className="bg-white border border-[#D4CEC1] rounded-xl p-5 space-y-4">
            <h2 className="font-display text-lg font-semibold text-[#17201C]">Players</h2>
            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between py-2 border-b border-[#ECE8DF]">
                <div>
                  <p className="font-medium text-[#17201C]">
                    {isOnline ? room.hostName : user.displayName?.split(' ')[0] || 'You'}
                  </p>
                  <p className="text-xs text-[#5C6963]">Brass X · Moves first</p>
                </div>
                <span className="font-mono text-xs font-semibold text-[#0F4C35]">
                  {isOnline && room.turnUid === room.hostId && room.status === 'playing'
                    ? 'Turn'
                    : !isOnline && aiTurn === 'X' && !isGameOver
                      ? 'Turn'
                      : ''}
                </span>
              </div>
              <div className="flex items-center justify-between py-2">
                <div>
                  <p className="font-medium text-[#17201C]">
                    {isOnline ? room.guestName || 'Open seat' : `House AI`}
                  </p>
                  <p className="text-xs text-[#5C6963]">
                    Ivory O {isOnline ? '· Guest' : `· ${difficulty}`}
                  </p>
                </div>
                <span className="font-mono text-xs font-semibold text-[#0F4C35]">
                  {isOnline && room.turnUid === room.guestId && room.status === 'playing'
                    ? 'Turn'
                    : !isOnline && aiTurn === 'O' && !isGameOver
                      ? 'Turn'
                      : ''}
                </span>
              </div>
            </div>
          </div>

          {!isOnline && (
            <div className="bg-white border border-[#D4CEC1] rounded-xl p-5">
              <h2 className="font-display text-lg font-semibold text-[#17201C] mb-3">
                Session score
              </h2>
              <div className="grid grid-cols-3 gap-2 text-center font-mono tabular-nums">
                <div className="py-2 bg-[#F4F2EC] rounded-lg">
                  <div className="text-lg font-semibold text-[#0F4C35]">{sessionScore.wins}</div>
                  <div className="text-[11px] text-[#5C6963]">Wins</div>
                </div>
                <div className="py-2 bg-[#F4F2EC] rounded-lg">
                  <div className="text-lg font-semibold text-[#4D5A54]">{sessionScore.draws}</div>
                  <div className="text-[11px] text-[#5C6963]">Draws</div>
                </div>
                <div className="py-2 bg-[#F4F2EC] rounded-lg">
                  <div className="text-lg font-semibold text-[#8F2A24]">{sessionScore.losses}</div>
                  <div className="text-[11px] text-[#5C6963]">Losses</div>
                </div>
              </div>
            </div>
          )}

          {isGameOver && (
            <button
              type="button"
              disabled={rematchBusy}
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
                  {rematchBusy ? 'Creating rematch...' : 'Play again'}
                </>
              )}
            </button>
          )}
        </aside>
      </div>
    </div>
  );
}
