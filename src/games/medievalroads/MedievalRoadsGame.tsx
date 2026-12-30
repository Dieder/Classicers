import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Maximize2,
  RotateCcw,
  Shuffle,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { recordMatchResult } from '../../lib/firestoreService';
import {
  isCarcassonneSoundEnabled,
  playGoldPing,
  playMeeplePlace,
  playScoreChime,
  playTilePlace,
  playTileRotate,
  playVictoryFanfare,
  setCarcassonneSoundEnabled,
} from './audio';
import {
  chooseAiGoldTarget,
  chooseAiMagicAction,
  chooseAiMeepleAction,
  chooseAiTilePlacement,
  cloneState,
  createInitialState,
  getGoldTargetKeys,
  goldValuePerIngot,
  placeCurrentTile,
  placeMagicFigure,
  placeMeeple,
  placeSecondGoldIngot,
  recallAbbot,
  rotateCurrentTile,
  skipMagicPlacement,
  skipMeepleAndScore,
} from './engine';
import { getLegalMeepleTargets } from './topology';
import { getTileDef } from './tiles';
import { CarcassonneBoard, MAX_ZOOM, MIN_ZOOM } from './MedievalRoadsBoard';
import { GoodBadgeSvg, MagicFigureSvg, MeepleFigureSvg } from './TileSvg';
import {
  type AiDifficulty,
  type CarcassonneState,
  EXPANSION_INFO,
  type ExpansionId,
  type ExpansionMode,
  type MagicFigure,
  type MeepleKind,
  type MeepleTarget,
  PLAYER_COLORS,
  RANDOM_EXPANSION_POOL,
} from './types';

interface CarcassonneGameProps {
  user: User;
  initialPlayers?: number;
  onBack: () => void;
}

const RULEBOOK_URL = '/assets/aistudio/Carcassonne-Big-Box-Rulebook_347d36dc.pdf';

type RulesTabId = 'base' | ExpansionId;

const RULES_TABS: { id: RulesTabId; label: string }[] = [
  { id: 'base', label: 'Basisspel' },
  { id: 'river', label: 'De Rivier' },
  { id: 'abbot', label: 'De Abt' },
  { id: 'inns', label: 'Kathedralen' },
  { id: 'traders', label: 'Bouwers' },
  { id: 'gold', label: 'Goudmijnen' },
  { id: 'mage', label: 'Tovenaar & Heks' },
];

export function CarcassonneGame({ user, initialPlayers = 3, onBack }: CarcassonneGameProps) {
  // Pre-game setup state (mandatory expansion selection!)
  const [phaseScreen, setPhaseScreen] = useState<'setup' | 'playing'>('setup');
  const [expansionMode, setExpansionMode] = useState<ExpansionMode>('random_one');
  const [singleExpansionChoice, setSingleExpansionChoice] = useState<'random' | ExpansionId>('random');
  const [playerCount, setPlayerCount] = useState<number>(Math.max(2, Math.min(4, initialPlayers)));
  const [humanCount, setHumanCount] = useState<number>(1);
  const [aiDifficulty, setAiDifficulty] = useState<AiDifficulty>('medium');
  const [useFarmers, setUseFarmers] = useState<boolean>(true);
  const [quickGame, setQuickGame] = useState<boolean>(false);

  // Active match state
  const [state, setState] = useState<CarcassonneState | null>(null);
  const [undoSnapshot, setUndoSnapshot] = useState<CarcassonneState | null>(null);
  const [selectedMeepleKind, setSelectedMeepleKind] = useState<MeepleKind>('normal');
  const [explicitFigurePick, setExplicitFigurePick] = useState<boolean>(false);
  const [selectedMagicFigure, setSelectedMagicFigure] = useState<MagicFigure>('mage');
  const [zoom, setZoom] = useState<number>(0.92);
  const [fitTrigger, setFitTrigger] = useState<number>(0);
  const [soundOn, setSoundOn] = useState<boolean>(isCarcassonneSoundEnabled());
  const [rulesOpen, setRulesOpen] = useState<boolean>(false);
  const [showExpansionBanner, setShowExpansionBanner] = useState<boolean>(false);
  const recordedMatchRef = useRef<boolean>(false);

  const activePlayer = state ? state.players[state.currentPlayerIndex] : null;
  const isHumanTurn = Boolean(state && activePlayer && !activePlayer.isAi && state.phase !== 'game_over');

  const meepleTargets = useMemo(() => {
    if (!state || !isHumanTurn || state.phase !== 'place_meeple' || !state.lastPlacedKey) return [];
    return getLegalMeepleTargets(state, state.lastPlacedKey);
  }, [state, isHumanTurn]);

  const goldTargetKeys = useMemo(() => {
    if (!state || !isHumanTurn || state.phase !== 'place_gold' || !state.lastPlacedKey) return [];
    return getGoldTargetKeys(state, state.lastPlacedKey);
  }, [state, isHumanTurn]);

  // Reset figure selection cleanly whenever entering a new place_meeple turn
  const prevPhaseRef = useRef<string | null>(null);
  const prevPlacedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!state || !activePlayer) return;
    if (
      state.phase === 'place_meeple' &&
      (prevPhaseRef.current !== 'place_meeple' || prevPlacedRef.current !== state.lastPlacedKey)
    ) {
      setExplicitFigurePick(false);
      if (activePlayer.normalMeeples > 0) setSelectedMeepleKind('normal');
      else if (activePlayer.largeMeeple > 0) setSelectedMeepleKind('large');
      else if (activePlayer.abbot > 0) setSelectedMeepleKind('abbot');
      else if (activePlayer.builder > 0) setSelectedMeepleKind('builder');
      else if (activePlayer.pig > 0) setSelectedMeepleKind('pig');
    }
    prevPhaseRef.current = state.phase;
    prevPlacedRef.current = state.lastPlacedKey;
  }, [state, activePlayer]);

  // Trigger audio cues on score updates
  const prevScoreLogLen = useRef<number>(0);
  useEffect(() => {
    if (!state) return;
    if (state.phase === 'game_over' && prevScoreLogLen.current !== state.scoreLog.length) {
      playVictoryFanfare();
    } else if (state.scoreLog.length > 0 && state.scoreLog[0] && prevScoreLogLen.current > 0) {
      const latest = state.scoreLog[0];
      if (latest.turn >= state.turnNumber - 1 && latest.points > 0) {
        if (latest.featureType === 'gold') playGoldPing();
        else playScoreChime(latest.points);
      }
    }
    prevScoreLogLen.current = state.scoreLog.length;
  }, [state]);

  // Record finished match once in Classicers history/stats
  useEffect(() => {
    if (!state || state.phase !== 'game_over' || recordedMatchRef.current) return;
    if (!state.players.some((p) => !p.isAi)) return;
    recordedMatchRef.current = true;
    const human = state.players[0];
    const won = state.winnerIndices.includes(0);
    const draw = won && state.winnerIndices.length > 1;
    const expLabel = state.activeExpansions.map((e) => EXPANSION_INFO[e].name).join(' + ');
    void recordMatchResult({
      user,
      gameType: 'carcassonne',
      mode: humanCount === 1 ? 'ai' : 'solo',
      difficulty: aiDifficulty,
      opponentName: expLabel.slice(0, 60),
      result: draw ? 'draw' : won ? 'win' : 'loss',
      scoreLabel: `${human.score} pnt`,
    }).catch(() => {});
  }, [state, user, humanCount, aiDifficulty]);

  const startMatch = useCallback(
    (overrideMode?: ExpansionMode) => {
      const mode = overrideMode ?? expansionMode;
      const fresh = createInitialState({
        expansionMode: mode,
        chosenExpansion:
          mode === 'random_one' && singleExpansionChoice !== 'random'
            ? singleExpansionChoice
            : undefined,
        playerCount,
        humanCount: Math.min(humanCount, playerCount),
        aiDifficulty,
        useFarmers,
        quickGame,
        playerNames:
          humanCount === 1
            ? [user.displayName?.split(' ')[0] || 'Jij']
            : Array.from({ length: humanCount }, (_, i) => `Speler ${i + 1}`),
      });
      recordedMatchRef.current = false;
      prevScoreLogLen.current = 0;
      setUndoSnapshot(null);
      setSelectedMeepleKind('normal');
      setExplicitFigurePick(false);
      setSelectedMagicFigure('mage');
      setState(fresh);
      setPhaseScreen('playing');
      setFitTrigger((c) => c + 1);
      setShowExpansionBanner(true);
      setTimeout(() => setShowExpansionBanner(false), 3800);
    },
    [
      expansionMode,
      singleExpansionChoice,
      playerCount,
      humanCount,
      aiDifficulty,
      useFarmers,
      quickGame,
      user.displayName,
    ],
  );

  const handleRotateTile = useCallback(() => {
    if (!isHumanTurn || !state || state.phase !== 'place_tile') return;
    playTileRotate();
    setState((prev) => (prev ? rotateCurrentTile(prev, 1) : prev));
  }, [isHumanTurn, state]);

  // Keyboard shortcuts (R = rotate, Space = skip meeple)
  useEffect(() => {
    if (phaseScreen !== 'playing' || !isHumanTurn || !state) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        playTileRotate();
        setState((prev) => (prev ? rotateCurrentTile(prev, 1) : prev));
      } else if (e.key === ' ' && state?.phase === 'place_meeple') {
        e.preventDefault();
        setUndoSnapshot(null);
        setState((prev) => (prev ? skipMeepleAndScore(prev) : prev));
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phaseScreen, isHumanTurn, state?.phase]);

  // Automatic AI turn driver
  useEffect(() => {
    if (phaseScreen !== 'playing' || !state || state.phase === 'game_over') return;
    const cur = state.players[state.currentPlayerIndex];
    if (!cur.isAi) return;

    const timer = setTimeout(() => {
      setState((prev) => {
        if (!prev || prev.phase === 'game_over') return prev;
        const p = prev.players[prev.currentPlayerIndex];
        if (!p.isAi) return prev;

        if (prev.phase === 'place_tile') {
          const move = chooseAiTilePlacement(prev, p.aiDifficulty);
          if (!move) return prev;
          playTilePlace();
          return placeCurrentTile(prev, move.x, move.y, move.rotation);
        }
        if (prev.phase === 'place_gold') {
          const targetKey = chooseAiGoldTarget(prev);
          if (!targetKey) return prev;
          playGoldPing();
          return placeSecondGoldIngot(prev, targetKey);
        }
        if (prev.phase === 'place_magic') {
          const act = chooseAiMagicAction(prev);
          if (!act) return skipMagicPlacement(prev);
          playMeeplePlace();
          return placeMagicFigure(prev, act.figure, act.target);
        }
        if (prev.phase === 'place_meeple') {
          const act = chooseAiMeepleAction(prev, p.aiDifficulty);
          if (act.type === 'place') {
            playMeeplePlace();
            return placeMeeple(prev, act.target, act.kind);
          }
          if (act.type === 'recall_abbot') {
            playScoreChime(6);
            return recallAbbot(prev, act.meepleId);
          }
          return skipMeepleAndScore(prev);
        }
        return prev;
      });
    }, state.phase === 'place_tile' ? 680 : 520);

    return () => clearTimeout(timer);
  }, [phaseScreen, state]);

  function handlePlaceTile(x: number, y: number, rotation?: 0 | 1 | 2 | 3) {
    if (!state || !isHumanTurn || state.phase !== 'place_tile') return;
    setUndoSnapshot(cloneState(state));
    playTilePlace();
    setState((prev) => (prev ? placeCurrentTile(prev, x, y, rotation) : prev));
  }

  function handlePlaceMeepleDirect(target: MeepleTarget, kind: MeepleKind) {
    if (!state || !isHumanTurn || state.phase !== 'place_meeple') return;
    if (!target.allowedKinds.includes(kind)) return;
    setUndoSnapshot(null);
    setExplicitFigurePick(false);
    playMeeplePlace();
    setState((prev) => (prev ? placeMeeple(prev, target, kind) : prev));
  }

  function handleUndoTile() {
    if (!undoSnapshot) return;
    setState(undoSnapshot);
    setUndoSnapshot(null);
    setExplicitFigurePick(false);
  }

  function handlePlayerFigureClick(kind: MeepleKind) {
    if (!isHumanTurn || !state || state.phase !== 'place_meeple') return;
    if (explicitFigurePick && selectedMeepleKind === kind) {
      setExplicitFigurePick(false);
    } else {
      setSelectedMeepleKind(kind);
      setExplicitFigurePick(true);
    }
  }

  function toggleSound() {
    const next = !soundOn;
    setSoundOn(next);
    setCarcassonneSoundEnabled(next);
  }

  // ==================== PRE-GAME SETUP SCREEN ====================
  if (phaseScreen === 'setup' || !state) {
    const chosenSummary =
      expansionMode === 'inns_and_traders'
        ? 'Basisspel + Kathedralen & Herbergen + Koopmannen & Bouwmeesters'
        : singleExpansionChoice === 'random'
          ? 'Basisspel + 1 willekeurige uitbreiding'
          : `Basisspel + ${EXPANSION_INFO[singleExpansionChoice].dutchName}`;

    return (
      <div className="min-h-[100dvh] w-full overflow-y-auto bg-[#221710] text-[#F5EFE2] flex flex-col">
        <div className="max-w-4xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-10 flex-1 flex flex-col gap-7">
          {/* Header */}
          <div className="flex items-center justify-between gap-4 border-b border-[#5B432F]/70 pb-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#35251A] hover:bg-[#463123] text-sm text-[#EDE2CF] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
                Terug
              </button>
              <div className="min-w-0">
                <h1 className="font-display text-2xl sm:text-4xl font-semibold tracking-tight text-[#F8EED8] truncate">
                  Medieval Roads
                </h1>
                <p className="text-xs text-[#CBB89D]">
                  Complete Edition · Basisspel + verplichte uitbreiding
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setRulesOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#6E5138] hover:border-[#D4A75A] text-xs font-medium text-[#EDE2CF] cursor-pointer whitespace-nowrap shrink-0"
            >
              <BookOpen className="w-3.5 h-3.5" />
              Spelregels
            </button>
          </div>

          {/* Step 1: Mandatory Expansion Choice */}
          <section className="space-y-3">
            <div>
              <h2 className="font-display text-xl text-[#F8EED8]">
                1. Kies je uitbreiding (verplicht)
              </h2>
              <p className="text-sm text-[#CBB89D]">
                Het basisspel wordt altijd met minstens één uitbreiding gespeeld. Maak je keuze vooraf.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Mode A: Base + 1 Expansion (Random OR pick any specific one) */}
              <div
                onClick={() => setExpansionMode('random_one')}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setExpansionMode('random_one');
                  }
                }}
                className={`text-left p-5 rounded-xl border-2 transition-all cursor-pointer flex flex-col gap-3 ${
                  expansionMode === 'random_one'
                    ? 'bg-[#3A281A] border-[#E0B15A] shadow-lg'
                    : 'bg-[#2C1E14] border-[#523B2A] hover:border-[#8D6B4A]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-display text-lg font-semibold text-[#F8EED8]">
                    Basisspel + 1 uitbreiding
                  </span>
                  <Shuffle className="w-5 h-5 text-[#E0B15A] shrink-0 mt-0.5" />
                </div>
                <p className="text-xs text-[#D5C3A8] leading-relaxed">
                  Kies <strong>Willekeurig</strong> of selecteer direct welke uitbreiding je wilt spelen:
                </p>

                <div className="grid grid-cols-2 gap-1.5" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    onClick={() => {
                      setExpansionMode('random_one');
                      setSingleExpansionChoice('random');
                    }}
                    className={`col-span-2 inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                      expansionMode === 'random_one' && singleExpansionChoice === 'random'
                        ? 'bg-[#0F4C35] border-[#4ADE80] text-white'
                        : 'bg-[#241810] border-[#563F2D] text-[#E5D4BA] hover:border-[#E0B15A]'
                    }`}
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    Willekeurig (verrassing)
                  </button>
                  {RANDOM_EXPANSION_POOL.map((id) => {
                    const selected = expansionMode === 'random_one' && singleExpansionChoice === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          setExpansionMode('random_one');
                          setSingleExpansionChoice(id);
                        }}
                        className={`px-2 py-1.5 rounded-lg border text-[11px] font-medium text-left truncate transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[#0F4C35] border-[#4ADE80] text-white'
                            : 'bg-[#241810] border-[#563F2D] text-[#D7C6AD] hover:border-[#E0B15A]'
                        }`}
                        title={EXPANSION_INFO[id].shortDesc}
                      >
                        {EXPANSION_INFO[id].dutchName}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Mode B: Base + Inns & Cathedrals + Traders & Builders */}
              <button
                type="button"
                onClick={() => setExpansionMode('inns_and_traders')}
                className={`text-left p-5 rounded-xl border-2 transition-all cursor-pointer flex flex-col justify-start gap-2 ${
                  expansionMode === 'inns_and_traders'
                    ? 'bg-[#3A281A] border-[#E0B15A] shadow-lg'
                    : 'bg-[#2C1E14] border-[#523B2A] hover:border-[#8D6B4A]'
                }`}
              >
                <div className="flex items-start justify-between gap-2 w-full">
                  <span className="font-display text-lg font-semibold text-[#F8EED8]">
                    Basisspel + Kathedralen + Bouwers
                  </span>
                  <span className="text-xs font-semibold text-[#E0B15A] shrink-0 mt-1">
                    Klassieker
                  </span>
                </div>
                <p className="text-xs text-[#D5C3A8] leading-relaxed">
                  Speel direct met de twee bekendste uitbreidingen samen:
                </p>
                <ul className="text-xs text-[#C2A985] space-y-1.5 pt-1">
                  <li>· <strong>Kathedralen & Herbergen</strong> — Grote horige, herbergen (2 pnt/weg), kathedralen (3 pnt/stad)</li>
                  <li>· <strong>Koopmannen & Bouwmeesters</strong> — Handelswaren (+10 pnt), bouwmeester (dubbele beurt), varken (+1 pnt/stad voor boer)</li>
                </ul>
              </button>
            </div>
          </section>

          {/* Step 2: Players & Options */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t border-[#4B3726]">
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-[#EDE2CF] mb-2">
                  Aantal spelers
                </label>
                <div className="flex items-center gap-2">
                  {[2, 3, 4].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => {
                        setPlayerCount(n);
                        if (humanCount > n) setHumanCount(n);
                      }}
                      className={`flex-1 py-2.5 rounded-lg text-sm font-semibold border transition-colors cursor-pointer ${
                        playerCount === n
                          ? 'bg-[#0F4C35] border-[#2E8B63] text-white'
                          : 'bg-[#2C1E14] border-[#523B2A] text-[#D7C6AD] hover:border-[#8D6B4A]'
                      }`}
                    >
                      {n} spelers
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-[#EDE2CF] mb-2">
                  Menselijke spelers (rest = AI bots)
                </label>
                <div className="flex items-center gap-2">
                  {Array.from({ length: playerCount }, (_, idx) => idx + 1).map((h) => (
                    <button
                      key={h}
                      type="button"
                      onClick={() => setHumanCount(h)}
                      className={`flex-1 py-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                        humanCount === h
                          ? 'bg-[#0F4C35] border-[#2E8B63] text-white'
                          : 'bg-[#2C1E14] border-[#523B2A] text-[#D7C6AD] hover:border-[#8D6B4A]'
                      }`}
                    >
                      {h === 1 ? '1 + bots' : h === playerCount ? `${h} lokaal` : `${h} + ${playerCount - h} bot`}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-4">
              {humanCount < playerCount && (
                <div>
                  <label className="block text-sm font-medium text-[#EDE2CF] mb-2">
                    AI niveau
                  </label>
                  <div className="flex items-center gap-2">
                    {(
                      [
                        ['easy', 'Makkelijk'],
                        ['medium', 'Gemiddeld'],
                        ['hard', 'Uitdagend'],
                      ] as const
                    ).map(([diff, label]) => (
                      <button
                        key={diff}
                        type="button"
                        onClick={() => setAiDifficulty(diff)}
                        className={`flex-1 py-2.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                          aiDifficulty === diff
                            ? 'bg-[#0F4C35] border-[#2E8B63] text-white'
                            : 'bg-[#2C1E14] border-[#523B2A] text-[#D7C6AD] hover:border-[#8D6B4A]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-col gap-2.5">
                <label className="flex items-center justify-between gap-3 py-2 px-3 rounded-lg bg-[#2C1E14] border border-[#523B2A] cursor-pointer">
                  <span className="text-sm text-[#EDE2CF]">Boeren (weidescore aan het einde)</span>
                  <input
                    type="checkbox"
                    checked={useFarmers}
                    onChange={(e) => setUseFarmers(e.target.checked)}
                    className="w-4 h-4 accent-[#15803D]"
                  />
                </label>
                <label className="flex items-center justify-between gap-3 py-2 px-3 rounded-lg bg-[#2C1E14] border border-[#523B2A] cursor-pointer">
                  <span className="text-sm text-[#EDE2CF]">Snelspel (36 basis + alle uitbreidingstegels)</span>
                  <input
                    type="checkbox"
                    checked={quickGame}
                    onChange={(e) => setQuickGame(e.target.checked)}
                    className="w-4 h-4 accent-[#15803D]"
                  />
                </label>
              </div>
            </div>
          </section>

          {/* Launch Button */}
          <div className="pt-2 flex flex-wrap items-center justify-between gap-4">
            <p className="text-xs text-[#C2A985]">
              Gekozen: <strong className="text-[#F8EED8]">{chosenSummary}</strong>
            </p>
            <button
              type="button"
              onClick={() => startMatch()}
              className="px-8 py-3.5 rounded-xl bg-[#0F4C35] hover:bg-[#146546] text-white font-display text-lg font-semibold shadow-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              Start Medieval Roads
            </button>
          </div>
        </div>

        {rulesOpen && <RulesModal onClose={() => setRulesOpen(false)} />}
      </div>
    );
  }

  // ==================== ACTIVE MATCH VIEW ====================
  const remainingCount = state.riverDeck.length + state.deck.length + (state.currentTileId ? 1 : 0);
  const currentTileDef = state.currentTileId ? getTileDef(state.currentTileId) : null;
  const activeExpLabel = state.activeExpansions
    .map((e) => EXPANSION_INFO[e].dutchName)
    .join(' + ');
  const myPlacedAbbot =
    activePlayer && isHumanTurn && state.phase === 'place_meeple'
      ? state.meeples.find((m) => m.kind === 'abbot' && m.playerIndex === activePlayer.index)
      : null;

  const availableKinds = new Set<MeepleKind>();
  for (const t of meepleTargets) {
    for (const k of t.allowedKinds) availableKinds.add(k);
  }

  const renderPlayerCard = (p: CarcassonneState['players'][number], compact = false) => {
    const isActive = p.index === state.currentPlayerIndex && state.phase !== 'game_over';
    const palette = PLAYER_COLORS[p.color];
    const canPickFromCard = isActive && isHumanTurn && state.phase === 'place_meeple';

    const figureEntries: { kind: MeepleKind; count: number; label: string }[] = [
      { kind: 'normal', count: p.normalMeeples, label: 'Horige' },
    ];
    if (state.activeExpansions.includes('inns')) {
      figureEntries.push({ kind: 'large', count: p.largeMeeple, label: 'Grote horige (×2)' });
    }
    if (state.activeExpansions.includes('abbot')) {
      figureEntries.push({ kind: 'abbot', count: p.abbot, label: 'Abt' });
    }
    if (state.activeExpansions.includes('traders')) {
      figureEntries.push({ kind: 'builder', count: p.builder, label: 'Bouwmeester' });
      figureEntries.push({ kind: 'pig', count: p.pig, label: 'Varken' });
    }

    return (
      <div
        key={p.index}
        className={`rounded-lg border transition-colors ${compact ? 'min-w-[168px] p-2 shrink-0' : 'p-2.5'} ${
          isActive
            ? 'bg-[#342519] border-[#E0B15A] shadow-md'
            : 'bg-[#2A1D14] border-[#433022]'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className="w-3 h-3 rounded-full shrink-0 border border-white/40"
              style={{ backgroundColor: palette.fill }}
            />
            <span className="text-xs sm:text-sm font-semibold text-[#F8EED8] truncate">
              {p.name}
            </span>
          </div>
          <span className="font-mono text-base sm:text-lg font-bold tabular-nums text-[#FDE68A]">
            {p.score}
          </span>
        </div>

        {/* Player Figure Supply (interactive for active human during meeple phase!) */}
        <div className="mt-2 flex items-center flex-wrap gap-1.5">
          {figureEntries.map(({ kind, count, label }) => {
            const isPlaceable = canPickFromCard && count > 0 && availableKinds.has(kind);
            const isSelected = isPlaceable && explicitFigurePick && selectedMeepleKind === kind;

            if (isPlaceable) {
              return (
                <button
                  key={kind}
                  type="button"
                  onClick={() => handlePlayerFigureClick(kind)}
                  title={`${label} — klik om compatibele vakken op de tegel te markeren`}
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[11px] font-semibold tabular-nums transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-[#0F4C35] border-[#4ADE80] text-white ring-1 ring-[#86EFAC]'
                      : 'bg-[#231810] border-[#75573D] text-[#F8EED8] hover:border-[#E0B15A]'
                  }`}
                >
                  <MeepleFigureSvg
                    color={p.color}
                    kind={kind}
                    size={kind === 'large' ? 18 : 16}
                  />
                  <span>×{count}</span>
                </button>
              );
            }

            return (
              <span
                key={kind}
                title={`${label}: ${count} beschikbaar`}
                className={`inline-flex items-center gap-0.5 px-1 py-0.5 rounded text-[11px] tabular-nums ${
                  count > 0 ? 'text-[#D6C3A5]' : 'text-[#75624D] opacity-50'
                }`}
              >
                <MeepleFigureSvg
                  color={p.color}
                  kind={kind}
                  size={kind === 'large' ? 17 : 15}
                />
                <span>×{count}</span>
              </span>
            );
          })}
        </div>

        {/* Traders Goods row */}
        {state.activeExpansions.includes('traders') && (
          <div className="mt-1.5 flex items-center gap-2 text-[11px] tabular-nums text-[#E4D5BD]">
            <span className="inline-flex items-center gap-0.5" title="Wijn">
              <svg width="14" height="14" viewBox="-9 -9 18 18">
                <GoodBadgeSvg good="wine" x={0} y={0} scale={0.95} />
              </svg>
              {p.goods.wine}
            </span>
            <span className="inline-flex items-center gap-0.5" title="Graan">
              <svg width="14" height="14" viewBox="-9 -9 18 18">
                <GoodBadgeSvg good="grain" x={0} y={0} scale={0.95} />
              </svg>
              {p.goods.grain}
            </span>
            <span className="inline-flex items-center gap-0.5" title="Laken">
              <svg width="14" height="14" viewBox="-9 -9 18 18">
                <GoodBadgeSvg good="cloth" x={0} y={0} scale={0.95} />
              </svg>
              {p.goods.cloth}
            </span>
          </div>
        )}

        {/* Gold Mines row */}
        {state.activeExpansions.includes('gold') && p.goldIngots > 0 && (
          <div className="mt-1 text-[11px] text-[#FDE047] tabular-nums">
            Goud: {p.goldIngots} (×{goldValuePerIngot(p.goldIngots)} pnt/staaf)
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="h-[100dvh] w-full max-w-full overflow-hidden flex flex-col bg-[#1F150E] text-[#F5EFE2]">
      {/* Compact single-row Top Bar */}
      <header className="h-12 px-2.5 sm:px-3 bg-[#1A120C] border-b border-[#4B3624] flex items-center justify-between gap-2 shrink-0 min-w-0">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md bg-[#2E2016] hover:bg-[#3F2C1E] text-xs font-medium text-[#EDE2CF] cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Lobby</span>
          </button>
          <span className="font-display text-base sm:text-lg font-semibold text-[#F8EED8] whitespace-nowrap shrink-0">
            Medieval Roads
          </span>
          <span className="hidden lg:inline text-xs text-[#CBB89D] truncate">
            · {activeExpLabel} ·{' '}
            <span className="tabular-nums font-medium text-[#F5E6C8]">
              {remainingCount} tegels over
            </span>
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(MIN_ZOOM, Number((z - 0.14).toFixed(2))))}
            title="Uitzoomen"
            aria-label="Uitzoomen"
            className="p-1.5 rounded-md hover:bg-[#2E2016] text-[#DDD0BA] cursor-pointer"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="text-[11px] font-mono tabular-nums text-[#CBB89D] w-10 text-center hidden sm:inline">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(MAX_ZOOM, Number((z + 0.14).toFixed(2))))}
            title="Inzoomen"
            aria-label="Inzoomen"
            className="p-1.5 rounded-md hover:bg-[#2E2016] text-[#DDD0BA] cursor-pointer"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setFitTrigger((c) => c + 1)}
            title="Hele bord passend tonen"
            aria-label="Bord passend"
            className="p-1.5 rounded-md hover:bg-[#2E2016] text-[#DDD0BA] cursor-pointer"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={toggleSound}
            title={soundOn ? 'Geluid uit' : 'Geluid aan'}
            className="p-1.5 rounded-md hover:bg-[#2E2016] text-[#DDD0BA] cursor-pointer"
          >
            {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setRulesOpen(true)}
            title="Spelregels & uitbreidingen"
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md hover:bg-[#2E2016] text-[#E0B15A] text-xs font-medium cursor-pointer"
          >
            <BookOpen className="w-4 h-4" />
            <span className="hidden sm:inline">Regels</span>
          </button>
          <button
            type="button"
            onClick={() => setPhaseScreen('setup')}
            className="ml-0.5 px-2.5 py-1.5 rounded-md bg-[#342317] hover:bg-[#493221] text-xs font-medium text-[#EDE2CF] cursor-pointer whitespace-nowrap"
          >
            Nieuw
          </button>
        </div>
      </header>

      {/* Main Responsive Content: Board + Player Section */}
      <div className="flex-1 min-h-0 min-w-0 flex flex-col md:flex-row overflow-hidden relative">
        {/* Interactive Board Viewport */}
        <div className="flex-1 min-w-0 min-h-0 flex flex-col relative overflow-hidden">
          {/* Brief reveal banner for active expansion (positioned safely away from top-left tile card) */}
          {showExpansionBanner && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-lg bg-[#1A120C]/95 border border-[#E0B15A] shadow-xl text-center pointer-events-none max-w-[60%]">
              <p className="text-[11px] text-[#E0B15A] font-medium">
                {state.expansionMode === 'random_one' && singleExpansionChoice === 'random'
                  ? 'Willekeurige uitbreiding getrokken'
                  : 'Actieve uitbreidingen'}
              </p>
              <p className="font-display text-sm sm:text-base text-[#F8EED8] truncate">
                {activeExpLabel}
              </p>
            </div>
          )}

          <CarcassonneBoard
            state={state}
            isHumanTurn={isHumanTurn}
            meepleTargets={meepleTargets}
            selectedMeepleKind={selectedMeepleKind}
            explicitFigurePick={explicitFigurePick}
            selectedMagicFigure={selectedMagicFigure}
            goldTargetKeys={goldTargetKeys}
            zoom={zoom}
            fitTrigger={fitTrigger}
            remainingCount={remainingCount}
            onZoomChange={setZoom}
            onRotateTile={handleRotateTile}
            onPlaceTile={handlePlaceTile}
            onPlaceMeepleDirect={handlePlaceMeepleDirect}
            onRecallAbbot={(id) => {
              setUndoSnapshot(null);
              playScoreChime(6);
              setState((prev) => (prev ? recallAbbot(prev, id) : prev));
            }}
            onPlaceGold={(tk) => {
              playGoldPing();
              setState((prev) => (prev ? placeSecondGoldIngot(prev, tk) : prev));
            }}
            onPlaceMagic={(target) => {
              playMeeplePlace();
              setState((prev) => (prev ? placeMagicFigure(prev, selectedMagicFigure, target) : prev));
            }}
          />

          {/* Slim Bottom Status & Action Bar */}
          <div className="min-h-[54px] py-1.5 px-3 bg-[#1A120C] border-t border-[#4B3624] flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[#F8EED8] truncate">
                {state.phase === 'game_over'
                  ? 'Partij afgelopen'
                  : isHumanTurn
                    ? `${activePlayer?.name} · ${
                        state.phase === 'place_tile'
                          ? state.riverDeck.length > 0 && currentTileDef?.source === 'river'
                            ? '1. Riviertegel plaatsen'
                            : '1. Tegel plaatsen'
                          : state.phase === 'place_gold'
                            ? 'Plaats 2e goudstaaf'
                            : state.phase === 'place_magic'
                              ? 'Plaats Tovenaar of Heks'
                              : '2. Klik op een gebied op de tegel (of sla over)'
                      }`
                    : `${activePlayer?.name} denkt na…`}
              </p>
              <p className="text-[11px] text-[#CBB89D] truncate">
                {state.isBonusTurn ? '★ Dubbele beurt (Bouwmeester)! · ' : ''}
                {state.lastMessage}
              </p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
              {isHumanTurn && state.phase === 'place_magic' && (
                <>
                  <button
                    type="button"
                    onClick={() => setSelectedMagicFigure('mage')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                      selectedMagicFigure === 'mage'
                        ? 'bg-[#581C87] border-[#D8B4FE] text-white'
                        : 'bg-[#2C1E14] border-[#523B2A] text-[#DDD0BA]'
                    }`}
                  >
                    <MagicFigureSvg kind="mage" size={18} />
                    Tovenaar (+1/t)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedMagicFigure('witch')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                      selectedMagicFigure === 'witch'
                        ? 'bg-[#9A3412] border-[#FDBA74] text-white'
                        : 'bg-[#2C1E14] border-[#523B2A] text-[#DDD0BA]'
                    }`}
                  >
                    <MagicFigureSvg kind="witch" size={18} />
                    Heks (÷2)
                  </button>
                </>
              )}

              {isHumanTurn && state.phase === 'place_meeple' && (
                <>
                  {undoSnapshot && (
                    <button
                      type="button"
                      onClick={handleUndoTile}
                      title="Tegel opnieuw plaatsen"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#2E2016] hover:bg-[#412D1F] border border-[#5C4430] text-xs text-[#DDD0BA] cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Terug
                    </button>
                  )}

                  {myPlacedAbbot && (
                    <button
                      type="button"
                      onClick={() => {
                        setUndoSnapshot(null);
                        playScoreChime(6);
                        setState((prev) => (prev ? recallAbbot(prev, myPlacedAbbot.id) : prev));
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-[#713F12] hover:bg-[#854D0E] border border-[#FACC15] text-xs font-semibold text-[#FEF08A] cursor-pointer whitespace-nowrap"
                    >
                      Abt terughalen
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setUndoSnapshot(null);
                      setExplicitFigurePick(false);
                      setState((prev) => (prev ? skipMeepleAndScore(prev) : prev));
                    }}
                    className="px-3.5 py-1.5 rounded-lg bg-[#0F4C35] hover:bg-[#146546] text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                  >
                    Overslaan & scoren
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Mobile/Narrow Player Strip (prevents sidebar from pushing board or players off-screen) */}
        <div className="md:hidden shrink-0 max-h-[124px] bg-[#211710] border-t border-[#4B3624] px-2 py-2 flex items-stretch gap-2 overflow-x-auto overflow-y-hidden">
          {state.players.map((p) => renderPlayerCard(p, true))}
        </div>

        {/* Desktop Right Sidebar: Players & Score Log */}
        <aside className="hidden md:flex w-[236px] lg:w-[272px] bg-[#211710] border-l border-[#4B3624] flex-col shrink-0 overflow-hidden min-h-0">
          <div className="p-3 space-y-2 overflow-y-auto flex-1 min-h-0">
            <div className="flex items-center justify-between gap-2 px-1">
              <h2 className="text-xs font-semibold text-[#CBB89D] tracking-wide">
                Spelers · {state.quickGame ? 'Snelspel' : 'Volledig'}
              </h2>
              <span className="text-[10px] text-[#A89276] truncate">
                {remainingCount} tegels
              </span>
            </div>

            {state.players.map((p) => renderPlayerCard(p, false))}

            {isHumanTurn && state.phase === 'place_meeple' && (
              <p className="text-[11px] text-[#E0B15A] px-1 leading-snug">
                Tip: klik een figuur bij je naam of kies direct op de geplaatste tegel (ook <strong>Boer</strong>).
              </p>
            )}

            {/* Recent Scoring Log */}
            <div className="pt-3 border-t border-[#433022] space-y-1.5">
              <h3 className="text-[11px] font-semibold text-[#CBB89D] px-1">
                Recente scores
              </h3>
              {state.scoreLog.length === 0 ? (
                <p className="text-[11px] text-[#8F7A62] px-1">Nog geen punten gescoord.</p>
              ) : (
                <ul className="space-y-1 max-h-48 overflow-y-auto pr-1">
                  {state.scoreLog.slice(0, 14).map((ev) => {
                    const p = state.players[ev.playerIndex];
                    return (
                      <li
                        key={ev.id}
                        className="text-[11px] flex items-start justify-between gap-2 px-1.5 py-1 rounded bg-[#271C13]"
                      >
                        <span className="text-[#D8C7AE] leading-snug">
                          <span
                            className="inline-block w-2 h-2 rounded-full mr-1.5"
                            style={{ backgroundColor: PLAYER_COLORS[p.color].fill }}
                          />
                          {ev.label}
                        </span>
                        <span className="font-mono font-bold tabular-nums text-[#FDE68A] shrink-0">
                          {ev.featureType === 'gold' ? `+${ev.points}◆` : `+${ev.points}`}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* Comprehensive Tabbed Rules Modal */}
      {rulesOpen && (
        <RulesModal
          activeExpansions={state.activeExpansions}
          onClose={() => setRulesOpen(false)}
        />
      )}

      {/* Final Scoring Breakdown Modal */}
      {state.phase === 'game_over' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl max-h-[90dvh] overflow-y-auto bg-[#251A12] border-2 border-[#E0B15A] rounded-2xl p-6 shadow-2xl space-y-5">
            <div>
              <h2 className="font-display text-3xl font-semibold text-[#F8EED8]">
                Eindstand Medieval Roads
              </h2>
              <p className="text-sm text-[#D6C3A5] mt-1">{state.lastMessage}</p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="border-b border-[#5A422E] text-xs text-[#CBB89D]">
                    <th className="text-left py-2 pr-2 font-medium">Speler</th>
                    <th className="text-right py-2 px-1.5 font-medium">Wegen</th>
                    <th className="text-right py-2 px-1.5 font-medium">Steden</th>
                    <th className="text-right py-2 px-1.5 font-medium">Kloosters</th>
                    {state.activeExpansions.includes('abbot') && (
                      <th className="text-right py-2 px-1.5 font-medium">Tuinen</th>
                    )}
                    {state.useFarmers && (
                      <th className="text-right py-2 px-1.5 font-medium">Weiden</th>
                    )}
                    {state.activeExpansions.includes('traders') && (
                      <th className="text-right py-2 px-1.5 font-medium">Waren</th>
                    )}
                    {state.activeExpansions.includes('gold') && (
                      <th className="text-right py-2 px-1.5 font-medium">Goud</th>
                    )}
                    <th className="text-right py-2 pl-2 font-semibold text-[#FDE68A]">Totaal</th>
                  </tr>
                </thead>
                <tbody>
                  {[...state.players]
                    .sort((a, b) => b.score - a.score)
                    .map((p) => {
                      const isWinner = state.winnerIndices.includes(p.index);
                      return (
                        <tr
                          key={p.index}
                          className={`border-b border-[#3E2C1E] tabular-nums ${
                            isWinner ? 'bg-[#3D2E1A]' : ''
                          }`}
                        >
                          <td className="py-2.5 pr-2 font-semibold text-[#F8EED8] whitespace-nowrap">
                            <span
                              className="inline-block w-3 h-3 rounded-full mr-2 align-middle"
                              style={{ backgroundColor: PLAYER_COLORS[p.color].fill }}
                            />
                            {p.name}
                          </td>
                          <td className="text-right py-2.5 px-1.5">{p.breakdown.roads}</td>
                          <td className="text-right py-2.5 px-1.5">{p.breakdown.cities}</td>
                          <td className="text-right py-2.5 px-1.5">{p.breakdown.monasteries}</td>
                          {state.activeExpansions.includes('abbot') && (
                            <td className="text-right py-2.5 px-1.5">{p.breakdown.gardens}</td>
                          )}
                          {state.useFarmers && (
                            <td className="text-right py-2.5 px-1.5">{p.breakdown.fields}</td>
                          )}
                          {state.activeExpansions.includes('traders') && (
                            <td className="text-right py-2.5 px-1.5">{p.breakdown.goods}</td>
                          )}
                          {state.activeExpansions.includes('gold') && (
                            <td className="text-right py-2.5 px-1.5">{p.breakdown.gold}</td>
                          )}
                          <td className="text-right py-2.5 pl-2 font-mono text-lg font-bold text-[#FDE68A]">
                            {p.score}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setPhaseScreen('setup')}
                className="px-4 py-2.5 rounded-lg border border-[#6E5138] hover:border-[#D4A75A] text-sm font-medium text-[#EDE2CF] cursor-pointer"
              >
                Andere uitbreiding kiezen
              </button>
              <button
                type="button"
                onClick={() => startMatch(state.expansionMode)}
                className="px-5 py-2.5 rounded-lg bg-[#0F4C35] hover:bg-[#146546] text-sm font-semibold text-white cursor-pointer"
              >
                Opnieuw spelen
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function RulesModal({
  activeExpansions,
  onClose,
}: {
  activeExpansions?: ExpansionId[];
  onClose: () => void;
}) {
  const defaultTab: RulesTabId = activeExpansions?.[0] ?? 'base';
  const [tab, setTab] = useState<RulesTabId>(defaultTab);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-5 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[88dvh] flex flex-col bg-[#251A12] border-2 border-[#7A593C] rounded-2xl text-[#EDE2CF] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 pt-5 pb-3 border-b border-[#4B3624] flex items-start justify-between gap-4 shrink-0">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[#F8EED8]">
              Spelregels Medieval Roads
            </h2>
            <p className="text-xs text-[#CBB89D]">
              Volledig overzicht van het basisspel en alle 6 uitbreidingen
            </p>
          </div>
          <a
            href={RULEBOOK_URL}
            download
            className="px-2.5 py-1.5 rounded-lg border border-[#7A593C] hover:border-[#E0B15A] text-xs font-medium text-[#E0B15A] whitespace-nowrap shrink-0"
          >
            Spelregels PDF
          </a>
        </div>

        {/* Scrollable Tabs */}
        <div className="px-5 py-2.5 border-b border-[#4B3624] bg-[#1F150E] flex items-center gap-1.5 overflow-x-auto shrink-0">
          {RULES_TABS.map((t) => {
            const isActive = tab === t.id;
            const isInGame = t.id !== 'base' && activeExpansions?.includes(t.id);
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#0F4C35] text-white border border-[#4ADE80]'
                    : isInGame
                      ? 'bg-[#3A281A] text-[#FDE68A] border border-[#E0B15A]/60 hover:border-[#E0B15A]'
                      : 'bg-[#2A1D14] text-[#CBB89D] border border-[#4B3624] hover:border-[#8D6B4A]'
                }`}
              >
                {t.label}
                {isInGame ? ' •' : ''}
              </button>
            );
          })}
        </div>

        {/* Tab Content */}
        <div className="px-5 py-4 overflow-y-auto flex-1 text-sm text-[#DDD0BA] leading-relaxed space-y-4">
          {tab === 'base' && (
            <>
              <p>
                Elke speler start met <strong>7 horigen</strong>. In elke beurt doorloop je 3 stappen:
              </p>
              <ol className="list-decimal pl-5 space-y-2">
                <li>
                  <strong>Tegel aanleggen:</strong> Leg de getrokken tegel aan een bestaande tegel zodat
                  wegen, steden, weides en rivieren naadloos aansluiten. Klik een gestippeld vak (draai met{' '}
                  <strong>R</strong>).
                </li>
                <li>
                  <strong>Horige plaatsen (optioneel):</strong> Zet maximaal één figuur op een{' '}
                  <em>vrij</em> gebied op de zojuist gelegde tegel: ridder (stad), struikrover (weg),
                  monnik (klooster) of boer (weide).
                </li>
                <li>
                  <strong>Scoren:</strong> Voltooide wegen, steden en kloosters scoren direct. De gebruikte
                  horigen keren terug naar je voorraad.
                </li>
              </ol>

              <div className="overflow-x-auto rounded-lg border border-[#4B3624]">
                <table className="w-full text-xs border-collapse">
                  <thead className="bg-[#1E140D] text-[#E0B15A]">
                    <tr>
                      <th className="text-left p-2">Gebied</th>
                      <th className="text-left p-2">Tijdens het spel (voltooid)</th>
                      <th className="text-left p-2">Eindtelling (onvoltooid)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#3D2C1E]">
                    <tr>
                      <td className="p-2 font-semibold text-[#F8EED8]">Weg</td>
                      <td className="p-2">1 punt per tegel</td>
                      <td className="p-2">1 punt per tegel</td>
                    </tr>
                    <tr>
                      <td className="p-2 font-semibold text-[#F8EED8]">Stad</td>
                      <td className="p-2">2 pnt/tegel + 2 pnt/schild</td>
                      <td className="p-2">1 pnt/tegel + 1 pnt/schild</td>
                    </tr>
                    <tr>
                      <td className="p-2 font-semibold text-[#F8EED8]">Klooster</td>
                      <td className="p-2">9 pnt (klooster + 8 omliggende tegels)</td>
                      <td className="p-2">1 pnt + 1 pnt per aangrenzende tegel</td>
                    </tr>
                    <tr>
                      <td className="p-2 font-semibold text-[#F8EED8]">Weide (Boer)</td>
                      <td className="p-2">Blijft liggen tot het einde</td>
                      <td className="p-2">3 pnt per aangrenzende voltooide stad</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <p className="text-xs text-[#CBB89D]">
                <strong>Meerderheid:</strong> Als meerdere spelers door samenvoeging in hetzelfde gebied
                staan, krijgt alleen de speler(s) met de meeste horigen de volle punten.
              </p>
            </>
          )}

          {tab === 'river' && (
            <>
              <h3 className="font-display text-lg text-[#F8EED8]">De Rivier (12 tegels)</h3>
              <p>
                De Rivier vervangt de normale starttegel. Spelers leggen eerst de bron, dan de 10
                rivierstukken en als laatste het meer aan, voordat het gewone basisspel begint.
              </p>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>Je mag geen <strong>U-bocht</strong> maken: twee keer direct dezelfde kant op draaien is verboden.</li>
                <li>De rivier zelf levert geen punten op, maar splitst weides wel in aparte delen.</li>
                <li>Je mag gewoon horigen plaatsen op wegen, steden, kloosters en weides naast de rivier.</li>
              </ul>
            </>
          )}

          {tab === 'abbot' && (
            <>
              <h3 className="font-display text-lg text-[#F8EED8]">De Abt (extra figuur)</h3>
              <p>Elke speler krijgt <strong>1 Abt</strong> naast de 7 gewone horigen.</p>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  Je mag je Abt plaatsen op een <strong>klooster</strong> of een <strong>tuin</strong>{' '}
                  (sommige tegels hebben een kleine bloementuin). Een gewone monnik mag niet op een tuin.
                </li>
                <li>
                  Een tuin scoort hetzelfde als een klooster: <strong>9 punten</strong> wanneer hij
                  volledig omringd is door 8 tegels.
                </li>
                <li>
                  <strong>Tussentijds terughalen:</strong> In de horigefase mag je (in plaats van een
                  nieuwe figuur plaatsen) je Abt terughalen en direct 1 punt per tegel in het 3×3-blok scoren.
                </li>
              </ul>
            </>
          )}

          {tab === 'inns' && (
            <>
              <h3 className="font-display text-lg text-[#F8EED8]">
                Kathedralen & Herbergen (18 tegels)
              </h3>
              <ul className="list-disc pl-5 space-y-2">
                <li>
                  <strong>Grote horige (1 per speler):</strong> Werkt precies als een gewone horige
                  (ridder, struikrover, monnik of boer), maar telt als <strong>2 horigen</strong> bij
                  het bepalen van de meerderheid.
                </li>
                <li>
                  <strong>Herberg aan het meer (wegen):</strong> Een <em>voltooide</em> weg met minstens
                  één herberg levert <strong>2 pnt/tegel</strong> op. Is de weg aan het einde niet af? Dan
                  is hij <strong>0 punten</strong> waard!
                </li>
                <li>
                  <strong>Kathedraal (steden):</strong> Een <em>voltooide</em> stad met een kathedraal
                  levert <strong>3 pnt/tegel</strong> en <strong>3 pnt/schild</strong> op. Onvoltooid
                  aan het einde? Dan scoort zij <strong>0 punten</strong>!
                </li>
              </ul>
            </>
          )}

          {tab === 'traders' && (
            <>
              <h3 className="font-display text-lg text-[#F8EED8]">
                Koopmannen & Bouwmeesters (24 tegels)
              </h3>
              <ul className="list-disc pl-5 space-y-2">
                <li>
                  <strong>Handelswaren (9 wijn, 6 graan, 5 laken):</strong> Zodra een stad met goederen
                  wordt voltooid, ontvangt de speler die de stad <em>sluit</em> alle fiches in die stad
                  (ook zonder eigen ridder!). Aan het einde krijgt de speler met de meeste fiches van een
                  soort <strong>+10 punten</strong> (gelijke stand = allebei +10).
                </li>
                <li>
                  <strong>Bouwmeester (1 per speler):</strong> Plaats op een stad of weg waar je al een
                  eigen horige hebt. Elke keer dat je daarna een tegel aan datzelfde gebied legt, krijg je
                  eenmalig een <strong>dubbele beurt</strong>!
                </li>
                <li>
                  <strong>Varken (1 per speler):</strong> Plaats in een weide waar je al een eigen boer
                  hebt. Heb je daar de meerderheid aan het einde, dan scoor je{' '}
                  <strong>+1 extra punt per voltooide stad</strong> (dus 4 i.p.v. 3 pnt/stad).
                </li>
              </ul>
            </>
          )}

          {tab === 'gold' && (
            <>
              <h3 className="font-display text-lg text-[#F8EED8]">De Goudmijnen (8 tegels)</h3>
              <ul className="list-disc pl-5 space-y-2">
                <li>
                  Leg je een tegel met een goudsymbool? Plaats dan 1 goudstaaf op die tegel en kies een
                  aangrenzende tegel voor een <strong>2e goudstaaf</strong>.
                </li>
                <li>
                  Zodra een gebied (weg, stad, klooster of tuin) met goudstaven wordt voltooid, krijgt de
                  speler met de meeste punten daar de staven.
                </li>
              </ul>
              <div className="overflow-x-auto rounded-lg border border-[#4B3624]">
                <table className="w-full text-xs border-collapse">
                  <thead className="bg-[#1E140D] text-[#E0B15A]">
                    <tr>
                      <th className="text-left p-2">Aantal staven aan het einde</th>
                      <th className="text-left p-2">Waarde per staaf</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#3D2C1E]">
                    <tr><td className="p-2">1 – 3 staven</td><td className="p-2">1 punt per staaf</td></tr>
                    <tr><td className="p-2">4 – 6 staven</td><td className="p-2">2 punten per staaf</td></tr>
                    <tr><td className="p-2">7 – 9 staven</td><td className="p-2">3 punten per staaf</td></tr>
                    <tr><td className="p-2">10+ staven</td><td className="p-2">4 punten per staaf</td></tr>
                  </tbody>
                </table>
              </div>
            </>
          )}

          {tab === 'mage' && (
            <>
              <h3 className="font-display text-lg text-[#F8EED8]">Tovenaar & Heks (8 tegels)</h3>
              <p>
                Wanneer je een tegel met een toversymbool legt, verplaats je direct de{' '}
                <strong>Tovenaar</strong> of de <strong>Heks</strong> naar een onvoltooide weg of stad.
              </p>
              <ul className="list-disc pl-5 space-y-2">
                <li>
                  <strong>Tovenaar (paars):</strong> Geeft <strong>+1 extra punt per tegel</strong>{' '}
                  wanneer die weg of stad wordt gescoord.
                </li>
                <li>
                  <strong>Heks (oranje):</strong> <strong>Halveert de score</strong> van dat gebied
                  (naar boven afgerond) bij het scoren.
                </li>
                <li>De Tovenaar en de Heks mogen nooit samen in dezelfde stad of op dezelfde weg staan.</li>
              </ul>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[#4B3624] flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-lg bg-[#0F4C35] hover:bg-[#146546] text-sm font-semibold text-white cursor-pointer"
          >
            Sluiten
          </button>
        </div>
      </div>
    </div>
  );
}
