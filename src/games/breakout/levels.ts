import {
  BALL_INITIAL_SPEED,
  BALL_MAX_SPEED,
  POWERUP_DROP_CHANCE,
  type Brick,
  type BrickType,
  type LevelBrickSpec,
  type LevelDefinition,
} from './types';

export const BRICK_GRID_TOP = 92;
export const BRICK_AREA_LEFT = 84;
export const BRICK_AREA_WIDTH = 1112;
export const BRICK_GAP = 6;
export const BRICK_HEIGHT = 26;

const ROW_PALETTE = [
  '#E11D48', // Ruby
  '#F97316', // Tangerine
  '#EAB308', // Amber
  '#10B981', // Emerald
  '#06B6D4', // Cyan
  '#3B82F6', // Sapphire
  '#8B5CF6', // Violet
  '#EC4899', // Magenta
];

export const BRICK_DEFAULTS: Record<
  BrickType,
  { health: number; score: number; destructible: boolean; color: string }
> = {
  normal: { health: 1, score: 100, destructible: true, color: '#10B981' },
  strong: { health: 2, score: 200, destructible: true, color: '#3B82F6' },
  reinforced: { health: 3, score: 300, destructible: true, color: '#A855F7' },
  indestructible: { health: 999, score: 0, destructible: false, color: '#64748B' },
  explosive: { health: 1, score: 150, destructible: true, color: '#F97316' },
  bonus: { health: 1, score: 250, destructible: true, color: '#FACC15' },
  ice: { health: 2, score: 200, destructible: true, color: '#7DD3FC' },
  reinforced_ice: { health: 3, score: 300, destructible: true, color: '#38BDF8' },
  moving_ice: { health: 2, score: 250, destructible: true, color: '#67E8F9' },
  line_bomb: { health: 1, score: 200, destructible: true, color: '#FB923C' },
  column_bomb: { health: 1, score: 200, destructible: true, color: '#F59E0B' },
  fire: { health: 1, score: 200, destructible: true, color: '#EF4444' },
  invisible: { health: 1, score: 150, destructible: true, color: '#94A3B8' },
  split: { health: 1, score: 150, destructible: true, color: '#EC4899' },
};

const CHAR_MAP: Record<string, BrickType> = {
  N: 'normal',
  S: 'strong',
  R: 'reinforced',
  I: 'indestructible',
  E: 'explosive',
  B: 'bonus',
  C: 'ice',
  Q: 'reinforced_ice',
  M: 'moving_ice',
  L: 'line_bomb',
  V: 'column_bomb',
  F: 'fire',
  H: 'invisible',
  P: 'split',
};

function parsePattern(rows: string[]): LevelBrickSpec[] {
  const out: LevelBrickSpec[] = [];
  for (let r = 0; r < rows.length; r++) {
    const line = rows[r];
    for (let c = 0; c < line.length; c++) {
      const ch = line[c];
      const type = CHAR_MAP[ch];
      if (!type) continue;
      out.push({
        type,
        row: r,
        col: c,
        color: type === 'normal' ? ROW_PALETTE[r % ROW_PALETTE.length] : undefined,
      });
    }
  }
  return out;
}

function speedForLevel(level: number): number {
  return Math.min(BALL_INITIAL_SPEED + (level - 1) * 25, BALL_MAX_SPEED);
}

interface RawLevel {
  name: string;
  difficulty: LevelDefinition['difficulty'];
  theme: LevelDefinition['theme'];
  rows: string[];
  dropChance?: number;
}

// 20 predefined levels across 6 difficulty tiers
const RAW_LEVELS: RawLevel[] = [
  // 1-3: Easy
  {
    name: 'First Light',
    difficulty: 'Easy',
    theme: 'classic',
    rows: [
      'NNNNNNNNNNNN',
      'NNNNNNNNNNNN',
      'NNNNNBBNNNNN',
      'NNNNNNNNNNNN',
    ],
  },
  {
    name: 'Twin Galleries',
    difficulty: 'Easy',
    theme: 'emerald',
    rows: [
      'NNNNN..NNNNN',
      'NNNNN..NNNNN',
      'NNBNN..NNBNN',
      'NNNNN..NNNNN',
      'NNNNN..NNNNN',
    ],
  },
  {
    name: 'Stepping Stones',
    difficulty: 'Easy',
    theme: 'midnight',
    rows: [
      '..NNNNNNNN..',
      '.NNNNBNNNNN.',
      'NNNNNNNNNNNN',
      '.NNNNENNNNN.',
      '..NNNNNNNN..',
    ],
  },
  // 4-6: Normal
  {
    name: 'Iron Fringe',
    difficulty: 'Normal',
    theme: 'classic',
    rows: [
      'SSSSSSSSSSSS',
      'NNNNNNNNNNNN',
      'NNBNNENNNBNN',
      'NNNNNNNNNNNN',
      'NN.NN..NN.NN',
    ],
  },
  {
    name: 'Checker Keep',
    difficulty: 'Normal',
    theme: 'amber',
    rows: [
      'S.S.S.S.S.S.',
      '.N.N.N.N.N.N',
      'N.N.B.E.B.N.',
      '.S.S.S.S.S.S',
      'N.N.N.N.N.N.',
    ],
  },
  {
    name: 'Powder Room',
    difficulty: 'Normal',
    theme: 'crimson',
    rows: [
      'NNNNNNNNNNNN',
      'NSSNNEENNSSN',
      'NSSNB..BNSSN',
      'NNNNNNNNNNNN',
      '..SSSSSSSS..',
    ],
  },
  // 7-10: Medium
  {
    name: 'The Bastion',
    difficulty: 'Medium',
    theme: 'midnight',
    rows: [
      'RRRRRRRRRRRR',
      'SNNNNBNNNNNS',
      'II..NNNN..II',
      'SNNNE..ENNNS',
      'NNNNNNNNNNNN',
    ],
  },
  {
    name: 'Vault Arches',
    difficulty: 'Medium',
    theme: 'emerald',
    rows: [
      '.RRRR..RRRR.',
      'RSSSSRSSSSRR',
      'R.NB.II.BN.R',
      'R.NNE..ENN.R',
      'I.SSSSSSSS.I',
    ],
  },
  {
    name: 'Crossfire',
    difficulty: 'Medium',
    theme: 'crimson',
    rows: [
      'N..SSRRSS..N',
      'SN..NSSN..NS',
      'SSNEBIIBENSS',
      'SN..NSSN..NS',
      'N..SSRRSS..N',
      'NNNNNNNNNNNN',
    ],
  },
  {
    name: 'Mirror Gates',
    difficulty: 'Medium',
    theme: 'amber',
    rows: [
      'RRRR.II.RRRR',
      'SBSS.NN.SSBS',
      'NNNNENNENNNN',
      'SS..RRRR..SS',
      'NN..N..N..NN',
      'RRRR.BB.RRRR',
    ],
  },
  // 11-15: Hard
  {
    name: 'Cathedral',
    difficulty: 'Hard',
    theme: 'midnight',
    rows: [
      'I.RRRRRRRR.I',
      'S.RNNBBNRR.S',
      'S.RNESENRR.S',
      'S.SSRRRRSS.S',
      'N..NNNNNN..N',
      'SSSS.II.SSSS',
    ],
    dropChance: 0.17,
  },
  {
    name: 'Fuse Line',
    difficulty: 'Hard',
    theme: 'crimson',
    rows: [
      'RRRREEEERRRR',
      'SNNNRNNRNNNS',
      'SB..IEEI..BS',
      'SNNNRNNRNNNS',
      'RRRREEEERRRR',
      '.SS..NN..SS.',
    ],
    dropChance: 0.17,
  },
  {
    name: 'Steel Corridor',
    difficulty: 'Hard',
    theme: 'classic',
    rows: [
      'IIRRRBBBRRRI',
      'I.SSSSSSSS.I',
      '.RNNNEENNNR.',
      'ISSSSSSSSSSI',
      '.RRRN..NRRR.',
      'NNNNNNNNNNNN',
    ],
    dropChance: 0.18,
  },
  {
    name: 'Diamond Matrix',
    difficulty: 'Hard',
    theme: 'emerald',
    rows: [
      '.....RR.....',
      '...RRSSRR...',
      '.RRSSBBSRRR.',
      'RSSE.II.ESSR',
      '.RRSSNNSSRR.',
      '...RRSSRR...',
      '.....RR.....',
    ],
    dropChance: 0.18,
  },
  {
    name: 'Iron Curtain',
    difficulty: 'Hard',
    theme: 'amber',
    rows: [
      'RRRRRRRRRRRR',
      'II.SSBBSS.II',
      'R.SNNEENNS.R',
      'R.SSRRRRSS.R',
      'II.NNNNNN.II',
      'SSSS.EE.SSSS',
      'NNNNNNNNNNNN',
    ],
    dropChance: 0.18,
  },
  // 16-19: Expert
  {
    name: 'Clockwork',
    difficulty: 'Expert',
    theme: 'midnight',
    rows: [
      'RRRR.II.RRRR',
      'RBBRE..ERBBR',
      'RSSRI..IRSSR',
      'I..SSSSSS..I',
      'RR.NNBBNN.RR',
      'SS.RRERRR.SS',
      'NNNNNNNNNNNN',
    ],
    dropChance: 0.2,
  },
  {
    name: 'Citadel Walls',
    difficulty: 'Expert',
    theme: 'crimson',
    rows: [
      'IIRRRRRRRRII',
      'IRSSSSSSSSRI',
      'IRSEB..BESRI',
      'IRSSRRRRSSRI',
      'I.NNNEENNN.I',
      'RRRR.II.RRRR',
      'SSSS.BB.SSSS',
    ],
    dropChance: 0.2,
  },
  {
    name: 'Ignition',
    difficulty: 'Expert',
    theme: 'amber',
    rows: [
      'ERRRREERRRRE',
      'RBSRRIIRRSBR',
      'RRSSNNNNSSRR',
      'IEES.BB.SEEI',
      'RRSSNNNNSSRR',
      'RBSRR..RRSBR',
      'ERRRREERRRRE',
    ],
    dropChance: 0.2,
  },
  {
    name: 'Labyrinth',
    difficulty: 'Expert',
    theme: 'emerald',
    rows: [
      'RRRRRRRRRRRR',
      'I.SS.BB.SS.I',
      'R.RR.II.RR.R',
      'R.ES.RR.SE.R',
      'I.SS.EE.SS.I',
      'R.RR.BB.RR.R',
      'SSSSNNNNSSSS',
    ],
    dropChance: 0.2,
  },
  // 20: Final
  {
    name: 'Grand Finale',
    difficulty: 'Final',
    theme: 'crimson',
    rows: [
      'RIRRRBBBRRIR',
      'REESRRRRSEER',
      'IRSS.II.SSRI',
      'RBBSEEEESBBR',
      'IRSSRRRRSSRI',
      'RSSR.BB.RSSR',
      'I.RRRRRRRR.I',
      'SSSSSSSSSSSS',
    ],
    dropChance: 0.22,
  },
];

export const BREAKOUT_LEVELS: LevelDefinition[] = RAW_LEVELS.map((raw, idx) => {
  const id = idx + 1;
  const cols = Math.max(...raw.rows.map((r) => r.length));
  return {
    id,
    name: raw.name,
    difficulty: raw.difficulty,
    ballSpeed: speedForLevel(id),
    theme: raw.theme,
    powerUpDropChance: raw.dropChance ?? POWERUP_DROP_CHANCE,
    cols,
    bricks: parsePattern(raw.rows),
  };
});

function buildBrickArray(
  levelId: number,
  cols: number,
  specs: LevelBrickSpec[],
  prefix: string,
  topOffset = BRICK_GRID_TOP,
  explosionRadius = 1,
): Brick[] {
  const safeCols = cols || 12;
  const totalGap = (safeCols - 1) * BRICK_GAP;
  const brickWidth = (BRICK_AREA_WIDTH - totalGap) / safeCols;

  return specs.map((spec, idx) => {
    const defaults = BRICK_DEFAULTS[spec.type];
    const x = BRICK_AREA_LEFT + spec.col * (brickWidth + BRICK_GAP);
    const y = topOffset + spec.row * (BRICK_HEIGHT + BRICK_GAP);
    const isIce =
      spec.type === 'ice' || spec.type === 'reinforced_ice' || spec.type === 'moving_ice';
    const isMoving = spec.type === 'moving_ice';
    return {
      id: `${prefix}${levelId}-b${idx}-${spec.row}-${spec.col}`,
      type: spec.type,
      x,
      y,
      originX: x,
      originY: y,
      width: brickWidth,
      height: BRICK_HEIGHT,
      health: defaults.health,
      maxHealth: defaults.health,
      score: defaults.score,
      color: spec.color ?? defaults.color,
      destructible: defaults.destructible,
      hitFlash: 0,
      row: spec.row,
      col: spec.col,
      destroyed: false,
      wasIce: isIce,
      isMoving,
      moveRange: isMoving ? 40 : undefined,
      moveSpeed: isMoving ? 40 : undefined,
      moveDir: isMoving ? (spec.row % 2 === 0 ? 1 : -1) : undefined,
      vx: 0,
      revealed: spec.type !== 'invisible',
      explosionRadius:
        spec.type === 'explosive' ? explosionRadius : undefined,
    };
  });
}

export function buildBricksForLevel(level: LevelDefinition): Brick[] {
  return buildBrickArray(level.id, level.cols, level.bricks, 'c');
}

export function buildAdventureBricks(level: {
  id: number;
  cols: number;
  bricks: LevelBrickSpec[];
  explosions: { radius: 1 | 2 | 3 };
  boss?: unknown;
}): Brick[] {
  // Leave generous space at top for boss sprite when a boss is active
  const topOffset = level.boss ? 168 : BRICK_GRID_TOP;
  return buildBrickArray(
    level.id,
    level.cols,
    level.bricks,
    'a',
    topOffset,
    level.explosions.radius,
  );
}

export function getLevel(levelNumber: number): LevelDefinition {
  const clamped = Math.max(1, Math.min(BREAKOUT_LEVELS.length, levelNumber));
  return BREAKOUT_LEVELS[clamped - 1];
}

