import { useMemo } from 'react';
import { getSpaceOnLap } from './engine';
import type { HeatPlayer, TrackDef } from './types';

interface HeatMinimapProps {
  track: TrackDef;
  players: readonly HeatPlayer[];
}

function sampleClosedLoop(
  pts: ReadonlyArray<[number, number, number]>,
  samples = 140,
): Array<[number, number]> {
  const n = pts.length;
  const out: Array<[number, number]> = [];
  for (let i = 0; i < samples; i++) {
    const f = (i / samples) * n;
    const i1 = Math.floor(f) % n;
    const t = f - Math.floor(f);
    const i0 = (i1 - 1 + n) % n;
    const i2 = (i1 + 1) % n;
    const i3 = (i1 + 2) % n;

    const p0 = pts[i0];
    const p1 = pts[i1];
    const p2 = pts[i2];
    const p3 = pts[i3];

    const t2 = t * t;
    const t3 = t2 * t;

    const x =
      0.5 *
      (2 * p1[0] +
        (-p0[0] + p2[0]) * t +
        (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
        (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
    const z =
      0.5 *
      (2 * p1[2] +
        (-p0[2] + p2[2]) * t +
        (2 * p0[2] - 5 * p1[2] + 4 * p2[2] - p3[2]) * t2 +
        (-p0[2] + 3 * p1[2] - 3 * p2[2] + p3[2]) * t3);
    out.push([x, z]);
  }
  return out;
}

export function HeatMinimap({ track, players }: HeatMinimapProps) {
  const layout = useMemo(() => {
    const raw = sampleClosedLoop(track.controlPoints, 160);
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const [x, z] of raw) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    const pad = 16;
    const width = 180;
    const height = 116;
    const spanX = Math.max(1, maxX - minX);
    const spanZ = Math.max(1, maxZ - minZ);
    const scale = Math.min((width - pad * 2) / spanX, (height - pad * 2) / spanZ);
    const offX = (width - spanX * scale) / 2;
    const offZ = (height - spanZ * scale) / 2;

    const project = (x: number, z: number): [number, number] => [
      offX + (x - minX) * scale,
      offZ + (z - minZ) * scale,
    ];

    const mapped = raw.map(([x, z]) => project(x, z));
    const d = mapped
      .map(([px, pz], i) => `${i === 0 ? 'M' : 'L'}${px.toFixed(1)},${pz.toFixed(1)}`)
      .join(' ') + ' Z';

    const atFraction = (frac: number): [number, number] => {
      const f = ((frac % 1) + 1) % 1;
      const idx = Math.floor(f * mapped.length) % mapped.length;
      return mapped[idx];
    };

    return { width, height, d, atFraction };
  }, [track]);

  const startPt = layout.atFraction(0);

  return (
    <div className="bg-[#0b1019]/92 border border-slate-700 rounded-xl p-1.5 shadow-xl pointer-events-auto">
      <svg
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        className="w-[144px] sm:w-[172px] h-auto block"
        aria-label={`Circuitkaart ${track.name}`}
      >
        {/* Outer curb outline */}
        <path d={layout.d} fill="none" stroke="#f8fafc" strokeWidth="11" strokeLinejoin="round" opacity="0.28" />
        {/* Dark road ribbon */}
        <path d={layout.d} fill="none" stroke="#1e293b" strokeWidth="8.5" strokeLinejoin="round" />
        {/* Dashed racing line */}
        <path
          d={layout.d}
          fill="none"
          stroke="#fde047"
          strokeWidth="1"
          strokeDasharray="4 4"
          opacity="0.7"
        />

        {/* Start/Finish square */}
        <circle cx={startPt[0]} cy={startPt[1]} r="4" fill="#f8fafc" stroke="#0f172a" strokeWidth="1.5" />

        {/* Corner speed-limit badges */}
        {track.corners.map((c) => {
          const [cx, cy] = layout.atFraction((c.spaceIndex + 0.5) / track.spaces);
          return (
            <g key={c.id}>
              <circle cx={cx} cy={cy} r="6.5" fill="#ffffff" stroke="#dc2626" strokeWidth="2" />
              <text
                x={cx}
                y={cy + 2.8}
                textAnchor="middle"
                fill="#0f172a"
                fontSize="8"
                fontWeight="900"
              >
                {c.speedLimit}
              </text>
            </g>
          );
        })}

        {/* Racer dots (AI first so human renders on top) */}
        {[...players]
          .sort((a, b) => Number(a.isHuman) - Number(b.isHuman))
          .map((p) => {
            const frac = getSpaceOnLap(p.position, track) / track.spaces;
            const [px, py] = layout.atFraction(frac);
            const laneShift = p.lane === 0 ? -2.2 : 2.2;
            return (
              <g key={p.index}>
                <circle
                  cx={px + laneShift}
                  cy={py + laneShift * 0.6}
                  r={p.isHuman ? 6.5 : 4.8}
                  fill={p.livery.bodyHex}
                  stroke={p.isHuman ? '#facc15' : '#f8fafc'}
                  strokeWidth={p.isHuman ? 2.2 : 1.3}
                />
                <text
                  x={px + laneShift}
                  y={py + laneShift * 0.6 + 2.6}
                  textAnchor="middle"
                  fill={p.livery.bodyHex === '#D97706' ? '#111827' : '#ffffff'}
                  fontSize={p.isHuman ? '7.5' : '6.2'}
                  fontWeight="900"
                >
                  {p.livery.number}
                </text>
              </g>
            );
          })}
      </svg>
    </div>
  );
}
