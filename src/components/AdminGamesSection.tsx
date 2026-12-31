import { useMemo, useState } from 'react';
import { Check, Eye, EyeOff, Power, Shield, RotateCcw } from 'lucide-react';
import type { User } from 'firebase/auth';
import { GAME_CATALOG } from '../data/games';
import { setGameAvailability } from '../lib/firestoreService';
import { useI18n } from '../i18n/LanguageContext';
import type { GameAvailability, GameType } from '../types/game';

interface AdminGamesSectionProps {
  user: User;
  availability: Partial<Record<GameType, GameAvailability>>;
}

export function AdminGamesSection({ user, availability }: AdminGamesSectionProps) {
  const { getLocalizedGame } = useI18n();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'live' | 'disabled' | 'hidden'>('all');
  const [draftReasons, setDraftReasons] = useState<Partial<Record<GameType, string>>>({});
  const [savingId, setSavingId] = useState<GameType | null>(null);
  const [savedId, setSavedId] = useState<GameType | null>(null);
  const [error, setError] = useState<string | null>(null);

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
    </section>
  );
}
