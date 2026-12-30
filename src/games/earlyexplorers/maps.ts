import type { CatanMapDefinition, CatanMapHarbor, CatanMapHex, CatanTerrain } from './types';
import { EXTRA_SCREENSHOT_MAPS } from './extraMaps';

function makeRadiusCoords(radius: number): { q: number; r: number }[] {
  const out: { q: number; r: number }[] = [];
  for (let r = -radius; r <= radius; r++) {
    const qMin = Math.max(-radius, -radius - r);
    const qMax = Math.min(radius, radius - r);
    for (let q = qMin; q <= qMax; q++) {
      out.push({ q, r });
    }
  }
  return out;
}

const BASE_RING_HARBORS: CatanMapHarbor[] = [
  { q: 0, r: -2, dir: 4, kind: 'generic' },
  { q: 1, r: -2, dir: 5, kind: 'grain' },
  { q: 2, r: -1, dir: 0, kind: 'ore' },
  { q: 2, r: 0, dir: 1, kind: 'generic' },
  { q: 1, r: 1, dir: 1, kind: 'wool' },
  { q: -1, r: 2, dir: 2, kind: 'generic' },
  { q: -2, r: 2, dir: 2, kind: 'generic' },
  { q: -2, r: 1, dir: 3, kind: 'brick' },
  { q: -1, r: -1, dir: 4, kind: 'lumber' },
];

/**
 * 1. EarlyExplorers Base p.3 — Illustration A ("Starting Map for Beginners")
 * Exact row-by-row transcription from the attached rulebook.
 */
const BEGINNER_ISLAND: CatanMapDefinition = {
  id: 'beginner-island',
  name: 'Classic Beginner Island',
  description: 'Balanced 19-hex starting island from the EarlyExplorers guide (Illustration A). Great for learning the game.',
  category: 'base',
  targetVp: 10,
  hasShips: false,
  hasPirate: false,
  allowRandomize: true,
  hexes: [
    // Row -2 (3): Mountains 10, Pasture 2, Forest 9
    { q: 0, r: -2, terrain: 'mountains', number: 10 },
    { q: 1, r: -2, terrain: 'pasture', number: 2 },
    { q: 2, r: -2, terrain: 'forest', number: 9 },
    // Row -1 (4): Fields 12, Hills 6, Pasture 4, Hills 10
    { q: -1, r: -1, terrain: 'fields', number: 12 },
    { q: 0, r: -1, terrain: 'hills', number: 6 },
    { q: 1, r: -1, terrain: 'pasture', number: 4 },
    { q: 2, r: -1, terrain: 'hills', number: 10 },
    // Row 0 (5): Fields 9, Forest 11, Desert (Robber), Forest 3, Mountains 8
    { q: -2, r: 0, terrain: 'fields', number: 9 },
    { q: -1, r: 0, terrain: 'forest', number: 11 },
    { q: 0, r: 0, terrain: 'desert', number: null, hasRobber: true },
    { q: 1, r: 0, terrain: 'forest', number: 3 },
    { q: 2, r: 0, terrain: 'mountains', number: 8 },
    // Row +1 (4): Forest 8, Mountains 3, Fields 4, Pasture 5
    { q: -2, r: 1, terrain: 'forest', number: 8 },
    { q: -1, r: 1, terrain: 'mountains', number: 3 },
    { q: 0, r: 1, terrain: 'fields', number: 4 },
    { q: 1, r: 1, terrain: 'pasture', number: 5 },
    // Row +2 (3): Hills 5, Fields 6, Pasture 11
    { q: -2, r: 2, terrain: 'hills', number: 5 },
    { q: -1, r: 2, terrain: 'fields', number: 6 },
    { q: 0, r: 2, terrain: 'pasture', number: 11 },
  ],
  harbors: BASE_RING_HARBORS,
};

/**
 * 2. EarlyExplorers Base p.13 — Illustration Q ("Alphabetical Spiral Island")
 */
const SPIRAL_ORDER: { q: number; r: number }[] = [
  { q: 0, r: -2 }, { q: -1, r: -1 }, { q: -2, r: 0 }, { q: -2, r: 1 }, { q: -2, r: 2 },
  { q: -1, r: 2 }, { q: 0, r: 2 }, { q: 1, r: 1 }, { q: 2, r: 0 }, { q: 2, r: -1 },
  { q: 2, r: -2 }, { q: 1, r: -2 }, { q: 0, r: -1 }, { q: -1, r: 0 }, { q: -1, r: 1 },
  { q: 0, r: 1 }, { q: 1, r: 0 }, { q: 1, r: -1 }, { q: 0, r: 0 },
];
const SPIRAL_NUMBERS = [5, 2, 6, 3, 8, 10, 9, 12, 11, 4, 8, 10, 9, 4, 5, 6, 3, 11];
const SPIRAL_TERRAINS: CatanTerrain[] = [
  'forest', 'pasture', 'fields', 'hills', 'mountains', 'hills', 'pasture',
  'fields', 'forest', 'mountains', 'fields', 'pasture', 'forest', 'hills',
  'pasture', 'mountains', 'fields', 'forest', 'desert',
];

const CLASSIC_SPIRAL_ISLAND: CatanMapDefinition = {
  id: 'classic-spiral',
  name: 'Classic Spiral Island',
  description: 'Variable 19-hex layout using the official alphabetical counter-clockwise token spiral (Almanac, Illustration Q).',
  category: 'base',
  targetVp: 10,
  hasShips: false,
  hasPirate: false,
  allowRandomize: true,
  hexes: SPIRAL_ORDER.map((pos, i) => {
    const terrain = SPIRAL_TERRAINS[i];
    if (terrain === 'desert') {
      return { q: pos.q, r: pos.r, terrain, number: null, hasRobber: true };
    }
    return { q: pos.q, r: pos.r, terrain, number: SPIRAL_NUMBERS[i] ?? 6 };
  }),
  harbors: BASE_RING_HARBORS,
};

/** Helper to fill a radius-3 sea grid and override specific tiles */
function buildSeafarersGrid(
  overrides: CatanMapHex[],
  radius = 3,
): CatanMapHex[] {
  const map = new Map<string, CatanMapHex>();
  for (const { q, r } of makeRadiusCoords(radius)) {
    map.set(`${q},${r}`, { q, r, terrain: 'sea', number: null });
  }
  for (const ov of overrides) {
    map.set(`${ov.q},${ov.r}`, ov);
  }
  return Array.from(map.values());
}

/**
 * 3. Sea Expeditions Scenario 1 — Heading for New Shores (PDF p.10)
 */
const HEADING_NEW_SHORES: CatanMapDefinition = {
  id: 'seafarers-heading-new-shores',
  name: 'Heading for New Shores',
  description: 'Sea Expeditions Scenario 1 (4P): A large main island ringed by gold-rich foreign islands (+2 VP per new island).',
  category: 'seafarers',
  targetVp: 14,
  hasShips: true,
  hasPirate: true,
  foreignIslandBonus: 2,
  allowRandomize: true,
  hexes: buildSeafarersGrid([
    // Main island (islandId 0)
    { q: 0, r: -2, terrain: 'hills', number: 6, islandId: 0 },
    { q: 1, r: -2, terrain: 'fields', number: 12, islandId: 0 },
    { q: -1, r: -1, terrain: 'mountains', number: 3, islandId: 0 },
    { q: 0, r: -1, terrain: 'forest', number: 10, islandId: 0 },
    { q: 1, r: -1, terrain: 'fields', number: 11, islandId: 0 },
    { q: 2, r: -1, terrain: 'pasture', number: 5, islandId: 0 },
    { q: -2, r: 0, terrain: 'fields', number: 8, islandId: 0 },
    { q: -1, r: 0, terrain: 'pasture', number: 4, islandId: 0 },
    { q: 0, r: 0, terrain: 'desert', number: null, hasRobber: true, islandId: 0 },
    { q: 1, r: 0, terrain: 'fields', number: 3, islandId: 0 },
    { q: 2, r: 0, terrain: 'forest', number: 6, islandId: 0 },
    { q: -2, r: 1, terrain: 'forest', number: 2, islandId: 0 },
    { q: -1, r: 1, terrain: 'hills', number: 9, islandId: 0 },
    { q: 0, r: 1, terrain: 'fields', number: 11, islandId: 0 },
    { q: 1, r: 1, terrain: 'mountains', number: 4, islandId: 0 },
    { q: -1, r: 2, terrain: 'pasture', number: 8, islandId: 0 },
    { q: 0, r: 2, terrain: 'pasture', number: 9, islandId: 0 },
    // Small foreign islands
    { q: 3, r: -2, terrain: 'pasture', number: 8, islandId: 1 },
    { q: 3, r: -1, terrain: 'pasture', number: 11, islandId: 1 },
    { q: 2, r: 1, terrain: 'gold', number: 4, islandId: 2 },
    { q: 1, r: 2, terrain: 'hills', number: 5, islandId: 2 },
    { q: 0, r: 3, terrain: 'forest', number: 9, islandId: 2 },
    { q: -1, r: 3, terrain: 'gold', number: 10, islandId: 3 },
    { q: -2, r: 3, terrain: 'hills', number: 3, islandId: 3 },
    { q: -3, r: 3, terrain: 'fields', number: 6, islandId: 3 },
    { q: -2, r: 2, terrain: 'sea', number: null, hasPirate: true },
  ]),
  harbors: [
    { q: 0, r: -2, dir: 4, kind: 'generic' },
    { q: 1, r: -2, dir: 5, kind: 'grain' },
    { q: 2, r: -1, dir: 0, kind: 'ore' },
    { q: -2, r: 0, dir: 3, kind: 'lumber' },
    { q: -2, r: 1, dir: 2, kind: 'brick' },
    { q: -1, r: 2, dir: 2, kind: 'wool' },
    { q: 0, r: 2, dir: 1, kind: 'generic' },
  ],
};

/**
 * 4. Sea Expeditions Scenario 2 — The Four Islands (PDF p.13)
 */
const THE_FOUR_ISLANDS: CatanMapDefinition = {
  id: 'seafarers-four-islands',
  name: 'The Four Islands',
  description: 'Sea Expeditions Scenario 2 (4P): Four separate islands connected by sea lanes. Earn +2 VP for settling each foreign island.',
  category: 'seafarers',
  targetVp: 13,
  hasShips: true,
  hasPirate: true,
  foreignIslandBonus: 2,
  allowRandomize: true,
  hexes: buildSeafarersGrid([
    // NW Island (id 1)
    { q: -1, r: -2, terrain: 'hills', number: 4, islandId: 1 },
    { q: -2, r: -1, terrain: 'fields', number: 6, islandId: 1 },
    { q: -1, r: -1, terrain: 'pasture', number: 9, islandId: 1 },
    { q: -3, r: 0, terrain: 'pasture', number: 10, islandId: 1 },
    { q: -2, r: 0, terrain: 'mountains', number: 4, islandId: 1 },
    { q: -3, r: 1, terrain: 'fields', number: 11, islandId: 1 },
    // NE Island (id 2)
    { q: 2, r: -3, terrain: 'fields', number: 5, islandId: 2 },
    { q: 3, r: -3, terrain: 'hills', number: 10, islandId: 2 },
    { q: 1, r: -2, terrain: 'forest', number: 3, islandId: 2 },
    { q: 2, r: -2, terrain: 'pasture', number: 8, islandId: 2 },
    // SW Island (id 3)
    { q: -2, r: 1, terrain: 'hills', number: 2, islandId: 3 },
    { q: -3, r: 2, terrain: 'fields', number: 4, islandId: 3 },
    { q: -2, r: 2, terrain: 'mountains', number: 8, islandId: 3 },
    { q: -1, r: 2, terrain: 'forest', number: 9, islandId: 3 },
    { q: -2, r: 3, terrain: 'pasture', number: 11, islandId: 3 },
    // SE Island (id 4)
    { q: 1, r: -1, terrain: 'forest', number: 6, islandId: 4 },
    { q: 2, r: -1, terrain: 'hills', number: 5, islandId: 4 },
    { q: 2, r: 0, terrain: 'mountains', number: 3, islandId: 4 },
    { q: 1, r: 1, terrain: 'pasture', number: 12, hasRobber: true, islandId: 4 },
    { q: 2, r: 1, terrain: 'forest', number: 9, islandId: 4 },
    { q: 0, r: 2, terrain: 'mountains', number: 10, islandId: 4 },
    { q: 1, r: 2, terrain: 'pasture', number: 5, islandId: 4 },
    { q: 0, r: 3, terrain: 'sea', number: null, hasPirate: true },
  ]),
  harbors: [
    { q: -1, r: -2, dir: 4, kind: 'brick' },
    { q: -2, r: -1, dir: 3, kind: 'wool' },
    { q: 2, r: -3, dir: 5, kind: 'grain' },
    { q: 3, r: -3, dir: 4, kind: 'generic' },
    { q: -2, r: 3, dir: 2, kind: 'generic' },
    { q: -1, r: 2, dir: 1, kind: 'ore' },
    { q: 1, r: 2, dir: 0, kind: 'lumber' },
    { q: 1, r: -1, dir: 4, kind: 'generic' },
  ],
};

/**
 * 5. Sea Expeditions Scenario 3 — The Fog Islands (PDF p.16)
 */
const THE_FOG_ISLANDS: CatanMapDefinition = {
  id: 'seafarers-fog-islands',
  name: 'The Fog Islands',
  description: 'Sea Expeditions Scenario 3: Two known islands divided by uncharted fog hexes. Build ships or roads into the mist to discover land and gold!',
  category: 'seafarers',
  targetVp: 12,
  hasShips: true,
  hasPirate: true,
  allowRandomize: false,
  hexes: buildSeafarersGrid([
    // Upper-left known island
    { q: 0, r: -3, terrain: 'fields', number: 6, islandId: 0 },
    { q: -1, r: -2, terrain: 'hills', number: 9, islandId: 0 },
    { q: 0, r: -2, terrain: 'forest', number: 4, islandId: 0 },
    { q: 1, r: -2, terrain: 'mountains', number: 3, islandId: 0 },
    { q: -2, r: -1, terrain: 'pasture', number: 2, islandId: 0 },
    { q: -1, r: -1, terrain: 'pasture', number: 8, islandId: 0 },
    { q: -2, r: 0, terrain: 'forest', number: 5, islandId: 0 },
    // Lower-right known island
    { q: 2, r: -1, terrain: 'hills', number: 4, islandId: 0 },
    { q: 2, r: 0, terrain: 'fields', number: 10, islandId: 0 },
    { q: 1, r: 1, terrain: 'forest', number: 6, islandId: 0 },
    { q: 2, r: 1, terrain: 'mountains', number: 3, islandId: 0 },
    { q: 0, r: 2, terrain: 'pasture', number: 10, islandId: 0 },
    { q: 1, r: 2, terrain: 'hills', number: 12, islandId: 0 },
    { q: -1, r: 3, terrain: 'fields', number: 11, islandId: 0 },
    { q: 0, r: 3, terrain: 'mountains', number: 8, hasRobber: true, islandId: 0 },
    { q: -2, r: 3, terrain: 'forest', number: 5, islandId: 0 },
    // Diagonal fog band (?)
    { q: 2, r: -3, terrain: 'fog', number: null },
    { q: 3, r: -3, terrain: 'fog', number: null },
    { q: 1, r: -1, terrain: 'fog', number: null },
    { q: 2, r: -2, terrain: 'fog', number: null },
    { q: 0, r: 0, terrain: 'fog', number: null },
    { q: -1, r: 1, terrain: 'fog', number: null },
    { q: 0, r: 1, terrain: 'fog', number: null },
    { q: -2, r: 1, terrain: 'fog', number: null },
    { q: -1, r: 2, terrain: 'fog', number: null },
    { q: -2, r: 2, terrain: 'fog', number: null },
    { q: -3, r: 2, terrain: 'fog', number: null },
    { q: -3, r: 3, terrain: 'fog', number: null },
    { q: 1, r: -3, terrain: 'sea', number: null, hasPirate: true },
  ]),
  harbors: [
    { q: 0, r: -3, dir: 4, kind: 'generic' },
    { q: 1, r: -2, dir: 5, kind: 'lumber' },
    { q: -2, r: -1, dir: 3, kind: 'ore' },
    { q: 2, r: -1, dir: 0, kind: 'wool' },
    { q: 2, r: 1, dir: 0, kind: 'grain' },
    { q: 0, r: 3, dir: 1, kind: 'brick' },
    { q: -2, r: 3, dir: 2, kind: 'generic' },
  ],
};

/**
 * 6. Sea Expeditions Scenario 4 — Through the Desert (PDF p.19)
 */
const THROUGH_THE_DESERT: CatanMapDefinition = {
  id: 'seafarers-through-the-desert',
  name: 'Through the Desert',
  description: 'Sea Expeditions Scenario 4: Cross the 3-desert belt or sail to foreign gold islands for +2 VP per new territory.',
  category: 'seafarers',
  targetVp: 14,
  hasShips: true,
  hasPirate: true,
  foreignIslandBonus: 2,
  allowRandomize: true,
  hexes: buildSeafarersGrid([
    // Desert belt (splits island)
    { q: 0, r: -1, terrain: 'desert', number: null, islandId: 0 },
    { q: 1, r: -1, terrain: 'desert', number: null, hasRobber: true, islandId: 0 },
    { q: 2, r: -1, terrain: 'desert', number: null, islandId: 0 },
    // Small strip across desert (islandId 1)
    { q: 1, r: -2, terrain: 'fields', number: 8, islandId: 1 },
    { q: 2, r: -2, terrain: 'mountains', number: 11, islandId: 1 },
    { q: 3, r: -2, terrain: 'gold', number: 10, islandId: 1 },
    // Main island
    { q: -1, r: -2, terrain: 'hills', number: 12, islandId: 0 },
    { q: -2, r: -1, terrain: 'pasture', number: 3, islandId: 0 },
    { q: -1, r: -1, terrain: 'hills', number: 6, islandId: 0 },
    { q: -2, r: 0, terrain: 'pasture', number: 11, islandId: 0 },
    { q: -1, r: 0, terrain: 'fields', number: 5, islandId: 0 },
    { q: 0, r: 0, terrain: 'hills', number: 11, islandId: 0 },
    { q: 1, r: 0, terrain: 'fields', number: 10, islandId: 0 },
    { q: 2, r: 0, terrain: 'forest', number: 5, islandId: 0 },
    { q: -2, r: 1, terrain: 'mountains', number: 4, islandId: 0 },
    { q: -1, r: 1, terrain: 'hills', number: 8, islandId: 0 },
    { q: 0, r: 1, terrain: 'pasture', number: 9, islandId: 0 },
    { q: 1, r: 1, terrain: 'forest', number: 4, islandId: 0 },
    // Foreign southern islands
    { q: -3, r: 2, terrain: 'mountains', number: 6, islandId: 2 },
    { q: -3, r: 3, terrain: 'fields', number: 12, islandId: 2 },
    { q: -1, r: 2, terrain: 'gold', number: 5, islandId: 3 },
    { q: -1, r: 3, terrain: 'pasture', number: 3, islandId: 3 },
    { q: 2, r: 2, terrain: 'fields', number: 9, islandId: 4 },
    { q: 1, r: 3, terrain: 'gold', number: 4, islandId: 4 },
    { q: 0, r: 3, terrain: 'hills', number: 2, islandId: 4 },
    { q: 0, r: 2, terrain: 'sea', number: null, hasPirate: true },
  ]),
  harbors: [
    { q: -1, r: -2, dir: 4, kind: 'grain' },
    { q: -2, r: -1, dir: 3, kind: 'ore' },
    { q: -2, r: 0, dir: 3, kind: 'generic' },
    { q: -2, r: 1, dir: 2, kind: 'lumber' },
    { q: 0, r: 1, dir: 1, kind: 'generic' },
    { q: 2, r: 0, dir: 0, kind: 'brick' },
  ],
};

/**
 * 7. Sea Expeditions Scenario 5 — The Forgotten Tribe (PDF p.21)
 */
const FORGOTTEN_TRIBE: CatanMapDefinition = {
  id: 'seafarers-forgotten-tribe',
  name: 'The Forgotten Tribe',
  description: 'Sea Expeditions Scenario 5: Sail from the central ridge to surrounding desert and gold islets to claim forgotten tribe treasures.',
  category: 'seafarers',
  targetVp: 13,
  hasShips: true,
  hasPirate: true,
  foreignIslandBonus: 1,
  allowRandomize: true,
  hexes: buildSeafarersGrid([
    // Central spine island
    { q: 0, r: -3, terrain: 'forest', number: 11, islandId: 0 },
    { q: 1, r: -3, terrain: 'fields', number: 6, islandId: 0 },
    { q: 0, r: -2, terrain: 'pasture', number: 10, islandId: 0 },
    { q: -1, r: -1, terrain: 'fields', number: 9, islandId: 0 },
    { q: 0, r: -1, terrain: 'hills', number: 8, islandId: 0 },
    { q: 1, r: -1, terrain: 'forest', number: 9, islandId: 0 },
    { q: -1, r: 0, terrain: 'mountains', number: 3, islandId: 0 },
    { q: 0, r: 0, terrain: 'pasture', number: 4, islandId: 0 },
    { q: 1, r: 0, terrain: 'mountains', number: 11, islandId: 0 },
    { q: -1, r: 1, terrain: 'hills', number: 8, islandId: 0 },
    { q: 0, r: 1, terrain: 'fields', number: 12, islandId: 0 },
    { q: 1, r: 1, terrain: 'hills', number: 5, islandId: 0 },
    { q: -1, r: 2, terrain: 'hills', number: 10, islandId: 0 },
    { q: 0, r: 2, terrain: 'forest', number: 5, islandId: 0 },
    { q: 1, r: 2, terrain: 'forest', number: 6, islandId: 0 },
    { q: -1, r: 3, terrain: 'fields', number: 3, islandId: 0 },
    { q: 0, r: 3, terrain: 'pasture', number: 2, islandId: 0 },
    // Flanking treasure islets
    { q: -3, r: 0, terrain: 'desert', number: null, islandId: 1 },
    { q: -3, r: 1, terrain: 'hills', number: 4, islandId: 1 },
    { q: -3, r: 2, terrain: 'desert', number: null, hasRobber: true, islandId: 2 },
    { q: -3, r: 3, terrain: 'gold', number: 6, islandId: 2 },
    { q: 3, r: -2, terrain: 'gold', number: 8, islandId: 3 },
    { q: 3, r: -1, terrain: 'mountains', number: 5, islandId: 3 },
    { q: 3, r: 0, terrain: 'desert', number: null, islandId: 4 },
    { q: 2, r: 1, terrain: 'mountains', number: 10, islandId: 4 },
    { q: 2, r: 2, terrain: 'fields', number: 9, islandId: 5 },
    { q: 2, r: 0, terrain: 'sea', number: null, hasPirate: true },
  ]),
  harbors: [
    { q: 0, r: -3, dir: 4, kind: 'generic' },
    { q: 1, r: -3, dir: 5, kind: 'grain' },
    { q: -1, r: 0, dir: 3, kind: 'ore' },
    { q: 1, r: 0, dir: 0, kind: 'lumber' },
    { q: -1, r: 3, dir: 2, kind: 'brick' },
    { q: 0, r: 3, dir: 1, kind: 'wool' },
  ],
};

/**
 * 8. Sea Expeditions Scenario 6 — Cloth for the Islands (PDF p.23)
 */
const CLOTH_FOR_CATAN: CatanMapDefinition = {
  id: 'seafarers-cloth-for-catan',
  name: 'Cloth for the Islands',
  description: 'Sea Expeditions Scenario 6: Two outer islands surround four central gold-and-desert trade villages.',
  category: 'seafarers',
  targetVp: 14,
  hasShips: true,
  hasPirate: true,
  foreignIslandBonus: 1,
  allowRandomize: true,
  hexes: buildSeafarersGrid([
    // Center 4 trade islands
    { q: -1, r: -1, terrain: 'desert', number: null, islandId: 1 },
    { q: 0, r: -1, terrain: 'desert', number: null, islandId: 1 },
    { q: -1, r: 0, terrain: 'gold', number: 3, islandId: 2 },
    { q: 1, r: 0, terrain: 'gold', number: 8, islandId: 3 },
    { q: -1, r: 1, terrain: 'desert', number: null, islandId: 4 },
    { q: 0, r: 1, terrain: 'desert', number: null, islandId: 4 },
    // Outer ring west
    { q: -1, r: -2, terrain: 'hills', number: 9, islandId: 0 },
    { q: -2, r: -1, terrain: 'pasture', number: 10, islandId: 0 },
    { q: -2, r: 0, terrain: 'forest', number: 6, islandId: 0 },
    { q: -2, r: 1, terrain: 'mountains', number: 5, islandId: 0 },
    { q: -2, r: 2, terrain: 'fields', number: 10, islandId: 0 },
    { q: -2, r: 3, terrain: 'hills', number: 8, islandId: 0 },
    { q: -1, r: 3, terrain: 'mountains', number: 4, islandId: 0 },
    // Outer ring east
    { q: 1, r: -3, terrain: 'fields', number: 12, hasRobber: true, islandId: 0 },
    { q: 2, r: -3, terrain: 'fields', number: 3, islandId: 0 },
    { q: 2, r: -2, terrain: 'forest', number: 4, islandId: 0 },
    { q: 2, r: -1, terrain: 'forest', number: 12, islandId: 0 },
    { q: 3, r: -2, terrain: 'pasture', number: 6, islandId: 0 },
    { q: 2, r: 0, terrain: 'hills', number: 5, islandId: 0 },
    { q: 2, r: 1, terrain: 'pasture', number: 11, islandId: 0 },
    { q: 1, r: 2, terrain: 'fields', number: 8, islandId: 0 },
    { q: 0, r: 2, terrain: 'forest', number: 3, islandId: 0 },
    { q: 0, r: 3, terrain: 'mountains', number: 9, islandId: 0 },
    { q: -1, r: 2, terrain: 'sea', number: null, hasPirate: true },
  ]),
  harbors: [
    { q: -1, r: -2, dir: 4, kind: 'brick' },
    { q: 1, r: -3, dir: 4, kind: 'generic' },
    { q: 2, r: -3, dir: 5, kind: 'grain' },
    { q: 3, r: -2, dir: 0, kind: 'wool' },
    { q: 2, r: 1, dir: 0, kind: 'lumber' },
    { q: 0, r: 3, dir: 1, kind: 'ore' },
    { q: -2, r: 2, dir: 3, kind: 'generic' },
  ],
};

/**
 * 9. Sea Expeditions Scenario 7 — The Pirate Islands (PDF p.25)
 */
const THE_PIRATE_ISLANDS: CatanMapDefinition = {
  id: 'seafarers-pirate-islands',
  name: 'The Pirate Islands',
  description: 'Sea Expeditions Scenario 7: Sail north from your coastal homeland around the central desert loop to claim the pirate fortresses.',
  category: 'seafarers',
  targetVp: 12,
  hasShips: true,
  hasPirate: true,
  foreignIslandBonus: 2,
  allowRandomize: false,
  hexes: buildSeafarersGrid([
    // Central desert islands
    { q: -1, r: 0, terrain: 'desert', number: null, islandId: 1 },
    { q: 1, r: 0, terrain: 'desert', number: null, islandId: 1 },
    { q: 0, r: -1, terrain: 'mountains', number: 8, islandId: 2 },
    { q: -2, r: 0, terrain: 'pasture', number: 9, islandId: 1 },
    // West fortress islands
    { q: -1, r: -2, terrain: 'hills', number: 10, islandId: 3 },
    { q: 0, r: -2, terrain: 'fields', number: 4, islandId: 3 },
    { q: 1, r: -2, terrain: 'hills', number: 6, islandId: 3 },
    { q: -2, r: -1, terrain: 'gold', number: 3, islandId: 4 },
    { q: 2, r: -2, terrain: 'mountains', number: 11, islandId: 4 },
    { q: -3, r: 0, terrain: 'mountains', number: 6, islandId: 4 },
    { q: 3, r: -2, terrain: 'mountains', number: 6, islandId: 4 },
    // East homeland island
    { q: -2, r: 2, terrain: 'fields', number: 10, islandId: 0 },
    { q: -1, r: 2, terrain: 'mountains', number: 5, islandId: 0 },
    { q: 0, r: 2, terrain: 'fields', number: 11, islandId: 0 },
    { q: 1, r: 2, terrain: 'forest', number: 3, islandId: 0 },
    { q: 2, r: 1, terrain: 'fields', number: 4, islandId: 0 },
    { q: -2, r: 3, terrain: 'hills', number: 4, islandId: 0 },
    { q: -1, r: 3, terrain: 'forest', number: 2, islandId: 0 },
    { q: 0, r: 3, terrain: 'pasture', number: 9, islandId: 0 },
    { q: 1, r: 3, terrain: 'pasture', number: 5, islandId: 0 },
    { q: -3, r: 1, terrain: 'sea', number: null, hasPirate: true },
  ]),
  harbors: [
    { q: -2, r: 3, dir: 2, kind: 'brick' },
    { q: -1, r: 3, dir: 2, kind: 'generic' },
    { q: 0, r: 3, dir: 1, kind: 'wool' },
    { q: 1, r: 3, dir: 1, kind: 'lumber' },
    { q: 2, r: 1, dir: 0, kind: 'grain' },
    { q: 1, r: 2, dir: 0, kind: 'ore' },
  ],
};

/**
 * 10. Sea Expeditions Scenario 8 — The Great Wonders (PDF p.29)
 */
const WONDERS_OF_CATAN: CatanMapDefinition = {
  id: 'seafarers-wonders-of-catan',
  name: 'The Great Wonders',
  description: 'Sea Expeditions Scenario 8: Rich central island bordered by southern deserts and offshore gold fields.',
  category: 'seafarers',
  targetVp: 14,
  hasShips: true,
  hasPirate: false,
  foreignIslandBonus: 1,
  allowRandomize: true,
  hexes: buildSeafarersGrid([
    // Main island
    { q: 0, r: -3, terrain: 'hills', number: 8, islandId: 0 },
    { q: 1, r: -3, terrain: 'mountains', number: 12, islandId: 0 },
    { q: -1, r: -2, terrain: 'mountains', number: 5, islandId: 0 },
    { q: 0, r: -2, terrain: 'pasture', number: 9, islandId: 0 },
    { q: 1, r: -2, terrain: 'fields', number: 6, islandId: 0 },
    { q: -1, r: -1, terrain: 'forest', number: 3, islandId: 0 },
    { q: 0, r: -1, terrain: 'fields', number: 4, islandId: 0 },
    { q: 1, r: -1, terrain: 'hills', number: 11, islandId: 0 },
    { q: 0, r: 0, terrain: 'mountains', number: 6, islandId: 0 },
    { q: 1, r: 0, terrain: 'fields', number: 10, islandId: 0 },
    { q: 2, r: 0, terrain: 'pasture', number: 11, islandId: 0 },
    { q: -2, r: 1, terrain: 'pasture', number: 11, islandId: 0 },
    { q: -1, r: 1, terrain: 'hills', number: 8, islandId: 0 },
    { q: 0, r: 1, terrain: 'pasture', number: 5, islandId: 0 },
    { q: 1, r: 1, terrain: 'pasture', number: 3, islandId: 0 },
    { q: -2, r: 2, terrain: 'pasture', number: 2, islandId: 0 },
    { q: -1, r: 2, terrain: 'fields', number: 9, islandId: 0 },
    { q: 0, r: 2, terrain: 'hills', number: 10, islandId: 0 },
    { q: 1, r: 2, terrain: 'forest', number: 9, islandId: 0 },
    // Southern desert peninsula
    { q: 0, r: 3, terrain: 'desert', number: null, islandId: 0 },
    { q: 1, r: 3, terrain: 'desert', number: null, hasRobber: true, islandId: 0 },
    { q: 2, r: 2, terrain: 'desert', number: null, islandId: 0 },
    // East gold island
    { q: 3, r: -2, terrain: 'gold', number: 8, islandId: 1 },
    { q: 3, r: -1, terrain: 'hills', number: 2, islandId: 1 },
    { q: 3, r: 0, terrain: 'mountains', number: 10, islandId: 1 },
    // SW gold island
    { q: -3, r: 3, terrain: 'fields', number: 5, islandId: 2 },
    { q: -2, r: 3, terrain: 'pasture', number: 4, islandId: 2 },
    { q: -1, r: 3, terrain: 'gold', number: 6, islandId: 2 },
  ]),
  harbors: [
    { q: 0, r: -3, dir: 4, kind: 'generic' },
    { q: 1, r: -3, dir: 5, kind: 'ore' },
    { q: -1, r: -2, dir: 3, kind: 'lumber' },
    { q: -2, r: 1, dir: 3, kind: 'wool' },
    { q: -1, r: 2, dir: 2, kind: 'grain' },
    { q: 1, r: 1, dir: 0, kind: 'brick' },
    { q: 1, r: -1, dir: 0, kind: 'generic' },
  ],
};

export const OFFICIAL_CATAN_MAPS: CatanMapDefinition[] = [
  BEGINNER_ISLAND,
  CLASSIC_SPIRAL_ISLAND,
  HEADING_NEW_SHORES,
  THE_FOUR_ISLANDS,
  THE_FOG_ISLANDS,
  THROUGH_THE_DESERT,
  FORGOTTEN_TRIBE,
  CLOTH_FOR_CATAN,
  THE_PIRATE_ISLANDS,
  WONDERS_OF_CATAN,
  ...EXTRA_SCREENSHOT_MAPS,
];
