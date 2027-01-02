import { useEffect, useRef, useState } from 'react';
import { ArrowRight, BookOpen, Bot, Power, Users } from 'lucide-react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { LanguageProvider, useI18n } from './i18n/LanguageContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { TopBar, type NavSection } from './components/TopBar';
import { SignInModal } from './components/SignInModal';
import { GameSetupModal } from './components/GameSetupModal';
import { LiveRoomsSection } from './components/LiveRoomsSection';
import { LeaderboardSection } from './components/LeaderboardSection';
import { HistorySection } from './components/HistorySection';
import { AdminGamesSection } from './components/AdminGamesSection';
import { MultiPlayerWaitingRoom } from './components/MultiPlayerWaitingRoom';
import { FloatingRoomChat } from './components/RoomChatPanel';
import { RoomInviteNotifications } from './components/RoomInviteNotifications';
import { TicTacToeGame } from './games/tictactoe/TicTacToeGame';
import { ChessGame } from './games/chess/ChessGame';
import { MastermindGame } from './games/mastermind/MastermindGame';
import { YahtzeeGame } from './games/thinkdouble/ThinkDoubleGame';
import { EncoreGame } from './games/encore/EncoreGame';
import { BreakoutGame } from './games/breakout/BreakoutGame';
import { PacmanGame } from './games/pacman/PacmanGame';
import { SukoGame } from './games/suko/SukoGame';
import { SpaceInvadersGame } from './games/spaceinvaders/SpaceInvadersGame';
import { GalagaGame } from './games/galaga/GalagaGame';
import { PetchGame } from './games/petch/PetchGame';
import { BookwormGame } from './games/chainletters/ChainLettersGame';
import { BlockDropGame } from './games/blockdrop/BlockDropGame';
import { CatanGame } from './games/earlyexplorers/EarlyExplorersGame';
import { CarcassonneGame } from './games/medievalroads/MedievalRoadsGame';
import { PoolGame } from './games/pool/ui/PoolGame';
import { HeartsGame } from './games/hearts/HeartsGame';
import { OldMaidGame } from './games/oldmaid/OldMaidGame';
import { PaoDeKuaiGame } from './games/paodekuai/PaoDeKuaiGame';
import { GuanDanGame } from './games/guandan/GuanDanGame';
import { CardRulesModal } from './games/cards/CardRulesModal';
import { HEARTS_RULES_NL } from './games/hearts/rulesContent';
import { OLDMAID_RULES_NL } from './games/oldmaid/rulesContent';
import { PDK_RULES_NL } from './games/paodekuai/rulesContent';
import { GUANDAN_RULES_NL } from './games/guandan/rulesContent';
import { HeatGame } from './games/fcr/FcrGame';
import { HeatRulesModal } from './games/fcr/FcrRulesModal';
import { ChickenPanicGame } from './games/chickenpanic/ChickenPanicGame';
import { TypeQuestGame } from './games/typequest/TypeQuestGame';
import { CamelDerbyGame } from './games/camelderby/CamelDerbyGame';
import { RifrijkGame } from './games/rifrijk/RifrijkGame';
import { RifrijkRulesModal } from './games/rifrijk/RifrijkRulesModal';
import type {
  GameMode as CamelGameMode,
  MatchFormat as CamelMatchFormat,
} from './games/camelderby/game/types';
import type { PoolRoomState } from './games/pool/core/types';
import { GAME_CATALOG, HERO_IMAGE, getGameById } from './data/games';
import {
  closeExpiredRoom,
  createGameRoom,
  createRoomInvites,
  fetchLeaderboard,
  fetchMatchHistory,
  fetchMyRooms,
  fetchRoom,
  joinGameRoom,
  resignOrAbandonRoom,
  startYahtzeeRoom,
  subscribeToGameAvailability,
  subscribeToPublicWaitingRooms,
  subscribeToRoom,
} from './lib/firestoreService';
import { isAppAdmin } from './lib/admin';
import { isRoomExpired, TABLE_EXPIRED_REASON, useNow } from './lib/roomExpiry';
import type {
  ActiveSession,
  CamelDerbyRoomState,
  ChessState,
  Difficulty,
  GameAvailability,
  GameCatalogItem,
  GameRoom,
  GameType,
  MastermindState,
  MatchRecord,
  PegColor,
  PlayerStats,
  RoomVisibility,
  TicTacToeState,
  YahtzeeState,
} from './types/game';

function isUnifiedLobbyGame(gameType: GameType): boolean {
  return (
    gameType === 'yahtzee' ||
    gameType === 'encore' ||
    gameType === 'catan' ||
    gameType === 'carcassonne' ||
    gameType === 'pool' ||
    gameType === 'camelderby' ||
    gameType === 'rifrijk'
  );
}

function ParlorApp() {
  const {
    user,
    authReady,
    providers,
    signingIn,
    signingInProvider,
    authError,
    signInWithGoogle,
    signInWithOAuth,
    logout,
    clearAuthError,
  } = useAuth();
  const { t, lang, format, getLocalizedGame } = useI18n();

  const [section, setSection] = useState<NavSection>('games');
  const [playerModeFilter, setPlayerModeFilter] = useState<'all' | 'single' | 'multi'>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'arcade' | 'boardgame' | 'cardgame'>('all');
  const [setupGame, setSetupGame] = useState<GameCatalogItem | null>(null);
  const [setupInitialMode, setSetupInitialMode] = useState<'ai' | 'online'>('ai');
  const [setupHostOnly, setSetupHostOnly] = useState(false);
  const [rulesGame, setRulesGame] = useState<GameCatalogItem | null>(null);
  const [creatingRoom, setCreatingRoom] = useState(false);

  // Sign-in prompt state (only opens on explicit user intent, never on initial load)
  const [signInOpen, setSignInOpen] = useState(false);
  const [signInReason, setSignInReason] = useState<string | undefined>(undefined);
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);
  const [pendingRoomId, setPendingRoomId] = useState<string | null>(null);

  // Active game session & synced room
  const [session, setSession] = useState<ActiveSession | null>(null);
  const [liveRoom, setLiveRoom] = useState<GameRoom | null>(null);
  const [roomError, setRoomError] = useState<string | null>(null);

  // Lobby / Leaderboard / History data
  const [publicRooms, setPublicRooms] = useState<GameRoom[]>([]);
  const [myRooms, setMyRooms] = useState<GameRoom[]>([]);
  const [leaderboard, setLeaderboard] = useState<PlayerStats[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [leaderboardInitialMetric, setLeaderboardInitialMetric] = useState<string | null>(null);
  const [history, setHistory] = useState<MatchRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const expiredClosedRef = useRef<Set<string>>(new Set());

  const activeRoomNeedsClock = Boolean(
    session?.kind === 'room' &&
      liveRoom &&
      (liveRoom.status === 'waiting' || liveRoom.status === 'playing'),
  );
  const roomNowMs = useNow(activeRoomNeedsClock, 1000);
  const activeRoomExpired = Boolean(
    session?.kind === 'room' &&
      liveRoom &&
      (isRoomExpired(liveRoom, roomNowMs) ||
        (liveRoom.status === 'abandoned' && liveRoom.winReason === TABLE_EXPIRED_REASON)),
  );

  // Admin-managed game availability (hidden / offline)
  const [gameAvailability, setGameAvailability] = useState<
    Partial<Record<GameType, GameAvailability>>
  >({});
  const isAdmin = isAppAdmin(user);

  const isGameHidden = (id: GameType) => Boolean(gameAvailability[id]?.hidden);
  const isGameDisabled = (id: GameType) => Boolean(gameAvailability[id]?.disabled);
  const getGameDisabledReason = (id: GameType) => gameAvailability[id]?.reason?.trim() || '';

  // Subscribe to game availability flags (public non-PII operational state)
  useEffect(() => {
    const unsub = subscribeToGameAvailability(
      setGameAvailability,
      () => {
        // Leave default all-enabled catalog intact if rules/network momentarily fail
      },
    );
    return unsub;
  }, []);

  // Redirect non-admins away from admin view (e.g. after sign-out)
  useEffect(() => {
    if (section === 'admin' && !isAdmin) {
      setSection('games');
    }
  }, [isAdmin, section]);

  // Public waiting rooms live feed (guests can see open tables too)
  useEffect(() => {
    const unsub = subscribeToPublicWaitingRooms(setPublicRooms);
    return unsub;
  }, []);

  // Automatically close the active room once the 1-hour limit is reached
  useEffect(() => {
    if (!liveRoom || !user || session?.kind !== 'room') return;
    if (!isRoomExpired(liveRoom, roomNowMs)) return;
    if (expiredClosedRef.current.has(liveRoom.id)) return;

    const yState =
      liveRoom.gameType === 'yahtzee' ||
      liveRoom.gameType === 'encore' ||
      liveRoom.gameType === 'catan' ||
      liveRoom.gameType === 'camelderby'
        ? (liveRoom.state as YahtzeeState | CamelDerbyRoomState)
        : null;
    const isParticipant =
      liveRoom.hostId === user.uid ||
      liveRoom.guestId === user.uid ||
      Boolean(yState?.participantIds?.includes(user.uid));
    const canClose =
      liveRoom.status === 'waiting' ? liveRoom.hostId === user.uid : isParticipant;
    if (!canClose) return;

    expiredClosedRef.current.add(liveRoom.id);
    void closeExpiredRoom(liveRoom).catch(() => {
      expiredClosedRef.current.delete(liveRoom.id);
    });
  }, [liveRoom, roomNowMs, session?.kind, user]);

  // Load invite link room if present in query string (?room=CODE)
  useEffect(() => {
    if (!authReady) return;
    const params = new URLSearchParams(window.location.search);
    const code = params.get('room');
    if (!code) return;

    const cleanCode = code.trim().toUpperCase();
    if (!user) {
      setPendingRoomId(cleanCode);
      fetchRoom(cleanCode)
        .then((room) => {
          if (room && room.status === 'waiting') {
            const game = getLocalizedGame(getGameById(room.gameType));
            setSignInReason(
              format(t.signIn.invitePlayReason, {
                host: room.hostName,
                game: game.title,
                room: room.id,
              }),
            );
          } else {
            setSignInReason(format(t.signIn.inviteJoinReason, { room: cleanCode }));
          }
          setSignInOpen(true);
        })
        .catch(() => {
          setSignInReason(format(t.signIn.inviteJoinReason, { room: cleanCode }));
          setSignInOpen(true);
        });
    } else {
      void openAndJoinRoom(cleanCode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, user?.uid]);

  // Subscribe to active online room
  useEffect(() => {
    if (session?.kind !== 'room') {
      setLiveRoom(null);
      return;
    }
    setRoomError(null);
    const unsub = subscribeToRoom(
      session.roomId,
      (room) => {
        if (!room) {
          setRoomError(t.rooms.tableNotFound);
          setLiveRoom(null);
        } else {
          setLiveRoom(room);
        }
      },
      () => {
        setRoomError(t.rooms.tableConnectError);
      },
    );
    return unsub;
  }, [session?.kind, session?.kind === 'room' ? session.roomId : '']);

  // Fetch user's active rooms when viewing Live Rooms
  useEffect(() => {
    if (section !== 'rooms' || !user) {
      if (!user) setMyRooms([]);
      return;
    }
    fetchMyRooms(user.uid)
      .then(setMyRooms)
      .catch(() => {});
  }, [section, user]);

  // Fetch leaderboard on tab visit
  useEffect(() => {
    if (section !== 'leaderboard') return;
    setLeaderboardLoading(true);
    fetchLeaderboard()
      .then(setLeaderboard)
      .catch(() => {})
      .finally(() => setLeaderboardLoading(false));
  }, [section]);

  // Fetch personal history on tab visit
  useEffect(() => {
    if (section !== 'history' || !user) {
      if (!user) setHistory([]);
      return;
    }
    setHistoryLoading(true);
    fetchMatchHistory(user.uid)
      .then(setHistory)
      .catch(() => {})
      .finally(() => setHistoryLoading(false));
  }, [section, user]);

  function requireSignIn(reason: string, afterLogin?: () => void) {
    if (user) {
      afterLogin?.();
      return;
    }
    clearAuthError();
    setSignInReason(reason);
    setPendingAction(() => afterLogin ?? null);
    setSignInOpen(true);
  }

  async function finishSignIn(signedIn: typeof user) {
    if (!signedIn) return;
    setSignInOpen(false);
    setSignInReason(undefined);
    if (pendingRoomId) {
      const code = pendingRoomId;
      setPendingRoomId(null);
      await openAndJoinRoom(code, signedIn);
      return;
    }
    if (pendingAction) {
      const fn = pendingAction;
      setPendingAction(null);
      fn();
    }
  }

  async function handleSignInGoogleClick() {
    await finishSignIn(await signInWithGoogle());
  }

  async function handleSignInOAuthClick(provider: 'discord' | 'facebook') {
    await finishSignIn(await signInWithOAuth(provider));
  }

  async function openAndJoinRoom(roomId: string, overrideUser = user) {
    const activeUser = overrideUser;
    if (!activeUser) {
      setPendingRoomId(roomId);
      setSignInReason(format(t.signIn.inviteRoomReason, { room: roomId }));
      setSignInOpen(true);
      return;
    }

    setJoinError(null);
    const room = await fetchRoom(roomId);
    if (!room) {
      setJoinError(format(t.rooms.roomNotFound, { room: roomId }));
      return;
    }
    if (isGameDisabled(room.gameType)) {
      const reason = getGameDisabledReason(room.gameType);
      setJoinError(
        reason
          ? `${getLocalizedGame(getGameById(room.gameType)).title} is temporarily offline: ${reason}`
          : `${getLocalizedGame(getGameById(room.gameType)).title} is temporarily offline.`,
      );
      return;
    }
    if (room.status === 'abandoned') {
      setJoinError(
        room.winReason === TABLE_EXPIRED_REASON
          ? `Room ${roomId} has expired after the 1-hour limit and is now closed.`
          : format(t.rooms.roomClosed, { room: roomId }),
      );
      return;
    }
    if (isRoomExpired(room)) {
      const canCloseWaiting = room.status === 'waiting' && room.hostId === activeUser.uid;
      const canClosePlaying =
        room.status === 'playing' &&
        (room.hostId === activeUser.uid ||
          room.guestId === activeUser.uid ||
          Boolean(
            (room.gameType === 'yahtzee' ||
              room.gameType === 'encore' ||
              room.gameType === 'catan' ||
              room.gameType === 'camelderby') &&
              (room.state as YahtzeeState | CamelDerbyRoomState).participantIds?.includes(activeUser.uid),
          ));
      if (canCloseWaiting || canClosePlaying) {
        void closeExpiredRoom(room).catch(() => {});
      }
      setJoinError(`Room ${roomId} has expired after the 1-hour limit and is now closed.`);
      return;
    }
    if (
      room.gameType === 'yahtzee' ||
      room.gameType === 'encore' ||
      room.gameType === 'catan' ||
      room.gameType === 'camelderby'
    ) {
      const yState = room.state as YahtzeeState | CamelDerbyRoomState;
      const participants = yState.participantIds ?? [room.hostId, room.guestId].filter(Boolean);
      const maxPlayers = yState.maxPlayers ?? (room.gameType === 'camelderby' ? 4 : 2);
      const alreadySeated = participants.includes(activeUser.uid);

      if (room.status === 'waiting' && !alreadySeated) {
        if (participants.length >= maxPlayers) {
          setJoinError(format(t.rooms.roomFull, { room: roomId, max: maxPlayers }));
          return;
        }
        await joinGameRoom(room, activeUser);
      } else if (room.status !== 'waiting' && !alreadySeated) {
        setJoinError(format(t.rooms.roomInProgress, { room: roomId }));
        return;
      }
    } else if (room.status === 'waiting' && room.hostId !== activeUser.uid && room.guestId === '') {
      await joinGameRoom(room, activeUser);
    } else if (
      room.status !== 'waiting' &&
      room.hostId !== activeUser.uid &&
      room.guestId !== activeUser.uid
    ) {
      setJoinError(format(t.rooms.roomTwoPlayers, { room: roomId }));
      return;
    }

    // Clean URL query parameter cleanly after joining
    if (window.location.search.includes('room=')) {
      window.history.replaceState({}, '', window.location.pathname);
    }
    setLiveRoom(room);
    setSession({ kind: 'room', roomId: room.id, gameType: room.gameType });
  }

  const multiplayerGames = GAME_CATALOG.filter(
    (g) => !g.soloOnly && !isGameHidden(g.id) && !isGameDisabled(g.id),
  );
  const visibleCatalogGames = GAME_CATALOG.filter((g) => !isGameHidden(g.id));
  const visiblePublicRooms = publicRooms.filter(
    (r) => !isGameHidden(r.gameType) && !isGameDisabled(r.gameType),
  );

  function handleOpenSetup(
    game: GameCatalogItem,
    initialMode: 'ai' | 'online',
    hostOnly = false,
  ) {
    if (isGameDisabled(game.id)) return;
    const localized = getLocalizedGame(game);
    if (!user) {
      requireSignIn(
        format(t.signIn.playAiReason, { game: localized.title }),
        () => {
          setSetupInitialMode(initialMode);
          setSetupHostOnly(hostOnly);
          setSetupGame(game);
        },
      );
      return;
    }
    setSetupInitialMode(initialMode);
    setSetupHostOnly(hostOnly);
    setSetupGame(game);
  }

  function handleStartAi(opts: {
    difficulty: Difficulty;
    mastermindRole: 'codebreaker' | 'codemaker';
    yahtzeePlayers: number;
  }) {
    if (!setupGame || !user || isGameDisabled(setupGame.id)) return;
    setSession({
      kind: 'ai',
      gameType: setupGame.id,
      difficulty: opts.difficulty,
      mastermindRole: opts.mastermindRole,
      yahtzeePlayers: opts.yahtzeePlayers,
    });
    setSetupGame(null);
  }

  async function handleCreateOnlineRoom(opts: {
    visibility: RoomVisibility;
    mastermindSecret?: PegColor[];
    yahtzeeMaxPlayers?: number;
  }) {
    if (!setupGame || !user || isGameDisabled(setupGame.id)) return;
    setCreatingRoom(true);
    try {
      const room = await createGameRoom({
        user,
        gameType: setupGame.id,
        visibility: opts.visibility,
        mastermindSecret: opts.mastermindSecret,
        yahtzeeMaxPlayers: opts.yahtzeeMaxPlayers,
      });
      setLiveRoom(room);
      setSetupGame(null);
      setSession({ kind: 'room', roomId: room.id, gameType: room.gameType });
      window.history.replaceState({}, '', `${window.location.pathname}?room=${room.id}`);
    } finally {
      setCreatingRoom(false);
    }
  }

  function handleOpenUnifiedLobby(game: GameCatalogItem) {
    if (isGameDisabled(game.id)) return;
    const localized = getLocalizedGame(game);
    const open = () => {
      setSession({
        kind: 'ai',
        gameType: game.id,
        difficulty: 'medium',
      });
    };
    if (!user) {
      requireSignIn(format(t.signIn.playAiReason, { game: localized.title }), open);
      return;
    }
    open();
  }

  async function handleCreateDirectRoom(
    gameType: GameType,
    opts: {
      maxPlayers: number;
      visibility: RoomVisibility;
      inviteEmails?: string[];
      camelMode?: CamelGameMode;
      camelFormat?: CamelMatchFormat;
    },
  ) {
    if (!user || isGameDisabled(gameType)) return;
    setCreatingRoom(true);
    try {
      const room = await createGameRoom({
        user,
        gameType,
        visibility: opts.visibility,
        yahtzeeMaxPlayers: opts.maxPlayers,
        camelMode: opts.camelMode,
        camelFormat: opts.camelFormat,
      });
      if (opts.visibility === 'invite' && opts.inviteEmails && opts.inviteEmails.length > 0) {
        void createRoomInvites({ room, emails: opts.inviteEmails, hostUser: user }).catch(() => {});
      }
      setLiveRoom(room);
      setSession({ kind: 'room', roomId: room.id, gameType: room.gameType });
      window.history.replaceState({}, '', `${window.location.pathname}?room=${room.id}`);
    } finally {
      setCreatingRoom(false);
    }
  }

  function handleLeaveGame() {
    setSession(null);
    setLiveRoom(null);
    setRoomError(null);
    if (window.location.search.includes('room=')) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  }

  function handleNavigate(next: NavSection) {
    handleLeaveGame();
    setSection(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const inGame = Boolean(session && user);
  const isFullBleedGame =
    inGame &&
    (session?.gameType === 'catan' ||
      session?.gameType === 'carcassonne' ||
      session?.gameType === 'pool' ||
      session?.gameType === 'hearts' ||
      session?.gameType === 'oldmaid' ||
      session?.gameType === 'paodekuai' ||
      session?.gameType === 'guandan' ||
      session?.gameType === 'heat' ||
      session?.gameType === 'chickenpanic' ||
      session?.gameType === 'typequest' ||
      session?.gameType === 'camelderby' ||
      session?.gameType === 'rifrijk');

  return (
    <div className={isFullBleedGame ? 'h-screen overflow-hidden flex flex-col bg-[#0E1713] text-[#17201C]' : 'min-h-screen flex flex-col bg-[#F4F2EC] text-[#17201C]'}>
      {!inGame && (
        <TopBar
          activeSection={section}
          onNavigate={handleNavigate}
          user={user}
          signingIn={signingIn}
          hasAlternativeAuth={providers.discord || providers.facebook}
          onSignIn={() => {
            clearAuthError();
            setSignInReason(undefined);
            setPendingAction(null);
            setSignInOpen(true);
          }}
          onSignOut={() => {
            handleLeaveGame();
            void logout();
          }}
          onBrandClick={() => handleNavigate('games')}
        />
      )}

      <main
        className={
          isFullBleedGame
            ? 'flex-1 w-full min-h-0 flex flex-col overflow-hidden'
            : inGame
              ? 'flex-1 w-full max-w-6xl mx-auto px-3 sm:px-6 py-2 sm:py-3'
              : 'flex-1 w-full max-w-6xl mx-auto px-6 py-6 sm:py-8'
        }
      >
        {session && user ? (
          session.kind === 'room' && !liveRoom ? (
            <div className="max-w-lg mx-auto bg-white border border-[#D4CEC1] rounded-xl p-8 text-center my-10">
              <p className="font-display text-xl text-[#17201C] mb-2">
                {roomError ? t.rooms.unableLoadTable : t.rooms.openingTable}
              </p>
              <p className="text-sm text-[#5C6963] mb-6">
                {roomError || format(t.rooms.connectingRoom, { room: session.roomId })}
              </p>
              <button
                type="button"
                onClick={handleLeaveGame}
                className="px-5 py-2.5 text-sm font-medium rounded-lg bg-[#0F4C35] text-white hover:bg-[#0B3A28] cursor-pointer"
              >
                {t.quickGame.back}
              </button>
            </div>
          ) : activeRoomExpired ? (
            <div className="max-w-lg mx-auto bg-white border-2 border-[#DC2626]/40 rounded-xl p-8 text-center my-10 space-y-4">
              <p className="font-display text-2xl text-[#8F2A24]">Table Closed</p>
              <p className="text-sm text-[#4D5A54]">
                This table ({session.kind === 'room' ? session.roomId : ''}) has been open for 1 hour and has automatically closed.
              </p>
              <button
                type="button"
                onClick={handleLeaveGame}
                className="px-5 py-2.5 text-sm font-medium rounded-lg bg-[#0F4C35] text-white hover:bg-[#0B3A28] cursor-pointer"
              >
                {t.quickGame.back}
              </button>
            </div>
          ) : session.gameType === 'tictactoe' ? (
            <TicTacToeGame
              user={user}
              mode={session.kind}
              difficulty={session.kind === 'ai' ? session.difficulty : 'medium'}
              room={session.kind === 'room' ? (liveRoom as GameRoom<TicTacToeState>) : null}
              onBack={handleLeaveGame}
              onOpenRoom={(id) => void openAndJoinRoom(id)}
            />
          ) : session.gameType === 'chess' ? (
            <ChessGame
              user={user}
              mode={session.kind}
              difficulty={session.kind === 'ai' ? session.difficulty : 'medium'}
              room={session.kind === 'room' ? (liveRoom as GameRoom<ChessState>) : null}
              onBack={handleLeaveGame}
              onOpenRoom={(id) => void openAndJoinRoom(id)}
            />
          ) : session.gameType === 'mastermind' ? (
            <MastermindGame
              user={user}
              mode={session.kind}
              aiRole={session.kind === 'ai' ? session.mastermindRole : undefined}
              room={session.kind === 'room' ? (liveRoom as GameRoom<MastermindState>) : null}
              onBack={handleLeaveGame}
              onOpenRoom={(id) => void openAndJoinRoom(id)}
              onViewLeaderboard={(difficulty) => {
                setLeaderboardInitialMetric(`colorcipher:${difficulty}`);
                setSession(null);
                setSection('leaderboard');
              }}
            />
          ) : session.gameType === 'breakout' ? (
            <BreakoutGame user={user} onBack={handleLeaveGame} />
          ) : session.gameType === 'pacman' ? (
            <PacmanGame user={user} onBack={handleLeaveGame} />
          ) : session.gameType === 'suko' ? (
            <SukoGame user={user} onBack={handleLeaveGame} />
          ) : session.gameType === 'spaceinvaders' ? (
            <SpaceInvadersGame user={user} onBack={handleLeaveGame} />
          ) : session.gameType === 'galaga' ? (
            <GalagaGame user={user} onBack={handleLeaveGame} />
          ) : session.gameType === 'petch' ? (
            <PetchGame user={user} onBack={handleLeaveGame} />
          ) : session.gameType === 'bookworm' ? (
            <BookwormGame user={user} onBack={handleLeaveGame} />
          ) : session.gameType === 'blockdrop' ? (
            <BlockDropGame user={user} onBack={handleLeaveGame} />
          ) : session.gameType === 'hearts' ? (
            <HeartsGame user={user} onBack={handleLeaveGame} />
          ) : session.gameType === 'oldmaid' ? (
            <OldMaidGame user={user} onBack={handleLeaveGame} />
          ) : session.gameType === 'paodekuai' ? (
            <PaoDeKuaiGame user={user} onBack={handleLeaveGame} />
          ) : session.gameType === 'guandan' ? (
            <GuanDanGame user={user} onBack={handleLeaveGame} />
          ) : session.gameType === 'heat' ? (
            <HeatGame user={user} onBack={handleLeaveGame} />
          ) : session.gameType === 'chickenpanic' ? (
            <ChickenPanicGame user={user} onBack={handleLeaveGame} />
          ) : session.gameType === 'typequest' ? (
            <TypeQuestGame user={user} onBack={handleLeaveGame} />
          ) : session.kind === 'room' && isUnifiedLobbyGame(session.gameType) && liveRoom?.status === 'waiting' ? (
            <MultiPlayerWaitingRoom
              title={getLocalizedGame(getGameById(session.gameType)).title}
              room={liveRoom}
              currentUid={user.uid}
              user={user}
              onBack={handleLeaveGame}
              onCancel={() => {
                void resignOrAbandonRoom({ room: liveRoom, userUid: user.uid })
                  .catch(() => {})
                  .finally(handleLeaveGame);
              }}
              onStart={() => {
                void startYahtzeeRoom(liveRoom).catch(() => {});
              }}
            />
          ) : session.gameType === 'camelderby' ? (
            <CamelDerbyGame
              user={user}
              room={session.kind === 'room' ? (liveRoom as GameRoom<CamelDerbyRoomState>) : null}
              openRooms={publicRooms.filter((r) => r.gameType === 'camelderby')}
              onJoinRoom={(id) => void openAndJoinRoom(id)}
              onCreateRoom={(opts) => void handleCreateDirectRoom('camelderby', opts)}
              creatingRoom={creatingRoom}
              onBack={handleLeaveGame}
            />
          ) : session.gameType === 'pool' ? (
            <PoolGame
              user={user}
              room={session.kind === 'room' ? (liveRoom as GameRoom<PoolRoomState>) : null}
              openRooms={publicRooms.filter((r) => r.gameType === 'pool')}
              onJoinRoom={(id) => void openAndJoinRoom(id)}
              onCreateRoom={(opts) => void handleCreateDirectRoom('pool', opts)}
              creatingRoom={creatingRoom}
              onBack={handleLeaveGame}
            />
          ) : session.gameType === 'rifrijk' ? (
            <RifrijkGame
              user={user}
              initialPlayers={session.kind === 'ai' ? (session.yahtzeePlayers ?? 3) : 3}
              onBack={handleLeaveGame}
            />
          ) : session.gameType === 'carcassonne' ? (
            <CarcassonneGame
              user={user}
              initialPlayers={session.kind === 'ai' ? (session.yahtzeePlayers ?? 3) : 3}
              onBack={handleLeaveGame}
            />
          ) : session.gameType === 'catan' ? (
            <CatanGame
              user={user}
              initialPlayers={session.kind === 'ai' ? (session.yahtzeePlayers ?? 3) : 3}
              openRooms={publicRooms.filter((r) => r.gameType === 'catan')}
              onJoinRoom={(id) => void openAndJoinRoom(id)}
              onCreateRoom={(opts) => void handleCreateDirectRoom('catan', opts)}
              creatingRoom={creatingRoom}
              onBack={handleLeaveGame}
            />
          ) : session.gameType === 'encore' ? (
            <EncoreGame
              user={user}
              initialPlayers={session.kind === 'ai' ? (session.yahtzeePlayers ?? 2) : 2}
              openRooms={publicRooms.filter((r) => r.gameType === 'encore')}
              onJoinRoom={(id) => void openAndJoinRoom(id)}
              onCreateRoom={(opts) => void handleCreateDirectRoom('encore', opts)}
              creatingRoom={creatingRoom}
              onBack={handleLeaveGame}
            />
          ) : (
            <YahtzeeGame
              user={user}
              mode={session.kind}
              aiPlayerCount={session.kind === 'ai' ? session.yahtzeePlayers : undefined}
              room={session.kind === 'room' ? (liveRoom as GameRoom<YahtzeeState>) : null}
              openRooms={publicRooms.filter((r) => r.gameType === 'yahtzee')}
              onJoinRoom={(id) => void openAndJoinRoom(id)}
              onCreateRoom={(opts) => void handleCreateDirectRoom('yahtzee', opts)}
              creatingRoom={creatingRoom}
              onBack={handleLeaveGame}
              onOpenRoom={(id) => void openAndJoinRoom(id)}
            />
          )
        ) : section === 'games' ? (
          <div className="space-y-14">
            {/* Hero Split */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
              <div className="lg:col-span-5 flex flex-col justify-center py-2">
                <h1 className="font-display text-4xl sm:text-5xl font-semibold tracking-tight text-[#17201C] leading-[1.08] [text-wrap:balance]">
                  {t.hero.headline}
                </h1>
                <p className="mt-4 text-base text-[#4D5A54] leading-relaxed max-w-[46ch]">
                  {t.hero.subheadline}
                </p>
                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleNavigate('rooms')}
                    className="px-5 py-3 text-sm font-medium rounded-lg bg-white border border-[#D4CEC1] text-[#17201C] hover:border-[#0F4C35] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {t.hero.liveRoomsCta}{visiblePublicRooms.length > 0 ? ` (${visiblePublicRooms.length})` : ''}
                  </button>
                </div>
              </div>

              <div className="lg:col-span-7 relative rounded-2xl overflow-hidden bg-[#0F4C35] min-h-[260px] lg:min-h-[380px]">
                <img
                  src={HERO_IMAGE}
                  alt="Walnut chessboard, ivory dice, and brass tokens on emerald green felt"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover lg:absolute lg:inset-0"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent pointer-events-none" />
                <div className="absolute bottom-5 left-6 right-6 flex flex-wrap items-center justify-between gap-2 text-xs text-white/90">
                  <span>{t.hero.meta}</span>
                  <span className="font-mono">
                    {visibleCatalogGames.map((g) => getLocalizedGame(g).title).join(' · ')}
                  </span>
                </div>
              </div>
            </section>

            {/* Games Catalog Grid */}
            {(() => {
              const filterLabels: Record<string, {
                all: string;
                single: string;
                multi: string;
                arcade: string;
                boardgame: string;
                cardgame: string;
                playersLabel: string;
                typeLabel: string;
                empty: string;
                reset: string;
                count: (n: number) => string;
              }> = {
                nl: { all: 'Alle', single: 'Single player', multi: 'Multiplayer', arcade: 'Arcade', boardgame: 'Boardgame', cardgame: 'Kaartspel', playersLabel: 'Spelers', typeLabel: 'Type', empty: 'Geen spellen gevonden voor deze filters.', reset: 'Filters wissen', count: (n) => `${n} ${n === 1 ? 'spel' : 'spellen'}` },
                en: { all: 'All', single: 'Single player', multi: 'Multiplayer', arcade: 'Arcade', boardgame: 'Boardgame', cardgame: 'Card games', playersLabel: 'Players', typeLabel: 'Type', empty: 'No games match the selected filters.', reset: 'Clear filters', count: (n) => `${n} ${n === 1 ? 'game' : 'games'}` },
                de: { all: 'Alle', single: 'Singleplayer', multi: 'Multiplayer', arcade: 'Arcade', boardgame: 'Brettspiel', cardgame: 'Kartenspiel', playersLabel: 'Spieler', typeLabel: 'Typ', empty: 'Keine Spiele für diese Filter gefunden.', reset: 'Filter zurücksetzen', count: (n) => `${n} ${n === 1 ? 'Spiel' : 'Spiele'}` },
                fr: { all: 'Tous', single: 'Solo', multi: 'Multijoueur', arcade: 'Arcade', boardgame: 'Jeu de société', cardgame: 'Jeu de cartes', playersLabel: 'Joueurs', typeLabel: 'Type', empty: 'Aucun jeu ne correspond à ces filtres.', reset: 'Réinitialiser', count: (n) => `${n} ${n === 1 ? 'jeu' : 'jeux'}` },
                es: { all: 'Todos', single: 'Un jugador', multi: 'Multijugador', arcade: 'Arcade', boardgame: 'Juego de mesa', cardgame: 'Cartas', playersLabel: 'Jugadores', typeLabel: 'Tipo', empty: 'No hay juegos para estos filtros.', reset: 'Limpiar filtros', count: (n) => `${n} ${n === 1 ? 'juego' : 'juegos'}` },
                it: { all: 'Tutti', single: 'Giocatore singolo', multi: 'Multigiocatore', arcade: 'Arcade', boardgame: 'Gioco da tavolo', cardgame: 'Carte', playersLabel: 'Giocatori', typeLabel: 'Tipo', empty: 'Nessun gioco trovato per questi filtri.', reset: 'Azzera filtri', count: (n) => `${n} ${n === 1 ? 'gioco' : 'giochi'}` },
                pl: { all: 'Wszystkie', single: 'Dla jednego gracza', multi: 'Multiplayer', arcade: 'Arcade', boardgame: 'Planszowa', cardgame: 'Karciane', playersLabel: 'Gracze', typeLabel: 'Typ', empty: 'Brak gier spełniających kryteria.', reset: 'Wyczyść filtry', count: (n) => `${n}` },
                pt: { all: 'Todos', single: 'Um jogador', multi: 'Multijogador', arcade: 'Arcade', boardgame: 'Jogo de tabuleiro', cardgame: 'Cartas', playersLabel: 'Jogadores', typeLabel: 'Tipo', empty: 'Nenhum jogo encontrado para estes filtros.', reset: 'Limpar filtros', count: (n) => `${n} ${n === 1 ? 'jogo' : 'jogos'}` },
                tr: { all: 'Tümü', single: 'Tek oyuncu', multi: 'Çok oyunculu', arcade: 'Arcade', boardgame: 'Masa oyunu', cardgame: 'Kart oyunu', playersLabel: 'Oyuncular', typeLabel: 'Tür', empty: 'Bu filtrelere uyan oyun bulunamadı.', reset: 'Filtreleri temizle', count: (n) => `${n} oyun` },
              };
              const fl = filterLabels[lang] ?? filterLabels.en;

              const filteredGames = visibleCatalogGames.filter((g) => {
                if (playerModeFilter === 'single' && !g.soloOnly) return false;
                if (playerModeFilter === 'multi' && g.soloOnly) return false;
                if (categoryFilter !== 'all' && g.category !== categoryFilter) return false;
                return true;
              });

              return (
                <section id="catalog" className="space-y-6">
                  <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#DED9CD] pb-4">
                    <div>
                      <h2 className="font-display text-3xl font-semibold text-[#17201C]">
                        {t.catalog.title}
                      </h2>
                      <p className="text-sm text-[#4D5A54] mt-1">
                        {user ? t.catalog.subtitleSignedIn : t.catalog.subtitleGuest}
                        <span className="ml-2 text-xs font-mono text-[#64706A]">
                          · {fl.count(filteredGames.length)}
                        </span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      {/* Single player / Multiplayer filter */}
                      <div
                        className="inline-flex items-center p-1 rounded-lg bg-[#EAE6DC] border border-[#D4CEC1]"
                        role="group"
                        aria-label={fl.playersLabel}
                      >
                        {(
                          [
                            ['all', fl.all],
                            ['single', fl.single],
                            ['multi', fl.multi],
                          ] as const
                        ).map(([value, label]) => (
                          <button
                            key={value}
                            type="button"
                            onClick={() => setPlayerModeFilter(value)}
                            className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                              playerModeFilter === value
                                ? 'bg-[#0F4C35] text-white shadow-sm'
                                : 'text-[#2F3B35] hover:text-[#0F4C35]'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>

                      {/* Arcade / Boardgame filter */}
                      <div
                        className="inline-flex items-center p-1 rounded-lg bg-[#EAE6DC] border border-[#D4CEC1]"
                        role="group"
                        aria-label={fl.typeLabel}
                      >
                        {(
                          [
                            ['all', fl.all],
                            ['arcade', fl.arcade],
                            ['boardgame', fl.boardgame],
                            ['cardgame', fl.cardgame],
                          ] as const
                        ).map(([value, label]) => (
                          <button
                            key={value}
                            type="button"
                            onClick={() => setCategoryFilter(value)}
                            className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                              categoryFilter === value
                                ? 'bg-[#0F4C35] text-white shadow-sm'
                                : 'text-[#2F3B35] hover:text-[#0F4C35]'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {filteredGames.length === 0 ? (
                    <div className="bg-white border border-[#D4CEC1] rounded-2xl p-10 text-center space-y-3">
                      <p className="text-sm text-[#4D5A54]">{fl.empty}</p>
                      <button
                        type="button"
                        onClick={() => {
                          setPlayerModeFilter('all');
                          setCategoryFilter('all');
                        }}
                        className="px-4 py-2 rounded-lg bg-[#0F4C35] text-white text-xs font-semibold hover:bg-[#0B3A28] cursor-pointer"
                      >
                        {fl.reset}
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {filteredGames.map((rawGame) => {
                  const game = getLocalizedGame(rawGame);
                  const disabled = isGameDisabled(rawGame.id);
                  const disabledReason = getGameDisabledReason(rawGame.id);
                  return (
                    <article
                      key={game.id}
                      className={`bg-white border border-[#D4CEC1] rounded-2xl overflow-hidden flex flex-col transition-colors ${disabled ? 'opacity-80' : 'hover:border-[#A8B6AE]'}`}
                    >
                      <div className="relative aspect-[4/3] bg-[#0F4C35] overflow-hidden">
                        <img
                          src={game.image}
                          alt={game.title}
                          referrerPolicy="no-referrer"
                          className={`w-full h-full object-cover transition-transform duration-300 ${rawGame.imagePosition ?? 'object-center'} ${disabled ? 'grayscale-[45%]' : 'hover:scale-[1.03]'}`}
                        />
                        {disabled && (
                          <div className="absolute inset-0 bg-[#17201C]/45 flex items-center justify-center p-4">
                            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#9A3412] text-white text-xs font-semibold shadow-md">
                              <Power className="w-3.5 h-3.5" />
                              Temporarily Offline
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="p-6 flex-1 flex flex-col">
                        <div className="flex items-baseline justify-between gap-3">
                          <h3 className="font-display text-2xl font-semibold text-[#17201C]">
                            {game.title}
                          </h3>
                          <button
                            type="button"
                            onClick={() => setRulesGame(rawGame)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#4D5A54] hover:text-[#0F4C35] whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <BookOpen className="w-3.5 h-3.5" />
                            {t.catalog.rules}
                          </button>
                        </div>

                        <p className="text-xs text-[#64706A] mt-1">
                          {game.players} · {game.duration} · {game.difficultyLabel}
                        </p>

                        <p className="text-sm text-[#3F4B45] leading-relaxed mt-3 flex-1">
                          {game.description}
                        </p>

                        <div className="mt-6 pt-4 border-t border-[#F0ECE2] flex flex-wrap items-center gap-2.5">
                          {disabled ? (
                            <div className="w-full space-y-1.5">
                              <button
                                type="button"
                                disabled
                                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#EAE6DC] border border-[#D4CEC1] text-[#64706A] text-sm font-medium cursor-not-allowed whitespace-nowrap"
                              >
                                <Power className="w-4 h-4" />
                                Offline
                              </button>
                              {disabledReason && (
                                <p className="text-xs text-[#9A3412] text-center">
                                  {disabledReason}
                                </p>
                              )}
                            </div>
                          ) : game.soloOnly ? (
                            <button
                              type="button"
                              onClick={() => {
                                if (!user) {
                                  requireSignIn(
                                    format(t.signIn.playSoloReason, { game: game.title }),
                                    () =>
                                      setSession({
                                        kind: 'ai',
                                        gameType: game.id,
                                        difficulty: 'medium',
                                        mastermindRole:
                                          game.id === 'mastermind' ? 'codebreaker' : undefined,
                                      }),
                                  );
                                  return;
                                }
                                setSession({
                                  kind: 'ai',
                                  gameType: game.id,
                                  difficulty: 'medium',
                                  mastermindRole:
                                    game.id === 'mastermind' ? 'codebreaker' : undefined,
                                });
                              }}
                              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#0F4C35] text-white text-sm font-medium hover:bg-[#0B3A28] transition-colors whitespace-nowrap cursor-pointer"
                            >
                              <ArrowRight className="w-4 h-4" />
                              {t.catalog.playSolo}
                            </button>
                          ) : isUnifiedLobbyGame(rawGame.id) ? (() => {
                            const openCount = visiblePublicRooms.filter((r) => r.gameType === rawGame.id).length;
                            return (
                              <button
                                type="button"
                                onClick={() => handleOpenUnifiedLobby(rawGame)}
                                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#0F4C35] text-white text-sm font-medium hover:bg-[#0B3A28] transition-colors whitespace-nowrap cursor-pointer"
                              >
                                <ArrowRight className="w-4 h-4" />
                                {t.catalog.playNow}
                                {openCount > 0 && (
                                  <span className="ml-1 px-2 py-0.5 rounded-full bg-white/20 text-[11px] font-bold">
                                    {openCount} open
                                  </span>
                                )}
                              </button>
                            );
                          })() : (
                            <>
                              <button
                                type="button"
                                onClick={() => handleOpenSetup(rawGame, 'ai')}
                                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#0F4C35] text-white text-sm font-medium hover:bg-[#0B3A28] transition-colors whitespace-nowrap cursor-pointer"
                              >
                                <Bot className="w-4 h-4" />
                                {t.catalog.playVsAi}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenSetup(rawGame, 'online')}
                                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#F4F2EC] border border-[#D4CEC1] text-[#17201C] text-sm font-medium hover:border-[#0F4C35] transition-colors whitespace-nowrap cursor-pointer"
                              >
                                <Users className="w-4 h-4" />
                                {t.catalog.inviteFriend}
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
                    </div>
                  )}
                </section>
              );
            })()}
          </div>
        ) : section === 'rooms' ? (
          <LiveRoomsSection
            publicRooms={visiblePublicRooms}
            myRooms={myRooms}
            currentUid={user?.uid ?? null}
            user={user}
            joinError={joinError}
            onJoinRoom={(room) => void openAndJoinRoom(room.id)}
            onJoinByCode={(code) => void openAndJoinRoom(code)}
            onCreateTable={() => {
              if (multiplayerGames.length === 0) return;
              handleOpenSetup(multiplayerGames[0], 'online', true);
            }}
          />
        ) : section === 'leaderboard' ? (
          <LeaderboardSection
            stats={leaderboard}
            loading={leaderboardLoading}
            currentUid={user?.uid ?? null}
            availability={gameAvailability}
            initialMetric={leaderboardInitialMetric}
          />
        ) : section === 'admin' && isAdmin && user ? (
          <AdminGamesSection user={user} availability={gameAvailability} />
        ) : (
          <HistorySection
            signedIn={!!user}
            matches={history}
            loading={historyLoading}
            onSignIn={() => {
              clearAuthError();
              setSignInReason(t.signIn.historyReason);
              setSignInOpen(true);
            }}
          />
        )}
      </main>

      {!inGame && (
        <footer className="border-t border-[#DED9CD] mt-16">
          <div className="max-w-6xl mx-auto px-6 py-5 flex flex-wrap items-center justify-between gap-4 text-xs text-[#64706A]">
            <span className="font-display text-sm font-semibold text-[#17201C]">Classicers</span>
            <span>{visibleCatalogGames.map((g) => getLocalizedGame(g).title).join(' · ')}</span>
          </div>
        </footer>
      )}

      {/* Rules preview modal (accessible without signing in) */}
      {rulesGame && (() => {
        const cardRulebookMap = {
          hearts: HEARTS_RULES_NL,
          oldmaid: OLDMAID_RULES_NL,
          paodekuai: PDK_RULES_NL,
          guandan: GUANDAN_RULES_NL,
        } as const;
        if (rulesGame.id === 'heat') {
          return (
            <HeatRulesModal
              open
              onClose={() => setRulesGame(null)}
            />
          );
        }
        if (rulesGame.id === 'rifrijk') {
          return (
            <RifrijkRulesModal
              open
              onClose={() => setRulesGame(null)}
            />
          );
        }
        if (rulesGame.id in cardRulebookMap) {
          return (
            <CardRulesModal
              open
              onClose={() => setRulesGame(null)}
              content={cardRulebookMap[rulesGame.id as keyof typeof cardRulebookMap]}
            />
          );
        }
        const localizedRulesGame = getLocalizedGame(rulesGame);
        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
            role="dialog"
            aria-modal="true"
            onClick={() => setRulesGame(null)}
          >
            <div
              className="w-full max-w-md bg-[#F9F7F2] border border-[#D4CEC1] rounded-2xl p-7 shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <h2 className="font-display text-2xl font-semibold text-[#17201C]">
                {format(t.catalog.howToPlay, { title: localizedRulesGame.title })}
              </h2>
              <p className="text-xs text-[#64706A] mt-1 mb-4">
                {localizedRulesGame.players} · {localizedRulesGame.duration}
              </p>
              <ul className="space-y-2.5 text-sm text-[#2F3B35] list-disc pl-5 mb-6 leading-relaxed">
                {localizedRulesGame.rules.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  disabled={isGameDisabled(rulesGame.id)}
                  onClick={() => {
                    const g = rulesGame;
                    if (isGameDisabled(g.id)) return;
                    const lg = localizedRulesGame;
                    setRulesGame(null);
                    if (g.soloOnly) {
                      if (!user) {
                        requireSignIn(
                          format(t.signIn.playSoloReason, { game: lg.title }),
                          () =>
                            setSession({
                              kind: 'ai',
                              gameType: g.id,
                              difficulty: 'medium',
                              mastermindRole: g.id === 'mastermind' ? 'codebreaker' : undefined,
                            }),
                        );
                        return;
                      }
                      setSession({
                        kind: 'ai',
                        gameType: g.id,
                        difficulty: 'medium',
                        mastermindRole: g.id === 'mastermind' ? 'codebreaker' : undefined,
                      });
                    } else if (isUnifiedLobbyGame(g.id)) {
                      handleOpenUnifiedLobby(g);
                    } else {
                      handleOpenSetup(g, 'ai');
                    }
                  }}
                  className="flex-1 py-2.5 px-4 rounded-lg bg-[#0F4C35] text-white text-sm font-semibold hover:bg-[#0B3A28] disabled:bg-[#EAE6DC] disabled:text-[#64706A] disabled:cursor-not-allowed cursor-pointer"
                >
                  {isGameDisabled(rulesGame.id) ? 'Offline' : t.catalog.playNow}
                </button>
                <button
                  type="button"
                  onClick={() => setRulesGame(null)}
                  className="py-2.5 px-4 rounded-lg border border-[#D4CEC1] bg-white text-sm font-medium text-[#2F3B35] cursor-pointer"
                >
                  {t.catalog.close}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      <GameSetupModal
        game={setupGame}
        initialMode={setupInitialMode}
        hostOnly={setupHostOnly}
        multiplayerGames={multiplayerGames}
        onSelectGame={(nextGame) => setSetupGame(nextGame)}
        creatingRoom={creatingRoom}
        onClose={() => {
          setSetupGame(null);
          setSetupHostOnly(false);
        }}
        onStartAi={handleStartAi}
        onCreateOnlineRoom={(opts) => void handleCreateOnlineRoom(opts)}
      />

      <SignInModal
        open={signInOpen}
        reason={signInReason}
        signingIn={signingIn}
        signingInProvider={signingInProvider}
        providers={providers}
        authError={authError}
        onSignInGoogle={() => void handleSignInGoogleClick()}
        onSignInOAuth={(provider) => void handleSignInOAuthClick(provider)}
        onClose={() => {
          setSignInOpen(false);
          setPendingAction(null);
        }}
      />

      <RoomInviteNotifications
        user={user}
        onAcceptInvite={(roomId) => void openAndJoinRoom(roomId)}
      />

      {session?.kind === 'room' &&
        liveRoom &&
        user &&
        !(isUnifiedLobbyGame(session.gameType) && liveRoom.status === 'waiting') && (
          <FloatingRoomChat
            roomId={liveRoom.id}
            user={user}
            roomTitle={getLocalizedGame(getGameById(liveRoom.gameType)).title}
          />
        )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <AuthProvider>
          <ParlorApp />
        </AuthProvider>
      </LanguageProvider>
    </ErrorBoundary>
  );
}
