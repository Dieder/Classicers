import type { GameType } from '../types/game';

export type LanguageCode = 'en' | 'de' | 'fr' | 'es' | 'nl' | 'pl' | 'it' | 'pt' | 'tr';

export interface LanguageOption {
  code: LanguageCode;
  label: string;
  shortLabel: string;
  flag: string;
}

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  { code: 'en', label: 'English', shortLabel: 'EN', flag: '🇬🇧' },
  { code: 'de', label: 'Deutsch', shortLabel: 'DE', flag: '🇩🇪' },
  { code: 'fr', label: 'Français', shortLabel: 'FR', flag: '🇫🇷' },
  { code: 'es', label: 'Español', shortLabel: 'ES', flag: '🇪🇸' },
  { code: 'nl', label: 'Nederlands', shortLabel: 'NL', flag: '🇳🇱' },
  { code: 'pl', label: 'Polski', shortLabel: 'PL', flag: '🇵🇱' },
  { code: 'it', label: 'Italiano', shortLabel: 'IT', flag: '🇮🇹' },
  { code: 'pt', label: 'Português', shortLabel: 'PT', flag: '🇵🇹' },
  { code: 'tr', label: 'Türkçe', shortLabel: 'TR', flag: '🇹🇷' },
];

export interface LocalizedGameText {
  title?: string;
  subtitle: string;
  players: string;
  duration: string;
  difficultyLabel: string;
  description: string;
  rules: [string, string, string];
  aiNote: string;
}

export interface LocaleBundle {
  nav: {
    games: string;
    rooms: string;
    leaderboard: string;
    history: string;
    matchHistory: string;
    signIn: string;
    signingIn: string;
    signOut: string;
    parlor: string;
    backToParlor: string;
    language: string;
    playerFallback: string;
  };
  hero: {
    headline: string;
    subheadline: string;
    playCta: string;
    liveRoomsCta: string;
    meta: string;
  };
  catalog: {
    title: string;
    subtitleSignedIn: string;
    subtitleGuest: string;
    rules: string;
    playSolo: string;
    playVsAi: string;
    inviteFriend: string;
    howToPlay: string;
    playNow: string;
    close: string;
  };
  signIn: {
    title: string;
    defaultReason: string;
    continueGoogle: string;
    connecting: string;
    privacy: string;
    closeAria: string;
    invitePlayReason: string;
    inviteJoinReason: string;
    inviteRoomReason: string;
    playAiReason: string;
    playSoloReason: string;
    historyReason: string;
  };
  setup: {
    playVsAi: string;
    inviteFriend: string;
    aiDifficulty: string;
    easy: string;
    medium: string;
    hard: string;
    chooseRole: string;
    codebreaker: string;
    codebreakerDesc: string;
    codemaker: string;
    codemakerDesc: string;
    totalPlayers: string;
    startMatchAi: string;
    tableVisibility: string;
    inviteOnly: string;
    inviteOnlyDesc: string;
    openLobby: string;
    openLobbyDesc: string;
    secretCode: string;
    randomize: string;
    maxTableSize: string;
    creatingTable: string;
    createTable: string;
    closeSetup: string;
  };
  rooms: {
    title: string;
    subtitle: string;
    roomCodePlaceholder: string;
    joinCode: string;
    hostTable: string;
    yourActiveTables: string;
    waitingOpponent: string;
    yourTurn: string;
    opponentTurn: string;
    resume: string;
    openLobbyTables: string;
    noOpenTables: string;
    noOpenTablesDesc: string;
    hostFirstTable: string;
    hostedBy: string;
    playersSeated: string;
    openTable: string;
    joinTable: string;
    signInToJoin: string;
    openingTable: string;
    unableLoadTable: string;
    connectingRoom: string;
    tableNotFound: string;
    tableConnectError: string;
    roomNotFound: string;
    roomClosed: string;
    roomFull: string;
    roomInProgress: string;
    roomTwoPlayers: string;
  };
  leaderboard: {
    title: string;
    subtitle: string;
    overallWins: string;
    maxScore: string;
    loading: string;
    noMatches: string;
    noMatchesDesc: string;
    rank: string;
    player: string;
    wins: string;
    played: string;
    you: string;
    bestSuffix: string;
  };
  history: {
    title: string;
    subtitle: string;
    signInTitle: string;
    signInDesc: string;
    loading: string;
    noMatches: string;
    noMatchesDesc: string;
    game: string;
    opponent: string;
    mode: string;
    result: string;
    summary: string;
    date: string;
    friend: string;
    solo: string;
    houseAi: string;
    justNow: string;
    win: string;
    loss: string;
    draw: string;
  };
  lobbyBar: {
    mute: string;
    unmute: string;
    closeTable: string;
    resign: string;
    waitingFriend: string;
    shareCode: string;
    copied: string;
    copyLink: string;
  };
  quickGame: {
    play: string;
    classic: string;
    adventure: string;
    continuePlay: string;
    levels: string;
    scores: string;
    stats: string;
    settings: string;
    help: string;
    pause: string;
    resume: string;
    restart: string;
    mainMenu: string;
    nextLevel: string;
    retry: string;
    back: string;
    close: string;
    done: string;
    understood: string;
    gameOver: string;
    levelComplete: string;
    stars: string;
    score: string;
    best: string;
    lines: string;
    timeLeft: string;
    controls: string;
    auto: string;
    keyboard: string;
    touch: string;
    animationSpeed: string;
    normal: string;
    fast: string;
    ghostPiece: string;
    autoHints: string;
    autoNextLevel: string;
    zenMode: string;
    reducedMotion: string;
  };
  games: Partial<Record<GameType, LocalizedGameText>>;
}
