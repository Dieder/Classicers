import { memo } from 'react';
import { getTileDef } from './tiles';
import {
  type Direction,
  type MagicFigure,
  type MeepleKind,
  PLAYER_COLORS,
  type PlayerColor,
  type TileDef,
  type TradeGood,
} from './types';

const EDGE_MID: Record<Direction, [number, number]> = {
  0: [50, 0],
  1: [100, 50],
  2: [50, 100],
  3: [0, 50],
};

function edgeCornerSpan(dir: Direction): [[number, number], [number, number]] {
  switch (dir) {
    case 0:
      return [
        [0, 0],
        [100, 0],
      ];
    case 1:
      return [
        [100, 0],
        [100, 100],
      ];
    case 2:
      return [
        [100, 100],
        [0, 100],
      ];
    case 3:
      return [
        [0, 100],
        [0, 0],
      ];
  }
}

/** Deterministic mini hash from string so grass speckles / roofs stay stable across renders. */
function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/** Coat of arms (shield) emblem */
function ShieldEmblem({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x}, ${y})`}>
      <path
        d="M-6,-7 L6,-7 L6,0 C6,4.8 0,8.2 0,8.2 C0,8.2 -6,4.8 -6,0 Z"
        fill="#1D4ED8"
        stroke="#F8E7B9"
        strokeWidth="1.4"
      />
      <path
        d="M0,-4.5 L0,4.5 M-2.8,-0.6 C-2.8,-2.8 0,-2.8 0,0.4 C0,-2.8 2.8,-2.8 2.8,-0.6 M-2.6,1.6 L2.6,1.6"
        stroke="#FACC15"
        strokeWidth="1.35"
        strokeLinecap="round"
        fill="none"
      />
    </g>
  );
}

/** Trade good emblem (Wine / Grain / Cloth) */
export function GoodBadgeSvg({
  good,
  x,
  y,
  scale = 1,
}: {
  good: TradeGood;
  x: number;
  y: number;
  scale?: number;
}) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <circle r="7.5" fill="#FBF3E0" stroke="#785328" strokeWidth="1.2" />
      {good === 'wine' && (
        <g>
          <rect x="-4" y="-4.5" width="8" height="9" rx="2.6" fill="#7C2D12" />
          <line x1="-4" y1="-1.5" x2="4" y2="-1.5" stroke="#D4A373" strokeWidth="1.1" />
          <line x1="-4" y1="1.8" x2="4" y2="1.8" stroke="#D4A373" strokeWidth="1.1" />
          <circle cx="0" cy="0.2" r="1.2" fill="#DC2626" />
        </g>
      )}
      {good === 'grain' && (
        <g stroke="#B45309" strokeWidth="1.2" strokeLinecap="round" fill="#F59E0B">
          <line x1="0" y1="4.8" x2="0" y2="-4.2" />
          <ellipse cx="-2.2" cy="-2" rx="1.2" ry="2.2" transform="rotate(-32 -2.2 -2)" />
          <ellipse cx="2.2" cy="-2" rx="1.2" ry="2.2" transform="rotate(32 2.2 -2)" />
          <ellipse cx="-2.2" cy="1.2" rx="1.2" ry="2" transform="rotate(-32 -2.2 1.2)" />
          <ellipse cx="2.2" cy="1.2" rx="1.2" ry="2" transform="rotate(32 2.2 1.2)" />
        </g>
      )}
      {good === 'cloth' && (
        <g>
          <path
            d="M-4.2,-3.2 L4.2,-3.2 L4.2,3.4 C1.5,4.8 -1.5,1.8 -4.2,3.4 Z"
            fill="#B91C1C"
            stroke="#7F1D1D"
            strokeWidth="0.9"
          />
          <line x1="-2.8" y1="-1.2" x2="2.8" y2="-1.2" stroke="#FCA5A5" strokeWidth="0.9" />
          <line x1="-2.2" y1="0.8" x2="2.5" y2="0.8" stroke="#FCA5A5" strokeWidth="0.8" />
        </g>
      )}
    </g>
  );
}

/** Miniature medieval rooftop cluster inside a city segment */
function CityRoofs({ seed, cx, cy, count = 3 }: { seed: number; cx: number; cy: number; count?: number }) {
  const roofs = [];
  for (let i = 0; i < count; i++) {
    const angle = ((seed + i * 137) % 360) * (Math.PI / 180);
    const dist = i === 0 ? 0 : 7 + ((seed + i * 29) % 6);
    const rx = Math.max(10, Math.min(90, cx + Math.cos(angle) * dist));
    const ry = Math.max(10, Math.min(90, cy + Math.sin(angle) * dist));
    const w = 8 + ((seed + i * 7) % 4);
    const h = 5 + ((seed + i * 5) % 3);
    const rot = ((seed + i * 53) % 70) - 35;
    const tone = i % 2 === 0 ? '#C25932' : '#A64526';
    roofs.push(
      <g key={i} transform={`translate(${rx.toFixed(1)}, ${ry.toFixed(1)}) rotate(${rot})`}>
        <rect
          x={-w / 2}
          y={-h / 2}
          width={w}
          height={h}
          rx="1"
          fill={tone}
          stroke="#5C2614"
          strokeWidth="0.7"
        />
        <line x1={-w / 2} y1="0" x2={w / 2} y2="0" stroke="#E08B63" strokeWidth="0.8" />
      </g>,
    );
  }
  return <g opacity="0.92">{roofs}</g>;
}

/** Renders a single city segment shape + wall + roofs + shields/cathedral/goods */
function CitySegmentSvg({
  edges,
  shields,
  cathedral,
  goods,
  seed,
  idx,
}: {
  edges: Direction[];
  shields?: number;
  cathedral?: boolean;
  goods?: TradeGood[];
  seed: number;
  idx: number;
}) {
  const s = new Set(edges);
  let d = '';
  let wallD = '';
  let cx = 50;
  let cy = 50;

  if (edges.length === 4) {
    d = 'M0,0 L100,0 L100,100 L0,100 Z';
    wallD = '';
    cx = 50;
    cy = 50;
  } else if (edges.length === 3) {
    const missing = ([0, 1, 2, 3] as Direction[]).find((e) => !s.has(e))!;
    if (missing === 2) {
      d = 'M0,0 L100,0 L100,100 Q50,62 0,100 Z';
      wallD = 'M100,100 Q50,62 0,100';
      cx = 50;
      cy = 34;
    } else if (missing === 0) {
      d = 'M0,100 L100,100 L100,0 Q50,38 0,0 Z';
      wallD = 'M0,0 Q50,38 100,0';
      cx = 50;
      cy = 66;
    } else if (missing === 1) {
      d = 'M0,0 L100,0 Q62,50 100,100 L0,100 Z';
      wallD = 'M100,0 Q62,50 100,100';
      cx = 34;
      cy = 50;
    } else {
      d = 'M100,0 L0,0 Q38,50 0,100 L100,100 Z';
      wallD = 'M0,0 Q38,50 0,100';
      cx = 66;
      cy = 50;
    }
  } else if (edges.length === 2) {
    if (s.has(1) && s.has(3)) {
      // Horizontal bridge E-W
      d = 'M0,22 Q50,36 100,22 L100,78 Q50,64 0,78 Z';
      wallD = 'M0,22 Q50,36 100,22 M0,78 Q50,64 100,78';
      cx = 50;
      cy = 50;
    } else if (s.has(0) && s.has(2)) {
      // Vertical bridge N-S
      d = 'M22,0 Q36,50 22,100 L78,100 Q64,50 78,0 Z';
      wallD = 'M22,0 Q36,50 22,100 M78,0 Q64,50 78,100';
      cx = 50;
      cy = 50;
    } else if (s.has(0) && s.has(3)) {
      // Corner NW
      d = 'M0,0 L100,0 Q42,42 0,100 Z';
      wallD = 'M100,0 Q42,42 0,100';
      cx = 26;
      cy = 26;
    } else if (s.has(0) && s.has(1)) {
      // Corner NE
      d = 'M0,0 L100,0 L100,100 Q58,42 0,0 Z';
      wallD = 'M0,0 Q58,42 100,100';
      cx = 74;
      cy = 26;
    } else if (s.has(1) && s.has(2)) {
      // Corner SE
      d = 'M100,0 L100,100 L0,100 Q58,58 100,0 Z';
      wallD = 'M100,0 Q58,58 0,100';
      cx = 74;
      cy = 74;
    } else {
      // Corner SW
      d = 'M0,0 L0,100 L100,100 Q42,58 0,0 Z';
      wallD = 'M0,0 Q42,58 100,100';
      cx = 26;
      cy = 74;
    }
  } else if (edges.length === 1) {
    const e = edges[0];
    const [[x1, y1], [x2, y2]] = edgeCornerSpan(e);
    if (e === 0) {
      d = `M${x1},${y1} L${x2},${y2} Q50,48 ${x1},${y1} Z`;
      wallD = `M${x2},${y2} Q50,48 ${x1},${y1}`;
      cx = 50;
      cy = 13;
    } else if (e === 1) {
      d = `M${x1},${y1} L${x2},${y2} Q52,50 ${x1},${y1} Z`;
      wallD = `M${x2},${y2} Q52,50 ${x1},${y1}`;
      cx = 87;
      cy = 50;
    } else if (e === 2) {
      d = `M${x1},${y1} L${x2},${y2} Q50,52 ${x1},${y1} Z`;
      wallD = `M${x2},${y2} Q50,52 ${x1},${y1}`;
      cx = 50;
      cy = 87;
    } else {
      d = `M${x1},${y1} L${x2},${y2} Q48,50 ${x1},${y1} Z`;
      wallD = `M${x2},${y2} Q48,50 ${x1},${y1}`;
      cx = 13;
      cy = 50;
    }
  }

  return (
    <g>
      <path d={d} fill={`url(#carc-city-${idx % 2})`} />
      <CityRoofs
        seed={seed + idx * 31}
        cx={cx}
        cy={cy}
        count={edges.length === 4 ? 7 : edges.length === 3 ? 5 : edges.length === 2 ? 3 : 1}
      />
      {wallD && (
        <>
          <path d={wallD} fill="none" stroke="#4B2B17" strokeWidth="7.5" strokeLinecap="round" />
          <path d={wallD} fill="none" stroke="#D9BE94" strokeWidth="4.6" strokeLinecap="round" />
          <path
            d={wallD}
            fill="none"
            stroke="#8B633F"
            strokeWidth="2.2"
            strokeDasharray="4 4.5"
            strokeLinecap="butt"
          />
        </>
      )}
      {cathedral && (
        <g transform={`translate(${cx}, ${cy})`}>
          <circle r="24" fill="#B99C73" stroke="#5A3E24" strokeWidth="1.5" />
          <path d="M-20,0 L20,0 M0,-20 L0,20" stroke="#78350F" strokeWidth="9" />
          <path d="M-19,0 L19,0 M0,-19 L0,19" stroke="#E5D5B7" strokeWidth="6" />
          <polygon points="0,-13 10,-2 6,11 -6,11 -10,-2" fill="#92400E" stroke="#F8E7B9" strokeWidth="1.2" />
          <circle r="6" fill="#2563EB" stroke="#FDE68A" strokeWidth="1.6" />
          <circle r="2.6" fill="#FBBF24" />
        </g>
      )}
      {shields && shields > 0 && (
        <ShieldEmblem
          x={edges.length === 4 ? 22 : edges.length === 2 ? Math.min(78, Math.max(22, cx + (cx < 50 ? 12 : -12))) : cx + 18}
          y={edges.length === 4 ? 22 : edges.length === 2 ? Math.min(78, Math.max(22, cy + (cy < 50 ? 12 : -12))) : cy + 6}
        />
      )}
      {goods &&
        goods.map((g, gi) => (
          <GoodBadgeSvg
            key={gi}
            good={g}
            x={Math.min(86, Math.max(14, cx - (cx > 65 ? 16 : -14)))}
            y={Math.min(86, Math.max(14, cy + gi * 14 - (edges.length === 1 ? 0 : 12)))}
          />
        ))}
    </g>
  );
}

/** Winding cerulean river path across the tile */
function RiverSvg({ def }: { def: TileDef }) {
  const riverDirs: Direction[] = [];
  for (let d = 0 as Direction; d < 4; d = (d + 1) as Direction) {
    if (def.edges[d] === 'river') riverDirs.push(d);
  }
  if (riverDirs.length === 0) return null;

  let pathD = '';
  if (def.riverStart && riverDirs.length === 1) {
    const [ex, ey] = EDGE_MID[riverDirs[0]];
    pathD = `M50,42 Q52,68 ${ex},${ey}`;
  } else if (def.riverEnd && riverDirs.length === 1) {
    const [ex, ey] = EDGE_MID[riverDirs[0]];
    pathD = `M${ex},${ey} Q50,28 50,52`;
  } else if (riverDirs.length === 2) {
    const [x1, y1] = EDGE_MID[riverDirs[0]];
    const [x2, y2] = EDGE_MID[riverDirs[1]];
    pathD = `M${x1},${y1} Q50,50 ${x2},${y2}`;
  }

  return (
    <g>
      {pathD && (
        <>
          <path d={pathD} fill="none" stroke="#9B8356" strokeWidth="22" strokeLinecap="round" />
          <path d={pathD} fill="none" stroke="#2B7BB9" strokeWidth="16" strokeLinecap="round" />
          <path d={pathD} fill="none" stroke="#5BB3EA" strokeWidth="6" strokeLinecap="round" opacity="0.7" />
        </>
      )}
      {def.riverStart && (
        <g transform="translate(50, 42)">
          <circle r="13" fill="#9B8356" />
          <circle r="10" fill="#2563EB" />
          <circle r="5" fill="#93C5FD" />
          <path d="M-8,-6 Q-12,-14 -4,-13" fill="none" stroke="#57534E" strokeWidth="3.5" strokeLinecap="round" />
        </g>
      )}
      {def.riverEnd && (
        <g transform="translate(50, 56)">
          <ellipse rx="25" ry="20" fill="#9B8356" />
          <ellipse rx="21" ry="16" fill="#1D6FA5" />
          <ellipse cx="-4" cy="-3" rx="11" ry="6" fill="#60A5FA" opacity="0.55" />
        </g>
      )}
    </g>
  );
}

/** Cobblestone roads, wooden bridges, inns, and crossroads village */
function RoadsSvg({ def }: { def: TileDef }) {
  return (
    <g>
      {def.roads.map((r) => {
        let d = '';
        if (r.edges.length === 2) {
          const [x1, y1] = EDGE_MID[r.edges[0]];
          const [x2, y2] = EDGE_MID[r.edges[1]];
          d = `M${x1},${y1} Q50,50 ${x2},${y2}`;
        } else if (r.edges.length === 1) {
          const [x1, y1] = EDGE_MID[r.edges[0]];
          const tx = r.terminal === 'city' ? 50 + (x1 - 50) * 0.25 : 50;
          const ty = r.terminal === 'city' ? 50 + (y1 - 50) * 0.25 : 50;
          d = `M${x1},${y1} L${tx},${ty}`;
        }

        // Draw bridge planks if crossing river or another road
        const isBridgeSeg = def.hasBridge && r.edges.length === 2;
        return (
          <g key={r.id}>
            <path d={d} fill="none" stroke="#8C7350" strokeWidth={isBridgeSeg ? 14 : 11.5} strokeLinecap="butt" />
            <path
              d={d}
              fill="none"
              stroke={isBridgeSeg ? '#B4844E' : '#EFE2C5'}
              strokeWidth={isBridgeSeg ? 10 : 8}
              strokeLinecap="butt"
            />
            {isBridgeSeg && (
              <path
                d={d}
                fill="none"
                stroke="#6D4422"
                strokeWidth="8.5"
                strokeDasharray="2.5 3.5"
              />
            )}
            {r.inn && (
              <g transform={`translate(${r.anchor[0] + (r.edges.includes(0) ? 16 : 0)}, ${r.anchor[1] + (r.edges.includes(1) ? 15 : 0)})`}>
                <ellipse cx="4" cy="4" rx="10" ry="7" fill="#38BDF8" stroke="#0369A1" strokeWidth="1" opacity="0.85" />
                <rect x="-9" y="-9" width="12" height="9" rx="1.5" fill="#B45309" stroke="#451A03" strokeWidth="1" />
                <polygon points="-10,-9 -3,-15 4,-9" fill="#991B1B" />
                <circle cx="-3" cy="-4.5" r="2" fill="#FDE047" />
              </g>
            )}
          </g>
        );
      })}
      {def.hasVillage && (
        <g transform="translate(50, 50)">
          <circle r="11" fill="#A0855B" />
          <circle r="8.5" fill="#E5D5B2" />
          <rect x="-7" y="-8" width="6" height="5" fill="#B45309" stroke="#451A03" strokeWidth="0.8" />
          <rect x="2" y="2" width="6" height="5" fill="#A64526" stroke="#451A03" strokeWidth="0.8" />
        </g>
      )}
    </g>
  );
}

/** Red-roofed medieval abbey / monastery */
function MonasterySvg() {
  return (
    <g transform="translate(50, 50)">
      {/* Courtyard hedge/wall */}
      <rect x="-19" y="-17" width="38" height="34" rx="5" fill="#4B7A3B" stroke="#8F7852" strokeWidth="2.5" />
      <rect x="-14" y="-12" width="28" height="24" rx="2" fill="#C9A87D" opacity="0.55" />
      {/* Abbey body */}
      <rect x="-12" y="-5" width="24" height="14" rx="1.5" fill="#EFE4CC" stroke="#5C3A21" strokeWidth="1.2" />
      <polygon points="-14,-4 0,-13 14,-4" fill="#B93827" stroke="#5C1D13" strokeWidth="1" />
      {/* Bell tower */}
      <rect x="-5" y="-17" width="10" height="12" fill="#EFE4CC" stroke="#5C3A21" strokeWidth="1.1" />
      <polygon points="-6.5,-17 0,-25 6.5,-17" fill="#991B1B" />
      {/* Door */}
      <path d="M-2.5,9 L-2.5,4 A2.5,2.5 0 0 1 2.5,4 L2.5,9 Z" fill="#451A03" />
    </g>
  );
}

/** Trimmed ornamental garden (The Abbot expansion) */
function GardenSvg() {
  return (
    <g transform="translate(50, 50)">
      <rect x="-16" y="-16" width="32" height="32" rx="4" fill="#2F6E35" stroke="#D4C5A1" strokeWidth="2" />
      <line x1="-15" y1="0" x2="15" y2="0" stroke="#E5D5B2" strokeWidth="3.5" />
      <line x1="0" y1="-15" x2="0" y2="15" stroke="#E5D5B2" strokeWidth="3.5" />
      <circle cx="-7.5" cy="-7.5" r="4" fill="#EC4899" />
      <circle cx="7.5" cy="-7.5" r="4" fill="#FACC15" />
      <circle cx="-7.5" cy="7.5" r="4" fill="#A855F7" />
      <circle cx="7.5" cy="7.5" r="4" fill="#F97316" />
      <circle r="4.5" fill="#93C5FD" stroke="#E5E7EB" strokeWidth="1.2" />
    </g>
  );
}

/** Wooden Meeple / Special Figure icon (used on board & sidebar) */
export function MeepleFigureSvg({
  color,
  kind,
  size = 24,
  lying = false,
}: {
  color: PlayerColor;
  kind: MeepleKind;
  size?: number;
  lying?: boolean;
}) {
  const palette = PLAYER_COLORS[color];
  const scale = kind === 'large' ? 1.24 : 1;

  return (
    <svg
      width={size}
      height={size}
      viewBox="-19 -19 38 38"
      className="overflow-visible pointer-events-none select-none"
      style={{
        filter: 'drop-shadow(0 2px 3.5px rgba(0,0,0,0.68))',
        transform: lying ? 'rotate(-80deg) scale(0.95)' : undefined,
      }}
    >
      <g transform={`scale(${scale})`}>
        {kind === 'abbot' ? (
          <>
            <path
              d="M-6,12 L-8,1 L-5,-3 L0,-14 L5,-3 L8,1 L6,12 Z"
              fill={palette.fill}
              stroke="#FFF8E7"
              strokeWidth="3.2"
              strokeLinejoin="round"
            />
            <path
              d="M-6,12 L-8,1 L-5,-3 L0,-14 L5,-3 L8,1 L6,12 Z"
              fill={palette.fill}
              stroke={palette.dark}
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            <circle cx="0" cy="-6" r="4.2" fill={palette.fill} stroke={palette.dark} strokeWidth="1.4" />
            <line x1="0" y1="-15.5" x2="0" y2="-10.5" stroke="#FEF08A" strokeWidth="1.9" strokeLinecap="round" />
            <line x1="-2.5" y1="-13" x2="2.5" y2="-13" stroke="#FEF08A" strokeWidth="1.9" strokeLinecap="round" />
          </>
        ) : kind === 'builder' ? (
          <>
            <path
              d="M-7,12 C-7,5 -4,3 -4,0 C-4,-2 -7,-4 -6,-8 L-3,-13 L3,-13 L6,-8 C7,-4 4,-2 4,0 C4,3 7,5 7,12 Z"
              fill={palette.fill}
              stroke="#FFF8E7"
              strokeWidth="3.2"
              strokeLinejoin="round"
            />
            <path
              d="M-7,12 C-7,5 -4,3 -4,0 C-4,-2 -7,-4 -6,-8 L-3,-13 L3,-13 L6,-8 C7,-4 4,-2 4,0 C4,3 7,5 7,12 Z"
              fill={palette.fill}
              stroke={palette.dark}
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            <rect x="-5" y="1" width="10" height="2.6" rx="1" fill="#FDE68A" />
          </>
        ) : kind === 'pig' ? (
          <g transform="translate(0, 1)">
            <ellipse cx="0" cy="0" rx="11.5" ry="7.6" fill={palette.fill} stroke="#FFF8E7" strokeWidth="2.8" />
            <ellipse cx="0" cy="0" rx="11.5" ry="7.6" fill={palette.fill} stroke={palette.dark} strokeWidth="1.5" />
            <ellipse cx="-10.5" cy="0" rx="3.2" ry="2.5" fill={palette.light} stroke={palette.dark} strokeWidth="1.1" />
            <circle cx="-6" cy="-2.2" r="1.2" fill={palette.dark} />
            <path d="M-7,5 L-7,10.5 M-2,6 L-2,10.5 M3,6 L3,10.5 M8,5 L8,10.5" stroke={palette.dark} strokeWidth="2.3" strokeLinecap="round" />
            <path d="M10.5,-1 C14,-3 14,3 11,2" fill="none" stroke={palette.dark} strokeWidth="1.5" strokeLinecap="round" />
          </g>
        ) : (
          /* Standard & Large Meeple silhouette with crisp light wooden rim */
          <>
            <path
              d="M0,-12.5 C3.4,-12.5 5.4,-10 5.4,-7 C5.4,-5.2 4.3,-3.8 3.2,-3 L11.5,0.5 C12.6,1 12.6,3 11,3.5 L6.5,4.2 L8.8,11.8 C9.1,13 8,13.5 6.8,13.5 L2.2,13.5 L0,7.5 L-2.2,13.5 L-6.8,13.5 C-8,13.5 -9.1,13 -8.8,11.8 L-6.5,4.2 L-11,3.5 C-12.6,3 -12.6,1 -11.5,0.5 L-3.2,-3 C-4.3,-3.8 -5.4,-5.2 -5.4,-7 C-5.4,-10 -3.4,-12.5 0,-12.5 Z"
              fill={palette.fill}
              stroke="#FFF8E7"
              strokeWidth="3.2"
              strokeLinejoin="round"
            />
            <path
              d="M0,-12.5 C3.4,-12.5 5.4,-10 5.4,-7 C5.4,-5.2 4.3,-3.8 3.2,-3 L11.5,0.5 C12.6,1 12.6,3 11,3.5 L6.5,4.2 L8.8,11.8 C9.1,13 8,13.5 6.8,13.5 L2.2,13.5 L0,7.5 L-2.2,13.5 L-6.8,13.5 C-8,13.5 -9.1,13 -8.8,11.8 L-6.5,4.2 L-11,3.5 C-12.6,3 -12.6,1 -11.5,0.5 L-3.2,-3 C-4.3,-3.8 -5.4,-5.2 -5.4,-7 C-5.4,-10 -3.4,-12.5 0,-12.5 Z"
              fill={palette.fill}
              stroke={palette.dark}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            {kind === 'large' && (
              <circle cx="0" cy="1.8" r="2.9" fill="#FDE68A" stroke={palette.dark} strokeWidth="0.9" />
            )}
            {lying && (
              <circle cx="0" cy="-7" r="1.6" fill="#FEF9C3" opacity="0.95" />
            )}
          </>
        )}
      </g>
    </svg>
  );
}

/** Neutral Mage (purple) or Witch (orange) hat figure */
export function MagicFigureSvg({ kind, size = 28 }: { kind: MagicFigure; size?: number }) {
  const fill = kind === 'mage' ? '#7E22CE' : '#EA580C';
  const stroke = kind === 'mage' ? '#3B0764' : '#7C2D12';
  const star = kind === 'mage' ? '#FDE047' : '#FED7AA';
  return (
    <svg
      width={size}
      height={size}
      viewBox="-16 -18 32 34"
      className="overflow-visible pointer-events-none select-none"
      style={{ filter: 'drop-shadow(0 2px 3px rgba(0,0,0,0.6))' }}
    >
      <path d="M-9,13 L-5,1 L5,1 L9,13 Z" fill={fill} stroke={stroke} strokeWidth="1.6" />
      <ellipse cx="0" cy="0" rx="11" ry="3.2" fill={fill} stroke={stroke} strokeWidth="1.5" />
      <path d="M-6,0 L0,-16 L6,0 Z" fill={fill} stroke={stroke} strokeWidth="1.5" strokeLinejoin="round" />
      <circle cx="0" cy="-5" r="2.1" fill={star} />
    </svg>
  );
}

/** Gold Ingot stack badge */
export function GoldIngotSvg({ count, size = 22 }: { count: number; size?: number }) {
  return (
    <div
      className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-[#422006]/85 border border-[#FACC15] shadow-md pointer-events-none"
      style={{ fontSize: Math.max(9, size * 0.44) }}
    >
      <svg width={size * 0.72} height={size * 0.5} viewBox="0 0 20 14">
        <polygon points="4,2 16,2 19,12 1,12" fill="#FACC15" stroke="#854D0E" strokeWidth="1.4" />
        <polygon points="5.5,3.5 14.5,3.5 15.8,8 4.2,8" fill="#FEF08A" />
      </svg>
      <span className="font-bold text-[#FEF08A] leading-none">{count}</span>
    </div>
  );
}

/** Complete lush illustrated Medieval Roads tile */
export const TileSvg = memo(function TileSvg({
  defId,
  rotation = 0,
  size,
  className = '',
  showCode = false,
}: {
  defId: string;
  rotation?: Direction;
  size?: number;
  className?: string;
  showCode?: boolean;
}) {
  const def = getTileDef(defId);
  const seed = hashStr(def.id);

  // Subtle decorative trees placed safely on meadow corners
  const tufts: [number, number, number][] = [];
  for (let i = 0; i < 6; i++) {
    const tx = 10 + ((seed + i * 37) % 80);
    const ty = 10 + ((seed + i * 61) % 80);
    tufts.push([tx, ty, 1.5 + ((seed + i) % 3) * 0.6]);
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={`block select-none ${className}`}
    >
      <defs>
        <linearGradient id="carc-grass" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#7AB24F" />
          <stop offset="55%" stopColor="#6AA143" />
          <stop offset="100%" stopColor="#5B8F39" />
        </linearGradient>
        <radialGradient id="carc-city-0" cx="50%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#E4CBA4" />
          <stop offset="100%" stopColor="#C8A677" />
        </radialGradient>
        <radialGradient id="carc-city-1" cx="40%" cy="55%" r="75%">
          <stop offset="0%" stopColor="#DEC298" />
          <stop offset="100%" stopColor="#C09D6E" />
        </radialGradient>
      </defs>

      <g transform={`rotate(${rotation * 90}, 50, 50)`}>
        {/* Sunlit meadow background */}
        <rect x="0" y="0" width="100" height="100" fill="url(#carc-grass)" />

        {/* Subtle meadow texture & wildflowers */}
        {tufts.map(([tx, ty, r], idx) => (
          <circle
            key={idx}
            cx={tx}
            cy={ty}
            r={r}
            fill={idx % 3 === 0 ? '#4D7C2F' : '#8FC95E'}
            opacity={0.42}
          />
        ))}

        {/* River first so bridges sit above it */}
        <RiverSvg def={def} />

        {/* Roads */}
        <RoadsSvg def={def} />

        {/* Cities (drawn over road ends for crisp walls!) */}
        {def.cities.map((c, idx) => (
          <CitySegmentSvg
            key={c.id}
            edges={c.edges}
            shields={c.shields}
            cathedral={c.cathedral}
            goods={c.goods}
            seed={seed}
            idx={idx}
          />
        ))}

        {/* Monastery */}
        {def.monastery && <MonasterySvg />}

        {/* Ornamental Garden (The Abbot) */}
        {def.garden && !def.monastery && <GardenSvg />}

        {/* Gold Mines tile badge */}
        {def.hasGoldSymbol && (
          <g transform="translate(82, 82)">
            <circle r="9.5" fill="#422006" stroke="#FACC15" strokeWidth="1.4" />
            <polygon points="-5,3 -3,-4 3,-4 5,3" fill="#FACC15" />
            <polygon points="-3.4,1 -2.2,-2.4 2.2,-2.4 3.4,1" fill="#FEF08A" />
          </g>
        )}

        {/* Mage & Witch tile badge */}
        {def.hasMagicSymbol && (
          <g transform="translate(82, 18)">
            <circle r="9.5" fill="#2E1065" stroke="#C084FC" strokeWidth="1.4" />
            <path d="M-4.5,3.5 L0,-5.5 L4.5,3.5 Z" fill="#A855F7" />
            <ellipse cx="0" cy="3.5" rx="6" ry="1.8" fill="#E9D5FF" />
          </g>
        )}

        {/* Crisp bevel tile edge */}
        <rect
          x="0.5"
          y="0.5"
          width="99"
          height="99"
          fill="none"
          stroke={def.isStartTile ? '#FDE68A' : 'rgba(28, 38, 20, 0.34)'}
          strokeWidth={def.isStartTile ? 2.2 : 1}
        />
      </g>

      {showCode && (
        <text
          x="5"
          y="95"
          fontSize="8"
          fill="rgba(255,255,255,0.85)"
          stroke="rgba(0,0,0,0.65)"
          strokeWidth="1.6"
          paintOrder="stroke"
        >
          {def.code}
        </text>
      )}
    </svg>
  );
});
