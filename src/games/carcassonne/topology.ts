import {
  getRotatedEdge,
  getTileDef,
  rotateAnchor,
  rotateDir,
  unrotateDir,
  unrotateHalfEdge,
} from './tiles';
import {
  type CarcassonneState,
  type Direction,
  type FieldHalfEdge,
  type MagicTarget,
  type MeepleKind,
  type MeepleTarget,
  type PlacedMeeple,
  type PlacedTile,
  type TradeGood,
  tileKey,
} from './types';

export const DIR_DX = [0, 1, 0, -1] as const; // N, E, S, W
export const DIR_DY = [-1, 0, 1, 0] as const; // N, E, S, W
export const OPP_DIR: readonly Direction[] = [2, 3, 0, 1];

/** Adjacent half-edge across a tile border: moving in worldDir d connects half-edge h to its mirror. */
const OPP_HALF_EDGE: Record<FieldHalfEdge, FieldHalfEdge> = {
  0: 5, // N-L <-> S-L
  1: 4, // N-R <-> S-R
  2: 7, // E-T <-> W-T
  3: 6, // E-B <-> W-B
  4: 1, // S-R <-> N-R
  5: 0, // S-L <-> N-L
  6: 3, // W-B <-> E-B
  7: 2, // W-T <-> E-T
};

function dirForHalfEdge(h: FieldHalfEdge): Direction {
  return Math.floor(h / 2) as Direction;
}

class UnionFind {
  private parent = new Map<string, string>();

  add(x: string): void {
    if (!this.parent.has(x)) this.parent.set(x, x);
  }

  find(x: string): string {
    let cur = x;
    if (!this.parent.has(cur)) this.parent.set(cur, cur);
    while (this.parent.get(cur) !== cur) {
      const p = this.parent.get(cur)!;
      this.parent.set(cur, this.parent.get(p)!);
      cur = p;
    }
    return cur;
  }

  union(a: string, b: string): void {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent.set(ra, rb);
  }
}

export interface CityFeature {
  key: string;
  nodes: string[];
  tiles: Set<string>;
  openEdges: number;
  shields: number;
  hasCathedral: boolean;
  goods: Record<TradeGood, number>;
  meeples: PlacedMeeple[];
  completed: boolean;
}

export interface RoadFeature {
  key: string;
  nodes: string[];
  tiles: Set<string>;
  openEdges: number;
  hasInn: boolean;
  meeples: PlacedMeeple[];
  completed: boolean;
}

export interface FieldFeature {
  key: string;
  nodes: string[];
  tiles: Set<string>;
  adjacentCityKeys: Set<string>;
  meeples: PlacedMeeple[];
}

export interface BoardAnalysis {
  cities: Map<string, CityFeature>;
  roads: Map<string, RoadFeature>;
  fields: Map<string, FieldFeature>;
  /** Lookup root key from `${tileKey}:city:${localSegId}` etc. */
  cityRoot: (tKey: string, segId: number) => string;
  roadRoot: (tKey: string, segId: number) => string;
  fieldRoot: (tKey: string, segId: number) => string;
}

function nodeKey(tKey: string, type: 'city' | 'road' | 'field', segId: number): string {
  return `${tKey}:${type}:${segId}`;
}

export function analyzeBoard(
  board: Record<string, PlacedTile>,
  meeples: PlacedMeeple[],
): BoardAnalysis {
  const cityUf = new UnionFind();
  const roadUf = new UnionFind();
  const fieldUf = new UnionFind();

  const cityOpenCounts = new Map<string, number>();
  const roadOpenCounts = new Map<string, number>();

  const tileEntries = Object.entries(board);

  // Register every local segment node
  for (const [tKey, tile] of tileEntries) {
    const def = getTileDef(tile.defId);
    for (const c of def.cities) {
      cityUf.add(nodeKey(tKey, 'city', c.id));
    }
    for (const r of def.roads) {
      roadUf.add(nodeKey(tKey, 'road', r.id));
    }
    for (const f of def.fields) {
      fieldUf.add(nodeKey(tKey, 'field', f.id));
    }
  }

  // Stitch neighboring segments and count open edges
  for (const [tKey, tile] of tileEntries) {
    const def = getTileDef(tile.defId);

    // Cities
    for (const c of def.cities) {
      const aNode = nodeKey(tKey, 'city', c.id);
      for (const localDir of c.edges) {
        const worldDir = rotateDir(localDir, tile.rotation);
        const nx = tile.x + DIR_DX[worldDir];
        const ny = tile.y + DIR_DY[worldDir];
        const nKey = tileKey(nx, ny);
        const neighbor = board[nKey];
        if (!neighbor) {
          cityOpenCounts.set(aNode, (cityOpenCounts.get(aNode) ?? 0) + 1);
          continue;
        }
        const nDef = getTileDef(neighbor.defId);
        const oppLocal = unrotateDir(OPP_DIR[worldDir], neighbor.rotation);
        const nSeg = nDef.cities.find((nc) => nc.edges.includes(oppLocal));
        if (nSeg) {
          cityUf.union(aNode, nodeKey(nKey, 'city', nSeg.id));
        } else {
          // Defensive: shouldn't happen on legal board
          cityOpenCounts.set(aNode, (cityOpenCounts.get(aNode) ?? 0) + 1);
        }
      }
    }

    // Roads
    for (const r of def.roads) {
      const aNode = nodeKey(tKey, 'road', r.id);
      for (const localDir of r.edges) {
        const worldDir = rotateDir(localDir, tile.rotation);
        const nx = tile.x + DIR_DX[worldDir];
        const ny = tile.y + DIR_DY[worldDir];
        const nKey = tileKey(nx, ny);
        const neighbor = board[nKey];
        if (!neighbor) {
          roadOpenCounts.set(aNode, (roadOpenCounts.get(aNode) ?? 0) + 1);
          continue;
        }
        const nDef = getTileDef(neighbor.defId);
        const oppLocal = unrotateDir(OPP_DIR[worldDir], neighbor.rotation);
        const nSeg = nDef.roads.find((nr) => nr.edges.includes(oppLocal));
        if (nSeg) {
          roadUf.union(aNode, nodeKey(nKey, 'road', nSeg.id));
        } else {
          roadOpenCounts.set(aNode, (roadOpenCounts.get(aNode) ?? 0) + 1);
        }
      }
    }

    // Fields (union across half-edges)
    for (const f of def.fields) {
      const aNode = nodeKey(tKey, 'field', f.id);
      for (const localHalf of f.halfEdges) {
        const worldHalf = ((localHalf + tile.rotation * 2) % 8) as FieldHalfEdge;
        const worldDir = dirForHalfEdge(worldHalf);
        const nx = tile.x + DIR_DX[worldDir];
        const ny = tile.y + DIR_DY[worldDir];
        const nKey = tileKey(nx, ny);
        const neighbor = board[nKey];
        if (!neighbor) continue;
        const nDef = getTileDef(neighbor.defId);
        const oppWorldHalf = OPP_HALF_EDGE[worldHalf];
        const oppLocalHalf = unrotateHalfEdge(oppWorldHalf, neighbor.rotation);
        const nField = nDef.fields.find((nf) => nf.halfEdges.includes(oppLocalHalf));
        if (nField) {
          fieldUf.union(aNode, nodeKey(nKey, 'field', nField.id));
        }
      }
    }
  }

  // Group into features
  const cities = new Map<string, CityFeature>();
  const roads = new Map<string, RoadFeature>();
  const fields = new Map<string, FieldFeature>();

  for (const [tKey, tile] of tileEntries) {
    const def = getTileDef(tile.defId);

    for (const c of def.cities) {
      const n = nodeKey(tKey, 'city', c.id);
      const root = cityUf.find(n);
      let feat = cities.get(root);
      if (!feat) {
        feat = {
          key: root,
          nodes: [],
          tiles: new Set(),
          openEdges: 0,
          shields: 0,
          hasCathedral: false,
          goods: { wine: 0, grain: 0, cloth: 0 },
          meeples: [],
          completed: false,
        };
        cities.set(root, feat);
      }
      feat.nodes.push(n);
      feat.tiles.add(tKey);
      feat.openEdges += cityOpenCounts.get(n) ?? 0;
      feat.shields += c.shields ?? 0;
      if (c.cathedral) feat.hasCathedral = true;
      if (c.goods) {
        for (const g of c.goods) feat.goods[g]++;
      }
    }

    for (const r of def.roads) {
      const n = nodeKey(tKey, 'road', r.id);
      const root = roadUf.find(n);
      let feat = roads.get(root);
      if (!feat) {
        feat = {
          key: root,
          nodes: [],
          tiles: new Set(),
          openEdges: 0,
          hasInn: false,
          meeples: [],
          completed: false,
        };
        roads.set(root, feat);
      }
      feat.nodes.push(n);
      feat.tiles.add(tKey);
      feat.openEdges += roadOpenCounts.get(n) ?? 0;
      if (r.inn) feat.hasInn = true;
    }

    for (const f of def.fields) {
      const n = nodeKey(tKey, 'field', f.id);
      const root = fieldUf.find(n);
      let feat = fields.get(root);
      if (!feat) {
        feat = {
          key: root,
          nodes: [],
          tiles: new Set(),
          adjacentCityKeys: new Set(),
          meeples: [],
        };
        fields.set(root, feat);
      }
      feat.nodes.push(n);
      feat.tiles.add(tKey);
      for (const localCityId of f.adjacentCities) {
        const cRoot = cityUf.find(nodeKey(tKey, 'city', localCityId));
        feat.adjacentCityKeys.add(cRoot);
      }
    }
  }

  // Mark completion
  for (const c of cities.values()) c.completed = c.openEdges === 0;
  for (const r of roads.values()) r.completed = r.openEdges === 0;

  // Attach meeples
  for (const m of meeples) {
    const tk = tileKey(m.x, m.y);
    if (m.featureType === 'city') {
      cities.get(cityUf.find(nodeKey(tk, 'city', m.localSegmentId)))?.meeples.push(m);
    } else if (m.featureType === 'road') {
      roads.get(roadUf.find(nodeKey(tk, 'road', m.localSegmentId)))?.meeples.push(m);
    } else if (m.featureType === 'field') {
      fields.get(fieldUf.find(nodeKey(tk, 'field', m.localSegmentId)))?.meeples.push(m);
    }
  }

  return {
    cities,
    roads,
    fields,
    cityRoot: (tKey, segId) => cityUf.find(nodeKey(tKey, 'city', segId)),
    roadRoot: (tKey, segId) => roadUf.find(nodeKey(tKey, 'road', segId)),
    fieldRoot: (tKey, segId) => fieldUf.find(nodeKey(tKey, 'field', segId)),
  };
}

/** Count how many of the 9 squares around (x, y) are occupied (including self). */
export function countMonasteryNeighbors(
  board: Record<string, PlacedTile>,
  x: number,
  y: number,
): number {
  let count = 0;
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      if (board[tileKey(x + dx, y + dy)]) count++;
    }
  }
  return count;
}

/** Compute the bend direction of a river tile if it connects two adjacent edges (left/right turn). */
export function getRiverBendDirection(
  defId: string,
  rotation: Direction,
  incomingWorldDir: Direction,
): 'left' | 'right' | null {
  const def = getTileDef(defId);
  if (def.riverStart || def.riverEnd) return null;
  const riverDirs: Direction[] = [];
  for (let d = 0 as Direction; d < 4; d = (d + 1) as Direction) {
    if (getRotatedEdge(def, rotation, d) === 'river') riverDirs.push(d);
  }
  if (riverDirs.length !== 2) return null;
  const outgoing = riverDirs.find((d) => d !== incomingWorldDir);
  if (outgoing === undefined) return null;
  const turn = (outgoing - OPP_DIR[incomingWorldDir] + 4) % 4;
  if (turn === 1) return 'right';
  if (turn === 3) return 'left';
  return null;
}

/** Check if placing `defId` at `(x, y)` with `rotation` is legal. */
export function isValidPlacement(
  board: Record<string, PlacedTile>,
  defId: string,
  x: number,
  y: number,
  rotation: Direction,
  lastRiverBendDir: 'left' | 'right' | null = null,
  enforceRiverRule = false,
): boolean {
  if (board[tileKey(x, y)]) return false;

  const def = getTileDef(defId);
  let hasNeighbor = false;
  let riverMatchCount = 0;
  let riverIncomingWorldDir: Direction | null = null;

  for (let d = 0 as Direction; d < 4; d = (d + 1) as Direction) {
    const nx = x + DIR_DX[d];
    const ny = y + DIR_DY[d];
    const neighbor = board[tileKey(nx, ny)];
    if (!neighbor) continue;
    hasNeighbor = true;
    const myEdge = getRotatedEdge(def, rotation, d);
    const nDef = getTileDef(neighbor.defId);
    const nEdge = getRotatedEdge(nDef, neighbor.rotation, OPP_DIR[d]);
    if (myEdge !== nEdge) return false;
    if (myEdge === 'river') {
      riverMatchCount++;
      riverIncomingWorldDir = d;
    }
  }

  if (!hasNeighbor) return false;

  // River expansion rule (p. 9): river tiles must connect to an open river end
  // and cannot immediately turn in the same direction (no U-turns).
  if (enforceRiverRule && def.source === 'river') {
    if (riverMatchCount < 1) return false;
    if (lastRiverBendDir && riverIncomingWorldDir !== null) {
      const bend = getRiverBendDirection(defId, rotation, riverIncomingWorldDir);
      if (bend && bend === lastRiverBendDir) {
        return false;
      }
    }
  }

  return true;
}

export function getCandidatePositions(board: Record<string, PlacedTile>): [number, number][] {
  const seen = new Set<string>();
  const res: [number, number][] = [];
  for (const tile of Object.values(board)) {
    for (let d = 0; d < 4; d++) {
      const nx = tile.x + DIR_DX[d];
      const ny = tile.y + DIR_DY[d];
      const k = tileKey(nx, ny);
      if (!board[k] && !seen.has(k)) {
        seen.add(k);
        res.push([nx, ny]);
      }
    }
  }
  return res;
}

export function getValidPlacementsForRotation(
  board: Record<string, PlacedTile>,
  defId: string,
  rotation: Direction,
  lastRiverBendDir: 'left' | 'right' | null = null,
  enforceRiverRule = false,
): [number, number][] {
  const candidates = getCandidatePositions(board);
  const valid = candidates.filter(([x, y]) =>
    isValidPlacement(board, defId, x, y, rotation, lastRiverBendDir, enforceRiverRule),
  );
  // If river U-turn restriction leaves zero spots (extremely rare edge case), relax it so the game never deadlocks.
  if (valid.length === 0 && enforceRiverRule && getTileDef(defId).source === 'river') {
    return candidates.filter(([x, y]) => isValidPlacement(board, defId, x, y, rotation, null, true));
  }
  return valid;
}

export function getAllValidPlacements(
  board: Record<string, PlacedTile>,
  defId: string,
  lastRiverBendDir: 'left' | 'right' | null = null,
  enforceRiverRule = false,
): { x: number; y: number; rotation: Direction }[] {
  const results: { x: number; y: number; rotation: Direction }[] = [];
  const candidates = getCandidatePositions(board);
  for (const [x, y] of candidates) {
    for (let r = 0 as Direction; r < 4; r = (r + 1) as Direction) {
      if (isValidPlacement(board, defId, x, y, r, lastRiverBendDir, enforceRiverRule)) {
        results.push({ x, y, rotation: r });
      }
    }
  }
  // Fallback for river U-turn deadlock
  if (results.length === 0 && enforceRiverRule && getTileDef(defId).source === 'river') {
    for (const [x, y] of candidates) {
      for (let r = 0 as Direction; r < 4; r = (r + 1) as Direction) {
        if (isValidPlacement(board, defId, x, y, r, null, true)) {
          results.push({ x, y, rotation: r });
        }
      }
    }
  }
  return results;
}

/** Check majority weighting of a meeple kind (Builder & Pig count as 0!). */
export function getMeepleWeight(kind: MeepleKind): number {
  if (kind === 'large') return 2;
  if (kind === 'normal' || kind === 'abbot') return 1;
  return 0;
}

export function getMajorityPlayerIndices(meeples: PlacedMeeple[]): number[] {
  const totals = new Map<number, number>();
  for (const m of meeples) {
    const w = getMeepleWeight(m.kind);
    if (w <= 0) continue;
    totals.set(m.playerIndex, (totals.get(m.playerIndex) ?? 0) + w);
  }
  let maxW = 0;
  for (const w of totals.values()) {
    if (w > maxW) maxW = w;
  }
  if (maxW === 0) return [];
  const winners: number[] = [];
  for (const [pIdx, w] of totals.entries()) {
    if (w === maxW) winners.push(pIdx);
  }
  return winners;
}

/** Compute every legal meeple / special-figure target on the just-placed tile. */
export function getLegalMeepleTargets(
  state: CarcassonneState,
  tKey: string,
): MeepleTarget[] {
  const tile = state.board[tKey];
  if (!tile) return [];
  const def = getTileDef(tile.defId);
  const player = state.players[state.currentPlayerIndex];
  const analysis = analyzeBoard(state.board, state.meeples);

  const hasNormalOrLarge = player.normalMeeples > 0 || player.largeMeeple > 0;
  const standardKinds: MeepleKind[] = [];
  if (player.normalMeeples > 0) standardKinds.push('normal');
  if (player.largeMeeple > 0 && state.activeExpansions.includes('inns')) {
    standardKinds.push('large');
  }

  const targets: MeepleTarget[] = [];

  // Cities
  for (const c of def.cities) {
    const feat = analysis.cities.get(analysis.cityRoot(tKey, c.id));
    if (!feat) continue;
    const hasAnyFollower = feat.meeples.some((m) => m.kind !== 'builder' && m.kind !== 'pig');
    const selfHasFollower = feat.meeples.some(
      (m) => m.playerIndex === player.index && (m.kind === 'normal' || m.kind === 'large'),
    );
    const selfHasBuilder = feat.meeples.some(
      (m) => m.playerIndex === player.index && m.kind === 'builder',
    );
    const allowed: MeepleKind[] = [];
    if (!hasAnyFollower && hasNormalOrLarge) allowed.push(...standardKinds);
    if (
      state.activeExpansions.includes('traders') &&
      player.builder > 0 &&
      selfHasFollower &&
      !selfHasBuilder
    ) {
      allowed.push('builder');
    }
    if (allowed.length > 0) {
      const [ax, ay] = rotateAnchor(c.anchor, tile.rotation);
      targets.push({
        featureType: 'city',
        localSegmentId: c.id,
        allowedKinds: allowed,
        anchorX: ax,
        anchorY: ay,
        label: selfHasFollower ? 'Stad (Bouwmeester)' : 'Stad (Ridder)',
        alreadyOccupiedBySelf: selfHasFollower,
      });
    }
  }

  // Roads
  for (const r of def.roads) {
    const feat = analysis.roads.get(analysis.roadRoot(tKey, r.id));
    if (!feat) continue;
    const hasAnyFollower = feat.meeples.some((m) => m.kind !== 'builder' && m.kind !== 'pig');
    const selfHasFollower = feat.meeples.some(
      (m) => m.playerIndex === player.index && (m.kind === 'normal' || m.kind === 'large'),
    );
    const selfHasBuilder = feat.meeples.some(
      (m) => m.playerIndex === player.index && m.kind === 'builder',
    );
    const allowed: MeepleKind[] = [];
    if (!hasAnyFollower && hasNormalOrLarge) allowed.push(...standardKinds);
    if (
      state.activeExpansions.includes('traders') &&
      player.builder > 0 &&
      selfHasFollower &&
      !selfHasBuilder
    ) {
      allowed.push('builder');
    }
    if (allowed.length > 0) {
      const [ax, ay] = rotateAnchor(r.anchor, tile.rotation);
      targets.push({
        featureType: 'road',
        localSegmentId: r.id,
        allowedKinds: allowed,
        anchorX: ax,
        anchorY: ay,
        label: selfHasFollower ? 'Weg (Bouwmeester)' : 'Weg (Struikrover)',
        alreadyOccupiedBySelf: selfHasFollower,
      });
    }
  }

  // Monastery (Monk or Abbot)
  if (def.monastery) {
    const occupied = state.meeples.some(
      (m) => m.x === tile.x && m.y === tile.y && m.featureType === 'monastery',
    );
    if (!occupied) {
      const allowed: MeepleKind[] = [...standardKinds];
      if (state.activeExpansions.includes('abbot') && player.abbot > 0) {
        allowed.push('abbot');
      }
      if (allowed.length > 0) {
        targets.push({
          featureType: 'monastery',
          localSegmentId: 0,
          allowedKinds: allowed,
          anchorX: 50,
          anchorY: 50,
          label: 'Klooster (Monnik)',
        });
      }
    }
  }

  // Garden (ONLY Abbot allowed per rulebook p. 9!)
  if (def.garden && state.activeExpansions.includes('abbot') && player.abbot > 0) {
    const occupied = state.meeples.some(
      (m) => m.x === tile.x && m.y === tile.y && m.featureType === 'garden',
    );
    if (!occupied) {
      targets.push({
        featureType: 'garden',
        localSegmentId: 0,
        allowedKinds: ['abbot'],
        anchorX: 50,
        anchorY: 50,
        label: 'Tuin (Abt)',
      });
    }
  }

  // Fields (Farmers & Pigs)
  if (state.useFarmers) {
    for (const f of def.fields) {
      const feat = analysis.fields.get(analysis.fieldRoot(tKey, f.id));
      if (!feat) continue;
      const hasAnyFarmer = feat.meeples.some((m) => m.kind === 'normal' || m.kind === 'large');
      const selfHasFarmer = feat.meeples.some(
        (m) => m.playerIndex === player.index && (m.kind === 'normal' || m.kind === 'large'),
      );
      const selfHasPig = feat.meeples.some(
        (m) => m.playerIndex === player.index && m.kind === 'pig',
      );
      const allowed: MeepleKind[] = [];
      if (!hasAnyFarmer && hasNormalOrLarge) allowed.push(...standardKinds);
      if (
        state.activeExpansions.includes('traders') &&
        player.pig > 0 &&
        selfHasFarmer &&
        !selfHasPig
      ) {
        allowed.push('pig');
      }
      if (allowed.length > 0) {
        const [ax, ay] = rotateAnchor(f.anchor, tile.rotation);
        targets.push({
          featureType: 'field',
          localSegmentId: f.id,
          allowedKinds: allowed,
          anchorX: ax,
          anchorY: ay,
          label: selfHasFarmer ? 'Weide (Varken)' : 'Weide (Boer)',
          alreadyOccupiedBySelf: selfHasFarmer,
        });
      }
    }
  }

  return targets;
}

/** Valid incomplete cities/roads for placing Mage or Witch (never both on same feature). */
export function getLegalMagicTargets(
  state: CarcassonneState,
  figureToPlace: 'mage' | 'witch',
): MagicTarget[] {
  const analysis = analyzeBoard(state.board, state.meeples);
  const otherPos = figureToPlace === 'mage' ? state.witchPos : state.magePos;
  let otherKey: string | null = null;
  if (otherPos) {
    const ok = tileKey(otherPos.x, otherPos.y);
    otherKey =
      otherPos.featureType === 'city'
        ? analysis.cityRoot(ok, otherPos.localSegmentId)
        : analysis.roadRoot(ok, otherPos.localSegmentId);
  }

  const targets: MagicTarget[] = [];

  for (const city of analysis.cities.values()) {
    if (city.completed || city.key === otherKey) continue;
    const firstNode = city.nodes[0];
    const [tKey, , segStr] = firstNode.split(':');
    const tile = state.board[tKey];
    const segId = Number(segStr);
    const segDef = getTileDef(tile.defId).cities.find((c) => c.id === segId);
    const [ax, ay] = segDef ? rotateAnchor(segDef.anchor, tile.rotation) : [50, 50];
    targets.push({
      featureKey: city.key,
      featureType: 'city',
      x: tile.x,
      y: tile.y,
      localSegmentId: segId,
      anchorX: ax,
      anchorY: ay,
      label: `Stad (${city.tiles.size} tegel${city.tiles.size === 1 ? '' : 's'})`,
    });
  }

  for (const road of analysis.roads.values()) {
    if (road.completed || road.key === otherKey) continue;
    const firstNode = road.nodes[0];
    const [tKey, , segStr] = firstNode.split(':');
    const tile = state.board[tKey];
    const segId = Number(segStr);
    const segDef = getTileDef(tile.defId).roads.find((r) => r.id === segId);
    const [ax, ay] = segDef ? rotateAnchor(segDef.anchor, tile.rotation) : [50, 50];
    targets.push({
      featureKey: road.key,
      featureType: 'road',
      x: tile.x,
      y: tile.y,
      localSegmentId: segId,
      anchorX: ax,
      anchorY: ay,
      label: `Weg (${road.tiles.size} tegel${road.tiles.size === 1 ? '' : 's'})`,
    });
  }

  return targets;
}

/** Check if placing tile `tKey` extended a road or city containing the active player's Builder. */
export function didTriggerBuilder(
  board: Record<string, PlacedTile>,
  meeples: PlacedMeeple[],
  tKey: string,
  playerIndex: number,
): boolean {
  const tile = board[tKey];
  if (!tile) return false;
  const def = getTileDef(tile.defId);
  const analysis = analyzeBoard(board, meeples);

  // Check if any builder belonging to playerIndex sits on a city or road touching this tile (excluding this tile itself)
  for (const c of def.cities) {
    const feat = analysis.cities.get(analysis.cityRoot(tKey, c.id));
    if (!feat) continue;
    if (
      feat.meeples.some(
        (m) =>
          m.playerIndex === playerIndex &&
          m.kind === 'builder' &&
          tileKey(m.x, m.y) !== tKey,
      )
    ) {
      return true;
    }
  }
  for (const r of def.roads) {
    const feat = analysis.roads.get(analysis.roadRoot(tKey, r.id));
    if (!feat) continue;
    if (
      feat.meeples.some(
        (m) =>
          m.playerIndex === playerIndex &&
          m.kind === 'builder' &&
          tileKey(m.x, m.y) !== tKey,
      )
    ) {
      return true;
    }
  }
  return false;
}
