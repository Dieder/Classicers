import type { BoardTile, HexCoord } from './types';

export const HEX_DIRECTIONS: HexCoord[] = [
  { q: 1, r: 0 },   // E
  { q: 1, r: -1 },  // NE
  { q: 0, r: -1 },  // NW
  { q: -1, r: 0 },  // W
  { q: -1, r: 1 },  // SW
  { q: 0, r: 1 },   // SE
];

export function hexKey(q: number, r: number): string {
  return `${q},${r}`;
}

export function parseHexKey(key: string): HexCoord {
  const [q, r] = key.split(',').map(Number);
  return { q, r };
}

export function getNeighbors(q: number, r: number): HexCoord[] {
  return HEX_DIRECTIONS.map((d) => ({ q: q + d.q, r: r + d.r }));
}

export function areAdjacent(a: HexCoord, b: HexCoord): boolean {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  return HEX_DIRECTIONS.some((d) => d.q === dq && d.r === dr);
}

/** Place personal start reefs evenly around the neutral central tile (0,0). */
export function getStartReefCoords(playerCount: number): HexCoord[] {
  if (playerCount === 2) {
    return [
      { q: 1, r: 0 },
      { q: -1, r: 0 },
    ];
  }
  if (playerCount === 3) {
    return [
      { q: 1, r: 0 },
      { q: 0, r: -1 },
      { q: -1, r: 1 },
    ];
  }
  return [
    { q: 1, r: 0 },
    { q: 0, r: -1 },
    { q: -1, r: 0 },
    { q: 0, r: 1 },
  ];
}

/** Valid empty coordinates sharing at least one full edge with an own tile. */
export function getValidExploreCoords(
  tiles: Record<string, BoardTile>,
  playerId: string,
): HexCoord[] {
  const seen = new Set<string>();
  const result: HexCoord[] = [];
  for (const tile of Object.values(tiles)) {
    if (tile.ownerId !== playerId) continue;
    for (const n of getNeighbors(tile.q, tile.r)) {
      const k = hexKey(n.q, n.r);
      if (tiles[k] || seen.has(k)) continue;
      seen.add(k);
      result.push(n);
    }
  }
  return result;
}

/** Flat-top hex axial -> pixel conversion. */
export function hexToPixel(q: number, r: number, size: number): { x: number; y: number } {
  const x = size * (1.5 * q);
  const y = size * ((Math.sqrt(3) / 2) * q + Math.sqrt(3) * r);
  return { x, y };
}

/** Flat-top hex polygon points string centered at (cx, cy). */
export function hexPolygonPoints(cx: number, cy: number, radius: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i);
    pts.push(`${(cx + radius * Math.cos(angle)).toFixed(2)},${(cy + radius * Math.sin(angle)).toFixed(2)}`);
  }
  return pts.join(' ');
}

/** Connected component size for scoring: largest connected group of own tiles with >=1 healthy coral. */
export function getLargestHealthyReefSize(
  tiles: Record<string, BoardTile>,
  playerId: string,
  coveredCoralIds: Set<string>,
): number {
  const eligible = new Set<string>();
  for (const tile of Object.values(tiles)) {
    if (tile.ownerId !== playerId) continue;
    const hasHealthy = tile.corals.some((c) => !c.damaged || coveredCoralIds.has(c.id));
    if (hasHealthy) eligible.add(tile.key);
  }
  const visited = new Set<string>();
  let maxSize = 0;
  for (const startKey of eligible) {
    if (visited.has(startKey)) continue;
    const queue = [startKey];
    visited.add(startKey);
    let count = 0;
    while (queue.length > 0) {
      const curr = queue.shift()!;
      count += 1;
      const { q, r } = parseHexKey(curr);
      for (const n of getNeighbors(q, r)) {
        const nk = hexKey(n.q, n.r);
        if (eligible.has(nk) && !visited.has(nk)) {
          visited.add(nk);
          queue.push(nk);
        }
      }
    }
    if (count > maxSize) maxSize = count;
  }
  return maxSize;
}
