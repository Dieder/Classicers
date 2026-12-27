import { getGameById } from '../data/games';
import type { MatchRecord } from '../types/game';
import { useI18n } from '../i18n/LanguageContext';

interface HistorySectionProps {
  signedIn: boolean;
  matches: MatchRecord[];
  loading: boolean;
  onSignIn: () => void;
}

export function HistorySection({ signedIn, matches, loading, onSignIn }: HistorySectionProps) {
  const { t, lang, getLocalizedGame } = useI18n();

  const resultLabel: Record<string, string> = {
    win: t.history.win,
    loss: t.history.loss,
    draw: t.history.draw,
  };

  return (
    <section className="space-y-6">
      <div className="border-b border-[#DED9CD] pb-5">
        <h2 className="font-display text-3xl font-semibold text-[#17201C]">{t.history.title}</h2>
        <p className="text-sm text-[#4D5A54] mt-1">{t.history.subtitle}</p>
      </div>

      {!signedIn ? (
        <div className="bg-white border border-[#D4CEC1] rounded-xl p-10 text-center">
          <p className="font-display text-xl text-[#17201C] mb-1">{t.history.signInTitle}</p>
          <p className="text-sm text-[#5C6963] mb-5">{t.history.signInDesc}</p>
          <button
            type="button"
            onClick={onSignIn}
            className="px-5 py-2.5 text-sm font-medium rounded-lg bg-[#0F4C35] text-white hover:bg-[#0B3A28] transition-colors cursor-pointer"
          >
            {t.nav.signIn}
          </button>
        </div>
      ) : loading ? (
        <div className="bg-white border border-[#D4CEC1] rounded-xl p-10 text-center text-sm text-[#5C6963]">
          {t.history.loading}
        </div>
      ) : matches.length === 0 ? (
        <div className="bg-white border border-[#D4CEC1] rounded-xl p-10 text-center">
          <p className="font-display text-xl text-[#17201C] mb-1">{t.history.noMatches}</p>
          <p className="text-sm text-[#5C6963]">{t.history.noMatchesDesc}</p>
        </div>
      ) : (
        <div className="bg-white border border-[#D4CEC1] rounded-xl overflow-x-auto">
          <table className="w-full text-left text-sm min-w-[600px]">
            <thead>
              <tr className="bg-[#F9F7F2] border-b border-[#E3DDD0] text-xs font-semibold text-[#4D5A54]">
                <th className="py-3 px-5">{t.history.game}</th>
                <th className="py-3 px-4">{t.history.opponent}</th>
                <th className="py-3 px-4">{t.history.mode}</th>
                <th className="py-3 px-4">{t.history.result}</th>
                <th className="py-3 px-4">{t.history.summary}</th>
                <th className="py-3 px-5 text-right">{t.history.date}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0ECE2]">
              {matches.map((m) => {
                const game = getLocalizedGame(getGameById(m.gameType));
                const resultColor =
                  m.result === 'win'
                    ? 'text-[#0F4C35] font-semibold'
                    : m.result === 'loss'
                      ? 'text-[#8F2A24] font-semibold'
                      : 'text-[#5C6963] font-medium';
                const dateStr = m.createdAt
                  ? m.createdAt.toDate().toLocaleDateString(lang, {
                      month: 'short',
                      day: 'numeric',
                    })
                  : t.history.justNow;

                return (
                  <tr key={m.id} className="hover:bg-[#FAF8F4]">
                    <td className="py-3.5 px-5 font-medium text-[#17201C]">{game.title}</td>
                    <td className="py-3.5 px-4 text-[#2F3B35]">{m.opponentName}</td>
                    <td className="py-3.5 px-4 text-[#5C6963]">
                      {m.mode === 'online'
                        ? t.history.friend
                        : m.mode === 'solo'
                          ? t.history.solo
                          : t.history.houseAi}
                    </td>
                    <td className={`py-3.5 px-4 ${resultColor}`}>
                      {resultLabel[m.result] ?? m.result}
                    </td>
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
