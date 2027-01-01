import { useState } from 'react';
import type { User } from 'firebase/auth';
import { ArrowLeft, Check, Copy, Globe, Lock, Mail, Send, Users } from 'lucide-react';
import type { GameRoom, YahtzeeState } from '../types/game';
import { createRoomInvites } from '../lib/firestoreService';
import { TableExpiryBanner } from './TableExpiryBanner';
import { RoomChatPanel } from './RoomChatPanel';

interface MultiPlayerWaitingRoomProps {
  title: string;
  room: GameRoom;
  currentUid: string;
  user?: User | null;
  onBack: () => void;
  onCancel?: () => void;
  onStart?: () => void;
}

export function MultiPlayerWaitingRoom({
  title,
  room,
  currentUid,
  user = null,
  onBack,
  onCancel,
  onStart,
}: MultiPlayerWaitingRoomProps) {
  const [copied, setCopied] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteSentMsg, setInviteSentMsg] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);

  async function handleSendInvite(e: React.FormEvent) {
    e.preventDefault();
    if (!user || inviting) return;
    const clean = inviteEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) return;
    setInviting(true);
    setInviteSentMsg(null);
    try {
      const count = await createRoomInvites({ room, emails: [clean], hostUser: user });
      if (count > 0) {
        setInviteSentMsg(`Uitnodiging verstuurd naar ${clean}`);
        setInviteEmail('');
      } else {
        setInviteSentMsg('Kon geen uitnodiging sturen naar dit adres.');
      }
    } catch {
      setInviteSentMsg('Versturen mislukt.');
    } finally {
      setInviting(false);
    }
  }

  const yState = room.state as YahtzeeState | undefined;
  const seats = yState?.seats ?? [{ uid: room.hostId, name: room.hostName, scores: {}, yahtzeeBonus: 0 }];
  const maxPlayers = yState?.maxPlayers ?? 2;
  const isHost = room.hostId === currentUid;
  const inviteUrl = `${window.location.origin}${window.location.pathname}?room=${room.id}`;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="max-w-xl mx-auto my-6 bg-[#FAF6EC] border border-[#CFC3AA] rounded-2xl p-6 sm:p-7 shadow-sm space-y-6 text-[#1E2420]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5C6963] hover:text-[#0F4C35] mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back
          </button>
          <h2 className="font-display text-2xl font-semibold text-[#17201C]">{title}</h2>
          <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-[#6A6354]">
            <span className="font-mono font-bold px-2 py-0.5 rounded bg-[#EDE6D6] border border-[#D6CAB2] text-[#17201C]">
              {room.id}
            </span>
            <span className="inline-flex items-center gap-1">
              {room.visibility === 'public' ? (
                <>
                  <Globe className="w-3.5 h-3.5 text-[#0F4C35]" />
                  Open public table
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5 text-[#6A6354]" />
                  Invite only
                </>
              )}
            </span>
            <span className="inline-flex items-center gap-1 font-semibold">
              <Users className="w-3.5 h-3.5" />
              {seats.length}/{maxPlayers} seated
            </span>
          </div>
        </div>
      </div>

      <TableExpiryBanner room={room} />

      <div className="space-y-2">
        <label className="block text-xs font-bold uppercase tracking-wider text-[#6A6354]">
          Share invite link
        </label>
        <div className="flex items-center gap-2">
          <input
            type="text"
            readOnly
            value={inviteUrl}
            aria-label="Invite link"
            className="flex-1 min-w-0 px-3 py-2.5 text-xs font-mono rounded-lg bg-white border border-[#CFC3AA] text-[#1E2420]"
          />
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#0F4C35] hover:bg-[#0B3A28] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy Link'}
          </button>
        </div>
      </div>

      <div className="space-y-2">
        <div className="text-xs font-bold uppercase tracking-wider text-[#6A6354]">
          Seated players
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {Array.from({ length: maxPlayers }).map((_, idx) => {
            const seat = seats[idx];
            return (
              <div
                key={idx}
                className={`rounded-xl border px-3.5 py-2.5 flex items-center justify-between text-xs ${
                  seat
                    ? 'bg-white border-[#CFC3AA] text-[#1E2420] font-semibold'
                    : 'bg-[#EDE6D6]/50 border-dashed border-[#CFC3AA] text-[#7A7263]'
                }`}
              >
                <span className="truncate">
                  {seat ? seat.name : `Waiting for player ${idx + 1}...`}
                </span>
                {seat && seat.uid === room.hostId && (
                  <span className="text-[10px] font-bold uppercase text-[#0F4C35] ml-2 shrink-0">
                    Host
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E4DAC7]">
        {isHost && onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2.5 rounded-lg border border-[#D4CEC1] bg-white text-xs font-semibold text-[#8F2A24] hover:bg-[#FBEFEE] cursor-pointer"
          >
            Close Table
          </button>
        ) : (
          <span className="text-xs text-[#6A6354]">
            {seats.length < maxPlayers
              ? 'Waiting for friends to join...'
              : 'All seats are filled.'}
          </span>
        )}

        {isHost && onStart && seats.length >= 2 && (
          <button
            type="button"
            onClick={onStart}
            className="px-5 py-2.5 rounded-lg bg-[#0F4C35] hover:bg-[#0B3A28] text-white text-xs font-bold cursor-pointer"
          >
            Start Table Now
          </button>
        )}
      </div>

      {isHost && user && room.visibility === 'invite' && (
        <form onSubmit={(e) => void handleSendInvite(e)} className="space-y-2 pt-3 border-t border-[#E4DAC7]">
          <label className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#6A6354]">
            <Mail className="w-3.5 h-3.5" />
            Nodig speler uit via e-mail
          </label>
          <div className="flex items-center gap-2">
            <input
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="speler@voorbeeld.nl"
              className="flex-1 min-w-0 px-3 py-2 text-xs rounded-lg bg-white border border-[#CFC3AA] text-[#1E2420] focus:outline-none focus:border-[#0F4C35]"
            />
            <button
              type="submit"
              disabled={inviting || !inviteEmail.trim()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F4C35] hover:bg-[#0B3A28] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              Stuur
            </button>
          </div>
          {inviteSentMsg && (
            <p className="text-[11px] font-medium text-[#0F4C35]">{inviteSentMsg}</p>
          )}
        </form>
      )}

      {user && (
        <div className="pt-2">
          <RoomChatPanel roomId={room.id} user={user} title="Tafelchat" compact />
        </div>
      )}
    </div>
  );
}
