import type { PlayingCard, Rank, Suit } from './types';
import { isRedSuit, RANK_LABEL, SUIT_SYMBOL } from './types';

export type CardSize = 'xs' | 'sm' | 'md' | 'lg';

const SIZE_CLASSES: Record<CardSize, string> = {
  xs: 'w-9 h-[52px]',
  sm: 'w-11 h-[64px]',
  md: 'w-14 h-[82px] sm:w-[68px] sm:h-[98px]',
  lg: 'w-[74px] h-[108px] sm:w-[86px] sm:h-[124px]',
};

interface PlayingCardSvgProps {
  card?: PlayingCard;
  faceDown?: boolean;
  size?: CardSize;
  selected?: boolean;
  playable?: boolean;
  disabled?: boolean;
  wildcard?: boolean;
  oldMaidHighlight?: boolean;
  levelCard?: boolean;
  penalty?: boolean;
  badge?: string;
  onClick?: () => void;
  className?: string;
  title?: string;
}

const PIP_LAYOUTS: Record<number, Array<[number, number, boolean?]>> = {
  2: [
    [50, 26],
    [50, 114, true],
  ],
  3: [
    [50, 26],
    [50, 70],
    [50, 114, true],
  ],
  4: [
    [32, 28],
    [68, 28],
    [32, 112, true],
    [68, 112, true],
  ],
  5: [
    [32, 28],
    [68, 28],
    [50, 70],
    [32, 112, true],
    [68, 112, true],
  ],
  6: [
    [32, 28],
    [68, 28],
    [32, 70],
    [68, 70],
    [32, 112, true],
    [68, 112, true],
  ],
  7: [
    [32, 26],
    [68, 26],
    [50, 48],
    [32, 70],
    [68, 70],
    [32, 114, true],
    [68, 114, true],
  ],
  8: [
    [32, 26],
    [68, 26],
    [50, 47],
    [32, 70],
    [68, 70],
    [50, 93, true],
    [32, 114, true],
    [68, 114, true],
  ],
  9: [
    [32, 24],
    [68, 24],
    [32, 54],
    [68, 54],
    [50, 70],
    [32, 86, true],
    [68, 86, true],
    [32, 116, true],
    [68, 116, true],
  ],
  10: [
    [32, 24],
    [68, 24],
    [50, 40],
    [32, 54],
    [68, 54],
    [32, 86, true],
    [68, 86, true],
    [50, 100, true],
    [32, 116, true],
    [68, 116, true],
  ],
};

function renderCourtArt(rank: Rank, suit: Suit, red: boolean) {
  const accent = red ? '#B91C1C' : '#1E293B';
  const fillBg = red ? '#FEF2F2' : '#F1F5F9';
  const crownFill = '#D97706';
  const sym = SUIT_SYMBOL[suit];

  if (rank === 14) {
    return (
      <g>
        <circle cx="50" cy="70" r="24" fill={fillBg} stroke={accent} strokeWidth="1.5" opacity="0.7" />
        <text
          x="50"
          y="80"
          textAnchor="middle"
          fontSize="36"
          fill={accent}
          fontFamily="Georgia, serif"
        >
          {sym}
        </text>
      </g>
    );
  }

  const label = rank === 11 ? 'JACK' : rank === 12 ? 'QUEEN' : 'KING';
  return (
    <g>
      <rect
        x="22"
        y="24"
        width="56"
        height="92"
        rx="6"
        fill={fillBg}
        stroke={crownFill}
        strokeWidth="1.5"
      />
      {/* Subtle geometric crown / crest */}
      {rank === 13 ? (
        <path
          d="M34 50 L38 35 L46 44 L50 32 L54 44 L62 35 L66 50 Z"
          fill={crownFill}
          stroke="#92400E"
          strokeWidth="1.2"
        />
      ) : rank === 12 ? (
        <path
          d="M36 50 L40 37 L50 43 L60 37 L64 50 Z"
          fill="#EAB308"
          stroke="#92400E"
          strokeWidth="1.2"
        />
      ) : (
        <path
          d="M38 48 Q50 30 62 48 L50 52 Z"
          fill={accent}
          stroke={crownFill}
          strokeWidth="1.2"
        />
      )}
      <text
        x="50"
        y="79"
        textAnchor="middle"
        fontSize="28"
        fill={accent}
        fontFamily="Georgia, serif"
      >
        {sym}
      </text>
      <text
        x="50"
        y="102"
        textAnchor="middle"
        fontSize="9"
        fontWeight="700"
        letterSpacing="1.6"
        fill={accent}
        fontFamily="ui-sans-serif, system-ui, sans-serif"
      >
        {label}
      </text>
    </g>
  );
}

function renderJoker(isBig: boolean) {
  const mainColor = isBig ? '#DC2626' : '#0F172A';
  const accent = isBig ? '#F59E0B' : '#0D9488';
  const bg = isBig ? '#FFFBEB' : '#F0FDFA';
  return (
    <g>
      <rect x="4" y="4" width="92" height="132" rx="7" fill={bg} stroke={accent} strokeWidth="2" />
      <text
        x="12"
        y="21"
        fontSize="11"
        fontWeight="800"
        fill={mainColor}
        fontFamily="ui-sans-serif, system-ui, sans-serif"
      >
        {isBig ? 'BJ' : 'SJ'}
      </text>
      {/* Jester hat */}
      <path
        d="M24 72 C24 44, 42 44, 50 58 C58 44, 76 44, 76 72 Z"
        fill={mainColor}
        stroke={accent}
        strokeWidth="1.5"
      />
      <circle cx="24" cy="48" r="5" fill={accent} />
      <circle cx="50" cy="36" r="5.5" fill={accent} />
      <circle cx="76" cy="48" r="5" fill={accent} />
      <text
        x="50"
        y="96"
        textAnchor="middle"
        fontSize="16"
        fontWeight="900"
        letterSpacing="1.5"
        fill={mainColor}
        fontFamily="Georgia, serif"
      >
        JOKER
      </text>
      <text
        x="50"
        y="112"
        textAnchor="middle"
        fontSize="8.5"
        fontWeight="700"
        letterSpacing="1"
        fill={accent}
        fontFamily="ui-sans-serif, system-ui, sans-serif"
      >
        {isBig ? 'GROOT' : 'KLEIN'}
      </text>
    </g>
  );
}

function renderCardBack() {
  return (
    <g>
      <rect x="0" y="0" width="100" height="140" rx="9" fill="#FFFDF8" stroke="#CBD5E1" strokeWidth="1.5" />
      <rect x="6" y="6" width="88" height="128" rx="6" fill="#7F1D1D" stroke="#B45309" strokeWidth="2" />
      <rect x="11" y="11" width="78" height="118" rx="4" fill="none" stroke="#FBBF24" strokeWidth="1" opacity="0.8" />
      {/* Diamond lattice motif */}
      <path
        d="M50 22 L76 70 L50 118 L24 70 Z"
        fill="none"
        stroke="#F59E0B"
        strokeWidth="1.2"
        opacity="0.7"
      />
      <circle cx="50" cy="70" r="16" fill="#991B1B" stroke="#FBBF24" strokeWidth="1.4" />
      <path
        d="M50 58 L54 66 L62 70 L54 74 L50 82 L46 74 L38 70 L46 66 Z"
        fill="#FBBF24"
      />
    </g>
  );
}

export function PlayingCardSvg({
  card,
  faceDown = false,
  size = 'md',
  selected = false,
  playable = false,
  disabled = false,
  wildcard = false,
  oldMaidHighlight = false,
  levelCard = false,
  penalty = false,
  badge,
  onClick,
  className = '',
  title,
}: PlayingCardSvgProps) {
  const isInteractive = Boolean(onClick && !disabled);
  const red = card ? isRedSuit(card.suit) : false;
  const inkColor = red ? '#DC2626' : '#0F172A';
  const rankStr = card ? RANK_LABEL[card.rank] : '';
  const suitSym = card ? SUIT_SYMBOL[card.suit] : '';
  const borderColor = wildcard
    ? '#F59E0B'
    : oldMaidHighlight
      ? '#9333EA'
      : penalty
        ? '#DC2626'
        : selected
          ? '#10B981'
          : levelCard
            ? '#3B82F6'
            : '#CBD5E1';

  const ringClass = selected
    ? 'ring-2 ring-emerald-400 -translate-y-3 shadow-xl z-20'
    : wildcard
      ? 'ring-2 ring-amber-400 shadow-lg'
      : oldMaidHighlight
        ? 'ring-2 ring-purple-400 shadow-lg'
        : playable && isInteractive
          ? 'hover:-translate-y-2 hover:ring-2 hover:ring-emerald-300 shadow-md'
          : isInteractive
            ? 'hover:-translate-y-1.5 shadow-md'
            : 'shadow-md';

  const opacityClass = disabled ? 'opacity-45 grayscale-[35%] cursor-not-allowed' : '';
  const cursorClass = isInteractive ? 'cursor-pointer' : '';

  const content = (
    <div
      className={`relative select-none rounded-[8px] transition-transform duration-150 ${SIZE_CLASSES[size]} ${ringClass} ${opacityClass} ${cursorClass} ${className}`}
      title={title}
    >
      <svg viewBox="0 0 100 140" className="w-full h-full block rounded-[8px]">
        {faceDown || !card ? (
          renderCardBack()
        ) : card.suit === 'J' ? (
          renderJoker(card.rank === 16)
        ) : (
          <g>
            <rect
              x="1"
              y="1"
              width="98"
              height="138"
              rx="9"
              fill={wildcard ? '#FFFBEB' : oldMaidHighlight ? '#FAF5FF' : '#FFFFFF'}
              stroke={borderColor}
              strokeWidth={wildcard || selected || levelCard || oldMaidHighlight ? '3' : '1.5'}
            />

            {/* Top-left index */}
            <text
              x={rankStr.length > 1 ? 8 : 11}
              y="20"
              fontSize={rankStr.length > 1 ? '14' : '16'}
              fontWeight="800"
              fill={inkColor}
              fontFamily="ui-sans-serif, system-ui, sans-serif"
            >
              {rankStr}
            </text>
            <text
              x="13"
              y="34"
              fontSize="13"
              fill={inkColor}
              fontFamily="Georgia, serif"
            >
              {suitSym}
            </text>

            {/* Center artwork */}
            {size === 'xs' ? (
              <text
                x="50"
                y="84"
                textAnchor="middle"
                fontSize="38"
                fill={inkColor}
                fontFamily="Georgia, serif"
              >
                {suitSym}
              </text>
            ) : card.rank >= 11 ? (
              renderCourtArt(card.rank, card.suit, red)
            ) : (
              (PIP_LAYOUTS[card.rank] ?? []).map(([px, py, flip], idx) => (
                <text
                  key={idx}
                  x={px}
                  y={py + 7}
                  textAnchor="middle"
                  fontSize="20"
                  fill={inkColor}
                  fontFamily="Georgia, serif"
                  transform={flip ? `rotate(180 ${px} ${py})` : undefined}
                >
                  {suitSym}
                </text>
              ))
            )}

            {/* Bottom-right index */}
            <g transform="rotate(180 50 70)">
              <text
                x={rankStr.length > 1 ? 8 : 11}
                y="20"
                fontSize={rankStr.length > 1 ? '14' : '16'}
                fontWeight="800"
                fill={inkColor}
                fontFamily="ui-sans-serif, system-ui, sans-serif"
              >
                {rankStr}
              </text>
              <text
                x="13"
                y="34"
                fontSize="13"
                fill={inkColor}
                fontFamily="Georgia, serif"
              >
                {suitSym}
              </text>
            </g>
          </g>
        )}
      </svg>

      {badge && (
        <span className="absolute -top-2 -right-2 px-1.5 py-0.5 rounded-full text-[9px] font-black tracking-wide bg-amber-400 text-stone-950 border border-amber-700 shadow">
          {badge}
        </span>
      )}
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={disabled ? undefined : onClick}
        disabled={disabled}
        className="focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 rounded-[8px]"
      >
        {content}
      </button>
    );
  }

  return content;
}
