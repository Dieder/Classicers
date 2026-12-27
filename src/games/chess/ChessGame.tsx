import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type PieceSymbol, type Square } from 'chess.js';
import {
  ArrowUpDown,
  Box,
  Cpu,
  Crown,
  Eye,
  Grid2x2,
  Handshake,
  Lightbulb,
  Loader2,
  RotateCcw,
  ShieldAlert,
  Users,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { ChessPieceSvg } from '../../components/ChessPieces';
import { RoomLobbyBar } from '../../components/RoomLobbyBar';
import { computeCapturedMaterial } from './ai';
import {
  formatEvalLabel,
  stockfish,
  STOCKFISH_PRESETS,
  type StockfishEval,
} from './stockfishEngine';
import { ChessBoard3D } from './three/ChessBoard3D';
import {
  createGameRoom,
  linkRematchRoom,
  recordMatchResult,
  resignOrAbandonRoom,
  submitRoomMove,
} from '../../lib/firestoreService';
import { sfx } from '../../lib/sound';
import type { ChessState, Difficulty, GameRoom } from '../../types/game';

interface ChessGameProps {
  user: User;
  mode: 'ai' | 'room';
  difficulty?: Difficulty;
  room?: GameRoom<ChessState> | null;
  onBack: () => void;
  onOpenRoom: (roomId: string) => void;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];
const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

function describeGameOver(chess: Chess): { result: 'w' | 'b' | 'draw'; reason: string } | null {
  if (chess.isCheckmate()) {
    const winner = chess.turn() === 'w' ? 'b' : 'w';
    return {
      result: winner,
      reason: `Schaakmat — ${winner === 'w' ? 'Hollanders (Wit)' : 'Spanjaarden (Zwart)'} wint`,
    };
  }
  if (chess.isStalemate()) return { result: 'draw', reason: 'Pat — remise' };
  if (chess.isThreefoldRepetition()) return { result: 'draw', reason: 'Drievoudige herhaling — remise' };
  if (chess.isInsufficientMaterial()) return { result: 'draw', reason: 'Onvoldoende materiaal — remise' };
  if (chess.isDraw()) return { result: 'draw', reason: 'Remise' };
  return null;
}

function sideLabel(color: 'w' | 'b', is3D: boolean): string {
  if (is3D) return color === 'w' ? 'Hollanders (Wit)' : 'Spanjaarden (Zwart)';
  return color === 'w' ? 'Wit' : 'Zwart';
}

const PIECE_NAME_NL: Record<PieceSymbol, string> = {
  k: 'Koning',
  q: 'Dame',
  r: 'Toren',
  b: 'Loper',
  n: 'Paard',
  p: 'Pion',
};

function sqToGridPercent(sq: Square, flipped: boolean): { x: number; y: number } {
  const fileIdx = FILES.indexOf(sq[0]);
  const rank = parseInt(sq[1], 10); // 1..8
  const col = flipped ? 7 - fileIdx : fileIdx;
  const row = flipped ? rank - 1 : 8 - rank;
  return { x: (col + 0.5) * 12.5, y: (row + 0.5) * 12.5 };
}

/** Convert centipawns / mate (White perspective) into 0..100% White advantage bar width */
function evalToWhitePercent(ev: StockfishEval | null): number {
  if (!ev) return 50;
  if (ev.mate !== null) return ev.mate > 0 ? 96 : 4;
  // Smooth logistic mapping: +400 cp ~ 88%
  const clamped = Math.max(-1200, Math.min(1200, ev.cp));
  return Math.round(50 + 48 * Math.tanh(clamped / 420));
}

export function ChessGame({
  user,
  mode,
  difficulty = 'medium',
  room,
  onBack,
  onOpenRoom,
}: ChessGameProps) {
  const isOnline = mode === 'room' && !!room;
  const isHost = isOnline ? room.hostId === user.uid : true;
  const myColor: 'w' | 'b' = isOnline ? (isHost ? 'w' : 'b') : 'w';

  const [aiDifficulty, setAiDifficulty] = useState<Difficulty>(difficulty);
  const [skillLevel, setSkillLevel] = useState<number>(STOCKFISH_PRESETS[difficulty].skillLevel);
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  const [engineStatus, setEngineStatus] = useState<'booting' | 'ready' | 'fallback'>('booting');
  const [isThinking, setIsThinking] = useState(false);
  const [evalInfo, setEvalInfo] = useState<StockfishEval | null>(null);
  const [hintMove, setHintMove] = useState<{ from: Square; to: Square } | null>(null);
  const [hintBusy, setHintBusy] = useState(false);

  const [aiState, setAiState] = useState<ChessState>({
    fen: START_FEN,
    lastFrom: '',
    lastTo: '',
    moves: [],
    drawOfferBy: '',
  });
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [legalTargets, setLegalTargets] = useState<Square[]>([]);
  const [promotionMove, setPromotionMove] = useState<{ from: Square; to: Square } | null>(null);
  const [flipped, setFlipped] = useState(myColor === 'b');
  const [rematchBusy, setRematchBusy] = useState(false);
  const [showEndOverlay, setShowEndOverlay] = useState(false);

  const recordedRef = useRef<string | null>(null);
  const searchTokenRef = useRef(0);
  const mountedRef = useRef(true);

  const opponentName = isOnline
    ? (isHost ? room.guestName : room.hostName) || 'Wachten op speler'
    : engineStatus === 'fallback'
      ? `House AI (${STOCKFISH_PRESETS[aiDifficulty].label})`
      : `Stockfish 19 (Niv. ${skillLevel})`;

  const activeState = isOnline ? room.state : aiState;
  const chess = useMemo(() => new Chess(activeState.fen), [activeState.fen]);
  const gameOverCheck = useMemo(() => describeGameOver(chess), [chess]);
  const captured = useMemo(() => computeCapturedMaterial(chess), [chess]);

  const isGameOver = isOnline
    ? room.status === 'finished' || room.status === 'abandoned'
    : gameOverCheck !== null;
  const isMyTurn = isOnline
    ? room.status === 'playing' && chess.turn() === myColor && room.turnUid === user.uid
    : chess.turn() === 'w' && !isGameOver;

  useEffect(() => {
    setAiDifficulty(difficulty);
    setSkillLevel(STOCKFISH_PRESETS[difficulty].skillLevel);
  }, [difficulty]);

  useEffect(() => {
    setFlipped(myColor === 'b');
  }, [myColor]);

  // Automatically open the end-of-game / checkmate overlay when a match ends
  useEffect(() => {
    if (isGameOver) {
      setShowEndOverlay(true);
    } else {
      setShowEndOverlay(false);
    }
  }, [isGameOver]);

  // Pre-warm Stockfish 19 worker in AI mode & stop cleanly on unmount
  useEffect(() => {
    mountedRef.current = true;
    if (!isOnline) {
      void stockfish.init().then((ok) => {
        if (!mountedRef.current) return;
        setEngineStatus(ok ? 'ready' : 'fallback');
      });
    }
    return () => {
      mountedRef.current = false;
      searchTokenRef.current += 1;
      stockfish.stop();
    };
  }, [isOnline]);

  // Record finished online chess match once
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
      gameType: 'chess',
      mode: 'online',
      difficulty: '',
      opponentName,
      result,
      scoreLabel: room.winReason || (result === 'win' ? 'Victory' : result === 'draw' ? 'Draw' : 'Defeat'),
      roomId: room.id,
    });
  }, [isOnline, room, user, opponentName]);

  // Stockfish 19 AI move loop
  useEffect(() => {
    if (isOnline || isGameOver || chess.turn() !== 'b') return;

    const token = ++searchTokenRef.current;
    const fenSnapshot = activeState.fen;
    const movesSnapshot = activeState.moves;
    setIsThinking(true);
    setHintMove(null);

    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const { move, evalInfo: latestEval, engineUsed } = await stockfish.findBestMove(
            fenSnapshot,
            aiDifficulty,
            (ev) => {
              if (!mountedRef.current || searchTokenRef.current !== token) return;
              setEvalInfo(ev);
            },
            skillLevel,
          );

          if (!mountedRef.current || searchTokenRef.current !== token) return;
          setEngineStatus(engineUsed === 'stockfish' ? 'ready' : 'fallback');
          setEvalInfo(latestEval);

          if (!move) {
            setIsThinking(false);
            return;
          }

          const next = new Chess(fenSnapshot);
          const played = next.move({
            from: move.from,
            to: move.to,
            promotion: move.promotion,
          });
          if (!played) {
            setIsThinking(false);
            return;
          }

          if (played.captured) sfx.capture();
          else sfx.place();

          const nextState: ChessState = {
            fen: next.fen(),
            lastFrom: played.from,
            lastTo: played.to,
            moves: [...movesSnapshot, played.san],
            drawOfferBy: '',
          };
          setAiState(nextState);
          setIsThinking(false);

          const over = describeGameOver(next);
          if (over) {
            const result = over.result === 'w' ? 'win' : over.result === 'b' ? 'loss' : 'draw';
            if (result === 'win') sfx.win();
            else if (result === 'draw') sfx.draw();
            else sfx.lose();
            void recordMatchResult({
              user,
              gameType: 'chess',
              mode: 'ai',
              difficulty: aiDifficulty,
              opponentName: engineUsed === 'stockfish' ? `Stockfish 19 (Niv. ${skillLevel})` : `House AI (${aiDifficulty})`,
              result,
              scoreLabel: over.reason,
            });
          }
        } catch {
          if (mountedRef.current && searchTokenRef.current === token) {
            setIsThinking(false);
          }
        }
      })();
    }, 260);

    return () => {
      window.clearTimeout(timer);
      if (searchTokenRef.current === token) {
        searchTokenRef.current += 1;
        stockfish.stop();
        setIsThinking(false);
      }
    };
  }, [isOnline, isGameOver, activeState.fen, aiDifficulty, skillLevel, user]);

  async function handleRequestHint() {
    if (isOnline || !isMyTurn || isGameOver || isThinking || hintBusy) return;
    const token = ++searchTokenRef.current;
    setHintBusy(true);
    setHintMove(null);
    try {
      const ev = await stockfish.evaluatePosition(activeState.fen, 450, (live) => {
        if (!mountedRef.current || searchTokenRef.current !== token) return;
        setEvalInfo(live);
      });
      if (!mountedRef.current || searchTokenRef.current !== token) return;
      if (ev) {
        setEvalInfo(ev);
        if (ev.bestUci && ev.bestUci.length >= 4 && ev.bestUci !== '(none)') {
          setHintMove({
            from: ev.bestUci.slice(0, 2) as Square,
            to: ev.bestUci.slice(2, 4) as Square,
          });
          sfx.select();
        }
      }
    } finally {
      if (mountedRef.current && searchTokenRef.current === token) {
        setHintBusy(false);
      }
    }
  }

  async function executeMove(from: Square, to: Square, promotion?: PieceSymbol) {
    const next = new Chess(activeState.fen);
    const played = next.move({ from, to, promotion });
    if (!played) return;

    searchTokenRef.current += 1;
    stockfish.stop();
    setHintBusy(false);
    setHintMove(null);
    setSelectedSquare(null);
    setLegalTargets([]);
    setPromotionMove(null);

    if (played.captured) sfx.capture();
    else sfx.place();

    const nextState: ChessState = {
      fen: next.fen(),
      lastFrom: played.from,
      lastTo: played.to,
      moves: [...activeState.moves, played.san],
      drawOfferBy: '',
    };

    const over = describeGameOver(next);

    if (isOnline) {
      const nextTurnUid = isHost ? room.guestId : room.hostId;
      let winnerId = '';
      if (over) {
        winnerId =
          over.result === 'draw'
            ? 'draw'
            : over.result === 'w'
              ? room.hostId
              : room.guestId;
      }
      await submitRoomMove({
        roomId: room.id,
        state: nextState,
        turnUid: over ? '' : nextTurnUid,
        nextMoveCount: room.moveCount + 1,
        status: over ? 'finished' : 'playing',
        winnerId,
        winReason: over?.reason ?? '',
      });
      return;
    }

    setAiState(nextState);
    if (over) {
      const result = over.result === 'w' ? 'win' : over.result === 'b' ? 'loss' : 'draw';
      if (result === 'win') sfx.win();
      else if (result === 'draw') sfx.draw();
      void recordMatchResult({
        user,
        gameType: 'chess',
        mode: 'ai',
        difficulty: aiDifficulty,
        opponentName,
        result,
        scoreLabel: over.reason,
      });
    }
  }

  function handleSquareClick(sq: Square) {
    if (!isMyTurn || isGameOver) return;

    if (selectedSquare && legalTargets.includes(sq)) {
      const movingPiece = chess.get(selectedSquare);
      const isPromo =
        movingPiece?.type === 'p' &&
        ((movingPiece.color === 'w' && sq[1] === '8') ||
          (movingPiece.color === 'b' && sq[1] === '1'));
      if (isPromo) {
        setPromotionMove({ from: selectedSquare, to: sq });
        return;
      }
      void executeMove(selectedSquare, sq);
      return;
    }

    const piece = chess.get(sq);
    if (piece && piece.color === myColor) {
      setSelectedSquare(sq);
      const moves = chess.moves({ square: sq, verbose: true });
      setLegalTargets(moves.map((m) => m.to));
      sfx.select();
    } else {
      setSelectedSquare(null);
      setLegalTargets([]);
    }
  }

  async function handleOfferOrAcceptDraw() {
    if (!isOnline || room.status !== 'playing') return;
    if (room.state.drawOfferBy && room.state.drawOfferBy !== user.uid) {
      await submitRoomMove({
        roomId: room.id,
        state: { ...room.state, drawOfferBy: '' },
        turnUid: '',
        nextMoveCount: room.moveCount + 1,
        status: 'finished',
        winnerId: 'draw',
        winReason: 'Draw by agreement',
      });
    } else {
      await submitRoomMove({
        roomId: room.id,
        state: { ...room.state, drawOfferBy: user.uid },
        turnUid: room.turnUid,
        nextMoveCount: room.moveCount,
        status: 'playing',
      });
    }
  }

  async function handleRematch() {
    if (!isOnline) {
      searchTokenRef.current += 1;
      stockfish.stop();
      setIsThinking(false);
      setHintBusy(false);
      setHintMove(null);
      setEvalInfo(null);
      setAiState({ fen: START_FEN, lastFrom: '', lastTo: '', moves: [], drawOfferBy: '' });
      setSelectedSquare(null);
      setLegalTargets([]);
      setPromotionMove(null);
      setShowEndOverlay(false);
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
        gameType: 'chess',
        visibility: room.visibility,
      });
      await linkRematchRoom(room.id, nextRoom.id);
      onOpenRoom(nextRoom.id);
    } finally {
      setRematchBusy(false);
    }
  }

  const displayRanks = flipped ? [...RANKS].reverse() : RANKS;
  const displayFiles = flipped ? [...FILES].reverse() : FILES;

  const kingInCheckSq = useMemo(() => {
    if (!chess.inCheck()) return null;
    const turn = chess.turn();
    const board = chess.board();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (p && p.type === 'k' && p.color === turn) {
          return `${FILES[c]}${8 - r}` as Square;
        }
      }
    }
    return null;
  }, [chess]);

  const isCheckmate = chess.isCheckmate();

  const checkAttackers = useMemo<Square[]>(() => {
    if (!kingInCheckSq) return [];
    const attackerColor = chess.turn() === 'w' ? 'b' : 'w';
    return chess.attackers(kingInCheckSq, attackerColor);
  }, [chess, kingInCheckSq]);

  const checkmateProof = useMemo(() => {
    if (!isCheckmate || !kingInCheckSq) return '';
    const attackerDescriptions = checkAttackers.map((sq) => {
      const piece = chess.get(sq);
      return piece ? `${PIECE_NAME_NL[piece.type]} (${sq})` : sq;
    });
    const attackersText =
      attackerDescriptions.length > 0 ? attackerDescriptions.join(' en ') : 'de tegenstander';
    return `Koning op ${kingInCheckSq} staat schaak door ${attackersText} en heeft geen geldige zetten om te ontsnappen.`;
  }, [isCheckmate, kingInCheckSq, checkAttackers, chess]);

  const lastMoveSan = activeState.moves.length > 0 ? activeState.moves[activeState.moves.length - 1] : '';
  const moveNumber = Math.ceil(activeState.moves.length / 2);

  const movePairs: { num: number; white: string; black: string }[] = [];
  for (let i = 0; i < activeState.moves.length; i += 2) {
    movePairs.push({
      num: Math.floor(i / 2) + 1,
      white: activeState.moves[i] ?? '',
      black: activeState.moves[i + 1] ?? '',
    });
  }

  const is3D = viewMode === '3d';
  let statusText = '';
  if (isOnline) {
    if (room.status === 'waiting') statusText = 'Wachten op tegenstander';
    else if (room.status === 'abandoned') statusText = 'Tafel gesloten';
    else if (room.status === 'finished') statusText = room.winReason || 'Partij afgelopen';
    else if (chess.inCheck()) statusText = isMyTurn ? 'Schaak — jouw zet' : 'Schaak — tegenstander aan zet';
    else statusText = isMyTurn ? `Jouw zet (${sideLabel(myColor, is3D)})` : `${opponentName} aan zet`;
  } else {
    if (gameOverCheck) statusText = gameOverCheck.reason;
    else if (chess.inCheck()) {
      statusText = isMyTurn
        ? 'Schaak — jouw zet'
        : `Schaak — ${engineStatus === 'fallback' ? 'AI' : 'Stockfish 19'} rekent...`;
    } else {
      statusText = isMyTurn
        ? `Jouw zet (${sideLabel('w', is3D)})`
        : `${engineStatus === 'fallback' ? 'House AI' : 'Stockfish 19'} denkt na...`;
    }
  }

  const drawOfferedToMe = isOnline && room.state.drawOfferBy && room.state.drawOfferBy !== user.uid;
  const whitePct = evalToWhitePercent(evalInfo);

  // Determine end-of-game summary banner details
  let endTitle = 'Partij afgelopen';
  let endSubtitle = '';
  let endTone: 'mate' | 'draw' | 'other' = 'other';
  if (isGameOver) {
    if (isCheckmate) {
      const winnerColor = chess.turn() === 'w' ? 'b' : 'w';
      const loserColor = chess.turn();
      endTitle = 'SCHAAKMAT!';
      endSubtitle = `${sideLabel(winnerColor, is3D)} verslaat ${sideLabel(loserColor, is3D)}`;
      endTone = 'mate';
    } else if (gameOverCheck?.result === 'draw' || (isOnline && room.winnerId === 'draw')) {
      endTitle = chess.isStalemate() ? 'PAT — REMISE' : 'REMISE';
      endSubtitle = isOnline ? room.winReason || 'Gelijkspel' : gameOverCheck?.reason || 'Gelijkspel';
      endTone = 'draw';
    } else if (isOnline) {
      endTitle = room.status === 'abandoned' ? 'TAFEL GESLOTEN' : 'PARTIJ VOORBIJ';
      endSubtitle = room.winReason || 'Partij beëindigd';
    }
  }

  const endGameOverlay = isGameOver && showEndOverlay && (
    <div className="absolute inset-0 z-30 bg-black/45 rounded-2xl flex items-center justify-center p-4">
      <div
        className={`w-full max-w-md rounded-2xl p-6 text-center shadow-2xl border-2 ${
          endTone === 'mate'
            ? 'bg-[#FBF6EC] border-[#C99B3E]'
            : 'bg-[#F9F7F2] border-[#D4CEC1]'
        }`}
      >
        <div
          className={`mx-auto mb-3 w-12 h-12 rounded-full flex items-center justify-center border ${
            endTone === 'mate'
              ? 'bg-[#B33A32] border-[#FBBF24] text-[#FDE68A]'
              : 'bg-[#0F4C35] border-[#D4CEC1] text-white'
          }`}
        >
          {endTone === 'mate' ? <Crown className="w-6 h-6" /> : <ShieldAlert className="w-6 h-6" />}
        </div>

        <h3 className="font-display text-2xl font-bold tracking-wide text-[#17201C]">
          {endTitle}
        </h3>
        <p className="mt-1 text-sm font-semibold text-[#0F4C35]">{endSubtitle}</p>

        {checkmateProof && (
          <p className="mt-3 px-3 py-2 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs font-medium text-[#7F1D1D] leading-relaxed">
            {checkmateProof}
          </p>
        )}

        {lastMoveSan && (
          <p className="mt-3 text-xs font-mono text-[#5C6963]">
            Slotzet: <span className="font-semibold text-[#17201C]">{moveNumber}. {lastMoveSan}</span>
            {' · '}
            {activeState.moves.length} halve zetten
          </p>
        )}

        <div className="mt-5 flex items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowEndOverlay(false)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-white border border-[#D4CEC1] text-sm font-semibold text-[#17201C] hover:border-[#0F4C35] transition-colors cursor-pointer"
          >
            <Eye className="w-4 h-4" />
            Bekijk bord
          </button>
          <button
            type="button"
            disabled={rematchBusy}
            onClick={() => void handleRematch()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#0F4C35] text-white text-sm font-semibold hover:bg-[#0B3A28] disabled:opacity-60 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            {isOnline && room.rematchRoomId
              ? 'Naar rematch'
              : rematchBusy
                ? 'Bezig...'
                : 'Opnieuw spelen'}
          </button>
        </div>
      </div>
    </div>
  );

  const promotionOverlay = promotionMove && (
    <div className="absolute inset-0 z-20 bg-black/60 rounded-2xl flex items-center justify-center p-4">
      <div className="bg-[#F9F7F2] border border-[#D4CEC1] rounded-xl p-5 text-center shadow-2xl">
        <p className="font-display text-lg font-semibold text-[#17201C] mb-3">
          Promoveer pion tot
        </p>
        <div className="flex items-center gap-3">
          {(['q', 'r', 'b', 'n'] as PieceSymbol[]).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => void executeMove(promotionMove.from, promotionMove.to, p)}
              className="w-14 h-14 rounded-lg bg-[#E9DEC5] hover:bg-[#DFCA7C] border border-[#C6B89A] p-1.5 transition-colors cursor-pointer"
              aria-label={`Promoveer tot ${p}`}
            >
              <ChessPieceSvg type={p} color={myColor} />
            </button>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto">
      <RoomLobbyBar
        title={is3D ? 'Schaken · Hollanders vs Spanjaarden' : 'Schaken'}
        subtitle={
          isOnline
            ? `Kamer ${room.id} · Je speelt ${sideLabel(myColor, is3D)}`
            : `vs ${opponentName} · Je speelt ${sideLabel('w', is3D)}`
        }
        room={room}
        statusText={statusText}
        canResign={isOnline && (room.status === 'waiting' || room.status === 'playing')}
        onBack={onBack}
        onResign={isOnline ? () => void resignOrAbandonRoom({ room, userUid: user.uid }) : undefined}
      />

      <div
        className={`grid grid-cols-1 gap-6 items-start justify-center ${
          is3D ? 'lg:grid-cols-[minmax(0,1fr)_340px]' : 'lg:grid-cols-[minmax(0,620px)_1fr]'
        }`}
      >
        <div className="flex flex-col gap-3 min-w-0">
          {/* Top player strip + View mode toggle */}
          <div className="flex items-center justify-between gap-2 px-1 text-sm flex-wrap">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-2.5 h-2.5 rounded-full border shrink-0 ${
                  flipped
                    ? 'bg-orange-400 border-amber-700'
                    : 'bg-red-700 border-amber-400'
                }`}
              />
              <span className="font-semibold text-[#17201C] truncate">
                {flipped
                  ? isOnline
                    ? room.hostName
                    : user.displayName?.split(' ')[0] || 'Jij'
                  : opponentName}
              </span>
              <span className="text-xs text-[#5C6963]">
                {sideLabel(flipped ? 'w' : 'b', is3D)}
              </span>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex items-center gap-0.5 h-5">
                {(flipped ? captured.whiteCaptured : captured.blackCaptured).slice(0, 10).map((p, i) => (
                  <ChessPieceSvg key={i} type={p} color={flipped ? 'b' : 'w'} className="w-4 h-4" />
                ))}
                {flipped && captured.advantage > 0 && (
                  <span className="font-mono text-xs text-[#0F4C35] ml-1">+{captured.advantage}</span>
                )}
                {!flipped && captured.advantage < 0 && (
                  <span className="font-mono text-xs text-[#0F4C35] ml-1">+{Math.abs(captured.advantage)}</span>
                )}
              </div>

              <div className="inline-flex rounded-lg border border-[#D4CEC1] bg-white p-0.5 shadow-sm">
                <button
                  type="button"
                  onClick={() => setViewMode('3d')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    is3D ? 'bg-[#0F4C35] text-white' : 'text-[#4D5A54] hover:text-[#17201C]'
                  }`}
                >
                  <Box className="w-3.5 h-3.5" />
                  3D
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('2d')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    !is3D ? 'bg-[#0F4C35] text-white' : 'text-[#4D5A54] hover:text-[#17201C]'
                  }`}
                >
                  <Grid2x2 className="w-3.5 h-3.5" />
                  2D
                </button>
              </div>
            </div>
          </div>

          {/* Persistent compact banner when game ended and modal was dismissed to inspect the board */}
          {isGameOver && !showEndOverlay && (
            <div
              className={`flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl border text-sm shadow-sm flex-wrap ${
                endTone === 'mate'
                  ? 'bg-[#FEF2F2] border-[#FCA5A5] text-[#7F1D1D]'
                  : 'bg-[#F4EFE0] border-[#D9C897] text-[#3B2E11]'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <Crown className="w-4 h-4 shrink-0" />
                <span className="font-bold">{endTitle}</span>
                <span className="truncate font-medium">
                  — {endSubtitle}
                  {lastMoveSan ? ` (${moveNumber}. ${lastMoveSan})` : ''}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowEndOverlay(true)}
                  className="px-2.5 py-1 rounded-md bg-white border border-black/15 text-xs font-semibold hover:bg-black/5 cursor-pointer"
                >
                  Details
                </button>
                <button
                  type="button"
                  disabled={rematchBusy}
                  onClick={() => void handleRematch()}
                  className="px-2.5 py-1 rounded-md bg-[#0F4C35] text-white text-xs font-semibold hover:bg-[#0B3A28] cursor-pointer"
                >
                  Opnieuw
                </button>
              </div>
            </div>
          )}

          {/* Board Container (3D Harbor Diorama OR Classic 2D Walnut Frame) */}
          {is3D ? (
            <div className="relative">
              <ChessBoard3D
                fen={activeState.fen}
                selectedSquare={selectedSquare}
                legalTargets={legalTargets}
                lastFrom={activeState.lastFrom}
                lastTo={activeState.lastTo}
                kingInCheckSq={kingInCheckSq}
                isCheckmate={isCheckmate}
                checkAttackers={checkAttackers}
                hintMove={hintMove}
                flipped={flipped}
                onSquareClick={handleSquareClick}
              />
              {promotionOverlay}
              {endGameOverlay}
            </div>
          ) : (
            <div className="walnut-frame p-3 sm:p-4 rounded-xl shadow-xl relative">
              <div className="relative aspect-square w-full overflow-hidden rounded-sm border border-[#241811]">
                <div
                  className="grid grid-cols-8 w-full h-full"
                  role="grid"
                  aria-label="Schaakbord"
                >
                  {displayRanks.map((rank, rIdx) =>
                    displayFiles.map((file, cIdx) => {
                      const sq = `${file}${rank}` as Square;
                      const piece = chess.get(sq);
                      const isLight = (rIdx + cIdx) % 2 === 0;
                      const isSelected = selectedSquare === sq;
                      const isTarget = legalTargets.includes(sq);
                      const isLastMove = activeState.lastFrom === sq || activeState.lastTo === sq;
                      const isCheck = kingInCheckSq === sq;
                      const isAttacker = (isCheckmate || isCheck) && checkAttackers.includes(sq);
                      const isHintFrom = hintMove?.from === sq;
                      const isHintTo = hintMove?.to === sq;

                      let bg = isLight ? 'bg-[#E9DEC5]' : 'bg-[#4E6D5B]';
                      if (isLastMove) bg = isLight ? 'bg-[#DFCA7C]' : 'bg-[#6F8E57]';
                      if (isHintFrom || isHintTo) bg = isLight ? 'bg-[#BAE6FD]' : 'bg-[#0284C7]';
                      if (isSelected) bg = 'bg-[#C99B3E]';
                      if (isAttacker && isCheckmate) bg = 'bg-[#F97316]';
                      if (isCheck) bg = 'bg-[#B33A32]';

                      return (
                        <button
                          key={sq}
                          type="button"
                          onClick={() => handleSquareClick(sq)}
                          aria-label={`${sq}${piece ? ` ${piece.color === 'w' ? 'White' : 'Black'} ${piece.type}` : ''}`}
                          className={`relative aspect-square flex items-center justify-center transition-colors cursor-pointer ${bg} ${
                            isCheck && isCheckmate ? 'ring-2 ring-inset ring-[#FDE047]' : ''
                          }`}
                        >
                          {cIdx === 0 && (
                            <span
                              className={`absolute top-0.5 left-1 text-[10px] font-mono font-semibold leading-none ${
                                isLight ? 'text-[#4E6D5B]' : 'text-[#E9DEC5]'
                              }`}
                            >
                              {rank}
                            </span>
                          )}
                          {rIdx === 7 && (
                            <span
                              className={`absolute bottom-0.5 right-1 text-[10px] font-mono font-semibold leading-none ${
                                isLight ? 'text-[#4E6D5B]' : 'text-[#E9DEC5]'
                              }`}
                            >
                              {file}
                            </span>
                          )}

                          {piece && (
                            <div
                              className={`w-[82%] h-[82%] pointer-events-none select-none transition-transform duration-300 ${
                                isCheck && isCheckmate && piece.type === 'k' ? 'rotate-90 opacity-90' : ''
                              }`}
                            >
                              <ChessPieceSvg type={piece.type} color={piece.color} />
                            </div>
                          )}

                          {isCheck && isCheckmate && (
                            <span className="absolute top-0.5 right-0.5 px-1 rounded bg-[#7F1D1D] text-[#FDE047] text-[10px] font-mono font-bold leading-tight pointer-events-none">
                              #
                            </span>
                          )}

                          {isTarget && !piece && (
                            <span className="w-3 h-3 rounded-full bg-black/25 pointer-events-none" />
                          )}
                          {isTarget && piece && (
                            <span className="absolute inset-0.5 rounded-full border-[3px] border-black/30 pointer-events-none" />
                          )}
                        </button>
                      );
                    }),
                  )}
                </div>

                {/* SVG attack arrows pointing from checking piece(s) to the checked/mated king */}
                {kingInCheckSq && checkAttackers.length > 0 && (
                  <svg
                    viewBox="0 0 100 100"
                    className="pointer-events-none absolute inset-0 w-full h-full z-10"
                    aria-hidden="true"
                  >
                    <defs>
                      <marker
                        id="check-arrowhead"
                        markerWidth="5"
                        markerHeight="5"
                        refX="4"
                        refY="2.5"
                        orient="auto"
                      >
                        <polygon points="0 0, 5 2.5, 0 5" fill="#EF4444" />
                      </marker>
                    </defs>
                    {checkAttackers.map((attSq) => {
                      const a = sqToGridPercent(attSq, flipped);
                      const k = sqToGridPercent(kingInCheckSq, flipped);
                      const dx = k.x - a.x;
                      const dy = k.y - a.y;
                      const len = Math.hypot(dx, dy) || 1;
                      const trimEnd = 3.2;
                      const trimStart = 2.0;
                      const x1 = a.x + (dx / len) * trimStart;
                      const y1 = a.y + (dy / len) * trimStart;
                      const x2 = k.x - (dx / len) * trimEnd;
                      const y2 = k.y - (dy / len) * trimEnd;
                      return (
                        <line
                          key={attSq}
                          x1={x1}
                          y1={y1}
                          x2={x2}
                          y2={y2}
                          stroke="#EF4444"
                          strokeWidth="1.4"
                          strokeOpacity="0.9"
                          strokeLinecap="round"
                          markerEnd="url(#check-arrowhead)"
                        />
                      );
                    })}
                  </svg>
                )}
              </div>
              {promotionOverlay}
              {endGameOverlay}
            </div>
          )}

          {/* Bottom player strip */}
          <div className="flex items-center justify-between px-1 text-sm">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-2.5 h-2.5 rounded-full border shrink-0 ${
                  !flipped
                    ? 'bg-orange-400 border-amber-700'
                    : 'bg-red-700 border-amber-400'
                }`}
              />
              <span className="font-semibold text-[#17201C] truncate">
                {!flipped
                  ? isOnline
                    ? room.hostName
                    : user.displayName?.split(' ')[0] || 'Jij'
                  : opponentName}
              </span>
              <span className="text-xs text-[#5C6963]">
                {sideLabel(!flipped ? 'w' : 'b', is3D)}
              </span>
            </div>
            <div className="flex items-center gap-0.5 h-5">
              {(!flipped ? captured.whiteCaptured : captured.blackCaptured).slice(0, 10).map((p, i) => (
                <ChessPieceSvg key={i} type={p} color={!flipped ? 'b' : 'w'} className="w-4 h-4" />
              ))}
              {!flipped && captured.advantage > 0 && (
                <span className="font-mono text-xs text-[#0F4C35] ml-1">+{captured.advantage}</span>
              )}
              {flipped && captured.advantage < 0 && (
                <span className="font-mono text-xs text-[#0F4C35] ml-1">+{Math.abs(captured.advantage)}</span>
              )}
            </div>
          </div>
        </div>

        {/* Right sidebar */}
        <aside className="space-y-4">
          {/* Status card */}
          <div className="bg-white border border-[#D4CEC1] rounded-xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-lg font-semibold text-[#17201C]">Wedstrijdstatus</h2>
              <button
                type="button"
                onClick={() => setFlipped((f) => !f)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4D5A54] hover:text-[#0F4C35] cursor-pointer"
              >
                <ArrowUpDown className="w-3.5 h-3.5" />
                Draai bord
              </button>
            </div>
            <p
              className={`text-sm font-medium flex items-center gap-2 ${
                isCheckmate ? 'text-[#B33A32] font-bold' : 'text-[#0F4C35]'
              }`}
            >
              {isThinking && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
              {isCheckmate && <Crown className="w-4 h-4 shrink-0 text-[#B33A32]" />}
              {statusText}
            </p>
            {checkmateProof && (
              <p className="mt-2.5 p-2.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#7F1D1D] leading-relaxed">
                {checkmateProof}
              </p>
            )}
            {isOnline && drawOfferedToMe && room.status === 'playing' && (
              <div className="mt-3 p-3 rounded-lg bg-[#F4EFE0] border border-[#D9C897] flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#3B2E11]">
                  Tegenstander biedt remise aan
                </span>
                <button
                  type="button"
                  onClick={() => void handleOfferOrAcceptDraw()}
                  className="px-2.5 py-1 text-xs font-semibold rounded bg-[#0F4C35] text-white cursor-pointer"
                >
                  Accepteren
                </button>
              </div>
            )}
          </div>

          {/* Stockfish 19 Engine panel (AI mode) */}
          {!isOnline && (
            <div className="bg-white border border-[#D4CEC1] rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-[#0F4C35]" />
                  <h2 className="font-display text-base font-semibold text-[#17201C]">
                    {engineStatus === 'fallback' ? 'House AI (Fallback)' : 'Stockfish 19'}
                  </h2>
                </div>
                <span className="text-[11px] font-mono text-[#5C6963]">
                  {engineStatus === 'booting'
                    ? 'Laden...'
                    : evalInfo && evalInfo.depth > 0
                      ? `diepte ${evalInfo.depth}`
                      : 'klaar'}
                </span>
              </div>

              {/* Evaluation bar */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="text-[#4D5A54]">Hollanders</span>
                  <span className="font-semibold text-[#17201C]">
                    {evalInfo ? formatEvalLabel(evalInfo) : '+0.0'}
                  </span>
                  <span className="text-[#4D5A54]">Spanjaarden</span>
                </div>
                <div className="h-2.5 w-full rounded-full overflow-hidden bg-[#2C1F1B] border border-[#D4CEC1]">
                  <div
                    className="h-full bg-[#E9DEC5] transition-all duration-300"
                    style={{ width: `${whitePct}%` }}
                  />
                </div>
              </div>

              {/* Preset Difficulty */}
              <div className="grid grid-cols-3 gap-1.5">
                {(['easy', 'medium', 'hard'] as Difficulty[]).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => {
                      setAiDifficulty(lvl);
                      setSkillLevel(STOCKFISH_PRESETS[lvl].skillLevel);
                    }}
                    className={`py-1.5 px-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      aiDifficulty === lvl
                        ? 'bg-[#0F4C35] text-white border-[#0F4C35]'
                        : 'bg-[#F9F7F2] text-[#4D5A54] border-[#D4CEC1] hover:border-[#0F4C35]'
                    }`}
                  >
                    {STOCKFISH_PRESETS[lvl].label}
                  </button>
                ))}
              </div>

              {/* Fine-grained Skill Level slider (0..20) */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#4D5A54]">Sterkte (Skill Level)</span>
                  <span className="font-mono font-semibold text-[#17201C]">{skillLevel} / 20</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={20}
                  step={1}
                  value={skillLevel}
                  onChange={(e) => setSkillLevel(Number(e.target.value))}
                  className="w-full accent-[#0F4C35] cursor-pointer"
                  aria-label="Stockfish Skill Level"
                />
              </div>

              {/* Hint button */}
              <button
                type="button"
                disabled={!isMyTurn || isGameOver || isThinking || hintBusy}
                onClick={() => void handleRequestHint()}
                className="w-full inline-flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-[#F0F9FF] border border-[#7DD3FC] text-xs font-semibold text-[#0369A1] hover:bg-[#E0F2FE] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {hintBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Lightbulb className="w-3.5 h-3.5" />}
                {hintMove
                  ? `Hint: ${hintMove.from} → ${hintMove.to}`
                  : hintBusy
                    ? 'Stockfish berekent hint...'
                    : 'Toon beste zet (Hint)'}
              </button>
            </div>
          )}

          {/* Move list */}
          <div className="bg-white border border-[#D4CEC1] rounded-xl p-5">
            <h2 className="font-display text-lg font-semibold text-[#17201C] mb-3">Zettenlijst</h2>
            {movePairs.length === 0 ? (
              <p className="text-sm text-[#64706A]">Nog geen zetten gespeeld.</p>
            ) : (
              <div className="max-h-60 overflow-y-auto pr-1">
                <table className="w-full text-sm font-mono tabular-nums">
                  <tbody>
                    {movePairs.map((row) => (
                      <tr key={row.num} className="border-b border-[#F0ECE2] last:border-b-0">
                        <td className="py-1.5 text-[#75817B] w-8">{row.num}.</td>
                        <td className="py-1.5 text-[#17201C] font-medium">{row.white}</td>
                        <td className="py-1.5 text-[#4D5A54]">{row.black}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-2">
            {isOnline && room.status === 'playing' && !drawOfferedToMe && (
              <button
                type="button"
                disabled={room.state.drawOfferBy === user.uid}
                onClick={() => void handleOfferOrAcceptDraw()}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-white border border-[#D4CEC1] text-sm font-medium text-[#17201C] hover:border-[#0F4C35] disabled:opacity-60 transition-colors cursor-pointer"
              >
                <Handshake className="w-4 h-4" />
                {room.state.drawOfferBy === user.uid ? 'Remise aangeboden' : 'Remise aanbieden'}
              </button>
            )}

            {(isGameOver || !isOnline) && (
              <button
                type="button"
                disabled={rematchBusy}
                onClick={() => void handleRematch()}
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-lg bg-[#0F4C35] text-white text-sm font-semibold hover:bg-[#0B3A28] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {isOnline && room.rematchRoomId ? (
                  <>
                    <Users className="w-4 h-4" />
                    Naar rematch-tafel
                  </>
                ) : (
                  <>
                    <RotateCcw className="w-4 h-4" />
                    {rematchBusy ? 'Rematch aanmaken...' : isGameOver ? 'Opnieuw spelen' : 'Nieuwe partij'}
                  </>
                )}
              </button>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
