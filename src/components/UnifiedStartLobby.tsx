import { useState, type ReactNode } from 'react';
import { ArrowRight, Bot, Globe, Lock, Mail, Plus, Users, X } from 'lucide-react';
import type { GameRoom, RoomVisibility, YahtzeeState } from '../types/game';
import { isRoomExpired, useNow } from '../lib/roomExpiry';
import { TableExpiryBadge } from './TableExpiryBanner';

interface UnifiedStartLobbyProps {
  theme?: 'emerald' | 'catan';
  openRooms: GameRoom[];
  currentUid?: string | null;
  onJoinRoom: (roomId: string) => void;
  soloMinPlayers: number;
  friendPlayerOptions: number[];
  creatingRoom?: boolean;
  onStartSolo: () => void;
  onCreateFriendRoom: (opts: {
    maxPlayers: number;
    visibility: RoomVisibility;
    inviteEmails?: string[];
  }) => void;
  /** Step 1 content: variant picker or EarlyExplorers category + board selector */
  children: ReactNode;
}

export function UnifiedStartLobby({
  theme = 'emerald',
  openRooms,
  currentUid = null,
  onJoinRoom,
  soloMinPlayers,
  friendPlayerOptions,
  creatingRoom = false,
  onStartSolo,
  onCreateFriendRoom,
  children,
}: UnifiedStartLobbyProps) {
  const [playMode, setPlayMode] = useState<'solo' | 'friends'>('solo');
  const [maxPlayers, setMaxPlayers] = useState<number>(friendPlayerOptions[0] ?? soloMinPlayers);
  const [visibility, setVisibility] = useState<RoomVisibility>('invite');
  const [emailInput, setEmailInput] = useState('');
  const [inviteEmails, setInviteEmails] = useState<string[]>([]);
  const [codeInput, setCodeInput] = useState('');
  const nowMs = useNow(openRooms.length > 0, 1000);
  const visibleRooms = openRooms.filter((r) => !isRoomExpired(r, nowMs));

  function addInviteEmail() {
    const clean = emailInput.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) return;
    if (inviteEmails.includes(clean)) {
      setEmailInput('');
      return;
    }
    setInviteEmails((prev) => [...prev, clean].slice(0, 8));
    setEmailInput('');
  }

  const isCatan = theme === 'catan';
  const botCount = Math.max(1, soloMinPlayers - 1);

  const panelClass = isCatan
    ? 'bg-[#FFFDF5] border-2 border-[#D2B679] text-[#2B2014]'
    : 'bg-[#FAF6EC] border border-[#CFC3AA] text-[#1E2420]';
  const subtleTextClass = isCatan ? 'text-[#6A5337]' : 'text-[#6A6354]';
  const dividerClass = isCatan ? 'border-[#E5D2A5]' : 'border-[#E4DAC7]';
  const activeOptionClass = isCatan
    ? 'bg-[#8C1D18] text-[#FBF2D5] border-[#C89D3C] shadow-md'
    : 'bg-[#0F4C35] text-white border-[#0B3A28] shadow-sm';
  const inactiveOptionClass = isCatan
    ? 'bg-[#F8EED3] text-[#3B2A18] border-[#CDB27A] hover:border-[#8C1D18]'
    : 'bg-white text-[#2A312D] border-[#CFC3AA] hover:border-[#0F4C35]';
  const primaryBtnClass = isCatan
    ? 'bg-[#8C1D18] hover:bg-[#701612] text-[#F5D042] border-2 border-[#C89D3C] font-serif font-extrabold'
    : 'bg-[#0F4C35] hover:bg-[#0B3A28] text-white font-semibold';
  const secondaryBtnClass = isCatan
    ? 'bg-[#2E6B31] hover:bg-[#235426] text-white font-bold'
    : 'bg-[#0F4C35] hover:bg-[#0B3A28] text-white font-semibold';
  const countBadgeClass = isCatan
    ? 'bg-[#EFE0B5] text-[#5C3A16]'
    : 'bg-[#E5F0EA] text-[#0F4C35]';

  function handleJoinCode(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = codeInput.trim().toUpperCase();
    if (!cleaned) return;
    onJoinRoom(cleaned);
    setCodeInput('');
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      {/* LEFT: Open Public Waiting Tables */}
      <aside className={`lg:col-span-4 rounded-2xl p-4 sm:p-5 space-y-4 ${panelClass}`}>
        <div className="flex items-center justify-between gap-2">
          <h2 className={`text-sm font-bold uppercase tracking-wider flex items-center gap-1.5 ${subtleTextClass}`}>
            <Globe className="w-4 h-4" />
            Open Public Tables
          </h2>
          <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${countBadgeClass}`}>
            {visibleRooms.length}
          </span>
        </div>

        {visibleRooms.length > 0 ? (
          <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-0.5">
            {visibleRooms.map((room) => {
              const yState = room.state as YahtzeeState | undefined;
              const seated = yState?.participantIds?.length ?? (room.guestId ? 2 : 1);
              const cap = yState?.maxPlayers ?? soloMinPlayers;
              return (
                <div
                  key={room.id}
                  className={`rounded-xl border p-3 flex items-center justify-between gap-2.5 ${
                    isCatan
                      ? 'bg-[#F8EED3] border-[#D2B679]'
                      : 'bg-white border-[#D6CAB2]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold truncate">{room.hostName}</div>
                    <div className={`text-[11px] flex flex-wrap items-center gap-1.5 mt-0.5 ${subtleTextClass}`}>
                      <span className="font-mono font-semibold">{room.id}</span>
                      <span>·</span>
                      <span>
                        {seated}/{cap} players
                      </span>
                      <TableExpiryBadge room={room} nowMs={nowMs} />
                    </div>
                  </div>
                  {currentUid && room.hostId === currentUid ? (
                    <span className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-black/5 text-[#5C6963] border border-black/10 whitespace-nowrap shrink-0">
                      Jouw tafel
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onJoinRoom(room.id)}
                      className={`inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${secondaryBtnClass}`}
                    >
                      Join
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div
            className={`rounded-xl border border-dashed p-4 text-center text-xs leading-relaxed ${
              isCatan
                ? 'border-[#D2B679] bg-[#F8EED3]/60 text-[#6A5337]'
                : 'border-[#CFC3AA] bg-white/60 text-[#6A6354]'
            }`}
          >
            No open public tables right now. Start a new game on the right or join with a table code below.
          </div>
        )}

        <form onSubmit={handleJoinCode} className={`pt-3 border-t flex items-center gap-2 ${dividerClass}`}>
          <input
            type="text"
            value={codeInput}
            onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
            placeholder="TABLE CODE"
            maxLength={16}
            aria-label="Join table by code"
            className={`flex-1 min-w-0 px-3 py-2 text-xs font-mono uppercase rounded-lg border focus:outline-none ${
              isCatan
                ? 'bg-white border-[#D2B679] text-[#2B2014] focus:border-[#8C1D18]'
                : 'bg-white border-[#CFC3AA] text-[#1E2420] focus:border-[#0F4C35]'
            }`}
          />
          <button
            type="submit"
            className={`px-3 py-2 rounded-lg text-xs font-semibold border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${inactiveOptionClass}`}
          >
            Join Code
          </button>
        </form>
      </aside>

      {/* RIGHT: Start a New Game (Step 1: Variant/Board -> Step 2: Solo or Friends) */}
      <section className={`lg:col-span-8 rounded-2xl p-4 sm:p-6 space-y-5 shadow-sm ${panelClass}`}>
        <div className="space-y-4">
          {children}
        </div>

        <div className={`pt-4 border-t space-y-4 ${dividerClass}`}>
          <div className={`text-xs font-bold uppercase tracking-wider ${subtleTextClass}`}>
            2. Choose how to play
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setPlayMode('solo')}
              className={`text-left px-4 py-3 rounded-xl border transition-all cursor-pointer flex items-start gap-3 ${
                playMode === 'solo' ? activeOptionClass : inactiveOptionClass
              }`}
            >
              <Bot className="w-5 h-5 mt-0.5 shrink-0" />
              <div className="min-w-0">
                <div className="text-sm font-bold">Solo</div>
                <div className="text-[11px] opacity-85 mt-0.5">
                  Fills minimum ({soloMinPlayers} players) with {botCount}{' '}
                  {botCount === 1 ? 'bot' : 'bots'}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setPlayMode('friends')}
              className={`text-left px-4 py-3 rounded-xl border transition-all cursor-pointer flex items-start gap-3 ${
                playMode === 'friends' ? activeOptionClass : inactiveOptionClass
              }`}
            >
              <Users className="w-5 h-5 mt-0.5 shrink-0" />
              <div className="min-w-0">
                <div className="text-sm font-bold">With Friend(s)</div>
                <div className="text-[11px] opacity-85 mt-0.5">
                  Choose players, create table & invite link
                </div>
              </div>
            </button>
          </div>

          {playMode === 'solo' ? (
            <button
              type="button"
              onClick={onStartSolo}
              className={`w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl text-sm shadow-sm cursor-pointer transition-colors ${primaryBtnClass}`}
            >
              <Bot className="w-4 h-4" />
              Start Solo ({soloMinPlayers} players · vs {botCount} {botCount === 1 ? 'bot' : 'bots'})
            </button>
          ) : (
            <div
              className={`rounded-xl border p-4 space-y-4 ${
                isCatan
                  ? 'bg-[#F8EED3]/60 border-[#D2B679]'
                  : 'bg-[#EDE6D6]/60 border-[#D6CAB2]'
              }`}
            >
              <div className="space-y-1.5">
                <div className={`text-xs font-semibold ${subtleTextClass}`}>
                  Number of players (no bots)
                </div>
                <div className="flex flex-wrap gap-2">
                  {friendPlayerOptions.map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => setMaxPlayers(cnt)}
                      className={`px-4 py-2 rounded-lg text-xs font-bold border cursor-pointer transition-colors ${
                        maxPlayers === cnt ? activeOptionClass : inactiveOptionClass
                      }`}
                    >
                      {cnt} players
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className={`text-xs font-semibold ${subtleTextClass}`}>
                  Table visibility
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setVisibility('invite')}
                    className={`flex items-center gap-2 px-3.5 py-2.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                      visibility === 'invite' ? activeOptionClass : inactiveOptionClass
                    }`}
                  >
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    Invite only (share link)
                  </button>
                  <button
                    type="button"
                    onClick={() => setVisibility('public')}
                    className={`flex items-center gap-2 px-3.5 py-2.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                      visibility === 'public' ? activeOptionClass : inactiveOptionClass
                    }`}
                  >
                    <Globe className="w-3.5 h-3.5 shrink-0" />
                    Open public table
                  </button>
                </div>
              </div>

              {visibility === 'invite' && (
                <div className="space-y-2 rounded-lg border border-black/10 bg-white/70 p-3">
                  <div className={`text-xs font-semibold flex items-center gap-1.5 ${subtleTextClass}`}>
                    <Mail className="w-3.5 h-3.5" />
                    Spelers uitnodigen via e-mail (krijgen direct notificatie)
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="email"
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addInviteEmail();
                        }
                      }}
                      placeholder="naam@voorbeeld.nl"
                      className="flex-1 min-w-0 px-3 py-2 text-xs rounded-lg bg-white border border-[#CFC3AA] text-[#1E2420] focus:outline-none focus:border-[#0F4C35]"
                    />
                    <button
                      type="button"
                      onClick={addInviteEmail}
                      className={`inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-semibold border cursor-pointer shrink-0 ${inactiveOptionClass}`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Toevoegen
                    </button>
                  </div>
                  {inviteEmails.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {inviteEmails.map((em) => (
                        <span
                          key={em}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#0F4C35]/10 border border-[#0F4C35]/20 text-[11px] font-medium text-[#0F4C35]"
                        >
                          {em}
                          <button
                            type="button"
                            aria-label={`Verwijder ${em}`}
                            onClick={() => setInviteEmails((prev) => prev.filter((x) => x !== em))}
                            className="hover:text-[#8F2A24] cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <button
                type="button"
                disabled={creatingRoom}
                onClick={() => {
                  const pendingClean = emailInput.trim().toLowerCase();
                  const extra =
                    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(pendingClean) &&
                    !inviteEmails.includes(pendingClean)
                      ? [pendingClean]
                      : [];
                  const finalEmails = visibility === 'invite' ? [...inviteEmails, ...extra] : [];
                  onCreateFriendRoom({
                    maxPlayers,
                    visibility,
                    inviteEmails: finalEmails.length > 0 ? finalEmails : undefined,
                  });
                }}
                className={`w-full inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-sm shadow-sm cursor-pointer transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${secondaryBtnClass}`}
              >
                <Users className="w-4 h-4" />
                {creatingRoom
                  ? 'Creating table...'
                  : visibility === 'invite' && inviteEmails.length > 0
                    ? `Create Private Table & Notify (${inviteEmails.length})`
                    : `Create Table & Invite (${maxPlayers} players)`}
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
