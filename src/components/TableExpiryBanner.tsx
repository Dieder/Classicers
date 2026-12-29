import { AlertTriangle, Clock } from 'lucide-react';
import type { GameRoom } from '../types/game';
import {
  formatTableCountdown,
  formatTableRemainingShort,
  getRoomRemainingMs,
  isRoomClosingSoon,
  isRoomExpired,
  useNow,
} from '../lib/roomExpiry';

interface TableExpiryBannerProps {
  room?: GameRoom | null;
  className?: string;
}

/** Banner displayed inside active rooms/waiting rooms showing remaining time and 5-minute warning. */
export function TableExpiryBanner({ room, className = '' }: TableExpiryBannerProps) {
  const isActive = Boolean(room && (room.status === 'waiting' || room.status === 'playing'));
  const nowMs = useNow(isActive, 1000);

  if (!room || !isActive) return null;

  const remainingMs = getRoomRemainingMs(room, nowMs);
  if (remainingMs === null) return null;

  const expired = isRoomExpired(room, nowMs);
  const closingSoon = isRoomClosingSoon(room, nowMs);

  if (expired) {
    return (
      <div
        role="alert"
        className={`flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-[#FBEFEE] border border-[#DC2626]/40 text-[#8F2A24] text-xs sm:text-sm font-semibold ${className}`}
      >
        <AlertTriangle className="w-4 h-4 shrink-0 text-[#DC2626]" />
        <span>This table has reached the 1-hour limit and is now closed.</span>
      </div>
    );
  }

  if (closingSoon) {
    return (
      <div
        role="alert"
        className={`flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-[#FFF7E6] border-2 border-[#D97706] text-[#92400E] text-xs sm:text-sm font-semibold shadow-sm ${className}`}
      >
        <span className="inline-flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 text-[#D97706]" />
          <span>Warning: This table closes automatically in {formatTableCountdown(remainingMs)} (1-hour limit).</span>
        </span>
        <span className="font-mono font-extrabold text-sm tabular-nums text-[#B45309] shrink-0">
          {formatTableCountdown(remainingMs)}
        </span>
      </div>
    );
  }

  return (
    <div
      className={`inline-flex items-center gap-1.5 text-xs font-medium text-[#5C6963] ${className}`}
      title="Tables remain open for a maximum of 1 hour"
    >
      <Clock className="w-3.5 h-3.5 shrink-0" />
      <span className="tabular-nums">Closes in {formatTableCountdown(remainingMs)}</span>
    </div>
  );
}

interface TableExpiryBadgeProps {
  room: GameRoom;
  nowMs: number;
}

/** Compact remaining-time indicator for lobby table lists. */
export function TableExpiryBadge({ room, nowMs }: TableExpiryBadgeProps) {
  const remainingMs = getRoomRemainingMs(room, nowMs);
  if (remainingMs === null || (room.status !== 'waiting' && room.status !== 'playing')) return null;

  const closingSoon = isRoomClosingSoon(room, nowMs);
  if (closingSoon) {
    return (
      <span
        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#FEF3C7] border border-[#D97706]/60 text-[#92400E] text-[10px] font-bold tabular-nums shrink-0"
        title="Warning: table closing soon (1-hour limit)"
      >
        <AlertTriangle className="w-3 h-3 shrink-0" />
        {formatTableRemainingShort(remainingMs)} left
      </span>
    );
  }

  return (
    <span
      className="inline-flex items-center gap-1 text-[11px] opacity-80 tabular-nums shrink-0"
      title="Maximum table duration: 1 hour"
    >
      <Clock className="w-3 h-3 shrink-0" />
      {formatTableRemainingShort(remainingMs)} left
    </span>
  );
}
