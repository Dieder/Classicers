import React, { useMemo } from 'react';
import {
  axialToPixel,
  buildBoardTopology,
  HEX_DIRS,
  HEX_SIZE,
  hexCorners,
  hexKey,
  pointsToSvgPolygon,
  type BoardTopology,
} from './topology';
import {
  NUMBER_PIPS,
  PLAYER_COLORS,
  RESOURCE_META,
  type CatanGameState,
  type CatanHarborKind,
  type CatanMapDefinition,
  type CatanMapHex,
  type CatanTerrain,
} from './types';
import { ResourceIconPaths } from './ResourceIcon';

interface CatanBoardProps {
  /** Pass either a full game state (play mode) or a map definition (editor mode) */
  gameState?: CatanGameState;
  mapDefinition?: CatanMapDefinition;
  topology?: BoardTopology;
  /** Interactive targets in play mode */
  validNodes?: Set<string>;
  validCityNodes?: Set<string>;
  validRoadEdges?: Set<string>;
  validShipEdges?: Set<string>;
  movableShipEdges?: Set<string>;
  validRobberHexes?: Set<string>;
  validKnightNodes?: Set<string>;
  validWallNodes?: Set<string>;
  validMerchantHexes?: Set<string>;
  validInventorHexes?: Set<string>;
  validDiplomatEdges?: Set<string>;
  validIntrigueNodes?: Set<string>;
  highlightedKnightNodes?: Set<string>;
  movingShipEdgeId?: string | null;
  movingKnightNodeId?: string | null;
  onNodeClick?: (nodeId: string) => void;
  onKnightClick?: (nodeId: string) => void;
  onEdgeClick?: (edgeId: string, kind: 'road' | 'ship' | 'move' | 'both' | 'diplomat') => void;
  onHexClick?: (hexKeyStr: string, hex: CatanMapHex) => void;
  /** Editor mode callbacks */
  editorMode?: boolean;
  showIslandIds?: boolean;
  selectedHexKey?: string | null;
  onEditorHexClick?: (q: number, r: number) => void;
  onEditorEdgeClick?: (q: number, r: number, dir: number) => void;
  /** Highlight coastal harbor tool */
  editorHarborMode?: boolean;
  /** Optional zoom factor (default 1) */
  zoom?: number;
  className?: string;
}

const TERRAIN_BASE_FILL: Record<CatanTerrain, string> = {
  hills: 'url(#catan-tex-hills)',
  forest: 'url(#catan-tex-forest)',
  mountains: 'url(#catan-tex-mountains)',
  fields: 'url(#catan-tex-fields)',
  pasture: 'url(#catan-tex-pasture)',
  desert: 'url(#catan-tex-desert)',
  gold: 'url(#catan-tex-gold)',
  sea: 'url(#catan-tex-sea)',
  fog: 'url(#catan-tex-fog)',
};

function renderTerrainArtwork(terrain: CatanTerrain, cx: number, cy: number, seed: number) {
  const s = HEX_SIZE;
  switch (terrain) {
    case 'hills':
      return (
        <g pointerEvents="none">
          {/* Warm terracotta clay hill base */}
          <path d={`M ${cx - s * 0.92} ${cy + s * 0.3} Q ${cx - s * 0.3} ${cy - s * 0.42} ${cx + s * 0.28} ${cy + s * 0.24} Z`} fill="#A94A25" opacity="0.72" />
          <path d={`M ${cx - s * 0.15} ${cy + s * 0.36} Q ${cx + s * 0.4} ${cy - s * 0.36} ${cx + s * 0.92} ${cy + s * 0.32} Z`} fill="#8D381B" opacity="0.7" />
          {/* Distinct stacked clay bricks / stones (3 prominent clusters) */}
          {[
            { dx: -26, dy: -16, sc: 1.05 },
            { dx: 12, dy: -18, sc: 0.95 },
            { dx: -16, dy: 22, sc: 1.1 },
            { dx: 12, dy: 18, sc: 0.9 },
          ].map((cl, idx) => (
            <g key={idx} transform={`translate(${cx + cl.dx}, ${cy + cl.dy}) scale(${cl.sc})`}>
              {/* Bottom course of 2 bricks */}
              <rect x="0" y="0" width="11" height="5.5" rx="0.9" fill="#C94E2B" stroke="#531A09" strokeWidth="1" />
              <rect x="11.5" y="0" width="11" height="5.5" rx="0.9" fill="#B23F20" stroke="#531A09" strokeWidth="1" />
              {/* Top offset brick */}
              <rect x="5.5" y="-5.6" width="11.5" height="5.6" rx="0.9" fill="#DC6842" stroke="#531A09" strokeWidth="1" />
              <line x1="7" y1="-3.7" x2="15" y2="-3.7" stroke="#F7AE8B" strokeWidth="1" strokeLinecap="round" opacity="0.85" />
              <line x1="1.6" y1="1.8" x2="9" y2="1.8" stroke="#F29E76" strokeWidth="0.9" strokeLinecap="round" opacity="0.65" />
            </g>
          ))}
        </g>
      );
    case 'forest': {
      const trees = [
        { dx: -20, dy: -18, sc: 0.9 },
        { dx: 16, dy: -20, sc: 0.85 },
        { dx: -26, dy: 8, sc: 0.95 },
        { dx: 24, dy: 6, sc: 0.92 },
        { dx: -2, dy: -26, sc: 0.78 },
        { dx: -10, dy: 20, sc: 0.82 },
        { dx: 12, dy: 19, sc: 0.8 },
      ];
      return (
        <g pointerEvents="none">
          {trees.map((t, i) => (
            <g key={i} transform={`translate(${cx + t.dx}, ${cy + t.dy}) scale(${t.sc})`}>
              <rect x="-1.6" y="4" width="3.2" height="5" fill="#4E3422" />
              <polygon points="0,-13 -9,0 9,0" fill={i % 2 === 0 ? '#1E5629' : '#266931'} />
              <polygon points="0,-6 -11,7 11,7" fill={i % 2 === 0 ? '#16451F' : '#1F5A29'} />
              <polygon points="0,-13 -3,-4 4,-4" fill="#438F4C" opacity="0.45" />
            </g>
          ))}
        </g>
      );
    }
    case 'mountains':
      return (
        <g pointerEvents="none">
          {/* Far left peak */}
          <polygon points={`${cx - 22},${cy - 26} ${cx - 46},${cy + 20} ${cx + 2},${cy + 20}`} fill="#5D596B" />
          <polygon points={`${cx - 22},${cy - 26} ${cx - 22},${cy + 20} ${cx + 2},${cy + 20}`} fill="#797489" />
          <polygon points={`${cx - 22},${cy - 26} ${cx - 31},${cy - 9} ${cx - 22},${cy - 12} ${cx - 14},${cy - 8}`} fill="#F1F3F9" />
          {/* Right peak */}
          <polygon points={`${cx + 20},${cy - 22} ${cx - 2},${cy + 24} ${cx + 46},${cy + 24}`} fill="#4D4959" />
          <polygon points={`${cx + 20},${cy - 22} ${cx + 20},${cy + 24} ${cx + 46},${cy + 24}`} fill="#7D788D" />
          <polygon points={`${cx + 20},${cy - 22} ${cx + 12},${cy - 7} ${cx + 20},${cy - 10} ${cx + 29},${cy - 6}`} fill="#F5F7FC" />
          {/* Center ridge */}
          <polygon points={`${cx},${cy - 34} ${cx - 24},${cy + 26} ${cx + 24},${cy + 26}`} fill="#625C72" />
          <polygon points={`${cx},${cy - 34} ${cx},${cy + 26} ${cx + 24},${cy + 26}`} fill="#8B859D" />
          <polygon points={`${cx},${cy - 34} ${cx - 10},${cy - 13} ${cx - 3},${cy - 17} ${cx + 4},${cy - 11} ${cx + 10},${cy - 14}`} fill="#FFFFFF" opacity="0.96" />
        </g>
      );
    case 'fields':
      return (
        <g pointerEvents="none">
          {[-24, -14, -4, 6, 16, 26].map((dy, i) => (
            <path
              key={i}
              d={`M ${cx - 40} ${cy + dy + (i % 2 === 0 ? 3 : -2)} Q ${cx} ${cy + dy - 5} ${cx + 40} ${cy + dy + 2}`}
              stroke={i % 2 === 0 ? '#E5B435' : '#C68F1B'}
              strokeWidth="4.2"
              fill="none"
              opacity="0.72"
            />
          ))}
          {/* Tiny golden wheat sheaves */}
          {[
            { dx: -20, dy: -16 },
            { dx: 18, dy: 14 },
          ].map((p, i) => (
            <g key={i} transform={`translate(${cx + p.dx}, ${cy + p.dy})`}>
              <line x1="-4" y1="6" x2="2" y2="-6" stroke="#8F630A" strokeWidth="1.6" />
              <line x1="0" y1="6" x2="0" y2="-7" stroke="#F7D96B" strokeWidth="1.8" />
              <line x1="4" y1="6" x2="-2" y2="-6" stroke="#B78313" strokeWidth="1.6" />
              <line x1="-4" y1="1" x2="4" y2="1" stroke="#7A4F0A" strokeWidth="1.4" />
            </g>
          ))}
        </g>
      );
    case 'pasture': {
      const sheep = [
        { dx: -20, dy: -16 },
        { dx: 18, dy: -12 },
        { dx: -16, dy: 18 },
        { dx: 19, dy: 17 },
      ];
      return (
        <g pointerEvents="none">
          <ellipse cx={cx - 12} cy={cy + 8} rx="22" ry="12" fill="#8CC554" opacity="0.45" />
          <ellipse cx={cx + 16} cy={cy - 14} rx="18" ry="10" fill="#A5D968" opacity="0.4" />
          {sheep.map((sh, i) => (
            <g key={i} transform={`translate(${cx + sh.dx}, ${cy + sh.dy}) scale(0.95)`}>
              <ellipse cx="0" cy="0" rx="5.5" ry="3.8" fill="#FAF8F2" stroke="#D1C7B0" strokeWidth="0.6" />
              <circle cx={i % 2 === 0 ? 5.2 : -5.2} cy="-0.4" r="2.2" fill="#3B352D" />
              <line x1="-3" y1="3" x2="-3" y2="5.5" stroke="#3B352D" strokeWidth="1" />
              <line x1="3" y1="3" x2="3" y2="5.5" stroke="#3B352D" strokeWidth="1" />
            </g>
          ))}
        </g>
      );
    }
    case 'desert':
      return (
        <g pointerEvents="none">
          <path d={`M ${cx - 42} ${cy - 8} Q ${cx - 12} ${cy - 24} ${cx + 22} ${cy - 6} T ${cx + 46} ${cy - 12}`} stroke="#C7A36B" strokeWidth="2.4" fill="none" opacity="0.7" />
          <path d={`M ${cx - 44} ${cy + 14} Q ${cx} ${cy - 2} ${cx + 44} ${cy + 16}`} stroke="#BA9258" strokeWidth="2.6" fill="none" opacity="0.65" />
          <path d={`M ${cx - 26} ${cy + 26} Q ${cx + 4} ${cy + 14} ${cx + 32} ${cy + 28}`} stroke="#EAD2A3" strokeWidth="2" fill="none" opacity="0.6" />
          {/* Tiny cactus */}
          <g transform={`translate(${cx + (seed % 2 === 0 ? -24 : 22)}, ${cy + 4})`}>
            <path d="M 0 8 L 0 -6 M 0 1 L -4 1 L -4 -3 M 0 -1 L 4 -1 L 4 -5" stroke="#5A7E44" strokeWidth="2" strokeLinecap="round" fill="none" />
          </g>
        </g>
      );
    case 'gold':
      return (
        <g pointerEvents="none">
          {/* Winding sparkling river */}
          <path
            d={`M ${cx - 40} ${cy + 16} Q ${cx - 12} ${cy - 4} ${cx + 12} ${cy + 8} T ${cx + 40} ${cy - 14}`}
            stroke="#2D8CC4"
            strokeWidth="12"
            strokeLinecap="round"
            fill="none"
            opacity="0.75"
          />
          <path
            d={`M ${cx - 40} ${cy + 16} Q ${cx - 12} ${cy - 4} ${cx + 12} ${cy + 8} T ${cx + 40} ${cy - 14}`}
            stroke="#8FD4F5"
            strokeWidth="3"
            strokeLinecap="round"
            fill="none"
            opacity="0.85"
          />
          {/* Gold nuggets */}
          {[
            { dx: -18, dy: -16, r: 4.5 },
            { dx: 18, dy: -20, r: 3.8 },
            { dx: -14, dy: 24, r: 4 },
            { dx: 22, dy: 16, r: 4.8 },
          ].map((g, i) => (
            <g key={i} transform={`translate(${cx + g.dx}, ${cy + g.dy})`}>
              <polygon
                points={`0,${-g.r} ${g.r},${-g.r * 0.2} ${g.r * 0.7},${g.r} ${-g.r * 0.8},${g.r * 0.7} ${-g.r},${-g.r * 0.3}`}
                fill="#F5C52B"
                stroke="#8A5E06"
                strokeWidth="0.9"
              />
              <circle cx={-1} cy={-1} r="1.2" fill="#FFF8CE" />
            </g>
          ))}
        </g>
      );
    case 'sea':
      return (
        <g pointerEvents="none" opacity="0.38">
          <path d={`M ${cx - 26} ${cy - 12} Q ${cx - 14} ${cy - 18} ${cx - 2} ${cy - 12}`} stroke="#B8E4FF" strokeWidth="1.6" fill="none" strokeLinecap="round" />
          <path d={`M ${cx + 4} ${cy + 10} Q ${cx + 16} ${cy + 4} ${cx + 28} ${cy + 10}`} stroke="#B8E4FF" strokeWidth="1.6" fill="none" strokeLinecap="round" />
          <path d={`M ${cx - 14} ${cy + 20} Q ${cx - 4} ${cy + 15} ${cx + 6} ${cy + 20}`} stroke="#B8E4FF" strokeWidth="1.3" fill="none" strokeLinecap="round" />
        </g>
      );
    case 'fog':
      return (
        <g pointerEvents="none">
          <circle cx={cx - 14} cy={cy - 12} r="14" fill="#FFFFFF" opacity="0.45" />
          <circle cx={cx + 16} cy={cy - 6} r="16" fill="#FFFFFF" opacity="0.38" />
          <circle cx={cx - 4} cy={cy + 14} r="17" fill="#FFFFFF" opacity="0.42" />
          <text
            x={cx}
            y={cy + 12}
            textAnchor="middle"
            fontFamily="Georgia, serif"
            fontWeight="700"
            fontSize="34"
            fill="#5D4A32"
            opacity="0.82"
          >
            ?
          </text>
        </g>
      );
  }
}

function HarborPier({
  hx,
  hy,
  corners,
  dir,
  kind,
}: {
  hx: number;
  hy: number;
  corners: { x: number; y: number }[];
  dir: number;
  kind: CatanHarborKind;
}) {
  const c1 = corners[dir % 6];
  const c2 = corners[(dir + 1) % 6];
  const mx = (c1.x + c2.x) / 2;
  const my = (c1.y + c2.y) / 2;
  const dx = mx - hx;
  const dy = my - hy;
  const len = Math.hypot(dx, dy) || 1;
  const nx = dx / len;
  const ny = dy / len;
  const bx = mx + nx * 24;
  const by = my + ny * 24;

  // Pier struts slightly inward from corners to the harbor badge
  const p1x = c1.x + (mx - c1.x) * 0.25;
  const p1y = c1.y + (my - c1.y) * 0.25;
  const p2x = c2.x + (mx - c2.x) * 0.25;
  const p2y = c2.y + (my - c2.y) * 0.25;

  const isGeneric = kind === 'generic';
  const meta = !isGeneric ? RESOURCE_META[kind] : null;

  return (
    <g pointerEvents="none">
      {/* Twin wooden pier planks */}
      <line x1={p1x} y1={p1y} x2={bx} y2={by} stroke="#7A4C24" strokeWidth="4.2" strokeLinecap="round" />
      <line x1={p2x} y1={p2y} x2={bx} y2={by} stroke="#7A4C24" strokeWidth="4.2" strokeLinecap="round" />
      <line x1={p1x} y1={p1y} x2={bx} y2={by} stroke="#B87A40" strokeWidth="1.8" strokeLinecap="round" />
      <line x1={p2x} y1={p2y} x2={bx} y2={by} stroke="#B87A40" strokeWidth="1.8" strokeLinecap="round" />
      {/* Round cream harbor medallion */}
      <circle cx={bx} cy={by} r="13.5" fill="#F8EED3" stroke="#6E4620" strokeWidth="2" />
      {isGeneric ? (
        <>
          <text x={bx} y={by - 1} textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#2B3440" fontFamily="Georgia, serif">
            3:1
          </text>
          <text x={bx} y={by + 8} textAnchor="middle" fontSize="8" fontWeight="700" fill="#7A4C24">
            ?
          </text>
        </>
      ) : (
        <>
          <g transform={`translate(${bx - 7}, ${by - 11.5}) scale(0.58)`}>
            <ResourceIconPaths resource={kind} />
          </g>
          <text x={bx} y={by + 9.5} textAnchor="middle" fontSize="8.5" fontWeight="800" fill={meta!.text} fontFamily="Georgia, serif">
            2:1
          </text>
        </>
      )}
    </g>
  );
}

function RobberPawn({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x}, ${y})`} pointerEvents="none" filter="url(#catan-piece-shadow)">
      <ellipse cx="0" cy="11" rx="9" ry="4" fill="#3B3A3E" opacity="0.45" />
      <path d="M -8 10 Q -7 0 -4 -3 Q -5 -8 -5 -10 A 5.5 5.5 0 1 1 5 -10 Q 5 -8 4 -3 Q 7 0 8 10 Z" fill="#8C8B94" stroke="#2B2A2E" strokeWidth="1.4" />
      <circle cx="-1.8" cy="-11" r="1.8" fill="#D5D4DC" opacity="0.7" />
      <path d="M -3.5 0 Q -2.5 5 -4 8" stroke="#D5D4DC" strokeWidth="1.2" fill="none" opacity="0.6" />
    </g>
  );
}

function PirateShip({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x}, ${y})`} pointerEvents="none" filter="url(#catan-piece-shadow)">
      <ellipse cx="0" cy="9" rx="13" ry="4" fill="#08243A" opacity="0.4" />
      {/* Dark hull */}
      <path d="M -13 2 L -9 9 L 9 9 L 13 2 Z" fill="#232024" stroke="#0C0B0D" strokeWidth="1.2" />
      {/* Mast */}
      <line x1="0" y1="3" x2="0" y2="-15" stroke="#3D2C1E" strokeWidth="2.2" />
      {/* Black billowing sail */}
      <path d="M 0 -14 Q 11 -9 10 -1 Q 4 -3 0 -1 Z" fill="#1C191E" stroke="#4D4752" strokeWidth="0.9" />
      {/* Skull mark */}
      <circle cx="4.8" cy="-7" r="2" fill="#F2EFE6" />
      {/* Pennant */}
      <polygon points="0,-16 -7,-13.5 0,-11" fill="#C62828" />
    </g>
  );
}

function MerchantCone({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x}, ${y})`} pointerEvents="none" filter="url(#catan-piece-shadow)">
      <ellipse cx="0" cy="10" rx="8.5" ry="3.6" fill="#2E1065" opacity="0.45" />
      <polygon points="0,-13 -7.5,9 7.5,9" fill="#9333EA" stroke="#3B0764" strokeWidth="1.4" strokeLinejoin="round" />
      <polygon points="0,-13 7.5,9 0,9" fill="#6B21A8" opacity="0.65" />
      <circle cx="0" cy="-13.5" r="2.2" fill="#FDE047" stroke="#581C87" strokeWidth="0.8" />
    </g>
  );
}

function KnightToken({
  x,
  y,
  colorIndex,
  strength,
  active,
  highlighted,
  isMoving,
  onClick,
}: {
  x: number;
  y: number;
  colorIndex: number;
  strength: 1 | 2 | 3;
  active: boolean;
  highlighted?: boolean;
  isMoving?: boolean;
  onClick?: () => void;
}) {
  const c = PLAYER_COLORS[colorIndex] ?? PLAYER_COLORS[0];
  return (
    <g
      transform={`translate(${x}, ${y})`}
      className={onClick ? 'cursor-pointer hover:scale-110 transition-transform' : undefined}
      style={{ transformOrigin: `${x}px ${y}px` }}
      opacity={isMoving ? 0.55 : 1}
      filter="url(#catan-piece-shadow)"
      onClick={onClick}
    >
      {highlighted && (
        <circle r="16.5" fill="none" stroke="#FDE047" strokeWidth="2.8" strokeDasharray="4 3" />
      )}
      {/* Wooden knight disk */}
      <circle
        r="12"
        fill={active ? c.hex : '#CBD5E1'}
        stroke={active ? '#FDE047' : '#334155'}
        strokeWidth={active ? 2.4 : 1.8}
      />
      {/* Strength ring arcs */}
      {strength >= 2 && (
        <circle r="9.3" fill="none" stroke={active ? '#FEF08A' : '#475569'} strokeWidth="1.2" />
      )}
      {strength >= 3 && (
        <circle r="7.2" fill="none" stroke={active ? '#FFFFFF' : '#64748B'} strokeWidth="1" strokeDasharray="2 1.5" />
      )}
      {/* Stylized helm + strength numeral */}
      <text
        y="4"
        textAnchor="middle"
        fontSize="11"
        fontWeight="900"
        fontFamily="Georgia, serif"
        fill={active ? (colorIndex === 3 ? '#1F2937' : '#FFFFFF') : '#1E293B'}
      >
        {strength}
      </text>
      {/* Active golden crest pip */}
      {active && <circle cx="0" cy="-10" r="2.2" fill="#FDE047" stroke="#713F12" strokeWidth="0.7" />}
    </g>
  );
}

function WoodenPiece({
  kind,
  x,
  y,
  colorIndex,
  hasWall,
  metropolis,
}: {
  kind: 'settlement' | 'city';
  x: number;
  y: number;
  colorIndex: number;
  hasWall?: boolean;
  metropolis?: 'trade' | 'politics' | 'science' | null;
}) {
  const c = PLAYER_COLORS[colorIndex] ?? PLAYER_COLORS[0];
  if (kind === 'settlement') {
    return (
      <g transform={`translate(${x}, ${y})`} pointerEvents="none" filter="url(#catan-piece-shadow)">
        <polygon points="-8,7 -8,-2 0,-9 8,-2 8,7" fill={c.hex} stroke={c.dark} strokeWidth="1.6" strokeLinejoin="round" />
        <polygon points="0,-9 8,-2 8,7 0,7" fill={c.dark} opacity="0.28" />
        <line x1="-8" y1="-2" x2="0" y2="-9" stroke={c.light} strokeWidth="1.1" opacity="0.7" />
      </g>
    );
  }
  const metroColor =
    metropolis === 'trade' ? '#F5C52B' : metropolis === 'politics' ? '#3B82F6' : metropolis === 'science' ? '#22C55E' : null;
  return (
    <g transform={`translate(${x}, ${y})`} pointerEvents="none" filter="url(#catan-piece-shadow)">
      {/* C&K City Wall square plate underneath city */}
      {hasWall && (
        <rect
          x="-15"
          y="-1"
          width="30"
          height="13.5"
          rx="1.8"
          fill={c.hex}
          stroke="#1E293B"
          strokeWidth="1.9"
        />
      )}
      <path
        d="M -11,8 L -11,-1 L -4,-1 L -4,-6 L 2,-12 L 8,-6 L 8,-1 L 11,-1 L 11,8 Z"
        fill={c.hex}
        stroke={c.dark}
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="M 2,-12 L 8,-6 L 8,-1 L 11,-1 L 11,8 L 2,8 Z" fill={c.dark} opacity="0.3" />
      <rect x="-8" y="1" width="3" height="3" fill={c.light} opacity="0.55" />
      {/* C&K Golden Metropolis crown gate */}
      {metroColor && (
        <g transform="translate(0, -14)">
          <path
            d="M -10,5 L -10,-3 L -6,-3 L -6,0 L -2.5,0 L -2.5,-6 L 2.5,-6 L 2.5,0 L 6,0 L 6,-3 L 10,-3 L 10,5 Z"
            fill="#FACC15"
            stroke="#713F12"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <circle cx="0" cy="-1.5" r="2.8" fill={metroColor} stroke="#FFFFFF" strokeWidth="0.9" />
        </g>
      )}
    </g>
  );
}

function WoodenEdgePiece({
  kind,
  ax,
  ay,
  bx,
  by,
  colorIndex,
  isMoving,
}: {
  kind: 'road' | 'ship';
  ax: number;
  ay: number;
  bx: number;
  by: number;
  colorIndex: number;
  isMoving?: boolean;
}) {
  const c = PLAYER_COLORS[colorIndex] ?? PLAYER_COLORS[0];
  const mx = (ax + bx) / 2;
  const my = (ay + by) / 2;
  const angle = (Math.atan2(by - ay, bx - ax) * 180) / Math.PI;

  if (kind === 'road') {
    return (
      <g
        transform={`translate(${mx}, ${my}) rotate(${angle})`}
        pointerEvents="none"
        filter="url(#catan-piece-shadow)"
      >
        <rect x="-18" y="-4.5" width="36" height="9" rx="2" fill={c.hex} stroke={c.dark} strokeWidth="1.4" />
        <line x1="-15" y1="-2" x2="15" y2="-2" stroke={c.light} strokeWidth="1.2" opacity="0.55" />
      </g>
    );
  }

  // Ship piece aligned along sea edge
  return (
    <g
      transform={`translate(${mx}, ${my}) rotate(${angle})`}
      pointerEvents="none"
      opacity={isMoving ? 0.55 : 1}
      filter="url(#catan-piece-shadow)"
    >
      <path d="M -15,-2 L -11,5 L 11,5 L 15,-2 Z" fill={c.hex} stroke={c.dark} strokeWidth="1.4" strokeLinejoin="round" />
      <line x1="0" y1="1" x2="0" y2="-11" stroke={c.dark} strokeWidth="1.8" />
      <path d="M 0,-10 Q 9,-6 8,-1 Z" fill="#FFFDF5" stroke={c.dark} strokeWidth="0.9" />
    </g>
  );
}

export const CatanBoard: React.FC<CatanBoardProps> = ({
  gameState,
  mapDefinition,
  topology: topoProp,
  validNodes,
  validCityNodes,
  validRoadEdges,
  validShipEdges,
  movableShipEdges,
  validRobberHexes,
  validKnightNodes,
  validWallNodes,
  validMerchantHexes,
  validInventorHexes,
  validDiplomatEdges,
  validIntrigueNodes,
  highlightedKnightNodes,
  movingShipEdgeId,
  movingKnightNodeId,
  onNodeClick,
  onKnightClick,
  onEdgeClick,
  onHexClick,
  editorMode = false,
  showIslandIds = false,
  selectedHexKey,
  onEditorHexClick,
  onEditorEdgeClick,
  editorHarborMode = false,
  zoom = 1,
  className = '',
}) => {
  const hexList = useMemo(() => {
    if (gameState) return Object.values(gameState.hexes);
    if (mapDefinition) return mapDefinition.hexes;
    return [];
  }, [gameState, mapDefinition]);

  const harbors = useMemo(() => {
    if (gameState) return gameState.map.harbors;
    if (mapDefinition) return mapDefinition.harbors;
    return [];
  }, [gameState, mapDefinition]);

  const topo = useMemo(
    () => topoProp ?? buildBoardTopology(hexList, harbors),
    [topoProp, hexList, harbors],
  );

  // In editor mode, compute outer neighboring empty hex slots so admin can easily paint new hexes
  const editorGhostHexes = useMemo(() => {
    if (!editorMode) return [];
    const existing = new Set(hexList.map((h) => hexKey(h.q, h.r)));
    const ghosts = new Map<string, { q: number; r: number }>();
    for (const h of hexList) {
      for (const d of HEX_DIRS) {
        const nq = h.q + d.q;
        const nr = h.r + d.r;
        const k = hexKey(nq, nr);
        if (!existing.has(k) && Math.abs(nq) <= 4 && Math.abs(nr) <= 4 && Math.abs(nq + nr) <= 4) {
          ghosts.set(k, { q: nq, r: nr });
        }
      }
    }
    return Array.from(ghosts.values());
  }, [editorMode, hexList]);

  const pad = editorMode ? 76 : 62;
  const vbX = topo.bounds.minX - pad;
  const vbY = topo.bounds.minY - pad;
  const vbW = topo.bounds.width + pad * 2;
  const vbH = topo.bounds.height + pad * 2;

  return (
    <div className={`relative w-full h-full flex items-center justify-center overflow-auto select-none ${className}`}>
      <svg
        viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
        className="w-full h-full rounded-xl shadow-2xl border-2 border-[#B98D3B] transition-transform duration-150"
        style={{
          background: 'radial-gradient(circle at 50% 42%, #1D99DC 0%, #0D6BB0 62%, #08487A 100%)',
          transform: zoom !== 1 ? `scale(${zoom})` : undefined,
          transformOrigin: 'center center',
        }}
        role="img"
        aria-label="EarlyExplorers game board"
      >
        <defs>
          {/* Painted rulebook-inspired terrain gradients */}
          <radialGradient id="catan-tex-hills" cx="40%" cy="35%" r="75%">
            <stop offset="0%" stopColor="#E08B5A" />
            <stop offset="100%" stopColor="#A94A25" />
          </radialGradient>
          <radialGradient id="catan-tex-forest" cx="45%" cy="35%" r="75%">
            <stop offset="0%" stopColor="#4A8A45" />
            <stop offset="100%" stopColor="#1D5124" />
          </radialGradient>
          <radialGradient id="catan-tex-mountains" cx="50%" cy="28%" r="78%">
            <stop offset="0%" stopColor="#B8B3C7" />
            <stop offset="100%" stopColor="#5E5A6C" />
          </radialGradient>
          <radialGradient id="catan-tex-fields" cx="45%" cy="35%" r="75%">
            <stop offset="0%" stopColor="#F5D76E" />
            <stop offset="100%" stopColor="#C9961E" />
          </radialGradient>
          <radialGradient id="catan-tex-pasture" cx="45%" cy="30%" r="75%">
            <stop offset="0%" stopColor="#B7DC6C" />
            <stop offset="100%" stopColor="#65A13B" />
          </radialGradient>
          <radialGradient id="catan-tex-desert" cx="48%" cy="35%" r="75%">
            <stop offset="0%" stopColor="#F0D8A6" />
            <stop offset="100%" stopColor="#C8A26A" />
          </radialGradient>
          <radialGradient id="catan-tex-gold" cx="45%" cy="35%" r="75%">
            <stop offset="0%" stopColor="#E5CE6B" />
            <stop offset="100%" stopColor="#9B8630" />
          </radialGradient>
          <radialGradient id="catan-tex-sea" cx="48%" cy="40%" r="75%">
            <stop offset="0%" stopColor="#269CE0" />
            <stop offset="100%" stopColor="#0E6DB4" />
          </radialGradient>
          <radialGradient id="catan-tex-fog" cx="45%" cy="35%" r="75%">
            <stop offset="0%" stopColor="#F3EBD8" />
            <stop offset="100%" stopColor="#C9B99A" />
          </radialGradient>

          <filter id="catan-piece-shadow" x="-35%" y="-35%" width="170%" height="170%">
            <feDropShadow dx="0" dy="2" stdDeviation="1.6" floodColor="#0A141E" floodOpacity="0.48" />
          </filter>
          <filter id="catan-token-shadow" x="-30%" y="-30%" width="160%" height="160%">
            <feDropShadow dx="0" dy="1.8" stdDeviation="1.3" floodColor="#1A1208" floodOpacity="0.42" />
          </filter>
        </defs>

        {/* Subtle decorative compass rose in top-right ocean corner */}
        <g transform={`translate(${vbX + vbW - 44}, ${vbY + 46})`} opacity="0.28" pointerEvents="none">
          <circle r="24" fill="none" stroke="#F8EED3" strokeWidth="1.2" />
          <polygon points="0,-28 -4,0 0,28 4,0" fill="#F8EED3" />
          <polygon points="-28,0 0,-4 28,0 0,4" fill="#F8EED3" />
          <text y="-32" textAnchor="middle" fill="#F8EED3" fontSize="9" fontWeight="700" fontFamily="Georgia, serif">
            N
          </text>
        </g>

        {/* Ocean decorative ripple arcs */}
        <g opacity="0.18" pointerEvents="none" stroke="#E0F4FF" fill="none" strokeWidth="1.6" strokeLinecap="round">
          <path d={`M ${vbX + 26} ${vbY + 60} q 18 -8 36 0 t 36 0`} />
          <path d={`M ${vbX + 44} ${vbY + vbH - 54} q 20 -9 40 0 t 40 0`} />
          <path d={`M ${vbX + vbW - 130} ${vbY + vbH - 46} q 18 -8 36 0 t 36 0`} />
        </g>

        {/* Hex tiles */}
        {hexList.map((h, idx) => {
          const k = hexKey(h.q, h.r);
          const { x: cx, y: cy } = axialToPixel(h.q, h.r);
          const corners = topo.hexCornersByKey[k] ?? hexCorners(cx, cy);
          const polyPts = pointsToSvgPolygon(corners);
          const isRobberTarget = validRobberHexes?.has(k);
          const isMerchantTarget = validMerchantHexes?.has(k);
          const isInventorTarget = validInventorHexes?.has(k);
          const isHexInteractive = Boolean(isRobberTarget || isMerchantTarget || isInventorTarget);
          const isSelected = selectedHexKey === k;
          const isHot = h.number === 6 || h.number === 8;
          const pips = h.number ? (NUMBER_PIPS[h.number] ?? 0) : 0;

          const isPlayHidden = !editorMode && Boolean(h.hidden);
          const isEditorHidden = editorMode && Boolean(h.hidden);

          return (
            <g key={k}>
              <clipPath id={`hex-clip-${k.replace(/[^a-zA-Z0-9]/g, '_')}`}>
                <polygon points={polyPts} />
              </clipPath>
              <polygon
                points={polyPts}
                fill={isPlayHidden ? '#121822' : TERRAIN_BASE_FILL[h.terrain]}
                opacity={isEditorHidden ? 0.62 : 1}
                stroke={
                  isSelected
                    ? '#FDE047'
                    : isMerchantTarget
                      ? '#C084FC'
                      : isInventorTarget
                        ? '#4ADE80'
                        : isRobberTarget
                          ? '#F59E0B'
                          : isPlayHidden
                            ? '#334155'
                            : isEditorHidden
                              ? '#0F172A'
                              : h.terrain === 'sea'
                                ? '#1C78BA'
                                : '#DFC793'
                }
                strokeWidth={isSelected || isHexInteractive ? 4.4 : isEditorHidden ? 3 : h.terrain === 'sea' ? 1.1 : 2.6}
                strokeDasharray={isEditorHidden && !isSelected ? '6 3' : undefined}
                strokeLinejoin="round"
                onClick={() => {
                  if (editorMode && onEditorHexClick) onEditorHexClick(h.q, h.r);
                  else if (onHexClick) onHexClick(k, h);
                }}
                className={
                  editorMode || isHexInteractive ? 'cursor-pointer hover:brightness-110 transition-all' : ''
                }
              />

              {/* Clipped terrain artwork (suppressed when shrouded in play mode) */}
              {!isPlayHidden && (
                <g
                  clipPath={`url(#hex-clip-${k.replace(/[^a-zA-Z0-9]/g, '_')})`}
                  opacity={isEditorHidden ? 0.6 : 1}
                >
                  {renderTerrainArtwork(h.terrain, cx, cy, idx)}
                </g>
              )}

              {/* Play-mode shrouded hidden tile icon */}
              {isPlayHidden && (
                <g transform={`translate(${cx}, ${cy})`} pointerEvents="none">
                  <circle r="16" fill="#1E293B" stroke="#475569" strokeWidth="1.5" />
                  <text
                    y="6"
                    textAnchor="middle"
                    fontFamily="Georgia, serif"
                    fontWeight="800"
                    fontSize="18"
                    fill="#94A3B8"
                  >
                    ?
                  </text>
                </g>
              )}

              {/* Soft inner highlight bevel on land hexes */}
              {!isPlayHidden && h.terrain !== 'sea' && (
                <polygon
                  points={polyPts}
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="0.9"
                  opacity="0.22"
                  pointerEvents="none"
                />
              )}

              {/* Robber destination halo */}
              {isRobberTarget && (
                <polygon
                  points={polyPts}
                  fill="#F59E0B"
                  fillOpacity="0.18"
                  stroke="#FEF08A"
                  strokeWidth="2.6"
                  strokeDasharray="6 4"
                  pointerEvents="none"
                />
              )}

              {/* Cream circular number token (or ? random yield indicator) */}
              {!isPlayHidden && h.terrain !== 'sea' && h.terrain !== 'fog' && h.terrain !== 'desert' && (h.randomNumber || h.number !== null) && (
                <g transform={`translate(${cx}, ${cy})`} pointerEvents="none" filter="url(#catan-token-shadow)">
                  <circle
                    r="17.5"
                    fill={h.randomNumber ? '#FEF3C7' : '#F8EED3'}
                    stroke={h.randomNumber ? '#B45309' : '#6E4E26'}
                    strokeWidth="1.8"
                  />
                  <circle r="15" fill="none" stroke={h.randomNumber ? '#F59E0B' : '#DFC793'} strokeWidth="0.8" />
                  <text
                    y={h.randomNumber ? 6 : pips > 0 ? 3.5 : 5.5}
                    textAnchor="middle"
                    fontFamily="Georgia, serif"
                    fontWeight="800"
                    fontSize={h.randomNumber ? '20' : h.number === 6 || h.number === 8 ? '18' : '15.5'}
                    fill={h.randomNumber ? '#9A3412' : isHot ? '#C62828' : '#24201C'}
                  >
                    {h.randomNumber ? '?' : h.number}
                  </text>
                  {!h.randomNumber && pips > 0 && (
                    <g transform="translate(0, 9.5)">
                      {Array.from({ length: pips }).map((_, pi) => {
                        const spacing = 4.2;
                        const ox = (pi - (pips - 1) / 2) * spacing;
                        return <circle key={pi} cx={ox} cy="0" r="1.45" fill={isHot ? '#C62828' : '#24201C'} />;
                      })}
                    </g>
                  )}
                </g>
              )}

              {/* Editor HIDDEN badge */}
              {isEditorHidden && (
                <g transform={`translate(${cx}, ${cy - 28})`} pointerEvents="none">
                  <rect x="-20" y="-7.5" width="40" height="14" rx="4" fill="#0F172A" stroke="#94A3B8" strokeWidth="1" />
                  <text y="2.5" textAnchor="middle" fontSize="7.5" fontWeight="800" fill="#E2E8F0">
                    HIDDEN
                  </text>
                </g>
              )}

              {/* Island ID badge in editor mode */}
              {(editorMode || showIslandIds) && (h.islandId ?? 0) > 0 && h.terrain !== 'sea' && (
                <g transform={`translate(${cx + 22}, ${cy - 26})`} pointerEvents="none">
                  <rect x="-9" y="-7" width="18" height="14" rx="4" fill="#1E293B" stroke="#F8EED3" strokeWidth="1" />
                  <text y="3.5" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#FDE047">
                    I{h.islandId}
                  </text>
                </g>
              )}

              {/* Robber / Pirate in editor mode */}
              {editorMode && h.hasRobber && <RobberPawn x={cx + (h.number || h.randomNumber ? 21 : 0)} y={cy + (h.number || h.randomNumber ? 2 : 0)} />}
              {editorMode && h.hasPirate && <PirateShip x={cx} y={cy} />}
            </g>
          );
        })}

        {/* Editor ghost outer hex slots for expanding the map */}
        {editorMode &&
          editorGhostHexes.map(({ q, r }) => {
            const { x: cx, y: cy } = axialToPixel(q, r);
            const corners = hexCorners(cx, cy, HEX_SIZE - 2);
            return (
              <polygon
                key={`ghost-${q},${r}`}
                points={pointsToSvgPolygon(corners)}
                fill="#FFFFFF"
                fillOpacity="0.06"
                stroke="#F8EED3"
                strokeOpacity="0.28"
                strokeWidth="1.4"
                strokeDasharray="5 5"
                className="cursor-pointer hover:fill-opacity-20 transition-all"
                onClick={() => onEditorHexClick?.(q, r)}
              />
            );
          })}

        {/* Harbors drawn over coastal water */}
        {harbors.map((hb, idx) => {
          const k = hexKey(hb.q, hb.r);
          const { x: hx, y: hy } = axialToPixel(hb.q, hb.r);
          const corners = topo.hexCornersByKey[k];
          if (!corners) return null;
          return <HarborPier key={`hb-${idx}`} hx={hx} hy={hy} corners={corners} dir={hb.dir} kind={hb.kind} />;
        })}

        {/* Editor clickable coastal edge dots for harbor placement */}
        {editorMode &&
          editorHarborMode &&
          hexList
            .filter((h) => h.terrain !== 'sea' && h.terrain !== 'fog')
            .flatMap((h) => {
              const k = hexKey(h.q, h.r);
              const corners = topo.hexCornersByKey[k];
              const edgeIds = topo.hexEdgeIdsByKey[k];
              if (!corners || !edgeIds) return [];
              return [0, 1, 2, 3, 4, 5].map((dir) => {
                const eid = edgeIds[dir];
                const edge = topo.edges[eid];
                const existing = harbors.find((hb) => hb.q === h.q && hb.r === h.r && hb.dir === dir);
                // Show on coastal edges (or edges that already host a harbor)
                if (!existing && edge && !edge.isCoast) return null;
                const c1 = corners[dir];
                const c2 = corners[(dir + 1) % 6];
                const mx = (c1.x + c2.x) / 2;
                const my = (c1.y + c2.y) / 2;
                return (
                  <circle
                    key={`ed-edge-${k}-${dir}`}
                    cx={mx}
                    cy={my}
                    r={existing ? '9' : '8'}
                    fill={existing ? '#38BDF8' : '#FEF08A'}
                    fillOpacity="0.92"
                    stroke={existing ? '#0C4A6E' : '#713F12'}
                    strokeWidth="2"
                    className="cursor-pointer hover:scale-125 transition-transform"
                    style={{ transformOrigin: `${mx}px ${my}px` }}
                    onClick={(e) => {
                      e.stopPropagation();
                      onEditorEdgeClick?.(h.q, h.r, dir);
                    }}
                  >
                    <title>
                      {existing ? `Harbor: ${existing.kind === 'generic' ? '3:1 Any' : `2:1 ${existing.kind}`} (click to replace/remove)` : 'Click to place harbor here'}
                    </title>
                  </circle>
                );
              });
            })}

        {/* Placed Roads & Ships */}
        {gameState &&
          Object.entries(gameState.edgePieces).map(([eid, piece]) => {
            const edge = topo.edges[eid];
            if (!edge) return null;
            return (
              <WoodenEdgePiece
                key={eid}
                kind={piece.kind}
                ax={edge.ax}
                ay={edge.ay}
                bx={edge.bx}
                by={edge.by}
                colorIndex={gameState.players[piece.playerIndex]?.colorIndex ?? piece.playerIndex}
                isMoving={movingShipEdgeId === eid}
              />
            );
          })}

        {/* Interactive Road / Ship placement highlights (supports dual coastal edges!) */}
        {(() => {
          const rSet = validRoadEdges ?? new Set<string>();
          const sSet = validShipEdges ?? new Set<string>();
          const allEdgeIds = new Set<string>([...rSet, ...sSet]);
          return Array.from(allEdgeIds).map((eid) => {
            const edge = topo.edges[eid];
            if (!edge) return null;
            const allowR = rSet.has(eid);
            const allowS = sSet.has(eid);
            const isDual = allowR && allowS;
            return (
              <g
                key={`ve-${eid}`}
                className="cursor-pointer"
                onClick={() => onEdgeClick?.(eid, isDual ? 'both' : allowS ? 'ship' : 'road')}
              >
                <line x1={edge.ax} y1={edge.ay} x2={edge.bx} y2={edge.by} stroke="transparent" strokeWidth="20" />
                {isDual ? (
                  <>
                    <line x1={edge.ax} y1={edge.ay} x2={edge.bx} y2={edge.by} stroke="#FDE047" strokeWidth="8.5" strokeLinecap="round" opacity="0.92" />
                    <line x1={edge.ax} y1={edge.ay} x2={edge.bx} y2={edge.by} stroke="#38BDF8" strokeWidth="5.2" strokeDasharray="6 6" strokeLinecap="round" opacity="1" />
                  </>
                ) : allowS ? (
                  <line x1={edge.ax} y1={edge.ay} x2={edge.bx} y2={edge.by} stroke="#38BDF8" strokeWidth="7.5" strokeDasharray="6 4" strokeLinecap="round" opacity="0.95" />
                ) : (
                  <line x1={edge.ax} y1={edge.ay} x2={edge.bx} y2={edge.by} stroke="#FDE047" strokeWidth="7" strokeLinecap="round" opacity="0.88" />
                )}
              </g>
            );
          });
        })()}

        {validDiplomatEdges &&
          Array.from(validDiplomatEdges).map((eid) => {
            const edge = topo.edges[eid];
            if (!edge) return null;
            return (
              <g key={`dp-${eid}`} className="cursor-pointer" onClick={() => onEdgeClick?.(eid, 'diplomat')}>
                <line x1={edge.ax} y1={edge.ay} x2={edge.bx} y2={edge.by} stroke="transparent" strokeWidth="20" />
                <circle cx={edge.mx} cy={edge.my} r="10" fill="#F87171" fillOpacity="0.8" stroke="#7F1D1D" strokeWidth="2" />
              </g>
            );
          })}

        {movableShipEdges &&
          Array.from(movableShipEdges).map((eid) => {
            const edge = topo.edges[eid];
            if (!edge) return null;
            return (
              <g key={`ms-${eid}`} className="cursor-pointer" onClick={() => onEdgeClick?.(eid, 'move')}>
                <line x1={edge.ax} y1={edge.ay} x2={edge.bx} y2={edge.by} stroke="transparent" strokeWidth="20" />
                <circle cx={edge.mx} cy={edge.my} r="10" fill="none" stroke="#67E8F9" strokeWidth="3" strokeDasharray="4 3" />
              </g>
            );
          })}

        {/* Active Robber, Pirate & Merchant tokens */}
        {gameState?.robberHexKey && (() => {
          const h = gameState.hexes[gameState.robberHexKey];
          if (!h) return null;
          const { x: cx, y: cy } = axialToPixel(h.q, h.r);
          return <RobberPawn x={cx + (h.number ? 21 : 0)} y={cy + (h.number ? 2 : 0)} />;
        })()}

        {gameState?.pirateHexKey && (() => {
          const h = gameState.hexes[gameState.pirateHexKey];
          if (!h) return null;
          const { x: cx, y: cy } = axialToPixel(h.q, h.r);
          return <PirateShip x={cx} y={cy} />;
        })()}

        {gameState?.merchantHexKey && (() => {
          const h = gameState.hexes[gameState.merchantHexKey];
          if (!h) return null;
          const { x: cx, y: cy } = axialToPixel(h.q, h.r);
          return <MerchantCone x={cx - 21} y={cy + 2} />;
        })()}

        {/* Placed Settlements & Cities (with C&K City Walls & Metropolises) */}
        {gameState &&
          Object.entries(gameState.buildings).map(([nid, b]) => {
            const node = topo.nodes[nid];
            if (!node) return null;
            return (
              <WoodenPiece
                key={nid}
                kind={b.kind}
                x={node.x}
                y={node.y}
                colorIndex={gameState.players[b.playerIndex]?.colorIndex ?? b.playerIndex}
                hasWall={b.hasWall}
                metropolis={b.metropolis}
              />
            );
          })}

        {/* Placed C&K Knights */}
        {gameState?.knights &&
          Object.entries(gameState.knights).map(([nid, k]) => {
            const node = topo.nodes[nid];
            if (!node) return null;
            const isTarget = Boolean(validIntrigueNodes?.has(nid) || validKnightNodes?.has(nid));
            return (
              <KnightToken
                key={`kn-${nid}`}
                x={node.x}
                y={node.y}
                colorIndex={gameState.players[k.playerIndex]?.colorIndex ?? k.playerIndex}
                strength={k.strength}
                active={k.active}
                highlighted={Boolean(highlightedKnightNodes?.has(nid) || isTarget)}
                isMoving={movingKnightNodeId === nid}
                onClick={() => onKnightClick?.(nid)}
              />
            );
          })}

        {/* Interactive Node highlights (Settlement / City / Knight / City Wall) */}
        {validNodes &&
          Array.from(validNodes).map((nid) => {
            const node = topo.nodes[nid];
            if (!node) return null;
            return (
              <g key={`vn-${nid}`} className="cursor-pointer" onClick={() => onNodeClick?.(nid)}>
                <circle cx={node.x} cy={node.y} r="13" fill="transparent" />
                <circle
                  cx={node.x}
                  cy={node.y}
                  r="8.5"
                  fill="#FDE047"
                  fillOpacity="0.88"
                  stroke="#713F12"
                  strokeWidth="2.2"
                />
              </g>
            );
          })}

        {validKnightNodes &&
          Array.from(validKnightNodes).map((nid) => {
            const node = topo.nodes[nid];
            if (!node || gameState?.knights?.[nid]) return null;
            return (
              <g key={`vk-${nid}`} className="cursor-pointer" onClick={() => onNodeClick?.(nid)}>
                <circle cx={node.x} cy={node.y} r="14" fill="transparent" />
                <circle
                  cx={node.x}
                  cy={node.y}
                  r="9.5"
                  fill="#38BDF8"
                  fillOpacity="0.85"
                  stroke="#0C4A6E"
                  strokeWidth="2.2"
                />
              </g>
            );
          })}

        {validWallNodes &&
          Array.from(validWallNodes).map((nid) => {
            const node = topo.nodes[nid];
            if (!node) return null;
            return (
              <g key={`vw-${nid}`} className="cursor-pointer" onClick={() => onNodeClick?.(nid)}>
                <rect x={node.x - 17} y={node.y - 12} width="34" height="26" rx="4" fill="transparent" stroke="#FACC15" strokeWidth="3" strokeDasharray="5 3" />
              </g>
            );
          })}

        {validCityNodes &&
          Array.from(validCityNodes).map((nid) => {
            const node = topo.nodes[nid];
            if (!node) return null;
            return (
              <g
                key={`vc-${nid}`}
                className="cursor-pointer"
                pointerEvents="all"
                onClick={() => onNodeClick?.(nid)}
              >
                <circle cx={node.x} cy={node.y} r="22" fill="transparent" />
                <circle
                  cx={node.x}
                  cy={node.y}
                  r="17"
                  fill="#FEF08A"
                  fillOpacity="0.2"
                  stroke="#FEF08A"
                  strokeWidth="3.2"
                  strokeDasharray="5 3"
                />
              </g>
            );
          })}
      </svg>
    </div>
  );
};
