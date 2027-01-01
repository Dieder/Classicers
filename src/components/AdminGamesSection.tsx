import { useEffect, useMemo, useState } from 'react';
import { BarChart3, Check, Eye, EyeOff, Power, RefreshCw, RotateCcw, Shield } from 'lucide-react';
import type { User } from 'firebase/auth';
import { GAME_CATALOG, getGameById } from '../data/games';
import { fetchAdminAnalytics, setGameAvailability, type AdminAnalyticsData } from '../lib/firestoreService';
import { useI18n } from '../i18n/LanguageContext';
import type { GameAvailability, GameType } from '../types/game';

interface AdminGamesSectionProps {
  user: User;
  availability: Partial<Record<GameType, GameAvailability>>;
}

export function AdminGamesSection({ user, availability }: AdminGamesSectionProps) {
  const { getLocalizedGame } = useI18n();
  const [adminTab, setAdminTab] = useState<'availability' | 'analytics'>('availability');
  const [timeframe, setTimeframe] = useState<'day' | 'week' | 'month'>('day');
  const [analytics, setAnalytics] = useState<AdminAnalyticsData | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'live' | 'disabled' | 'hidden'>('all');
  const [draftReasons, setDraftReasons] = useState<Partial<Record<GameType, string>>>({});
  const [savingId, setSavingId] = useState<GameType | null>(null);
  const [savedId, setSavedId] = useState<GameType | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadAnalytics() {
    setAnalyticsLoading(true);
    setAnalyticsError(null);
    try {
      const data = await fetchAdminAnalytics();
      setAnalytics(data);
    } catch (err) {
      setAnalyticsError(err instanceof Error ? err.message : 'Kon statistieken niet laden.');
    } finally {
      setAnalyticsLoading(false);
    }
  }

  useEffect(() => {
    if (adminTab === 'analytics' && !analytics && !analyticsLoading) {
      void loadAnalytics();
    }
  }, [adminTab]);

  const analyticsSummary = useMemo(() => {
    if (!analytics) {
      return {
        totalMatches: 0,
        gamesPlayed: [] as { gameId: GameType; count: number }[],
        roomCounts: [] as { gameId: GameType; publicCount: number; privateCount: number; total: number }[],
        totalPublicRooms: 0,
        totalPrivateRooms: 0,
      };
    }
    const now = Date.now();
    const windowMs =
      timeframe === 'day'
        ? 24 * 60 * 60 * 1000
        : timeframe === 'week'
          ? 7 * 24 * 60 * 60 * 1000
          : 30 * 24 * 60 * 60 * 1000;

    const matchMap = new Map<GameType, number>();
    let totalMatches = 0;
    for (const m of analytics.matches) {
      const ts = m.createdAt?.toMillis() ?? 0;
      if (ts && now - ts <= windowMs) {
        matchMap.set(m.gameType, (matchMap.get(m.gameType) ?? 0) + 1);
        totalMatches += 1;
      }
    }
    const gamesPlayed = Array.from(matchMap.entries())
      .map(([gameId, count]) => ({ gameId, count }))
      .sort((a, b) => b.count - a.count);

    const roomMap = new Map<GameType, { publicCount: number; privateCount: number }>();
    let totalPublicRooms = 0;
    let totalPrivateRooms = 0;
    for (const r of analytics.rooms) {
      const entry = roomMap.get(r.gameType) ?? { publicCount: 0, privateCount: 0 };
      if (r.visibility === 'public') {
        entry.publicCount += 1;
        totalPublicRooms += 1;
      } else {
        entry.privateCount += 1;
        totalPrivateRooms += 1;
      }
      roomMap.set(r.gameType, entry);
    }
    const roomCounts = Array.from(roomMap.entries())
      .map(([gameId, v]) => ({
        gameId,
        publicCount: v.publicCount,
        privateCount: v.privateCount,
        total: v.publicCount + v.privateCount,
      }))
      .sort((a, b) => b.total - a.total);

    return { totalMatches, gamesPlayed, roomCounts, totalPublicRooms, totalPrivateRooms };
  }, [analytics, timeframe]);

  const counts = useMemo(() => {
    let hidden = 0;
    let disabled = 0;
    let live = 0;
    for (const g of GAME_CATALOG) {
      const a = availability[g.id];
      if (a?.hidden) hidden++;
      if (a?.disabled) disabled++;
      if (!a?.hidden && !a?.disabled) live++;
    }
    return { total: GAME_CATALOG.length, live, disabled, hidden };
  }, [availability]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return GAME_CATALOG.filter((raw) => {
      const game = getLocalizedGame(raw);
      const a = availability[raw.id];
      if (filter === 'live' && (a?.hidden || a?.disabled)) return false;
      if (filter === 'disabled' && !a?.disabled) return false;
      if (filter === 'hidden' && !a?.hidden) return false;
      if (!q) return true;
      return (
        game.title.toLowerCase().includes(q) ||
        raw.id.toLowerCase().includes(q) ||
        raw.category.toLowerCase().includes(q)
      );
    });
  }, [availability, filter, getLocalizedGame, search]);

  async function save(gameId: GameType, patch: Partial<{ hidden: boolean; disabled: boolean; reason: string }>) {
    const current = availability[gameId];
    const nextHidden = patch.hidden ?? current?.hidden ?? false;
    const nextDisabled = patch.disabled ?? current?.disabled ?? false;
    const nextReason = patch.reason ?? draftReasons[gameId] ?? current?.reason ?? '';
    setSavingId(gameId);
    setError(null);
    setSavedId(null);
    try {
      await setGameAvailability({
        gameId,
        hidden: nextHidden,
        disabled: nextDisabled,
        reason: nextReason,
        user,
      });
      setSavedId(gameId);
      setTimeout(() => {
        setSavedId((prev) => (prev === gameId ? null : prev));
      }, 1800);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update game status.');
    } finally {
      setSavingId(null);
    }
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#DED9CD] pb-5">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#0F4C35] mb-1">
            <Shield className="w-3.5 h-3.5" />
            Admin Controls
          </div>
          <h2 className="font-display text-3xl font-semibold text-[#17201C]">
            Game Availability
          </h2>
          <p className="text-sm text-[#4D5A54] mt-1">
            Hide games from the catalog or disable starting them during maintenance. Changes sync live to all players.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 shrink-0">
          <div className="bg-white border border-[#D4CEC1] rounded-xl px-4 py-2.5 text-center">
            <div className="text-lg font-bold text-[#17201C] leading-none">{counts.total}</div>
            <div className="text-[11px] text-[#64706A] mt-1">Total</div>
          </div>
          <div className="bg-white border border-[#D4CEC1] rounded-xl px-4 py-2.5 text-center">
            <div className="text-lg font-bold text-[#0F4C35] leading-none">{counts.live}</div>
            <div className="text-[11px] text-[#64706A] mt-1">Live</div>
          </div>
          <div className="bg-white border border-[#D4CEC1] rounded-xl px-4 py-2.5 text-center">
            <div className="text-lg font-bold text-[#9A3412] leading-none">{counts.disabled}</div>
            <div className="text-[11px] text-[#64706A] mt-1">Disabled</div>
          </div>
          <div className="bg-white border border-[#D4CEC1] rounded-xl px-4 py-2.5 text-center">
            <div className="text-lg font-bold text-[#4D5A54] leading-none">{counts.hidden}</div>
            <div className="text-[11px] text-[#64706A] mt-1">Hidden</div>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-[#FBEFEE] border border-[#E2C2C0] text-sm text-[#8F2A24] break-words">
          {error}
        </div>
      )}

      {/* Admin Sub-Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 rounded-xl bg-[#EAE6DC] border border-[#D4CEC1]">
          <button
            type="button"
            onClick={() => setAdminTab('availability')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
              adminTab === 'availability'
                ? 'bg-[#0F4C35] text-white shadow-sm'
                : 'text-[#2F3B35] hover:text-[#0F4C35]'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            Beschikbaarheid
          </button>
          <button
            type="button"
            onClick={() => setAdminTab('analytics')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
              adminTab === 'analytics'
                ? 'bg-[#0F4C35] text-white shadow-sm'
                : 'text-[#2F3B35] hover:text-[#0F4C35]'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            Statistieken & Kamers
          </button>
        </div>

        {adminTab === 'analytics' && (
          <button
            type="button"
            disabled={analyticsLoading}
            onClick={() => void loadAnalytics()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-[#D4CEC1] text-xs font-semibold text-[#2F3B35] hover:border-[#0F4C35] cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${analyticsLoading ? 'animate-spin' : ''}`} />
            Vernieuwen
          </button>
        )}
      </div>

      {adminTab === 'analytics' ? (
        <div className="space-y-6">
          {analyticsError && (
            <div className="p-3.5 rounded-lg bg-[#FBEFEE] border border-[#E2C2C0] text-sm text-[#8F2A24] break-words">
              {analyticsError}
            </div>
          )}

          {/* Summary KPI strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-white border border-[#D4CEC1] rounded-xl p-4">
              <div className="text-xs font-semibold text-[#64706A]">
                Gespeelde spellen ({timeframe === 'day' ? '24u' : timeframe === 'week' ? '7 dagen' : '30 dagen'})
              </div>
              <div className="text-3xl font-bold text-[#0F4C35] mt-1 tabular-nums">
                {analyticsSummary.totalMatches}
              </div>
            </div>
            <div className="bg-white border border-[#D4CEC1] rounded-xl p-4">
              <div className="text-xs font-semibold text-[#64706A]">Openbare kamers (public)</div>
              <div className="text-3xl font-bold text-[#17201C] mt-1 tabular-nums">
                {analyticsSummary.totalPublicRooms}
              </div>
            </div>
            <div className="bg-white border border-[#D4CEC1] rounded-xl p-4">
              <div className="text-xs font-semibold text-[#64706A]">Privé kamers (invite)</div>
              <div className="text-3xl font-bold text-[#9A3412] mt-1 tabular-nums">
                {analyticsSummary.totalPrivateRooms}
              </div>
            </div>
          </div>

          {/* Games Played per Day / Week / Month */}
          <div className="bg-white border border-[#D4CEC1] rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#ECE8DF] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-xl font-semibold text-[#17201C]">
                  Gespeelde spellen
                </h3>
                <p className="text-xs text-[#64706A]">
                  Overzicht per dag, week of maand (laatste 500 matches)
                </p>
              </div>
              <div className="inline-flex items-center p-1 rounded-lg bg-[#EAE6DC] border border-[#D4CEC1]">
                {(
                  [
                    ['day', 'Per dag'],
                    ['week', 'Per week'],
                    ['month', 'Per maand'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTimeframe(id)}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                      timeframe === id
                        ? 'bg-[#0F4C35] text-white shadow-sm'
                        : 'text-[#2F3B35] hover:text-[#0F4C35]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {analyticsLoading && !analytics ? (
              <div className="p-8 text-center text-sm text-[#64706A]">Statistieken laden...</div>
            ) : analyticsSummary.gamesPlayed.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#64706A]">
                Geen geregistreerde spellen in deze periode.
              </div>
            ) : (
              <div className="divide-y divide-[#ECE8DF]">
                {analyticsSummary.gamesPlayed.map((row) => {
                  const g = getLocalizedGame(getGameById(row.gameId));
                  const pct = Math.max(
                    4,
                    Math.round((row.count / (analyticsSummary.gamesPlayed[0]?.count || 1)) * 100),
                  );
                  return (
                    <div key={row.gameId} className="px-5 py-3 flex items-center gap-4">
                      <div className="w-40 sm:w-52 text-sm font-semibold text-[#17201C] truncate shrink-0">
                        {g.title}
                      </div>
                      <div className="flex-1 h-2.5 rounded-full bg-[#EFECE5] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#0F4C35]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="w-12 text-right font-mono text-sm font-bold text-[#17201C] tabular-nums shrink-0">
                        {row.count}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Room Counts per Game (Public vs Private) */}
          <div className="bg-white border border-[#D4CEC1] rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#ECE8DF]">
              <h3 className="font-display text-xl font-semibold text-[#17201C]">
                Aantal kamers per spel
              </h3>
              <p className="text-xs text-[#64706A]">
                Uitgesplitst naar openbare (public) en privé (invite) kamers (laatste 500 kamers)
              </p>
            </div>
            {analyticsLoading && !analytics ? (
              <div className="p-8 text-center text-sm text-[#64706A]">Kamers laden...</div>
            ) : analyticsSummary.roomCounts.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#64706A]">
                Nog geen kamers gevonden.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left border-collapse">
                  <thead>
                    <tr className="bg-[#F9F7F2] text-xs uppercase tracking-wider text-[#64706A] border-b border-[#ECE8DF]">
                      <th className="py-3 px-5 font-semibold">Spel</th>
                      <th className="py-3 px-4 text-center font-semibold">Public</th>
                      <th className="py-3 px-4 text-center font-semibold">Private (invite)</th>
                      <th className="py-3 px-5 text-right font-semibold">Totaal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECE8DF]">
                    {analyticsSummary.roomCounts.map((row) => {
                      const g = getLocalizedGame(getGameById(row.gameId));
                      return (
                        <tr key={row.gameId}>
                          <td className="py-3 px-5 font-semibold text-[#17201C]">{g.title}</td>
                          <td className="py-3 px-4 text-center font-mono tabular-nums text-[#0F4C35] font-semibold">
                            {row.publicCount}
                          </td>
                          <td className="py-3 px-4 text-center font-mono tabular-nums text-[#9A3412] font-semibold">
                            {row.privateCount}
                          </td>
                          <td className="py-3 px-5 text-right font-mono tabular-nums font-bold text-[#17201C]">
                            {row.total}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : (
        <>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search games..."
          className="w-full sm:w-72 px-3.5 py-2 text-sm rounded-lg bg-white border border-[#D4CEC1] focus:outline-none focus:border-[#0F4C35]"
        />

        <div className="inline-flex items-center p-1 rounded-lg bg-[#EAE6DC] border border-[#D4CEC1]">
          {(
            [
              ['all', 'All'],
              ['live', 'Live'],
              ['disabled', 'Disabled'],
              ['hidden', 'Hidden'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                filter === id
                  ? 'bg-[#0F4C35] text-white shadow-sm'
                  : 'text-[#2F3B35] hover:text-[#0F4C35]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white border border-[#D4CEC1] rounded-2xl divide-y divide-[#ECE8DF] overflow-hidden">
        {rows.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#64706A]">
            No games match the current filter.
          </div>
        ) : (
          rows.map((raw) => {
            const game = getLocalizedGame(raw);
            const state = availability[raw.id];
            const isHidden = Boolean(state?.hidden);
            const isDisabled = Boolean(state?.disabled);
            const savedReason = state?.reason ?? '';
            const currentDraft = draftReasons[raw.id] ?? savedReason;
            const reasonDirty = currentDraft.trim() !== savedReason.trim();
            const isSaving = savingId === raw.id;
            const isSaved = savedId === raw.id;

            const statusLabel = isHidden && isDisabled
              ? 'Hidden & Offline'
              : isHidden
                ? 'Hidden'
                : isDisabled
                  ? 'Offline'
                  : 'Live';

            const statusStyle = isDisabled
              ? 'bg-[#FFF1EB] text-[#9A3412] border-[#F3CBB9]'
              : isHidden
                ? 'bg-[#ECEAE3] text-[#4D5A54] border-[#CFC9BC]'
                : 'bg-[#E9F3EE] text-[#0F4C35] border-[#BED9CB]';

            return (
              <div
                key={raw.id}
                className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center gap-4"
              >
                <div className="flex items-center gap-3.5 min-w-0 lg:w-72 shrink-0">
                  <img
                    src={game.image}
                    alt={game.title}
                    className={`w-16 h-12 rounded-lg object-cover border border-[#D4CEC1] shrink-0 ${raw.imagePosition ?? 'object-center'} ${isHidden ? 'opacity-50 grayscale' : ''}`}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-display text-lg font-semibold text-[#17201C] leading-tight truncate">
                        {game.title}
                      </h3>
                      <span className={`px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide rounded-full border ${statusStyle}`}>
                        {statusLabel}
                      </span>
                    </div>
                    <p className="text-xs text-[#64706A] capitalize mt-0.5">
                      {raw.category} · <span className="font-mono">{raw.id}</span>
                    </p>
                  </div>
                </div>

                <div className="flex-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 min-w-0">
                  <input
                    type="text"
                    value={currentDraft}
                    maxLength={160}
                    onChange={(e) =>
                      setDraftReasons((prev) => ({ ...prev, [raw.id]: e.target.value }))
                    }
                    placeholder="Optional offline message (e.g. Updating rules...)"
                    aria-label={`Maintenance note for ${game.title}`}
                    className="flex-1 min-w-0 px-3 py-2 text-xs rounded-lg bg-[#F9F7F2] border border-[#D4CEC1] focus:outline-none focus:border-[#0F4C35]"
                  />
                  {reasonDirty && (
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => void save(raw.id, { reason: currentDraft })}
                      className="px-3 py-2 text-xs font-semibold rounded-lg bg-[#0F4C35] text-white hover:bg-[#0B3A28] disabled:opacity-50 whitespace-nowrap cursor-pointer"
                    >
                      Save note
                    </button>
                  )}
                  {isSaved && !reasonDirty && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[#0F4C35] whitespace-nowrap">
                      <Check className="w-3.5 h-3.5" />
                      Saved
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => void save(raw.id, { hidden: !isHidden })}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                      isHidden
                        ? 'bg-[#3A4640] text-white border-[#3A4640] hover:bg-[#2C3631]'
                        : 'bg-white text-[#2F3B35] border-[#D4CEC1] hover:border-[#0F4C35]'
                    }`}
                  >
                    {isHidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    {isHidden ? 'Hidden' : 'Visible'}
                  </button>

                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => void save(raw.id, { disabled: !isDisabled })}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                      isDisabled
                        ? 'bg-[#9A3412] text-white border-[#9A3412] hover:bg-[#7C2D12]'
                        : 'bg-white text-[#2F3B35] border-[#D4CEC1] hover:border-[#9A3412] hover:text-[#9A3412]'
                    }`}
                  >
                    <Power className="w-3.5 h-3.5" />
                    {isDisabled ? 'Start Disabled' : 'Start Enabled'}
                  </button>

                  {(isHidden || isDisabled || savedReason) && (
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => {
                        setDraftReasons((prev) => ({ ...prev, [raw.id]: '' }));
                        void save(raw.id, { hidden: false, disabled: false, reason: '' });
                      }}
                      title="Restore game online"
                      className="p-2 rounded-lg border border-[#D4CEC1] bg-white text-[#4D5A54] hover:border-[#0F4C35] hover:text-[#0F4C35] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
        </>
      )}
    </section>
  );
}
