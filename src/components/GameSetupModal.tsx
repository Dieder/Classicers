import { useState } from 'react';
import { Bot, Users, X, Lock, Globe, Shuffle } from 'lucide-react';
import type {
  Difficulty,
  GameCatalogItem,
  PegColor,
  RoomVisibility,
} from '../types/game';
import { CODE_LENGTH, PEG_COLORS, generateRandomSecret } from '../games/mastermind/logic';

interface GameSetupModalProps {
  game: GameCatalogItem | null;
  initialMode?: 'ai' | 'online';
  creatingRoom: boolean;
  onClose: () => void;
  onStartAi: (opts: {
    difficulty: Difficulty;
    mastermindRole: 'codebreaker' | 'codemaker';
    yahtzeePlayers: number;
  }) => void;
  onCreateOnlineRoom: (opts: {
    visibility: RoomVisibility;
    mastermindSecret?: PegColor[];
    yahtzeeMaxPlayers?: number;
  }) => void;
}

export function GameSetupModal({
  game,
  initialMode = 'ai',
  creatingRoom,
  onClose,
  onStartAi,
  onCreateOnlineRoom,
}: GameSetupModalProps) {
  const [mode, setMode] = useState<'ai' | 'online'>(initialMode);
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [mastermindRole, setMastermindRole] = useState<'codebreaker' | 'codemaker'>('codebreaker');
  const [visibility, setVisibility] = useState<RoomVisibility>('invite');
  const [yahtzeePlayers, setYahtzeePlayers] = useState<number>(2);
  const [secretCode, setSecretCode] = useState<PegColor[]>(() => generateRandomSecret());
  const [selectedSlot, setSelectedSlot] = useState(0);

  if (!game) return null;

  const isMastermind = game.id === 'mastermind';
  const isYahtzee = game.id === 'yahtzee';
  const showDifficulty = game.id === 'tictactoe' || game.id === 'chess';

  function handleColorPick(color: PegColor) {
    setSecretCode((prev) => {
      const next = [...prev];
      next[selectedSlot] = color;
      return next;
    });
    setSelectedSlot((prev) => (prev + 1) % CODE_LENGTH);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="setup-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-[#F9F7F2] border border-[#D4CEC1] rounded-2xl overflow-hidden shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative h-36 bg-[#0F4C35]">
          <img
            src={game.image}
            alt={game.title}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover opacity-90"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent" />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close game setup"
            className="absolute top-4 right-4 p-2 rounded-lg bg-black/40 text-white hover:bg-black/60 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="absolute bottom-4 left-6 right-6 text-white">
            <h2 id="setup-modal-title" className="font-display text-2xl font-semibold">
              {game.title}
            </h2>
            <p className="text-xs text-white/80 mt-0.5">
              {game.players} · {game.duration} · {game.subtitle}
            </p>
          </div>
        </div>

        <div className="p-6">
          {/* Mode selector */}
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#E9E4D8] rounded-xl mb-6">
            <button
              type="button"
              onClick={() => setMode('ai')}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'ai'
                  ? 'bg-white text-[#17201C] shadow-sm'
                  : 'text-[#4D5A54] hover:text-[#17201C]'
              }`}
            >
              <Bot className="w-4 h-4" />
              Play vs AI
            </button>
            <button
              type="button"
              onClick={() => setMode('online')}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'online'
                  ? 'bg-white text-[#17201C] shadow-sm'
                  : 'text-[#4D5A54] hover:text-[#17201C]'
              }`}
            >
              <Users className="w-4 h-4" />
              Invite a Friend
            </button>
          </div>

          {mode === 'ai' ? (
            <div className="space-y-5">
              {showDifficulty && (
                <div>
                  <label className="block text-sm font-medium text-[#17201C] mb-2">
                    AI difficulty
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['easy', 'medium', 'hard'] as Difficulty[]).map((level) => (
                      <button
                        key={level}
                        type="button"
                        onClick={() => setDifficulty(level)}
                        className={`py-2.5 px-3 rounded-lg border text-sm font-medium capitalize transition-colors cursor-pointer ${
                          difficulty === level
                            ? 'border-[#0F4C35] bg-[#0F4C35] text-white'
                            : 'border-[#D4CEC1] bg-white text-[#2F3B35] hover:border-[#0F4C35]/50'
                        }`}
                      >
                        {level}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {isMastermind && (
                <div>
                  <label className="block text-sm font-medium text-[#17201C] mb-2">
                    Choose your role
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setMastermindRole('codebreaker')}
                      className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                        mastermindRole === 'codebreaker'
                          ? 'border-[#0F4C35] bg-[#0F4C35] text-white'
                          : 'border-[#D4CEC1] bg-white text-[#17201C] hover:border-[#0F4C35]/50'
                      }`}
                    >
                      <div className="text-sm font-semibold">Codebreaker</div>
                      <div
                        className={`text-xs mt-0.5 ${
                          mastermindRole === 'codebreaker' ? 'text-white/80' : 'text-[#5C6963]'
                        }`}
                      >
                        Guess the AI’s secret code
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMastermindRole('codemaker')}
                      className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                        mastermindRole === 'codemaker'
                          ? 'border-[#0F4C35] bg-[#0F4C35] text-white'
                          : 'border-[#D4CEC1] bg-white text-[#17201C] hover:border-[#0F4C35]/50'
                      }`}
                    >
                      <div className="text-sm font-semibold">Codemaker</div>
                      <div
                        className={`text-xs mt-0.5 ${
                          mastermindRole === 'codemaker' ? 'text-white/80' : 'text-[#5C6963]'
                        }`}
                      >
                        Watch the AI crack your code
                      </div>
                    </button>
                  </div>
                </div>
              )}

              {isYahtzee && (
                <div>
                  <label className="block text-sm font-medium text-[#17201C] mb-2">
                    Total players (you + AI bots)
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {[2, 3, 4, 5].map((count) => (
                      <button
                        key={count}
                        type="button"
                        onClick={() => setYahtzeePlayers(count)}
                        className={`py-2.5 px-3 rounded-lg border text-sm font-medium transition-colors cursor-pointer ${
                          yahtzeePlayers === count
                            ? 'border-[#0F4C35] bg-[#0F4C35] text-white'
                            : 'border-[#D4CEC1] bg-white text-[#2F3B35] hover:border-[#0F4C35]/50'
                        }`}
                      >
                        {count}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <p className="text-sm text-[#4D5A54] leading-relaxed">{game.aiNote}</p>

              <button
                type="button"
                onClick={() => onStartAi({ difficulty, mastermindRole, yahtzeePlayers })}
                className="w-full py-3 px-5 rounded-lg bg-[#0F4C35] text-white text-sm font-semibold hover:bg-[#0B3A28] transition-colors cursor-pointer"
              >
                Start Match vs AI
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              <div>
                <label className="block text-sm font-medium text-[#17201C] mb-2">
                  Table visibility
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setVisibility('invite')}
                    className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                      visibility === 'invite'
                        ? 'border-[#0F4C35] bg-[#0F4C35] text-white'
                        : 'border-[#D4CEC1] bg-white text-[#17201C] hover:border-[#0F4C35]/50'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-sm font-semibold">
                      <Lock className="w-3.5 h-3.5" />
                      Invite link only
                    </div>
                    <div
                      className={`text-xs mt-0.5 ${
                        visibility === 'invite' ? 'text-white/80' : 'text-[#5C6963]'
                      }`}
                    >
                      Share a private link or code
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setVisibility('public')}
                    className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                      visibility === 'public'
                        ? 'border-[#0F4C35] bg-[#0F4C35] text-white'
                        : 'border-[#D4CEC1] bg-white text-[#17201C] hover:border-[#0F4C35]/50'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-sm font-semibold">
                      <Globe className="w-3.5 h-3.5" />
                      Open lobby table
                    </div>
                    <div
                      className={`text-xs mt-0.5 ${
                        visibility === 'public' ? 'text-white/80' : 'text-[#5C6963]'
                      }`}
                    >
                      List under Live Rooms for others
                    </div>
                  </button>
                </div>
              </div>

              {isMastermind && (
                <div className="pt-2 border-t border-[#E6E0D3]">
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-sm font-medium text-[#17201C]">
                      Set your secret code (stored privately)
                    </label>
                    <button
                      type="button"
                      onClick={() => setSecretCode(generateRandomSecret())}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#0F4C35] hover:underline cursor-pointer"
                    >
                      <Shuffle className="w-3.5 h-3.5" />
                      Randomize
                    </button>
                  </div>
                  <div className="flex items-center gap-3 mb-3">
                    {secretCode.map((colorId, idx) => {
                      const peg = PEG_COLORS.find((p) => p.id === colorId)!;
                      const active = selectedSlot === idx;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setSelectedSlot(idx)}
                          style={{
                            backgroundColor: peg.hex,
                            borderColor: active ? '#0F4C35' : peg.border,
                            color: peg.text,
                          }}
                          className={`w-11 h-11 rounded-full border-2 flex items-center justify-center text-sm font-bold transition-transform cursor-pointer ${
                            active ? 'scale-110 ring-2 ring-[#0F4C35]/40' : ''
                          }`}
                          aria-label={`Secret slot ${idx + 1}: ${peg.label}`}
                        >
                          {peg.glyph}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {PEG_COLORS.map((peg) => (
                      <button
                        key={peg.id}
                        type="button"
                        onClick={() => handleColorPick(peg.id)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-[#D4CEC1] hover:border-[#0F4C35] text-xs font-medium text-[#17201C] cursor-pointer"
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-full border"
                          style={{ backgroundColor: peg.hex, borderColor: peg.border }}
                        />
                        {peg.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {isYahtzee && (
                <div>
                  <label className="block text-sm font-medium text-[#17201C] mb-2">
                    Max table size (2–5 players)
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {[2, 3, 4, 5].map((count) => (
                      <button
                        key={count}
                        type="button"
                        onClick={() => setYahtzeePlayers(count)}
                        className={`py-2.5 px-3 rounded-lg border text-sm font-medium transition-colors cursor-pointer ${
                          yahtzeePlayers === count
                            ? 'border-[#0F4C35] bg-[#0F4C35] text-white'
                            : 'border-[#D4CEC1] bg-white text-[#2F3B35] hover:border-[#0F4C35]/50'
                        }`}
                      >
                        {count}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="button"
                disabled={creatingRoom}
                onClick={() =>
                  onCreateOnlineRoom({
                    visibility,
                    mastermindSecret: isMastermind ? secretCode : undefined,
                    yahtzeeMaxPlayers: isYahtzee ? yahtzeePlayers : undefined,
                  })
                }
                className="w-full py-3 px-5 rounded-lg bg-[#0F4C35] text-white text-sm font-semibold hover:bg-[#0B3A28] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {creatingRoom ? 'Creating table...' : 'Create Table & Get Invite Link'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
