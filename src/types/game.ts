import type { Timestamp } from 'firebase/firestore';
import type { PoolRoomState } from '../games/pool/core/types';
import type {
  CamelColor,
  GameMode as CamelGameMode,
  GameState as CamelGameState,
  MatchFormat as CamelMatchFormat,
} from '../games/camelderby/game/types';

export type GameType =
  | 'tictactoe'
  | 'chess'
  | 'mastermind'
  | 'yahtzee'
  | 'encore'
  | 'breakout'
  | 'pacman'
  | 'suko'
  | 'spaceinvaders'
  | 'galaga'
  | 'petch'
  | 'bookworm'
  | 'blockdrop'
  | 'pool'
  | 'catan'
  | 'carcassonne'
  | 'hearts'
  | 'oldmaid'
  | 'paodekuai'
  | 'guandan'
  | 'heat'
  | 'chickenpanic'
  | 'typequest'
  | 'camelderby'
  | 'rifrijk';
export type Difficulty = 'easy' | 'medium' | 'hard';
export type RoomVisibility = 'public' | 'invite';
export type RoomStatus = 'waiting' | 'playing' | 'finished' | 'abandoned';
export type MatchResult = 'win' | 'loss' | 'draw';

export type GameCategory = 'arcade' | 'boardgame' | 'cardgame';

export interface GameCatalogItem {
  id: GameType;
  title: string;
  subtitle: string;
  players: string;
  duration: string;
  difficultyLabel: string;
  image: string;
  imagePosition?: string;
  description: string;
  rules: string[];
  aiNote: string;
  soloOnly?: boolean;
  category: GameCategory;
}

export interface GameAvailability {
  gameId: GameType;
  hidden: boolean;
  disabled: boolean;
  reason: string;
  updatedBy: string;
  updatedAt?: Timestamp | null;
}

export interface PlayerStats {
  uid: string;
  displayName: string;
  photoURL: string;
  gamesPlayed: number;
  wins: number;
  draws: number;
  losses: number;
  tttWins: number;
  chessWins: number;
  mastermindWins: number;
  yahtzeeBest: number;
  yahtzeeWins: number;
  encoreWins?: number;
  encoreBest?: number;
  catanWins?: number;
  carcassonneWins?: number;
  breakoutWins?: number;
  breakoutBest?: number;
  pacmanWins?: number;
  pacmanBest?: number;
  sukoWins?: number;
  sukoBest?: number;
  spaceInvadersWins?: number;
  spaceInvadersBest?: number;
  galagaWins?: number;
  galagaBest?: number;
  petchWins?: number;
  petchBest?: number;
  bookwormWins?: number;
  bookwormBest?: number;
  blockDropWins?: number;
  blockDropBest?: number;
  poolWins?: number;
  heartsWins?: number;
  oldmaidWins?: number;
  paodekuaiWins?: number;
  guandanWins?: number;
  heatWins?: number;
  chickenPanicWins?: number;
  chickenPanicBest?: number;
  typequestWins?: number;
  camelDerbyWins?: number;
  rifrijkWins?: number;
  rifrijkBest?: number;
  colorCipherBeginner?: ColorCipherLeaderboardEntry;
  colorCipherEasy?: ColorCipherLeaderboardEntry;
  colorCipherNormal?: ColorCipherLeaderboardEntry;
  colorCipherHard?: ColorCipherLeaderboardEntry;
  colorCipherExpert?: ColorCipherLeaderboardEntry;
  colorCipherMaster?: ColorCipherLeaderboardEntry;
  updatedAt?: Timestamp | null;
}

export type ColorCipherDifficultyId =
  | 'beginner'
  | 'easy'
  | 'normal'
  | 'hard'
  | 'expert'
  | 'master';

export interface ColorCipherLeaderboardEntry {
  score: number;
  rounds: number;
  hintsUsed: number;
  guessesUsed: number;
  completedAtMs: number;
}

export interface MatchRecord {
  id?: string;
  ownerId: string;
  gameType: GameType;
  mode: 'ai' | 'online' | 'solo';
  difficulty: string;
  opponentName: string;
  result: MatchResult;
  scoreLabel: string;
  roomId: string;
  createdAt?: Timestamp | null;
}

export interface TicTacToeState {
  board: string[]; // length 9: '', 'X', 'O'
  winningLine: number[]; // length 0 or 3
}

export interface ChessState {
  fen: string;
  lastFrom: string;
  lastTo: string;
  moves: string[]; // SAN notation
  drawOfferBy: string;
}

export type PegColor =
  | 'ruby'
  | 'sapphire'
  | 'amber'
  | 'jade'
  | 'ivory'
  | 'plum'
  | 'coral'
  | 'teal'
  | 'slate';

export interface MastermindGuess {
  pegs: PegColor[];
  exact: number;
  partial: number;
  scored: boolean;
}

export interface MastermindState {
  guesses: MastermindGuess[];
  revealedSecret: string[]; // empty until game ends
  maxTurns: number;
}

export type YahtzeeCategory =
  | 'ones'
  | 'twos'
  | 'threes'
  | 'fours'
  | 'fives'
  | 'sixes'
  | 'threeOfKind'
  | 'fourOfKind'
  | 'fullHouse'
  | 'smallStraight'
  | 'largeStraight'
  | 'yahtzee'
  | 'chance';

export interface YahtzeeSeat {
  uid: string;
  name: string;
  scores: Partial<Record<YahtzeeCategory, number>>;
  yahtzeeBonus: number;
  isAi?: boolean;
}

export interface YahtzeeState {
  dice: number[]; // length 5
  held: boolean[]; // length 5
  rollsLeft: number; // 0..3
  hostScores: Partial<Record<YahtzeeCategory, number>>;
  guestScores: Partial<Record<YahtzeeCategory, number>>;
  hostYahtzeeBonus: number;
  guestYahtzeeBonus: number;
  turnStarted: boolean;
  seats?: YahtzeeSeat[];
  participantIds?: string[];
  maxPlayers?: number;
}

export interface CamelDerbySeat {
  uid: string;
  name: string;
  color: CamelColor;
  isAi?: boolean;
}

export interface CamelDerbyRoomState {
  seats: CamelDerbySeat[];
  participantIds: string[];
  maxPlayers: number;
  mode: CamelGameMode;
  format: CamelMatchFormat;
  camelState: CamelGameState | null;
  stateVersion: number;
}

export type AnyRoomState =
  | TicTacToeState
  | ChessState
  | MastermindState
  | YahtzeeState
  | PoolRoomState
  | CamelDerbyRoomState;

export interface GameRoom<TState = AnyRoomState> {
  id: string;
  gameType: GameType;
  visibility: RoomVisibility;
  status: RoomStatus;
  hostId: string;
  hostName: string;
  guestId: string;
  guestName: string;
  turnUid: string;
  winnerId: string; // '', 'draw', hostId, or guestId
  winReason: string;
  state: TState;
  moveCount: number;
  rematchRoomId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface RoomInvite {
  id: string;
  roomId: string;
  gameType: GameType;
  hostId: string;
  hostName: string;
  invitedEmail: string;
  status: 'pending' | 'accepted' | 'dismissed';
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface RoomChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  createdAt?: Timestamp | null;
}

export type ActiveSession =
  | {
      kind: 'ai';
      gameType: GameType;
      difficulty: Difficulty;
      mastermindRole?: 'codebreaker' | 'codemaker';
      yahtzeePlayers?: number;
    }
  | {
      kind: 'room';
      roomId: string;
      gameType: GameType;
    };
