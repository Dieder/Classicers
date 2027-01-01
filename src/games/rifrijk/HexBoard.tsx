import { useMemo, useRef, useState } from 'react';
import { Maximize2, ZoomIn, ZoomOut } from 'lucide-react';
import { PLAYER_COLOR_META, TILE_META, getTileArtUrl } from './constants';
import { getValidExploreCoords, hexKey, hexPolygonPoints, hexToPixel } from './hex';
import { CoralToken, FishIcon, HazardBadge, ShieldIcon, TileEmblem } from './TokenIcons';
import type { BoardTile, HexCoord, RifrijkState } from './types';

const HEX_SIZE = 78;

interface HexBoardProps {
  state: RifrijkState;
  activePlayerId: string;
  highlightedExploreCoords?: HexCoord[];
  highlightedTileKeys?: Set<string>;
  highlightedCoralIds?: Set<string>;
  selectedTileKey?: string | null;
  highlightColor?: 'emerald' | 'amber' | 'cyan' | 'rose' | 'violet';
  onTileClick?: (tile: BoardTile) => void;
  onExploreCoordClick?: (coord: HexCoord) => void;
  onCoralClick?: (tile: BoardTile, coralId: string) => void;
  onHazardClick?: (hazardCardId: string) => void;
  highlightedHazardIds?: Set<string>;
}

const HIGHLIGHT_STROKE: Record<string, string> = {
  emerald: '#34D399',
  amber: '#FBBF24',
  cyan: '#22D3EE',
  rose: '#FB7185',
  violet: '#C084FC',
};

export function HexBoard({
  state,
  activePlayerId,
  highlightedExploreCoords = [],
  highlightedTileKeys,
  highlightedCoralIds,
  selectedTileKey,
  highlightColor = 'emerald',
  onTileClick,
  onExploreCoordClick,
  onCoralClick,
  onHazardClick,
  highlightedHazardIds,
}: HexBoardProps) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ x: number; y: number; px: number; py: number } | null>(null);

  const tiles = useMemo(() => Object.values(state.tiles), [state.tiles]);

  const ghostCoords = highlightedExploreCoords;
  const allCoordsForBounds = useMemo(() => {
    const base = tiles.map((t) => ({ q: t.q, r: t.r }));
    const extras =
      ghostCoords.length > 0 ? ghostCoords : getValidExploreCoords(state.tiles, activePlayerId).slice(0, 2);
    return [...base, ...extras];
  }, [tiles, ghostCoords, state.tiles, activePlayerId]);

  const bounds = useMemo(() => {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const c of allCoordsForBounds) {
      const p = hexToPixel(c.q, c.r, HEX_SIZE);
      minX = Math.min(minX, p.x - HEX_SIZE * 1.25);
      maxX = Math.max(maxX, p.x + HEX_SIZE * 1.25);
      minY = Math.min(minY, p.y - HEX_SIZE * 1.25);
      maxY = Math.max(maxY, p.y + HEX_SIZE * 1.25);
    }
    if (!Number.isFinite(minX)) {
      return { x: -250, y: -210, w: 500, h: 420 };
    }
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  }, [allCoordsForBounds]);

  const viewBox = useMemo(() => {
    const cx = bounds.x + bounds.w / 2 - pan.x / zoom;
    const cy = bounds.y + bounds.h / 2 - pan.y / zoom;
    const w = bounds.w / zoom;
    const h = bounds.h / zoom;
    return `${(cx - w / 2).toFixed(1)} ${(cy - h / 2).toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`;
  }, [bounds, zoom, pan]);

  const playerMap = useMemo(() => new Map(state.players.map((p) => [p.id, p])), [state.players]);

  const coveredIds = useMemo(() => {
    const set = new Set<string>();
    for (const p of state.players) {
      for (const id of p.papegaaivisTargets) set.add(id);
    }
    return set;
  }, [state.players]);

  const strokeAccent = HIGHLIGHT_STROKE[highlightColor] ?? '#34D399';

  return (
    <div
      className="relative w-full h-full overflow-hidden select-none bg-[#042334]"
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest('button,[data-interactive="true"]')) return;
        dragRef.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
        (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!dragRef.current) return;
        const dx = e.clientX - dragRef.current.x;
        const dy = e.clientY - dragRef.current.y;
        setPan({ x: dragRef.current.px + dx * 0.9, y: dragRef.current.py + dy * 0.9 });
      }}
      onPointerUp={() => {
        dragRef.current = null;
      }}
      onWheel={(e) => {
        e.preventDefault();
        setZoom((z) => Math.min(2.2, Math.max(0.55, z + (e.deltaY < 0 ? 0.12 : -0.12))));
      }}
    >
      {/* Sunlit ocean backdrop with subtle underwater rays */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse at 50% 18%, rgba(14,165,233,0.34) 0%, rgba(7,68,94,0.68) 42%, rgba(3,21,31,1) 100%)',
        }}
      />
      <div
        className="absolute inset-0 pointer-events-none opacity-25"
        style={{
          backgroundImage:
            'linear-gradient(125deg, transparent 15%, rgba(186,230,253,0.22) 28%, transparent 40%, transparent 56%, rgba(125,211,252,0.18) 66%, transparent 78%)',
        }}
      />

      <svg viewBox={viewBox} className="relative w-full h-full block">
        <defs>
          <filter id="rrHexGlow" x="-30%" y="-30%" width="160%" height="160%">
            <feDropShadow dx="0" dy="0" stdDeviation="5" floodColor={strokeAccent} floodOpacity="0.92" />
          </filter>
          <filter id="rrTileShadow" x="-18%" y="-18%" width="136%" height="145%">
            <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="#010D14" floodOpacity="0.72" />
          </filter>
          <radialGradient id="rrCentralOcean" cx="50%" cy="40%" r="65%">
            <stop offset="0%" stopColor="#0EA5E9" />
            <stop offset="52%" stopColor="#0C4A6E" />
            <stop offset="100%" stopColor="#062235" />
          </radialGradient>
          <linearGradient id="rrTileScrim" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgba(3,21,31,0.68)" />
            <stop offset="30%" stopColor="rgba(3,21,31,0.08)" />
            <stop offset="68%" stopColor="rgba(3,21,31,0.18)" />
            <stop offset="100%" stopColor="rgba(3,21,31,0.72)" />
          </linearGradient>
          <linearGradient id="rrGoldStar" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="60%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#B45309" />
          </linearGradient>
          {(Object.keys(TILE_META) as (keyof typeof TILE_META)[]).map((tt) => (
            <linearGradient key={tt} id={`rrTile_${tt}`} x1="0" y1="0" x2="0.8" y2="1">
              <stop offset="0%" stopColor={TILE_META[tt].fill} />
              <stop offset="100%" stopColor={TILE_META[tt].fillAlt} />
            </linearGradient>
          ))}
          {/* Exact clipPath per hex tile for razor-sharp illustrated artwork */}
          {tiles.map((tile) => {
            const p = hexToPixel(tile.q, tile.r, HEX_SIZE);
            return (
              <clipPath key={`clip_${tile.key}`} id={`rrClip_${tile.key.replace(/[^a-zA-Z0-9_]/g, '_')}`}>
                <polygon points={hexPolygonPoints(p.x, p.y, HEX_SIZE - 4)} />
              </clipPath>
            );
          })}
        </defs>

        {/* Ghost placement hexes for Verkennen */}
        {ghostCoords.map((c) => {
          const p = hexToPixel(c.q, c.r, HEX_SIZE);
          return (
            <g
              key={`ghost_${hexKey(c.q, c.r)}`}
              data-interactive="true"
              className="cursor-pointer group"
              onClick={() => onExploreCoordClick?.(c)}
            >
              <polygon
                points={hexPolygonPoints(p.x, p.y, HEX_SIZE - 4)}
                fill="rgba(52, 211, 153, 0.18)"
                stroke="#34D399"
                strokeWidth="3.2"
                strokeDasharray="9 5"
              />
              <circle cx={p.x} cy={p.y - 6} r="13" fill="rgba(16,185,129,0.28)" stroke="#6EE7B7" strokeWidth="1.5" />
              <text x={p.x} y={p.y - 1} textAnchor="middle" fontSize="16" fontWeight="800" fill="#ECFDF5">
                +
              </text>
              <text x={p.x} y={p.y + 21} textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#A7F3D0">
                Plaats
              </text>
            </g>
          );
        })}

        {/* Placed illustrated board hex tiles */}
        {tiles.map((tile) => {
          const p = hexToPixel(tile.q, tile.r, HEX_SIZE);
          const meta = TILE_META[tile.type];
          const artUrl = getTileArtUrl(tile.type);
          const owner = tile.ownerId ? playerMap.get(tile.ownerId) : null;
          const ownerColor = owner ? PLAYER_COLOR_META[owner.color].fill : null;
          const isProtected = owner?.shieldTileKey === tile.key;
          const hazards = state.activeHazards.filter((h) => h.tileKey === tile.key);
          const isHighlighted = Boolean(highlightedTileKeys?.has(tile.key));
          const isSelected = selectedTileKey === tile.key;
          const safeId = tile.key.replace(/[^a-zA-Z0-9_]/g, '_');

          // Coral slot positions (bottom arc inside hex)
          const coralSlots = [
            { x: p.x - 33, y: p.y + 21 },
            { x: p.x - 11.5, y: p.y + 33 },
            { x: p.x + 11.5, y: p.y + 33 },
            { x: p.x + 33, y: p.y + 21 },
          ];

          return (
            <g
              key={tile.key}
              data-interactive="true"
              className={isHighlighted || onTileClick ? 'cursor-pointer' : ''}
              onClick={() => onTileClick?.(tile)}
              filter={isHighlighted ? 'url(#rrHexGlow)' : 'url(#rrTileShadow)'}
            >
              {/* Bevelled base rim */}
              <polygon
                points={hexPolygonPoints(p.x, p.y, HEX_SIZE - 1)}
                fill="#02131D"
                stroke={isHighlighted ? strokeAccent : isSelected ? '#FDE047' : meta.stroke}
                strokeWidth={isHighlighted || isSelected ? 4.8 : 2.6}
              />

              {/* Clipped illustrated habitat artwork */}
              <g clipPath={`url(#rrClip_${safeId})`}>
                {artUrl ? (
                  <>
                    <image
                      href={artUrl}
                      x={p.x - HEX_SIZE}
                      y={p.y - HEX_SIZE}
                      width={HEX_SIZE * 2}
                      height={HEX_SIZE * 2}
                      preserveAspectRatio="xMidYMid slice"
                    />
                    <rect
                      x={p.x - HEX_SIZE}
                      y={p.y - HEX_SIZE}
                      width={HEX_SIZE * 2}
                      height={HEX_SIZE * 2}
                      fill="url(#rrTileScrim)"
                    />
                  </>
                ) : (
                  <>
                    <rect
                      x={p.x - HEX_SIZE}
                      y={p.y - HEX_SIZE}
                      width={HEX_SIZE * 2}
                      height={HEX_SIZE * 2}
                      fill="url(#rrCentralOcean)"
                    />
                    {/* Compass rosette rings on neutral central tile */}
                    <circle cx={p.x} cy={p.y} r="44" fill="none" stroke="rgba(186,230,253,0.22)" strokeWidth="1.4" strokeDasharray="5 4" />
                    <circle cx={p.x} cy={p.y} r="28" fill="none" stroke="rgba(186,230,253,0.3)" strokeWidth="1.2" />
                  </>
                )}
              </g>

              {/* Specular inner rim highlight */}
              <polygon
                points={hexPolygonPoints(p.x, p.y, HEX_SIZE - 5)}
                fill="none"
                stroke="rgba(255,255,255,0.28)"
                strokeWidth="1.2"
              />

              {/* Ownership inner colored ring */}
              {ownerColor && (
                <polygon
                  points={hexPolygonPoints(p.x, p.y, HEX_SIZE - 8.5)}
                  fill="none"
                  stroke={ownerColor}
                  strokeWidth="4.2"
                  opacity="0.95"
                />
              )}

              {/* Subtle protected shield aura */}
              {isProtected && (
                <polygon
                  points={hexPolygonPoints(p.x, p.y, HEX_SIZE - 12)}
                  fill="rgba(45,212,191,0.18)"
                  stroke="#5EEAD4"
                  strokeWidth="2.4"
                  strokeDasharray="7 3"
                />
              )}

              {/* Top wooden/glass habitat plaque */}
              <g transform={`translate(${p.x}, ${p.y - 42})`}>
                <rect
                  x="-41"
                  y="-10.5"
                  width="82"
                  height="19"
                  rx="9.5"
                  fill="rgba(4, 24, 38, 0.86)"
                  stroke={meta.stroke}
                  strokeWidth="1.2"
                />
                <text
                  y="2.5"
                  textAnchor="middle"
                  fontSize="9.5"
                  fontWeight="800"
                  fill="#F8FAFC"
                  letterSpacing="0.2"
                >
                  {meta.shortLabel}
                  {tile.tileNumber !== null ? ` #${String(tile.tileNumber).padStart(2, '0')}` : ''}
                </text>
              </g>

              {/* Center emblem (only on neutral central tile) OR glossy fish portrait medallion */}
              {tile.fish ? (
                <g transform={`translate(${p.x}, ${p.y - 7})`}>
                  <circle
                    r="24"
                    fill="#041F2E"
                    stroke={
                      tile.fish.category === 'zeldzaam'
                        ? '#E879F9'
                        : tile.fish.category === 'bijzonder'
                          ? '#38BDF8'
                          : '#FDBA74'
                    }
                    strokeWidth="2.8"
                  />
                  <foreignObject x="-22" y="-22" width="44" height="44">
                    <div className="w-full h-full flex items-center justify-center">
                      <FishIcon species={tile.fish.species} size={42} />
                    </div>
                  </foreignObject>
                  {/* Gleaming golden star score badge */}
                  <circle cx="19" cy="-16" r="10.5" fill="url(#rrGoldStar)" stroke="#041F2E" strokeWidth="1.8" />
                  <text
                    x="19"
                    y="-12.2"
                    textAnchor="middle"
                    fontSize="10.5"
                    fontWeight="900"
                    fill="#0F172A"
                    fontFamily="monospace"
                  >
                    {tile.fish.basePoints}
                  </text>
                </g>
              ) : tile.type === 'central' ? (
                <foreignObject x={p.x - 20} y={p.y - 22} width="40" height="40">
                  <div className="w-full h-full flex items-center justify-center">
                    <TileEmblem type="central" size={34} />
                  </div>
                </foreignObject>
              ) : null}

              {/* Sculpted 3D coral medallions (max 4 per tile) */}
              {tile.corals.map((c, idx) => {
                const slot = coralSlots[idx];
                const isCoralHL = Boolean(highlightedCoralIds?.has(c.id));
                return (
                  <g
                    key={c.id}
                    data-interactive="true"
                    transform={`translate(${slot.x}, ${slot.y})`}
                    className={isCoralHL ? 'cursor-pointer' : ''}
                    onClick={(e) => {
                      if (isCoralHL && onCoralClick) {
                        e.stopPropagation();
                        onCoralClick(tile, c.id);
                      }
                    }}
                  >
                    {isCoralHL && (
                      <circle r="15.5" fill="rgba(251,191,36,0.34)" stroke="#FDE047" strokeWidth="2.8" />
                    )}
                    <foreignObject x="-13" y="-13" width="26" height="26">
                      <div className="w-full h-full flex items-center justify-center">
                        <CoralToken
                          color={c.color}
                          damaged={c.damaged}
                          coveredByParrot={coveredIds.has(c.id)}
                          size={24}
                        />
                      </div>
                    </foreignObject>
                  </g>
                );
              })}

              {/* Ownership crest medallion (left side) */}
              {ownerColor && (
                <g transform={`translate(${p.x - 46}, ${p.y - 12})`}>
                  <circle r="10" fill={ownerColor} stroke="#FFFFFF" strokeWidth="2.2" />
                  <text y="3.5" textAnchor="middle" fontSize="9" fontWeight="900" fill="#FFFFFF">
                    {owner?.name.slice(0, 1).toUpperCase()}
                  </text>
                </g>
              )}

              {/* Active Sanctuary Shield medallion */}
              {isProtected && (
                <foreignObject x={p.x - 58} y={p.y - 42} width="26" height="26">
                  <div className="w-full h-full flex items-center justify-center">
                    <ShieldIcon size={24} />
                  </div>
                </foreignObject>
              )}

              {/* Illustrated 01–20 Hazard markers on right side */}
              {hazards.map((hz, hIdx) => {
                const isHzHL = Boolean(highlightedHazardIds?.has(hz.cardId));
                return (
                  <g
                    key={hz.cardId}
                    data-interactive="true"
                    transform={`translate(${p.x + 39}, ${p.y - 18 + hIdx * 26})`}
                    className={isHzHL ? 'cursor-pointer' : ''}
                    onClick={(e) => {
                      if (isHzHL && onHazardClick) {
                        e.stopPropagation();
                        onHazardClick(hz.cardId);
                      }
                    }}
                  >
                    {isHzHL && <circle r="17.5" fill="rgba(251,191,36,0.28)" stroke="#FDE047" strokeWidth="3" />}
                    <foreignObject x="-15" y="-15" width="30" height="30">
                      <div className="w-full h-full flex items-center justify-center">
                        <HazardBadge type={hz.type} markerNumber={hz.markerNumber} size={29} />
                      </div>
                    </foreignObject>
                  </g>
                );
              })}

              {/* Small hazard-risk warning triangle on empty hazard hex */}
              {meta.hasHazard && hazards.length === 0 && (
                <g transform={`translate(${p.x + 44}, ${p.y - 14})`}>
                  <path
                    d="M0 -8L7.5 5.5H-7.5Z"
                    fill="#991B1B"
                    stroke="#FCA5A5"
                    strokeWidth="1.4"
                    strokeLinejoin="round"
                  />
                  <text y="3.5" textAnchor="middle" fontSize="8.5" fontWeight="900" fill="#FEF2F2">
                    !
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </svg>

      {/* Compact zoom controls */}
      <div className="absolute bottom-3 right-3 flex items-center gap-1 rounded-lg bg-[#041F2E]/90 border border-cyan-300/30 p-1 backdrop-blur shadow-lg">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.55, z - 0.18))}
          aria-label="Zoom uit"
          className="p-1.5 rounded text-cyan-100 hover:bg-cyan-500/20 cursor-pointer"
        >
          <ZoomOut className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => {
            setZoom(1);
            setPan({ x: 0, y: 0 });
          }}
          aria-label="Passend maken"
          className="p-1.5 rounded text-cyan-100 hover:bg-cyan-500/20 cursor-pointer"
        >
          <Maximize2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(2.2, z + 0.18))}
          aria-label="Zoom in"
          className="p-1.5 rounded text-cyan-100 hover:bg-cyan-500/20 cursor-pointer"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
