import { ArrowLeft, Check, Copy, Flag, Volume2, VolumeX } from 'lucide-react';
import { useState } from 'react';
import type { GameRoom } from '../types/game';
import { isSoundMuted, setSoundMuted } from '../lib/sound';
import { useI18n } from '../i18n/LanguageContext';
import { TableExpiryBanner } from './TableExpiryBanner';

interface RoomLobbyBarProps {
  title: string;
  subtitle: string;
  room?: GameRoom | null;
  statusText: string;
  isMyTurn?: boolean;
  canResign?: boolean;
  onBack: () => void;
  onResign?: () => void;
}

export function RoomLobbyBar({
  title,
  subtitle,
  room,
  statusText,
  canResign,
  onBack,
  onResign,
}: RoomLobbyBarProps) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const [muted, setMuted] = useState(isSoundMuted());

  function copyInvite() {
    if (!room) return;
    const url = `${window.location.origin}${window.location.pathname}?room=${room.id}`;
    navigator.clipboard.writeText(url).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function toggleMute() {
    const next = !muted;
    setMuted(next);
    setSoundMuted(next);
  }

  return (
    <div className="mb-6 flex flex-col gap-4 border-b border-[#DED9CD] pb-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-[#2F3B35] bg-white border border-[#D4CEC1] rounded-lg hover:border-[#0F4C35] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            {t.quickGame.back}
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-semibold text-[#17201C] truncate">
              {title}
            </h1>
            <p className="text-xs text-[#5C6963] truncate">
              {subtitle} · {statusText}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? t.lobbyBar.unmute : t.lobbyBar.mute}
            className="p-2 rounded-lg bg-white border border-[#D4CEC1] text-[#2F3B35] hover:border-[#0F4C35] transition-colors cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          {canResign && onResign && (
            <button
              type="button"
              onClick={onResign}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-[#8F2A24] bg-white border border-[#E2C2C0] rounded-lg hover:bg-[#FBEFEE] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Flag className="w-4 h-4" />
              {room?.status === 'waiting' ? t.lobbyBar.closeTable : t.lobbyBar.resign}
            </button>
          )}
        </div>
      </div>

      {room && room.status === 'waiting' && (
        <div className="felt-surface text-white rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="font-display text-lg font-medium">{t.lobbyBar.waitingFriend}</p>
            <p className="text-sm text-white/80 mt-0.5">
              {t.lobbyBar.shareCode}{' '}
              <span className="font-mono font-semibold text-[#E9C982] tracking-wider">
                {room.id}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={copyInvite}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#E9C982] text-[#1D241F] text-sm font-semibold hover:bg-[#DFB968] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copied ? t.lobbyBar.copied : t.lobbyBar.copyLink}
          </button>
        </div>
      )}
      {room && (room.status === 'waiting' || room.status === 'playing') && (
        <TableExpiryBanner room={room} />
      )}
    </div>
  );
}
