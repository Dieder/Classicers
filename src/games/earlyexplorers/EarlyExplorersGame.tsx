import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Anchor,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Award,
  Castle,
  Compass,
  Crown,
  Dices,
  Eye,
  Home,
  Map as MapIcon,
  PencilRuler,
  RotateCcw,
  Shield,
  Shuffle,
  Sparkles,
  Swords,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { GameRoom, RoomVisibility } from '../../types/game';
import { useI18n } from '../../i18n/LanguageContext';
import { recordMatchResult } from '../../lib/firestoreService';
import { UnifiedStartLobby } from '../../components/UnifiedStartLobby';
import { CatanBoard } from './EarlyExplorersBoard';
import { CatanMapEditor } from './EarlyExplorersMapEditor';
import {
  acceptPendingTrade,
  activateKnight,
  buyCityImprovement,
  buyDevCard,
  canAfford,
  canAffordCards,
  cancelKnightMove,
  cancelMoveShip,
  clearLastDevCardEvent,
  clearLastStealEvent,
  computePlayerVp,
  createCatanGame,
  declinePendingTrade,
  diplomatRemoveEdge,
  discardHalfForPlayer,
  endTurn,
  getMovableShipEdges,
  getPlayerTradeRates,
  getTopology,
  getValidCityNodes,
  getValidEdgePlacements,
  getValidSettlementNodes,
  intrigueDisplaceKnight,
  knightChaseRobberOrPirate,
  maritimeTrade,
  moveKnight,
  moveRobberOrPirate,
  pickAqueductResource,
  pickBarbarianTieTrack,
  pickGoldResources,
  placeCityWall,
  placeEdgePiece,
  placeKnight,
  placeMerchant,
  placeSettlement,
  playDevCard,
  playProgressCard,
  promoteKnight,
  proposeDomesticTrade,
  rollDiceAndProduce,
  runCatanAiStep,
  startMoveKnight,
  startMoveShip,
  stealFromPlayer,
  swapInventorTokens,
  upgradeToCity,
} from './engine';
import {
  canKnightChaseRobberOrPirate,
  getAllCardRates,
  getBestSwapCandidatesForInventor,
  getCardCount,
  getIntrigueTargetNodes,
  getOpenEdgeIds,
  getSafeHandLimit,
  getValidCityWallNodes,
  getValidKnightMoveTargets,
  getValidKnightPlacementNodes,
  getValidMerchantHexes,
  totalAllCards,
} from './citiesKnights';
import {
  BarbarianTrackCard,
  CityImprovementsCard,
  EventDieFace,
  ProgressCardsPanel,
} from './EarlyExplorersPanels';
import { OFFICIAL_CATAN_MAPS } from './maps';
import { fetchAllCatanMaps, isCatanAdmin } from './mapStorage';
import {
  ALL_CARD_LIST,
  BUILD_COSTS,
  COMMODITY_LIST,
  PLAYER_COLORS,
  PROGRESS_CARD_META,
  RESOURCE_LIST,
  RESOURCE_META,
  TRACK_LIST,
  TRACK_META,
  type CatanCard,
  type CatanCommodity,
  type CatanGameState,
  type CatanMapDefinition,
  type CatanProgressCard,
  type CatanResource,
} from './types';
import { ResourceIcon } from './ResourceIcon';
import { StealPickerModal, StealRevealModal } from './StealCardModal';

interface CatanGameProps {
  user: User;
  initialPlayers?: number;
  openRooms?: GameRoom[];
  onJoinRoom?: (roomId: string) => void;
  onCreateRoom?: (opts: { maxPlayers: number; visibility: RoomVisibility; inviteEmails?: string[] }) => void;
  creatingRoom?: boolean;
  onBack: () => void;
}

type BuildMode = 'none' | 'road' | 'ship' | 'settlement' | 'city' | 'move_ship' | 'knight' | 'city_wall';

const BOT_NAMES = ['Willem', 'Hendrik', 'Anouk', 'Sofie'];

function playSound(enabled: boolean, freq = 520, duration = 0.08, type: OscillatorType = 'triangle') {
  if (!enabled) return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
    osc.stop(ctx.currentTime + duration);
  } catch {
    // Ignore audio errors in restricted browsers
  }
}

function DieFace({ value, variant }: { value: number; variant: 'yellow' | 'red' }) {
  const pips: Record<number, [number, number][]> = {
    1: [[50, 50]],
    2: [[26, 26], [74, 74]],
    3: [[26, 26], [50, 50], [74, 74]],
    4: [[26, 26], [74, 26], [26, 74], [74, 74]],
    5: [[26, 26], [74, 26], [50, 50], [26, 74], [74, 74]],
    6: [[26, 24], [74, 24], [26, 50], [74, 50], [26, 76], [74, 76]],
  };
  const bg = variant === 'yellow' ? 'bg-[#F5C52B] border-[#B4820A]' : 'bg-[#C62828] border-[#7F1616]';
  const dot = variant === 'yellow' ? 'bg-[#9E1C1C]' : 'bg-[#F5D245]';
  return (
    <div className={`relative w-11 h-11 rounded-lg border-2 shadow-md ${bg}`}>
      {(pips[value] ?? pips[1]).map(([px, py], i) => (
        <span
          key={i}
          className={`absolute w-2.5 h-2.5 rounded-full -translate-x-1/2 -translate-y-1/2 ${dot}`}
          style={{ left: `${px}%`, top: `${py}%` }}
        />
      ))}
    </div>
  );
}

function CostChips({ cost }: { cost: Partial<Record<CatanResource, number>> }) {
  return (
    <span className="inline-flex items-center gap-1 flex-wrap mt-0.5">
      {RESOURCE_LIST.filter((r) => (cost[r] ?? 0) > 0).map((r) => (
        <span
          key={r}
          title={`${cost[r]} ${RESOURCE_META[r].label}`}
          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[11px] font-extrabold border border-black/15"
          style={{ backgroundColor: RESOURCE_META[r].bg, color: RESOURCE_META[r].text }}
        >
          <span>{cost[r]}</span>
          <ResourceIcon resource={r} size={15} />
        </span>
      ))}
    </span>
  );
}

export const CatanGame: React.FC<CatanGameProps> = ({
  user,
  initialPlayers = 3,
  openRooms = [],
  onJoinRoom,
  onCreateRoom,
  creatingRoom = false,
  onBack,
}) => {
  const { t } = useI18n();
  const isAdmin = isCatanAdmin(user);

  const [maps, setMaps] = useState<CatanMapDefinition[]>(OFFICIAL_CATAN_MAPS);
  const [mapsLoading, setMapsLoading] = useState(true);
  const [mapCategory, setMapCategory] = useState<'base' | 'seafarers' | 'custom'>('base');
  const [selectedMapId, setSelectedMapId] = useState<string>(OFFICIAL_CATAN_MAPS[0].id);
  const [playerCount, setPlayerCount] = useState<number>(Math.min(4, Math.max(3, initialPlayers)));
  const [randomizeBoard, setRandomizeBoard] = useState(false);
  const [citiesAndKnights, setCitiesAndKnights] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorReadOnly, setEditorReadOnly] = useState(false);
  const [boardZoom, setBoardZoom] = useState(1);
  const [soundOn, setSoundOn] = useState(true);

  const [state, setState] = useState<CatanGameState | null>(null);
  const [buildMode, setBuildMode] = useState<BuildMode>('none');
  const [pendingDualEdgeId, setPendingDualEdgeId] = useState<string | null>(null);
  const [selectedKnightNodeId, setSelectedKnightNodeId] = useState<string | null>(null);
  const [tradeOpen, setTradeOpen] = useState(false);
  const [domesticGive, setDomesticGive] = useState<Partial<Record<CatanCard, number>>>({});
  const [domesticWant, setDomesticWant] = useState<Partial<Record<CatanCard, number>>>({});
  const [discardSel, setDiscardSel] = useState<Partial<Record<CatanCard, number>>>({});
  const [pendingCardModal, setPendingCardModal] = useState<{
    cardId: number;
    kind: 'yearOfPlenty' | 'monopoly';
  } | null>(null);
  const [pendingProgressModal, setPendingProgressModal] = useState<CatanProgressCard | null>(null);
  const [showAllCardsModal, setShowAllCardsModal] = useState(false);
  const [progCardPick, setProgCardPick] = useState<CatanCard>('grain');
  const [progResPick, setProgResPick] = useState<CatanResource>('ore');
  const [progCommPick, setProgCommPick] = useState<CatanCommodity>('cloth');
  const [alchDice, setAlchDice] = useState<[number, number]>([3, 3]);
  const [plentyPick, setPlentyPick] = useState<[CatanResource, CatanResource]>(['brick', 'lumber']);
  const [monoPick, setMonoPick] = useState<CatanResource>('ore');
  const recordedMatchRef = useRef(false);

  const loadMaps = useCallback(async () => {
    setMapsLoading(true);
    try {
      const list = await fetchAllCatanMaps();
      setMaps(list);
      setSelectedMapId((prev) => (list.some((m) => m.id === prev) ? prev : list[0]?.id ?? OFFICIAL_CATAN_MAPS[0].id));
    } finally {
      setMapsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMaps();
  }, [loadMaps]);

  const selectedMap = useMemo(
    () => maps.find((m) => m.id === selectedMapId) ?? maps[0] ?? OFFICIAL_CATAN_MAPS[0],
    [maps, selectedMapId],
  );

  const startGame = (countOverride?: number) => {
    const count = Math.min(4, Math.max(3, countOverride ?? playerCount));
    recordedMatchRef.current = false;
    setPlayerCount(count);
    const players = [
      { id: user.uid, name: user.displayName?.split(' ')[0] || 'You', isAi: false },
      ...Array.from({ length: count - 1 }).map((_, idx) => ({
        id: `bot-${idx + 1}`,
        name: `${BOT_NAMES[idx % BOT_NAMES.length]} (Bot)`,
        isAi: true,
      })),
    ];
    setState(createCatanGame({ map: selectedMap, players, randomize: randomizeBoard, citiesAndKnights }));
    setBuildMode('none');
    setPendingDualEdgeId(null);
    setSelectedKnightNodeId(null);
    playSound(soundOn, 620, 0.14);
  };

  // Record finished match once
  useEffect(() => {
    if (!state || state.phase !== 'game_over' || state.winnerIndex === null || recordedMatchRef.current) return;
    recordedMatchRef.current = true;
    const humanWon = state.winnerIndex === 0;
    const humanVp = computePlayerVp(state, 0, true);
    void recordMatchResult({
      user,
      gameType: 'catan',
      mode: 'ai',
      difficulty: state.map.name.slice(0, 24),
      opponentName: `${state.players.length - 1} Bot(s)`,
      result: humanWon ? 'win' : 'loss',
      scoreLabel: `${humanVp} / ${state.map.targetVp} VP`,
    });
  }, [state, user]);

  // Automated AI step loop (paused while a steal reveal modal involving the human is open)
  useEffect(() => {
    if (!state || state.phase === 'game_over') return;
    if (
      state.lastStealEvent &&
      (state.lastStealEvent.thiefIndex === 0 || state.lastStealEvent.victimIndex === 0)
    ) {
      return;
    }
    const aiNeedsDiscard =
      state.phase === 'discard' && state.discardPending.some((idx) => state.players[idx]?.isAi);
    const aiNeedsGold =
      state.phase === 'gold_pick' && state.goldPending.some((g) => state.players[g.playerIndex]?.isAi);
    const aiNeedsAqueduct =
      state.phase === 'aqueduct_pick' && state.aqueductPending.some((i) => state.players[i]?.isAi);
    const aiNeedsTie =
      state.phase === 'barbarian_tie_pick' && state.barbarianTiePending.some((i) => state.players[i]?.isAi);
    const aiIsActive = state.players[state.currentPlayerIndex]?.isAi;

    if (!aiNeedsDiscard && !aiNeedsGold && !aiNeedsAqueduct && !aiNeedsTie && !aiIsActive) return;

    const timer = window.setTimeout(() => {
      setState((prev) => (prev ? runCatanAiStep(prev) : prev));
    }, 520);
    return () => window.clearTimeout(timer);
  }, [state]);

  const topo = useMemo(() => (state ? getTopology(state) : null), [state]);

  // Derived interactive overlays for current human player
  const interactive = useMemo(() => {
    const empty = {
      validNodes: new Set<string>(),
      validCityNodes: new Set<string>(),
      validRoadEdges: new Set<string>(),
      validShipEdges: new Set<string>(),
      movableShipEdges: new Set<string>(),
      validRobberHexes: new Set<string>(),
      validKnightNodes: new Set<string>(),
      validWallNodes: new Set<string>(),
      validMerchantHexes: new Set<string>(),
      validInventorHexes: new Set<string>(),
      validDiplomatEdges: new Set<string>(),
      validIntrigueNodes: new Set<string>(),
      highlightedKnightNodes: new Set<string>(),
    };
    if (!state || !topo) return empty;
    const cur = state.currentPlayerIndex;
    if (state.players[cur]?.isAi) return empty;

    if (state.phase === 'setup1_settlement' || state.phase === 'setup2_settlement') {
      return { ...empty, validNodes: new Set(getValidSettlementNodes(state, topo, cur, true)) };
    }
    if (state.phase === 'setup1_road' || state.phase === 'setup2_road') {
      const roadEdges = getValidEdgePlacements(state, topo, cur, 'road', state.lastSetupNodeId);
      const shipEdges = getValidEdgePlacements(state, topo, cur, 'ship', state.lastSetupNodeId);
      return {
        ...empty,
        validRoadEdges: buildMode === 'ship' ? new Set<string>() : new Set(roadEdges),
        validShipEdges: buildMode === 'road' ? new Set<string>() : new Set(shipEdges),
      };
    }
    if (state.phase === 'road_building_1' || state.phase === 'road_building_2') {
      const roadEdges = getValidEdgePlacements(state, topo, cur, 'road');
      const shipEdges = getValidEdgePlacements(state, topo, cur, 'ship');
      return {
        ...empty,
        validRoadEdges: buildMode === 'ship' ? new Set<string>() : new Set(roadEdges),
        validShipEdges: buildMode === 'road' ? new Set<string>() : new Set(shipEdges),
      };
    }
    if (state.phase === 'move_ship_place') {
      return {
        ...empty,
        validShipEdges: new Set(getValidEdgePlacements(state, topo, cur, 'ship')),
      };
    }
    if (state.phase === 'move_robber') {
      const targets = new Set<string>();
      for (const [hk, h] of Object.entries(state.hexes)) {
        if (h.terrain === 'fog') continue;
        if (h.terrain === 'sea') {
          if (state.map.hasPirate && hk !== state.pirateHexKey) targets.add(hk);
        } else if (hk !== state.robberHexKey) {
          targets.add(hk);
        }
      }
      return { ...empty, validRobberHexes: targets };
    }
    if (state.phase === 'place_knight') {
      return { ...empty, validKnightNodes: new Set(getValidKnightPlacementNodes(state, topo, cur)) };
    }
    if (state.phase === 'move_knight_place' && state.movingKnightNodeId) {
      return { ...empty, validKnightNodes: new Set(getValidKnightMoveTargets(state, topo, state.movingKnightNodeId)) };
    }
    if (state.phase === 'place_city_wall') {
      return { ...empty, validWallNodes: new Set(getValidCityWallNodes(state, cur)) };
    }
    if (state.phase === 'place_merchant') {
      return { ...empty, validMerchantHexes: new Set(getValidMerchantHexes(state, topo, cur)) };
    }
    if (state.phase === 'inventor_pick_1' || state.phase === 'inventor_pick_2') {
      return { ...empty, validInventorHexes: new Set(getBestSwapCandidatesForInventor(state)) };
    }
    if (state.phase === 'diplomat_pick') {
      return { ...empty, validDiplomatEdges: new Set(getOpenEdgeIds(state, topo)) };
    }
    if (state.phase === 'intrigue_pick') {
      return { ...empty, validIntrigueNodes: new Set(getIntrigueTargetNodes(state, topo, cur)) };
    }
    if (state.phase === 'main') {
      const ownKnights = state.citiesAndKnights
        ? new Set(
            Object.entries(state.knights)
              .filter(([, k]) => k.playerIndex === cur)
              .map(([nid]) => nid),
          )
        : new Set<string>();
      if (buildMode === 'settlement') {
        return { ...empty, validNodes: new Set(getValidSettlementNodes(state, topo, cur, false)) };
      }
      if (buildMode === 'city') {
        return { ...empty, validCityNodes: new Set(getValidCityNodes(state, cur)) };
      }
      if (buildMode === 'city_wall') {
        return { ...empty, validWallNodes: new Set(getValidCityWallNodes(state, cur)) };
      }
      if (buildMode === 'knight') {
        return { ...empty, validKnightNodes: new Set(getValidKnightPlacementNodes(state, topo, cur)) };
      }
      if (buildMode === 'road') {
        return { ...empty, validRoadEdges: new Set(getValidEdgePlacements(state, topo, cur, 'road')) };
      }
      if (buildMode === 'ship') {
        return { ...empty, validShipEdges: new Set(getValidEdgePlacements(state, topo, cur, 'ship')) };
      }
      if (buildMode === 'move_ship') {
        return { ...empty, movableShipEdges: new Set(getMovableShipEdges(state, topo, cur)) };
      }
      return { ...empty, highlightedKnightNodes: ownKnights };
    }
    return empty;
  }, [state, topo, buildMode]);

  const handleNodeClick = (nodeId: string) => {
    if (!state) return;
    if (state.phase === 'setup1_settlement' || state.phase === 'setup2_settlement' || (state.phase === 'main' && buildMode === 'settlement')) {
      setState(placeSettlement(state, nodeId));
      setBuildMode('none');
      playSound(soundOn, 560, 0.1);
    } else if (state.phase === 'main' && buildMode === 'city') {
      setState(upgradeToCity(state, nodeId));
      setBuildMode('none');
      playSound(soundOn, 700, 0.14);
    } else if (state.phase === 'place_knight' || (state.phase === 'main' && buildMode === 'knight')) {
      setState(placeKnight(state, nodeId));
      setBuildMode('none');
      playSound(soundOn, 580, 0.11);
    } else if (state.phase === 'move_knight_place') {
      setState(moveKnight(state, nodeId));
      playSound(soundOn, 510, 0.11);
    } else if (state.phase === 'place_city_wall' || (state.phase === 'main' && buildMode === 'city_wall')) {
      setState(placeCityWall(state, nodeId));
      setBuildMode('none');
      playSound(soundOn, 460, 0.12);
    }
  };

  const handleKnightClick = (nodeId: string) => {
    if (!state) return;
    if (state.phase === 'intrigue_pick') {
      setState(intrigueDisplaceKnight(state, nodeId));
      return;
    }
    if (state.phase === 'move_knight_place') {
      setState(moveKnight(state, nodeId));
      return;
    }
    if (state.phase === 'main' && state.knights[nodeId]?.playerIndex === state.currentPlayerIndex) {
      setSelectedKnightNodeId((prev) => (prev === nodeId ? null : nodeId));
    }
  };

  const handleEdgeClick = (edgeId: string, kind: 'road' | 'ship' | 'move' | 'both' | 'diplomat') => {
    if (!state) return;
    if (kind === 'diplomat') {
      setState(diplomatRemoveEdge(state, edgeId));
      return;
    }
    if (kind === 'both') {
      setPendingDualEdgeId(edgeId);
      return;
    }
    if (kind === 'move') {
      setState(startMoveShip(state, edgeId));
      setBuildMode('none');
      playSound(soundOn, 480, 0.08);
      return;
    }
    setState(placeEdgePiece(state, edgeId, kind));
    setBuildMode('none');
    setPendingDualEdgeId(null);
    playSound(soundOn, kind === 'ship' ? 430 : 520, 0.09);
  };

  const handleHexClick = (hk: string) => {
    if (!state) return;
    if (state.phase === 'move_robber') {
      setState(moveRobberOrPirate(state, hk));
      playSound(soundOn, 260, 0.16, 'sawtooth');
    } else if (state.phase === 'place_merchant') {
      setState(placeMerchant(state, hk));
      playSound(soundOn, 640, 0.12);
    } else if (state.phase === 'inventor_pick_1' || state.phase === 'inventor_pick_2') {
      setState(swapInventorTokens(state, hk));
      playSound(soundOn, 520, 0.09);
    }
  };

  // Pre-game unified lobby screen
  if (!state) {
    const baseMaps = maps.filter((m) => m.category === 'base');
    const seafarersMaps = maps.filter((m) => m.category === 'seafarers');
    const customMaps = maps.filter((m) => m.category === 'custom');
    const activeCategory: 'base' | 'seafarers' | 'custom' =
      mapCategory === 'custom' && customMaps.length === 0 ? 'base' : mapCategory;
    const visibleMaps =
      activeCategory === 'seafarers'
        ? seafarersMaps
        : activeCategory === 'custom'
          ? customMaps
          : baseMaps;

    const categoryTabs: { id: 'base' | 'seafarers' | 'custom'; label: string; count: number }[] = [
      { id: 'base', label: 'Base Island', count: baseMaps.length },
      { id: 'seafarers', label: 'Sea Expeditions', count: seafarersMaps.length },
      ...(customMaps.length > 0
        ? [{ id: 'custom' as const, label: 'Custom', count: customMaps.length }]
        : []),
    ];

    const renderMapCard = (m: CatanMapDefinition) => {
      const active = m.id === selectedMap.id;
      return (
        <button
          key={m.id}
          type="button"
          onClick={() => setSelectedMapId(m.id)}
          className={`text-left p-2.5 rounded-xl border-2 transition-all cursor-pointer ${
            active
              ? 'bg-[#8C1D18] text-[#FBF2D5] border-[#C89D3C] shadow-lg'
              : 'bg-[#F8EED3]/60 text-[#2E2216] border-[#D2B679] hover:border-[#8C1D18]'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <span className="font-serif font-bold text-sm leading-snug">{m.name}</span>
            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${active ? 'bg-[#E4B33C] text-[#2B1D0B]' : 'bg-[#EFE0B5] text-[#5C3A16]'}`}>
              {m.targetVp} VP
            </span>
          </div>
          <p className={`text-[11px] mt-1 line-clamp-2 ${active ? 'text-[#F5E0AC]' : 'text-[#6A5337]'}`}>
            {m.description}
          </p>
          <div className={`flex flex-wrap gap-1.5 mt-1.5 text-[10px] font-semibold ${active ? 'text-[#FDE68A]' : 'text-[#5C3A16]'}`}>
            <span>{m.hexes.length} hex</span>
            {m.hasShips && <span>• Ships</span>}
            {m.hasPirate && <span>• Pirate</span>}
            {(m.foreignIslandBonus ?? 0) > 0 && <span>• +{m.foreignIslandBonus} VP islands</span>}
          </div>
        </button>
      );
    };

    return (
      <div className="h-full overflow-y-auto bg-[#1B130C] text-[#2B2014] p-2 sm:p-4 flex flex-col items-center">
        <div className="w-full max-w-6xl bg-[#F8EED3] border-4 border-[#B98D3B] rounded-2xl shadow-2xl overflow-hidden shrink-0">
          {/* Compact Crimson Header Banner */}
          <div className="bg-[#8C1D18] text-[#FBF2D5] px-4 py-2 flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#C89D3C]">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onBack}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#691310] hover:bg-[#520E0C] text-xs font-semibold cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                {t.quickGame.back}
              </button>
              <div className="flex items-baseline gap-2">
                <h1 className="font-serif font-extrabold text-lg tracking-wide text-[#F5D042]">CATAN</h1>
                <p className="text-[11px] text-[#F5DFAA]">Base · Sea Expeditions · Cities &amp; Knights</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditorReadOnly(true);
                  setEditorOpen(true);
                }}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#691310] hover:bg-[#520E0C] text-[#FBF2D5] font-bold text-xs border border-[#C89D3C]/50 cursor-pointer"
              >
                <Eye className="w-4 h-4" />
                View Maps
              </button>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setEditorReadOnly(false);
                    setEditorOpen(true);
                  }}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#E4B33C] hover:bg-[#F2C656] text-[#2B1D0B] font-bold text-xs shadow cursor-pointer"
                >
                  <PencilRuler className="w-4 h-4" />
                  Edit Maps (Admin)
                </button>
              )}
            </div>
          </div>

          <div className="p-4 sm:p-5">
            <UnifiedStartLobby
              theme="catan"
              openRooms={openRooms}
              currentUid={user.uid}
              onJoinRoom={(id) => onJoinRoom?.(id)}
              soloMinPlayers={3}
              friendPlayerOptions={[3, 4]}
              creatingRoom={creatingRoom}
              onStartSolo={() => startGame(3)}
              onCreateFriendRoom={(opts) => onCreateRoom?.(opts)}
            >
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-[#6A5337] flex items-center gap-1.5">
                    <MapIcon className="w-4 h-4 text-[#8C1D18]" />
                    1. Choose option & board {mapsLoading ? '(loading...)' : ''}
                  </h2>
                  <div className="inline-flex rounded-lg border border-[#D2B679] bg-[#F8EED3] p-0.5">
                    {categoryTabs.map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          setMapCategory(tab.id);
                          const list =
                            tab.id === 'seafarers'
                              ? seafarersMaps
                              : tab.id === 'custom'
                                ? customMaps
                                : baseMaps;
                          if (list.length > 0 && !list.some((m) => m.id === selectedMapId)) {
                            setSelectedMapId(list[0].id);
                          }
                        }}
                        className={`px-3 py-1 rounded-md text-xs font-bold cursor-pointer transition-colors ${
                          activeCategory === tab.id
                            ? 'bg-[#8C1D18] text-[#FBF2D5]'
                            : 'text-[#5C3A16] hover:bg-[#EFE0B5]'
                        }`}
                      >
                        {tab.label} ({tab.count})
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 items-start">
                  <div className="xl:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-0.5">
                    {visibleMaps.map(renderMapCard)}
                  </div>
                  <div className="xl:col-span-5 space-y-2">
                    <div className="h-48 rounded-xl overflow-hidden border-2 border-[#B98D3B] bg-[#0D6BB0]">
                      <CatanBoard mapDefinition={selectedMap} />
                    </div>
                    <label className="flex items-center gap-2 p-2 rounded-lg border-2 border-[#C89D3C] bg-[#FFF8E4] text-xs font-bold text-[#4A260D] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={citiesAndKnights}
                        onChange={(e) => setCitiesAndKnights(e.target.checked)}
                      />
                      <Swords className="w-4 h-4 text-[#8C1D18] shrink-0" />
                      <div className="leading-tight">
                        <div>Cities &amp; Knights (Steden en Ridders)</div>
                        <div className="text-[10px] font-medium text-[#6A5337]">
                          Commodities, Knights, Barbarians, Progress Cards &amp; Metropolises
                        </div>
                      </div>
                    </label>
                    {selectedMap.allowRandomize && (
                      <label className="flex items-center gap-2 text-xs font-medium text-[#4A341C] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={randomizeBoard}
                          onChange={(e) => setRandomizeBoard(e.target.checked)}
                        />
                        <Shuffle className="w-3.5 h-3.5 text-[#8C1D18]" />
                        Shuffle terrain &amp; number tokens
                      </label>
                    )}
                  </div>
                </div>
              </div>
            </UnifiedStartLobby>
          </div>
        </div>

        {editorOpen && (
          <CatanMapEditor
            user={user}
            maps={maps}
            readOnly={editorReadOnly || !isAdmin}
            initialMapId={selectedMap.id}
            onMapsChanged={loadMaps}
            onClose={() => setEditorOpen(false)}
          />
        )}
      </div>
    );
  }

  // Active Game UI
  const human = state.players[0];
  const curPlayer = state.players[state.currentPlayerIndex];
  const isHumanTurn = state.currentPlayerIndex === 0;
  const tradeRates = topo ? getPlayerTradeRates(state, topo, 0) : { brick: 4, lumber: 4, ore: 4, grain: 4, wool: 4 };
  const allRates = topo ? getAllCardRates(state, tradeRates, 0, topo) : { brick: 4, lumber: 4, ore: 4, grain: 4, wool: 4, cloth: 4, paper: 4, coin: 4 };
  const cardList: CatanCard[] = state.citiesAndKnights ? ALL_CARD_LIST : RESOURCE_LIST;
  const safeLimit = getSafeHandLimit(state, 0);
  const humanNeedsDiscard = state.phase === 'discard' && state.discardPending.includes(0);
  const humanGoldEntry = state.phase === 'gold_pick' ? state.goldPending.find((g) => g.playerIndex === 0) : null;
  const humanDiscardNeed = Math.floor(totalAllCards(human) / 2);
  const discardSelectedCount = cardList.reduce((s, r) => s + (discardSel[r] ?? 0), 0);

  const selectedKnight = selectedKnightNodeId ? state.knights[selectedKnightNodeId] : undefined;
  const activeKnightNode = selectedKnightNodeId && selectedKnight && selectedKnight.playerIndex === 0 ? selectedKnightNodeId : null;

  const phaseBanner = (() => {
    switch (state.phase) {
      case 'setup1_settlement':
        return `${curPlayer.name}: Place a starting settlement`;
      case 'setup2_settlement':
        return state.citiesAndKnights
          ? `${curPlayer.name}: Place your starting city (+resources)`
          : `${curPlayer.name}: Place a starting settlement`;
      case 'setup1_road':
      case 'setup2_road':
        return `${curPlayer.name}: Place a starting road${state.map.hasShips ? ' or ship' : ''}`;
      case 'roll':
        return isHumanTurn ? 'Your turn — Roll the dice!' : `${curPlayer.name} is rolling...`;
      case 'discard':
        return 'Seven rolled! Discard half if over your safe hand limit.';
      case 'move_robber':
        return isHumanTurn
          ? `Click a hex to move the Robber${state.map.hasPirate ? ' or Pirate' : ''}`
          : `${curPlayer.name} is moving the Robber...`;
      case 'steal':
        if (state.stealMode === 'spy') {
          return isHumanTurn
            ? 'Spy: Pick a development/progress card from an opponent'
            : `${curPlayer.name} is spying on a card...`;
        }
        return isHumanTurn
          ? state.stealAllAffected && state.stealCandidates.length > 1
            ? `Pick 1 resource from each affected player (${state.stealCandidates.length} left)`
            : 'Choose an opponent to take 1 resource card'
          : `${curPlayer.name} is stealing...`;
      case 'road_building_1':
        return 'Road Building: Place 1st free road or ship';
      case 'road_building_2':
        return 'Road Building: Place 2nd free road or ship';
      case 'move_ship_pick':
        return 'Click one of your open ships to sail';
      case 'move_ship_place':
        return 'Click a dashed blue sea edge to place your moved ship';
      case 'place_knight':
        return 'Click a highlighted intersection connected to your road or ship to place a Knight';
      case 'move_knight_place':
        return 'Click a highlighted intersection along your road/ship route to move your Knight';
      case 'place_city_wall':
        return 'Click one of your cities without a wall to build a City Wall';
      case 'place_merchant':
        return 'Click a land hex next to your settlement or city to place the Merchant';
      case 'inventor_pick_1':
        return 'Inventor: Pick the 1st number token to swap (no 2, 6, 8, 12)';
      case 'inventor_pick_2':
        return 'Inventor: Pick the 2nd number token to swap';
      case 'diplomat_pick':
        return 'Diplomat: Click an open road or ship to remove';
      case 'intrigue_pick':
        return 'Intrigue: Click an opponent knight on your road/ship route to displace';
      case 'aqueduct_pick':
        return 'Aqueduct: Choose 1 free resource (0 yield on roll)';
      case 'barbarian_tie_pick':
        return 'Barbarians defeated! Tied defender — choose a Progress Card track';
      case 'gold_pick':
        return 'Gold Field produced! Choose resource(s).';
      case 'game_over':
        return `${state.players[state.winnerIndex ?? 0]?.name} wins EarlyExplorers!`;
      default:
        return isHumanTurn
          ? buildMode === 'none'
            ? 'Your turn — Trade, Build, or End Turn'
            : `Select highlighted spot on the board to place ${buildMode.replace('_', ' ')}`
          : `${curPlayer.name} is taking their turn...`;
    }
  })();

  // Compute ONLY affordable bank/maritime trades (includes commodities in Cities & Knights)
  const possibleBankTrades: { give: CatanCard; want: CatanCard; rate: number }[] = [];
  for (const give of cardList) {
    const rate = allRates[give];
    if (getCardCount(human, give) >= rate) {
      for (const want of cardList) {
        if (want !== give) possibleBankTrades.push({ give, want, rate });
      }
    }
  }

  return (
    <div className="h-full min-h-0 w-full overflow-hidden bg-[#1E3354] text-[#F4F6FB] flex flex-col">
      {/* Minimal Single-Line Header Bar */}
      <header className="h-8 bg-[#18315A] text-[#FBF2D5] px-2 border-b border-[#C89D3C] flex items-center justify-between gap-2 shrink-0 overflow-hidden">
        <div className="flex items-center gap-1.5 min-w-0 shrink-0">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#2A4A7C] hover:bg-[#355D99] text-[11px] font-bold cursor-pointer leading-none h-6"
          >
            <ArrowLeft className="w-3 h-3" />
            {t.quickGame.back}
          </button>
          <span className="font-serif font-extrabold text-xs text-[#F5D042] tracking-wide">CATAN</span>
          <span className="hidden sm:inline text-[11px] text-[#E3EAF7] truncate max-w-[200px]">
            {state.map.name}
            {state.citiesAndKnights ? ' · C&K' : ''}
            {` · ${state.map.targetVp} VP`}
          </span>
        </div>
        <div className="px-2.5 py-0.5 rounded-full bg-[#102240] text-[11px] font-semibold text-[#FDE68A] border border-[#C89D3C]/40 truncate min-w-0 max-w-[46%]">
          {phaseBanner}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              setEditorReadOnly(!isAdmin);
              setEditorOpen(true);
            }}
            className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#2A4A7C] hover:bg-[#355D99] text-[11px] font-bold cursor-pointer leading-none h-6"
          >
            {isAdmin ? <PencilRuler className="w-3 h-3 text-[#F5D042]" /> : <Eye className="w-3 h-3" />}
            {isAdmin ? 'Edit Maps' : 'Maps'}
          </button>
          <button
            type="button"
            onClick={() => setSoundOn((v) => !v)}
            className="w-6 h-6 flex items-center justify-center rounded bg-[#2A4A7C] hover:bg-[#355D99] cursor-pointer"
            aria-label="Toggle sound"
          >
            {soundOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setState(null)}
            className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#E4B33C] hover:bg-[#F2C656] text-[#2B1D0B] text-[11px] font-bold cursor-pointer leading-none h-6"
          >
            <RotateCcw className="w-3 h-3" />
            New
          </button>
        </div>
      </header>

      {/* Main 3-Column Classic Layout (Resources + Build & Buy | Board | Players + Dice + Dev + Actions + Log) */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-1.5 p-1.5 overflow-hidden">
        {/* LEFT SIDEBAR: Top-left single-line Resources + Build & Buy */}
        <aside className="w-full lg:w-64 xl:w-72 flex flex-col gap-2 shrink-0 overflow-y-auto">
          {/* Single-Line Symbol Resource Strip (Top Left) */}
          <div
            className="bg-[#142D54] border border-[#3E67A6] rounded-lg px-2 py-1.5 shadow flex items-center justify-between flex-nowrap whitespace-nowrap overflow-x-auto gap-1"
            title={`Hand ${totalAllCards(human)}/${safeLimit}`}
          >
            {RESOURCE_LIST.map((r, i) => {
              const m = RESOURCE_META[r];
              return (
                <React.Fragment key={r}>
                  {i > 0 && <span className="text-[#4F7AB5] text-xs font-light select-none">|</span>}
                  <span
                    className="inline-flex items-center gap-0.5 shrink-0"
                    title={`${m.label}: ${human.resources[r]} (${allRates[r]}:1)`}
                  >
                    <ResourceIcon resource={r} size={15} />
                    <span className="font-mono font-extrabold text-xs text-white tabular-nums">
                      {human.resources[r]}
                    </span>
                  </span>
                </React.Fragment>
              );
            })}
            {state.citiesAndKnights &&
              COMMODITY_LIST.map((cm) => {
                const m = RESOURCE_META[cm];
                return (
                  <React.Fragment key={cm}>
                    <span className="text-[#C89D3C]/70 text-xs font-light select-none">|</span>
                    <span
                      className="inline-flex items-center gap-0.5 shrink-0"
                      title={`${m.label}: ${human.commodities[cm]} (${allRates[cm]}:1)`}
                    >
                      <ResourceIcon resource={cm} size={15} />
                      <span className="font-mono font-extrabold text-xs text-[#FDE68A] tabular-nums">
                        {human.commodities[cm]}
                      </span>
                    </span>
                  </React.Fragment>
                );
              })}
          </div>

          {/* Build & Buy */}
          <div className="bg-[#1C3D70] border border-[#3E67A6] rounded-lg overflow-hidden shadow">
            <div className="px-2.5 py-1 bg-[#142D54] border-b border-[#3E67A6] text-[11px] font-bold uppercase tracking-wider text-[#E8EEF9]">
              Build &amp; Buy:
            </div>
            <div className="divide-y divide-[#2E548C]">
              {(() => {
                const isFreeEdgePhase =
                  isHumanTurn &&
                  (state.phase === 'setup1_road' ||
                    state.phase === 'setup2_road' ||
                    state.phase === 'road_building_1' ||
                    state.phase === 'road_building_2');
                const edgeRestrict =
                  state.phase === 'setup1_road' || state.phase === 'setup2_road' ? state.lastSetupNodeId : null;
                const canFreeRoad =
                  isFreeEdgePhase &&
                  topo != null &&
                  getValidEdgePlacements(state, topo, 0, 'road', edgeRestrict).length > 0;
                const canFreeShip =
                  isFreeEdgePhase &&
                  state.map.hasShips &&
                  topo != null &&
                  getValidEdgePlacements(state, topo, 0, 'ship', edgeRestrict).length > 0;
                const cityCost =
                  state.citiesAndKnights && human.medicineActive ? BUILD_COSTS.medicineCity : BUILD_COSTS.city;
                const rows = [
                  {
                    id: 'city' as BuildMode,
                    label: human.medicineActive && state.citiesAndKnights ? 'City (Med!)' : 'City',
                    icon: <Castle className="w-4 h-4 text-[#FCA5A5]" />,
                    count: human.citiesRemaining,
                    cost: cityCost,
                    canBuy:
                      isHumanTurn &&
                      state.phase === 'main' &&
                      canAfford(human.resources, cityCost) &&
                      human.citiesRemaining > 0 &&
                      getValidCityNodes(state, 0).length > 0,
                    onBuy: () => setBuildMode((m) => (m === 'city' ? 'none' : 'city')),
                  },
                  {
                    id: 'settlement' as BuildMode,
                    label: 'Settlement',
                    icon: <Home className="w-4 h-4 text-[#FDE047]" />,
                    count: human.settlementsRemaining,
                    cost: BUILD_COSTS.settlement,
                    canBuy:
                      isHumanTurn &&
                      state.phase === 'main' &&
                      canAfford(human.resources, BUILD_COSTS.settlement) &&
                      human.settlementsRemaining > 0,
                    onBuy: () => setBuildMode((m) => (m === 'settlement' ? 'none' : 'settlement')),
                  },
                  {
                    id: 'road' as BuildMode,
                    label: 'Road',
                    icon: <Compass className="w-4 h-4 text-[#FDBA74]" />,
                    count: human.roadsRemaining,
                    cost: BUILD_COSTS.road,
                    canBuy:
                      canFreeRoad ||
                      (isHumanTurn &&
                        state.phase === 'main' &&
                        canAfford(human.resources, BUILD_COSTS.road) &&
                        human.roadsRemaining > 0),
                    btnLabel: canFreeRoad ? 'Free' : undefined,
                    onBuy: () => setBuildMode((m) => (m === 'road' ? 'none' : 'road')),
                  },
                  ...(state.map.hasShips
                    ? [
                        {
                          id: 'ship' as BuildMode,
                          label: 'Ship',
                          icon: <Anchor className="w-4 h-4 text-[#7DD3FC]" />,
                          count: human.shipsRemaining,
                          cost: BUILD_COSTS.ship,
                          canBuy:
                            canFreeShip ||
                            (isHumanTurn &&
                              state.phase === 'main' &&
                              canAfford(human.resources, BUILD_COSTS.ship) &&
                              human.shipsRemaining > 0),
                          btnLabel: canFreeShip ? 'Free' : undefined,
                          onBuy: () => setBuildMode((m) => (m === 'ship' ? 'none' : 'ship')),
                        },
                      ]
                    : []),
                  ...(state.citiesAndKnights
                    ? [
                        {
                          id: 'city_wall' as BuildMode,
                          label: 'City Wall',
                          icon: <Shield className="w-4 h-4 text-[#CBD5E1]" />,
                          count: human.cityWallsRemaining,
                          cost: BUILD_COSTS.cityWall,
                          canBuy:
                            isHumanTurn &&
                            state.phase === 'main' &&
                            canAfford(human.resources, BUILD_COSTS.cityWall) &&
                            human.cityWallsRemaining > 0 &&
                            getValidCityWallNodes(state, 0).length > 0,
                          onBuy: () => setBuildMode((m) => (m === 'city_wall' ? 'none' : 'city_wall')),
                        },
                        {
                          id: 'knight' as BuildMode,
                          label: 'Knight',
                          icon: <Swords className="w-4 h-4 text-[#93C5FD]" />,
                          count: human.knightsRemaining[1],
                          cost: BUILD_COSTS.knight,
                          canBuy:
                            isHumanTurn &&
                            state.phase === 'main' &&
                            canAfford(human.resources, BUILD_COSTS.knight) &&
                            human.knightsRemaining[1] > 0 &&
                            topo != null &&
                            getValidKnightPlacementNodes(state, topo, 0).length > 0,
                          onBuy: () => setBuildMode((m) => (m === 'knight' ? 'none' : 'knight')),
                        },
                      ]
                    : [
                        {
                          id: 'none' as BuildMode,
                          label: 'Dev Card',
                          icon: <Sparkles className="w-4 h-4 text-[#C4B5FD]" />,
                          count: state.devDeck.length,
                          cost: BUILD_COSTS.devCard,
                          canBuy:
                            isHumanTurn &&
                            state.phase === 'main' &&
                            canAfford(human.resources, BUILD_COSTS.devCard) &&
                            state.devDeck.length > 0,
                          onBuy: () => {
                            setState(buyDevCard(state));
                            playSound(soundOn, 660, 0.12);
                          },
                        },
                      ]),
                ];

                return rows.map((row) => {
                  const selected = row.id !== 'none' && buildMode === row.id;
                  return (
                    <div
                      key={row.label}
                      className={`p-2 flex items-center justify-between gap-2 ${
                        selected ? 'bg-[#315D9E]' : ''
                      }`}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                          {row.icon}
                          <span>{row.label}</span>
                          <span className="text-[11px] font-mono text-[#BFD4F2]">×{row.count}</span>
                        </div>
                        <CostChips cost={row.cost} />
                      </div>
                      <button
                        type="button"
                        disabled={!row.canBuy}
                        onClick={row.onBuy}
                        className={`px-3 py-1.5 rounded-md text-xs font-bold shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors ${
                          selected
                            ? 'bg-[#F5D042] text-[#2B1D0B]'
                            : 'bg-[#0F2A56] hover:bg-[#1A4280] text-white border border-[#5D88C7]'
                        }`}
                      >
                        {selected ? 'Active' : row.btnLabel ?? 'Buy'}
                      </button>
                    </div>
                  );
                });
              })()}
              {state.map.hasShips && (
                <div className="p-2">
                  <button
                    type="button"
                    disabled={!isHumanTurn || state.phase !== 'main' || state.shipMovedThisTurn || (topo ? getMovableShipEdges(state, topo, 0).length === 0 : true)}
                    onClick={() => setBuildMode((m) => (m === 'move_ship' ? 'none' : 'move_ship'))}
                    className={`w-full py-1.5 px-2 rounded-md text-xs font-bold border cursor-pointer disabled:opacity-40 ${
                      buildMode === 'move_ship'
                        ? 'bg-[#38BDF8] text-[#082F49] border-[#0284C7]'
                        : 'bg-[#102A52] text-[#E0F2FE] border-[#4F7AB5] hover:bg-[#1B3F75]'
                    }`}
                  >
                    Sail Open Ship (Free 1/turn)
                  </button>
                </div>
              )}
            </div>
          </div>

          {state.citiesAndKnights && (
            <CityImprovementsCard
              state={state}
              isHumanTurn={isHumanTurn}
              onUpgrade={(track) => {
                setState(buyCityImprovement(state, track));
                playSound(soundOn, 720, 0.14);
              }}
            />
          )}
        </aside>

        {/* CENTER: Full-Height Board Viewport + Zoom Controls */}
        <main className="relative flex-1 min-w-0 min-h-[380px] rounded-xl overflow-hidden border-2 border-[#3E67A6] bg-[#163B6B] flex flex-col">
          {/* Explicit Road vs Ship toggle when coastal edge allows both */}
          {(() => {
            if (!topo || !isHumanTurn || !state.map.hasShips) return null;
            const isEdgePhase =
              state.phase === 'setup1_road' ||
              state.phase === 'setup2_road' ||
              state.phase === 'road_building_1' ||
              state.phase === 'road_building_2';
            if (!isEdgePhase) return null;
            const restrict = state.phase === 'setup1_road' || state.phase === 'setup2_road' ? state.lastSetupNodeId : null;
            const rCount = getValidEdgePlacements(state, topo, state.currentPlayerIndex, 'road', restrict).length;
            const sCount = getValidEdgePlacements(state, topo, state.currentPlayerIndex, 'ship', restrict).length;
            if (rCount === 0 || sCount === 0) return null;
            return (
              <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 inline-flex items-center gap-1.5 p-1 rounded-xl bg-[#102240]/95 border-2 border-[#C89D3C] shadow-lg">
                <span className="px-2 text-xs font-bold text-[#F5DFAA]">Place:</span>
                <button
                  type="button"
                  onClick={() => setBuildMode('none')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                    buildMode === 'none' ? 'bg-[#E4B33C] text-[#2B1D0B]' : 'text-[#F2E4C4] hover:bg-white/10'
                  }`}
                >
                  Both
                </button>
                <button
                  type="button"
                  onClick={() => setBuildMode('road')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                    buildMode === 'road' ? 'bg-[#FDE047] text-[#3B2608]' : 'text-[#F2E4C4] hover:bg-white/10'
                  }`}
                >
                  <Compass className="w-3.5 h-3.5" /> Road ({rCount})
                </button>
                <button
                  type="button"
                  onClick={() => setBuildMode('ship')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                    buildMode === 'ship' ? 'bg-[#38BDF8] text-[#082F49]' : 'text-[#F2E4C4] hover:bg-white/10'
                  }`}
                >
                  <Anchor className="w-3.5 h-3.5" /> Ship ({sCount})
                </button>
              </div>
            );
          })()}

          {/* Floating Knight Action Bar when player selects one of their knights */}
          {state.citiesAndKnights && isHumanTurn && state.phase === 'main' && activeKnightNode && selectedKnight && topo && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 flex flex-wrap items-center gap-1.5 p-1.5 rounded-xl bg-[#102240]/95 border-2 border-[#C89D3C] shadow-xl">
              <span className="px-2 text-xs font-bold text-[#F5D042] inline-flex items-center gap-1">
                <Swords className="w-3.5 h-3.5" />
                {selectedKnight.strength === 3 ? 'Mighty' : selectedKnight.strength === 2 ? 'Strong' : 'Basic'} Knight
                {selectedKnight.active ? ' (Active)' : ' (Inactive)'}
              </span>
              {!selectedKnight.active && (
                <button
                  type="button"
                  disabled={!canAfford(human.resources, BUILD_COSTS.knightActivate)}
                  onClick={() => {
                    setState(activateKnight(state, activeKnightNode));
                    playSound(soundOn, 600, 0.1);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-bold cursor-pointer"
                >
                  Activate (1 <ResourceIcon resource="grain" size={14} />)
                </button>
              )}
              {selectedKnight.strength < 3 && (
                <button
                  type="button"
                  disabled={
                    selectedKnight.promotedTurn === state.turnNumber ||
                    (selectedKnight.strength === 2 && human.cityImprovements.politics < 3) ||
                    human.knightsRemaining[(selectedKnight.strength + 1) as 2 | 3] <= 0 ||
                    (state.smithPromotionsLeft === 0 && !canAfford(human.resources, BUILD_COSTS.knightPromote))
                  }
                  onClick={() => {
                    setState(promoteKnight(state, activeKnightNode));
                    playSound(soundOn, 680, 0.12);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white text-xs font-bold cursor-pointer"
                >
                  {state.smithPromotionsLeft > 0 ? (
                    `Promote Free (${state.smithPromotionsLeft})`
                  ) : (
                    <>
                      Promote (<ResourceIcon resource="wool" size={13} /><ResourceIcon resource="ore" size={13} />)
                    </>
                  )}
                </button>
              )}
              {selectedKnight.active && selectedKnight.activatedTurn !== state.turnNumber && (
                <>
                  <button
                    type="button"
                    disabled={getValidKnightMoveTargets(state, topo, activeKnightNode).length === 0}
                    onClick={() => {
                      setState(startMoveKnight(state, activeKnightNode));
                      setSelectedKnightNodeId(null);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-[#2B1D0B] text-xs font-bold cursor-pointer"
                  >
                    Move / Displace
                  </button>
                  {canKnightChaseRobberOrPirate(state, topo, activeKnightNode) && (
                    <button
                      type="button"
                      onClick={() => {
                        setState(knightChaseRobberOrPirate(state, activeKnightNode));
                        setSelectedKnightNodeId(null);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                    >
                      Chase Robber/Pirate
                    </button>
                  )}
                </>
              )}
              <button
                type="button"
                onClick={() => setSelectedKnightNodeId(null)}
                className="p-1 rounded-lg hover:bg-white/15 text-[#E3EAF7] cursor-pointer"
                aria-label="Close knight actions"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="flex-1 min-h-0 w-full">
            <CatanBoard
              gameState={state}
              topology={topo ?? undefined}
              validNodes={interactive.validNodes}
              validCityNodes={interactive.validCityNodes}
              validRoadEdges={interactive.validRoadEdges}
              validShipEdges={interactive.validShipEdges}
              movableShipEdges={interactive.movableShipEdges}
              validRobberHexes={interactive.validRobberHexes}
              validKnightNodes={interactive.validKnightNodes}
              validWallNodes={interactive.validWallNodes}
              validMerchantHexes={interactive.validMerchantHexes}
              validInventorHexes={interactive.validInventorHexes}
              validDiplomatEdges={interactive.validDiplomatEdges}
              validIntrigueNodes={interactive.validIntrigueNodes}
              highlightedKnightNodes={interactive.highlightedKnightNodes}
              movingShipEdgeId={state.movingShipEdgeId}
              movingKnightNodeId={state.movingKnightNodeId}
              zoom={boardZoom}
              onNodeClick={handleNodeClick}
              onKnightClick={handleKnightClick}
              onEdgeClick={handleEdgeClick}
              onHexClick={handleHexClick}
            />
          </div>

          {/* Zoom Controls anchored bottom-left (like classic screenshot) */}
          <div className="absolute bottom-2.5 left-2.5 z-20 flex items-center gap-1 bg-[#102240]/90 border border-[#4E7AB8] rounded-lg p-1 shadow-lg">
            <button
              type="button"
              onClick={() => setBoardZoom((z) => Math.max(0.75, +(z - 0.15).toFixed(2)))}
              className="p-1.5 rounded hover:bg-[#23477E] text-white cursor-pointer"
              aria-label="Zoom out"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setBoardZoom(1)}
              className="px-2 py-1 text-[11px] font-mono font-bold text-[#F5D042] hover:bg-[#23477E] rounded cursor-pointer"
              title="Reset zoom"
            >
              {Math.round(boardZoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setBoardZoom((z) => Math.min(2, +(z + 0.15).toFixed(2)))}
              className="p-1.5 rounded hover:bg-[#23477E] text-white cursor-pointer"
              aria-label="Zoom in"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
          </div>
        </main>

        {/* RIGHT SIDEBAR: Players + Barbarians + Dice + Actions + Progress/Dev Cards + Log */}
        <aside className="w-full lg:w-64 xl:w-72 flex flex-col gap-2 shrink-0 overflow-y-auto">
          {/* Players (moved to right side) */}
          <div className="bg-[#1C3D70] border border-[#3E67A6] rounded-lg overflow-hidden shadow">
            <div className="px-2.5 py-1 bg-[#142D54] border-b border-[#3E67A6] text-[11px] font-bold uppercase tracking-wider text-[#E8EEF9] flex items-center justify-between">
              <span>Players:</span>
              <span className="text-[10px] font-mono text-[#BFD4F2]">
                Hand {totalAllCards(human)}/{safeLimit}
              </span>
            </div>
            <div className="p-1.5 space-y-1.5">
              {state.players.map((p, idx) => {
                const c = PLAYER_COLORS[p.colorIndex];
                const vp = computePlayerVp(state, idx, idx === 0 || state.phase === 'game_over');
                const active = idx === state.currentPlayerIndex && state.phase !== 'game_over';
                return (
                  <div
                    key={p.id}
                    className={`rounded-md px-2.5 py-1.5 border transition-colors ${
                      active
                        ? 'bg-[#29569A] border-[#F5C52B] shadow'
                        : 'bg-[#17335E] border-[#2E548C]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="w-3 h-3 rounded-sm border shrink-0"
                          style={{ backgroundColor: c.hex, borderColor: c.dark }}
                        />
                        <span className="text-xs font-bold text-white truncate">{p.name}</span>
                      </div>
                      <span className="font-serif font-extrabold text-sm text-[#F5D042] shrink-0">
                        {vp} VP
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[10px] text-[#C8D8F0]">
                      <span>{totalAllCards(p)} cards</span>
                      {state.citiesAndKnights ? (
                        <>
                          <span className="inline-flex items-center gap-0.5" title="Active knight strength">
                            <Shield className="w-2.5 h-2.5 text-emerald-300" />
                            {Object.values(state.knights)
                              .filter((k) => k.playerIndex === idx && k.active)
                              .reduce((s, k) => s + k.strength, 0)}
                          </span>
                          {p.defenderVp > 0 && (
                            <span className="inline-flex items-center gap-0.5 font-bold text-amber-300" title="Island Defender VP">
                              <Swords className="w-2.5 h-2.5" /> +{p.defenderVp}
                            </span>
                          )}
                          {TRACK_LIST.filter((tr) => state.metropolisOwner[tr]?.playerIndex === idx).map((tr) => (
                            <span
                              key={tr}
                              title={`${TRACK_META[tr].label} Metropolis (+2 VP)`}
                              className="inline-flex items-center gap-0.5 font-bold text-[#FDE047]"
                            >
                              <Crown className="w-2.5 h-2.5" />
                            </span>
                          ))}
                          {state.merchantOwner === idx && (
                            <span className="text-[10px] font-bold text-[#FDE68A]" title="Merchant (+1 VP)">
                              M+1
                            </span>
                          )}
                        </>
                      ) : (
                        <>
                          <span className="inline-flex items-center gap-0.5">
                            <Shield className="w-2.5 h-2.5" /> {p.knightsPlayed}
                          </span>
                          {state.largestArmyOwner === idx && (
                            <span className="inline-flex items-center gap-0.5 font-bold text-[#FCA5A5]" title="Largest Army (+2 VP)">
                              <Shield className="w-2.5 h-2.5 fill-current" /> +2
                            </span>
                          )}
                        </>
                      )}
                      {state.longestRoadOwner === idx && (
                        <span className="inline-flex items-center gap-0.5 font-bold text-[#FDE047]" title="Longest Route (+2 VP)">
                          <Compass className="w-2.5 h-2.5" /> +2
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {state.citiesAndKnights && <BarbarianTrackCard state={state} />}

          {/* Dice Roll Card */}
          <div className="bg-[#F8F5EC] text-[#1E2420] border-2 border-[#C89D3C] rounded-lg p-3 shadow flex flex-col items-center gap-2">
            <div className="text-xs font-bold text-[#5C3A16]">
              {isHumanTurn ? 'Your turn' : `${curPlayer.name}'s turn`}
            </div>
            <div className="flex items-center gap-2">
              <DieFace value={state.dice?.[0] ?? 1} variant="red" />
              <DieFace value={state.dice?.[1] ?? 1} variant="yellow" />
              {state.citiesAndKnights && <EventDieFace value={state.eventDie} />}
              {state.lastRollSum !== null && (
                <span className="font-serif font-extrabold text-2xl text-[#8C1D18] pl-0.5">
                  {state.lastRollSum}
                </span>
              )}
            </div>
            {isHumanTurn && state.phase === 'roll' && (
              <button
                type="button"
                onClick={() => {
                  setState(rollDiceAndProduce(state));
                  playSound(soundOn, 420, 0.12);
                }}
                className="w-full flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#8C1D18] hover:bg-[#6E1612] text-[#F5D042] font-bold text-xs shadow cursor-pointer"
              >
                <Dices className="w-4 h-4" /> Roll Dice
              </button>
            )}
          </div>

          {/* Actions */}
          <div className="bg-[#1C3D70] border border-[#3E67A6] rounded-lg overflow-hidden shadow">
            <div className="px-2.5 py-1 bg-[#142D54] border-b border-[#3E67A6] text-[11px] font-bold uppercase tracking-wider text-[#E8EEF9]">
              Actions:
            </div>
            <div className="p-2 space-y-1.5">
              <button
                type="button"
                disabled={!isHumanTurn || state.phase !== 'main'}
                onClick={() => setTradeOpen(true)}
                className="w-full py-2 px-3 rounded-md bg-[#0F2A56] hover:bg-[#1B4280] border border-[#5D88C7] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                Trade ({possibleBankTrades.length > 0 ? `${possibleBankTrades.length} bank` : 'Bots'})
              </button>
              <button
                type="button"
                disabled={!isHumanTurn || state.phase !== 'main'}
                onClick={() => {
                  setBuildMode('none');
                  setSelectedKnightNodeId(null);
                  setState(endTurn(state));
                }}
                className="w-full py-2 px-3 rounded-md bg-[#2E6B31] hover:bg-[#235426] text-white text-xs font-bold cursor-pointer disabled:opacity-40"
              >
                End Turn
              </button>
              {state.phase === 'move_ship_place' && (
                <button
                  type="button"
                  onClick={() => setState(cancelMoveShip(state))}
                  className="w-full py-1.5 px-3 rounded-md bg-slate-600 text-white text-xs font-bold cursor-pointer"
                >
                  Cancel Move
                </button>
              )}
              {(state.phase === 'move_knight_place' ||
                state.phase === 'place_knight' ||
                state.phase === 'place_city_wall') && (
                <button
                  type="button"
                  onClick={() => setState(cancelKnightMove(state))}
                  className="w-full py-1.5 px-3 rounded-md bg-slate-600 text-white text-xs font-bold cursor-pointer"
                >
                  Cancel Action
                </button>
              )}
            </div>
          </div>

          {state.citiesAndKnights ? (
            <ProgressCardsPanel
              cards={human.progressCards}
              isHumanTurn={isHumanTurn}
              phase={state.phase}
              onShowAll={() => setShowAllCardsModal(true)}
              onPlay={(card) => {
                if (
                  card.kind === 'alchemist' ||
                  card.kind === 'merchantFleet' ||
                  card.kind === 'resourceMonopoly' ||
                  card.kind === 'tradeMonopoly'
                ) {
                  setPendingProgressModal(card);
                } else {
                  setState(playProgressCard(state, card.id));
                  playSound(soundOn, 650, 0.12);
                }
              }}
            />
          ) : (
            <div className="bg-[#1C3D70] border border-[#3E67A6] rounded-lg overflow-hidden shadow">
              <div className="px-2.5 py-1 bg-[#142D54] border-b border-[#3E67A6] flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider text-[#E8EEF9]">
                <span>Development ({human.devCards.length}):</span>
                {human.devCards.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowAllCardsModal(true)}
                    className="px-2 py-0.5 rounded bg-[#2F5DA8] hover:bg-[#3B71C7] text-[10px] font-bold normal-case text-white cursor-pointer"
                  >
                    Show
                  </button>
                )}
              </div>
              <div className="p-2 space-y-1.5">
                {human.devCards.length === 0 ? (
                  <p className="text-[11px] text-[#B8CBE6] text-center py-2">No development cards yet</p>
                ) : (
                  <>
                    {(human.devCards.length > 2 ? human.devCards.slice(0, 2) : human.devCards).map((c) => {
                      const canPlay =
                        !c.played &&
                        c.kind !== 'victoryPoint' &&
                        c.boughtTurn < state.turnNumber &&
                        !state.devCardPlayedThisTurn &&
                        isHumanTurn &&
                        (state.phase === 'main' || state.phase === 'roll');
                      const label =
                        c.kind === 'knight'
                          ? 'Knight'
                          : c.kind === 'roadBuilding'
                            ? 'Road Building'
                            : c.kind === 'yearOfPlenty'
                              ? 'Year of Plenty'
                              : c.kind === 'monopoly'
                                ? 'Monopoly'
                                : '+1 Victory Point';
                      return (
                        <button
                          key={c.id}
                          type="button"
                          disabled={!canPlay}
                          onClick={() => {
                            if (c.kind === 'yearOfPlenty' || c.kind === 'monopoly') {
                              setPendingCardModal({ cardId: c.id, kind: c.kind });
                            } else {
                              setState(playDevCard(state, c.id));
                            }
                          }}
                          className={`w-full px-2.5 py-1.5 rounded-md text-xs font-bold border flex items-center justify-between cursor-pointer disabled:opacity-65 ${
                            c.kind === 'victoryPoint'
                              ? 'bg-[#FEF3C7] border-[#D97706] text-[#78350F]'
                              : c.kind === 'knight'
                                ? 'bg-[#EDE9FE] border-[#7C3AED] text-[#4C1D95]'
                                : 'bg-[#DCFCE7] border-[#16A34A] text-[#14532D]'
                          }`}
                        >
                          <span className="inline-flex items-center gap-1.5">
                            {c.kind === 'knight' ? <Shield className="w-3.5 h-3.5" /> : c.kind === 'victoryPoint' ? <Award className="w-3.5 h-3.5" /> : <Sparkles className="w-3.5 h-3.5" />}
                            {label}
                          </span>
                          <span className="text-[10px] opacity-75">{c.played ? 'used' : canPlay ? 'Play' : ''}</span>
                        </button>
                      );
                    })}
                    {human.devCards.length > 2 && (
                      <button
                        type="button"
                        onClick={() => setShowAllCardsModal(true)}
                        className="w-full py-1.5 rounded-md bg-[#142D54] hover:bg-[#1E437A] border border-[#3E67A6] text-[11px] font-bold text-[#F5D042] cursor-pointer"
                      >
                        Show all ({human.devCards.length} cards)
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          )}

          {/* Log */}
          <div className="bg-[#1C3D70] border border-[#3E67A6] rounded-lg overflow-hidden shadow flex-1 min-h-[110px] flex flex-col">
            <div className="px-2.5 py-1 bg-[#142D54] border-b border-[#3E67A6] text-[11px] font-bold uppercase tracking-wider text-[#E8EEF9]">
              Log:
            </div>
            <ul className="p-2 space-y-1 text-[11px] text-[#DCE6F7] overflow-y-auto flex-1 max-h-48">
              {[...state.log].reverse().slice(0, 14).map((line, i) => (
                <li key={i} className="leading-snug border-b border-[#2B4E84] pb-0.5 last:border-b-0">
                  {line}
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>

      {/* Steal Opponent Card Picker Modal */}
      {state.phase === 'steal' && isHumanTurn && (
        <StealPickerModal
          state={state}
          onPickCard={(victimIdx, card) => {
            setState(stealFromPlayer(state, victimIdx, false, card));
            playSound(soundOn, 360, 0.14);
          }}
        />
      )}

      {/* Animated 3D Card-Flip Reveal Modal (shown when human steals or is stolen from) */}
      {state.lastStealEvent &&
        (state.lastStealEvent.thiefIndex === 0 || state.lastStealEvent.victimIndex === 0) && (
          <StealRevealModal
            event={state.lastStealEvent}
            state={state}
            onClose={() => setState(clearLastStealEvent(state))}
          />
        )}

      {/* Prominent banner when an opponent plays a development card */}
      {state.lastDevCardEvent && state.lastDevCardEvent.playerIndex !== 0 && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 w-[92vw] max-w-md bg-[#1C2722] text-[#FAF5E8] border-2 border-amber-400 rounded-2xl shadow-2xl px-4 py-3 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-400/20 border border-amber-400/60 flex items-center justify-center text-amber-300 shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                Ontwikkelingskaart gespeeld
              </div>
              <div className="text-sm font-bold leading-snug">
                {state.lastDevCardEvent.playerName}: {state.lastDevCardEvent.cardName}
              </div>
              <div className="text-xs text-[#D5CEBF] mt-0.5 leading-snug">
                {state.lastDevCardEvent.detail}
              </div>
            </div>
          </div>
          <button
            type="button"
            aria-label="Sluiten"
            onClick={() => setState(clearLastDevCardEvent(state))}
            className="p-1.5 rounded-lg hover:bg-white/10 text-[#D5CEBF] hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Show All Development / Progress Cards Popup */}
      {showAllCardsModal && (
        <div
          className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4"
          onClick={() => setShowAllCardsModal(false)}
        >
          <div
            className="bg-[#F8EED3] text-[#2B2014] border-4 border-[#B98D3B] rounded-2xl p-5 max-w-lg w-full max-h-[85vh] flex flex-col space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#D2B679] pb-2">
              <h3 className="font-serif font-extrabold text-xl text-[#8C1D18]">
                {state.citiesAndKnights
                  ? `Your Progress Cards (${human.progressCards.length})`
                  : `Your Development Cards (${human.devCards.length})`}
              </h3>
              <button
                type="button"
                onClick={() => setShowAllCardsModal(false)}
                className="px-2.5 py-1 rounded-md bg-[#E8D5A8] hover:bg-[#DEC48C] text-xs font-bold text-[#3B2A18] cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="overflow-y-auto space-y-2 pr-1">
              {state.citiesAndKnights ? (
                human.progressCards.length === 0 ? (
                  <p className="text-xs text-[#6A5337] text-center py-4">No progress cards yet.</p>
                ) : (
                  human.progressCards.map((card) => {
                    const meta = PROGRESS_CARD_META[card.kind];
                    const tMeta = TRACK_META[card.track];
                    const canPlay =
                      !card.revealed &&
                      isHumanTurn &&
                      (card.kind === 'alchemist' ? state.phase === 'roll' : state.phase === 'main');
                    return (
                      <div
                        key={card.id}
                        className="rounded-xl border-2 p-3 flex items-center justify-between gap-3"
                        style={{ backgroundColor: tMeta.bg, borderColor: tMeta.border, color: tMeta.text }}
                      >
                        <div className="min-w-0">
                          <div className="font-serif font-bold text-sm flex items-center gap-1.5">
                            {card.revealed ? (
                              <Award className="w-4 h-4 shrink-0" />
                            ) : (
                              <Sparkles className="w-4 h-4 shrink-0" />
                            )}
                            <span>{meta.label}</span>
                            <span className="text-[10px] font-sans font-bold uppercase tracking-wide opacity-75">
                              · {tMeta.label}
                            </span>
                          </div>
                          <p className="text-xs opacity-90 mt-0.5 leading-snug">{meta.desc}</p>
                        </div>
                        {card.revealed ? (
                          <span className="text-[11px] font-bold px-2.5 py-1 rounded-md bg-white/60 shrink-0">
                            +1 VP
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={!canPlay}
                            onClick={() => {
                              setShowAllCardsModal(false);
                              if (
                                card.kind === 'alchemist' ||
                                card.kind === 'merchantFleet' ||
                                card.kind === 'resourceMonopoly' ||
                                card.kind === 'tradeMonopoly'
                              ) {
                                setPendingProgressModal(card);
                              } else {
                                setState(playProgressCard(state, card.id));
                                playSound(soundOn, 650, 0.12);
                              }
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#142D54] hover:bg-[#1E437A] disabled:opacity-40 text-white text-xs font-bold shrink-0 cursor-pointer disabled:cursor-not-allowed"
                          >
                            Play
                          </button>
                        )}
                      </div>
                    );
                  })
                )
              ) : human.devCards.length === 0 ? (
                <p className="text-xs text-[#6A5337] text-center py-4">No development cards yet.</p>
              ) : (
                human.devCards.map((c) => {
                  const canPlay =
                    !c.played &&
                    c.kind !== 'victoryPoint' &&
                    c.boughtTurn < state.turnNumber &&
                    !state.devCardPlayedThisTurn &&
                    isHumanTurn &&
                    (state.phase === 'main' || state.phase === 'roll');
                  const label =
                    c.kind === 'knight'
                      ? 'Knight'
                      : c.kind === 'roadBuilding'
                        ? 'Road Building'
                        : c.kind === 'yearOfPlenty'
                          ? 'Year of Plenty'
                          : c.kind === 'monopoly'
                            ? 'Monopoly'
                            : '+1 Victory Point';
                  const desc =
                    c.kind === 'knight'
                      ? 'Move the robber/pirate & steal 1 resource from an adjacent opponent.'
                      : c.kind === 'roadBuilding'
                        ? 'Build 2 free roads or ships.'
                        : c.kind === 'yearOfPlenty'
                          ? 'Take any 2 resources from the bank.'
                          : c.kind === 'monopoly'
                            ? 'Take all copies of 1 chosen resource from every opponent.'
                            : 'Secret +1 Victory Point toward winning the game.';
                  const statusLabel = c.played
                    ? 'Used'
                    : c.kind === 'victoryPoint'
                      ? '+1 VP'
                      : c.boughtTurn >= state.turnNumber
                        ? 'Next turn'
                        : state.devCardPlayedThisTurn
                          ? '1/turn'
                          : !isHumanTurn
                            ? 'Wait'
                            : '';
                  return (
                    <div
                      key={c.id}
                      className={`rounded-xl border-2 p-3 flex items-center justify-between gap-3 ${
                        c.kind === 'victoryPoint'
                          ? 'bg-[#FEF3C7] border-[#D97706] text-[#78350F]'
                          : c.kind === 'knight'
                            ? 'bg-[#EDE9FE] border-[#7C3AED] text-[#4C1D95]'
                            : 'bg-[#DCFCE7] border-[#16A34A] text-[#14532D]'
                      } ${c.played ? 'opacity-60' : ''}`}
                    >
                      <div className="min-w-0">
                        <div className="font-serif font-bold text-sm flex items-center gap-1.5">
                          {c.kind === 'knight' ? (
                            <Shield className="w-4 h-4 shrink-0" />
                          ) : c.kind === 'victoryPoint' ? (
                            <Award className="w-4 h-4 shrink-0" />
                          ) : (
                            <Sparkles className="w-4 h-4 shrink-0" />
                          )}
                          <span>{label}</span>
                        </div>
                        <p className="text-xs opacity-90 mt-0.5 leading-snug">{desc}</p>
                      </div>
                      {canPlay ? (
                        <button
                          type="button"
                          onClick={() => {
                            setShowAllCardsModal(false);
                            if (c.kind === 'yearOfPlenty' || c.kind === 'monopoly') {
                              setPendingCardModal({ cardId: c.id, kind: c.kind });
                            } else {
                              setState(playDevCard(state, c.id));
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#8C1D18] hover:bg-[#6E1612] text-[#F5D042] text-xs font-bold shrink-0 cursor-pointer"
                        >
                          Play
                        </button>
                      ) : (
                        <span className="text-[11px] font-bold px-2.5 py-1 rounded-md bg-white/60 shrink-0">
                          {statusLabel}
                        </span>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Dual Road vs Ship Picker Modal (when coastal edge allows both) */}
      {pendingDualEdgeId && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-[#F8EED3] text-[#2B2014] border-4 border-[#B98D3B] rounded-2xl p-5 max-w-xs w-full space-y-3 text-center">
            <h3 className="font-serif font-bold text-lg text-[#8C1D18]">Road or Ship?</h3>
            <p className="text-xs text-[#5C4326]">This coastal edge can hold either a road or a ship:</p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setState(placeEdgePiece(state, pendingDualEdgeId, 'road'));
                  setPendingDualEdgeId(null);
                  setBuildMode('none');
                  playSound(soundOn, 520, 0.09);
                }}
                className="py-3 rounded-xl bg-[#FDE047] hover:bg-[#FACC15] border-2 border-[#B4820A] text-[#3B2608] font-bold text-sm flex flex-col items-center gap-1 cursor-pointer"
              >
                <Compass className="w-5 h-5" />
                Road
              </button>
              <button
                type="button"
                onClick={() => {
                  setState(placeEdgePiece(state, pendingDualEdgeId, 'ship'));
                  setPendingDualEdgeId(null);
                  setBuildMode('none');
                  playSound(soundOn, 430, 0.09);
                }}
                className="py-3 rounded-xl bg-[#38BDF8] hover:bg-[#0EA5E9] border-2 border-[#0284C7] text-[#082F49] font-bold text-sm flex flex-col items-center gap-1 cursor-pointer"
              >
                <Anchor className="w-5 h-5" />
                Ship
              </button>
            </div>
            <button
              type="button"
              onClick={() => setPendingDualEdgeId(null)}
              className="w-full py-1.5 rounded-lg bg-[#E0CFA0] text-xs font-bold cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Discard Half Modal */}
      {humanNeedsDiscard && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-[#F8EED3] text-[#2B2014] border-4 border-[#B98D3B] rounded-2xl p-5 max-w-sm w-full space-y-3">
            <h3 className="font-serif font-bold text-lg text-[#8C1D18]">Discard {humanDiscardNeed} Card(s)</h3>
            <p className="text-xs text-[#5C4326]">
              Safe limit: {safeLimit} · Selected: {discardSelectedCount} / {humanDiscardNeed}
            </p>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {cardList.map((r) => {
                const count = getCardCount(human, r);
                return (
                  <div key={r} className="flex items-center justify-between text-xs font-bold">
                    <span className="inline-flex items-center gap-1.5">
                      <ResourceIcon resource={r} size={18} />
                      {RESOURCE_META[r].label} ({count})
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setDiscardSel((p) => ({ ...p, [r]: Math.max(0, (p[r] ?? 0) - 1) }))}
                        className="w-6 h-6 rounded bg-[#E0CFA0] cursor-pointer"
                      >-</button>
                      <span className="w-4 text-center">{discardSel[r] ?? 0}</span>
                      <button
                        onClick={() =>
                          setDiscardSel((p) => ({
                            ...p,
                            [r]: Math.min(count, (p[r] ?? 0) + 1),
                          }))
                        }
                        className="w-6 h-6 rounded bg-[#E0CFA0] cursor-pointer"
                      >+</button>
                    </div>
                  </div>
                );
              })}
            </div>
            <button
              onClick={() => {
                setState(discardHalfForPlayer(state, 0, discardSel));
                setDiscardSel({});
              }}
              className="w-full py-2.5 rounded-lg bg-[#8C1D18] text-[#F5D042] font-bold cursor-pointer"
            >
              Confirm Discard
            </button>
          </div>
        </div>
      )}

      {/* Gold Field Resource Pick Modal */}
      {humanGoldEntry && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-[#F8EED3] border-4 border-[#B98D3B] rounded-2xl p-5 max-w-sm w-full space-y-3">
            <h3 className="font-serif font-bold text-lg text-[#8C1D18]">Gold Field! Pick {humanGoldEntry.count} resource(s)</h3>
            <div className="grid grid-cols-2 gap-2">
              {RESOURCE_LIST.map((r) => (
                <button
                  key={r}
                  onClick={() => setState(pickGoldResources(state, 0, r))}
                  className="py-2 rounded-lg font-bold text-sm border border-black/20 cursor-pointer inline-flex items-center justify-center gap-1.5"
                  style={{ backgroundColor: RESOURCE_META[r].bg, color: RESOURCE_META[r].text }}
                >
                  <ResourceIcon resource={r} size={20} />
                  +1 {RESOURCE_META[r].label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Dev Card Choice Modal */}
      {pendingCardModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-[#F8EED3] border-4 border-[#B98D3B] rounded-2xl p-5 max-w-sm w-full space-y-3">
            <h3 className="font-serif font-bold text-lg text-[#8C1D18]">
              {pendingCardModal.kind === 'monopoly' ? 'Monopoly — Pick Resource' : 'Year of Plenty — Pick 2'}
            </h3>
            {pendingCardModal.kind === 'monopoly' ? (
              <select
                value={monoPick}
                onChange={(e) => setMonoPick(e.target.value as CatanResource)}
                className="w-full p-2 rounded border border-[#B98D3B] bg-white"
              >
                {RESOURCE_LIST.map((r) => (
                  <option key={r} value={r}>{RESOURCE_META[r].label}</option>
                ))}
              </select>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={plentyPick[0]}
                  onChange={(e) => setPlentyPick([e.target.value as CatanResource, plentyPick[1]])}
                  className="p-2 rounded border border-[#B98D3B] bg-white"
                >
                  {RESOURCE_LIST.map((r) => <option key={r} value={r}>{RESOURCE_META[r].label}</option>)}
                </select>
                <select
                  value={plentyPick[1]}
                  onChange={(e) => setPlentyPick([plentyPick[0], e.target.value as CatanResource])}
                  className="p-2 rounded border border-[#B98D3B] bg-white"
                >
                  {RESOURCE_LIST.map((r) => <option key={r} value={r}>{RESOURCE_META[r].label}</option>)}
                </select>
              </div>
            )}
            <div className="flex gap-2">
              <button
                onClick={() => {
                  setState(
                    playDevCard(state, pendingCardModal.cardId, {
                      monopolyResource: monoPick,
                      plentyResources: plentyPick,
                    }),
                  );
                  setPendingCardModal(null);
                }}
                className="flex-1 py-2 rounded-lg bg-[#8C1D18] text-[#F5D042] font-bold cursor-pointer"
              >
                Play Card
              </button>
              <button
                onClick={() => setPendingCardModal(null)}
                className="px-4 py-2 rounded-lg bg-[#E0CFA0] font-bold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Maritime & Domestic Trade Modal */}
      {tradeOpen && (() => {
        const activeHarbors: string[] = [];
        for (const c of cardList) {
          if (allRates[c] === 2) activeHarbors.push(`2:1 ${RESOURCE_META[c].label}`);
          else if (allRates[c] === 3 && !activeHarbors.includes('3:1 Any')) activeHarbors.push('3:1 Any');
        }
        const giveEntries = cardList.filter((c) => (domesticGive[c] ?? 0) > 0);
        const wantEntries = cardList.filter((c) => (domesticWant[c] ?? 0) > 0);
        const canOfferCards = giveEntries.length > 0 && wantEntries.length > 0 && canAffordCards(human, domesticGive);
        const bankMatchesOffer =
          giveEntries.length === 1 &&
          wantEntries.length === 1 &&
          giveEntries[0] !== wantEntries[0] &&
          (domesticWant[wantEntries[0]] ?? 0) === 1 &&
          (domesticGive[giveEntries[0]] ?? 0) === allRates[giveEntries[0]];
        const pending = state.pendingTrade;

        return (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div className="bg-[#F8EED3] text-[#2B2014] border-4 border-[#B98D3B] rounded-2xl p-5 max-w-md w-full space-y-3.5 max-h-[92vh] overflow-y-auto">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-serif font-bold text-lg text-[#8C1D18] leading-tight">
                    Trade {state.citiesAndKnights ? 'Cards & Commodities' : 'Resources'}
                  </h3>
                  <p className="text-[11px] text-[#5C4326] mt-0.5">
                    {activeHarbors.length > 0
                      ? `Harbors: ${activeHarbors.join(' · ')}`
                      : 'Default Bank rate: 4:1 (build at a harbor for 3:1 or 2:1)'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTradeOpen(false)}
                  className="p-1 rounded-lg hover:bg-[#E0CFA0] text-[#5C3A16] cursor-pointer"
                  aria-label="Close trade"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Section 1: Bank & Harbor Trades */}
              <section className="bg-[#FFFDF5] border border-[#D2B679] rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="font-bold text-xs text-[#5C3A16]">Bank &amp; Harbor Trades</div>
                  <span className="text-[11px] font-bold text-[#0F69A8]">
                    {possibleBankTrades.length} available
                  </span>
                </div>

                {possibleBankTrades.length === 0 ? (
                  <p className="text-xs text-[#6A5337] bg-[#F8EED3]/60 border border-dashed border-[#CDB27A] rounded-lg p-2.5 text-center">
                    No bank trades available yet. Hold enough of one item for a 4:1 bank, 3:1 harbor, or 2:1 harbor trade.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-44 overflow-y-auto pr-0.5">
                    {possibleBankTrades.map(({ give, want, rate }) => (
                      <button
                        key={`${give}-${want}`}
                        type="button"
                        onClick={() => {
                          setState(maritimeTrade(state, give, want));
                          playSound(soundOn, 560, 0.08);
                        }}
                        className="w-full px-3 py-1.5 rounded-lg border border-[#B98D3B] bg-[#FFFDF5] hover:bg-[#E8F1F8] hover:border-[#0F69A8] flex items-center justify-between gap-2 transition-colors cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2 text-xs font-bold">
                          <span
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-black/15"
                            style={{ backgroundColor: RESOURCE_META[give].bg, color: RESOURCE_META[give].text }}
                          >
                            <span>{rate}×</span>
                            <ResourceIcon resource={give} size={17} />
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-[#0F69A8]" />
                          <span
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-black/15"
                            style={{ backgroundColor: RESOURCE_META[want].bg, color: RESOURCE_META[want].text }}
                          >
                            <span>1×</span>
                            <ResourceIcon resource={want} size={17} />
                          </span>
                        </span>
                        <span className={`text-[10px] font-bold px-2 py-1 rounded text-white shrink-0 ${rate === 2 ? 'bg-[#15803D]' : rate === 3 ? 'bg-[#0F69A8]' : 'bg-[#64748B]'}`}>
                          {rate === 2 ? '2:1 Harbor' : rate === 3 ? '3:1 Harbor' : '4:1 Bank'}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </section>

              {/* Pending / Result Player Trade Banner */}
              {pending && pending.fromPlayerIndex === 0 && (
                <section
                  className={`rounded-xl p-3 border-2 space-y-2 text-xs ${
                    pending.status === 'pending'
                      ? 'bg-[#ECFDF5] border-[#16A34A] text-[#14532D]'
                      : pending.status === 'accepted' || pending.status === 'bank'
                        ? 'bg-[#EFF6FF] border-[#2563EB] text-[#1E3A8A]'
                        : 'bg-[#FEF2F2] border-[#DC2626] text-[#7F1D1D]'
                  }`}
                >
                  {pending.status === 'pending' && (
                    <>
                      <div className="font-bold">Opponents accepted your offer! Choose who to trade with:</div>
                      <div className="flex flex-wrap gap-1.5">
                        {(pending.acceptedPlayers ?? []).map((idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              setState(acceptPendingTrade(state, idx));
                              playSound(soundOn, 660, 0.12);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white font-bold cursor-pointer"
                          >
                            Trade with {state.players[idx].name}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => setState(declinePendingTrade(state))}
                          className="px-2.5 py-1.5 rounded-lg bg-white border border-[#86EFAC] text-[#166534] font-bold cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </>
                  )}
                  {pending.status === 'accepted' && (
                    <div className="font-bold">
                      Trade completed with {state.players[pending.acceptedBy ?? 0]?.name}!
                    </div>
                  )}
                  {pending.status === 'bank' && (
                    <div className="font-bold">
                      Fulfilled directly by Bank/Harbor rate!
                    </div>
                  )}
                  {pending.status === 'rejected' && (
                    <div className="font-bold">
                      No other players had the requested cards or accepted this turn&apos;s offer.
                    </div>
                  )}
                </section>
              )}

              {/* Section 2: Propose 1 Trade to Other Players */}
              <section className="bg-[#FFFDF5] border border-[#D2B679] rounded-xl p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-xs text-[#5C3A16]">Propose Player Trade (1 per turn)</div>
                  {state.tradeProposedThisTurn && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#E0CFA0] text-[#5C3A16]">
                      Used this turn
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[#6A5337]">
                  If the bank does not meet these conditions, other players holding your requested items can accept. You must hold every item you give.
                </p>
                <div className="grid grid-cols-2 gap-3 text-[11px]">
                  <div>
                    <div className="font-bold mb-1">You Give:</div>
                    {cardList.map((r) => {
                      const have = getCardCount(human, r);
                      return (
                        <div key={r} className="flex items-center justify-between mb-1">
                          <span className={`inline-flex items-center gap-1 ${have === 0 ? 'opacity-45' : ''}`}>
                            <ResourceIcon resource={r} size={15} />
                            <span className="truncate">{RESOURCE_META[r].label}</span>
                            <span className="text-[10px] text-[#6A5337]">({have})</span>
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => setDomesticGive((p) => ({ ...p, [r]: Math.max(0, (p[r] ?? 0) - 1) }))}
                              className="w-5 h-5 bg-[#E0CFA0] rounded cursor-pointer font-bold"
                            >-</button>
                            <span className="w-3 text-center font-bold">{domesticGive[r] ?? 0}</span>
                            <button
                              type="button"
                              disabled={(domesticGive[r] ?? 0) >= have}
                              onClick={() => setDomesticGive((p) => ({ ...p, [r]: Math.min(have, (p[r] ?? 0) + 1) }))}
                              className="w-5 h-5 bg-[#E0CFA0] rounded cursor-pointer font-bold disabled:opacity-35"
                            >+</button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <div>
                    <div className="font-bold mb-1">You Want:</div>
                    {cardList.map((r) => (
                      <div key={r} className="flex items-center justify-between mb-1">
                        <span className="inline-flex items-center gap-1">
                          <ResourceIcon resource={r} size={15} />
                          <span className="truncate">{RESOURCE_META[r].label}</span>
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => setDomesticWant((p) => ({ ...p, [r]: Math.max(0, (p[r] ?? 0) - 1) }))}
                            className="w-5 h-5 bg-[#E0CFA0] rounded cursor-pointer font-bold"
                          >-</button>
                          <span className="w-3 text-center font-bold">{domesticWant[r] ?? 0}</span>
                          <button
                            type="button"
                            onClick={() => setDomesticWant((p) => ({ ...p, [r]: (p[r] ?? 0) + 1 }))}
                            className="w-5 h-5 bg-[#E0CFA0] rounded cursor-pointer font-bold"
                          >+</button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!canOfferCards || (state.tradeProposedThisTurn && !bankMatchesOffer)}
                  onClick={() => {
                    setState(proposeDomesticTrade(state, { give: domesticGive, want: domesticWant }));
                    setDomesticGive({});
                    setDomesticWant({});
                    playSound(soundOn, 500, 0.09);
                  }}
                  className="w-full py-2 rounded-lg bg-[#2E6B31] hover:bg-[#245627] text-white font-bold text-xs cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {bankMatchesOffer
                    ? 'Execute Bank/Harbor Trade'
                    : state.tradeProposedThisTurn
                      ? 'Already Proposed This Turn (1/turn)'
                      : 'Propose Trade to Players'}
                </button>
              </section>

              <button
                type="button"
                onClick={() => setTradeOpen(false)}
                className="w-full py-2 rounded-lg bg-[#E0CFA0] font-bold text-xs cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        );
      })()}

      {/* Progress Card Choice Modal (C&K) */}
      {pendingProgressModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-[#F8EED3] text-[#2B2014] border-4 border-[#B98D3B] rounded-2xl p-5 max-w-sm w-full space-y-3">
            <h3 className="font-serif font-bold text-lg text-[#8C1D18]">
              {PROGRESS_CARD_META[pendingProgressModal.kind].label}
            </h3>
            <p className="text-xs text-[#5C4326]">{PROGRESS_CARD_META[pendingProgressModal.kind].desc}</p>

            {pendingProgressModal.kind === 'alchemist' && (
              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs font-bold space-y-1">
                  <span className="text-[#9E1C1C]">Red Die (event)</span>
                  <select
                    value={alchDice[0]}
                    onChange={(e) => setAlchDice([Number(e.target.value), alchDice[1]])}
                    className="w-full p-2 rounded border border-[#B98D3B] bg-white"
                  >
                    {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </label>
                <label className="text-xs font-bold space-y-1">
                  <span className="text-[#9E6B0A]">Yellow Die</span>
                  <select
                    value={alchDice[1]}
                    onChange={(e) => setAlchDice([alchDice[0], Number(e.target.value)])}
                    className="w-full p-2 rounded border border-[#B98D3B] bg-white"
                  >
                    {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </label>
              </div>
            )}

            {pendingProgressModal.kind === 'merchantFleet' && (
              <div className="grid grid-cols-2 gap-1.5">
                {ALL_CARD_LIST.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setProgCardPick(c)}
                    className={`py-2 px-2 rounded-lg text-xs font-bold border inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                      progCardPick === c ? 'ring-2 ring-[#8C1D18] border-[#8C1D18]' : 'border-black/20'
                    }`}
                    style={{ backgroundColor: RESOURCE_META[c].bg, color: RESOURCE_META[c].text }}
                  >
                    <ResourceIcon resource={c} size={18} />
                    {RESOURCE_META[c].label}
                  </button>
                ))}
              </div>
            )}

            {pendingProgressModal.kind === 'resourceMonopoly' && (
              <div className="grid grid-cols-2 gap-1.5">
                {RESOURCE_LIST.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setProgResPick(r)}
                    className={`py-2 px-2 rounded-lg text-xs font-bold border inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                      progResPick === r ? 'ring-2 ring-[#8C1D18] border-[#8C1D18]' : 'border-black/20'
                    }`}
                    style={{ backgroundColor: RESOURCE_META[r].bg, color: RESOURCE_META[r].text }}
                  >
                    <ResourceIcon resource={r} size={18} />
                    {RESOURCE_META[r].label}
                  </button>
                ))}
              </div>
            )}

            {pendingProgressModal.kind === 'tradeMonopoly' && (
              <div className="grid grid-cols-3 gap-1.5">
                {COMMODITY_LIST.map((cm) => (
                  <button
                    key={cm}
                    type="button"
                    onClick={() => setProgCommPick(cm)}
                    className={`py-2 px-2 rounded-lg text-xs font-bold border inline-flex flex-col items-center gap-1 cursor-pointer ${
                      progCommPick === cm ? 'ring-2 ring-[#8C1D18] border-[#8C1D18]' : 'border-black/20'
                    }`}
                    style={{ backgroundColor: RESOURCE_META[cm].bg, color: RESOURCE_META[cm].text }}
                  >
                    <ResourceIcon resource={cm} size={20} />
                    {RESOURCE_META[cm].label}
                  </button>
                ))}
              </div>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setState(
                    playProgressCard(state, pendingProgressModal.id, {
                      alchemistDice: alchDice,
                      targetCard: progCardPick,
                      targetResource: progResPick,
                      targetCommodity: progCommPick,
                    }),
                  );
                  setPendingProgressModal(null);
                  playSound(soundOn, 650, 0.12);
                }}
                className="flex-1 py-2 rounded-lg bg-[#8C1D18] text-[#F5D042] font-bold text-xs cursor-pointer"
              >
                Play Card
              </button>
              <button
                type="button"
                onClick={() => setPendingProgressModal(null)}
                className="px-4 py-2 rounded-lg bg-[#E0CFA0] font-bold text-xs cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Aqueduct Modal (Science Lv 3+) */}
      {state.phase === 'aqueduct_pick' && state.aqueductPending.includes(0) && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-[#F8EED3] text-[#2B2014] border-4 border-[#15803D] rounded-2xl p-5 max-w-sm w-full space-y-3">
            <h3 className="font-serif font-bold text-lg text-[#14532D]">Aqueduct — Choose 1 Free Resource</h3>
            <p className="text-xs text-[#5C4326]">You produced no resources on this roll:</p>
            <div className="grid grid-cols-2 gap-2">
              {RESOURCE_LIST.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setState(pickAqueductResource(state, 0, r))}
                  className="py-2 rounded-lg font-bold text-sm border border-black/20 cursor-pointer inline-flex items-center justify-center gap-1.5"
                  style={{ backgroundColor: RESOURCE_META[r].bg, color: RESOURCE_META[r].text }}
                >
                  <ResourceIcon resource={r} size={20} />
                  +1 {RESOURCE_META[r].label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Barbarian Tie Progress Card Track Modal */}
      {state.phase === 'barbarian_tie_pick' && state.barbarianTiePending.includes(0) && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-[#F8EED3] text-[#2B2014] border-4 border-[#C89D3C] rounded-2xl p-5 max-w-sm w-full space-y-3">
            <h3 className="font-serif font-bold text-lg text-[#8C1D18]">Barbarians Defeated!</h3>
            <p className="text-xs text-[#5C4326]">You tied as strongest defender — pick a Progress Card deck:</p>
            <div className="grid grid-cols-3 gap-2">
              {TRACK_LIST.map((tr) => {
                const tm = TRACK_META[tr];
                return (
                  <button
                    key={tr}
                    type="button"
                    onClick={() => setState(pickBarbarianTieTrack(state, 0, tr))}
                    className="py-3 px-2 rounded-xl border-2 font-bold text-xs cursor-pointer"
                    style={{ backgroundColor: tm.bg, borderColor: tm.border, color: tm.text }}
                  >
                    {tm.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Victory Modal */}
      {state.phase === 'game_over' && (
        <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4">
          <div className="bg-[#F8EED3] border-4 border-[#C89D3C] rounded-2xl p-6 max-w-sm w-full text-center space-y-4 shadow-2xl">
            <Award className="w-12 h-12 mx-auto text-[#C89D3C]" />
            <h2 className="font-serif font-extrabold text-2xl text-[#8C1D18]">
              {state.players[state.winnerIndex ?? 0]?.name} Wins!
            </h2>
            <div className="space-y-1 text-sm">
              {state.players.map((p, i) => (
                <div key={p.id} className="flex justify-between px-3 py-1 rounded bg-[#FFFDF5] border border-[#D2B679]">
                  <span className="font-bold">{p.name}</span>
                  <span className="font-serif font-extrabold text-[#8C1D18]">{computePlayerVp(state, i, true)} VP</span>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => startGame()}
                className="flex-1 py-2.5 rounded-lg bg-[#8C1D18] text-[#F5D042] font-bold cursor-pointer"
              >
                Play Again
              </button>
              <button
                onClick={() => setState(null)}
                className="flex-1 py-2.5 rounded-lg bg-[#E0CFA0] font-bold cursor-pointer"
              >
                Choose Map
              </button>
            </div>
          </div>
        </div>
      )}
      {editorOpen && (
        <CatanMapEditor
          user={user}
          maps={maps}
          readOnly={editorReadOnly || !isAdmin}
          initialMapId={state.map.id}
          onMapsChanged={loadMaps}
          onClose={() => setEditorOpen(false)}
        />
      )}
    </div>
  );
};
