import { PLAYER_COLOR_META, TOKEN_ART } from './constants';
import { TurtleMarker } from './TokenIcons';
import type { ScoreBreakdown } from './types';

interface ScoreTrackProps {
  scores: ScoreBreakdown[];
  title?: string;
}

/**
 * Correctly numbered 0–60 serpentine ocean scoreboard for Rifrijk.
 * Preserves the lush coral-and-sandstone aesthetic of scorebord_b6be1852.png
 * using a veiled reef backdrop while rendering strictly sequential 0..60 tiles!
 */
export function ScoreTrack({ scores, title = 'Scorespoor 0–60' }: ScoreTrackProps) {
  const rows: number[][] = [
    Array.from({ length: 15 }, (_, i) => i),      // 0..14
    Array.from({ length: 15 }, (_, i) => 15 + i), // 15..29
    Array.from({ length: 15 }, (_, i) => 30 + i), // 30..44
    Array.from({ length: 16 }, (_, i) => 45 + i), // 45..60
  ];

  const coords: Record<number, { x: number; y: number }> = {};
  const rowYs = [72, 146, 220, 294];
  rows.forEach((row, rIdx) => {
    const leftX = 58;
    const rightX = 842;
    const step = (rightX - leftX) / (row.length - 1);
    const reverse = rIdx % 2 === 1;
    row.forEach((num, cIdx) => {
      const x = reverse ? rightX - cIdx * step : leftX + cIdx * step;
      coords[num] = { x, y: rowYs[rIdx] };
    });
  });

  const pathSegments: string[] = [`M ${coords[0].x} ${coords[0].y}`];
  for (let i = 1; i <= 60; i++) {
    pathSegments.push(`L ${coords[i].x} ${coords[i].y}`);
  }
  const trackPath = pathSegments.join(' ');

  const markersByCell: Record<number, ScoreBreakdown[]> = {};
  for (const s of scores) {
    const cell = Math.max(0, Math.min(60, s.total));
    if (!markersByCell[cell]) markersByCell[cell] = [];
    markersByCell[cell].push(s);
  }

  return (
    <div className="w-full rounded-2xl border-2 border-amber-300/40 bg-[#062B3D] overflow-hidden shadow-2xl">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-gradient-to-r from-[#041F2E] via-[#073248] to-[#041F2E] border-b border-cyan-400/25">
        <div className="flex items-center gap-2.5">
          <span className="font-display text-sm font-bold text-amber-200 tracking-wide">
            {title}
          </span>
          <span className="text-[11px] text-cyan-200/75">
            0 t/m 60 doorlopend · +60 fiche bij score &gt; 60
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs">
          {scores.map((s) => {
            const meta = PLAYER_COLOR_META[s.color];
            return (
              <span
                key={s.playerId}
                className="inline-flex items-center gap-1.5 text-cyan-50 font-medium tabular-nums"
              >
                <TurtleMarker color={meta.fill} size={17} />
                <span>{s.playerName}</span>
                <span className="font-mono font-bold text-amber-300">{s.total}</span>
                {s.total > 60 && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-500/25 text-amber-200 text-[10px] font-bold">
                    +60
                  </span>
                )}
              </span>
            );
          })}
        </div>
      </div>

      <svg viewBox="0 0 900 348" className="w-full h-auto block select-none">
        <defs>
          <linearGradient id="rrOceanBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0E5A78" stopOpacity="0.88" />
            <stop offset="50%" stopColor="#083B54" stopOpacity="0.93" />
            <stop offset="100%" stopColor="#041F2E" stopOpacity="0.96" />
          </linearGradient>
          <linearGradient id="rrSunRay" x1="0.2" y1="0" x2="0.6" y2="1">
            <stop offset="0%" stopColor="#BAE6FD" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#7DD3FC" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="rrSandTile" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFFBEB" />
            <stop offset="55%" stopColor="#FDE68A" />
            <stop offset="100%" stopColor="#D6BA82" />
          </linearGradient>
          <radialGradient id="rrCoralBadge" cx="40%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#FDBA74" />
            <stop offset="50%" stopColor="#F97316" />
            <stop offset="100%" stopColor="#B91C1C" />
          </radialGradient>
          <radialGradient id="rrPearlStart" cx="38%" cy="32%" r="65%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="55%" stopColor="#FEF3C7" />
            <stop offset="100%" stopColor="#D97706" />
          </radialGradient>
          <radialGradient id="rrPearlFinish" cx="38%" cy="32%" r="65%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="55%" stopColor="#E0F2FE" />
            <stop offset="100%" stopColor="#0284C7" />
          </radialGradient>
          <linearGradient id="rrWoodPlank" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#B45309" />
            <stop offset="50%" stopColor="#78350F" />
            <stop offset="100%" stopColor="#451A03" />
          </linearGradient>
          <filter id="rrCellShadow" x="-25%" y="-25%" width="150%" height="160%">
            <feDropShadow dx="0" dy="2.5" stdDeviation="2.2" floodColor="#02131D" floodOpacity="0.6" />
          </filter>
          <filter id="rrBlurBg">
            <feGaussianBlur stdDeviation="8" />
          </filter>
          <clipPath id="rrShellClip0">
            <circle cx="0" cy="0" r="22" />
          </clipPath>
        </defs>

        {/* Blurred coral-reef atmosphere from attached scoreboard art (numbers fully blurred & veiled) */}
        <image
          href={TOKEN_ART.boardBackdrop}
          x="0"
          y="-40"
          width="900"
          height="420"
          preserveAspectRatio="xMidYMid slice"
          filter="url(#rrBlurBg)"
          opacity="0.55"
        />
        <rect width="900" height="348" fill="url(#rrOceanBg)" />

        {/* Soft sunlit rays */}
        <polygon points="160,0 320,0 440,348 220,348" fill="url(#rrSunRay)" />
        <polygon points="480,0 640,0 770,348 540,348" fill="url(#rrSunRay)" />

        {/* Wooden bevelled Rifrijk crest plank */}
        <g transform="translate(26, 8)" filter="url(#rrCellShadow)">
          <rect width="168" height="32" rx="8" fill="url(#rrWoodPlank)" stroke="#FBBF24" strokeWidth="1.8" />
          <path d="M12 6H156" stroke="rgba(255,255,255,0.2)" strokeWidth="1.5" strokeLinecap="round" />
          <text
            x="84"
            y="22"
            textAnchor="middle"
            fontSize="16"
            fontWeight="900"
            fill="#67E8F9"
            letterSpacing="1.4"
          >
            RIFRIJK
          </text>
        </g>

        {/* Subtle bubbles & coral sprigs framing the corners */}
        <g fill="#BAE6FD" opacity="0.25">
          <circle cx="226" cy="24" r="4" />
          <circle cx="242" cy="18" r="2.6" />
          <circle cx="720" cy="22" r="4.5" />
          <circle cx="738" cy="15" r="2.8" />
          <circle cx="848" cy="112" r="4" />
          <circle cx="52" cy="184" r="3.5" />
        </g>

        {/* Decorative mini coral silhouettes on left/right edges */}
        <g opacity="0.65">
          <path d="M18 340V304M18 320L8 308M18 314L28 302" stroke="#F43F5E" strokeWidth="5" strokeLinecap="round" />
          <path d="M882 340V302M882 320L870 306M882 316L894 300" stroke="#A855F7" strokeWidth="5" strokeLinecap="round" />
          <path d="M22 108V82M22 95L12 85" stroke="#F97316" strokeWidth="4" strokeLinecap="round" />
          <path d="M878 214V186M878 200L888 188" stroke="#38BDF8" strokeWidth="4" strokeLinecap="round" />
        </g>

        {/* Winding carved stone track ribbon */}
        <path
          d={trackPath}
          fill="none"
          stroke="#021826"
          strokeWidth="48"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d={trackPath}
          fill="none"
          stroke="#0E5A78"
          strokeWidth="43"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d={trackPath}
          fill="none"
          stroke="#E7CFA0"
          strokeWidth="36"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.52"
        />

        {/* Sequential numbered cells 0..60 */}
        {Array.from({ length: 61 }, (_, n) => {
          const pos = coords[n];
          const isStart = n === 0;
          const isFinish = n === 60;
          const isMajor = n > 0 && n < 60 && n % 10 === 0;
          const isFive = n > 0 && n < 60 && n % 5 === 0 && !isMajor;

          return (
            <g key={n} transform={`translate(${pos.x}, ${pos.y})`} filter="url(#rrCellShadow)">
              {isStart || isFinish ? (
                <>
                  <circle
                    r="24"
                    fill={isStart ? 'url(#rrPearlStart)' : 'url(#rrPearlFinish)'}
                    stroke="#FDE68A"
                    strokeWidth="3"
                  />
                  {isStart && (
                    <image
                      href={TOKEN_ART.startShell}
                      x="-22"
                      y="-22"
                      width="44"
                      height="44"
                      preserveAspectRatio="xMidYMid slice"
                      clipPath="url(#rrShellClip0)"
                      opacity="0.32"
                    />
                  )}
                  <circle
                    r="18.5"
                    fill="none"
                    stroke={isStart ? '#B45309' : '#0369A1'}
                    strokeWidth="1.4"
                    strokeDasharray="3 2"
                  />
                </>
              ) : isMajor ? (
                <>
                  {/* Fiery coral starburst rim */}
                  <circle r="22.5" fill="#7C2D12" opacity="0.7" />
                  <circle
                    r="20.5"
                    fill="url(#rrCoralBadge)"
                    stroke="#FEF3C7"
                    strokeWidth="2.4"
                  />
                  <circle r="16" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="1" />
                </>
              ) : isFive ? (
                <rect
                  x="-19.5"
                  y="-17.5"
                  width="39"
                  height="35"
                  rx="10"
                  fill="url(#rrSandTile)"
                  stroke="#D97706"
                  strokeWidth="2.3"
                />
              ) : (
                <rect
                  x="-18"
                  y="-16"
                  width="36"
                  height="32"
                  rx="7.5"
                  fill="url(#rrSandTile)"
                  stroke="#92400E"
                  strokeWidth="1.4"
                />
              )}
              <text
                y="5"
                textAnchor="middle"
                fontSize={isStart || isFinish ? '15.5' : isMajor ? '14' : '12.5'}
                fontWeight="800"
                fill={isMajor ? '#FFFFFF' : '#082F49'}
                fontFamily="monospace"
              >
                {n}
              </text>
            </g>
          );
        })}

        {/* Player turtle crest markers on their exact cell */}
        {Object.entries(markersByCell).map(([cellStr, list]) => {
          const cell = Number(cellStr);
          const pos = coords[cell];
          return list.map((s, idx) => {
            const offsetX = (idx - (list.length - 1) / 2) * 15;
            const offsetY = -22 - (idx % 2) * 6;
            const color = PLAYER_COLOR_META[s.color].fill;
            return (
              <g
                key={s.playerId}
                transform={`translate(${pos.x + offsetX}, ${pos.y + offsetY})`}
                filter="url(#rrCellShadow)"
              >
                <circle r="11" fill={color} stroke="#FFFFFF" strokeWidth="2.4" />
                <text y="3.8" textAnchor="middle" fontSize="9" fontWeight="900" fill="#FFFFFF">
                  {s.playerName.slice(0, 1).toUpperCase()}
                </text>
              </g>
            );
          });
        })}
      </svg>
    </div>
  );
}
