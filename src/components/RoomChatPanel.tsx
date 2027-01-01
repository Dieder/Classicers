import { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { MessageCircle, Send, Smile, X } from 'lucide-react';
import { sendRoomChatMessage, subscribeToRoomChat } from '../lib/firestoreService';
import type { RoomChatMessage } from '../types/game';

const QUICK_EMOTICONS = ['😀', '😂', '😎', '🎉', '👍', '❤️', '🔥', '🎲', '🤝', '😮', '👏', '🏆'];

interface RoomChatPanelProps {
  roomId: string;
  user: User;
  title?: string;
  compact?: boolean;
  onClose?: () => void;
}

export function RoomChatPanel({
  roomId,
  user,
  title = 'Tafelchat',
  compact = false,
  onClose,
}: RoomChatPanelProps) {
  const [messages, setMessages] = useState<RoomChatMessage[]>([]);
  const [text, setText] = useState('');
  const [showEmoticons, setShowEmoticons] = useState(false);
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const unsub = subscribeToRoomChat(roomId, setMessages);
    return () => unsub();
  }, [roomId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  async function handleSend(e?: React.FormEvent) {
    e?.preventDefault();
    const cleaned = text.trim();
    if (!cleaned || sending) return;
    setSending(true);
    setText('');
    try {
      await sendRoomChatMessage({ roomId, user, text: cleaned });
    } catch {
      setText(cleaned);
    } finally {
      setSending(false);
    }
  }

  function addEmoticon(emoji: string) {
    setText((prev) => `${prev}${emoji}`.slice(0, 400));
  }

  return (
    <div className="bg-[#FAF6EC] border border-[#CFC3AA] rounded-2xl shadow-lg overflow-hidden flex flex-col text-[#1E2420]">
      <div className="px-3.5 py-2.5 bg-[#17201C] text-[#FAF6EC] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <MessageCircle className="w-4 h-4 text-[#E9C982] shrink-0" />
          <span className="text-xs font-bold truncate">{title}</span>
          <span className="font-mono text-[10px] text-[#B8C4BD] shrink-0">{roomId}</span>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Sluit chat"
            className="p-1 rounded-md hover:bg-white/10 text-[#D5CEBF] hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <div
        className={`overflow-y-auto px-3 py-2.5 space-y-2 bg-white/80 ${
          compact ? 'h-48' : 'h-60'
        }`}
      >
        {messages.length === 0 ? (
          <p className="text-[11px] text-[#7A7263] text-center py-6 italic">
            Nog geen berichten. Zeg hoi! 👋
          </p>
        ) : (
          messages.map((msg) => {
            const isMine = msg.senderId === user.uid;
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
              >
                <span className="text-[10px] font-semibold text-[#6A6354] mb-0.5 px-1">
                  {isMine ? 'Jij' : msg.senderName}
                </span>
                <div
                  className={`max-w-[85%] rounded-xl px-3 py-1.5 text-xs leading-relaxed break-words shadow-xs ${
                    isMine
                      ? 'bg-[#0F4C35] text-white rounded-br-sm'
                      : 'bg-[#EFE9DC] text-[#1E2420] border border-[#DDD2BC] rounded-bl-sm'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {showEmoticons && (
        <div className="px-2.5 py-2 border-t border-[#E4DAC7] bg-[#F4EFE4] flex flex-wrap gap-1">
          {QUICK_EMOTICONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => addEmoticon(emoji)}
              className="w-8 h-8 rounded-lg hover:bg-white border border-transparent hover:border-[#CFC3AA] text-base flex items-center justify-center cursor-pointer transition-colors"
              aria-label={`Emoticon ${emoji}`}
            >
              {emoji}
            </button>
          ))}
        </div>
      )}

      <form
        onSubmit={(e) => void handleSend(e)}
        className="p-2 border-t border-[#E4DAC7] bg-[#FAF6EC] flex items-center gap-1.5"
      >
        <button
          type="button"
          onClick={() => setShowEmoticons((s) => !s)}
          aria-label="Emoticons"
          className={`p-2 rounded-lg border transition-colors cursor-pointer shrink-0 ${
            showEmoticons
              ? 'bg-amber-100 border-amber-400 text-amber-800'
              : 'bg-white border-[#CFC3AA] text-[#5C6963] hover:text-[#17201C]'
          }`}
        >
          <Smile className="w-4 h-4" />
        </button>
        <input
          type="text"
          value={text}
          maxLength={400}
          onChange={(e) => setText(e.target.value)}
          placeholder="Typ bericht of emoji..."
          className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-white border border-[#CFC3AA] text-xs text-[#1E2420] focus:outline-none focus:border-[#0F4C35]"
        />
        <button
          type="submit"
          disabled={!text.trim() || sending}
          aria-label="Verstuur bericht"
          className="p-2 rounded-lg bg-[#0F4C35] hover:bg-[#0B3A28] text-white disabled:opacity-40 cursor-pointer shrink-0 transition-colors"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}

interface FloatingRoomChatProps {
  roomId: string;
  user: User;
  roomTitle?: string;
}

export function FloatingRoomChat({ roomId, user, roomTitle }: FloatingRoomChatProps) {
  const [open, setOpen] = useState(false);

  return (
    <div className="fixed bottom-4 right-4 z-40">
      {open ? (
        <div className="w-[320px] sm:w-[350px] max-w-[calc(100vw-2rem)]">
          <RoomChatPanel
            roomId={roomId}
            user={user}
            title={roomTitle ? `Chat · ${roomTitle}` : 'Tafelchat'}
            onClose={() => setOpen(false)}
          />
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#17201C] hover:bg-[#0F4C35] text-[#FAF6EC] border border-[#E9C982]/60 shadow-xl text-xs font-bold cursor-pointer transition-colors"
        >
          <MessageCircle className="w-4 h-4 text-[#E9C982]" />
          Tafelchat
        </button>
      )}
    </div>
  );
}
