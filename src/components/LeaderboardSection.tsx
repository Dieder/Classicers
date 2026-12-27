import { useMemo, useState } from 'react';
import type { PlayerStats } from '../types/game';

interface LeaderboardSectionProps {
  stats: PlayerStats[];
  loading: boolean;
  currentUid: string | null;
}

export function LeaderboardSection({ stats, loading, currentUid }: LeaderboardSectionProps) {
  const [sortMode, setSortMode] = useState<
    'wins' | 'breakout' | 'pacman' | 'suko' | 'spaceinvaders' | 'galaga' | 'petch' | 'bookworm' | 'blockdrop'
  >('wins');

  const sortedStats = useMemo(() => {
    const copy = [...stats];
    if (sortMode === 'breakout') {
      copy.sort((a, b) => (b.breakoutBest ?? 0) - (a.breakoutBest ?? 0));
    } else if (sortMode === 'pacman') {
      copy.sort((a, b) => (b.pacmanBest ?? 0) - (a.pacmanBest ?? 0));
    } else if (sortMode === 'suko') {
      copy.sort((a, b) => (b.sukoBest ?? 0) - (a.sukoBest ?? 0));
    } else if (sortMode === 'spaceinvaders') {
      copy.sort((a, b) => (b.spaceInvadersBest ?? 0) - (a.spaceInvadersBest ?? 0));
    } else if (sortMode === 'galaga') {
      copy.sort((a, b) => (b.galagaBest ?? 0) - (a.galagaBest ?? 0));
    } else if (sortMode === 'petch') {
      copy.sort((a, b) => (b.petchBest ?? 0) - (a.petchBest ?? 0));
    } else if (sortMode === 'bookworm') {
      copy.sort((a, b) => (b.bookwormBest ?? 0) - (a.bookwormBest ?? 0));
    } else if (sortMode === 'blockdrop') {
      copy.sort((a, b) => (b.blockDropBest ?? 0) - (a.blockDropBest ?? 0));
    } else {
      copy.sort((a, b) => b.wins - a.wins);
    }
    return copy;
  }, [stats, sortMode]);

  return (
    <section className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#DED9CD] pb-5">
        <div>
          <h2 className="font-display text-3xl font-semibold text-[#17201C]">Leaderboard</h2>
          <p className="text-sm text-[#4D5A54] mt-1">
            Standings across all board games, puzzles, and arcade high scores.
          </p>
        </div>

        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#E9E4D8] rounded-lg shrink-0 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setSortMode('wins')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              sortMode === 'wins'
                ? 'bg-white text-[#17201C] shadow-sm'
                : 'text-[#4D5A54] hover:text-[#17201C]'
            }`}
          >
            Overall Wins
          </button>
          <button
            type="button"
            onClick={() => setSortMode('breakout')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              sortMode === 'breakout'
                ? 'bg-white text-[#17201C] shadow-sm'
                : 'text-[#4D5A54] hover:text-[#17201C]'
            }`}
          >
            Breakout Max Score
          </button>
          <button
            type="button"
            onClick={() => setSortMode('pacman')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              sortMode === 'pacman'
                ? 'bg-white text-[#17201C] shadow-sm'
                : 'text-[#4D5A54] hover:text-[#17201C]'
            }`}
          >
            Pac-Man Max Score
          </button>
          <button
            type="button"
            onClick={() => setSortMode('suko')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              sortMode === 'suko'
                ? 'bg-white text-[#17201C] shadow-sm'
                : 'text-[#4D5A54] hover:text-[#17201C]'
            }`}
          >
            Suko Max Score
          </button>
          <button
            type="button"
            onClick={() => setSortMode('spaceinvaders')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              sortMode === 'spaceinvaders'
                ? 'bg-white text-[#17201C] shadow-sm'
                : 'text-[#4D5A54] hover:text-[#17201C]'
            }`}
          >
            Space Invaders Max Score
          </button>
          <button
            type="button"
            onClick={() => setSortMode('galaga')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              sortMode === 'galaga'
                ? 'bg-white text-[#17201C] shadow-sm'
                : 'text-[#4D5A54] hover:text-[#17201C]'
            }`}
          >
            Galaga Max Score
          </button>
          <button
            type="button"
            onClick={() => setSortMode('petch')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              sortMode === 'petch'
                ? 'bg-white text-[#17201C] shadow-sm'
                : 'text-[#4D5A54] hover:text-[#17201C]'
            }`}
          >
            Petch Max Score
          </button>
          <button
            type="button"
            onClick={() => setSortMode('bookworm')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              sortMode === 'bookworm'
                ? 'bg-white text-[#17201C] shadow-sm'
                : 'text-[#4D5A54] hover:text-[#17201C]'
            }`}
          >
            Bookworm Max Score
          </button>
          <button
            type="button"
            onClick={() => setSortMode('blockdrop')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              sortMode === 'blockdrop'
                ? 'bg-white text-[#17201C] shadow-sm'
                : 'text-[#4D5A54] hover:text-[#17201C]'
            }`}
          >
            Block Drop Max Score
          </button>
        </div>
      </div>

      {loading ? (
        <div className="bg-white border border-[#D4CEC1] rounded-xl p-10 text-center text-sm text-[#5C6963]">
          Loading standings...
        </div>
      ) : sortedStats.length === 0 ? (
        <div className="bg-white border border-[#D4CEC1] rounded-xl p-10 text-center">
          <p className="font-display text-xl text-[#17201C] mb-1">No matches recorded yet</p>
          <p className="text-sm text-[#5C6963]">
            Finish your first game in the parlor to claim the top spot.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-[#D4CEC1] rounded-xl overflow-x-auto">
          <table className="w-full text-left text-sm min-w-[1460px]">
            <thead>
              <tr className="bg-[#F9F7F2] border-b border-[#E3DDD0] text-xs font-semibold text-[#4D5A54]">
                <th className="py-3 px-5 w-14">Rank</th>
                <th className="py-3 px-4">Player</th>
                <th className="py-3 px-4 text-right">Wins</th>
                <th className="py-3 px-4 text-right">Played</th>
                <th className="py-3 px-4 text-right">Tic-Tac-Toe</th>
                <th className="py-3 px-4 text-right">Chess</th>
                <th className="py-3 px-4 text-right">Mastermind</th>
                <th className="py-3 px-4 text-right">Dobbel zo Clever</th>
                <th className="py-3 px-4 text-right">Breakout Best</th>
                <th className="py-3 px-4 text-right">Pac-Man Best</th>
                <th className="py-3 px-4 text-right">Suko Best</th>
                <th className="py-3 px-4 text-right">Space Invaders Best</th>
                <th className="py-3 px-4 text-right">Galaga Best</th>
                <th className="py-3 px-4 text-right">Petch Best</th>
                <th className="py-3 px-4 text-right">Bookworm Best</th>
                <th className="py-3 px-5 text-right">Block Drop Best</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0ECE2]">
              {sortedStats.map((row, idx) => {
                const isMe = currentUid === row.uid;
                return (
                  <tr
                    key={row.uid}
                    className={isMe ? 'bg-[#EEF4F0]/60' : 'hover:bg-[#FAF8F4]'}
                  >
                    <td className="py-3.5 px-5 font-mono tabular-nums text-[#5C6963]">
                      {idx + 1}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3 min-w-0">
                        {row.photoURL ? (
                          <img
                            src={row.photoURL}
                            alt={row.displayName}
                            referrerPolicy="no-referrer"
                            className="w-7 h-7 rounded-full object-cover shrink-0"
                          />
                        ) : (
                          <span className="w-7 h-7 rounded-full bg-[#0F4C35] text-white text-xs font-semibold flex items-center justify-center shrink-0">
                            {row.displayName.charAt(0).toUpperCase()}
                          </span>
                        )}
                        <span className="font-medium text-[#17201C] truncate">
                          {row.displayName}
                          {isMe ? ' (You)' : ''}
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-[#0F4C35]">
                      {row.wins}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#4D5A54]">
                      {row.gamesPlayed}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#4D5A54]">
                      {row.tttWins}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#4D5A54]">
                      {row.chessWins}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#4D5A54]">
                      {row.mastermindWins}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#17201C]">
                      {row.yahtzeeBest || '—'}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-[#17201C]">
                      {row.breakoutBest ? row.breakoutBest.toLocaleString() : '—'}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-[#17201C]">
                      {row.pacmanBest ? row.pacmanBest.toLocaleString() : '—'}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-[#17201C]">
                      {row.sukoBest ? row.sukoBest.toLocaleString() : '—'}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-[#17201C]">
                      {row.spaceInvadersBest ? row.spaceInvadersBest.toLocaleString() : '—'}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-[#17201C]">
                      {row.galagaBest ? row.galagaBest.toLocaleString() : '—'}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-[#17201C]">
                      {row.petchBest ? row.petchBest.toLocaleString() : '—'}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-[#17201C]">
                      {row.bookwormBest ? row.bookwormBest.toLocaleString() : '—'}
                    </td>
                    <td className="py-3.5 px-5 text-right font-mono tabular-nums font-semibold text-[#17201C]">
                      {row.blockDropBest ? row.blockDropBest.toLocaleString() : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
