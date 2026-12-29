import type { CatanHarborKind, CatanMapDefinition, CatanMapHex } from './types';

/** Pointy-top hex radius in SVG coordinate space */
export const HEX_SIZE = 54;
const SQRT3 = Math.sqrt(3);

/**
 * 6 axial neighbor directions matching pointy-top edge indexing.
 * Edge `dir` connects corner `dir` and corner `(dir + 1) % 6`.
 */
export const HEX_DIRS: ReadonlyArray<{ q: number; r: number }> = [
  { q: 1, r: 0 },   // 0: E
  { q: 0, r: 1 },   // 1: SE
  { q: -1, r: 1 },  // 2: SW
  { q: -1, r: 0 },  // 3: W
  { q: 0, r: -1 },  // 4: NW
  { q: 1, r: -1 },  // 5: NE
];

export function hexKey(q: number, r: number): string {
  return `${q},${r}`;
}

export function axialToPixel(q: number, r: number, size = HEX_SIZE): { x: number; y: number } {
  return {
    x: size * (SQRT3 * q + (SQRT3 / 2) * r),
    y: size * (1.5 * r),
  };
}

/**
 * Pointy-top hex corners matching HEX_DIRS ordering so edge `dir` between corner `dir`
 * and `(dir + 1) % 6` faces neighbor `HEX_DIRS[dir]`:
 * - dir 0 (E: +1, 0): angle -30° to +30° -> corners 0 (NE/330°) and 1 (SE/30°)
 */
export function hexCorners(cx: number, cy: number, size = HEX_SIZE): { x: number; y: number }[] {
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i < 6; i++) {
    const angleDeg = 60 * i - 30;
    const rad = (Math.PI / 180) * angleDeg;
    pts.push({
      x: cx + size * Math.cos(rad),
      y: cy + size * Math.sin(rad),
    });
  }
  return pts;
}

export function pointsToSvgPolygon(pts: { x: number; y: number }[]): string {
  return pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
}

export interface TopologyNode {
  id: string;
  x: number;
  y: number;
  hexKeys: string[];
  edgeIds: string[];
  neighborNodeIds: string[];
  harbor: CatanHarborKind | null;
  harbors: CatanHarborKind[];
  isLand: boolean;
  isCoast: boolean;
}

export interface TopologyEdge {
  id: string;
  a: string;
  b: string;
  ax: number;
  ay: number;
  bx: number;
  by: number;
  mx: number;
  my: number;
  hexKeys: string[];
  /** Can a Road be placed here? (touches >=1 non-sea hex) */
  allowsRoad: boolean;
  /** Can a Ship be placed here? (touches >=1 sea hex) */
  allowsShip: boolean;
  /** Coastal edge (1 land + 1 sea/outside) */
  isCoast: boolean;
}

export interface BoardTopology {
  nodes: Record<string, TopologyNode>;
  edges: Record<string, TopologyEdge>;
  hexCornersByKey: Record<string, { x: number; y: number }[]>;
  hexNodeIdsByKey: Record<string, string[]>;
  hexEdgeIdsByKey: Record<string, string[]>;
  bounds: { minX: number; maxX: number; minY: number; maxY: number; width: number; height: number };
}

function quantizeCoord(x: number, y: number): string {
  return `${Math.round(x * 10)}_${Math.round(y * 10)}`;
}

export function makeEdgeId(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

export function buildBoardTopology(
  hexList: CatanMapHex[],
  harbors: CatanMapDefinition['harbors'] = [],
  size = HEX_SIZE,
): BoardTopology {
  const nodes: Record<string, TopologyNode> = {};
  const edges: Record<string, TopologyEdge> = {};
  const hexCornersByKey: Record<string, { x: number; y: number }[]> = {};
  const hexNodeIdsByKey: Record<string, string[]> = {};
  const hexEdgeIdsByKey: Record<string, string[]> = {};
  const hexMap = new Map<string, CatanMapHex>();

  for (const h of hexList) hexMap.set(hexKey(h.q, h.r), h);

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const h of hexList) {
    const k = hexKey(h.q, h.r);
    const { x, y } = axialToPixel(h.q, h.r, size);
    const corners = hexCorners(x, y, size);
    hexCornersByKey[k] = corners;

    minX = Math.min(minX, x - size * 1.15);
    maxX = Math.max(maxX, x + size * 1.15);
    minY = Math.min(minY, y - size * 1.15);
    maxY = Math.max(maxY, y + size * 1.15);

    const nIds: string[] = [];
    for (const c of corners) {
      const nid = quantizeCoord(c.x, c.y);
      nIds.push(nid);
      if (!nodes[nid]) {
        nodes[nid] = {
          id: nid,
          x: c.x,
          y: c.y,
          hexKeys: [],
          edgeIds: [],
          neighborNodeIds: [],
          harbor: null,
          harbors: [],
          isLand: false,
          isCoast: false,
        };
      }
      if (!nodes[nid].hexKeys.includes(k)) nodes[nid].hexKeys.push(k);
    }
    hexNodeIdsByKey[k] = nIds;

    const eIds: string[] = [];
    for (let dir = 0; dir < 6; dir++) {
      const a = nIds[dir];
      const b = nIds[(dir + 1) % 6];
      const eid = makeEdgeId(a, b);
      eIds.push(eid);
      if (!edges[eid]) {
        const na = nodes[a];
        const nb = nodes[b];
        edges[eid] = {
          id: eid,
          a,
          b,
          ax: na.x,
          ay: na.y,
          bx: nb.x,
          by: nb.y,
          mx: (na.x + nb.x) / 2,
          my: (na.y + nb.y) / 2,
          hexKeys: [],
          allowsRoad: false,
          allowsShip: false,
          isCoast: false,
        };
      }
      if (!edges[eid].hexKeys.includes(k)) edges[eid].hexKeys.push(k);
      if (!nodes[a].edgeIds.includes(eid)) nodes[a].edgeIds.push(eid);
      if (!nodes[b].edgeIds.includes(eid)) nodes[b].edgeIds.push(eid);
      if (!nodes[a].neighborNodeIds.includes(b)) nodes[a].neighborNodeIds.push(b);
      if (!nodes[b].neighborNodeIds.includes(a)) nodes[b].neighborNodeIds.push(a);
    }
    hexEdgeIdsByKey[k] = eIds;
  }

  // Classify nodes and edges as land / sea / coastal
  for (const e of Object.values(edges)) {
    const landCount = e.hexKeys.filter((hk) => {
      const t = hexMap.get(hk)?.terrain;
      return t && t !== 'sea' && t !== 'fog';
    }).length;
    const seaCount = e.hexKeys.filter((hk) => hexMap.get(hk)?.terrain === 'sea').length;
    const fogCount = e.hexKeys.filter((hk) => hexMap.get(hk)?.terrain === 'fog').length;
    const outsideCount = 2 - e.hexKeys.length;
    // Fog edges act like explorable edges allowing ships/roads
    e.allowsRoad = landCount > 0 || fogCount > 0;
    e.allowsShip = seaCount > 0 || fogCount > 0 || (landCount === 1 && outsideCount === 1);
    e.isCoast = landCount === 1 && (seaCount === 1 || outsideCount === 1);
  }

  for (const n of Object.values(nodes)) {
    const landCount = n.hexKeys.filter((hk) => {
      const t = hexMap.get(hk)?.terrain;
      return t && t !== 'sea' && t !== 'fog';
    }).length;
    const seaOrOut = n.hexKeys.some((hk) => hexMap.get(hk)?.terrain === 'sea') || n.hexKeys.length < 3;
    n.isLand = landCount > 0;
    n.isCoast = landCount > 0 && seaOrOut;
  }

  // Attach harbor access to both endpoints of each harbor edge (preserving multiple harbors)
  for (const hb of harbors) {
    const k = hexKey(hb.q, hb.r);
    const nIds = hexNodeIdsByKey[k];
    if (!nIds) continue;
    const a = nIds[hb.dir % 6];
    const b = nIds[(hb.dir + 1) % 6];
    if (nodes[a]) {
      if (!nodes[a].harbor) nodes[a].harbor = hb.kind;
      if (!nodes[a].harbors.includes(hb.kind)) nodes[a].harbors.push(hb.kind);
    }
    if (nodes[b]) {
      if (!nodes[b].harbor) nodes[b].harbor = hb.kind;
      if (!nodes[b].harbors.includes(hb.kind)) nodes[b].harbors.push(hb.kind);
    }
  }

  if (!Number.isFinite(minX)) {
    minX = -250;
    maxX = 250;
    minY = -250;
    maxY = 250;
  }

  return {
    nodes,
    edges,
    hexCornersByKey,
    hexNodeIdsByKey,
    hexEdgeIdsByKey,
    bounds: {
      minX,
      maxX,
      minY,
      maxY,
      width: maxX - minX,
      height: maxY - minY,
    },
  };
}
