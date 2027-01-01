import { useState } from 'react';
import {
  CORAL_META,
  FISH_META,
  HAZARD_META,
  TILE_META,
  TOKEN_ART,
  getCoralArtUrl,
  getFishArtUrl,
  getHazardArtUrl,
  getTileArtUrl,
} from './constants';
import type { CoralColor, FishSpecies, HazardType, TileType } from './types';

/** Enhanced shaded SVG coral icon (used at tiny sizes or as graceful fallback). */
export function CoralIcon({
  color,
  damaged = false,
  size = 24,
  coveredByParrot = false,
}: {
  color: CoralColor;
  damaged?: boolean;
  size?: number;
  coveredByParrot?: boolean;
}) {
  const meta = CORAL_META[color];
  const gid = `rrCoralSvg_${color}`;
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className="shrink-0 drop-shadow-sm">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0%" stopColor={meta.lightHex} />
          <stop offset="42%" stopColor={meta.hex} />
          <stop offset="100%" stopColor={meta.darkHex} />
        </linearGradient>
      </defs>
      {color === 'red' && (
        <g strokeLinecap="round" strokeLinejoin="round">
          <ellipse cx="16" cy="27" rx="7" ry="2.6" fill="#57534E" stroke="#292524" strokeWidth="0.9" />
          <path
            d="M16 26.5V15M16 21L9.5 15L7.5 10M10 15L11 10.5M16 17L22.5 12L24.5 7M22 12L20 6.5M16 15L15 7.5M15 11L12 6.5"
            fill="none"
            stroke={meta.darkHex}
            strokeWidth="5.2"
          />
          <path
            d="M16 26.5V15M16 21L9.5 15L7.5 10M10 15L11 10.5M16 17L22.5 12L24.5 7M22 12L20 6.5M16 15L15 7.5M15 11L12 6.5"
            fill="none"
            stroke={`url(#${gid})`}
            strokeWidth="3.6"
          />
          <path
            d="M16 24V15M16 20L10 14.5M16 16.5L22 11.5M15.6 14L14.8 8.2"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="0.9"
            opacity="0.65"
          />
        </g>
      )}
      {color === 'blue' && (
        <g>
          <ellipse cx="16" cy="26.5" rx="8" ry="2.6" fill="#57534E" stroke="#292524" strokeWidth="0.9" />
          <path
            d="M9 26C8 19.5 10 12.5 13 8.5C14.5 6.5 17.5 6.5 19 8.5C22 12.5 24 19.5 23 26Z"
            fill={`url(#${gid})`}
            stroke={meta.darkHex}
            strokeWidth="1.4"
          />
          <path
            d="M5.8 25C5.2 20.5 6.8 16.2 9 14C11.2 16.2 12.2 20.5 12 26Z"
            fill={`url(#${gid})`}
            stroke={meta.darkHex}
            strokeWidth="1.3"
          />
          <path
            d="M26.2 25C26.8 20.5 25.2 16.2 23 14C20.8 16.2 19.8 20.5 20 26Z"
            fill={`url(#${gid})`}
            stroke={meta.darkHex}
            strokeWidth="1.3"
          />
          <circle cx="13.5" cy="12.5" r="1.6" fill="#E0F2FE" opacity="0.9" />
          <circle cx="18.2" cy="16" r="1.6" fill="#E0F2FE" opacity="0.8" />
          <circle cx="14.5" cy="20.5" r="1.5" fill="#E0F2FE" opacity="0.75" />
          <circle cx="9" cy="19" r="1.2" fill="#E0F2FE" opacity="0.75" />
          <circle cx="22.8" cy="19" r="1.2" fill="#E0F2FE" opacity="0.75" />
        </g>
      )}
      {color === 'yellow' && (
        <g>
          <ellipse cx="16" cy="26.5" rx="8.5" ry="2.6" fill="#57534E" stroke="#292524" strokeWidth="0.9" />
          <ellipse
            cx="16"
            cy="18.2"
            rx="11.5"
            ry="9.2"
            fill={`url(#${gid})`}
            stroke={meta.darkHex}
            strokeWidth="1.5"
          />
          <path
            d="M7.5 17.5C9.5 14 13 15 14 18.5C15 22 18 22 19 18.5C20 15 22.5 14 24.5 17.5M9.5 12.5C12.5 11 16 13.5 19 11.8C21 10.6 22.8 12.4 23.2 14M9.5 22.5C12.8 20.5 15 24.2 18 23C20 22.2 21.8 21.2 23 22.5"
            fill="none"
            stroke={meta.darkHex}
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <path d="M10.5 12C13 10 17 9.8 20.5 11" fill="none" stroke="#FEF9C3" strokeWidth="1.2" opacity="0.8" strokeLinecap="round" />
        </g>
      )}
      {color === 'purple' && (
        <g>
          <ellipse cx="16" cy="26.5" rx="7.5" ry="2.6" fill="#57534E" stroke="#292524" strokeWidth="0.9" />
          <path
            d="M16 26.5L5.5 13.5C8.8 8.2 12.6 6.2 16 6.2C19.4 6.2 23.2 8.2 26.5 13.5Z"
            fill={`url(#${gid})`}
            stroke={meta.darkHex}
            strokeWidth="1.4"
          />
          <path
            d="M16 26V7M16 26L10.5 9.8M16 26L21.5 9.8M16 26L7.5 13.2M16 26L24.5 13.2M8.8 15.8H23.2M10.8 11.6H21.2"
            fill="none"
            stroke={meta.lightHex}
            strokeWidth="1.05"
            opacity="0.88"
          />
        </g>
      )}
      {coveredByParrot && (
        <circle cx="16" cy="16" r="14" fill="none" stroke="#22D3EE" strokeWidth="2.4" strokeDasharray="4 2" />
      )}
      {damaged && <DamageCrackOverlay coveredByParrot={coveredByParrot} />}
    </svg>
  );
}

function DamageCrackOverlay({ coveredByParrot }: { coveredByParrot?: boolean }) {
  return (
    <g>
      <path
        d="M8 5L24 27M11 26L16 15.5L21 6"
        stroke={coveredByParrot ? '#67E8F9' : '#FEE2E2'}
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M8 5L24 27M11 26L16 15.5L21 6"
        stroke={coveredByParrot ? '#0E7490' : '#991B1B'}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  );
}

/**
 * Glossy 3D sculpted coral medallion using the physical coral artwork from spelmateriaal.png.
 * Designed to look like a real tactile boardgame piece on cards, supplies, and hex tiles.
 */
export function CoralToken({
  color,
  size = 28,
  damaged = false,
  coveredByParrot = false,
  className = '',
  title,
}: {
  color: CoralColor;
  size?: number;
  damaged?: boolean;
  coveredByParrot?: boolean;
  className?: string;
  title?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const meta = CORAL_META[color];

  if (imgFailed) {
    return (
      <CoralIcon
        color={color}
        size={size}
        damaged={damaged}
        coveredByParrot={coveredByParrot}
      />
    );
  }

  return (
    <span
      title={title ?? meta.name}
      style={{
        width: size,
        height: size,
        borderColor: damaged
          ? coveredByParrot
            ? '#22D3EE'
            : '#EF4444'
          : meta.hex,
        boxShadow: damaged
          ? coveredByParrot
            ? '0 0 0 2px rgba(34,211,238,0.55), 0 2px 6px rgba(0,0,0,0.45)'
            : '0 0 0 2px rgba(239,68,68,0.55), 0 2px 6px rgba(0,0,0,0.5)'
          : `inset 0 1px 2px rgba(255,255,255,0.45), 0 2px 5px rgba(0,0,0,0.45)`,
      }}
      className={`relative inline-flex items-center justify-center rounded-full overflow-hidden shrink-0 border-2 bg-[#072B3C] ${className}`}
    >
      <img
        src={getCoralArtUrl(color)}
        alt={meta.name}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`w-full h-full object-cover scale-110 ${damaged ? 'brightness-75 saturate-50' : 'brightness-105 contrast-105'}`}
      />
      {/* Specular curved glass highlight */}
      <span
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 32% 24%, rgba(255,255,255,0.34) 0%, rgba(255,255,255,0) 48%, rgba(0,0,0,0.28) 100%)',
        }}
      />
      {coveredByParrot && (
        <span className="absolute inset-0 rounded-full border-2 border-dashed border-cyan-300 pointer-events-none" />
      )}
      {damaged && (
        <svg viewBox="0 0 32 32" className="absolute inset-0 w-full h-full pointer-events-none">
          <DamageCrackOverlay coveredByParrot={coveredByParrot} />
        </svg>
      )}
    </span>
  );
}

/** Rich circular fish portrait medallion using cropped fish artwork. */
export function FishIcon({ species, size = 28 }: { species: FishSpecies; size?: number }) {
  const [imgFailed, setImgFailed] = useState(false);
  const meta = FISH_META[species];

  if (!imgFailed) {
    return (
      <span
        style={{
          width: size,
          height: size,
          borderColor:
            meta.category === 'zeldzaam'
              ? '#E879F9'
              : meta.category === 'bijzonder'
                ? '#38BDF8'
                : '#FDBA74',
        }}
        className="relative inline-flex items-center justify-center rounded-full overflow-hidden shrink-0 border-2 bg-[#041F2E] shadow-md"
      >
        <img
          src={getFishArtUrl(species)}
          alt={meta.name}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover scale-110"
        />
      </span>
    );
  }

  return (
    <svg width={size} height={size} viewBox="0 0 36 28" className="shrink-0">
      <path
        d="M27 14L34 8V20Z"
        fill={meta.secondaryColor}
        stroke="#0F172A"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
      <ellipse
        cx="17"
        cy="14"
        rx="12"
        ry="8.5"
        fill={meta.accentColor}
        stroke="#0F172A"
        strokeWidth="1.1"
      />
      <circle cx="9.5" cy="12" r="1.7" fill="#FFFFFF" />
      <circle cx="9.2" cy="12" r="0.9" fill="#0F172A" />
    </svg>
  );
}

/** Illustrated 01–20 hazard medallion with real creature art and metallic crimson rim. */
export function HazardBadge({
  type,
  markerNumber,
  size = 30,
}: {
  type: HazardType;
  markerNumber: number;
  size?: number;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const meta = HAZARD_META[type];
  const label = String(markerNumber).padStart(2, '0');

  if (!imgFailed) {
    return (
      <span
        title={`${meta.name} #${label}`}
        style={{
          width: size,
          height: size,
          boxShadow: '0 2px 6px rgba(0,0,0,0.65), inset 0 1px 2px rgba(255,200,200,0.45)',
        }}
        className="relative inline-flex items-center justify-center rounded-full overflow-hidden shrink-0 border-2 border-[#B91C1C] ring-1 ring-[#FECACA]/70 bg-[#450A0A]"
      >
        <img
          src={getHazardArtUrl(type)}
          alt={`${meta.name} ${label}`}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover scale-110"
        />
        <span
          className="absolute bottom-0 inset-x-0 flex items-center justify-center bg-[#0F172A]/90 border-t border-red-300/60"
          style={{ height: Math.max(10, Math.round(size * 0.34)) }}
        >
          <span
            className="font-mono font-extrabold text-white leading-none"
            style={{ fontSize: Math.max(7, Math.round(size * 0.27)) }}
          >
            {label}
          </span>
        </span>
      </span>
    );
  }

  return (
    <svg width={size} height={size} viewBox="0 0 36 36" className="shrink-0 drop-shadow">
      <circle cx="18" cy="18" r="16" fill={meta.color} stroke="#FEE2E2" strokeWidth="2" />
      <rect x="8" y="21" width="20" height="10" rx="4" fill="#0F172A" fillOpacity="0.9" />
      <text
        x="18"
        y="28.5"
        textAnchor="middle"
        fontSize="8.5"
        fontWeight="700"
        fill="#FFFFFF"
        fontFamily="monospace"
      >
        {label}
      </text>
    </svg>
  );
}

/** Realistic teal sanctuary shield medallion from spelmateriaal.png. */
export function ShieldIcon({ size = 24 }: { size?: number }) {
  const [imgFailed, setImgFailed] = useState(false);

  if (!imgFailed) {
    return (
      <span
        style={{
          width: size,
          height: size,
          boxShadow: '0 2px 6px rgba(0,0,0,0.55), 0 0 8px rgba(45,212,191,0.45)',
        }}
        className="relative inline-flex items-center justify-center rounded-full overflow-hidden shrink-0 border-2 border-teal-200/90 bg-teal-900"
      >
        <img
          src={TOKEN_ART.shield}
          alt="Beschermde Zone"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover scale-125"
        />
      </span>
    );
  }

  return (
    <svg width={size} height={size} viewBox="0 0 28 28" className="shrink-0">
      <path
        d="M14 2L24 6V13C24 19.5 19.5 24 14 26C8.5 24 4 19.5 4 13V6Z"
        fill="#0D9488"
        stroke="#99F6E4"
        strokeWidth="2"
      />
      <path d="M14 7V20M14 14L10 11M14 12L18 9" stroke="#CCFBF1" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

/** Realistic red cracked-coral damage marker from spelmateriaal.png. */
export function DamageToken({ size = 22 }: { size?: number }) {
  const [imgFailed, setImgFailed] = useState(false);

  if (!imgFailed) {
    return (
      <span
        style={{
          width: size,
          height: size,
          boxShadow: '0 1px 4px rgba(0,0,0,0.55)',
        }}
        className="relative inline-flex items-center justify-center rounded-full overflow-hidden shrink-0 border-2 border-red-300/80 bg-red-950"
      >
        <img
          src={TOKEN_ART.damage}
          alt="Schademarker"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover scale-125"
        />
      </span>
    );
  }

  return <CoralIcon color="red" damaged size={size} />;
}

/** Small illustrated habitat thumbnail used in Discovery Offer, fish cards, and rules. */
export function TileThumb({
  type,
  width = 48,
  height = 36,
  showLabel = false,
}: {
  type: TileType;
  width?: number;
  height?: number;
  showLabel?: boolean;
}) {
  const art = getTileArtUrl(type);
  const meta = TILE_META[type];
  return (
    <span
      title={meta.label}
      style={{ width, height, borderColor: meta.stroke }}
      className="relative inline-flex items-center justify-center rounded-md overflow-hidden shrink-0 border shadow-sm bg-[#062B3D]"
    >
      {art ? (
        <img
          src={art}
          alt={meta.label}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
      ) : (
        <TileEmblem type={type} size={Math.min(width, height) - 8} />
      )}
      {showLabel && (
        <span className="absolute bottom-0 inset-x-0 bg-[#031824]/82 text-[8px] font-bold text-white text-center leading-tight py-[1px] truncate px-0.5">
          {meta.shortLabel}
        </span>
      )}
    </span>
  );
}

/** Habitat glyph shown on central ocean tile or tiny icon slots. */
export function TileEmblem({ type, size = 22 }: { type: TileType; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className="shrink-0 drop-shadow">
      {(type === 'ondiep_rif' || type === 'start_reef') && (
        <path
          d="M12 20V11M12 16L7 11M12 14L17 9M12 11L11 5"
          stroke="#BAE6FD"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      )}
      {type === 'diep_rif' && (
        <path d="M4 18L10 8L14 13L17 10L20 18Z" fill="#93C5FD" fillOpacity="0.9" />
      )}
      {type === 'zeewierbos' && (
        <path
          d="M7 20C6 14 9 11 7 5M12 20C11 13 14 10 12 4M17 20C16 14 19 12 17 6"
          fill="none"
          stroke="#BBF7D0"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      )}
      {type === 'open_water' && (
        <path
          d="M3 10C6 7 9 13 12 10C15 7 18 13 21 10M3 15C6 12 9 18 12 15C15 12 18 18 21 15"
          fill="none"
          stroke="#BAE6FD"
          strokeWidth="2"
          strokeLinecap="round"
        />
      )}
      {type === 'grot' && (
        <path
          d="M4 19V11C4 7 8 4 12 4C16 4 20 7 20 11V19H15V13C15 11 13.5 10 12 10C10.5 10 9 11 9 13V19Z"
          fill="#FDE68A"
          fillOpacity="0.9"
        />
      )}
      {type === 'scheepswrak' && (
        <g stroke="#99F6E4" strokeWidth="1.8" strokeLinecap="round" fill="none">
          <path d="M4 15L8 19H17L20 13Z" />
          <path d="M12 14V6M12 6L17 10L12 11" />
        </g>
      )}
      {type === 'stromingsroute' && (
        <path
          d="M4 12C4 8 8 5 12 5C16 5 19 8 19 12C19 15 16 17 13 17C10 17 9 15 9 13C9 11 10.5 10 12 10C13.5 10 14 11 14 12"
          fill="none"
          stroke="#CCFBF1"
          strokeWidth="2"
          strokeLinecap="round"
        />
      )}
      {type === 'central' && (
        <g>
          <circle cx="12" cy="12" r="8" fill="none" stroke="#7DD3FC" strokeWidth="1.6" strokeDasharray="3 2" />
          <path d="M12 4L14 10L20 12L14 14L12 20L10 14L4 12L10 10Z" fill="#BAE6FD" fillOpacity="0.85" />
        </g>
      )}
    </svg>
  );
}

/** Rich sculpted turtle marker for scoreboard and player headers. */
export function TurtleMarker({ color, size = 18 }: { color: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" className="shrink-0 drop-shadow-md">
      <circle cx="14" cy="4.5" r="3" fill={color} stroke="#FFFFFF" strokeWidth="1.2" />
      <ellipse cx="6.2" cy="11" rx="4" ry="2.3" transform="rotate(-25 6.2 11)" fill={color} stroke="#FFFFFF" strokeWidth="1.1" />
      <ellipse cx="21.8" cy="11" rx="4" ry="2.3" transform="rotate(25 21.8 11)" fill={color} stroke="#FFFFFF" strokeWidth="1.1" />
      <ellipse cx="7.4" cy="20" rx="3.4" ry="2.1" transform="rotate(25 7.4 20)" fill={color} stroke="#FFFFFF" strokeWidth="1.1" />
      <ellipse cx="20.6" cy="20" rx="3.4" ry="2.1" transform="rotate(-25 20.6 20)" fill={color} stroke="#FFFFFF" strokeWidth="1.1" />
      <ellipse cx="14" cy="14.5" rx="7.2" ry="8.4" fill={color} stroke="#FFFFFF" strokeWidth="1.8" />
      <path
        d="M14 8L18 11.5L18 17.5L14 21L10 17.5L10 11.5Z"
        fill="rgba(255,255,255,0.2)"
        stroke="#FFFFFF"
        strokeWidth="0.9"
      />
      <path d="M14 8V21M10 14.5H18" stroke="#FFFFFF" strokeWidth="0.9" opacity="0.7" />
    </svg>
  );
}
