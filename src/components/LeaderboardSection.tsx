import { useEffect, useMemo, useState } from 'react';
import { Award, ChevronDown, Crown, Medal, Star, Trophy } from 'lucide-react';
import type { ColorCipherDifficultyId, GameAvailability, GameType, PlayerStats } from '../types/game';
import {
  COLORCIPHER_DIFFICULTY_LIST,
  compareColorCipherEntries,
} from '../games/mastermind/survival';
import { useI18n } from '../i18n/LanguageContext';

interface LeaderboardSectionProps {
  stats: PlayerStats[];
  loading: boolean;
  currentUid: string | null;
  availability?: Partial<Record<GameType, GameAvailability>>;
  initialMetric?: string | null;
}

type PeriodId = 'today' | 'week' | 'month' | 'all';

type ColorCipherMetricId = `colorcipher:${ColorCipherDifficultyId}`;

type MetricId =
  | 'wins'
  | 'played'
  | ColorCipherMetricId
  | GameType;

interface GameMetricConfig {
  id: MetricId;
  gameType?: GameType;
  label: string;
  metricHeader: string;
  unitLabel: string;
  formatValue: (value: number) => string;
  getValue: (row: PlayerStats) => number;
  getSecondaryCount: (row: PlayerStats) => number;
  secondaryHeader: string;
  sortMode: 'desc' | 'asc';
  requirePositive?: boolean;
  compareRows?: (a: PlayerStats, b: PlayerStats) => number;
  getDetailLine?: (row: PlayerStats) => string | null;
  getEntryTimestampMs?: (row: PlayerStats) => number;
  colorCipherDifficulty?: ColorCipherDifficultyId;
}

const PERIOD_OPTIONS: { id: PeriodId; label: string; ms: number | null }[] = [
  { id: 'today', label: 'Today', ms: 24 * 60 * 60 * 1000 },
  { id: 'week', label: 'This Week', ms: 7 * 24 * 60 * 60 * 1000 },
  { id: 'month', label: 'This Month', ms: 30 * 24 * 60 * 60 * 1000 },
  { id: 'all', label: 'All Time', ms: null },
];

function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-US').format(value);
}

function getWinRate(row: PlayerStats): string {
  if (!row.gamesPlayed || row.gamesPlayed <= 0) return '0%';
  return `${Math.round((row.wins / row.gamesPlayed) * 100)}%`;
}

function AvatarBadge({
  player,
  sizeClass,
  isFirst = false,
}: {
  player: PlayerStats;
  sizeClass: string;
  isFirst?: boolean;
}) {
  if (player.photoURL) {
    return (
      <img
        src={player.photoURL}
        alt={player.displayName}
        referrerPolicy="no-referrer"
        className={`${sizeClass} rounded-full object-cover shrink-0 border-2 ${
          isFirst ? 'border-[#f6c66e] shadow-[0_0_18px_rgba(230,173,75,0.4)]' : 'border-[#4a628a]'
        }`}
      />
    );
  }
  return (
    <span
      className={`${sizeClass} rounded-full flex items-center justify-center font-extrabold shrink-0 border-2 ${
        isFirst
          ? 'bg-[#c38b37] text-[#172038] border-[#f6c66e] shadow-[0_0_18px_rgba(230,173,75,0.35)]'
          : 'bg-[#425b83] text-[#edf3ff] border-[#5b76a3]'
      }`}
    >
      {player.displayName.charAt(0).toUpperCase()}
    </span>
  );
}

function PodiumRankIcon({ rank }: { rank: 1 | 2 | 3 }) {
  if (rank === 1) {
    return <Crown className="w-6 h-6 sm:w-8 sm:h-8 text-[#f6c66e] mx-auto" aria-hidden="true" />;
  }
  if (rank === 2) {
    return <Medal className="w-5 h-5 sm:w-7 sm:h-7 text-[#cbd5e1] mx-auto" aria-hidden="true" />;
  }
  return <Award className="w-5 h-5 sm:w-7 sm:h-7 text-[#d99b66] mx-auto" aria-hidden="true" />;
}

export function LeaderboardSection({
  stats,
  loading,
  currentUid,
  availability = {},
  initialMetric = null,
}: LeaderboardSectionProps) {
  const { t, getGameText } = useI18n();
  const [selectedMetric, setSelectedMetric] = useState<MetricId>(
    (initialMetric as MetricId) || 'wins',
  );
  const [selectedPeriod, setSelectedPeriod] = useState<PeriodId>('all');
  const [showAllRows, setShowAllRows] = useState(false);

  useEffect(() => {
    if (initialMetric) {
      setSelectedMetric(initialMetric as MetricId);
      setShowAllRows(false);
    }
  }, [initialMetric]);

  const metrics: GameMetricConfig[] = useMemo(() => {
    const labelFor = (id: GameType, fallback: string) => getGameText(id).title ?? fallback;

    const allMetrics: GameMetricConfig[] = [
      {
        id: 'wins',
        label: t.leaderboard.overallWins || 'Overall (Most Wins)',
        metricHeader: t.leaderboard.wins || 'Wins',
        unitLabel: 'wins',
        formatValue: formatNumber,
        getValue: (r) => r.wins,
        getSecondaryCount: (r) => r.gamesPlayed,
        secondaryHeader: t.leaderboard.played || 'Played',
        sortMode: 'desc',
      },
      {
        id: 'played',
        label: `Overall (Most ${t.leaderboard.played || 'Played'})`,
        metricHeader: t.leaderboard.played || 'Played',
        unitLabel: 'games',
        formatValue: formatNumber,
        getValue: (r) => r.gamesPlayed,
        getSecondaryCount: (r) => r.wins,
        secondaryHeader: t.leaderboard.wins || 'Wins',
        sortMode: 'desc',
        requirePositive: true,
      },
      {
        id: 'tictactoe',
        gameType: 'tictactoe',
        label: `${labelFor('tictactoe', 'Tic-Tac-Toe')} · Wins`,
        metricHeader: 'Wins',
        unitLabel: 'wins',
        formatValue: formatNumber,
        getValue: (r) => r.tttWins ?? 0,
        getSecondaryCount: (r) => r.gamesPlayed,
        secondaryHeader: 'Played',
        sortMode: 'desc',
        requirePositive: true,
      },
      {
        id: 'chess',
        gameType: 'chess',
        label: `${labelFor('chess', 'Chess')} · Wins`,
        metricHeader: 'Wins',
        unitLabel: 'wins',
        formatValue: formatNumber,
        getValue: (r) => r.chessWins ?? 0,
        getSecondaryCount: (r) => r.gamesPlayed,
        secondaryHeader: 'Played',
        sortMode: 'desc',
        requirePositive: true,
      },
      ...COLORCIPHER_DIFFICULTY_LIST.map((diff): GameMetricConfig => {
        const entryOf = (r: PlayerStats) => r[diff.statsField];
        return {
          id: `colorcipher:${diff.id}`,
          gameType: 'mastermind',
          colorCipherDifficulty: diff.id,
          label: `${labelFor('mastermind', 'ColorCipher')} - ${diff.label}`,
          metricHeader: 'Score',
          unitLabel: 'pts',
          formatValue: formatNumber,
          getValue: (r) => entryOf(r)?.score ?? 0,
          getSecondaryCount: (r) => entryOf(r)?.rounds ?? 0,
          secondaryHeader: 'Rounds',
          sortMode: 'desc',
          requirePositive: true,
          compareRows: (a, b) => {
            const ea = entryOf(a) ?? { score: 0, rounds: 0, hintsUsed: 9999, guessesUsed: 99999, completedAtMs: Number.MAX_SAFE_INTEGER };
            const eb = entryOf(b) ?? { score: 0, rounds: 0, hintsUsed: 9999, guessesUsed: 99999, completedAtMs: Number.MAX_SAFE_INTEGER };
            return compareColorCipherEntries(ea, eb);
          },
          getDetailLine: (r) => {
            const e = entryOf(r);
            if (!e) return null;
            return `${e.rounds}r · ${e.hintsUsed}h · ${e.guessesUsed}g`;
          },
          getEntryTimestampMs: (r) => entryOf(r)?.completedAtMs ?? 0,
        };
      }),
      {
        id: 'yahtzee',
        gameType: 'yahtzee',
        label: `${labelFor('yahtzee', 'Think Double')} · Best Score`,
        metricHeader: 'Score',
        unitLabel: 'pts',
        formatValue: formatNumber,
        getValue: (r) => r.yahtzeeBest ?? 0,
        getSecondaryCount: (r) => r.yahtzeeWins ?? 0,
        secondaryHeader: 'Wins',
        sortMode: 'desc',
        requirePositive: true,
      },
      {
        id: 'encore',
        gameType: 'encore',
        label: `${labelFor('encore', 'CrossQuest')} · Best Score`,
        metricHeader: 'Score',
        unitLabel: 'pts',
        formatValue: formatNumber,
        getValue: (r) => r.encoreBest ?? 0,
        getSecondaryCount: (r) => r.encoreWins ?? 0,
        secondaryHeader: 'Wins',
        sortMode: 'desc',
        requirePositive: true,
      },
      {
        id: 'catan',
        gameType: 'catan',
        label: `${labelFor('catan', 'EarlyExplorers')} · Wins`,
        metricHeader: 'Wins',
        unitLabel: 'wins',
        formatValue: formatNumber,
        getValue: (r) => r.catanWins ?? 0,
        getSecondaryCount: (r) => r.gamesPlayed,
        secondaryHeader: 'Played',
        sortMode: 'desc',
        requirePositive: true,
      },
      {
        id: 'carcassonne',
        gameType: 'carcassonne',
        label: `${labelFor('carcassonne', 'Medieval Roads')} · Wins`,
        metricHeader: 'Wins',
        unitLabel: 'wins',
        formatValue: formatNumber,
        getValue: (r) => r.carcassonneWins ?? 0,
        getSecondaryCount: (r) => r.gamesPlayed,
        secondaryHeader: 'Played',
        sortMode: 'desc',
        requirePositive: true,
      },
      {
        id: 'rifrijk',
        gameType: 'rifrijk',
        label: `${labelFor('rifrijk', 'Rifrijk')} · Best Score`,
        metricHeader: 'Score',
        unitLabel: 'pts',
        formatValue: formatNumber,
        getValue: (r) => r.rifrijkBest ?? 0,
        getSecondaryCount: (r) => r.rifrijkWins ?? 0,
        secondaryHeader: 'Wins',
        sortMode: 'desc',
        requirePositive: true,
      },
      {
        id: 'pool',
        gameType: 'pool',
        label: `${labelFor('pool', '8-Ball Pool')} · Wins`,
        metricHeader: 'Wins',
        unitLabel: 'wins',
        formatValue: formatNumber,
        getValue: (r) => r.poolWins ?? 0,
        getSecondaryCount: (r) => r.gamesPlayed,
        secondaryHeader: 'Played',
        sortMode: 'desc',
        requirePositive: true,
      },
      {
        id: 'camelderby',
        gameType: 'camelderby',
        label: `${labelFor('camelderby', 'Camel Derby')} · Wins`,
        metricHeader: 'Wins',
        unitLabel: 'wins',
        formatValue: formatNumber,
        getValue: (r) => r.camelDerbyWins ?? 0,
        getSecondaryCount: (r) => r.gamesPlayed,
        secondaryHeader: 'Played',
        sortMode: 'desc',
        requirePositive: true,
      },
      {
        id: 'heat',
        gameType: 'heat',
        label: `${labelFor('heat', 'FCR')} · Wins`,
        metricHeader: 'Wins',
        unitLabel: 'wins',
        formatValue: formatNumber,
        getValue: (r) => r.heatWins ?? 0,
        getSecondaryCount: (r) => r.gamesPlayed,
        secondaryHeader: 'Played',
        sortMode: 'desc',
        requirePositive: true,
      },
      {
        id: 'hearts',
        gameType: 'hearts',
        label: `${labelFor('hearts', 'Hearts')} · Wins`,
        metricHeader: 'Wins',
        unitLabel: 'wins',
        formatValue: formatNumber,
        getValue: (r) => r.heartsWins ?? 0,
        getSecondaryCount: (r) => r.gamesPlayed,
        secondaryHeader: 'Played',
        sortMode: 'desc',
        requirePositive: true,
      },
      {
        id: 'oldmaid',
        gameType: 'oldmaid',
        label: `${labelFor('oldmaid', 'Old Maid')} · Wins`,
        metricHeader: 'Wins',
        unitLabel: 'wins',
        formatValue: formatNumber,
        getValue: (r) => r.oldmaidWins ?? 0,
        getSecondaryCount: (r) => r.gamesPlayed,
        secondaryHeader: 'Played',
        sortMode: 'desc',
        requirePositive: true,
      },
      {
        id: 'paodekuai',
        gameType: 'paodekuai',
        label: `${labelFor('paodekuai', 'Pao De Kuai')} · Wins`,
        metricHeader: 'Wins',
        unitLabel: 'wins',
        formatValue: formatNumber,
        getValue: (r) => r.paodekuaiWins ?? 0,
        getSecondaryCount: (r) => r.gamesPlayed,
        secondaryHeader: 'Played',
        sortMode: 'desc',
        requirePositive: true,
      },
      {
        id: 'guandan',
        gameType: 'guandan',
        label: `${labelFor('guandan', 'Guan Dan')} · Wins`,
        metricHeader: 'Wins',
        unitLabel: 'wins',
        formatValue: formatNumber,
        getValue: (r) => r.guandanWins ?? 0,
        getSecondaryCount: (r) => r.gamesPlayed,
        secondaryHeader: 'Played',
        sortMode: 'desc',
        requirePositive: true,
      },
      {
        id: 'breakout',
        gameType: 'breakout',
        label: `${labelFor('breakout', 'SmashBricks')} · High Score`,
        metricHeader: 'Score',
        unitLabel: 'pts',
        formatValue: formatNumber,
        getValue: (r) => r.breakoutBest ?? 0,
        getSecondaryCount: (r) => r.breakoutWins ?? 0,
        secondaryHeader: 'Wins',
        sortMode: 'desc',
        requirePositive: true,
      },
      {
        id: 'pacman',
        gameType: 'pacman',
        label: `${labelFor('pacman', 'Cheese or Cat')} · High Score`,
        metricHeader: 'Score',
        unitLabel: 'pts',
        formatValue: formatNumber,
        getValue: (r) => r.pacmanBest ?? 0,
        getSecondaryCount: (r) => r.pacmanWins ?? 0,
        secondaryHeader: 'Wins',
        sortMode: 'desc',
        requirePositive: true,
      },
      {
        id: 'suko',
        gameType: 'suko',
        label: `${labelFor('suko', 'Suko')} · High Score`,
        metricHeader: 'Score',
        unitLabel: 'pts',
        formatValue: formatNumber,
        getValue: (r) => r.sukoBest ?? 0,
        getSecondaryCount: (r) => r.sukoWins ?? 0,
        secondaryHeader: 'Wins',
        sortMode: 'desc',
        requirePositive: true,
      },
      {
        id: 'spaceinvaders',
        gameType: 'spaceinvaders',
        label: `${labelFor('spaceinvaders', 'Space Invaders')} · High Score`,
        metricHeader: 'Score',
        unitLabel: 'pts',
        formatValue: formatNumber,
        getValue: (r) => r.spaceInvadersBest ?? 0,
        getSecondaryCount: (r) => r.spaceInvadersWins ?? 0,
        secondaryHeader: 'Wins',
        sortMode: 'desc',
        requirePositive: true,
      },
      {
        id: 'galaga',
        gameType: 'galaga',
        label: `${labelFor('galaga', 'Galaga')} · High Score`,
        metricHeader: 'Score',
        unitLabel: 'pts',
        formatValue: formatNumber,
        getValue: (r) => r.galagaBest ?? 0,
        getSecondaryCount: (r) => r.galagaWins ?? 0,
        secondaryHeader: 'Wins',
        sortMode: 'desc',
        requirePositive: true,
      },
      {
        id: 'petch',
        gameType: 'petch',
        label: `${labelFor('petch', 'Petch')} · High Score`,
        metricHeader: 'Score',
        unitLabel: 'pts',
        formatValue: formatNumber,
        getValue: (r) => r.petchBest ?? 0,
        getSecondaryCount: (r) => r.petchWins ?? 0,
        secondaryHeader: 'Wins',
        sortMode: 'desc',
        requirePositive: true,
      },
      {
        id: 'bookworm',
        gameType: 'bookworm',
        label: `${labelFor('bookworm', 'ChainLetters')} · High Score`,
        metricHeader: 'Score',
        unitLabel: 'pts',
        formatValue: formatNumber,
        getValue: (r) => r.bookwormBest ?? 0,
        getSecondaryCount: (r) => r.bookwormWins ?? 0,
        secondaryHeader: 'Wins',
        sortMode: 'desc',
        requirePositive: true,
      },
      {
        id: 'blockdrop',
        gameType: 'blockdrop',
        label: `${labelFor('blockdrop', 'Block Drop Extreme')} · High Score`,
        metricHeader: 'Score',
        unitLabel: 'pts',
        formatValue: formatNumber,
        getValue: (r) => r.blockDropBest ?? 0,
        getSecondaryCount: (r) => r.blockDropWins ?? 0,
        secondaryHeader: 'Wins',
        sortMode: 'desc',
        requirePositive: true,
      },
      {
        id: 'chickenpanic',
        gameType: 'chickenpanic',
        label: `${labelFor('chickenpanic', 'Chicken Panic!')} · High Score`,
        metricHeader: 'Score',
        unitLabel: 'pts',
        formatValue: formatNumber,
        getValue: (r) => r.chickenPanicBest ?? 0,
        getSecondaryCount: (r) => r.chickenPanicWins ?? 0,
        secondaryHeader: 'Wins',
        sortMode: 'desc',
        requirePositive: true,
      },
      {
        id: 'typequest',
        gameType: 'typequest',
        label: `${labelFor('typequest', 'TypeQuest')} · Wins`,
        metricHeader: 'Wins',
        unitLabel: 'wins',
        formatValue: formatNumber,
        getValue: (r) => r.typequestWins ?? 0,
        getSecondaryCount: (r) => r.gamesPlayed,
        secondaryHeader: 'Played',
        sortMode: 'desc',
        requirePositive: true,
      },
    ];

    return allMetrics.filter((m) => !m.gameType || !availability[m.gameType]?.hidden);
  }, [availability, getGameText, t.leaderboard]);

  useEffect(() => {
    if (!metrics.some((m) => m.id === selectedMetric)) {
      setSelectedMetric('wins');
    }
  }, [metrics, selectedMetric]);

  const activeMetric = metrics.find((m) => m.id === selectedMetric) ?? metrics[0];
  const activePeriod = PERIOD_OPTIONS.find((p) => p.id === selectedPeriod) ?? PERIOD_OPTIONS[3];

  const rankedStats = useMemo(() => {
    const now = Date.now();
    const filtered = stats.filter((row) => {
      if (activePeriod.ms !== null) {
        const entryMs = activeMetric.getEntryTimestampMs
          ? activeMetric.getEntryTimestampMs(row)
          : (row.updatedAt?.toMillis?.() ?? 0);
        if (!entryMs || now - entryMs > activePeriod.ms) return false;
      }
      if (activeMetric.requirePositive && activeMetric.getValue(row) <= 0) {
        return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      if (activeMetric.compareRows) {
        return activeMetric.compareRows(a, b);
      }
      const av = activeMetric.getValue(a);
      const bv = activeMetric.getValue(b);
      if (av !== bv) {
        return activeMetric.sortMode === 'asc' ? av - bv : bv - av;
      }
      if (b.wins !== a.wins) return b.wins - a.wins;
      return b.gamesPlayed - a.gamesPlayed;
    });

    return filtered;
  }, [activeMetric, activePeriod, stats]);

  const visibleRows = showAllRows ? rankedStats : rankedStats.slice(0, 8);
  const myRankIndex = currentUid ? rankedStats.findIndex((r) => r.uid === currentUid) : -1;
  const myRow = myRankIndex >= 0 ? rankedStats[myRankIndex] : null;

  // Podium order: 2nd left, 1st center, 3rd right (falls back cleanly for 1-2 players)
  const podiumEntries = useMemo(() => {
    const entries: { player: PlayerStats; rank: 1 | 2 | 3 }[] = [];
    if (rankedStats[1]) entries.push({ player: rankedStats[1], rank: 2 });
    if (rankedStats[0]) entries.push({ player: rankedStats[0], rank: 1 });
    if (rankedStats[2]) entries.push({ player: rankedStats[2], rank: 3 });
    return entries;
  }, [rankedStats]);

  return (
    <section
      className="max-w-[1100px] mx-auto rounded-2xl sm:rounded-3xl border border-[#2b3c58] bg-gradient-to-br from-[#101b32] via-[#0b1326] to-[#080e1c] text-[#edf3ff] p-4 sm:p-7 lg:p-8 shadow-2xl space-y-6 sm:space-y-8"
      aria-label="Hall of Fame Leaderboards"
    >
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 sm:gap-6">
        <div className="min-w-0">
          <div className="text-[11px] font-extrabold tracking-[0.18em] uppercase text-[#e6ad4b]">
            Classicers / Hall of Fame
          </div>
          <h2 className="mt-1.5 flex items-center gap-2.5 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#edf3ff]">
            <Trophy className="w-6 h-6 sm:w-8 sm:h-8 text-[#e6ad4b] shrink-0" aria-hidden="true" />
            <span className="truncate">{t.leaderboard.title}</span>
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-[#9aaac5]">
            {t.leaderboard.subtitle || 'The best players. The greatest legends.'}
          </p>
        </div>

        <div className="w-full md:w-auto md:min-w-[250px] shrink-0">
          <label
            htmlFor="leaderboardGameSelect"
            className="block text-[11px] font-bold uppercase tracking-wider text-[#9aaac5] mb-1.5"
          >
            Select Game
          </label>
          <div className="relative">
            <select
              id="leaderboardGameSelect"
              value={selectedMetric}
              onChange={(e) => {
                setSelectedMetric(e.target.value as MetricId);
                setShowAllRows(false);
              }}
              className="w-full appearance-none rounded-xl bg-[#202e49] border border-[#354866] text-[#edf3ff] text-sm font-medium pl-4 pr-10 py-3 focus:outline-none focus-visible:outline-2 focus-visible:outline-[#86bfff] focus-visible:outline-offset-2 cursor-pointer"
            >
              {metrics.map((m) => (
                <option key={m.id} value={m.id} className="bg-[#14223a] text-[#edf3ff]">
                  {m.label}
                </option>
              ))}
            </select>
            <ChevronDown
              className="w-4 h-4 text-[#9aaac5] pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
          </div>
        </div>
      </div>

      {/* Period Filters (2x2 on phones, single row on larger screens) */}
      <div className="space-y-3">
        <div
          className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 sm:gap-2.5"
          role="group"
          aria-label="Filter leaderboard by period"
        >
          {PERIOD_OPTIONS.map((period) => {
            const active = selectedPeriod === period.id;
            return (
              <button
                key={period.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setSelectedPeriod(period.id);
                  setShowAllRows(false);
                }}
                className={`px-3.5 sm:px-4.5 py-2.5 rounded-xl border text-xs sm:text-sm transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#86bfff] focus-visible:outline-offset-2 ${
                  active
                    ? 'bg-[#e6ad4b] text-[#172038] border-[#e6ad4b] font-bold shadow-sm'
                    : 'bg-[#202e49] text-[#edf3ff] border-[#354866] font-medium hover:bg-[#2c3f61]'
                }`}
              >
                {period.label}
              </button>
            );
          })}
        </div>

        {/* ColorCipher quick difficulty selector when viewing any ColorCipher ranking */}
        {activeMetric.colorCipherDifficulty && (
          <div
            className="flex flex-wrap items-center gap-2 pt-1"
            role="group"
            aria-label="ColorCipher difficulty leaderboard filter"
          >
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#9aaac5] mr-1">
              Difficulty:
            </span>
            {COLORCIPHER_DIFFICULTY_LIST.map((diff) => {
              const active = activeMetric.colorCipherDifficulty === diff.id;
              return (
                <button
                  key={diff.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setSelectedMetric(`colorcipher:${diff.id}`);
                    setShowAllRows(false);
                  }}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-all cursor-pointer ${
                    active
                      ? `${diff.badgeBgClass} ${diff.badgeTextClass} ${diff.badgeBorderClass} ring-1 ring-current`
                      : 'bg-[#17253e] text-[#b8c6de] border-[#354866] hover:bg-[#223454]'
                  }`}
                >
                  {diff.label}
                </button>
              );
            })}
            <span className="text-[11px] text-[#8e9fba] ml-1">
              Ranked: score → rounds → fewest hints → fewest guesses → earliest
            </span>
          </div>
        )}
      </div>

      {loading ? (
        <div className="rounded-2xl bg-[#14223a] border border-[#354866] px-6 py-12 text-center text-sm text-[#9aaac5]">
          {t.leaderboard.loading}
        </div>
      ) : rankedStats.length === 0 ? (
        <div className="rounded-2xl bg-[#14223a] border border-[#354866] px-6 py-12 text-center space-y-2">
          <p className="text-lg font-bold text-[#edf3ff]">{t.leaderboard.noMatches}</p>
          <p className="text-sm text-[#9aaac5] max-w-md mx-auto">
            {selectedPeriod !== 'all'
              ? `No ${activeMetric.label} results were updated in ${activePeriod.label.toLowerCase()}.`
              : t.leaderboard.noMatchesDesc}
          </p>
          {selectedPeriod !== 'all' && (
            <button
              type="button"
              onClick={() => setSelectedPeriod('all')}
              className="mt-2 inline-flex items-center px-4 py-2 rounded-xl bg-[#e6ad4b] text-[#172038] text-xs font-bold hover:bg-[#f0be67] transition-colors cursor-pointer"
            >
              View All Time
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Top Players Podium */}
          <div className="space-y-3 sm:space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-base sm:text-xl font-bold text-[#edf3ff]">
                <Medal className="w-5 h-5 text-[#e6ad4b] shrink-0" aria-hidden="true" />
                Top Players
              </h3>
              <span className="text-xs sm:text-sm text-[#9aaac5]">{activePeriod.label}</span>
            </div>

            <div
              className={`grid items-end gap-2 sm:gap-4 ${
                podiumEntries.length === 1
                  ? 'grid-cols-1 max-w-xs mx-auto'
                  : podiumEntries.length === 2
                    ? 'grid-cols-2 max-w-lg mx-auto'
                    : 'grid-cols-3'
              }`}
            >
              {podiumEntries.map(({ player, rank }) => {
                const isFirst = rank === 1;
                const isMe = currentUid === player.uid;
                return (
                  <div
                    key={player.uid}
                    className={`rounded-2xl border text-center flex flex-col items-center transition-transform min-w-0 ${
                      isFirst
                        ? 'bg-gradient-to-b from-[#584522] to-[#232735] border-[#a17c3d] px-2 pt-5 pb-6 sm:px-4 sm:pt-8 sm:pb-10 shadow-[0_12px_36px_rgba(230,173,75,0.16)]'
                        : 'bg-gradient-to-b from-[#243552] to-[#17253e] border-[#354866] px-2 py-4 sm:px-4 sm:py-6'
                    } ${isMe ? 'ring-2 ring-[#e6ad4b]/80' : ''}`}
                  >
                    <PodiumRankIcon rank={rank} />

                    <div className="mt-2.5 sm:mt-4">
                      <AvatarBadge
                        player={player}
                        isFirst={isFirst}
                        sizeClass={
                          isFirst
                            ? 'w-12 h-12 sm:w-[70px] sm:h-[70px] text-lg sm:text-2xl'
                            : 'w-10 h-10 sm:w-[58px] sm:h-[58px] text-base sm:text-xl'
                        }
                      />
                    </div>

                    <div className="mt-2.5 sm:mt-3.5 text-xs sm:text-base font-extrabold text-[#edf3ff] w-full truncate px-1">
                      {player.displayName}
                    </div>
                    {isMe && (
                      <span className="text-[10px] font-bold text-[#e6ad4b] leading-none mt-0.5">
                        You
                      </span>
                    )}

                    <div
                      className={`mt-2 sm:mt-3 font-mono font-extrabold tabular-nums text-[#f6c66e] leading-none ${
                        isFirst ? 'text-xl sm:text-[28px]' : 'text-base sm:text-2xl'
                      }`}
                    >
                      {activeMetric.formatValue(activeMetric.getValue(player))}
                    </div>
                    <div className="mt-1 text-[10px] sm:text-xs text-[#acb9d0]">
                      {activeMetric.unitLabel}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Full Leaderboard Table (device-agnostic grid, zero horizontal scroll) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base sm:text-xl font-bold text-[#edf3ff]">Full Leaderboard</h3>
              <span className="text-xs sm:text-sm text-[#9aaac5]">
                {showAllRows
                  ? `Showing all ${rankedStats.length}`
                  : `Top ${Math.min(8, rankedStats.length)} of ${rankedStats.length}`}
              </span>
            </div>

            <div className="rounded-2xl bg-[#14223a] border border-[#354866] overflow-hidden">
              <div className="grid grid-cols-[30px_minmax(0,1fr)_76px_50px] sm:grid-cols-[54px_minmax(0,1fr)_124px_86px_84px_76px] items-center gap-2 sm:gap-3 px-3 sm:px-5 py-3 bg-[#1e2c46] border-b border-[#2b3a53] text-[11px] font-bold uppercase tracking-wider text-[#9eafcb]">
                <span>#</span>
                <span>{t.leaderboard.player}</span>
                <span className="text-right">{activeMetric.metricHeader}</span>
                <span className="text-right">{activeMetric.secondaryHeader}</span>
                <span className="hidden sm:block text-right">Total W</span>
                <span className="hidden sm:block text-right">Win %</span>
              </div>

              <div className="divide-y divide-[#25354f]">
                {visibleRows.map((row, idx) => {
                  const rank = idx + 1;
                  const isMe = currentUid === row.uid;
                  const rankColor =
                    rank === 1
                      ? 'text-[#f6c66e]'
                      : rank === 2
                        ? 'text-[#cbd5e1]'
                        : rank === 3
                          ? 'text-[#d99b66]'
                          : 'text-[#9aaac5]';
                  const winPct = row.gamesPlayed > 0 ? Math.round((row.wins / row.gamesPlayed) * 100) : 0;
                  const winPctColor =
                    winPct >= 55 ? 'text-[#64dfae]' : winPct >= 35 ? 'text-[#edf3ff]' : 'text-[#ff9292]';

                  return (
                    <div
                      key={row.uid}
                      className={`grid grid-cols-[30px_minmax(0,1fr)_76px_50px] sm:grid-cols-[54px_minmax(0,1fr)_124px_86px_84px_76px] items-center gap-2 sm:gap-3 px-3 sm:px-5 py-3 sm:py-3.5 text-xs sm:text-sm transition-colors ${
                        isMe
                          ? 'bg-[#e6ad4b]/12 border-l-2 border-l-[#e6ad4b]'
                          : 'hover:bg-[#1a2b47]'
                      }`}
                    >
                      <span className={`font-mono font-bold tabular-nums ${rankColor}`}>
                        {rank}
                      </span>

                      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                        <AvatarBadge
                          player={row}
                          isFirst={rank === 1}
                          sizeClass="w-7 h-7 sm:w-8 sm:h-8 text-[11px] sm:text-xs"
                        />
                        <div className="min-w-0">
                          <span className="font-bold text-[#edf3ff] truncate block">
                            {row.displayName}
                            {isMe && (
                              <span className="ml-1.5 text-[10px] font-semibold text-[#e6ad4b]">
                                {t.leaderboard.you}
                              </span>
                            )}
                          </span>
                          {activeMetric.getDetailLine?.(row) ? (
                            <span className="text-[10px] text-[#9aaac5] font-mono">
                              {activeMetric.getDetailLine(row)}
                            </span>
                          ) : (
                            <span className="sm:hidden text-[10px] text-[#9aaac5]">
                              {getWinRate(row)} win rate
                            </span>
                          )}
                        </div>
                      </div>

                      <span className="text-right font-mono font-extrabold tabular-nums text-[#f6c66e]">
                        {activeMetric.formatValue(activeMetric.getValue(row))}
                      </span>

                      <span className="text-right font-mono tabular-nums text-[#d6e0f2]">
                        {formatNumber(activeMetric.getSecondaryCount(row))}
                      </span>

                      <span className="hidden sm:block text-right font-mono tabular-nums text-[#b8c6de]">
                        {formatNumber(row.wins)}
                      </span>

                      <span className={`hidden sm:block text-right font-mono font-semibold tabular-nums ${winPctColor}`}>
                        {getWinRate(row)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {rankedStats.length > 8 && (
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => setShowAllRows((prev) => !prev)}
                  className="px-4 py-2 rounded-xl bg-[#202e49] border border-[#354866] text-xs font-semibold text-[#edf3ff] hover:bg-[#2c3f61] transition-colors cursor-pointer"
                >
                  {showAllRows ? 'Show Top 8' : `Show All ${rankedStats.length} Players`}
                </button>
              </div>
            )}
          </div>

          {/* Personal Rank Card */}
          {currentUid && (
            <div className="rounded-xl bg-[#342f31] border border-[#e6ad4b] px-4 py-3.5 sm:px-5 sm:py-4 flex flex-wrap items-center justify-between gap-2 text-sm sm:text-base font-bold">
              <span className="inline-flex items-center gap-2 text-[#edf3ff]">
                <Star className="w-4 h-4 text-[#e6ad4b] fill-[#e6ad4b] shrink-0" aria-hidden="true" />
                {myRow ? (
                  <span>
                    Your Rank: <span className="text-[#f6c66e] font-mono">#{myRankIndex + 1}</span>
                  </span>
                ) : (
                  <span className="text-[#d6e0f2] font-medium">
                    Not yet ranked for {activeMetric.label} ({activePeriod.label})
                  </span>
                )}
              </span>

              {myRow && (
                <span className="font-mono text-[#f6c66e]">
                  {activeMetric.formatValue(activeMetric.getValue(myRow))} {activeMetric.unitLabel}
                </span>
              )}
            </div>
          )}
        </>
      )}

      <div className="text-[11px] sm:text-xs text-[#8e9fba] pt-1">
        Classicers Hall of Fame · Live player stats ranked by {activeMetric.label}
      </div>
    </section>
  );
}
