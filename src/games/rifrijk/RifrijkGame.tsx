import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Bot,
  Compass,
  Fish,
  Layers,
  RefreshCw,
  RotateCcw,
  Shield,
  Sparkles,
  Trophy,
  User as UserIcon,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { recordMatchResult } from '../../lib/firestoreService';
import {
  isRifrijkSoundEnabled,
  playCoralPlace,
  playFishAttract,
  playHazardAlert,
  playRepair,
  playShield,
  playTilePlace,
  playVictory,
  setRifrijkSoundEnabled,
} from './audio';
import {
  CORAL_COLORS,
  CORAL_META,
  FISH_META,
  HAZARD_META,
  MAX_ACTION_HAND,
  MAX_CORAL_PER_TILE,
  MAX_DISCOVERED_TILES_PER_PLAYER,
  MAX_FISH_HAND,
  PLAYER_COLORS,
  PLAYER_COLOR_META,
  RACE_END_FISH_COUNT,
  TILE_META,
  getAutoDiscardCount,
} from './constants';
import {
  applyMove,
  canPlaceFishOnTile,
  canPlayActionCard,
  computeFinalScores,
  createInitialState,
  getActivePlayer,
  getMoveHazardTargets,
  getPlayerFishCount,
  isTileVisnetBlocked,
  resolvePrompt,
  runOneAiStep,
} from './engine';
import { getValidExploreCoords } from './hex';
import { HexBoard } from './HexBoard';
import { ActionCardView, FishCardView, HazardCardView } from './RifrijkCards';
import { RifrijkRulesModal } from './RifrijkRulesModal';
import { ScoreTrack } from './ScoreTrack';
import { CoralToken, DamageToken, TileThumb, TurtleMarker } from './TokenIcons';
import type {
  ActionMode,
  AiDifficulty,
  BoardTile,
  CoralColor,
  FishCard,
  PlayerSetup,
  RifrijkState,
} from './types';

interface RifrijkGameProps {
  user: User;
  initialPlayers?: number;
  onBack: () => void;
}

interface SeatDraft {
  name: string;
  isAi: boolean;
  aiDifficulty: AiDifficulty;
}

export function RifrijkGame({ user, initialPlayers = 3, onBack }: RifrijkGameProps) {
  const [playerCount, setPlayerCount] = useState<number>(Math.min(4, Math.max(2, initialPlayers)));
  const [seats, setSeats] = useState<SeatDraft[]>([
    { name: user.displayName?.split(' ')[0] || 'Speler 1', isAi: false, aiDifficulty: 'medium' },
    { name: 'Marlin (AI)', isAi: true, aiDifficulty: 'medium' },
    { name: 'Nemo (AI)', isAi: true, aiDifficulty: 'medium' },
    { name: 'Dory (AI)', isAi: true, aiDifficulty: 'medium' },
  ]);

  const [state, setState] = useState<RifrijkState | null>(null);
  const [soundOn, setSoundOn] = useState(isRifrijkSoundEnabled());
  const [rulesOpen, setRulesOpen] = useState(false);
  const [showScoreTrack, setShowScoreTrack] = useState(false);
  const [sideTab, setSideTab] = useState<'market' | 'player' | 'log'>('market');
  const [toast, setToast] = useState<string | null>(null);

  // Interactive action state
  const [mode, setMode] = useState<ActionMode>('idle');
  const [exploreSource, setExploreSource] = useState<'open' | 'deck' | null>(null);
  const [exploreTileId, setExploreTileId] = useState<string | undefined>(undefined);
  const [collectPicked, setCollectPicked] = useState<CoralColor[]>([]);
  const [buildColor, setBuildColor] = useState<CoralColor | null>(null);
  const [buildPlacements, setBuildPlacements] = useState<{ color: CoralColor; tileKey: string }[]>([]);
  const [attractSelection, setAttractSelection] = useState<{ source: 'market' | 'hand'; fish: FishCard } | null>(null);
  const [selectedActionCardId, setSelectedActionCardId] = useState<string | null>(null);
  const [rifherstelPicked, setRifherstelPicked] = useState<string[]>([]);
  const [stromingHazardId, setStromingHazardId] = useState<string | null>(null);
  const [tradeGive, setTradeGive] = useState<CoralColor | null>(null);
  const [stromingBonusColor, setStromingBonusColor] = useState<CoralColor | null>(null);

  const recordedRef = useRef(false);

  const resetUiSelection = useCallback(() => {
    setMode('idle');
    setExploreSource(null);
    setExploreTileId(undefined);
    setCollectPicked([]);
    setBuildColor(null);
    setBuildPlacements([]);
    setAttractSelection(null);
    setSelectedActionCardId(null);
    setRifherstelPicked([]);
    setStromingHazardId(null);
    setTradeGive(null);
    setStromingBonusColor(null);
  }, []);

  const flashToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const startNewGame = useCallback(() => {
    const setup: PlayerSetup[] = Array.from({ length: playerCount }, (_, i) => ({
      id: `p${i + 1}`,
      name: seats[i].name.trim() || `Speler ${i + 1}`,
      color: PLAYER_COLORS[i],
      isAi: seats[i].isAi,
      aiDifficulty: seats[i].aiDifficulty,
    }));
    recordedRef.current = false;
    resetUiSelection();
    setState(createInitialState(setup, Date.now()));
  }, [playerCount, seats, resetUiSelection]);

  // Automatic AI turns with readable pacing
  useEffect(() => {
    if (!state || state.phase !== 'playing') return;
    const promptOwner = state.pendingPrompt
      ? state.players.find((p) => p.id === state.pendingPrompt!.playerId)
      : null;
    const active = getActivePlayer(state);
    const shouldAiAct = promptOwner ? promptOwner.isAi : active.isAi;
    if (!shouldAiAct) return;

    const timer = window.setTimeout(() => {
      setState((prev) => {
        if (!prev || prev.phase !== 'playing') return prev;
        const pOwner = prev.pendingPrompt
          ? prev.players.find((p) => p.id === prev.pendingPrompt!.playerId)
          : null;
        const act = getActivePlayer(prev);
        if (!(pOwner ? pOwner.isAi : act.isAi)) return prev;
        const next = runOneAiStep(prev);
        if (next.phase === 'finished') playVictory();
        return next;
      });
    }, 520);
    return () => window.clearTimeout(timer);
  }, [state]);

  // Record finished match once for signed-in user
  useEffect(() => {
    if (!state || state.phase !== 'finished' || !state.finalScores || recordedRef.current) return;
    recordedRef.current = true;
    playVictory();
    const myScore = state.finalScores[0]?.playerId === 'p1'
      ? state.finalScores[0]
      : state.finalScores.find((s) => s.playerId === 'p1');
    if (!myScore) return;
    const isWin = myScore.isWinner;
    const isDraw = isWin && state.winnerIds.length > 1;
    void recordMatchResult({
      user,
      gameType: 'rifrijk',
      mode: state.players.some((p) => p.isAi) ? 'ai' : 'solo',
      difficulty: 'medium',
      opponentName: state.players.slice(1).map((p) => p.name).join(', ') || 'AI',
      result: isDraw ? 'draw' : isWin ? 'win' : 'loss',
      scoreLabel: `${myScore.total} pt`,
      rifrijkScore: myScore.total,
    }).catch(() => {});
  }, [state, user]);

  const liveScores = useMemo(() => {
    if (!state) return [];
    return state.finalScores ?? computeFinalScores(state);
  }, [state]);

  // Derived interactive highlights for HexBoard
  const activePlayer = state ? getActivePlayer(state) : null;
  const isHumanTurn = Boolean(
    state &&
      state.phase === 'playing' &&
      !state.pendingPrompt &&
      activePlayer &&
      !activePlayer.isAi,
  );
  const activePrompt = state?.pendingPrompt ?? null;
  const isHumanPrompt = Boolean(
    state &&
      activePrompt &&
      !state.players.find((p) => p.id === activePrompt.playerId)?.isAi,
  );

  const selectedActionCard = useMemo(() => {
    if (!activePlayer || !selectedActionCardId) return null;
    return activePlayer.handActions.find((a) => a.id === selectedActionCardId) ?? null;
  }, [activePlayer, selectedActionCardId]);

  const exploreCoords = useMemo(() => {
    if (!state || !activePlayer || !isHumanTurn || mode !== 'verkennen_pick_coord') return [];
    if (activePlayer.discoveredCount >= MAX_DISCOVERED_TILES_PER_PLAYER) return [];
    return getValidExploreCoords(state.tiles, activePlayer.id);
  }, [state, activePlayer, isHumanTurn, mode]);

  const { highlightedTileKeys, highlightedCoralIds, highlightedHazardIds, highlightColor } = useMemo(() => {
    const tKeys = new Set<string>();
    const cIds = new Set<string>();
    const hIds = new Set<string>();
    let color: 'emerald' | 'amber' | 'cyan' | 'rose' | 'violet' = 'emerald';
    if (!state || !activePlayer) {
      return { highlightedTileKeys: tKeys, highlightedCoralIds: cIds, highlightedHazardIds: hIds, highlightColor: color };
    }

    // Pending prompts take priority
    if (isHumanPrompt && activePrompt) {
      if (activePrompt.kind === 'mureen_cave') {
        color = 'amber';
        activePrompt.caveTileKeys.forEach((k) => tKeys.add(k));
      } else if (activePrompt.kind === 'visnet_target') {
        color = 'rose';
        activePrompt.candidateTileKeys.forEach((k) => tKeys.add(k));
      } else if (activePrompt.kind === 'visnet_damage') {
        color = 'rose';
        const tile = state.tiles[activePrompt.tileKey];
        tile?.corals.forEach((c) => {
          if (!c.damaged) cIds.add(c.id);
        });
      } else if (activePrompt.kind === 'stromingsroute_bonus' && stromingBonusColor) {
        color = 'cyan';
        Object.values(state.tiles).forEach((t) => {
          if (t.ownerId === activePlayer.id && !isTileVisnetBlocked(state, t.key) && t.corals.length < MAX_CORAL_PER_TILE) {
            tKeys.add(t.key);
          }
        });
      }
      return { highlightedTileKeys: tKeys, highlightedCoralIds: cIds, highlightedHazardIds: hIds, highlightColor: color };
    }

    if (!isHumanTurn) {
      return { highlightedTileKeys: tKeys, highlightedCoralIds: cIds, highlightedHazardIds: hIds, highlightColor: color };
    }

    if (mode === 'bouwen' && buildColor) {
      color = 'cyan';
      Object.values(state.tiles).forEach((t) => {
        if (t.ownerId !== activePlayer.id || isTileVisnetBlocked(state, t.key)) return;
        const already = buildPlacements.filter((bp) => bp.tileKey === t.key).length;
        if (t.corals.length + already < MAX_CORAL_PER_TILE) tKeys.add(t.key);
      });
    } else if (mode === 'vis_aantrekken' && attractSelection) {
      color = 'emerald';
      Object.values(state.tiles).forEach((t) => {
        if (canPlaceFishOnTile(state, activePlayer.id, attractSelection.fish, t.key).ok) {
          tKeys.add(t.key);
        }
      });
    } else if (mode === 'gevaar_bestrijden') {
      color = 'amber';
      state.activeHazards.forEach((h) => hIds.add(h.cardId));
    } else if (mode === 'koraal_herstellen') {
      color = 'emerald';
      Object.values(state.tiles).forEach((t) => {
        if (t.ownerId !== activePlayer.id || isTileVisnetBlocked(state, t.key)) return;
        t.corals.forEach((c) => {
          if (c.damaged) cIds.add(c.id);
        });
      });
    } else if (mode === 'actiekaart_spelen' && selectedActionCard) {
      if (selectedActionCard.type === 'beschermde_zone') {
        color = 'cyan';
        Object.values(state.tiles).forEach((t) => {
          if (t.ownerId === activePlayer.id) tKeys.add(t.key);
        });
      } else if (selectedActionCard.type === 'rifherstel') {
        color = 'emerald';
        Object.values(state.tiles).forEach((t) => {
          if (t.ownerId !== activePlayer.id || isTileVisnetBlocked(state, t.key)) return;
          t.corals.forEach((c) => {
            if (c.damaged) cIds.add(c.id);
          });
        });
      } else if (selectedActionCard.type === 'net_verwijderen') {
        color = 'amber';
        state.activeHazards.forEach((h) => {
          if (h.type === 'visnet') hIds.add(h.cardId);
        });
      } else if (selectedActionCard.type === 'sterke_stroming') {
        if (!stromingHazardId) {
          color = 'violet';
          state.activeHazards.forEach((h) => {
            if (getMoveHazardTargets(state, h.cardId).length > 0) hIds.add(h.cardId);
          });
        } else {
          color = 'violet';
          getMoveHazardTargets(state, stromingHazardId).forEach((k) => tKeys.add(k));
        }
      }
    }

    return { highlightedTileKeys: tKeys, highlightedCoralIds: cIds, highlightedHazardIds: hIds, highlightColor: color };
  }, [
    state,
    activePlayer,
    isHumanTurn,
    isHumanPrompt,
    activePrompt,
    mode,
    buildColor,
    buildPlacements,
    attractSelection,
    selectedActionCard,
    stromingHazardId,
    stromingBonusColor,
  ]);

  const handleTileClick = (tile: BoardTile) => {
    if (!state || !activePlayer) return;

    if (isHumanPrompt && activePrompt) {
      if (activePrompt.kind === 'mureen_cave' && activePrompt.caveTileKeys.includes(tile.key)) {
        const res = resolvePrompt(state, { kind: 'mureen_cave', tileKey: tile.key });
        if (res.error) flashToast(res.error);
        else {
          playHazardAlert();
          setState(res.state);
        }
      } else if (activePrompt.kind === 'visnet_target' && activePrompt.candidateTileKeys.includes(tile.key)) {
        const res = resolvePrompt(state, { kind: 'visnet_target', tileKey: tile.key });
        if (res.error) flashToast(res.error);
        else {
          playHazardAlert();
          setState(res.state);
        }
      } else if (
        activePrompt.kind === 'stromingsroute_bonus' &&
        stromingBonusColor &&
        highlightedTileKeys.has(tile.key)
      ) {
        const res = resolvePrompt(state, {
          kind: 'stromingsroute_build',
          color: stromingBonusColor,
          tileKey: tile.key,
        });
        if (res.error) flashToast(res.error);
        else {
          playCoralPlace();
          setStromingBonusColor(null);
          setState(res.state);
        }
      }
      return;
    }

    if (!isHumanTurn) return;

    if (mode === 'bouwen' && buildColor && highlightedTileKeys.has(tile.key)) {
      const nextPlacements = [...buildPlacements, { color: buildColor, tileKey: tile.key }];
      const spentOfColor = nextPlacements.filter((bp) => bp.color === buildColor).length;
      if (spentOfColor >= activePlayer.supply[buildColor]) {
        setBuildColor(null);
      }
      if (nextPlacements.length >= 2) {
        const res = applyMove(state, { type: 'build_coral', placements: nextPlacements });
        if (res.error) flashToast(res.error);
        else {
          playCoralPlace();
          setState(res.state);
          resetUiSelection();
        }
      } else {
        setBuildPlacements(nextPlacements);
      }
      return;
    }

    if (mode === 'vis_aantrekken' && attractSelection && highlightedTileKeys.has(tile.key)) {
      const res = applyMove(state, {
        type: 'attract_fish',
        source: attractSelection.source,
        fishId: attractSelection.fish.id,
        tileKey: tile.key,
      });
      if (res.error) flashToast(res.error);
      else {
        playFishAttract();
        setState(res.state);
        resetUiSelection();
      }
      return;
    }

    if (mode === 'actiekaart_spelen' && selectedActionCard) {
      if (selectedActionCard.type === 'beschermde_zone' && highlightedTileKeys.has(tile.key)) {
        const res = applyMove(state, {
          type: 'play_action',
          cardId: selectedActionCard.id,
          tileKey: tile.key,
        });
        if (res.error) flashToast(res.error);
        else {
          playShield();
          setState(res.state);
          resetUiSelection();
        }
      } else if (
        selectedActionCard.type === 'sterke_stroming' &&
        stromingHazardId &&
        highlightedTileKeys.has(tile.key)
      ) {
        const res = applyMove(state, {
          type: 'play_action',
          cardId: selectedActionCard.id,
          hazardCardId: stromingHazardId,
          targetTileKey: tile.key,
        });
        if (res.error) flashToast(res.error);
        else {
          playTilePlace();
          setState(res.state);
          resetUiSelection();
        }
      }
    }
  };

  const handleCoralClick = (_tile: BoardTile, coralId: string) => {
    if (!state || !activePlayer) return;

    if (isHumanPrompt && activePrompt?.kind === 'visnet_damage') {
      const res = resolvePrompt(state, { kind: 'visnet_damage', coralId });
      if (res.error) flashToast(res.error);
      else {
        playHazardAlert();
        setState(res.state);
      }
      return;
    }

    if (!isHumanTurn) return;

    if (mode === 'koraal_herstellen') {
      const res = applyMove(state, { type: 'repair_coral', coralId });
      if (res.error) flashToast(res.error);
      else {
        playRepair();
        setState(res.state);
        resetUiSelection();
      }
    } else if (mode === 'actiekaart_spelen' && selectedActionCard?.type === 'rifherstel') {
      const next = rifherstelPicked.includes(coralId)
        ? rifherstelPicked.filter((id) => id !== coralId)
        : [...rifherstelPicked, coralId].slice(0, 2);
      setRifherstelPicked(next);
    }
  };

  const handleHazardClick = (hazardCardId: string) => {
    if (!state || !isHumanTurn) return;
    if (mode === 'gevaar_bestrijden') {
      const res = applyMove(state, { type: 'remove_hazard', hazardCardId });
      if (res.error) flashToast(res.error);
      else {
        playRepair();
        setState(res.state);
        resetUiSelection();
      }
    } else if (mode === 'actiekaart_spelen' && selectedActionCard) {
      if (selectedActionCard.type === 'net_verwijderen') {
        const res = applyMove(state, {
          type: 'play_action',
          cardId: selectedActionCard.id,
          hazardCardId,
        });
        if (res.error) flashToast(res.error);
        else {
          playRepair();
          setState(res.state);
          resetUiSelection();
        }
      } else if (selectedActionCard.type === 'sterke_stroming') {
        setStromingHazardId(hazardCardId);
      }
    }
  };

  const handleExploreCoordClick = (coord: { q: number; r: number }) => {
    if (!state || !exploreSource) return;
    const res = applyMove(state, {
      type: 'explore',
      source: exploreSource,
      tileId: exploreTileId,
      q: coord.q,
      r: coord.r,
    });
    if (res.error) flashToast(res.error);
    else {
      playTilePlace();
      if (
        res.state.pendingPrompt?.kind === 'hazard_draw' ||
        res.state.activeHazards.length > state.activeHazards.length
      ) {
        playHazardAlert();
      }
      setState(res.state);
      resetUiSelection();
    }
  };

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    setRifrijkSoundEnabled(next);
  };

  // ==================== SETUP SCREEN ====================
  if (!state) {
    return (
      <div className="min-h-screen w-full overflow-y-auto bg-[#041F2E] text-cyan-50 flex flex-col">
        <header className="flex items-center justify-between px-6 py-4 border-b border-cyan-400/20 bg-[#031824]/90">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-sm font-medium text-cyan-100 hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Terug
          </button>
          <span className="font-display text-lg font-semibold text-white tracking-wide">
            Rifrijk · Opzet (2–4 spelers)
          </span>
          <button
            type="button"
            onClick={() => setRulesOpen(true)}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-cyan-200 hover:text-white cursor-pointer"
          >
            <BookOpen className="w-4 h-4" />
            Spelregels
          </button>
        </header>

        <main className="flex-1 w-full max-w-5xl mx-auto px-6 py-8 grid lg:grid-cols-12 gap-8 items-start">
          {/* Visual showcase using attached reference artwork */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-2xl overflow-hidden border border-cyan-300/25 bg-[#062B3D] shadow-2xl">
              <img
                src="/assets/aistudio/tegels1_01134fe4.jpeg"
                alt="Rifrijk oceaantegels"
                referrerPolicy="no-referrer"
                className="w-full aspect-[4/3] object-cover"
              />
              <div className="p-4 space-y-1.5">
                <h1 className="font-display text-2xl font-semibold text-white">Rifrijk</h1>
                <p className="text-xs text-cyan-200/80">
                  Prototypeversie 1.1 · 2–4 spelers · 45 tegels · 0–60 scorespoor
                </p>
                <p className="text-sm text-cyan-100/85 leading-relaxed pt-1">
                  Bouw koraal, ontdek nieuwe oceaangebieden, trek 10 soorten vissen aan en bescherm je reservaat tegen Murenen, Sidderalen, Inktwolken, Rifhaaien en Verloren Visnetten.
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-[#062B3D]/80 border border-cyan-400/20 p-4 text-xs text-cyan-100/85 space-y-1.5">
              <p className="font-semibold text-amber-300">Inclusief correcties v1.1:</p>
              <p>· Scorespoor 0 t/m 60 sequentieel genummerd</p>
              <p>· Gevaarmarkers 01–20 uniek gekoppeld</p>
              <p>· Open ontdekaanbod: 2× Open water + 2× Diep rif</p>
              <p>· 60 schademarkers &amp; Visnet-doelkeuzeregel</p>
            </div>
          </div>

          {/* 2–4 player seat configuration */}
          <div className="lg:col-span-7 rounded-2xl bg-[#062B3D] border border-cyan-300/25 p-6 shadow-2xl space-y-6">
            <div className="space-y-2">
              <label className="text-xs font-semibold text-cyan-200 tracking-wide">
                Aantal spelers
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[2, 3, 4].map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => setPlayerCount(count)}
                    className={`py-3 rounded-xl border text-sm font-semibold transition-colors cursor-pointer ${
                      playerCount === count
                        ? 'bg-cyan-500 text-slate-950 border-cyan-300'
                        : 'bg-[#041F2E] text-cyan-100 border-cyan-400/25 hover:border-cyan-300/60'
                    }`}
                  >
                    {count} spelers
                    <span className="block text-[11px] font-normal opacity-80 mt-0.5">
                      Afleg/ronde: {getAutoDiscardCount(count)} tegels
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <p className="text-xs font-semibold text-cyan-200 tracking-wide">
                Spelers &amp; bots
              </p>
              {Array.from({ length: playerCount }, (_, idx) => {
                const color = PLAYER_COLORS[idx];
                const meta = PLAYER_COLOR_META[color];
                const seat = seats[idx];
                return (
                  <div
                    key={color}
                    className="flex flex-wrap sm:flex-nowrap items-center gap-3 p-3 rounded-xl bg-[#041F2E] border border-cyan-400/20"
                  >
                    <div className="flex items-center gap-2 w-24 shrink-0">
                      <TurtleMarker color={meta.fill} size={24} />
                      <span className="text-sm font-semibold" style={{ color: meta.text }}>
                        {meta.name}
                      </span>
                    </div>
                    <input
                      type="text"
                      value={seat.name}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSeats((prev) =>
                          prev.map((s, i) => (i === idx ? { ...s, name: val } : s)),
                        );
                      }}
                      className="flex-1 min-w-[140px] px-3 py-2 rounded-lg bg-[#062B3D] border border-cyan-400/25 text-sm text-white focus:outline-none focus:border-cyan-300"
                      placeholder={`Speler ${idx + 1}`}
                    />
                    <div className="inline-flex rounded-lg bg-[#062B3D] border border-cyan-400/20 p-0.5">
                      <button
                        type="button"
                        onClick={() =>
                          setSeats((prev) =>
                            prev.map((s, i) => (i === idx ? { ...s, isAi: false } : s)),
                          )
                        }
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                          !seat.isAi ? 'bg-cyan-500 text-slate-950 font-semibold' : 'text-cyan-200/80'
                        }`}
                      >
                        <UserIcon className="w-3.5 h-3.5" />
                        Mens
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSeats((prev) =>
                            prev.map((s, i) => (i === idx ? { ...s, isAi: true } : s)),
                          )
                        }
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                          seat.isAi ? 'bg-amber-400 text-slate-950 font-semibold' : 'text-cyan-200/80'
                        }`}
                      >
                        <Bot className="w-3.5 h-3.5" />
                        AI
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={startNewGame}
              className="w-full py-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-base transition-colors cursor-pointer shadow-lg"
            >
              Start Rifrijk ({playerCount} spelers)
            </button>
          </div>
        </main>

        <RifrijkRulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
      </div>
    );
  }

  // ==================== ACTIVE GAME WORKSPACE ====================
  const activeMeta = activePlayer ? PLAYER_COLOR_META[activePlayer.color] : PLAYER_COLOR_META.blue;
  const activeFishCount = activePlayer ? getPlayerFishCount(state, activePlayer.id) : 0;
  const looseTotal = activePlayer
    ? CORAL_COLORS.reduce((sum, c) => sum + activePlayer.supply[c], 0)
    : 0;
  const hasAnyDamagedUnblocked = activePlayer
    ? Object.values(state.tiles).some(
        (t) =>
          t.ownerId === activePlayer.id &&
          !isTileVisnetBlocked(state, t.key) &&
          t.corals.some((c) => c.damaged),
      )
    : false;
  const canTradeAny = activePlayer
    ? CORAL_COLORS.some((c) => activePlayer.supply[c] >= 2) &&
      CORAL_COLORS.some((c) => state.coralSupply[c] > 0)
    : false;

  const statusInstruction = (() => {
    if (state.phase === 'finished') return 'Eindtelling gereed!';
    if (isHumanPrompt && activePrompt) {
      switch (activePrompt.kind) {
        case 'ondiep_bonus': return 'Kies 1 koraal uit de algemene voorraad (Ondiep rif bonus).';
        case 'zeewierbos_bonus': return 'Kies 1 paars of geel koraal (Zeewierbos bonus).';
        case 'diep_peek': return 'Diep rif: leg de bekeken viskaart boven- of onderop de stapel.';
        case 'stromingsroute_bonus': return 'Stromingsroute: bouw 1 koraal uit voorraad of neem 1 koraal.';
        case 'hazard_draw': return 'Gevaar op deze tegel! Trek 1 gevaarkaart.';
        case 'hazard_reveal':
          return activePrompt.hazard
            ? `Gevaarkaart getrokken: ${HAZARD_META[activePrompt.hazard.type].name} #${String(activePrompt.hazard.markerNumber).padStart(2, '0')}.`
            : 'Alle 20 gevaren zijn al actief — geen nieuw gevaar.';
        case 'mureen_cave': return 'Mureen: kies een gemarkeerde aangrenzende eigen Grot op het bord.';
        case 'visnet_target': return 'Verloren Visnet: klik op een gemarkeerde eigen tegel met gezond koraal.';
        case 'visnet_damage': return `Verloren Visnet: klik nog ${activePrompt.remaining} gezond(e) koraal aan om te beschadigen.`;
        case 'planktonbloei': return 'Planktonbloei: kies 1 viskaart om te reserveren.';
        case 'discard_fish': return 'Handlimiet: leg 1 gereserveerde vis onderop de visstapel.';
        case 'discard_action': return 'Handlimiet: leg 1 actiekaart op de aflegstapel.';
      }
    }
    if (!isHumanTurn) {
      return `${activePlayer?.name} (AI) is aan zet…`;
    }
    switch (mode) {
      case 'idle':
        return `${activePlayer?.name}: kies een actie (${state.actionsLeft} over).`;
      case 'verkennen_pick_tile':
        return 'Kies een tegel uit het open aanbod of de gedekte stapel.';
      case 'verkennen_pick_coord':
        return 'Klik een groen “+ Plaats” vakje aan je eigen reservaat.';
      case 'koraal_verzamelen':
        return `Kies ${2 - collectPicked.length} koraal (max. 2) en bevestig.`;
      case 'bouwen':
        return buildPlacements.length > 0
          ? `Nog ${2 - buildPlacements.length} koraal te plaatsen, of bevestig nu.`
          : 'Kies een koraalkleur en klik op een eigen tegel (max. 4 per tegel).';
      case 'vis_aantrekken':
        return attractSelection
          ? `Klik een verlichte tegel voor ${FISH_META[attractSelection.fish.species].name}.`
          : 'Kies een vis uit de markt of je hand.';
      case 'vis_reserveren':
        return 'Kies een vis uit de open markt om in je hand te reserveren.';
      case 'actiekaart_spelen':
        if (!selectedActionCard) return 'Kies een speelbare actiekaart uit je hand.';
        if (selectedActionCard.type === 'rifherstel') return 'Klik max. 2 beschadigde koralen aan en bevestig.';
        if (selectedActionCard.type === 'beschermde_zone') return 'Klik een eigen tegel om te beschermen.';
        if (selectedActionCard.type === 'net_verwijderen') return 'Klik een Visnet-marker aan om te verwijderen.';
        if (selectedActionCard.type === 'sterke_stroming') {
          return stromingHazardId ? 'Klik een aangrenzende lege tegel.' : 'Klik een actief gevaar om te verplaatsen.';
        }
        return 'Voer actiekaart uit.';
      case 'gevaar_bestrijden':
        return 'Klik een genummerde gevaarmarker (01–20) op het bord aan.';
      case 'koraal_herstellen':
        return 'Klik een eigen beschadigd koraal (zonder actief Visnet) aan.';
      case 'ruilen':
        return tradeGive ? `Kies 1 andere kleur om te ontvangen voor 2 ${CORAL_META[tradeGive].shortName}.` : 'Kies 2 gelijke losse koralen om in te leveren.';
    }
  })();

  return (
    <div className="h-screen w-full overflow-hidden flex flex-col bg-[#031824] text-cyan-50">
      {/* Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 bg-[#041F2E] border-b border-cyan-400/20 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-200 hover:text-white cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            Lobby
          </button>
          <span className="font-display text-base font-semibold text-white whitespace-nowrap">
            Rifrijk
          </span>
          <span className="text-xs text-cyan-200/80 whitespace-nowrap tabular-nums">
            Ronde {state.round}
            {state.endTriggeredBy ? ' (laatste ronde!)' : ''}
            {' · '}Stapel: {state.tileDeck.length}
            {' · '}Open: {state.openOffer.length}
            {' · '}Schade: {state.damageSupply}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowScoreTrack((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap transition-colors ${
              showScoreTrack
                ? 'bg-amber-400 text-slate-950 font-semibold'
                : 'bg-[#062B3D] text-cyan-100 border border-cyan-400/20 hover:bg-cyan-500/20'
            }`}
          >
            <Trophy className="w-3.5 h-3.5" />
            Scorespoor 0–60
          </button>
          <button
            type="button"
            onClick={() => setRulesOpen(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#062B3D] text-cyan-100 border border-cyan-400/20 hover:bg-cyan-500/20 text-xs font-medium cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" />
            Regels
          </button>
          <button
            type="button"
            onClick={toggleSound}
            aria-label="Geluid"
            className="p-1.5 rounded-lg bg-[#062B3D] text-cyan-100 border border-cyan-400/20 hover:bg-cyan-500/20 cursor-pointer"
          >
            {soundOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setState(null)}
            aria-label="Nieuw spel"
            className="p-1.5 rounded-lg bg-[#062B3D] text-cyan-100 border border-cyan-400/20 hover:bg-cyan-500/20 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
        {/* Left/Center Hex Board + optional 0–60 ScoreTrack overlay */}
        <div className="lg:col-span-8 relative min-h-[300px] overflow-hidden">
          <HexBoard
            state={state}
            activePlayerId={activePlayer?.id ?? ''}
            highlightedExploreCoords={exploreCoords}
            highlightedTileKeys={highlightedTileKeys}
            highlightedCoralIds={highlightedCoralIds}
            highlightedHazardIds={highlightedHazardIds}
            highlightColor={highlightColor}
            onTileClick={handleTileClick}
            onExploreCoordClick={handleExploreCoordClick}
            onCoralClick={handleCoralClick}
            onHazardClick={handleHazardClick}
          />

          {/* Compact Turn Status Banner */}
          <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#041F2E]/90 border border-cyan-300/25 backdrop-blur pointer-events-auto shadow-lg">
              {activePlayer && <TurtleMarker color={activeMeta.fill} size={20} />}
              <span className="text-xs sm:text-sm font-medium text-white">{statusInstruction}</span>
            </div>
            {toast && (
              <div className="px-3 py-1.5 rounded-xl bg-rose-600/95 text-white text-xs font-semibold shadow-lg pointer-events-auto">
                {toast}
              </div>
            )}
          </div>

          {/* Non-blocking Hazard Card banner during board-selection prompts */}
          {isHumanPrompt &&
            activePrompt &&
            (activePrompt.kind === 'mureen_cave' ||
              activePrompt.kind === 'visnet_target' ||
              activePrompt.kind === 'visnet_damage') && (
              <div className="absolute left-3 bottom-3 z-20 pointer-events-auto">
                {activePrompt.kind === 'mureen_cave' && (
                  <HazardCardView
                    type="mureen"
                    markerNumber={activePrompt.hazard.markerNumber}
                    compact
                    redirectNote="Meerdere aangrenzende eigen Grotten: klik op het bord waar de Mureen verschijnt."
                  />
                )}
                {activePrompt.kind === 'visnet_target' && (
                  <HazardCardView
                    type="visnet"
                    markerNumber={activePrompt.hazard.markerNumber}
                    compact
                    redirectNote="Kies een gemarkeerde eigen tegel met echt gezond koraal voor het Visnet."
                  />
                )}
                {activePrompt.kind === 'visnet_damage' && (() => {
                  const activeNet = state.activeHazards.find(
                    (h) => h.tileKey === activePrompt.tileKey && h.type === 'visnet',
                  );
                  return (
                    <HazardCardView
                      type="visnet"
                      markerNumber={activeNet?.markerNumber ?? 17}
                      compact
                      redirectNote={`Klik nog ${activePrompt.remaining} gezond(e) koraal op het bord aan om te beschadigen.`}
                    />
                  );
                })()}
              </div>
            )}

          {/* Toggleable 0–60 Serpentine Scoreboard */}
          {showScoreTrack && (
            <div className="absolute inset-x-3 bottom-14 z-20 max-w-3xl mx-auto">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowScoreTrack(false)}
                  className="absolute top-2 right-2 z-10 p-1 rounded-md bg-black/40 text-white hover:bg-black/60 cursor-pointer"
                  aria-label="Sluit scorespoor"
                >
                  <X className="w-4 h-4" />
                </button>
                <ScoreTrack scores={liveScores} />
              </div>
            </div>
          )}
        </div>

        {/* Right Side Workbench */}
        <aside className="lg:col-span-4 flex flex-col min-h-0 bg-[#052536] border-l border-cyan-400/20 overflow-hidden">
          {/* Player standings strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-1.5 p-2.5 bg-[#041F2E] border-b border-cyan-400/15 shrink-0">
            {state.players.map((p, idx) => {
              const sc = liveScores.find((s) => s.playerId === p.id);
              const meta = PLAYER_COLOR_META[p.color];
              const isAct = idx === state.turnIndex;
              const fCount = getPlayerFishCount(state, p.id);
              return (
                <div
                  key={p.id}
                  className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-xs ${
                    isAct
                      ? 'bg-[#083B54] border-amber-300/80'
                      : 'bg-[#062B3D]/70 border-cyan-400/15'
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <TurtleMarker color={meta.fill} size={16} />
                    <div className="truncate">
                      <div className="font-semibold text-white truncate">{p.name}</div>
                      <div className="text-[10px] text-cyan-200/75 tabular-nums">
                        {fCount}/{RACE_END_FISH_COUNT} vis · {p.discoveredCount}/10 tegels
                      </div>
                    </div>
                  </div>
                  <span className="font-mono font-bold text-amber-300 text-sm tabular-nums">
                    {sc?.total ?? 0}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Drawer Tabs */}
          <div className="flex items-center gap-1 p-2 bg-[#041F2E]/70 border-b border-cyan-400/15 shrink-0">
            {(
              [
                ['market', 'Markt & Tegels'],
                ['player', `Mijn bord (${activeFishCount}/7)`],
                ['log', 'Logboek'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setSideTab(id)}
                className={`flex-1 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                  sideTab === id
                    ? 'bg-cyan-500 text-slate-950 font-semibold'
                    : 'text-cyan-200/80 hover:bg-cyan-500/15'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Tab Content */}
          <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs">
            {sideTab === 'market' && (
              <>
                {/* General Coral Supply */}
                <section className="rounded-xl bg-[#041F2E]/85 border border-cyan-400/20 p-3 space-y-2 shadow-inner">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-cyan-100">Algemene koraalvoorraad</span>
                    <span className="inline-flex items-center gap-1 text-[11px] text-rose-200/90 tabular-nums">
                      <DamageToken size={18} /> {state.damageSupply}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {CORAL_COLORS.map((c) => (
                      <div key={c} className="flex flex-col items-center gap-1 p-1.5 rounded-lg bg-[#062B3D] border border-cyan-400/15">
                        <CoralToken color={c} size={30} />
                        <span className="font-mono font-bold text-white tabular-nums">
                          {state.coralSupply[c]}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Open Discovery Offer (v1.1) */}
                <section className="rounded-xl bg-[#041F2E]/80 border border-cyan-400/15 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-cyan-100">Open ontdekaanbod (v1.1)</span>
                    <span className="text-[11px] text-cyan-300/70 tabular-nums">
                      Gedekt: {state.tileDeck.length}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {state.openOffer.map((t) => {
                      const tm = TILE_META[t.type];
                      const canPick = isHumanTurn && mode === 'verkennen_pick_tile';
                      return (
                        <button
                          key={t.id}
                          type="button"
                          disabled={!canPick}
                          onClick={() => {
                            setExploreSource('open');
                            setExploreTileId(t.id);
                            setMode('verkennen_pick_coord');
                          }}
                          className={`flex items-center gap-2 p-1.5 rounded-lg border text-left transition-colors ${
                            canPick
                              ? 'border-emerald-400 bg-emerald-500/15 hover:bg-emerald-500/25 cursor-pointer'
                              : 'border-cyan-400/20 bg-[#062B3D]'
                          }`}
                        >
                          <TileThumb type={t.type} width={44} height={34} />
                          <div className="min-w-0">
                            <div className="font-semibold text-white truncate">
                              {tm.shortLabel} #{String(t.number).padStart(2, '0')}
                            </div>
                            <div className="text-[10px] text-cyan-200/75 truncate">
                              {tm.hasHazard ? 'Gevaar!' : 'Bonus'}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                    {state.openOffer.length === 0 && (
                      <p className="col-span-2 text-cyan-200/60 italic">Open aanbod is leeg.</p>
                    )}
                  </div>
                  {isHumanTurn && mode === 'verkennen_pick_tile' && state.tileDeck.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setExploreSource('deck');
                        setExploreTileId(undefined);
                        setMode('verkennen_pick_coord');
                      }}
                      className="w-full py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold cursor-pointer"
                    >
                      Trek gedekte oceaantegel ({state.tileDeck.length} over)
                    </button>
                  )}
                </section>

                {/* Open Fish Market (3) */}
                <section className="rounded-xl bg-[#041F2E]/80 border border-cyan-400/15 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-cyan-100">Vismarkt</span>
                    <span className="text-[11px] text-cyan-300/70 tabular-nums">
                      Stapel: {state.fishDeck.length}
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    {state.fishMarket.map((f) => {
                      const canReserve =
                        isHumanTurn &&
                        mode === 'vis_reserveren' &&
                        (activePlayer?.handFish.length ?? 0) < MAX_FISH_HAND;
                      const canAttract = isHumanTurn && mode === 'vis_aantrekken';
                      return (
                        <FishCardView
                          key={f.id}
                          species={f.species}
                          points={f.basePoints}
                          highlighted={canReserve || canAttract}
                          actions={
                            canReserve || canAttract ? (
                              <>
                                {canAttract && (
                                  <button
                                    type="button"
                                    onClick={() => setAttractSelection({ source: 'market', fish: f })}
                                    className="flex-1 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs cursor-pointer shadow"
                                  >
                                    Kies voor tegel
                                  </button>
                                )}
                                {canReserve && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const res = applyMove(state, { type: 'reserve_fish', fishId: f.id });
                                      if (res.error) flashToast(res.error);
                                      else {
                                        playFishAttract();
                                        setState(res.state);
                                        resetUiSelection();
                                      }
                                    }}
                                    className="flex-1 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-600 text-white font-semibold text-xs cursor-pointer shadow"
                                  >
                                    Reserveer
                                  </button>
                                )}
                              </>
                            ) : undefined
                          }
                        />
                      );
                    })}
                  </div>
                </section>
              </>
            )}

            {sideTab === 'player' && activePlayer && (
              <>
                {/* Loose Coral Supply */}
                <section className="rounded-xl bg-[#041F2E]/80 border border-cyan-400/15 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white">Losse voorraad ({activePlayer.name})</span>
                    <span className="text-[11px] text-cyan-200/70">Geen eindpunten</span>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {CORAL_COLORS.map((c) => (
                      <div key={c} className="flex flex-col items-center p-2 rounded-lg bg-[#062B3D] border border-cyan-400/15">
                        <CoralToken color={c} size={32} />
                        <span className="font-mono font-bold text-white tabular-nums mt-1">
                          {activePlayer.supply[c]}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Reserved Fish Hand (max 3) */}
                <section className="rounded-xl bg-[#041F2E]/80 border border-cyan-400/15 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white">
                      Gereserveerde vissen ({activePlayer.handFish.length}/{MAX_FISH_HAND})
                    </span>
                  </div>
                  {activePlayer.handFish.length === 0 ? (
                    <p className="text-cyan-200/60 italic">Geen vissen in hand.</p>
                  ) : (
                    <div className="space-y-2">
                      {activePlayer.handFish.map((f) => {
                        const canAttract = isHumanTurn && mode === 'vis_aantrekken';
                        return (
                          <FishCardView
                            key={f.id}
                            species={f.species}
                            points={f.basePoints}
                            compact
                            highlighted={canAttract}
                            actions={
                              canAttract ? (
                                <button
                                  type="button"
                                  onClick={() => setAttractSelection({ source: 'hand', fish: f })}
                                  className="px-2.5 py-1 rounded-md bg-emerald-500 text-slate-950 font-semibold text-[11px] cursor-pointer"
                                >
                                  Kies voor tegel
                                </button>
                              ) : undefined
                            }
                          />
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Action Cards Hand (max 5) */}
                <section className="rounded-xl bg-[#041F2E]/80 border border-cyan-400/15 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white">
                      Actiekaarten ({activePlayer.handActions.length}/{MAX_ACTION_HAND})
                    </span>
                    {activePlayer.savedNetRemovalPoints > 0 && (
                      <span className="text-amber-300 font-semibold">
                        +{activePlayer.savedNetRemovalPoints} Net-bonus
                      </span>
                    )}
                  </div>
                  {activePlayer.handActions.length === 0 ? (
                    <p className="text-cyan-200/60 italic">Geen actiekaarten in hand.</p>
                  ) : (
                    <div className="space-y-2">
                      {activePlayer.handActions.map((card) => {
                        const playable = canPlayActionCard(state, activePlayer.id, card.type);
                        const isSelected = selectedActionCardId === card.id;
                        return (
                          <ActionCardView
                            key={card.id}
                            type={card.type}
                            playable={playable && isHumanTurn}
                            selected={isSelected}
                            disabled={!isHumanTurn || !playable}
                            onClick={() => {
                              setMode('actiekaart_spelen');
                              setSelectedActionCardId(card.id);
                              setRifherstelPicked([]);
                              setStromingHazardId(null);
                              if (card.type === 'planktonbloei') {
                                const res = applyMove(state, { type: 'play_action', cardId: card.id });
                                if (res.error) flashToast(res.error);
                                else {
                                  setState(res.state);
                                  resetUiSelection();
                                }
                              }
                            }}
                          />
                        );
                      })}
                    </div>
                  )}
                </section>
              </>
            )}

            {sideTab === 'log' && (
              <div className="space-y-1.5">
                {[...state.log].reverse().map((entry) => (
                  <div key={entry.id} className="px-2.5 py-1.5 rounded-lg bg-[#041F2E]/70 border border-cyan-400/10 text-[11px] text-cyan-100/90">
                    <span className="font-mono text-cyan-300/70 mr-1.5">R{entry.round}</span>
                    {entry.text}
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Bottom Action Bar */}
      <footer className="bg-[#041F2E] border-t border-cyan-400/20 px-3 py-2 shrink-0 space-y-2">
        {/* Contextual sub-controls for multi-step actions */}
        {isHumanTurn && mode === 'koraal_verzamelen' && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#062B3D] border border-cyan-400/30">
            <div className="flex items-center gap-2">
              {CORAL_COLORS.map((c) => {
                const pickedCount = collectPicked.filter((x) => x === c).length;
                const remaining = state.coralSupply[c] - pickedCount;
                return (
                  <button
                    key={c}
                    type="button"
                    disabled={remaining <= 0 || collectPicked.length >= 2}
                    onClick={() => setCollectPicked((p) => [...p, c])}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#041F2E] border border-cyan-400/25 hover:border-cyan-200 disabled:opacity-40 cursor-pointer text-xs"
                  >
                    <CoralToken color={c} size={22} />
                    <span>{CORAL_META[c].shortName}</span>
                    <span className="font-mono text-cyan-300">({remaining})</span>
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={collectPicked.length === 0}
                onClick={() => {
                  const res = applyMove(state, { type: 'collect_coral', colors: collectPicked });
                  if (res.error) flashToast(res.error);
                  else {
                    playCoralPlace();
                    setState(res.state);
                    resetUiSelection();
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-semibold text-xs disabled:opacity-40 cursor-pointer"
              >
                Neem ({collectPicked.length})
              </button>
              <button
                type="button"
                onClick={resetUiSelection}
                className="px-2.5 py-1.5 rounded-lg border border-cyan-400/25 text-cyan-100 text-xs cursor-pointer"
              >
                Annuleer
              </button>
            </div>
          </div>
        )}

        {isHumanTurn && mode === 'bouwen' && activePlayer && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#062B3D] border border-cyan-400/30">
            <div className="flex items-center gap-2">
              <span className="text-xs text-cyan-200">Kies kleur:</span>
              {CORAL_COLORS.map((c) => {
                const used = buildPlacements.filter((bp) => bp.color === c).length;
                const avail = activePlayer.supply[c] - used;
                return (
                  <button
                    key={c}
                    type="button"
                    disabled={avail <= 0}
                    onClick={() => setBuildColor(c)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer disabled:opacity-35 ${
                      buildColor === c
                        ? 'bg-cyan-500 text-slate-950 border-cyan-200 font-semibold'
                        : 'bg-[#041F2E] text-white border-cyan-400/25'
                    }`}
                  >
                    <CoralToken color={c} size={22} />
                    {avail}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-2">
              {buildPlacements.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const res = applyMove(state, { type: 'build_coral', placements: buildPlacements });
                    if (res.error) flashToast(res.error);
                    else {
                      playCoralPlace();
                      setState(res.state);
                      resetUiSelection();
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-semibold text-xs cursor-pointer"
                >
                  Bevestig ({buildPlacements.length})
                </button>
              )}
              <button
                type="button"
                onClick={resetUiSelection}
                className="px-2.5 py-1.5 rounded-lg border border-cyan-400/25 text-cyan-100 text-xs cursor-pointer"
              >
                Annuleer
              </button>
            </div>
          </div>
        )}

        {isHumanTurn && mode === 'ruilen' && activePlayer && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#062B3D] border border-cyan-400/30">
            <div className="flex items-center gap-2">
              <span className="text-xs text-cyan-200">
                {!tradeGive ? 'Geef 2×:' : `Kies 1 kleur voor 2× ${CORAL_META[tradeGive].shortName}:`}
              </span>
              {CORAL_COLORS.map((c) => {
                const disabled = !tradeGive
                  ? activePlayer.supply[c] < 2
                  : c === tradeGive || state.coralSupply[c] < 1;
                return (
                  <button
                    key={c}
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      if (!tradeGive) {
                        setTradeGive(c);
                      } else {
                        const res = applyMove(state, { type: 'trade_coral', give: tradeGive, receive: c });
                        if (res.error) flashToast(res.error);
                        else {
                          playCoralPlace();
                          setState(res.state);
                          resetUiSelection();
                        }
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#041F2E] border border-cyan-400/25 hover:border-cyan-200 disabled:opacity-35 cursor-pointer text-xs"
                  >
                    <CoralToken color={c} size={22} />
                    {CORAL_META[c].shortName}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={resetUiSelection}
              className="px-2.5 py-1.5 rounded-lg border border-cyan-400/25 text-cyan-100 text-xs cursor-pointer"
            >
              Annuleer
            </button>
          </div>
        )}

        {isHumanTurn && mode === 'actiekaart_spelen' && selectedActionCard?.type === 'rifherstel' && (
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#062B3D] border border-emerald-400/40">
            <span className="text-xs text-emerald-200">
              Rifherstel: {rifherstelPicked.length}/2 beschadigde koralen geselecteerd op het bord.
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={rifherstelPicked.length === 0}
                onClick={() => {
                  const res = applyMove(state, {
                    type: 'play_action',
                    cardId: selectedActionCard.id,
                    coralIds: rifherstelPicked,
                  });
                  if (res.error) flashToast(res.error);
                  else {
                    playRepair();
                    setState(res.state);
                    resetUiSelection();
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-semibold text-xs disabled:opacity-40 cursor-pointer"
              >
                Herstel ({rifherstelPicked.length})
              </button>
              <button
                type="button"
                onClick={resetUiSelection}
                className="px-2.5 py-1.5 rounded-lg border border-cyan-400/25 text-cyan-100 text-xs cursor-pointer"
              >
                Annuleer
              </button>
            </div>
          </div>
        )}

        {/* Main 11 Actions Strip */}
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            {
              id: 'verkennen',
              label: 'Verkennen',
              icon: <Compass className="w-3.5 h-3.5" />,
              disabled:
                !isHumanTurn ||
                (activePlayer?.discoveredCount ?? 10) >= MAX_DISCOVERED_TILES_PER_PLAYER ||
                (state.tileDeck.length === 0 && state.openOffer.length === 0),
              onClick: () => {
                resetUiSelection();
                setSideTab('market');
                setMode('verkennen_pick_tile');
              },
              active: mode === 'verkennen_pick_tile' || mode === 'verkennen_pick_coord',
            },
            {
              id: 'koraal',
              label: 'Koraal',
              icon: <Sparkles className="w-3.5 h-3.5" />,
              disabled: !isHumanTurn || !CORAL_COLORS.some((c) => state.coralSupply[c] > 0),
              onClick: () => {
                resetUiSelection();
                setMode('koraal_verzamelen');
              },
              active: mode === 'koraal_verzamelen',
            },
            {
              id: 'bouwen',
              label: 'Bouwen',
              icon: <Layers className="w-3.5 h-3.5" />,
              disabled: !isHumanTurn || looseTotal === 0,
              onClick: () => {
                resetUiSelection();
                setMode('bouwen');
              },
              active: mode === 'bouwen',
            },
            {
              id: 'vis',
              label: 'Vis aantrekken',
              icon: <Fish className="w-3.5 h-3.5" />,
              disabled: !isHumanTurn,
              onClick: () => {
                resetUiSelection();
                setSideTab('market');
                setMode('vis_aantrekken');
              },
              active: mode === 'vis_aantrekken',
            },
            {
              id: 'reserveren',
              label: 'Reserveren',
              icon: <Fish className="w-3.5 h-3.5" />,
              disabled: !isHumanTurn || (activePlayer?.handFish.length ?? 3) >= MAX_FISH_HAND || state.fishMarket.length === 0,
              onClick: () => {
                resetUiSelection();
                setSideTab('market');
                setMode('vis_reserveren');
              },
              active: mode === 'vis_reserveren',
            },
            {
              id: 'draw_action',
              label: 'Actie trekken',
              icon: <Shield className="w-3.5 h-3.5" />,
              disabled: !isHumanTurn || (state.actionDeck.length === 0 && state.actionDiscard.length === 0),
              onClick: () => {
                const res = applyMove(state, { type: 'draw_action' });
                if (res.error) flashToast(res.error);
                else {
                  playTilePlace();
                  setState(res.state);
                  resetUiSelection();
                }
              },
              active: false,
            },
            {
              id: 'play_action',
              label: 'Actie spelen',
              icon: <Shield className="w-3.5 h-3.5" />,
              disabled: !isHumanTurn || !(activePlayer?.handActions.some((a) => canPlayActionCard(state, activePlayer.id, a.type))),
              onClick: () => {
                resetUiSelection();
                setSideTab('player');
                setMode('actiekaart_spelen');
              },
              active: mode === 'actiekaart_spelen',
            },
            {
              id: 'gevaar',
              label: 'Gevaar weg',
              icon: <X className="w-3.5 h-3.5" />,
              disabled: !isHumanTurn || state.activeHazards.length === 0,
              onClick: () => {
                resetUiSelection();
                setMode('gevaar_bestrijden');
              },
              active: mode === 'gevaar_bestrijden',
            },
            {
              id: 'herstel',
              label: 'Herstellen',
              icon: <Wrench className="w-3.5 h-3.5" />,
              disabled: !isHumanTurn || !hasAnyDamagedUnblocked,
              onClick: () => {
                resetUiSelection();
                setMode('koraal_herstellen');
              },
              active: mode === 'koraal_herstellen',
            },
            {
              id: 'ruilen',
              label: 'Ruilen 2→1',
              icon: <RefreshCw className="w-3.5 h-3.5" />,
              disabled: !isHumanTurn || !canTradeAny,
              onClick: () => {
                resetUiSelection();
                setMode('ruilen');
              },
              active: mode === 'ruilen',
            },
            {
              id: 'passen',
              label: 'Passen',
              icon: null,
              disabled: !isHumanTurn,
              onClick: () => {
                const res = applyMove(state, { type: 'pass' });
                if (res.error) flashToast(res.error);
                else {
                  setState(res.state);
                  resetUiSelection();
                }
              },
              active: false,
            },
          ].map((btn) => (
            <button
              key={btn.id}
              type="button"
              disabled={btn.disabled}
              onClick={btn.onClick}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                btn.active
                  ? 'bg-amber-400 text-slate-950 font-semibold'
                  : 'bg-[#062B3D] text-cyan-50 border border-cyan-400/20 hover:border-cyan-200/70'
              }`}
            >
              {btn.icon}
              {btn.label}
            </button>
          ))}
          {mode !== 'idle' && (
            <button
              type="button"
              onClick={resetUiSelection}
              className="ml-auto px-2.5 py-1.5 rounded-lg text-xs text-rose-200 hover:bg-rose-500/20 cursor-pointer"
            >
              Annuleer
            </button>
          )}
        </div>
      </footer>

      {/* Pending Prompt Modal (non-board choices) */}
      {isHumanPrompt &&
        activePrompt &&
        activePrompt.kind !== 'mureen_cave' &&
        activePrompt.kind !== 'visnet_target' &&
        activePrompt.kind !== 'visnet_damage' &&
        !(activePrompt.kind === 'stromingsroute_bonus' && stromingBonusColor) && (
          <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]">
            <div className="w-full max-w-md rounded-2xl bg-[#062B3D] border border-amber-300/60 p-6 shadow-2xl space-y-4">
              {activePrompt.kind === 'ondiep_bonus' && (
                <>
                  <h3 className="font-display text-lg font-semibold text-white">
                    Ondiep rif — Ontdekbonus
                  </h3>
                  <p className="text-xs text-cyan-100/85">Kies 1 koraal uit de algemene voorraad.</p>
                  <div className="grid grid-cols-4 gap-2">
                    {CORAL_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        disabled={state.coralSupply[c] <= 0}
                        onClick={() => {
                          const res = resolvePrompt(state, { kind: 'pick_coral', color: c });
                          if (res.error) flashToast(res.error);
                          else {
                            playCoralPlace();
                            setState(res.state);
                          }
                        }}
                        className="flex flex-col items-center gap-1 p-3 rounded-xl bg-[#041F2E] border border-cyan-400/30 hover:border-amber-300 disabled:opacity-35 cursor-pointer"
                      >
                        <CoralToken color={c} size={36} />
                        <span className="text-xs text-white">{CORAL_META[c].shortName}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}

              {activePrompt.kind === 'zeewierbos_bonus' && (
                <>
                  <h3 className="font-display text-lg font-semibold text-white">
                    Zeewierbos — Ontdekbonus
                  </h3>
                  <p className="text-xs text-cyan-100/85">Kies 1 paars of geel koraal.</p>
                  <div className="grid grid-cols-2 gap-3">
                    {(['purple', 'yellow'] as CoralColor[]).map((c) => (
                      <button
                        key={c}
                        type="button"
                        disabled={state.coralSupply[c] <= 0}
                        onClick={() => {
                          const res = resolvePrompt(state, { kind: 'pick_coral', color: c });
                          if (res.error) flashToast(res.error);
                          else {
                            playCoralPlace();
                            setState(res.state);
                          }
                        }}
                        className="flex flex-col items-center gap-1.5 p-4 rounded-xl bg-[#041F2E] border border-cyan-400/30 hover:border-amber-300 disabled:opacity-35 cursor-pointer"
                      >
                        <CoralToken color={c} size={42} />
                        <span className="text-sm font-semibold text-white">{CORAL_META[c].shortName}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}

              {activePrompt.kind === 'diep_peek' && (
                <>
                  <h3 className="font-display text-lg font-semibold text-white">
                    Diep rif — Bovenste viskaart
                  </h3>
                  <FishCardView
                    species={activePrompt.peekedCard.species}
                    points={activePrompt.peekedCard.basePoints}
                  />
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        const res = resolvePrompt(state, { kind: 'diep_peek', position: 'top' });
                        if (res.error) flashToast(res.error);
                        else {
                          if (res.state.pendingPrompt?.kind === 'hazard_draw') playHazardAlert();
                          setState(res.state);
                        }
                      }}
                      className="py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-semibold text-sm cursor-pointer"
                    >
                      Leg bovenop stapel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const res = resolvePrompt(state, { kind: 'diep_peek', position: 'bottom' });
                        if (res.error) flashToast(res.error);
                        else {
                          if (res.state.pendingPrompt?.kind === 'hazard_draw') playHazardAlert();
                          setState(res.state);
                        }
                      }}
                      className="py-2.5 rounded-xl bg-[#041F2E] border border-cyan-400/35 text-white font-semibold text-sm cursor-pointer"
                    >
                      Leg onderop stapel
                    </button>
                  </div>
                </>
              )}

              {activePrompt.kind === 'hazard_draw' && (() => {
                const tile = state.tiles[activePrompt.tileKey];
                const tileMeta = tile ? TILE_META[tile.type] : null;
                return (
                  <div className="space-y-4">
                    <div className="flex items-center gap-3">
                      <div className="flex items-center justify-center w-11 h-11 rounded-xl bg-rose-600/25 border border-rose-400/60 shrink-0">
                        <AlertTriangle className="w-6 h-6 text-amber-300" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-rose-300">
                          Gevaar op ontdekte tegel
                        </div>
                        <h3 className="font-display text-lg font-bold text-white leading-tight">
                          Trek 1 gevaarkaart!
                        </h3>
                      </div>
                    </div>

                    {tile && tileMeta && (
                      <div className="flex items-center gap-3 p-3 rounded-xl bg-[#041F2E] border border-rose-400/35">
                        <TileThumb type={tile.type} width={54} height={46} />
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-sm font-bold text-white">
                            {tileMeta.label}
                            {tile.tileNumber !== null ? ` #${String(tile.tileNumber).padStart(2, '0')}` : ''}
                          </div>
                          <p className="text-[11px] text-cyan-100/80 leading-snug">
                            De ontdekbonus is afgehandeld. Trek nu een gevaarkaart en koppel deze met de bijbehorende genummerde marker (01–20).
                          </p>
                        </div>
                      </div>
                    )}

                    <div className="flex items-center justify-between text-xs text-cyan-100/80 px-1">
                      <span>Gevaarstapel: <strong className="text-white">{state.hazardDeck.length}</strong></span>
                      <span>Afgelegd: <strong className="text-white">{state.hazardDiscard.length}</strong></span>
                      <span>Actief op bord: <strong className="text-rose-200">{state.activeHazards.length}/20</strong></span>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        const res = resolvePrompt(state, { kind: 'draw_hazard' });
                        if (res.error) flashToast(res.error);
                        else {
                          playHazardAlert();
                          setState(res.state);
                        }
                      }}
                      className="w-full py-3 rounded-xl bg-gradient-to-r from-rose-600 to-amber-600 hover:brightness-110 text-white font-display font-bold text-sm shadow-lg cursor-pointer flex items-center justify-center gap-2"
                    >
                      <AlertTriangle className="w-4 h-4" />
                      Trek gevaarkaart
                    </button>
                  </div>
                );
              })()}

              {activePrompt.kind === 'hazard_reveal' && (() => {
                const hz = activePrompt.hazard;
                const placedTile = activePrompt.placedTileKey ? state.tiles[activePrompt.placedTileKey] : null;
                const placedLabel = placedTile
                  ? `${TILE_META[placedTile.type].label}${placedTile.tileNumber !== null ? ` #${String(placedTile.tileNumber).padStart(2, '0')}` : ''}`
                  : undefined;
                const sourceTile = state.tiles[activePrompt.sourceTileKey];
                const sourceLabel = sourceTile ? TILE_META[sourceTile.type].label : 'ontdekte tegel';
                const redirectNote =
                  activePrompt.redirectedReason === 'mureen_cave'
                    ? `Uitzondering Mureen: verschijnt op je aangrenzende eigen Grot / spleet in plaats van ${sourceLabel}.`
                    : activePrompt.redirectedReason === 'visnet_target'
                      ? `Uitzondering Visnet: zoekt een eigen tegel met ≥1 gezond koraal in plaats van ${sourceLabel}.`
                      : undefined;
                const causedBy = state.players.find((p) => p.id === activePrompt.playerId);

                return (
                  <div className="space-y-4">
                    {hz ? (
                      <HazardCardView
                        type={hz.type}
                        markerNumber={hz.markerNumber}
                        causedByName={causedBy?.name}
                        targetLabel={placedLabel}
                        redirectNote={redirectNote}
                      />
                    ) : (
                      <div className="rounded-2xl border border-amber-300/50 bg-[#041F2E] p-4 space-y-2 text-center">
                        <h3 className="font-display text-lg font-bold text-white">
                          Geen nieuw gevaar
                        </h3>
                        <p className="text-xs text-cyan-100/85">
                          Alle 20 gevaren liggen al actief op het bord. Er wordt deze beurt geen nieuw gevaar geplaatst.
                        </p>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        const res = resolvePrompt(state, { kind: 'confirm_hazard_reveal' });
                        if (res.error) flashToast(res.error);
                        else {
                          if (res.state.pendingPrompt?.kind === 'visnet_damage') playHazardAlert();
                          setState(res.state);
                        }
                      }}
                      className="w-full py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-sm cursor-pointer"
                    >
                      {hz?.type === 'visnet' ? 'Schade toepassen / Verder' : 'Begrepen, verder'}
                    </button>
                  </div>
                );
              })()}

              {activePrompt.kind === 'stromingsroute_bonus' && activePlayer && (
                <>
                  <h3 className="font-display text-lg font-semibold text-white">
                    Stromingsroute — Ontdekbonus
                  </h3>
                  <p className="text-xs text-cyan-100/85">
                    Bouw 1 koraal uit je losse voorraad óf neem 1 koraal uit de algemene voorraad.
                  </p>
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-cyan-200">Optie A: Neem 1 koraal</div>
                    <div className="grid grid-cols-4 gap-2">
                      {CORAL_COLORS.map((c) => (
                        <button
                          key={`take_${c}`}
                          type="button"
                          disabled={state.coralSupply[c] <= 0}
                          onClick={() => {
                            const res = resolvePrompt(state, { kind: 'stromingsroute_take', color: c });
                            if (res.error) flashToast(res.error);
                            else {
                              playCoralPlace();
                              setState(res.state);
                            }
                          }}
                          className="flex flex-col items-center gap-1 p-2 rounded-lg bg-[#041F2E] border border-cyan-400/25 hover:border-amber-300 disabled:opacity-35 cursor-pointer"
                        >
                          <CoralToken color={c} size={28} />
                          <span className="text-[11px]">{CORAL_META[c].shortName}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-2 pt-2 border-t border-cyan-400/15">
                    <div className="text-xs font-semibold text-emerald-300">Optie B: Bouw 1 koraal (kies kleur, klik dan tegel)</div>
                    <div className="grid grid-cols-4 gap-2">
                      {CORAL_COLORS.map((c) => (
                        <button
                          key={`build_${c}`}
                          type="button"
                          disabled={activePlayer.supply[c] <= 0}
                          onClick={() => setStromingBonusColor(c)}
                          className="flex flex-col items-center gap-1 p-2 rounded-lg bg-[#041F2E] border border-emerald-400/35 hover:border-emerald-300 disabled:opacity-35 cursor-pointer"
                        >
                          <CoralToken color={c} size={28} />
                          <span className="text-[11px]">{activePlayer.supply[c]}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {activePrompt.kind === 'planktonbloei' && (
                <>
                  <h3 className="font-display text-lg font-semibold text-white">
                    Planktonbloei — Kies 1 viskaart
                  </h3>
                  <div className="space-y-2.5">
                    {activePrompt.drawn.map((f) => (
                      <FishCardView
                        key={f.id}
                        species={f.species}
                        points={f.basePoints}
                        highlighted
                        onClick={() => {
                          const res = resolvePrompt(state, { kind: 'planktonbloei', keepFishId: f.id });
                          if (res.error) flashToast(res.error);
                          else {
                            playFishAttract();
                            setState(res.state);
                          }
                        }}
                      />
                    ))}
                  </div>
                </>
              )}

              {activePrompt.kind === 'discard_fish' && activePlayer && (
                <>
                  <h3 className="font-display text-lg font-semibold text-white">
                    Handlimiet vissen (max. 3)
                  </h3>
                  <p className="text-xs text-cyan-100/85">Kies 1 vis om onderop de visstapel terug te leggen.</p>
                  <div className="space-y-2">
                    {activePlayer.handFish.map((f) => (
                      <FishCardView
                        key={f.id}
                        species={f.species}
                        points={f.basePoints}
                        compact
                        onClick={() => {
                          const res = resolvePrompt(state, { kind: 'discard_fish', fishId: f.id });
                          if (res.error) flashToast(res.error);
                          else setState(res.state);
                        }}
                      />
                    ))}
                  </div>
                </>
              )}

              {activePrompt.kind === 'discard_action' && activePlayer && (
                <>
                  <h3 className="font-display text-lg font-semibold text-white">
                    Handlimiet actiekaarten (max. 5)
                  </h3>
                  <p className="text-xs text-cyan-100/85">Kies 1 actiekaart om af te leggen.</p>
                  <div className="space-y-2">
                    {activePlayer.handActions.map((a) => (
                      <ActionCardView
                        key={a.id}
                        type={a.type}
                        playable
                        onClick={() => {
                          const res = resolvePrompt(state, { kind: 'discard_action', cardId: a.id });
                          if (res.error) flashToast(res.error);
                          else setState(res.state);
                        }}
                      />
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        )}

      {/* Final Scoring Breakdown Modal (§17 & §18) */}
      {state.phase === 'finished' && state.finalScores && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl bg-[#062B3D] border border-amber-300/60 shadow-2xl overflow-hidden">
            <div className="px-6 py-4 bg-[#041F2E] border-b border-cyan-400/20 flex items-center justify-between">
              <div>
                <h2 className="font-display text-2xl font-semibold text-amber-300">
                  Eindtelling — Rifrijk
                </h2>
                <p className="text-xs text-cyan-200/80 mt-0.5">
                  Einde door:{' '}
                  {state.endReason === 'seven_fish' ? '7e aangetrokken vis' : 'lege gedekte oceaantegelstapel'}
                  {' · '}Ronde {state.round}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={startNewGame}
                  className="px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-sm cursor-pointer"
                >
                  Opnieuw spelen
                </button>
                <button
                  type="button"
                  onClick={onBack}
                  className="px-4 py-2 rounded-lg border border-cyan-400/30 text-white text-sm cursor-pointer"
                >
                  Lobby
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              <ScoreTrack scores={state.finalScores} title="Eindstand op het 0–60 scorespoor" />

              <div className="overflow-x-auto rounded-xl border border-cyan-400/20">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#041F2E] text-cyan-200">
                    <tr>
                      <th className="px-3 py-2.5">Speler</th>
                      <th className="px-3 py-2.5 text-right">Vis basis</th>
                      <th className="px-3 py-2.5 text-right">Vis bonus</th>
                      <th className="px-3 py-2.5 text-right">Diversiteit</th>
                      <th className="px-3 py-2.5 text-right">Grootste rif</th>
                      <th className="px-3 py-2.5 text-right">Zeldzaam</th>
                      <th className="px-3 py-2.5 text-right">Net-bonus</th>
                      <th className="px-3 py-2.5 text-right">Schade</th>
                      <th className="px-3 py-2.5 text-right">Visnet</th>
                      <th className="px-3 py-2.5 text-right font-bold text-amber-300">Totaal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-cyan-400/10 bg-[#052536]">
                    {state.finalScores.map((s) => {
                      const meta = PLAYER_COLOR_META[s.color];
                      return (
                        <tr key={s.playerId} className={s.isWinner ? 'bg-amber-500/10' : ''}>
                          <td className="px-3 py-2.5 font-semibold text-white whitespace-nowrap">
                            <span className="inline-flex items-center gap-2">
                              <span className="font-mono text-amber-300">#{s.rank}</span>
                              <TurtleMarker color={meta.fill} size={18} />
                              <span>{s.playerName}</span>
                              {s.isWinner && <Trophy className="w-3.5 h-3.5 text-amber-300" />}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums">{s.fishBaseTotal}</td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums">+{s.fishBonusTotal}</td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                            +{s.diversityBonus} ({s.healthyColorCount}kl)
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                            +{s.largestReefBonus} ({s.largestReefSize})
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                            +{s.mostRareFishBonus} ({s.rareFishCount})
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums">+{s.netRemovalBonus}</td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-rose-300">
                            −{s.damagePenalty}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-rose-300">
                            −{s.visnetPenalty}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono font-bold text-base text-amber-300 tabular-nums">
                            {s.total}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="text-[11px] text-cyan-200/70">
                Gelijkstand: (1) meeste zeldzame vissen, (2) meeste aangetrokken vissen in totaal, (3) minste schademarkers in het reservaat.
              </p>
            </div>
          </div>
        </div>
      )}

      <RifrijkRulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </div>
  );
}
