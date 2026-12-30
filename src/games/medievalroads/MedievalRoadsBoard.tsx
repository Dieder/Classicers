import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, RotateCw, ZoomIn, ZoomOut } from 'lucide-react';
import { getTileDef, rotateAnchor } from './tiles';
import {
  getAllValidPlacements,
  getLegalMagicTargets,
  getValidPlacementsForRotation,
} from './topology';
import { GoldIngotSvg, MagicFigureSvg, MeepleFigureSvg, TileSvg } from './TileSvg';
import {
  type CarcassonneState,
  type Direction,
  type MagicFigure,
  type MagicTarget,
  type MeepleKind,
  type MeepleTarget,
  PLAYER_COLORS,
  parseTileKey,
  tileKey,
} from './types';

const TILE_PX = 96;
export const MIN_ZOOM = 0.25;
export const MAX_ZOOM = 2.2;

const MEEPLE_KIND_LABEL: Record<MeepleKind, string> = {
  normal: 'Horige',
  large: 'Grote horige (×2)',
  abbot: 'Abt',
  builder: 'Bouwmeester',
  pig: 'Varken',
};

const MEEPLE_KIND_SHORT: Record<MeepleKind, string> = {
  normal: 'Horige',
  large: 'Groot',
  abbot: 'Abt',
  builder: 'Bouw',
  pig: 'Varken',
};

const FEATURE_SHORT_LABEL: Record<MeepleTarget['featureType'], string> = {
  city: 'Stad',
  road: 'Weg',
  monastery: 'Klooster',
  garden: 'Tuin',
  field: 'Boer',
};

const FEATURE_BADGE_BG: Record<MeepleTarget['featureType'], string> = {
  city: '#7C2D12',
  road: '#44403C',
  monastery: '#713F12',
  garden: '#14532D',
  field: '#166534',
};

interface FloatingPopup {
  id: string;
  x: number;
  y: number;
  text: string;
  color: string;
}

interface CarcassonneBoardProps {
  state: CarcassonneState;
  isHumanTurn: boolean;
  meepleTargets: MeepleTarget[];
  selectedMeepleKind: MeepleKind;
  explicitFigurePick: boolean;
  selectedMagicFigure: MagicFigure;
  goldTargetKeys: string[];
  zoom: number;
  fitTrigger: number;
  remainingCount: number;
  onZoomChange: (next: number) => void;
  onRotateTile: () => void;
  onPlaceTile: (x: number, y: number, rotation?: Direction) => void;
  onPlaceMeepleDirect: (target: MeepleTarget, kind: MeepleKind) => void;
  onRecallAbbot: (meepleId: string) => void;
  onPlaceGold: (targetKey: string) => void;
  onPlaceMagic: (target: MagicTarget) => void;
}

export function CarcassonneBoard({
  state,
  isHumanTurn,
  meepleTargets,
  selectedMeepleKind,
  explicitFigurePick,
  selectedMagicFigure,
  goldTargetKeys,
  zoom,
  fitTrigger,
  remainingCount,
  onZoomChange,
  onRotateTile,
  onPlaceTile,
  onPlaceMeepleDirect,
  onRecallAbbot,
  onPlaceGold,
  onPlaceMagic,
}: CarcassonneBoardProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [viewport, setViewport] = useState({ w: 800, h: 600 });
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  }>({ active: false, startX: 0, startY: 0, origX: 0, origY: 0, moved: false });
  const [hoverSlot, setHoverSlot] = useState<string | null>(null);
  const [openPopoverKey, setOpenPopoverKey] = useState<string | null>(null);
  const [popups, setPopups] = useState<FloatingPopup[]>([]);
  const seenScoreIds = useRef<Set<string>>(new Set());
  const prevFitTriggerRef = useRef<number>(-1);
  const prevViewportRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 });

  const placedList = useMemo(() => Object.values(state.board), [state.board]);

  // Fit entire board (plus margin for valid placement slots & top-left drawn tile overlay)
  const fitBoard = useCallback(() => {
    const el = containerRef.current;
    const vw = el ? el.getBoundingClientRect().width : viewport.w;
    const vh = el ? el.getBoundingClientRect().height : viewport.h;
    if (vw <= 40 || vh <= 40 || placedList.length === 0) return;

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const t of placedList) {
      if (t.x < minX) minX = t.x;
      if (t.x > maxX) maxX = t.x;
      if (t.y < minY) minY = t.y;
      if (t.y > maxY) maxY = t.y;
    }

    // Add 1-tile ring margin so valid adjacent slots are visible too
    const padTiles = 1;
    const boardW = (maxX - minX + 1 + padTiles * 2) * TILE_PX;
    const boardH = (maxY - minY + 1 + padTiles * 2) * TILE_PX;

    const reserveLeft = vw >= 520 ? 116 : 96;
    const reserveRight = 24;
    const reserveTop = 24;
    const reserveBottom = 52;

    const availW = Math.max(160, vw - reserveLeft - reserveRight);
    const availH = Math.max(160, vh - reserveTop - reserveBottom);

    const idealZoom = Math.min(availW / boardW, availH / boardH, 1.08);
    const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number(idealZoom.toFixed(2))));

    // Board world center in pixels relative to tile (0,0) center
    const worldCenterX = ((minX + maxX) / 2) * TILE_PX;
    const worldCenterY = ((minY + maxY) / 2) * TILE_PX;

    // Viewport safe-area center offset relative to actual container center
    const safeOffsetX = (reserveLeft - reserveRight) / 2;
    const safeOffsetY = (reserveTop - reserveBottom) / 2;

    setPan({
      x: Math.round(-worldCenterX * nextZoom + safeOffsetX),
      y: Math.round(-worldCenterY * nextZoom + safeOffsetY),
    });
    onZoomChange(nextZoom);
  }, [placedList, viewport.w, viewport.h, onZoomChange]);

  // Keep viewport size synced & softly keep tiles visible on resize
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect) return;
      const w = Math.round(rect.width);
      const h = Math.round(rect.height);
      const prev = prevViewportRef.current;
      prevViewportRef.current = { w, h };
      setViewport({ w, h });

      // Re-fit smoothly on first real measurement or significant window resize
      if (w > 40 && h > 40) {
        if (prev.w === 0 || prev.h === 0) {
          fitBoard();
        } else if (Math.abs(w - prev.w) > 80 || Math.abs(h - prev.h) > 80) {
          fitBoard();
        }
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [fitBoard]);

  // Respond to explicit fit button / match start
  useEffect(() => {
    if (fitTrigger !== prevFitTriggerRef.current) {
      prevFitTriggerRef.current = fitTrigger;
      fitBoard();
    }
  }, [fitTrigger, fitBoard]);

  // Close inline figure picker when phase/tile changes or Escape pressed
  useEffect(() => {
    setOpenPopoverKey(null);
  }, [state.phase, state.lastPlacedKey, state.currentPlayerIndex]);

  useEffect(() => {
    if (!openPopoverKey) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpenPopoverKey(null);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openPopoverKey]);

  // Spawn floating score popups whenever new score events arrive
  useEffect(() => {
    const fresh: FloatingPopup[] = [];
    for (const ev of state.scoreLog.slice(0, 8)) {
      if (seenScoreIds.current.has(ev.id)) continue;
      seenScoreIds.current.add(ev.id);
      if (ev.x === undefined || ev.y === undefined) continue;
      const pColor = PLAYER_COLORS[state.players[ev.playerIndex]?.color ?? 'red'].light;
      fresh.push({
        id: ev.id,
        x: ev.x,
        y: ev.y,
        text: ev.featureType === 'gold' ? `+${ev.points} ◆` : `+${ev.points}`,
        color: ev.featureType === 'gold' ? '#FDE047' : pColor,
      });
    }
    if (fresh.length > 0) {
      setPopups((prev) => [...prev, ...fresh]);
      const ids = new Set(fresh.map((f) => f.id));
      const timer = setTimeout(() => {
        setPopups((prev) => prev.filter((p) => !ids.has(p.id)));
      }, 2100);
      return () => clearTimeout(timer);
    }
  }, [state.scoreLog, state.players]);

  const hasRiver = state.activeExpansions.includes('river');
  const currentDef = state.currentTileId ? getTileDef(state.currentTileId) : null;
  const enforceRiver = Boolean(hasRiver && currentDef?.source === 'river');

  // Valid placements for current rotation
  const validForCurrentRot = useMemo(() => {
    if (!isHumanTurn || state.phase !== 'place_tile' || !state.currentTileId) return [];
    return getValidPlacementsForRotation(
      state.board,
      state.currentTileId,
      state.currentRotation,
      state.lastRiverBendDir,
      enforceRiver,
    );
  }, [isHumanTurn, state.phase, state.currentTileId, state.currentRotation, state.board, state.lastRiverBendDir, enforceRiver]);

  const validRotSet = useMemo(
    () => new Set(validForCurrentRot.map(([x, y]) => tileKey(x, y))),
    [validForCurrentRot],
  );

  // Slots that are valid in some other rotation (clicking auto-rotates & places)
  const otherRotSlots = useMemo(() => {
    if (!isHumanTurn || state.phase !== 'place_tile' || !state.currentTileId) return new Map<string, Direction>();
    const map = new Map<string, Direction>();
    for (const p of getAllValidPlacements(
      state.board,
      state.currentTileId,
      state.lastRiverBendDir,
      enforceRiver,
    )) {
      const k = tileKey(p.x, p.y);
      if (!validRotSet.has(k) && !map.has(k)) {
        map.set(k, p.rotation);
      }
    }
    return map;
  }, [isHumanTurn, state.phase, state.currentTileId, state.board, state.lastRiverBendDir, enforceRiver, validRotSet]);

  const magicTargets = useMemo(() => {
    if (!isHumanTurn || state.phase !== 'place_magic') return [];
    return getLegalMagicTargets(state, selectedMagicFigure);
  }, [isHumanTurn, state.phase, state, selectedMagicFigure]);

  const activeGoldSet = useMemo(() => new Set(goldTargetKeys), [goldTargetKeys]);

  // Compute exact pixel anchor of any placed meeple
  function getMeepleAnchor(m: CarcassonneState['meeples'][number]): [number, number] {
    const tile = state.board[tileKey(m.x, m.y)];
    if (!tile) return [50, 50];
    const def = getTileDef(tile.defId);
    let raw: [number, number] = [50, 50];
    if (m.featureType === 'city') {
      raw = def.cities.find((c) => c.id === m.localSegmentId)?.anchor ?? [50, 50];
    } else if (m.featureType === 'road') {
      raw = def.roads.find((r) => r.id === m.localSegmentId)?.anchor ?? [50, 50];
    } else if (m.featureType === 'field') {
      raw = def.fields.find((f) => f.id === m.localSegmentId)?.anchor ?? [50, 50];
    }
    return rotateAnchor(raw, tile.rotation);
  }

  function getMagicScreenPos(pos: CarcassonneState['magePos']): { x: number; y: number } | null {
    if (!pos) return null;
    const tile = state.board[tileKey(pos.x, pos.y)];
    if (!tile) return null;
    const def = getTileDef(tile.defId);
    const seg =
      pos.featureType === 'city'
        ? def.cities.find((c) => c.id === pos.localSegmentId)
        : def.roads.find((r) => r.id === pos.localSegmentId);
    const [ax, ay] = seg ? rotateAnchor(seg.anchor, tile.rotation) : [50, 50];
    return {
      x: pos.x * TILE_PX + (ax / 100) * TILE_PX,
      y: pos.y * TILE_PX + (ay / 100) * TILE_PX,
    };
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('[data-board-interactive="true"]')) return;
    setOpenPopoverKey(null);
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.hypot(dx, dy) > 4) dragRef.current.moved = true;
    setPan({ x: dragRef.current.origX + dx, y: dragRef.current.origY + dy });
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (dragRef.current.active) {
      dragRef.current.active = false;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if not captured
      }
    }
  }

  function handleWheel(e: React.WheelEvent<HTMLDivElement>) {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    onZoomChange(Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number((zoom * factor).toFixed(2)))));
  }

  function handlePinClick(target: MeepleTarget) {
    const key = `${target.featureType}-${target.localSegmentId}`;
    // Single legal figure kind: place directly in one click
    if (target.allowedKinds.length === 1) {
      setOpenPopoverKey(null);
      onPlaceMeepleDirect(target, target.allowedKinds[0]);
      return;
    }
    // User explicitly chose a figure in their player card and it's allowed here: place in one click
    if (explicitFigurePick && target.allowedKinds.includes(selectedMeepleKind)) {
      setOpenPopoverKey(null);
      onPlaceMeepleDirect(target, selectedMeepleKind);
      return;
    }
    // Otherwise toggle inline picker directly on the tile so the user picks the figure on the spot
    setOpenPopoverKey((prev) => (prev === key ? null : key));
  }

  const magePx = getMagicScreenPos(state.magePos);
  const witchPx = getMagicScreenPos(state.witchPos);
  const activePlayer = state.players[state.currentPlayerIndex];
  const canRotateNow = isHumanTurn && state.phase === 'place_tile' && Boolean(currentDef);

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onWheel={handleWheel}
      className="relative flex-1 w-full h-full min-h-0 min-w-0 overflow-hidden select-none cursor-grab active:cursor-grabbing touch-none"
      style={{
        backgroundColor: '#2A1D14',
        backgroundImage:
          'radial-gradient(ellipse at 50% 42%, rgba(92, 66, 44, 0.55) 0%, rgba(28, 19, 13, 0.96) 75%), repeating-linear-gradient(90deg, rgba(255,235,205,0.025) 0px, rgba(255,235,205,0.025) 2px, transparent 2px, transparent 48px)',
      }}
    >
      {/* Top-Left Anchored Drawn Tile Card */}
      {state.phase !== 'game_over' && (
        <div
          data-board-interactive="true"
          className="absolute top-3 left-3 z-30 flex flex-col items-center gap-1.5 p-2 rounded-xl bg-[#1A120C]/92 border border-[#7A593C] shadow-2xl backdrop-blur-[2px]"
        >
          <div className="flex items-center justify-between w-full gap-1 px-0.5">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-[#E0B15A]">
              Tegel
            </span>
            <span className="text-[10px] font-mono tabular-nums text-[#D6C3A5]">
              {remainingCount} over
            </span>
          </div>
          {currentDef ? (
            <button
              type="button"
              disabled={!canRotateNow}
              onClick={() => {
                if (canRotateNow) onRotateTile();
              }}
              title={canRotateNow ? 'Klik om te draaien (R)' : 'Huidige tegel'}
              className="relative w-[78px] h-[78px] sm:w-[88px] sm:h-[88px] rounded-lg overflow-hidden border-2 border-[#E0B15A] shadow-md cursor-pointer disabled:cursor-default disabled:opacity-80"
            >
              <TileSvg
                defId={currentDef.id}
                rotation={state.currentRotation}
                size={88}
                className="w-full h-full block"
              />
            </button>
          ) : (
            <div className="w-[78px] h-[78px] sm:w-[88px] sm:h-[88px] rounded-lg bg-[#2A1D14] border border-[#4B3624]" />
          )}
          {canRotateNow && (
            <button
              type="button"
              onClick={onRotateTile}
              className="w-full inline-flex items-center justify-center gap-1 px-2 py-1 rounded-md bg-[#342317] hover:bg-[#4B3321] border border-[#7A593C] text-[11px] font-semibold text-[#F8EED8] cursor-pointer transition-colors"
            >
              <RotateCw className="w-3 h-3" />
              Draai (R)
            </button>
          )}
        </div>
      )}

      {/* Centered zoomable & pannable board plane */}
      <div
        className="absolute left-1/2 top-1/2 will-change-transform"
        style={{
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom}) translate(${-TILE_PX / 2}px, ${-TILE_PX / 2}px)`,
        }}
      >
        {/* 1. Placed Tiles */}
        {placedList.map((tile) => {
          const tk = tileKey(tile.x, tile.y);
          const isLast = state.lastPlacedKey === tk;
          const isGoldTarget = isHumanTurn && state.phase === 'place_gold' && activeGoldSet.has(tk);

          return (
            <div
              key={tk}
              className="absolute"
              style={{
                left: tile.x * TILE_PX,
                top: tile.y * TILE_PX,
                width: TILE_PX,
                height: TILE_PX,
                boxShadow: isLast
                  ? '0 0 0 3px rgba(253, 224, 71, 0.9), 0 8px 18px rgba(0,0,0,0.48)'
                  : '0 4px 10px rgba(0,0,0,0.34)',
                zIndex: isLast ? 4 : 2,
              }}
            >
              <TileSvg defId={tile.defId} rotation={tile.rotation} size={TILE_PX} />

              {/* Gold ingots resting on this tile */}
              {tile.goldCount > 0 && (
                <div className="absolute top-1 left-1 z-10">
                  <GoldIngotSvg count={tile.goldCount} size={26} />
                </div>
              )}

              {/* Gold placement clickable overlay */}
              {isGoldTarget && (
                <button
                  type="button"
                  data-board-interactive="true"
                  onClick={() => onPlaceGold(tk)}
                  title="Plaats 2e goudstaaf hier"
                  className="absolute inset-0 z-20 flex items-center justify-center bg-[#FACC15]/25 hover:bg-[#FACC15]/45 ring-2 ring-[#FDE047] transition-colors cursor-pointer"
                >
                  <span className="px-2 py-1 rounded bg-[#422006]/90 text-[#FEF08A] text-[11px] font-bold shadow">
                    +1 goud
                  </span>
                </button>
              )}
            </div>
          );
        })}

        {/* 2. Valid slots for current rotation */}
        {isHumanTurn &&
          state.phase === 'place_tile' &&
          state.currentTileId &&
          validForCurrentRot.map(([x, y]) => {
            const tk = tileKey(x, y);
            const hovered = hoverSlot === tk;
            return (
              <button
                key={`slot-${tk}`}
                type="button"
                data-board-interactive="true"
                onMouseEnter={() => setHoverSlot(tk)}
                onMouseLeave={() => setHoverSlot((h) => (h === tk ? null : h))}
                onClick={() => onPlaceTile(x, y, state.currentRotation)}
                aria-label={`Plaats tegel op ${x}, ${y}`}
                className="absolute z-10 transition-all cursor-pointer overflow-hidden"
                style={{
                  left: x * TILE_PX,
                  top: y * TILE_PX,
                  width: TILE_PX,
                  height: TILE_PX,
                  border: hovered
                    ? '2.5px solid #FDE047'
                    : '2px dashed rgba(253, 230, 138, 0.78)',
                  backgroundColor: hovered
                    ? 'rgba(253, 224, 71, 0.22)'
                    : 'rgba(253, 230, 138, 0.09)',
                }}
              >
                {hovered && (
                  <div className="opacity-75 pointer-events-none">
                    <TileSvg
                      defId={state.currentTileId!}
                      rotation={state.currentRotation}
                      size={TILE_PX}
                    />
                  </div>
                )}
              </button>
            );
          })}

        {/* 3. Subtle slots that fit in another rotation (clicking auto-rotates & places) */}
        {isHumanTurn &&
          state.phase === 'place_tile' &&
          state.currentTileId &&
          Array.from(otherRotSlots.entries()).map(([tk, fitRot]) => {
            const [x, y] = parseTileKey(tk);
            const hovered = hoverSlot === tk;
            return (
              <button
                key={`alt-${tk}`}
                type="button"
                data-board-interactive="true"
                onMouseEnter={() => setHoverSlot(tk)}
                onMouseLeave={() => setHoverSlot((h) => (h === tk ? null : h))}
                onClick={() => onPlaceTile(x, y, fitRot)}
                title="Klik om automatisch te draaien en te plaatsen"
                className="absolute z-[9] flex items-center justify-center transition-all cursor-pointer overflow-hidden"
                style={{
                  left: x * TILE_PX,
                  top: y * TILE_PX,
                  width: TILE_PX,
                  height: TILE_PX,
                  border: hovered
                    ? '2px solid rgba(134, 239, 172, 0.92)'
                    : '1.5px dotted rgba(255, 255, 255, 0.36)',
                  backgroundColor: hovered
                    ? 'rgba(134, 239, 172, 0.16)'
                    : 'rgba(255, 255, 255, 0.04)',
                }}
              >
                {hovered ? (
                  <div className="opacity-68 pointer-events-none">
                    <TileSvg defId={state.currentTileId!} rotation={fitRot} size={TILE_PX} />
                  </div>
                ) : (
                  <span className="text-[11px] font-semibold text-white/60 pointer-events-none">
                    ↻
                  </span>
                )}
              </button>
            );
          })}

        {/* 4. Placed Meeples & Special Figures (enlarged for crisp board readability) */}
        {state.meeples.map((m) => {
          const [ax, ay] = getMeepleAnchor(m);
          const left = m.x * TILE_PX + (ax / 100) * TILE_PX;
          const top = m.y * TILE_PX + (ay / 100) * TILE_PX;
          const player = state.players[m.playerIndex];
          const canRecall =
            isHumanTurn &&
            state.phase === 'place_meeple' &&
            m.kind === 'abbot' &&
            m.playerIndex === state.currentPlayerIndex;

          const size = m.kind === 'large' ? 42 : m.kind === 'pig' ? 32 : 34;

          return (
            <div
              key={m.id}
              className="absolute z-20 -translate-x-1/2 -translate-y-1/2 pointer-events-auto"
              style={{ left, top }}
            >
              {canRecall ? (
                <button
                  type="button"
                  data-board-interactive="true"
                  onClick={() => onRecallAbbot(m.id)}
                  title="Klik om je Abt terug te halen en direct te scoren"
                  className="relative p-1 rounded-full ring-2 ring-[#FDE047] bg-[#422006]/65 hover:scale-110 transition-transform cursor-pointer"
                >
                  <MeepleFigureSvg color={player.color} kind={m.kind} size={size} />
                </button>
              ) : (
                <div className="pointer-events-none">
                  <MeepleFigureSvg
                    color={player.color}
                    kind={m.kind}
                    size={size}
                    lying={m.featureType === 'field' && (m.kind === 'normal' || m.kind === 'large')}
                  />
                </div>
              )}
            </div>
          );
        })}

        {/* 5. Neutral Mage & Witch figures */}
        {magePx && (
          <div
            className="absolute z-30 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
            style={{ left: magePx.x + 14, top: magePx.y - 12 }}
          >
            <MagicFigureSvg kind="mage" size={36} />
          </div>
        )}
        {witchPx && (
          <div
            className="absolute z-30 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
            style={{ left: witchPx.x - 14, top: witchPx.y - 12 }}
          >
            <MagicFigureSvg kind="witch" size={36} />
          </div>
        )}

        {/* 6. Interactive Mage & Witch target pins */}
        {isHumanTurn &&
          state.phase === 'place_magic' &&
          magicTargets.map((t) => {
            const left = t.x * TILE_PX + (t.anchorX / 100) * TILE_PX;
            const top = t.y * TILE_PX + (t.anchorY / 100) * TILE_PX;
            const isMage = selectedMagicFigure === 'mage';
            return (
              <button
                key={`magic-${t.featureKey}`}
                type="button"
                data-board-interactive="true"
                onClick={() => onPlaceMagic(t)}
                title={`${isMage ? 'Tovenaar' : 'Heks'} plaatsen: ${t.label}`}
                className="absolute z-40 -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center shadow-lg border-2 border-white hover:scale-125 transition-transform cursor-pointer"
                style={{
                  left,
                  top,
                  backgroundColor: isMage ? '#7E22CE' : '#EA580C',
                }}
              >
                <span className="text-[11px] font-bold text-white">{isMage ? 'T' : 'H'}</span>
              </button>
            );
          })}

        {/* 7. Interactive Meeple placement pins directly on the newly placed tile */}
        {isHumanTurn &&
          state.phase === 'place_meeple' &&
          state.lastPlacedKey &&
          meepleTargets.map((target) => {
            const placed = state.board[state.lastPlacedKey!];
            if (!placed) return null;
            const key = `${target.featureType}-${target.localSegmentId}`;
            const isOpen = openPopoverKey === key;
            const left = placed.x * TILE_PX + (target.anchorX / 100) * TILE_PX;
            const top = placed.y * TILE_PX + (target.anchorY / 100) * TILE_PX;
            const isHighlighted = explicitFigurePick
              ? target.allowedKinds.includes(selectedMeepleKind)
              : true;
            const colorHex = PLAYER_COLORS[activePlayer.color].fill;
            const isField = target.featureType === 'field';
            const placePopoverAbove = target.anchorY > 48;

            return (
              <div
                key={`pin-wrap-${key}`}
                className="absolute -translate-x-1/2 -translate-y-1/2"
                style={{
                  left,
                  top,
                  zIndex: isOpen ? 55 : isField ? 42 : 44,
                }}
              >
                <button
                  type="button"
                  data-board-interactive="true"
                  onClick={() => handlePinClick(target)}
                  title={`${target.label} (${target.allowedKinds.map((k) => MEEPLE_KIND_LABEL[k]).join(', ')})`}
                  className={`flex items-center justify-center rounded-full px-1.5 h-6 min-w-[24px] shadow-xl border-2 transition-transform cursor-pointer whitespace-nowrap ${
                    isOpen
                      ? 'scale-115 border-white ring-2 ring-[#FDE047]'
                      : isHighlighted
                        ? 'border-[#FEF08A] hover:scale-115'
                        : 'border-white/55 opacity-75 hover:opacity-100 hover:scale-110'
                  }`}
                  style={{
                    backgroundColor: isHighlighted
                      ? isField
                        ? '#15803D'
                        : colorHex
                      : FEATURE_BADGE_BG[target.featureType],
                  }}
                >
                  <span
                    className="text-[10px] font-bold leading-none"
                    style={{
                      color:
                        isHighlighted && !isField
                          ? PLAYER_COLORS[activePlayer.color].text
                          : '#FFFFFF',
                    }}
                  >
                    {FEATURE_SHORT_LABEL[target.featureType]}
                  </span>
                </button>

                {/* Inline figure-picker popover directly on the tile when multiple kinds are allowed */}
                {isOpen && (
                  <div
                    data-board-interactive="true"
                    className={`absolute left-1/2 -translate-x-1/2 ${
                      placePopoverAbove ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
                    } flex items-center gap-1 p-1 rounded-xl bg-[#1A120C]/95 border-2 border-[#E0B15A] shadow-2xl whitespace-nowrap`}
                    style={{ zIndex: 60 }}
                  >
                    {target.allowedKinds.map((kind) => (
                      <button
                        key={kind}
                        type="button"
                        data-board-interactive="true"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenPopoverKey(null);
                          onPlaceMeepleDirect(target, kind);
                        }}
                        title={MEEPLE_KIND_LABEL[kind]}
                        className="flex flex-col items-center gap-0.5 px-2 py-1 rounded-lg bg-[#2D1F15] hover:bg-[#0F4C35] border border-[#5B432F] hover:border-[#4ADE80] transition-colors cursor-pointer"
                      >
                        <MeepleFigureSvg
                          color={activePlayer.color}
                          kind={kind}
                          size={kind === 'large' ? 24 : 20}
                          lying={isField && (kind === 'normal' || kind === 'large')}
                        />
                        <span className="text-[9px] font-semibold text-[#F8EED8] leading-none">
                          {MEEPLE_KIND_SHORT[kind]}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

        {/* 8. Floating score popups */}
        {popups.map((p) => (
          <div
            key={p.id}
            className="absolute z-50 -translate-x-1/2 -translate-y-1/2 pointer-events-none font-display text-2xl font-bold drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)] animate-bounce"
            style={{
              left: p.x * TILE_PX + TILE_PX / 2,
              top: p.y * TILE_PX + TILE_PX / 2 - 24,
              color: p.color,
            }}
          >
            {p.text}
          </div>
        ))}
      </div>

      {/* Bottom-left subtle controls hint (hidden on tiny widths to avoid crowding zoom bar) */}
      <div className="hidden sm:block absolute left-3 bottom-3 pointer-events-none text-[11px] text-[#EDE3D2]/70 drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">
        Sleep om te verschuiven · Scroll om te zoomen · R om te draaien
      </div>

      {/* Bottom-right Floating Zoom & Fit Controls */}
      <div
        data-board-interactive="true"
        className="absolute right-3 bottom-3 z-30 flex items-center gap-1 p-1 rounded-xl bg-[#1A120C]/92 border border-[#7A593C] shadow-xl backdrop-blur-[2px]"
      >
        <button
          type="button"
          onClick={() => onZoomChange(Math.max(MIN_ZOOM, Number((zoom - 0.14).toFixed(2))))}
          title="Uitzoomen"
          aria-label="Uitzoomen"
          className="p-1.5 rounded-lg hover:bg-[#342317] text-[#F5E8D0] cursor-pointer transition-colors"
        >
          <ZoomOut className="w-4 h-4" />
        </button>
        <span className="text-[11px] font-mono font-semibold tabular-nums text-[#E5D4BA] w-11 text-center">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={() => onZoomChange(Math.min(MAX_ZOOM, Number((zoom + 0.14).toFixed(2))))}
          title="Inzoomen"
          aria-label="Inzoomen"
          className="p-1.5 rounded-lg hover:bg-[#342317] text-[#F5E8D0] cursor-pointer transition-colors"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        <div className="w-px h-5 bg-[#523B2A] mx-0.5" />
        <button
          type="button"
          onClick={fitBoard}
          title="Hele bord passend tonen"
          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-[#2D1F15] hover:bg-[#0F4C35] text-[11px] font-semibold text-[#F8EED8] cursor-pointer transition-colors whitespace-nowrap"
        >
          <Maximize2 className="w-3.5 h-3.5" />
          Passend
        </button>
      </div>
    </div>
  );
}
