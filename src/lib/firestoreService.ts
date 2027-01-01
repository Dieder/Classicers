import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import { isRoomExpired, TABLE_EXPIRED_REASON } from './roomExpiry';
import { buildInitialPoolRoomState } from '../games/pool/core/GameEngine';
import { CAMEL_ORDER } from '../games/camelderby/game/constants';
import type {
  GameMode as CamelGameMode,
  MatchFormat as CamelMatchFormat,
} from '../games/camelderby/game/types';
import type {
  AnyRoomState,
  CamelDerbyRoomState,
  GameAvailability,
  GameRoom,
  GameType,
  MatchRecord,
  MatchResult,
  PegColor,
  PlayerStats,
  RoomChatMessage,
  RoomInvite,
  RoomVisibility,
} from '../types/game';

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode(length = 8): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += ROOM_ALPHABET[bytes[i] % ROOM_ALPHABET.length];
  }
  return out;
}

function clampString(val: string | null | undefined, max: number, fallback = ''): string {
  const trimmed = (val ?? fallback).trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, max);
}

export function getInitialStateForGame(gameType: GameType): AnyRoomState {
  switch (gameType) {
    case 'tictactoe':
      return { board: Array(9).fill(''), winningLine: [] };
    case 'chess':
      return {
        fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
        lastFrom: '',
        lastTo: '',
        moves: [],
        drawOfferBy: '',
      };
    case 'mastermind':
      return {
        guesses: [],
        revealedSecret: [],
        maxTurns: 10,
      };
    case 'pool':
      return buildInitialPoolRoomState();
    case 'camelderby':
      return {
        seats: [],
        participantIds: [],
        maxPlayers: 4,
        mode: 'standaard',
        format: 'championship',
        camelState: null,
        stateVersion: 0,
      };
    case 'yahtzee':
    case 'encore':
    case 'catan':
    case 'carcassonne':
    case 'hearts':
    case 'oldmaid':
    case 'paodekuai':
    case 'guandan':
    case 'heat':
    case 'breakout':
    case 'pacman':
    case 'suko':
    case 'spaceinvaders':
    case 'galaga':
    case 'petch':
    case 'bookworm':
    case 'blockdrop':
    case 'chickenpanic':
    case 'typequest':
    case 'rifrijk':
      return {
        dice: [1, 2, 3, 4, 5],
        held: [false, false, false, false, false],
        rollsLeft: 3,
        hostScores: {},
        guestScores: {},
        hostYahtzeeBonus: 0,
        guestYahtzeeBonus: 0,
        turnStarted: false,
      };
  }
}

export async function syncUserProfile(user: User): Promise<void> {
  const displayName = clampString(user.displayName, 80, 'Player');
  const email = clampString(user.email, 254, 'unknown@example.com');
  const photoURL = clampString(user.photoURL, 500, '');

  const userPath = `users/${user.uid}`;
  try {
    const userRef = doc(db, 'users', user.uid);
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        displayName,
        email,
        photoURL,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, {
        displayName,
        email,
        photoURL,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }

  const statsPath = `playerStats/${user.uid}`;
  try {
    const statsRef = doc(db, 'playerStats', user.uid);
    const snap = await getDoc(statsRef);
    if (!snap.exists()) {
      await setDoc(statsRef, {
        uid: user.uid,
        displayName,
        photoURL,
        gamesPlayed: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        tttWins: 0,
        chessWins: 0,
        mastermindWins: 0,
        yahtzeeBest: 0,
        yahtzeeWins: 0,
        breakoutBest: 0,
        pacmanBest: 0,
        sukoBest: 0,
        spaceInvadersBest: 0,
        galagaBest: 0,
        petchBest: 0,
        bookwormBest: 0,
        blockDropBest: 0,
        updatedAt: serverTimestamp(),
      });
    } else {
      const existing = snap.data();
      if (existing.displayName !== displayName || existing.photoURL !== photoURL) {
        await updateDoc(statsRef, {
          displayName,
          photoURL,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, statsPath);
  }
}

export async function createGameRoom(params: {
  user: User;
  gameType: GameType;
  visibility: RoomVisibility;
  mastermindSecret?: PegColor[];
  yahtzeeMaxPlayers?: number;
  camelMode?: CamelGameMode;
  camelFormat?: CamelMatchFormat;
}): Promise<GameRoom> {
  const {
    user,
    gameType,
    visibility,
    mastermindSecret,
    yahtzeeMaxPlayers,
    camelMode,
    camelFormat,
  } = params;
  const roomId = generateRoomCode(8);
  const hostName = clampString(user.displayName, 80, 'Player');
  const roomPath = `rooms/${roomId}`;
  let state = getInitialStateForGame(gameType);

  if (gameType === 'camelderby') {
    const cap = Math.min(6, Math.max(2, Math.round(yahtzeeMaxPlayers ?? 4)));
    state = {
      seats: [
        {
          uid: user.uid,
          name: hostName,
          color: CAMEL_ORDER[0],
          isAi: false,
        },
      ],
      participantIds: [user.uid],
      maxPlayers: cap,
      mode: camelMode ?? 'standaard',
      format: camelFormat ?? 'championship',
      camelState: null,
      stateVersion: 0,
    };
  } else if (gameType === 'yahtzee' || gameType === 'encore' || gameType === 'catan') {
    const cap = Math.min(5, Math.max(2, Math.round(yahtzeeMaxPlayers ?? 5)));
    state = {
      dice: [1, 2, 3, 4, 5],
      held: [false, false, false, false, false],
      rollsLeft: 3,
      hostScores: {},
      guestScores: {},
      hostYahtzeeBonus: 0,
      guestYahtzeeBonus: 0,
      turnStarted: false,
      maxPlayers: cap,
      participantIds: [user.uid],
      seats: [
        {
          uid: user.uid,
          name: hostName,
          scores: {},
          yahtzeeBonus: 0,
        },
      ],
    };
  }

  const payload = {
    id: roomId,
    gameType,
    visibility,
    status: 'waiting' as const,
    hostId: user.uid,
    hostName,
    guestId: '',
    guestName: '',
    turnUid: user.uid,
    winnerId: '',
    winReason: '',
    state,
    moveCount: 0,
    rematchRoomId: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'rooms', roomId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, roomPath);
  }

  if (gameType === 'mastermind' && mastermindSecret && mastermindSecret.length === 4) {
    const secretPath = `rooms/${roomId}/secrets/mastermind`;
    try {
      await setDoc(doc(db, 'rooms', roomId, 'secrets', 'mastermind'), {
        code: mastermindSecret,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, secretPath);
    }
  }

  return { ...payload, createdAt: null, updatedAt: null };
}

export async function fetchRoom(roomId: string): Promise<GameRoom | null> {
  const cleanId = roomId.trim().toUpperCase();
  if (!/^[a-zA-Z0-9_-]{4,40}$/.test(cleanId)) return null;
  const path = `rooms/${cleanId}`;
  try {
    const snap = await getDoc(doc(db, 'rooms', cleanId));
    if (!snap.exists()) return null;
    return snap.data() as GameRoom;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function joinGameRoom(room: GameRoom, user: User): Promise<void> {
  if (room.status !== 'waiting' || isRoomExpired(room)) return;
  const path = `rooms/${room.id}`;
  const guestName = clampString(user.displayName, 80, 'Player');

  if (room.gameType === 'camelderby') {
    const cState = room.state as CamelDerbyRoomState;
    const currentSeats = Array.isArray(cState.seats)
      ? cState.seats
      : [{ uid: room.hostId, name: room.hostName, color: CAMEL_ORDER[0], isAi: false }];
    const maxPlayers = Math.min(6, Math.max(2, cState.maxPlayers ?? 4));

    if (currentSeats.some((s) => s.uid === user.uid) || currentSeats.length >= maxPlayers) {
      return;
    }

    const usedColors = new Set(currentSeats.map((s) => s.color));
    const nextColor =
      CAMEL_ORDER.find((c) => !usedColors.has(c)) ??
      CAMEL_ORDER[currentSeats.length % CAMEL_ORDER.length];
    const nextSeats = [
      ...currentSeats,
      { uid: user.uid, name: guestName, color: nextColor, isAi: false },
    ];
    const nextIds = nextSeats.map((s) => s.uid);
    const shouldAutoStart = nextSeats.length >= maxPlayers;
    try {
      await updateDoc(doc(db, 'rooms', room.id), {
        guestId: room.guestId || user.uid,
        guestName: room.guestName || guestName,
        state: {
          ...cState,
          seats: nextSeats,
          participantIds: nextIds,
          maxPlayers,
        },
        status: shouldAutoStart ? 'playing' : 'waiting',
        turnUid: room.hostId,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
    return;
  }

  if (room.gameType === 'yahtzee' || room.gameType === 'encore' || room.gameType === 'catan') {
    const yState = room.state as import('../types/game').YahtzeeState;
    const currentSeats = Array.isArray(yState.seats)
      ? yState.seats
      : [{ uid: room.hostId, name: room.hostName, scores: yState.hostScores ?? {}, yahtzeeBonus: yState.hostYahtzeeBonus ?? 0 }];
    const maxPlayers = Math.min(5, Math.max(2, yState.maxPlayers ?? 5));

    if (currentSeats.some((s) => s.uid === user.uid) || currentSeats.length >= maxPlayers) {
      return;
    }

    const nextSeats = [
      ...currentSeats,
      { uid: user.uid, name: guestName, scores: {}, yahtzeeBonus: 0 },
    ];
    const nextIds = nextSeats.map((s) => s.uid);
    const shouldAutoStart = nextSeats.length >= maxPlayers;
    try {
      await updateDoc(doc(db, 'rooms', room.id), {
        guestId: room.guestId || user.uid,
        guestName: room.guestName || guestName,
        state: {
          ...yState,
          seats: nextSeats,
          participantIds: nextIds,
          maxPlayers,
        },
        status: shouldAutoStart ? 'playing' : 'waiting',
        turnUid: room.hostId,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
    return;
  }

  if (room.hostId === user.uid || room.guestId !== '') {
    return;
  }
  // In Mastermind, the guest is the Codebreaker and moves first.
  const firstTurnUid = room.gameType === 'mastermind' ? user.uid : room.hostId;
  try {
    await updateDoc(doc(db, 'rooms', room.id), {
      guestId: user.uid,
      guestName,
      status: 'playing',
      turnUid: firstTurnUid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function startYahtzeeRoom(room: GameRoom): Promise<void> {
  if (
    (room.gameType !== 'yahtzee' &&
      room.gameType !== 'encore' &&
      room.gameType !== 'catan' &&
      room.gameType !== 'camelderby') ||
    room.status !== 'waiting' ||
    isRoomExpired(room)
  ) {
    return;
  }
  const path = `rooms/${room.id}`;
  try {
    await updateDoc(doc(db, 'rooms', room.id), {
      status: 'playing',
      turnUid: room.hostId,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function submitRoomMove(params: {
  roomId: string;
  state: AnyRoomState;
  turnUid: string;
  nextMoveCount: number;
  status?: 'playing' | 'finished';
  winnerId?: string;
  winReason?: string;
}): Promise<void> {
  const path = `rooms/${params.roomId}`;
  try {
    await updateDoc(doc(db, 'rooms', params.roomId), {
      state: params.state,
      turnUid: params.turnUid,
      moveCount: params.nextMoveCount,
      status: params.status ?? 'playing',
      winnerId: clampString(params.winnerId, 128, ''),
      winReason: clampString(params.winReason, 80, ''),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function resignOrAbandonRoom(params: {
  room: GameRoom;
  userUid: string;
}): Promise<void> {
  const { room, userUid } = params;
  const path = `rooms/${room.id}`;
  const isWaiting = room.status === 'waiting';
  const opponentId = userUid === room.hostId ? room.guestId : room.hostId;
  try {
    await updateDoc(doc(db, 'rooms', room.id), {
      status: isWaiting ? 'abandoned' : 'finished',
      winnerId: isWaiting ? '' : opponentId,
      winReason: isWaiting ? 'Host closed table' : 'Opponent resigned',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function closeExpiredRoom(room: GameRoom): Promise<void> {
  if (room.status !== 'waiting' && room.status !== 'playing') return;
  const path = `rooms/${room.id}`;
  try {
    await updateDoc(doc(db, 'rooms', room.id), {
      status: 'abandoned',
      winnerId: '',
      winReason: TABLE_EXPIRED_REASON,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function linkRematchRoom(oldRoomId: string, rematchRoomId: string): Promise<void> {
  const path = `rooms/${oldRoomId}`;
  try {
    await updateDoc(doc(db, 'rooms', oldRoomId), {
      rematchRoomId,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function fetchMastermindSecret(roomId: string): Promise<PegColor[] | null> {
  const path = `rooms/${roomId}/secrets/mastermind`;
  try {
    const snap = await getDoc(doc(db, 'rooms', roomId, 'secrets', 'mastermind'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return Array.isArray(data.code) ? (data.code as PegColor[]) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export function subscribeToRoom(
  roomId: string,
  onData: (room: GameRoom | null) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const path = `rooms/${roomId}`;
  return onSnapshot(
    doc(db, 'rooms', roomId),
    (snap) => {
      onData(snap.exists() ? (snap.data() as GameRoom) : null);
    },
    (err) => {
      if (onError) onError(err);
      handleFirestoreError(err, OperationType.GET, path);
    },
  );
}

export function subscribeToPublicWaitingRooms(
  onData: (rooms: GameRoom[]) => void,
): Unsubscribe {
  const q = query(
    collection(db, 'rooms'),
    where('visibility', '==', 'public'),
    where('status', '==', 'waiting'),
    limit(20),
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as GameRoom)
        .filter((r) => !isRoomExpired(r))
        .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
      onData(items);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'rooms');
    },
  );
}

export async function fetchMyRooms(uid: string): Promise<GameRoom[]> {
  try {
    const [hostSnap, guestSnap] = await Promise.all([
      getDocs(query(collection(db, 'rooms'), where('hostId', '==', uid), limit(15))),
      getDocs(query(collection(db, 'rooms'), where('guestId', '==', uid), limit(15))),
    ]);
    const map = new Map<string, GameRoom>();
    for (const d of hostSnap.docs) map.set(d.id, d.data() as GameRoom);
    for (const d of guestSnap.docs) map.set(d.id, d.data() as GameRoom);
    return Array.from(map.values()).sort(
      (a, b) => (b.updatedAt?.toMillis() ?? 0) - (a.updatedAt?.toMillis() ?? 0),
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'rooms');
  }
}

export async function fetchLeaderboard(): Promise<PlayerStats[]> {
  try {
    const q = query(
      collection(db, 'playerStats'),
      where('wins', '>=', 0),
      orderBy('wins', 'desc'),
      limit(25),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PlayerStats);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'playerStats');
  }
}

export async function fetchMatchHistory(uid: string): Promise<MatchRecord[]> {
  try {
    const q = query(collection(db, 'matches'), where('ownerId', '==', uid), limit(40));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<MatchRecord, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'matches');
  }
}

export async function recordMatchResult(params: {
  user: User;
  gameType: GameType;
  mode: 'ai' | 'online' | 'solo';
  difficulty: string;
  opponentName: string;
  result: MatchResult;
  scoreLabel: string;
  roomId?: string;
  yahtzeeScore?: number;
  breakoutScore?: number;
  pacmanScore?: number;
  sukoScore?: number;
  spaceInvadersScore?: number;
  galagaScore?: number;
  petchScore?: number;
  bookwormScore?: number;
  blockDropScore?: number;
}): Promise<void> {
  const {
    user,
    gameType,
    mode,
    difficulty,
    opponentName,
    result,
    scoreLabel,
    roomId = '',
    yahtzeeScore,
    breakoutScore,
    pacmanScore,
    sukoScore,
    spaceInvadersScore,
    galagaScore,
    petchScore,
    bookwormScore,
    blockDropScore,
  } = params;
  const displayName = clampString(user.displayName, 80, 'Player');
  const photoURL = clampString(user.photoURL, 500, '');

  try {
    await addDoc(collection(db, 'matches'), {
      ownerId: user.uid,
      gameType,
      mode,
      difficulty: clampString(difficulty, 24, ''),
      opponentName: clampString(opponentName, 80, 'Opponent'),
      result,
      scoreLabel: clampString(scoreLabel, 60, ''),
      roomId: clampString(roomId, 40, ''),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'matches');
  }

  const statsPath = `playerStats/${user.uid}`;
  try {
    const statsRef = doc(db, 'playerStats', user.uid);
    const snap = await getDoc(statsRef);
    const current: Partial<PlayerStats> = snap.exists() ? (snap.data() as PlayerStats) : {};
    const won = result === 'win' ? 1 : 0;
    const drew = result === 'draw' ? 1 : 0;
    const lost = result === 'loss' ? 1 : 0;
    const bestYahtzee = Math.max(
      current.yahtzeeBest ?? 0,
      Math.min(1575, Math.max(0, Math.round(yahtzeeScore ?? 0))),
    );

    const bestBreakout = Math.max(
      current.breakoutBest ?? 0,
      Math.min(10000000, Math.max(0, Math.round(breakoutScore ?? 0))),
    );

    const bestPacman = Math.max(
      current.pacmanBest ?? 0,
      Math.min(10000000, Math.max(0, Math.round(pacmanScore ?? 0))),
    );

    const bestSuko = Math.max(
      current.sukoBest ?? 0,
      Math.min(1000000, Math.max(0, Math.round(sukoScore ?? 0))),
    );

    const bestSpaceInvaders = Math.max(
      current.spaceInvadersBest ?? 0,
      Math.min(10000000, Math.max(0, Math.round(spaceInvadersScore ?? 0))),
    );

    const bestGalaga = Math.max(
      current.galagaBest ?? 0,
      Math.min(10000000, Math.max(0, Math.round(galagaScore ?? 0))),
    );

    const bestPetch = Math.max(
      current.petchBest ?? 0,
      Math.min(10000000, Math.max(0, Math.round(petchScore ?? 0))),
    );

    const bestBookworm = Math.max(
      current.bookwormBest ?? 0,
      Math.min(10000000, Math.max(0, Math.round(bookwormScore ?? 0))),
    );

    const bestBlockDrop = Math.max(
      current.blockDropBest ?? 0,
      Math.min(10000000, Math.max(0, Math.round(blockDropScore ?? 0))),
    );

    const next = {
      uid: user.uid,
      displayName,
      photoURL,
      gamesPlayed: (current.gamesPlayed ?? 0) + 1,
      wins: (current.wins ?? 0) + won,
      draws: (current.draws ?? 0) + drew,
      losses: (current.losses ?? 0) + lost,
      tttWins: (current.tttWins ?? 0) + (gameType === 'tictactoe' ? won : 0),
      chessWins: (current.chessWins ?? 0) + (gameType === 'chess' ? won : 0),
      mastermindWins: (current.mastermindWins ?? 0) + (gameType === 'mastermind' ? won : 0),
      yahtzeeWins: (current.yahtzeeWins ?? 0) + (gameType === 'yahtzee' ? won : 0),
      yahtzeeBest: bestYahtzee,
      breakoutBest: bestBreakout,
      pacmanBest: bestPacman,
      sukoBest: bestSuko,
      spaceInvadersBest: bestSpaceInvaders,
      galagaBest: bestGalaga,
      petchBest: bestPetch,
      bookwormBest: bestBookworm,
      blockDropBest: bestBlockDrop,
      updatedAt: serverTimestamp(),
    };

    if (snap.exists()) {
      await updateDoc(statsRef, {
        displayName: next.displayName,
        photoURL: next.photoURL,
        gamesPlayed: next.gamesPlayed,
        wins: next.wins,
        draws: next.draws,
        losses: next.losses,
        tttWins: next.tttWins,
        chessWins: next.chessWins,
        mastermindWins: next.mastermindWins,
        yahtzeeWins: next.yahtzeeWins,
        yahtzeeBest: next.yahtzeeBest,
        breakoutBest: next.breakoutBest,
        pacmanBest: next.pacmanBest,
        sukoBest: next.sukoBest,
        spaceInvadersBest: next.spaceInvadersBest,
        galagaBest: next.galagaBest,
        petchBest: next.petchBest,
        bookwormBest: next.bookwormBest,
        blockDropBest: next.blockDropBest,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(statsRef, next);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, statsPath);
  }
}

export function subscribeToGameAvailability(
  onData: (map: Partial<Record<GameType, GameAvailability>>) => void,
  onError?: (err: unknown) => void,
): Unsubscribe {
  const path = 'gameAvailability';
  const q = query(collection(db, path), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const next: Partial<Record<GameType, GameAvailability>> = {};
      for (const d of snap.docs) {
        const data = d.data() as GameAvailability;
        if (data && data.gameId) {
          next[data.gameId] = {
            gameId: data.gameId,
            hidden: Boolean(data.hidden),
            disabled: Boolean(data.disabled),
            reason: typeof data.reason === 'string' ? data.reason.slice(0, 160) : '',
            updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy.slice(0, 254) : '',
            updatedAt: data.updatedAt ?? null,
          };
        }
      }
      onData(next);
    },
    (err) => {
      onError?.(err);
      handleFirestoreError(err, OperationType.LIST, path);
    },
  );
}

export async function setGameAvailability(params: {
  gameId: GameType;
  hidden: boolean;
  disabled: boolean;
  reason: string;
  user: User;
}): Promise<void> {
  const { gameId, hidden, disabled, reason, user } = params;
  const path = `gameAvailability/${gameId}`;
  const payload = {
    gameId,
    hidden: Boolean(hidden),
    disabled: Boolean(disabled),
    reason: clampString(reason, 160, ''),
    updatedBy: clampString(user.email, 254, ''),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'gameAvailability', gameId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// ---------- Room Email Invites & Instant In-App Notifications ----------

export async function createRoomInvites(params: {
  room: GameRoom;
  emails: string[];
  hostUser: User;
}): Promise<number> {
  const { room, emails, hostUser } = params;
  const hostName = clampString(hostUser.displayName, 80, 'Player');
  const hostEmail = (hostUser.email ?? '').trim().toLowerCase();
  const unique = Array.from(
    new Set(
      emails
        .map((e) => e.trim().toLowerCase())
        .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e !== hostEmail),
    ),
  ).slice(0, 10);

  let sent = 0;
  for (const invitedEmail of unique) {
    try {
      await addDoc(collection(db, 'roomInvites'), {
        roomId: room.id,
        gameType: room.gameType,
        hostId: hostUser.uid,
        hostName,
        invitedEmail,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      sent += 1;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'roomInvites');
    }
  }
  return sent;
}

export function subscribeToIncomingInvites(
  email: string,
  onData: (invites: RoomInvite[]) => void,
): Unsubscribe {
  const cleanEmail = email.trim().toLowerCase();
  const q = query(
    collection(db, 'roomInvites'),
    where('invitedEmail', '==', cleanEmail),
    where('status', '==', 'pending'),
    limit(10),
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<RoomInvite, 'id'>) }))
        .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
      onData(list);
    },
    () => {
      onData([]);
    },
  );
}

export async function updateRoomInviteStatus(
  inviteId: string,
  status: 'accepted' | 'dismissed',
): Promise<void> {
  const path = `roomInvites/${inviteId}`;
  try {
    await updateDoc(doc(db, 'roomInvites', inviteId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// ---------- Open Table / Room Chat (with Emoticons) ----------

export function subscribeToRoomChat(
  roomId: string,
  onData: (messages: RoomChatMessage[]) => void,
): Unsubscribe {
  const q = query(
    collection(db, 'rooms', roomId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(60),
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<RoomChatMessage, 'id'>),
      }));
      onData(items);
    },
    () => {
      onData([]);
    },
  );
}

export async function sendRoomChatMessage(params: {
  roomId: string;
  user: User;
  text: string;
}): Promise<void> {
  const cleanText = clampString(params.text, 400, '');
  if (!cleanText) return;
  const senderName = clampString(params.user.displayName, 80, 'Player');
  const path = `rooms/${params.roomId}/messages`;
  try {
    await addDoc(collection(db, 'rooms', params.roomId, 'messages'), {
      senderId: params.user.uid,
      senderName,
      text: cleanText,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

// ---------- Admin Analytics ----------

export interface AdminAnalyticsData {
  matches: MatchRecord[];
  rooms: GameRoom[];
}

export async function fetchAdminAnalytics(): Promise<AdminAnalyticsData> {
  const [matchesSnap, roomsSnap] = await Promise.all([
    getDocs(query(collection(db, 'matches'), orderBy('createdAt', 'desc'), limit(500))),
    getDocs(query(collection(db, 'rooms'), orderBy('createdAt', 'desc'), limit(500))),
  ]);
  const matches = matchesSnap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<MatchRecord, 'id'>),
  }));
  const rooms = roomsSnap.docs.map((d) => d.data() as GameRoom);
  return { matches, rooms };
}
