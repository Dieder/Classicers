import { useMemo, useState } from 'react';
import type { PlayerStats } from '../types/game';
import { useI18n } from '../i18n/LanguageContext';

interface LeaderboardSectionProps {
  stats: PlayerStats[];
  loading: boolean;
  currentUid: string | null;
}

export function LeaderboardSection({ stats, loading, currentUid }: LeaderboardSectionProps) {
  const { t, getGameText } = useI18n();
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

  const sortOptions: { id: typeof sortMode; label: string }[] = [
    { id: 'wins', label: t.leaderboard.overallWins },
    { id: 'breakout', label: `Breakout ${t.leaderboard.maxScore}` },
    { id: 'pacman', label: `Pac-Man ${t.leaderboard.maxScore}` },
    { id: 'suko', label: `Suko ${t.leaderboard.maxScore}` },
    { id: 'spaceinvaders', label: `Space Invaders ${t.leaderboard.maxScore}` },
    { id: 'galaga', label: `Galaga ${t.leaderboard.maxScore}` },
    { id: 'petch', label: `Petch ${t.leaderboard.maxScore}` },
    { id: 'bookworm', label: `ChainLetters ${t.leaderboard.maxScore}` },
    { id: 'blockdrop', label: `Block Drop ${t.leaderboard.maxScore}` },
  ];

  const tttTitle = getGameText('tictactoe').title ?? 'Tic-Tac-Toe';
  const chessTitle = getGameText('chess').title ?? 'Chess';
  const yahtzeeTitle = getGameText('yahtzee').title ?? 'Think Double';
  const best = t.leaderboard.bestSuffix;

  return (
    <section className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#DED9CD] pb-5">
        <div>
          <h2 className="font-display text-3xl font-semibold text-[#17201C]">
            {t.leaderboard.title}
          </h2>
          <p className="text-sm text-[#4D5A54] mt-1">{t.leaderboard.subtitle}</p>
        </div>

        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#E9E4D8] rounded-lg shrink-0 self-start sm:self-auto">
          {sortOptions.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setSortMode(opt.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                sortMode === opt.id
                  ? 'bg-white text-[#17201C] shadow-sm'
                  : 'text-[#4D5A54] hover:text-[#17201C]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="bg-white border border-[#D4CEC1] rounded-xl p-10 text-center text-sm text-[#5C6963]">
          {t.leaderboard.loading}
        </div>
      ) : sortedStats.length === 0 ? (
        <div className="bg-white border border-[#D4CEC1] rounded-xl p-10 text-center">
          <p className="font-display text-xl text-[#17201C] mb-1">{t.leaderboard.noMatches}</p>
          <p className="text-sm text-[#5C6963]">{t.leaderboard.noMatchesDesc}</p>
        </div>
      ) : (
        <div className="bg-white border border-[#D4CEC1] rounded-xl overflow-x-auto">
          <table className="w-full text-left text-sm min-w-[1460px]">
            <thead>
              <tr className="bg-[#F9F7F2] border-b border-[#E3DDD0] text-xs font-semibold text-[#4D5A54]">
                <th className="py-3 px-5 w-14">{t.leaderboard.rank}</th>
                <th className="py-3 px-4">{t.leaderboard.player}</th>
                <th className="py-3 px-4 text-right">{t.leaderboard.wins}</th>
                <th className="py-3 px-4 text-right">{t.leaderboard.played}</th>
                <th className="py-3 px-4 text-right">{tttTitle}</th>
                <th className="py-3 px-4 text-right">{chessTitle}</th>
                <th className="py-3 px-4 text-right">Mastermind</th>
                <th className="py-3 px-4 text-right">{yahtzeeTitle}</th>
                <th className="py-3 px-4 text-right">Breakout {best}</th>
                <th className="py-3 px-4 text-right">Pac-Man {best}</th>
                <th className="py-3 px-4 text-right">Suko {best}</th>
                <th className="py-3 px-4 text-right">Space Invaders {best}</th>
                <th className="py-3 px-4 text-right">Galaga {best}</th>
                <th className="py-3 px-4 text-right">Petch {best}</th>
                <th className="py-3 px-4 text-right">ChainLetters {best}</th>
                <th className="py-3 px-5 text-right">Block Drop {best}</th>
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
                          {isMe ? ` ${t.leaderboard.you}` : ''}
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
