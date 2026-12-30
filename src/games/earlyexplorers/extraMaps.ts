import type { CatanMapDefinition, CatanMapHarbor, CatanMapHex, CatanTerrain } from './types';

function rc(row: number, col: number): { q: number; r: number } {
  return { q: col - Math.floor(row / 2), r: row };
}

function makeHex(
  row: number,
  col: number,
  terrain: CatanTerrain,
  number: number | null,
  extra?: Partial<CatanMapHex>,
): CatanMapHex {
  const { q, r } = rc(row, col);
  return { q, r, terrain, number, ...extra };
}

/** Add a clean ring of sea tiles around any land/fog hexes that don't already have neighbors */
function withSeaBorder(hexes: CatanMapHex[], padding = 1): CatanMapHex[] {
  const map = new Map<string, CatanMapHex>();
  for (const h of hexes) map.set(`${h.q},${h.r}`, h);
  const dirs = [
    { q: 1, r: 0 }, { q: 0, r: 1 }, { q: -1, r: 1 },
    { q: -1, r: 0 }, { q: 0, r: -1 }, { q: 1, r: -1 },
  ];
  for (let pass = 0; pass < padding; pass++) {
    const current = Array.from(map.values());
    for (const h of current) {
      if (pass === 0 && h.terrain === 'sea') continue;
      for (const d of dirs) {
        const nq = h.q + d.q;
        const nr = h.r + d.r;
        const k = `${nq},${nr}`;
        if (!map.has(k)) {
          map.set(k, { q: nq, r: nr, terrain: 'sea', number: null });
        }
      }
    }
  }
  return Array.from(map.values());
}

/** Ensure every harbor sits on a land hex facing a sea/outside edge */
function makeHarbor(
  row: number,
  col: number,
  dir: number,
  kind: CatanMapHarbor['kind'],
): CatanMapHarbor {
  const { q, r } = rc(row, col);
  return { q, r, dir, kind };
}

// ---------------------------------------------------------------------------
// 1. Golden Circle XL (Spiral) — Screenshot 4
// ---------------------------------------------------------------------------
const goldenCircleInner: CatanMapHex[] = [
  // Row -3 (5 land)
  makeHex(-3, -2, 'forest', 10),
  makeHex(-3, -1, 'hills', 5),
  makeHex(-3, 0, 'forest', 4),
  makeHex(-3, 1, 'hills', 6),
  makeHex(-3, 2, 'gold', 5),
  // Row -2 (6 land)
  makeHex(-2, -3, 'mountains', 6),
  makeHex(-2, -2, 'pasture', 9),
  makeHex(-2, -1, 'forest', 11),
  makeHex(-2, 0, 'pasture', 5),
  makeHex(-2, 1, 'fields', 9),
  makeHex(-2, 2, 'hills', 8),
  // Row -1 (7 tiles with central sea gap)
  makeHex(-1, -3, 'mountains', 12),
  makeHex(-1, -2, 'fields', 2),
  makeHex(-1, -1, 'fields', 5),
  makeHex(-1, 0, 'sea', null, { hasPirate: true }),
  makeHex(-1, 1, 'pasture', 8),
  makeHex(-1, 2, 'fields', 5),
  makeHex(-1, 3, 'pasture', 10),
  // Row 0 (7 tiles with central sea gap)
  makeHex(0, -3, 'gold', 9),
  makeHex(0, -2, 'pasture', 11),
  makeHex(0, -1, 'pasture', 3),
  makeHex(0, 0, 'sea', null),
  makeHex(0, 1, 'forest', 9),
  makeHex(0, 2, 'mountains', 4),
  makeHex(0, 3, 'desert', null, { hasRobber: true }),
  // Row 1 (7 land)
  makeHex(1, -3, 'fields', 6),
  makeHex(1, -2, 'pasture', 4),
  makeHex(1, -1, 'fields', 11),
  makeHex(1, 0, 'hills', 4),
  makeHex(1, 1, 'mountains', 3),
  makeHex(1, 2, 'hills', 6),
  // Row 2 (6 land)
  makeHex(2, -3, 'mountains', 9),
  makeHex(2, -2, 'forest', 3),
  makeHex(2, -1, 'forest', 8),
  makeHex(2, 0, 'forest', 3),
  makeHex(2, 1, 'hills', 8),
  makeHex(2, 2, 'fields', 12),
  // Row 3 (5 land)
  makeHex(3, -2, 'pasture', 10),
  makeHex(3, -1, 'hills', 11),
  makeHex(3, 0, 'mountains', 2),
  makeHex(3, 1, 'forest', 10),
  makeHex(3, 2, 'gold', 5),
];

export const GOLDEN_CIRCLE_XL: CatanMapDefinition = {
  id: 'golden-circle-xl',
  name: 'Golden Circle XL (Spiral)',
  description: 'A spiraling ring of rich terrain and gold fields wrapping around a central lagoon.',
  category: 'seafarers',
  targetVp: 13,
  hasShips: true,
  hasPirate: true,
  allowRandomize: true,
  hexes: withSeaBorder(goldenCircleInner, 1),
  harbors: [
    makeHarbor(-3, -2, 4, 'ore'),
    makeHarbor(-3, 0, 5, 'lumber'),
    makeHarbor(-2, -3, 3, 'generic'),
    makeHarbor(-1, 3, 0, 'generic'),
    makeHarbor(0, 3, 0, 'generic'),
    makeHarbor(1, -3, 3, 'grain'),
    makeHarbor(2, 2, 1, 'brick'),
    makeHarbor(3, -2, 2, 'generic'),
    makeHarbor(3, 0, 1, 'wool'),
  ],
};

// ---------------------------------------------------------------------------
// 2. Dutch Empire — Screenshots 1 & 7
// ---------------------------------------------------------------------------
const dutchEmpireInner: CatanMapHex[] = [
  // Row -4 (top northern islands with gold corners)
  makeHex(-4, 0, 'gold', 6, { islandId: 1 }),
  makeHex(-4, 1, 'pasture', 3, { islandId: 1 }),
  makeHex(-4, 2, 'sea', null),
  makeHex(-4, 3, 'gold', 8, { islandId: 1 }),
  // Row -3 (northern sea channel)
  makeHex(-3, -1, 'sea', null),
  makeHex(-3, 0, 'sea', null),
  makeHex(-3, 1, 'sea', null, { hasPirate: true }),
  makeHex(-3, 2, 'sea', null),
  makeHex(-3, 3, 'sea', null),
  // Row -2 (upper continent)
  makeHex(-2, -1, 'gold', 8),
  makeHex(-2, 0, 'sea', null),
  makeHex(-2, 1, 'hills', 11),
  makeHex(-2, 2, 'pasture', 6),
  makeHex(-2, 3, 'sea', null),
  // Row -1
  makeHex(-1, -2, 'hills', 10),
  makeHex(-1, -1, 'sea', null),
  makeHex(-1, 0, 'pasture', 8),
  makeHex(-1, 1, 'fields', 12),
  makeHex(-1, 2, 'pasture', 5),
  makeHex(-1, 3, 'desert', null, { hidden: true }),
  // Row 0
  makeHex(0, -2, 'pasture', 6),
  makeHex(0, -1, 'fields', 5),
  makeHex(0, 0, 'sea', null),
  makeHex(0, 1, 'forest', 9),
  makeHex(0, 2, 'forest', 8),
  makeHex(0, 3, 'desert', null, { hasRobber: true, hidden: true }),
  // Row 1
  makeHex(1, -3, 'hills', 11),
  makeHex(1, -2, 'forest', 9),
  makeHex(1, -1, 'hills', 10),
  makeHex(1, 0, 'mountains', 3),
  makeHex(1, 1, 'hills', 5),
  makeHex(1, 2, 'desert', null, { hidden: true }),
  // Row 2
  makeHex(2, -3, 'pasture', 2),
  makeHex(2, -2, 'fields', 4),
  makeHex(2, -1, 'pasture', 8),
  makeHex(2, 0, 'fields', 9),
  makeHex(2, 1, 'pasture', 4),
  makeHex(2, 2, 'forest', 6),
  makeHex(2, 3, 'desert', null, { hidden: true }),
  // Row 3
  makeHex(3, -3, 'hills', 3),
  makeHex(3, -2, 'desert', null, { hidden: true }),
  makeHex(3, -1, 'desert', null, { hidden: true }),
  makeHex(3, 0, 'mountains', 9),
  makeHex(3, 1, 'desert', null, { hidden: true }),
  // Row 4 (southern gold coast)
  makeHex(4, -4, 'gold', 6, { islandId: 2 }),
  makeHex(4, -3, 'fields', 4, { islandId: 2 }),
  makeHex(4, -2, 'forest', 10, { islandId: 2 }),
  makeHex(4, -1, 'desert', null, { hidden: true }),
  makeHex(4, 0, 'gold', 8, { islandId: 2 }),
  makeHex(4, 1, 'desert', null, { hidden: true }),
];

export const DUTCH_EMPIRE: CatanMapDefinition = {
  id: 'dutch-empire',
  name: 'Dutch Empire',
  description: 'A sweeping coastal kingdom with gold corners and hidden eastern frontier dunes.',
  category: 'seafarers',
  targetVp: 13,
  hasShips: true,
  hasPirate: true,
  foreignIslandBonus: 2,
  allowRandomize: true,
  hexes: withSeaBorder(dutchEmpireInner, 1),
  harbors: [
    makeHarbor(-4, 1, 5, 'generic'),
    makeHarbor(-2, -1, 3, 'brick'),
    makeHarbor(-1, -2, 3, 'generic'),
    makeHarbor(0, -2, 3, 'generic'),
    makeHarbor(1, -3, 3, 'generic'),
    makeHarbor(2, -3, 3, 'lumber'),
    makeHarbor(3, -3, 3, 'grain'),
    makeHarbor(-2, 2, 5, 'wool'),
  ],
};

// ---------------------------------------------------------------------------
// 3. Fifth Element — Screenshots 6 & 9
// ---------------------------------------------------------------------------
const fifthElementInner: CatanMapHex[] = [
  // NW Forest Island (islandId 1)
  makeHex(-3, -2, 'forest', 6, { islandId: 1 }),
  makeHex(-3, -1, 'forest', 10, { islandId: 1 }),
  makeHex(-3, 0, 'forest', 2, { islandId: 1 }),
  makeHex(-3, 1, 'forest', 11, { islandId: 1 }),
  makeHex(-2, -3, 'forest', 12, { islandId: 1 }),
  makeHex(-2, -2, 'gold', 6, { islandId: 1 }),
  makeHex(-2, -1, 'forest', 9, { islandId: 1 }),
  makeHex(-2, 0, 'gold', 8, { islandId: 1 }),
  makeHex(-1, -3, 'forest', 4, { islandId: 1 }),
  makeHex(-1, -2, 'forest', 3, { islandId: 1 }),
  makeHex(-1, -1, 'forest', 10, { islandId: 1 }),
  makeHex(0, -3, 'forest', 5, { islandId: 1 }),
  makeHex(0, -2, 'forest', 8, { islandId: 1 }),

  // NE Pasture Island (islandId 2)
  makeHex(-3, 3, 'pasture', 6, { islandId: 2 }),
  makeHex(-3, 4, 'pasture', 3, { islandId: 2 }),
  makeHex(-3, 5, 'pasture', 6, { islandId: 2 }),
  makeHex(-2, 2, 'pasture', 10, { islandId: 2 }),
  makeHex(-2, 3, 'pasture', 9, { islandId: 2 }),
  makeHex(-2, 4, 'gold', 5, { islandId: 2 }),
  makeHex(-2, 5, 'pasture', 3, { islandId: 2 }),
  makeHex(-1, 2, 'pasture', 6, { islandId: 2 }),
  makeHex(-1, 3, 'pasture', 11, { islandId: 2 }),
  makeHex(-1, 4, 'pasture', 8, { islandId: 2 }),
  makeHex(0, 4, 'pasture', 10, { islandId: 2 }),

  // Central Mountains + Gold Island (islandId 0)
  makeHex(-1, 0, 'mountains', 6),
  makeHex(-1, 1, 'mountains', 12),
  makeHex(0, -1, 'mountains', 3),
  makeHex(0, 0, 'gold', 2),
  makeHex(0, 1, 'mountains', 11),
  makeHex(1, -1, 'mountains', 10),
  makeHex(1, 0, 'mountains', 6),

  // SW Fields Island (islandId 3)
  makeHex(1, -3, 'fields', 8, { islandId: 3 }),
  makeHex(2, -4, 'fields', 5, { islandId: 3 }),
  makeHex(2, -3, 'fields', 10, { islandId: 3 }),
  makeHex(2, -2, 'fields', 11, { islandId: 3 }),
  makeHex(3, -4, 'fields', 2, { islandId: 3 }),
  makeHex(3, -3, 'gold', 9, { islandId: 3 }),
  makeHex(3, -2, 'fields', 4, { islandId: 3 }),
  makeHex(4, -3, 'fields', 4, { islandId: 3 }),
  makeHex(4, -2, 'fields', 5, { islandId: 3 }),
  makeHex(4, -1, 'fields', 6, { islandId: 3 }),

  // SE Hills Island (islandId 4)
  makeHex(1, 3, 'hills', 3, { islandId: 4 }),
  makeHex(2, 1, 'hills', 9, { islandId: 4 }),
  makeHex(2, 2, 'hills', 11, { islandId: 4 }),
  makeHex(2, 3, 'hills', 8, { islandId: 4 }),
  makeHex(3, 1, 'gold', 8, { islandId: 4 }),
  makeHex(3, 2, 'hills', 5, { islandId: 4 }),
  makeHex(3, 3, 'gold', 4, { islandId: 4 }),
  makeHex(3, 4, 'hills', 9, { islandId: 4 }),
  makeHex(4, 1, 'hills', 4, { islandId: 4 }),
  makeHex(4, 2, 'hills', 12, { islandId: 4 }),
  makeHex(4, 3, 'hills', 5, { islandId: 4 }),

  // Sea channels between islands
  makeHex(-3, 2, 'sea', null, { hasPirate: true }),
  makeHex(-2, 1, 'sea', null),
  makeHex(0, 2, 'sea', null),
  makeHex(0, 3, 'sea', null),
  makeHex(1, 1, 'sea', null),
  makeHex(1, 2, 'sea', null),
  makeHex(1, -2, 'sea', null),
  makeHex(2, -1, 'sea', null),
  makeHex(2, 0, 'sea', null),
  makeHex(3, -1, 'sea', null),
  makeHex(3, 0, 'sea', null),
];

export const FIFTH_ELEMENT: CatanMapDefinition = {
  id: 'fifth-element',
  name: 'Fifth Element',
  description: 'Five elemental regions — Forest, Pasture, Mountains, Fields, and Hills — divided by trade seas.',
  category: 'seafarers',
  targetVp: 13,
  hasShips: true,
  hasPirate: true,
  foreignIslandBonus: 2,
  allowRandomize: true,
  hexes: withSeaBorder(fifthElementInner, 1),
  harbors: [
    makeHarbor(-3, 1, 0, 'lumber'),
    makeHarbor(-2, 0, 1, 'ore'),
    makeHarbor(-2, 2, 3, 'wool'),
    makeHarbor(-1, 2, 2, 'brick'),
    makeHarbor(0, -2, 2, 'grain'),
    makeHarbor(1, -3, 5, 'grain'),
    makeHarbor(1, 3, 4, 'brick'),
    makeHarbor(2, 1, 3, 'ore'),
    makeHarbor(3, 1, 2, 'brick'),
    makeHarbor(4, -1, 0, 'grain'),
  ],
};

// ---------------------------------------------------------------------------
// 4. Balderics Islands — Screenshot 8
// ---------------------------------------------------------------------------
const baldericsInner: CatanMapHex[] = [
  // Row -3 (North archipelago strip)
  makeHex(-3, -2, 'sea', null, { hasPirate: true }),
  makeHex(-3, -1, 'mountains', 4, { islandId: 1 }),
  makeHex(-3, 0, 'hills', 5, { islandId: 1 }),
  makeHex(-3, 1, 'forest', 9, { islandId: 1 }),
  makeHex(-3, 2, 'mountains', 10, { islandId: 1 }),
  makeHex(-3, 3, 'forest', 5, { islandId: 1 }),
  makeHex(-3, 4, 'mountains', 12, { islandId: 1 }),
  makeHex(-3, 5, 'pasture', 3, { islandId: 1 }),
  // Row -2 (sea + fog + small islands)
  makeHex(-2, -2, 'sea', null),
  makeHex(-2, -1, 'fog', null),
  makeHex(-2, 0, 'hills', 11, { islandId: 2 }),
  makeHex(-2, 1, 'fog', null),
  makeHex(-2, 2, 'pasture', 4, { islandId: 2 }),
  makeHex(-2, 3, 'fog', null),
  makeHex(-2, 4, 'sea', null),
  makeHex(-2, 5, 'sea', null),
  // Row -1 (West + Center + East islands)
  makeHex(-1, -2, 'sea', null),
  makeHex(-1, -1, 'pasture', 3, { islandId: 0 }),
  makeHex(-1, 0, 'fog', null),
  makeHex(-1, 1, 'sea', null),
  makeHex(-1, 2, 'hills', 6, { islandId: 3 }),
  makeHex(-1, 3, 'gold', 10, { islandId: 3 }),
  makeHex(-1, 4, 'sea', null),
  makeHex(-1, 5, 'forest', 10, { islandId: 4 }),
  // Row 0
  makeHex(0, -3, 'pasture', 9, { islandId: 0 }),
  makeHex(0, -2, 'hills', 4, { islandId: 0 }),
  makeHex(0, -1, 'fog', null),
  makeHex(0, 0, 'sea', null),
  makeHex(0, 1, 'fog', null),
  makeHex(0, 2, 'fog', null),
  makeHex(0, 3, 'pasture', 2, { islandId: 4 }),
  makeHex(0, 4, 'fields', 5, { islandId: 4 }),
  makeHex(0, 5, 'forest', 9, { islandId: 4 }),
  // Row 1
  makeHex(1, -3, 'mountains', 12, { islandId: 0 }),
  makeHex(1, -2, 'fields', 10, { islandId: 0 }),
  makeHex(1, -1, 'fog', null),
  makeHex(1, 0, 'sea', null),
  makeHex(1, 1, 'gold', 8, { islandId: 3 }),
  makeHex(1, 2, 'sea', null),
  makeHex(1, 3, 'fields', 3, { islandId: 4 }),
  makeHex(1, 4, 'fields', 10, { islandId: 4 }),
  // Row 2
  makeHex(2, -3, 'fields', 8, { islandId: 0 }),
  makeHex(2, -2, 'mountains', 3, { islandId: 0 }),
  makeHex(2, -1, 'fog', null),
  makeHex(2, 0, 'sea', null),
  makeHex(2, 1, 'sea', null),
  makeHarborStub(2, 2),
  makeHex(2, 3, 'fields', 2, { islandId: 4 }),
  makeHex(2, 4, 'fields', 5, { islandId: 4 }),
  // Row 3
  makeHex(3, -3, 'pasture', 11, { islandId: 0 }),
  makeHex(3, -2, 'pasture', 9, { islandId: 0 }),
  makeHex(3, -1, 'fog', null),
  makeHex(3, 0, 'sea', null),
  makeHex(3, 1, 'gold', 9, { islandId: 5 }),
  makeHex(3, 2, 'fog', null),
  makeHex(3, 3, 'mountains', 6, { islandId: 4 }),
  makeHex(3, 4, 'gold', 9, { islandId: 4 }),
  // Row 4
  makeHex(4, -3, 'forest', 3, { islandId: 0 }),
  makeHex(4, -2, 'forest', 8, { islandId: 0 }),
  makeHex(4, -1, 'fog', null),
  makeHex(4, 0, 'sea', null),
  makeHex(4, 1, 'sea', null),
  makeHex(4, 2, 'hills', 10, { islandId: 4 }),
  makeHex(4, 3, 'hills', 12, { islandId: 4 }),
];

function makeHarborStub(row: number, col: number): CatanMapHex {
  return makeHex(row, col, 'fog', null);
}

export const BALDERICS_ISLANDS: CatanMapDefinition = {
  id: 'balderics-islands',
  name: 'Balderics Islands',
  description: 'Multi-island Mediterranean archipelago with mysterious fog channels and central gold reefs.',
  category: 'seafarers',
  targetVp: 13,
  hasShips: true,
  hasPirate: true,
  foreignIslandBonus: 2,
  allowRandomize: true,
  hexes: withSeaBorder(baldericsInner, 1),
  harbors: [
    makeHarbor(-3, -1, 3, 'ore'),
    makeHarbor(-3, 5, 1, 'grain'),
    makeHarbor(-1, -1, 3, 'grain'),
    makeHarbor(-1, 2, 3, 'lumber'),
    makeHarbor(-1, 3, 0, 'brick'),
    makeHarbor(-1, 5, 3, 'brick'),
    makeHarbor(1, 1, 3, 'generic'),
    makeHarbor(1, 1, 0, 'generic'),
    makeHarbor(3, 1, 2, 'wool'),
    makeHarbor(4, 2, 2, 'lumber'),
  ],
};

// ---------------------------------------------------------------------------
// 5. Catan XL — Screenshot 5
// ---------------------------------------------------------------------------
const catanXlInner: CatanMapHex[] = [
  // Row -3 (6 hexes)
  makeHex(-3, -2, 'fields', 4),
  makeHex(-3, -1, 'fields', 3),
  makeHex(-3, 0, 'hills', 8),
  makeHex(-3, 1, 'fields', 3),
  makeHex(-3, 2, 'hills', 8),
  // Row -2 (6 hexes)
  makeHex(-2, -3, 'fields', 8),
  makeHex(-2, -2, 'mountains', 11),
  makeHex(-2, -1, 'gold', 2),
  makeHex(-2, 0, 'gold', 9),
  makeHex(-2, 1, 'gold', 5),
  makeHex(-2, 2, 'gold', 3),
  // Row -1 (7 hexes)
  makeHex(-1, -3, 'fields', 3),
  makeHex(-1, -2, 'mountains', 9),
  makeHex(-1, -1, 'gold', 5),
  makeHex(-1, 0, 'pasture', 8),
  makeHex(-1, 1, 'pasture', 4),
  makeHex(-1, 2, 'pasture', 10),
  makeHex(-1, 3, 'gold', 6),
  // Row 0 (8 hexes)
  makeHex(0, -4, 'fields', 9),
  makeHex(0, -3, 'mountains', 10),
  makeHex(0, -2, 'gold', 6),
  makeHex(0, -1, 'pasture', 10),
  makeHex(0, 0, 'hills', 5),
  makeHex(0, 1, 'hills', 6),
  makeHex(0, 2, 'pasture', 11),
  makeHex(0, 3, 'gold', 5),
  // Row 1 (8 hexes)
  makeHex(1, -4, 'fields', 11),
  makeHex(1, -3, 'fields', 3),
  makeHex(1, -2, 'fields', 11),
  makeHex(1, -1, 'mountains', 12),
  makeHex(1, 0, 'forest', 6),
  makeHex(1, 1, 'forest', 11),
  makeHex(1, 2, 'hills', 4),
  makeHex(1, 3, 'pasture', 10),
  makeHex(1, 4, 'gold', 6),
  // Row 2 (8 hexes)
  makeHex(2, -4, 'fields', 9),
  makeHex(2, -3, 'fields', 10),
  makeHex(2, -2, 'mountains', 6),
  makeHex(2, -1, 'mountains', 9),
  makeHex(2, 0, 'fields', 4),
  makeHex(2, 1, 'forest', 10),
  makeHex(2, 2, 'hills', 5),
  makeHex(2, 3, 'pasture', 2),
  // Row 3 (7 hexes)
  makeHex(3, -3, 'forest', 12),
  makeHex(3, -2, 'fields', 9),
  makeHex(3, -1, 'fields', 5),
  makeHex(3, 0, 'fields', 8),
  makeHex(3, 1, 'fields', 3),
  makeHex(3, 2, 'hills', 8),
  makeHex(3, 3, 'pasture', 3),
  // Row 4 (6 hexes)
  makeHex(4, -3, 'forest', 2),
  makeHex(4, -2, 'forest', 6),
  makeHex(4, -1, 'forest', 4),
  makeHex(4, 0, 'fields', 12),
  makeHex(4, 1, 'fields', 11),
  makeHex(4, 2, 'fields', 9),
  // Row 5 (5 hexes)
  makeHex(5, -3, 'hills', 4),
  makeHex(5, -2, 'fields', 10),
  makeHex(5, -1, 'fields', 8),
  makeHex(5, 0, 'hills', 4),
  makeHex(5, 1, 'pasture', 5),
];

export const CATAN_XL: CatanMapDefinition = {
  id: 'catan-xl',
  name: 'Catan XL',
  description: 'A sprawling grand island with generous gold fields, long trade routes, and plenty of room to expand.',
  category: 'seafarers',
  targetVp: 13,
  hasShips: true,
  hasPirate: true,
  allowRandomize: true,
  hexes: withSeaBorder(catanXlInner, 1),
  harbors: [
    makeHarbor(-3, -2, 4, 'generic'),
    makeHarbor(-3, 2, 5, 'generic'),
    makeHarbor(-1, -3, 3, 'generic'),
    makeHarbor(-1, 3, 0, 'generic'),
    makeHarbor(2, -4, 3, 'generic'),
    makeHarbor(3, 3, 1, 'generic'),
    makeHarbor(5, -3, 2, 'generic'),
    makeHarbor(4, 2, 0, 'wool'),
    makeHarbor(0, -4, 3, 'grain'),
    makeHarbor(1, 4, 0, 'ore'),
  ],
};

// ---------------------------------------------------------------------------
// 6. Gold Secret — Screenshot 3
// ---------------------------------------------------------------------------
const goldSecretInner: CatanMapHex[] = [
  // Outer Gold Ring (islandId 1..4)
  makeHex(-4, -1, 'gold', 4, { islandId: 1 }),
  makeHex(-4, 1, 'gold', 6, { islandId: 1 }),
  makeHex(-4, 3, 'gold', 6, { islandId: 2 }),
  makeHex(-1, -4, 'gold', 6, { islandId: 3 }),
  makeHex(-1, 4, 'gold', 4, { islandId: 4 }),
  makeHex(2, 4, 'gold', 12, { islandId: 4 }),
  makeHex(4, -3, 'gold', 11, { islandId: 3 }),
  makeHex(4, -1, 'gold', 8, { islandId: 4 }),
  makeHex(4, 1, 'gold', 12, { islandId: 4 }),

  // Inner Rich Island
  makeHex(-2, -1, 'fields', 8),
  makeHex(-2, 1, 'hills', 8),
  makeHex(-1, -2, 'mountains', 10),
  makeHex(-1, -1, 'pasture', 11),
  makeHex(-1, 0, 'mountains', 12),
  makeHex(-1, 1, 'forest', 10),
  makeHex(-1, 2, 'fields', 3),
  makeHex(-1, 3, 'fields', 8),
  makeHex(0, -2, 'fields', 3),
  makeHex(0, -1, 'hills', 6),
  makeHex(0, 0, 'pasture', 2),
  makeHex(0, 1, 'forest', 8),
  makeHex(0, 2, 'mountains', 9),
  makeHex(0, 3, 'mountains', 10),
  makeHex(1, -2, 'forest', 10),
  makeHex(1, -1, 'pasture', 11),
  makeHex(1, 0, 'fields', 3),
  makeHex(1, 1, 'pasture', 11),
  makeHex(1, 2, 'forest', 5),
  makeHex(2, -2, 'pasture', 6),
  makeHex(2, -1, 'hills', 5),
  makeHex(2, 0, 'pasture', 9),
  makeHex(2, 1, 'pasture', 5),
  makeHex(2, 2, 'mountains', 4),
  makeHex(2, 3, 'pasture', 6),
  makeHex(3, -2, 'fields', 9),
  makeHex(3, -1, 'forest', 3),
  makeHex(3, 0, 'mountains', 8),
  makeHex(3, 1, 'pasture', 3),
  makeHex(3, 2, 'hills', 10),
  makeHex(3, 3, 'hills', 4),

  // Fog moat separating central continent from golden islands
  makeHex(-3, -1, 'fog', null),
  makeHex(-3, 0, 'fog', null),
  makeHex(-3, 1, 'fog', null),
  makeHex(-3, 2, 'fog', null),
  makeHex(-2, -2, 'fog', null),
  makeHex(-2, 0, 'fog', null),
  makeHex(-2, 2, 'fog', null),
  makeHex(-2, 3, 'fog', null),
  makeHex(0, -3, 'fog', null),
  makeHex(1, -3, 'fog', null),
  makeHex(2, -3, 'fog', null),
  makeHex(3, -3, 'fog', null),
  makeHex(4, -2, 'fog', null),
  makeHex(4, 0, 'fog', null),
  makeHex(4, 2, 'fog', null),
  makeHex(-3, 3, 'sea', null, { hasPirate: true }),
];

export const GOLD_SECRET: CatanMapDefinition = {
  id: 'gold-secret',
  name: 'Gold Secret',
  description: 'A lush central continent encircled by misty sea channels hiding golden outlying islands.',
  category: 'seafarers',
  targetVp: 13,
  hasShips: true,
  hasPirate: true,
  foreignIslandBonus: 2,
  allowRandomize: true,
  hexes: withSeaBorder(goldSecretInner, 1),
  harbors: [
    makeHarbor(-4, -1, 3, 'generic'),
    makeHarbor(-4, 3, 0, 'generic'),
    makeHarbor(-1, -4, 3, 'generic'),
    makeHarbor(-1, 4, 0, 'generic'),
    makeHarbor(2, 4, 0, 'generic'),
    makeHarbor(4, -3, 2, 'generic'),
    makeHarbor(4, 1, 1, 'generic'),
  ],
};

export const EXTRA_SCREENSHOT_MAPS: CatanMapDefinition[] = [
  GOLDEN_CIRCLE_XL,
  DUTCH_EMPIRE,
  FIFTH_ELEMENT,
  BALDERICS_ISLANDS,
  CATAN_XL,
  GOLD_SECRET,
];
