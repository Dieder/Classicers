import { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  BookOpen,
  Camera,
  ChevronDown,
  ChevronUp,
  Flag,
  Flame,
  Gauge,
  RotateCcw,
  Trophy,
  Volume2,
  VolumeX,
  Wind,
  Zap,
} from 'lucide-react';
import { recordMatchResult } from '../../lib/firestoreService';
import {
  isHeatSoundMuted,
  playCheckeredFlag,
  playCooldownSound,
  playEngineRev,
  playGearShift,
  playHeatPay,
  playSlipstreamWhoosh,
  playSpinOutSound,
  setHeatSoundMuted,
} from './audio';
import {
  canPlayerSlipstream,
  chooseHumanGear,
  confirmHumanPlayCards,
  createHeatRace,
  getAllowedGears,
  getFinishDistance,
  getLapForPosition,
  getNextCornerAhead,
  getRaceOrder,
  humanCooldownOneHeat,
  humanEndTurn,
  humanFinishReactAndCheckCorners,
  humanToggleDiscardCard,
  humanUseAdrenalineSpeed,
  humanUseBoost,
  humanUseSlipstream,
} from './engine';
import { HeatMinimap } from './HeatMinimap';
import { HeatRulesModal } from './HeatRulesModal';
import { mountHeatCircuitScene, type HeatCameraMode, type HeatSceneController } from './three/HeatCircuitScene';
import { HEAT_TRACK_LIST, HEAT_TRACKS } from './tracks';
import { CAR_LIVERIES, type HeatCard, type HeatGear, type HeatState, type TrackId } from './types';

interface HeatGameProps {
  user: User;
  onBack: () => void;
}

function HeatCardChip({
  card,
  selected,
  disabled,
  onClick,
}: {
  card: HeatCard;
  selected: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  const palette =
    card.kind === 'heat'
      ? 'bg-gradient-to-b from-orange-700 to-red-950 border-orange-400/70 text-orange-100'
      : card.kind === 'stress'
        ? 'bg-gradient-to-b from-indigo-600 to-slate-900 border-indigo-300 text-white'
        : card.kind === 'upgrade'
          ? 'bg-gradient-to-b from-emerald-700 to-slate-900 border-emerald-300 text-emerald-50'
          : 'bg-gradient-to-b from-sky-700 to-slate-900 border-sky-300 text-white';

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`relative w-[52px] sm:w-[60px] h-[72px] sm:h-[82px] rounded-lg border-2 flex flex-col items-center justify-between p-1 transition-transform select-none shrink-0 ${palette} ${
        selected ? '-translate-y-2 ring-2 ring-amber-300 shadow-lg shadow-amber-500/30' : 'shadow'
      } ${disabled ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer hover:-translate-y-1'}`}
    >
      <span className="text-[8px] font-bold uppercase tracking-wider opacity-90">
        {card.kind === 'heat'
          ? 'HEAT'
          : card.kind === 'stress'
            ? 'STRESS'
            : card.kind === 'upgrade'
              ? 'UPG'
              : 'SPD'}
      </span>
      <span className="font-mono text-2xl sm:text-[26px] font-black leading-none">
        {card.kind === 'heat' ? 'H' : card.kind === 'stress' ? '+' : card.value}
      </span>
      <span className="text-[8px] font-semibold opacity-80 leading-none">
        {card.kind === 'heat'
          ? 'Blok'
          : card.kind === 'stress'
            ? 'Flip +'
            : card.kind === 'upgrade'
              ? 'Start'
              : 'Basis'}
      </span>
    </button>
  );
}

export function HeatGame({ user, onBack }: HeatGameProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<HeatSceneController | null>(null);
  const recordedRef = useRef(false);
  const lastFxPlayedRef = useRef(0);

  // Setup preferences
  const [setupTrackId, setSetupTrackId] = useState<TrackId>('usa');
  const [setupLaps, setSetupLaps] = useState<number>(1);
  const [setupLiveryId, setSetupLiveryId] = useState<string>('green');
  const [setupAiCount, setSetupAiCount] = useState<number>(3);
  const [inRace, setInRace] = useState(false);

  const playerName = user.displayName?.split(' ')[0] || 'Coureur';

  const makeInitialPreview = (
    trackId: TrackId,
    laps: number,
    liveryId: string,
    aiCount: number,
  ): HeatState => {
    const s = createHeatRace({
      trackId,
      laps,
      humanName: playerName,
      humanLiveryId: liveryId,
      aiCount,
    });
    return { ...s, phase: 'setup' };
  };

  const [state, setState] = useState<HeatState>(() =>
    makeInitialPreview('usa', 1, 'green', 3),
  );
  const [selectedPlayIds, setSelectedPlayIds] = useState<string[]>([]);
  const [cameraMode, setCameraMode] = useState<HeatCameraMode>('overview');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [muted, setMuted] = useState(isHeatSoundMuted());

  // Mount Three.js scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;
    const ctrl = mountHeatCircuitScene(container, state, 'overview', (nextMode) => {
      setCameraMode(nextMode);
    });
    sceneRef.current = ctrl;
    return () => {
      ctrl.dispose();
      sceneRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Push every state update into the running 3D scene without rebuilding WebGL
  useEffect(() => {
    sceneRef.current?.updateState(state);
    if (state.fxEvent && state.fxEvent.seq !== lastFxPlayedRef.current) {
      lastFxPlayedRef.current = state.fxEvent.seq;
      if (state.fxEvent.kind === 'spinout') playSpinOutSound();
      else if (state.fxEvent.kind === 'cool') playCooldownSound();
      else if (state.fxEvent.kind === 'slipstream') playSlipstreamWhoosh();
      else if (state.fxEvent.kind === 'boost') playEngineRev(6);
      else if (state.fxEvent.kind === 'heat') playHeatPay();
      else if (state.fxEvent.kind === 'finish' && state.fxEvent.playerIndex === 0) playCheckeredFlag();
    }
  }, [state]);

  // Keep setup preview synchronized live when changing circuit / livery / AI count
  useEffect(() => {
    if (inRace) return;
    setState(makeInitialPreview(setupTrackId, setupLaps, setupLiveryId, setupAiCount));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setupTrackId, setupLaps, setupLiveryId, setupAiCount, inRace]);

  // Keyboard shortcut: H to collapse/expand bottom control dock
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'h' || e.key === 'H') {
        if (inRace) setDockCollapsed((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [inRace]);

  // Record finished race result once to Firestore
  useEffect(() => {
    if (state.phase !== 'finished' || recordedRef.current) return;
    recordedRef.current = true;
    const rank = state.players[0].finishRank ?? state.players.length;
    const track = HEAT_TRACKS[state.trackId];
    void recordMatchResult({
      user,
      gameType: 'heat',
      mode: 'ai',
      difficulty: `${setupAiCount} AI`,
      opponentName: `${track.name} (${state.targetLaps}R)`,
      result: rank === 1 ? 'win' : 'loss',
      scoreLabel: `P${rank}/${state.players.length}`,
    }).catch(() => {});
  }, [state, user, setupAiCount]);

  const track = HEAT_TRACKS[state.trackId];
  const finishDist = getFinishDistance(track, state.targetLaps);
  const human = state.players[0];
  const raceOrder = useMemo(() => getRaceOrder(state.players), [state.players]);
  const humanRank = raceOrder.indexOf(0) + 1;
  const currentLap = Math.min(state.targetLaps, getLapForPosition(human.position, track));
  const nextCorner = getNextCornerAhead(human.position, track, finishDist);
  const allowedGears = useMemo(() => getAllowedGears(human), [human]);
  const canSlip = canPlayerSlipstream(human, state.players, finishDist);
  const playableHandCount = human.hand.filter((c) => c.kind !== 'heat').length;
  const heatInHandCount = human.hand.filter((c) => c.kind === 'heat').length;
  const cooldownAvail = human.cooldownRemaining + (human.hasAdrenaline && !human.adrenalineCooldownUsed ? 1 : 0);

  function switchCamera(mode: HeatCameraMode) {
    setCameraMode(mode);
    sceneRef.current?.setCameraMode(mode);
  }

  function handleStartRace() {
    recordedRef.current = false;
    const raceState = createHeatRace({
      trackId: setupTrackId,
      laps: setupLaps,
      humanName: playerName,
      humanLiveryId: setupLiveryId,
      aiCount: setupAiCount,
    });
    setSelectedPlayIds([]);
    setState(raceState);
    setInRace(true);
    setDockCollapsed(false);
    switchCamera('chase');
    playEngineRev(3);
  }

  function handleBackToSetup() {
    recordedRef.current = false;
    setInRace(false);
    setSelectedPlayIds([]);
    switchCamera('overview');
  }

  function handleToggleMute() {
    const next = !muted;
    setMuted(next);
    setHeatSoundMuted(next);
  }

  function handlePickGear(gear: HeatGear) {
    const next = chooseHumanGear(state, gear);
    if (next !== state) {
      playGearShift();
      setSelectedPlayIds([]);
      setState(next);
    }
  }

  function handleTogglePlayCard(card: HeatCard) {
    if (state.phase === 'discard') {
      setState((prev) => humanToggleDiscardCard(prev, card.id));
      return;
    }
    if (state.phase !== 'playCards' || card.kind === 'heat') return;
    setSelectedPlayIds((prev) => {
      if (prev.includes(card.id)) return prev.filter((id) => id !== card.id);
      if (prev.length >= human.gear) return [...prev.slice(1), card.id];
      return [...prev, card.id];
    });
  }

  function handleConfirmPlayCards() {
    const next = confirmHumanPlayCards(state, selectedPlayIds);
    if (next !== state) {
      playEngineRev(next.players[0].totalSpeedThisTurn);
      setSelectedPlayIds([]);
      setState(next);
    }
  }

  function handleImpossibleHand() {
    const next = confirmHumanPlayCards(state, []);
    if (next !== state) {
      playSpinOutSound();
      setSelectedPlayIds([]);
      setState(next);
    }
  }

  const standings = useMemo(
    () => raceOrder.map((idx, rankIdx) => ({ player: state.players[idx], rank: rankIdx + 1 })),
    [raceOrder, state.players],
  );

  const enginePips = Array.from({ length: track.startingHeat }, (_, i) => i < human.engine.length);

  return (
    <div className="relative w-full h-[100dvh] overflow-hidden bg-[#0c1118] text-slate-100 select-none">
      {/* Isolated Full-Bleed WebGL Viewport */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Live Circuit Minimap (top-left below header, collapses with H) */}
      {inRace && !dockCollapsed && (
        <div className="absolute top-[56px] sm:top-[60px] left-2.5 z-20 pointer-events-none">
          <HeatMinimap track={track} players={state.players} />
        </div>
      )}

      {/* Minimal Dark Top Bar (NO backdrop-filter / NO animate-pulse) */}
      <header className="absolute top-0 left-0 right-0 z-20 flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#0b0f17]/90 border-b border-slate-700/80">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold text-white cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Menu</span>
          </button>

          <div className="flex items-center gap-2 min-w-0 pl-1">
            <Flag className="w-4 h-4 text-orange-400 shrink-0" />
            <div className="min-w-0 leading-tight">
              <div className="text-xs sm:text-sm font-bold text-white truncate">
                {track.name}
                {inRace && (
                  <span className="ml-2 text-amber-300 font-mono">
                    R{currentLap}/{state.targetLaps} · P{humanRank}/{state.players.length}
                  </span>
                )}
              </div>
              {inRace && (
                <div className="text-[10px] text-slate-300 truncate">
                  Ronde {state.round} · {nextCorner ? `Bocht "${nextCorner.corner.name}" over ${nextCorner.distance} vak · Limiet ${nextCorner.corner.speedLimit}` : 'Eindsprint richting finish!'}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Camera switcher */}
          <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-900 border border-slate-700">
            {(
              [
                ['chase', 'Volg'],
                ['overview', 'Overzicht'],
                ['free', 'Vrij'],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => switchCamera(mode)}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                  cameraMode === mode ? 'bg-orange-600 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                {mode === 'chase' && <Camera className="w-3 h-3 hidden sm:inline" />}
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setRulesOpen(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-amber-400/40 text-xs font-semibold text-amber-200 cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Spelregels</span>
          </button>

          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={muted ? 'Geluid aan' : 'Geluid uit'}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          {inRace && (
            <button
              type="button"
              onClick={handleBackToSetup}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold text-slate-100 cursor-pointer"
              title="Nieuwe race"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Nieuwe race</span>
            </button>
          )}
        </div>
      </header>

      {/* Pre-Race Setup Overlay over Live 3D Circuit */}
      {!inRace && (
        <div className="absolute inset-x-0 bottom-4 sm:bottom-6 z-20 flex justify-center px-3 pointer-events-none">
          <div className="pointer-events-auto w-full max-w-2xl bg-[#0e141f]/94 border border-slate-600 rounded-2xl p-4 sm:p-5 shadow-2xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h1 className="font-display text-xl sm:text-2xl font-bold text-white leading-tight">
                  HEAT: Pedal to the Metal
                </h1>
                <p className="text-xs text-slate-300">
                  Kies je circuit, rondes en 3D Pole Position auto — de baan staat live op de achtergrond.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRulesOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-xs font-semibold text-amber-200 cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" />
                Spelregels & voorbeelden
              </button>
            </div>

            {/* Track Picker */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {HEAT_TRACK_LIST.map((tr) => {
                const active = setupTrackId === tr.id;
                return (
                  <button
                    key={tr.id}
                    type="button"
                    onClick={() => setSetupTrackId(tr.id)}
                    className={`text-left rounded-xl p-2.5 border transition-colors cursor-pointer ${
                      active
                        ? 'bg-orange-600/25 border-orange-400 text-white'
                        : 'bg-slate-900/90 border-slate-700 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <div className="text-xs font-bold leading-tight">{tr.name}</div>
                    <div className="text-[10px] text-slate-300 mt-0.5">
                      {tr.corners.length} bochten · {tr.spaces} vak
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              {/* Laps */}
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  Aantal rondes
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {[1, 2, 3].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setSetupLaps(n)}
                      className={`py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                        setupLaps === n
                          ? 'bg-orange-600 border-orange-400 text-white'
                          : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      {n}R
                    </button>
                  ))}
                </div>
              </div>

              {/* AI Opponents */}
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  AI-tegenstanders
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {[3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setSetupAiCount(n)}
                      className={`py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                        setupAiCount === n
                          ? 'bg-orange-600 border-orange-400 text-white'
                          : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      {n} AI
                    </button>
                  ))}
                </div>
              </div>

              {/* Car Livery */}
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  Jouw auto (#{CAR_LIVERIES.find((l) => l.id === setupLiveryId)?.number ?? 3})
                </div>
                <div className="flex items-center gap-1.5">
                  {CAR_LIVERIES.map((liv) => (
                    <button
                      key={liv.id}
                      type="button"
                      onClick={() => setSetupLiveryId(liv.id)}
                      title={`${liv.name} (#${liv.number})`}
                      className={`w-7 h-7 rounded-full border-2 flex items-center justify-center text-[10px] font-black cursor-pointer ${
                        setupLiveryId === liv.id
                          ? 'border-amber-300 scale-110 shadow'
                          : 'border-slate-600 opacity-80 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: liv.bodyHex, color: liv.stripeHex === '#111827' ? '#111827' : '#ffffff' }}
                    >
                      {liv.number}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleStartRace}
              className="w-full py-2.5 px-5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold text-sm tracking-wide flex items-center justify-center gap-2 shadow-lg cursor-pointer"
            >
              <Flag className="w-4 h-4" />
              Start 3D Race ({HEAT_TRACKS[setupTrackId].name} · {setupLaps} {setupLaps === 1 ? 'ronde' : 'rondes'})
            </button>
          </div>
        </div>
      )}

      {/* Sleek Collapsible Bottom Control Dock during active race (NO backdrop-blur) */}
      {inRace && state.phase !== 'finished' && (
        <div className="absolute inset-x-0 bottom-0 z-20 flex flex-col items-center pointer-events-none px-2 pb-2">
          <div className="pointer-events-auto w-full max-w-5xl bg-[#0b1019]/94 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden">
            {/* Dock Header / Collapse Bar */}
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-slate-900 border-b border-slate-700/80">
              <div className="flex flex-wrap items-center gap-3 min-w-0 text-xs">
                {/* Gear */}
                <span className="inline-flex items-center gap-1 font-mono font-bold text-amber-300">
                  <Gauge className="w-3.5 h-3.5" />
                  V{human.gear}
                </span>
                {/* Engine Heat pips */}
                <span className="inline-flex items-center gap-1" title="Heat kaarten over in motor">
                  <Flame className="w-3.5 h-3.5 text-orange-400" />
                  <span className="flex items-center gap-0.5">
                    {enginePips.map((filled, idx) => (
                      <span
                        key={idx}
                        className={`w-2.5 h-3 rounded-sm border ${
                          filled ? 'bg-orange-500 border-amber-300' : 'bg-slate-800 border-slate-600'
                        }`}
                      />
                    ))}
                  </span>
                  <span className="font-mono text-[11px] text-orange-200">{human.engine.length}/{track.startingHeat}</span>
                </span>
                {/* Standings mini-strip */}
                <span className="hidden md:inline-flex items-center gap-1.5 pl-2 border-l border-slate-700 text-[11px]">
                  {standings.slice(0, 4).map(({ player, rank }) => (
                    <span
                      key={player.index}
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded ${
                        player.isHuman ? 'bg-amber-400/20 text-amber-200 font-bold' : 'text-slate-300'
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: player.livery.bodyHex }}
                      />
                      P{rank} {player.name.split(' ')[0]}
                    </span>
                  ))}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setDockCollapsed((v) => !v)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[11px] font-semibold text-slate-200 cursor-pointer shrink-0"
              >
                {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                {dockCollapsed ? 'Toon paneel (H)' : 'Verberg (H)'}
              </button>
            </div>

            {!dockCollapsed && (
              <div className="p-3 space-y-2.5">
                {/* Status + Latest Log */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="font-semibold text-amber-200">{state.message}</div>
                  {state.log[0] && (
                    <div className="text-[11px] text-slate-300 truncate max-w-[340px]">
                      {state.log[0]}
                    </div>
                  )}
                </div>

                {/* Phase Controls */}
                {state.phase === 'gear' && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
                      Stap 1 · Versnelling:
                    </span>
                    {([1, 2, 3, 4] as HeatGear[]).map((g) => {
                      const opt = allowedGears.find((a) => a.gear === g);
                      const disabled = !opt;
                      return (
                        <button
                          key={g}
                          type="button"
                          disabled={disabled}
                          onClick={() => handlePickGear(g)}
                          className={`px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors ${
                            disabled
                              ? 'bg-slate-900 border-slate-800 text-slate-600 cursor-not-allowed'
                              : opt.heatCost > 0
                                ? 'bg-orange-900/70 hover:bg-orange-800 border-orange-400 text-orange-100 cursor-pointer'
                                : 'bg-emerald-900/70 hover:bg-emerald-800 border-emerald-400 text-emerald-100 cursor-pointer'
                          }`}
                        >
                          <span className="font-mono text-sm">V{g}</span>
                          <span className="text-[10px] opacity-90">
                            {disabled ? 'n.v.t.' : opt.heatCost > 0 ? '−1 Heat' : g === human.gear ? 'blijf' : 'gratis'}
                          </span>
                        </button>
                      );
                    })}
                    <span className="text-[11px] text-slate-400 ml-auto">
                      Speelbare kaarten: <strong className="text-white">{playableHandCount}</strong>
                    </span>
                  </div>
                )}

                {state.phase === 'playCards' && (
                  <div className="flex flex-wrap items-center gap-2">
                    {playableHandCount < human.gear ? (
                      <button
                        type="button"
                        onClick={handleImpossibleHand}
                        className="px-4 py-2 rounded-xl bg-red-700 hover:bg-red-600 border border-red-400 text-white text-xs font-bold cursor-pointer"
                      >
                        Onmogelijke hand (blijf staan · reset naar V1)
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={selectedPlayIds.length !== human.gear}
                        onClick={handleConfirmPlayCards}
                        className={`px-4 py-2 rounded-xl text-xs font-bold border ${
                          selectedPlayIds.length === human.gear
                            ? 'bg-orange-600 hover:bg-orange-500 border-amber-300 text-white cursor-pointer'
                            : 'bg-slate-800 border-slate-700 text-slate-400 cursor-not-allowed'
                        }`}
                      >
                        Speel {selectedPlayIds.length}/{human.gear} {human.gear === 1 ? 'kaart' : 'kaarten'}
                      </button>
                    )}
                    <span className="text-[11px] text-slate-300">
                      Kies {human.gear} kaarten uit je hand (Heat-kaarten kunnen niet gespeeld worden).
                    </span>
                  </div>
                )}

                {state.phase === 'react' && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-600 font-mono text-xs font-bold text-white">
                      Snelheid: {human.totalSpeedThisTurn}
                    </span>

                    <button
                      type="button"
                      disabled={cooldownAvail <= 0 || heatInHandCount <= 0}
                      onClick={() => setState((prev) => humanCooldownOneHeat(prev))}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border text-xs font-semibold ${
                        cooldownAvail > 0 && heatInHandCount > 0
                          ? 'bg-sky-700 hover:bg-sky-600 border-sky-300 text-white cursor-pointer'
                          : 'bg-slate-900 border-slate-800 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      <Wind className="w-3.5 h-3.5" />
                      Afkoelen ({cooldownAvail})
                    </button>

                    {human.hasAdrenaline && (
                      <button
                        type="button"
                        disabled={human.adrenalineSpeedUsed}
                        onClick={() => setState((prev) => humanUseAdrenalineSpeed(prev))}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border text-xs font-semibold ${
                          !human.adrenalineSpeedUsed
                            ? 'bg-emerald-700 hover:bg-emerald-600 border-emerald-300 text-white cursor-pointer'
                            : 'bg-slate-900 border-slate-800 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        <Zap className="w-3.5 h-3.5" />
                        Adrenaline (+1)
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={human.boostUsedThisTurn || human.engine.length === 0}
                      onClick={() => setState((prev) => humanUseBoost(prev))}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border text-xs font-semibold ${
                        !human.boostUsedThisTurn && human.engine.length > 0
                          ? 'bg-orange-700 hover:bg-orange-600 border-amber-300 text-white cursor-pointer'
                          : 'bg-slate-900 border-slate-800 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      <Flame className="w-3.5 h-3.5" />
                      Boost (−1 Heat)
                    </button>

                    <button
                      type="button"
                      disabled={!canSlip}
                      onClick={() => setState((prev) => humanUseSlipstream(prev))}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border text-xs font-semibold ${
                        canSlip
                          ? 'bg-cyan-700 hover:bg-cyan-600 border-cyan-300 text-white cursor-pointer'
                          : 'bg-slate-900 border-slate-800 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      Slipstream (+2 vak)
                    </button>

                    <button
                      type="button"
                      onClick={() => setState((prev) => humanFinishReactAndCheckCorners(prev))}
                      className="ml-auto px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black cursor-pointer"
                    >
                      Bochtcontrole & verder
                    </button>
                  </div>
                )}

                {state.phase === 'discard' && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-slate-300">
                      Optioneel: selecteer snelheids- of upgradekaarten om af te leggen ({state.selectedCardIds.length} gekozen).
                    </span>
                    <button
                      type="button"
                      onClick={() => setState((prev) => humanEndTurn(prev))}
                      className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                    >
                      Ronde afronden (trek tot 7)
                    </button>
                  </div>
                )}

                {/* Player Hand */}
                <div className="flex items-end gap-1.5 sm:gap-2 overflow-x-auto pt-2 pb-1">
                  {human.hand.map((card) => {
                    const isSelected =
                      state.phase === 'playCards'
                        ? selectedPlayIds.includes(card.id)
                        : state.phase === 'discard'
                          ? state.selectedCardIds.includes(card.id)
                          : false;
                    const disabled =
                      (state.phase === 'playCards' && card.kind === 'heat') ||
                      (state.phase === 'discard' && (card.kind === 'heat' || card.kind === 'stress')) ||
                      (state.phase !== 'playCards' && state.phase !== 'discard');

                    return (
                      <HeatCardChip
                        key={card.id}
                        card={card}
                        selected={isSelected}
                        disabled={disabled}
                        onClick={() => handleTogglePlayCard(card)}
                      />
                    );
                  })}
                  <div className="ml-auto pl-3 flex flex-col items-end justify-center text-[10px] text-slate-400 font-mono shrink-0">
                    <span>Stapel: {human.deck.length}</span>
                    <span>Afleg: {human.discard.length}</span>
                    <span>Hand: {human.hand.length}/7</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Podium Finish Overlay (Eregalerij) */}
      {inRace && state.phase === 'finished' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md bg-[#0f172a] border-2 border-amber-400/70 rounded-2xl p-6 shadow-2xl space-y-5">
            <div className="text-center space-y-1">
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-amber-400 text-slate-950 mx-auto">
                <Trophy className="w-6 h-6" />
              </div>
              <h2 className="font-display text-2xl font-bold text-white">Eregalerij — Finish!</h2>
              <p className="text-xs text-slate-300">
                {track.name} · {state.targetLaps} {state.targetLaps === 1 ? 'ronde' : 'rondes'} · {state.round} beurten
              </p>
            </div>

            <div className="space-y-2">
              {standings.map(({ player, rank }) => (
                <div
                  key={player.index}
                  className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border ${
                    player.isHuman
                      ? 'bg-amber-500/20 border-amber-400 text-white'
                      : 'bg-slate-800/80 border-slate-700 text-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono text-sm font-black text-amber-300 w-6">#{rank}</span>
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-white/60 shrink-0"
                      style={{ backgroundColor: player.livery.bodyHex }}
                    />
                    <span className="text-sm font-semibold truncate">{player.name}</span>
                  </div>
                  <span className="font-mono text-xs text-slate-300 shrink-0">
                    Ronde {player.finishRound ?? state.round}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleStartRace}
                className="flex-1 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-sm font-bold cursor-pointer"
              >
                Opnieuw racen
              </button>
              <button
                type="button"
                onClick={handleBackToSetup}
                className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 text-sm font-semibold cursor-pointer"
              >
                Ander circuit
              </button>
            </div>
          </div>
        </div>
      )}

      <HeatRulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </div>
  );
}
