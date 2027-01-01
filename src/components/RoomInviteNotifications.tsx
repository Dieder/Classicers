import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { ArrowRight, Mail, X } from 'lucide-react';
import { getGameById } from '../data/games';
import { useI18n } from '../i18n/LanguageContext';
import {
  subscribeToIncomingInvites,
  updateRoomInviteStatus,
} from '../lib/firestoreService';
import type { RoomInvite } from '../types/game';

interface RoomInviteNotificationsProps {
  user: User | null;
  onAcceptInvite: (roomId: string) => void;
}

export function RoomInviteNotifications({
  user,
  onAcceptInvite,
}: RoomInviteNotificationsProps) {
  const { getLocalizedGame } = useI18n();
  const [invites, setInvites] = useState<RoomInvite[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    const email = user?.email?.trim().toLowerCase();
    if (!user || !email) {
      setInvites([]);
      return;
    }
    const unsub = subscribeToIncomingInvites(email, setInvites);
    return () => unsub();
  }, [user]);

  if (!user || invites.length === 0) return null;

  async function handleAccept(invite: RoomInvite) {
    setBusyId(invite.id);
    try {
      await updateRoomInviteStatus(invite.id, 'accepted');
    } catch {
      // Still attempt to join even if status update raced
    } finally {
      setBusyId(null);
    }
    onAcceptInvite(invite.roomId);
  }

  async function handleDismiss(invite: RoomInvite) {
    setBusyId(invite.id);
    try {
      await updateRoomInviteStatus(invite.id, 'dismissed');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="fixed top-20 right-4 z-50 w-[320px] max-w-[calc(100vw-2rem)] space-y-2.5">
      {invites.slice(0, 3).map((invite) => {
        const game = getLocalizedGame(getGameById(invite.gameType));
        const busy = busyId === invite.id;
        return (
          <div
            key={invite.id}
            className="bg-[#17201C] text-[#FAF6EC] border-2 border-[#E9C982] rounded-2xl shadow-2xl p-4 space-y-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-[#E9C982]/20 border border-[#E9C982]/60 flex items-center justify-center text-[#E9C982] shrink-0">
                  <Mail className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#E9C982]">
                    Privé-uitnodiging
                  </div>
                  <p className="text-xs font-semibold leading-snug mt-0.5">
                    {invite.hostName} nodigt je uit voor{' '}
                    <span className="text-[#E9C982]">{game.title}</span>
                  </p>
                  <p className="text-[10px] font-mono text-[#B8C4BD] mt-0.5">
                    Kamer: {invite.roomId}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={busy}
                aria-label="Sluit uitnodiging"
                onClick={() => void handleDismiss(invite)}
                className="p-1 rounded-md hover:bg-white/10 text-[#B8C4BD] hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDismiss(invite)}
                className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium cursor-pointer"
              >
                Weigeren
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleAccept(invite)}
                className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-[#E9C982] hover:bg-[#DFB968] text-[#17201C] text-xs font-bold cursor-pointer"
              >
                Deelnemen
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
