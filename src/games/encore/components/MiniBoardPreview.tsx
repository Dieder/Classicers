import { ENCORE_COLS, ENCORE_ROWS, ENCORE_START_COL } from '../config/levels';
import type { EncoreBoardData, EncoreColor } from '../types';

const FILL: Record<EncoreColor, string> = {
  green: '#84cc16',
  yellow: '#facc15',
  blue: '#0ea5e9',
  pink: '#f43f5e',
  orange: '#f97316',
};

interface MiniBoardPreviewProps {
  board: EncoreBoardData;
  className?: string;
}

export function MiniBoardPreview({ board, className = '' }: MiniBoardPreviewProps) {
  const cellSize = 10;
  const gap = 1.4;
  const width = ENCORE_COLS * (cellSize + gap) - gap;
  const height = ENCORE_ROWS * (cellSize + gap) - gap;

  return (
    <svg
      viewBox={`-2 -2 ${width + 4} ${height + 4}`}
      className={`w-full h-auto block rounded-lg bg-[#14171A] p-1 border border-white/10 ${className}`}
      aria-label={`Miniatuuroverzicht van ${board.layoutId}`}
    >
      {/* Column H subtle frame */}
      <rect
        x={ENCORE_START_COL * (cellSize + gap) - 1}
        y={-1.5}
        width={cellSize + 2}
        height={height + 3}
        rx={2}
        fill="none"
        stroke="#ef4444"
        strokeWidth="1.1"
        strokeOpacity="0.8"
      />
      {board.cells.map((row, r) =>
        row.map((cell, c) => {
          const x = c * (cellSize + gap);
          const y = r * (cellSize + gap);
          return (
            <g key={`${r}-${c}`}>
              <rect
                x={x}
                y={y}
                width={cellSize}
                height={cellSize}
                rx={2}
                fill={FILL[cell.color]}
                opacity={0.92}
              />
              {cell.hasStar && (
                <circle cx={x + cellSize / 2} cy={y + cellSize / 2} r={2.1} fill="#fff" opacity={0.9} />
              )}
              {cell.hasGoldenDie && (
                <rect
                  x={x + 2.5}
                  y={y + 2.5}
                  width={5}
                  height={5}
                  rx={1}
                  fill="#18181b"
                  stroke="#fde047"
                  strokeWidth="0.9"
                />
              )}
              {cell.hasDiamond && (
                <polygon
                  points={`${x + 5},${y + 1.5} ${x + 8.5},${y + 5} ${x + 5},${y + 8.5} ${x + 1.5},${y + 5}`}
                  fill="#e0f2fe"
                  stroke="#0369a1"
                  strokeWidth="0.7"
                />
              )}
              {cell.treasure && (
                <rect
                  x={x + 1.5}
                  y={y + 2}
                  width={7}
                  height={6}
                  rx={1.2}
                  fill={
                    cell.treasure === 'gold'
                      ? '#fde047'
                      : cell.treasure === 'silver'
                        ? '#e2e8f0'
                        : cell.treasure === 'magic'
                          ? '#d946ef'
                          : '#b45309'
                  }
                  stroke="#111827"
                  strokeWidth="0.8"
                />
              )}
              {cell.hasExplosion && (
                <circle cx={x + 5} cy={y + 5} r={3} fill="#ef4444" stroke="#fef08a" strokeWidth="0.9" />
              )}
              {cell.hasBonusJoker && (
                <rect x={x + 2} y={y + 2} width={6} height={6} rx={1} fill="#18181b" stroke="#fbbf24" strokeWidth="0.9" />
              )}
              {cell.hasMystery && (
                <circle cx={x + 5} cy={y + 5} r={2.8} fill="#7e22ce" stroke="#f5d0fe" strokeWidth="0.8" />
              )}
            </g>
          );
        }),
      )}
      {board.intersections.map((inter) => {
        const cx = (inter.col + 1) * (cellSize + gap) - gap / 2;
        const cy = (inter.row + 1) * (cellSize + gap) - gap / 2;
        return (
          <circle
            key={inter.id}
            cx={cx}
            cy={cy}
            r={4.2}
            fill="#0f172a"
            stroke="#fbbf24"
            strokeWidth="1.2"
          />
        );
      })}
    </svg>
  );
}
