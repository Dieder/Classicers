import { useEffect, useState } from 'react';
import { ArrowRight, BookOpen, Bot, Users } from 'lucide-react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { LanguageProvider, useI18n } from './i18n/LanguageContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { TopBar, type NavSection } from './components/TopBar';
import { SignInModal } from './components/SignInModal';
import { GameSetupModal } from './components/GameSetupModal';
import { LiveRoomsSection } from './components/LiveRoomsSection';
import { LeaderboardSection } from './components/LeaderboardSection';
import { HistorySection } from './components/HistorySection';
import { TicTacToeGame } from './games/tictactoe/TicTacToeGame';
import { ChessGame } from './games/chess/ChessGame';
import { MastermindGame } from './games/mastermind/MastermindGame';
import { YahtzeeGame } from './games/yahtzee/YahtzeeGame';
import { BreakoutGame } from './games/breakout/BreakoutGame';
import { PacmanGame } from './games/pacman/PacmanGame';
import { SukoGame } from './games/suko/SukoGame';
import { SpaceInvadersGame } from './games/spaceinvaders/SpaceInvadersGame';
import { GalagaGame } from './games/galaga/GalagaGame';
import { PetchGame } from './games/petch/PetchGame';
import { BookwormGame } from './games/bookworm/BookwormGame';
import { BlockDropGame } from './games/blockdrop/BlockDropGame';
import { GAME_CATALOG, HERO_IMAGE, getGameById } from './data/games';
import {
  createGameRoom,
  fetchLeaderboard,
  fetchMatchHistory,
  fetchMyRooms,
  fetchRoom,
  joinGameRoom,
  subscribeToPublicWaitingRooms,
  subscribeToRoom,
} from './lib/firestoreService';
import type {
  ActiveSession,
  ChessState,
  Difficulty,
  GameCatalogItem,
  GameRoom,
  MastermindState,
  MatchRecord,
  PegColor,
  PlayerStats,
  RoomVisibility,
  TicTacToeState,
  YahtzeeState,
} from './types/game';

function ParlorApp() {
  const { user, authReady, signingIn, authError, signInWithGoogle, logout, clearAuthError } =
    useAuth();
  const { t, format, getLocalizedGame } = useI18n();

  const [section, setSection] = useState<NavSection>('games');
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
  const [history, setHistory] = useState<MatchRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  // Public waiting rooms live feed (guests can see open tables too)
  useEffect(() => {
    const unsub = subscribeToPublicWaitingRooms(setPublicRooms);
    return unsub;
  }, []);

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

  async function handleSignInClick() {
    const signedIn = await signInWithGoogle();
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
    if (room.status === 'abandoned') {
      setJoinError(format(t.rooms.roomClosed, { room: roomId }));
      return;
    }
    if (room.gameType === 'yahtzee') {
      const yState = room.state as YahtzeeState;
      const participants = yState.participantIds ?? [room.hostId, room.guestId].filter(Boolean);
      const maxPlayers = yState.maxPlayers ?? 2;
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

  const multiplayerGames = GAME_CATALOG.filter((g) => !g.soloOnly);

  function handleOpenSetup(
    game: GameCatalogItem,
    initialMode: 'ai' | 'online',
    hostOnly = false,
  ) {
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
    if (!setupGame || !user) return;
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
    if (!setupGame || !user) return;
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

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F2EC] text-[#17201C]">
      <TopBar
        activeSection={section}
        onNavigate={handleNavigate}
        user={user}
        signingIn={signingIn}
        onSignIn={() => {
          clearAuthError();
          setSignInReason(undefined);
          setPendingAction(null);
          void signInWithGoogle();
        }}
        onSignOut={() => {
          handleLeaveGame();
          void logout();
        }}
        onBrandClick={() => handleNavigate('games')}
      />

      <main className="flex-1 w-full max-w-6xl mx-auto px-6 py-8 sm:py-10">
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
                {t.nav.backToParlor}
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
          ) : (
            <YahtzeeGame
              user={user}
              mode={session.kind}
              aiPlayerCount={session.kind === 'ai' ? session.yahtzeePlayers : undefined}
              room={session.kind === 'room' ? (liveRoom as GameRoom<YahtzeeState>) : null}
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
                    onClick={() => handleOpenSetup(GAME_CATALOG[0], 'ai')}
                    className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold rounded-lg bg-[#0F4C35] text-white hover:bg-[#0B3A28] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {t.hero.playCta}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavigate('rooms')}
                    className="px-5 py-3 text-sm font-medium rounded-lg bg-white border border-[#D4CEC1] text-[#17201C] hover:border-[#0F4C35] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {t.hero.liveRoomsCta}{publicRooms.length > 0 ? ` (${publicRooms.length})` : ''}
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
                    {GAME_CATALOG.map((g) => getLocalizedGame(g).title).join(' · ')}
                  </span>
                </div>
              </div>
            </section>

            {/* Games Catalog Grid */}
            <section id="catalog" className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DED9CD] pb-4">
                <div>
                  <h2 className="font-display text-3xl font-semibold text-[#17201C]">
                    {t.catalog.title}
                  </h2>
                  <p className="text-sm text-[#4D5A54] mt-1">
                    {user ? t.catalog.subtitleSignedIn : t.catalog.subtitleGuest}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {GAME_CATALOG.map((rawGame) => {
                  const game = getLocalizedGame(rawGame);
                  return (
                    <article
                      key={game.id}
                      className="bg-white border border-[#D4CEC1] rounded-2xl overflow-hidden flex flex-col transition-colors hover:border-[#A8B6AE]"
                    >
                      <div className="relative aspect-[4/3] bg-[#0F4C35] overflow-hidden">
                        <img
                          src={game.image}
                          alt={game.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover transition-transform duration-300 hover:scale-[1.03]"
                        />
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
                          {game.soloOnly ? (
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
                          ) : (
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
            </section>
          </div>
        ) : section === 'rooms' ? (
          <LiveRoomsSection
            publicRooms={publicRooms}
            myRooms={myRooms}
            currentUid={user?.uid ?? null}
            joinError={joinError}
            onJoinRoom={(room) => void openAndJoinRoom(room.id)}
            onJoinByCode={(code) => void openAndJoinRoom(code)}
            onCreateTable={() =>
              handleOpenSetup(multiplayerGames[0] ?? GAME_CATALOG[0], 'online', true)
            }
          />
        ) : section === 'leaderboard' ? (
          <LeaderboardSection
            stats={leaderboard}
            loading={leaderboardLoading}
            currentUid={user?.uid ?? null}
          />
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

      <footer className="border-t border-[#DED9CD] mt-16">
        <div className="max-w-6xl mx-auto px-6 py-6 flex flex-wrap items-center justify-between gap-4 text-xs text-[#64706A]">
          <span className="font-display text-sm font-semibold text-[#17201C]">Tablehouse</span>
          <span>{GAME_CATALOG.map((g) => getLocalizedGame(g).title).join(' · ')}</span>
        </div>
      </footer>

      {/* Rules preview modal (accessible without signing in) */}
      {rulesGame && (() => {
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
                  onClick={() => {
                    const g = rulesGame;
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
                    } else {
                      handleOpenSetup(g, 'ai');
                    }
                  }}
                  className="flex-1 py-2.5 px-4 rounded-lg bg-[#0F4C35] text-white text-sm font-semibold hover:bg-[#0B3A28] cursor-pointer"
                >
                  {t.catalog.playNow}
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
        authError={authError}
        onSignIn={() => void handleSignInClick()}
        onClose={() => {
          setSignInOpen(false);
          setPendingAction(null);
        }}
      />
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
