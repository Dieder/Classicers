import { getGameById } from '../data/games';
import type { MatchRecord } from '../types/game';

interface HistorySectionProps {
  signedIn: boolean;
  matches: MatchRecord[];
  loading: boolean;
  onSignIn: () => void;
}

export function HistorySection({ signedIn, matches, loading, onSignIn }: HistorySectionProps) {
  return (
    <section className="space-y-6">
      <div className="border-b border-[#DED9CD] pb-5">
        <h2 className="font-display text-3xl font-semibold text-[#17201C]">Match History</h2>
        <p className="text-sm text-[#4D5A54] mt-1">
          A private log of your completed AI and online matches.
        </p>
      </div>

      {!signedIn ? (
        <div className="bg-white border border-[#D4CEC1] rounded-xl p-10 text-center">
          <p className="font-display text-xl text-[#17201C] mb-1">Sign in to view your history</p>
          <p className="text-sm text-[#5C6963] mb-5">
            Track wins, draws, Chess checkmates, and personal best Dobbel zo Clever scores.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="px-5 py-2.5 text-sm font-medium rounded-lg bg-[#0F4C35] text-white hover:bg-[#0B3A28] transition-colors cursor-pointer"
          >
            Sign in with Google
          </button>
        </div>
      ) : loading ? (
        <div className="bg-white border border-[#D4CEC1] rounded-xl p-10 text-center text-sm text-[#5C6963]">
          Loading your match log...
        </div>
      ) : matches.length === 0 ? (
        <div className="bg-white border border-[#D4CEC1] rounded-xl p-10 text-center">
          <p className="font-display text-xl text-[#17201C] mb-1">No matches played yet</p>
          <p className="text-sm text-[#5C6963]">
            Pick a game from the parlor to play your first match.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-[#D4CEC1] rounded-xl overflow-x-auto">
          <table className="w-full text-left text-sm min-w-[600px]">
            <thead>
              <tr className="bg-[#F9F7F2] border-b border-[#E3DDD0] text-xs font-semibold text-[#4D5A54]">
                <th className="py-3 px-5">Game</th>
                <th className="py-3 px-4">Opponent</th>
                <th className="py-3 px-4">Mode</th>
                <th className="py-3 px-4">Result</th>
                <th className="py-3 px-4">Summary</th>
                <th className="py-3 px-5 text-right">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0ECE2]">
              {matches.map((m) => {
                const game = getGameById(m.gameType);
                const resultColor =
                  m.result === 'win'
                    ? 'text-[#0F4C35] font-semibold'
                    : m.result === 'loss'
                      ? 'text-[#8F2A24] font-semibold'
                      : 'text-[#5C6963] font-medium';
                const dateStr = m.createdAt
                  ? m.createdAt.toDate().toLocaleDateString(undefined, {
                      month: 'short',
                      day: 'numeric',
                    })
                  : 'Just now';

                return (
                  <tr key={m.id} className="hover:bg-[#FAF8F4]">
                    <td className="py-3.5 px-5 font-medium text-[#17201C]">{game.title}</td>
                    <td className="py-3.5 px-4 text-[#2F3B35]">{m.opponentName}</td>
                    <td className="py-3.5 px-4 text-[#5C6963] capitalize">
                      {m.mode === 'online' ? 'Friend' : m.mode === 'solo' ? 'Solo' : 'House AI'}
                    </td>
                    <td className={`py-3.5 px-4 capitalize ${resultColor}`}>{m.result}</td>
                    <td className="py-3.5 px-4 text-[#4D5A54]">{m.scoreLabel || '—'}</td>
                    <td className="py-3.5 px-5 text-right font-mono tabular-nums text-xs text-[#64706A]">
                      {dateStr}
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
