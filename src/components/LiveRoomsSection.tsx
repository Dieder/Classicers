import { useState } from 'react';
import { ArrowRight, Plus } from 'lucide-react';
import { getGameById } from '../data/games';
import type { GameRoom } from '../types/game';
import { useI18n } from '../i18n/LanguageContext';
import { isRoomExpired, useNow } from '../lib/roomExpiry';
import { TableExpiryBadge } from './TableExpiryBanner';

interface LiveRoomsSectionProps {
  publicRooms: GameRoom[];
  myRooms: GameRoom[];
  currentUid: string | null;
  onJoinRoom: (room: GameRoom) => void;
  onJoinByCode: (code: string) => void;
  onCreateTable: () => void;
  joinError: string | null;
}

export function LiveRoomsSection({
  publicRooms,
  myRooms,
  currentUid,
  onJoinRoom,
  onJoinByCode,
  onCreateTable,
  joinError,
}: LiveRoomsSectionProps) {
  const { t, format, getLocalizedGame } = useI18n();
  const [codeInput, setCodeInput] = useState('');

  const hasActiveRooms =
    publicRooms.length > 0 ||
    myRooms.some((r) => r.status === 'waiting' || r.status === 'playing');
  const nowMs = useNow(hasActiveRooms, 1000);
  const visiblePublicRooms = publicRooms.filter((r) => !isRoomExpired(r, nowMs));
  const activeMine = myRooms.filter(
    (r) => (r.status === 'waiting' || r.status === 'playing') && !isRoomExpired(r, nowMs),
  );

  function handleSubmitCode(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = codeInput.trim().toUpperCase();
    if (!cleaned) return;
    onJoinByCode(cleaned);
  }

  return (
    <section className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#DED9CD] pb-5">
        <div>
          <h2 className="font-display text-3xl font-semibold text-[#17201C]">{t.rooms.title}</h2>
          <p className="text-sm text-[#4D5A54] mt-1">{t.rooms.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <form onSubmit={handleSubmitCode} className="flex items-center gap-2">
            <input
              type="text"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
              placeholder={t.rooms.roomCodePlaceholder}
              maxLength={16}
              aria-label={t.rooms.roomCodePlaceholder}
              className="w-36 px-3 py-2 text-sm font-mono uppercase rounded-lg bg-white border border-[#D4CEC1] focus:outline-none focus:border-[#0F4C35]"
            />
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium rounded-lg bg-white border border-[#D4CEC1] text-[#17201C] hover:border-[#0F4C35] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.rooms.joinCode}
            </button>
          </form>

          <button
            type="button"
            onClick={onCreateTable}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-[#0F4C35] text-white hover:bg-[#0B3A28] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {t.rooms.hostTable}
          </button>
        </div>
      </div>

      {joinError && (
        <div className="p-3.5 rounded-lg bg-[#FBEFEE] border border-[#E2C2C0] text-sm text-[#8F2A24]">
          {joinError}
        </div>
      )}

      {currentUid && activeMine.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-[#17201C]">{t.rooms.yourActiveTables}</h3>
          <div className="bg-white border border-[#D4CEC1] rounded-xl divide-y divide-[#ECE8DF]">
            {activeMine.map((room) => {
              const game = getLocalizedGame(getGameById(room.gameType));
              const isHost = room.hostId === currentUid;
              const isMyTurn = room.status === 'playing' && room.turnUid === currentUid;
              return (
                <div
                  key={room.id}
                  className="px-5 py-4 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-sm font-semibold text-[#17201C]">
                      <span>{game.title}</span>
                      <span className="text-[#B8B0A0]" aria-hidden="true">·</span>
                      <span className="font-mono text-xs font-medium text-[#5C6963]">
                        {room.id}
                      </span>
                    </div>
                    <p className="text-xs text-[#5C6963] mt-0.5 flex flex-wrap items-center gap-2">
                      <span>
                        {room.status === 'waiting'
                          ? t.rooms.waitingOpponent
                          : `vs ${isHost ? room.guestName : room.hostName} · ${isMyTurn ? t.rooms.yourTurn : t.rooms.opponentTurn}`}
                      </span>
                      <TableExpiryBadge room={room} nowMs={nowMs} />
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onJoinRoom(room)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-[#0F4C35] text-white hover:bg-[#0B3A28] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {t.rooms.resume}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-[#17201C]">{t.rooms.openLobbyTables}</h3>
        {visiblePublicRooms.length === 0 ? (
          <div className="bg-white border border-[#D4CEC1] rounded-xl p-10 text-center">
            <p className="font-display text-xl text-[#17201C] mb-1">{t.rooms.noOpenTables}</p>
            <p className="text-sm text-[#5C6963] mb-5">{t.rooms.noOpenTablesDesc}</p>
            <button
              type="button"
              onClick={onCreateTable}
              className="px-5 py-2.5 text-sm font-medium rounded-lg bg-[#0F4C35] text-white hover:bg-[#0B3A28] transition-colors cursor-pointer"
            >
              {t.rooms.hostFirstTable}
            </button>
          </div>
        ) : (
          <div className="bg-white border border-[#D4CEC1] rounded-xl divide-y divide-[#ECE8DF]">
            {visiblePublicRooms.map((room) => {
              const game = getLocalizedGame(getGameById(room.gameType));
              const isMine = currentUid === room.hostId;
              return (
                <div
                  key={room.id}
                  className="px-5 py-4 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-sm font-semibold text-[#17201C]">
                      <span>{game.title}</span>
                      <span className="text-[#B8B0A0]" aria-hidden="true">·</span>
                      <span className="font-mono text-xs font-medium text-[#5C6963]">
                        {room.id}
                      </span>
                    </div>
                    <p className="text-xs text-[#5C6963] mt-0.5 flex flex-wrap items-center gap-2">
                      <span>
                        {(() => {
                          const hosted = format(t.rooms.hostedBy, { host: room.hostName });
                          if (room.gameType === 'yahtzee' || room.gameType === 'encore' || room.gameType === 'catan') {
                            const y = room.state as import('../types/game').YahtzeeState;
                            const seated = y.seats?.length ?? 1;
                            const cap = y.maxPlayers ?? 5;
                            return `${hosted} · ${format(t.rooms.playersSeated, { seated, cap })} · ${game.duration}`;
                          }
                          return `${hosted} · ${game.duration} · ${t.rooms.waitingOpponent}`;
                        })()}
                      </span>
                      <TableExpiryBadge room={room} nowMs={nowMs} />
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onJoinRoom(room)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-[#0F4C35] text-white hover:bg-[#0B3A28] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {isMine
                      ? t.rooms.openTable
                      : currentUid
                        ? t.rooms.joinTable
                        : t.rooms.signInToJoin}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
