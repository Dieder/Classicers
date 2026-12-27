import type { AdventureLevelDefinition, BrickType, LevelBrickSpec } from './types';

const ROW_PALETTE = [
  '#E11D48',
  '#F97316',
  '#EAB308',
  '#10B981',
  '#06B6D4',
  '#3B82F6',
  '#8B5CF6',
  '#EC4899',
];

const FROZEN_PALETTE = [
  '#38BDF8',
  '#7DD3FC',
  '#0EA5E9',
  '#BAE6FD',
  '#0284C7',
];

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

function parseAdventurePattern(rows: string[], theme: 'classic' | 'frozen'): LevelBrickSpec[] {
  const palette = theme === 'frozen' ? FROZEN_PALETTE : ROW_PALETTE;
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
        color: type === 'normal' ? palette[r % palette.length] : undefined,
      });
    }
  }
  return out;
}

/**
 * Unified Breakout Extreme campaign: Levels 1–14
 * World 1 (1–3):  Classic Start (the 3 classic intro levels)
 * World 2 (4–8):  Adventure Arena (power-ups, explosions, chains & Stone Guardian boss)
 * World 3 (9–14): Frozen World (ice bricks, snowstorm, Glacial Vault & Ice Monster boss)
 */
export const ADVENTURE_LEVELS: AdventureLevelDefinition[] = [
  // ── Level 1: First Light (Classic 1 · 48 bricks) ──
  {
    id: 1,
    name: 'First Light',
    world: 1,
    worldName: 'Classic Start',
    theme: 'classic',
    ballSpeed: 295,
    paddleWidth: 150,
    timeLimitSeconds: null,
    maxBalls: 2,
    cols: 12,
    levelBonus: 1000,
    introText:
      'Beweeg je paddle met pijltjes, muis of touch. Breek alle stenen!',
    bricks: parseAdventurePattern(
      [
        'NNNNNNNNNNNN',
        'NNNNNNNNNNNN',
        'NNNNNBBNNNNN',
        'NNNNNNNNNNNN',
      ],
      'classic',
    ),
    powerUps: {
      enabled: true,
      dropChance: 0.14,
      multiBall: false,
      fireball: false,
      laser: false,
      magnet: true,
      timeFreeze: false,
      megaBomb: false,
    },
    explosions: { enabled: false, radius: 1, chainReactions: false },
    objectives: [
      { id: 'c1-main', type: 'DESTROY_ALL_BRICKS', label: 'Vernietig alle 48 stenen', target: 48, required: true },
      { id: 'c1-noloss', type: 'NO_LIFE_LOST', label: 'Zonder leven te verliezen', target: 1, required: false },
      { id: 'c1-time', type: 'FINISH_WITHIN_SECONDS', label: 'Voltooi binnen 120 sec', target: 120, required: false },
    ],
  },

  // ── Level 2: Twin Galleries (Classic 2 · 50 bricks) ──
  {
    id: 2,
    name: 'Twin Galleries',
    world: 1,
    worldName: 'Classic Start',
    theme: 'classic',
    ballSpeed: 310,
    paddleWidth: 145,
    timeLimitSeconds: null,
    maxBalls: 3,
    cols: 12,
    levelBonus: 1000,
    introText: 'Twee zuilen van stenen met bonusblokken in het midden.',
    bricks: parseAdventurePattern(
      [
        'NNNNN..NNNNN',
        'NNNNN..NNNNN',
        'NNBNN..NNBNN',
        'NNNNN..NNNNN',
        'NNNNN..NNNNN',
      ],
      'classic',
    ),
    powerUps: {
      enabled: true,
      dropChance: 0.15,
      multiBall: true,
      fireball: false,
      laser: false,
      magnet: true,
      timeFreeze: false,
      megaBomb: false,
    },
    explosions: { enabled: false, radius: 1, chainReactions: false },
    objectives: [
      { id: 'c2-main', type: 'DESTROY_ALL_BRICKS', label: 'Vernietig alle 50 stenen', target: 50, required: true },
      { id: 'c2-noloss', type: 'NO_LIFE_LOST', label: 'Zonder leven te verliezen', target: 1, required: false },
      { id: 'c2-time', type: 'FINISH_WITHIN_SECONDS', label: 'Voltooi binnen 120 sec', target: 120, required: false },
    ],
  },

  // ── Level 3: Stepping Stones (Classic 3 · 52 bricks) ──
  {
    id: 3,
    name: 'Stepping Stones',
    world: 1,
    worldName: 'Classic Start',
    theme: 'classic',
    ballSpeed: 325,
    paddleWidth: 140,
    timeLimitSeconds: null,
    maxBalls: 3,
    cols: 12,
    levelBonus: 1000,
    introText: 'Een klassieke opmaat met je eerste explosieve steen onderin!',
    bricks: parseAdventurePattern(
      [
        '..NNNNNNNN..',
        '.NNNNBNNNNN.',
        'NNNNNNNNNNNN',
        '.NNNNENNNNN.',
        '..NNNNNNNN..',
      ],
      'classic',
    ),
    powerUps: {
      enabled: true,
      dropChance: 0.16,
      multiBall: true,
      fireball: false,
      laser: false,
      magnet: true,
      timeFreeze: false,
      megaBomb: false,
    },
    explosions: { enabled: true, radius: 1, chainReactions: true },
    objectives: [
      { id: 'c3-main', type: 'DESTROY_ALL_BRICKS', label: 'Vernietig alle 52 stenen', target: 52, required: true },
      { id: 'c3-noloss', type: 'NO_LIFE_LOST', label: 'Zonder leven te verliezen', target: 1, required: false },
      { id: 'c3-time', type: 'FINISH_WITHIN_SECONDS', label: 'Voltooi binnen 120 sec', target: 120, required: false },
    ],
  },

  // ── Level 4: First Bounce (Adventure 1 · 30 bricks) ──
  {
    id: 4,
    name: 'First Bounce',
    world: 2,
    worldName: 'Adventure Arena',
    theme: 'classic',
    ballSpeed: 320,
    paddleWidth: 140,
    timeLimitSeconds: null,
    maxBalls: 2,
    cols: 12,
    levelBonus: 1000,
    introText:
      'Welkom in het Adventure-gedeelte! Ruim alle stenen op zonder een leven te verliezen.',
    bricks: parseAdventurePattern(
      [
        '.NNNNNNNNNN.',
        '.NNNNNNNNNN.',
        '.NNNNNNNNNN.',
      ],
      'classic',
    ),
    powerUps: {
      enabled: false,
      dropChance: 0,
      multiBall: false,
      fireball: false,
      laser: false,
      magnet: false,
      timeFreeze: false,
      megaBomb: false,
    },
    explosions: { enabled: false, radius: 1, chainReactions: false },
    objectives: [
      { id: 'l1-main', type: 'DESTROY_ALL_BRICKS', label: 'Vernietig alle 30 stenen', target: 30, required: true },
      { id: 'l1-noloss', type: 'NO_LIFE_LOST', label: 'Zonder leven te verliezen', target: 1, required: false },
      { id: 'l1-time', type: 'FINISH_WITHIN_SECONDS', label: 'Voltooi binnen 90 sec', target: 90, required: false },
    ],
  },

  // ── Level 5: Double Trouble (Adventure 2 · 40 bricks) ──
  {
    id: 5,
    name: 'Double Trouble',
    world: 2,
    worldName: 'Adventure Arena',
    theme: 'classic',
    ballSpeed: 340,
    paddleWidth: 130,
    timeLimitSeconds: null,
    maxBalls: 3,
    cols: 12,
    levelBonus: 1000,
    introText:
      'Sterke stenen vragen 2 treffers. De eerste steen op rij 2 laat gegarandeerd Multi-Ball vallen!',
    bricks: parseAdventurePattern(
      [
        '.NNNNNNNNNN.',
        '.SSSSSSSSSS.',
        '.NNNNNNNNNN.',
        '.SSSSSSSSSS.',
      ],
      'classic',
    ),
    powerUps: {
      enabled: true,
      dropChance: 0.15,
      multiBall: true,
      fireball: false,
      laser: false,
      magnet: false,
      timeFreeze: false,
      megaBomb: false,
      guaranteedMultiBallRow: 1,
    },
    explosions: { enabled: false, radius: 1, chainReactions: false },
    objectives: [
      { id: 'l2-main', type: 'DESTROY_ALL_BRICKS', label: 'Vernietig alle 40 stenen', target: 40, required: true },
      { id: 'l2-mb', type: 'DESTROY_WITH_MULTIBALL', label: '10 stenen tijdens Multi-Ball', target: 10, required: false },
      { id: 'l2-noloss', type: 'NO_LIFE_LOST', label: 'Zonder leven te verliezen', target: 1, required: false },
    ],
  },

  // ── Level 6: First Explosion (Adventure 3 · 48 bricks, 8 explosive) ──
  {
    id: 6,
    name: 'First Explosion',
    world: 2,
    worldName: 'Adventure Arena',
    theme: 'classic',
    ballSpeed: 355,
    paddleWidth: 125,
    timeLimitSeconds: null,
    maxBalls: 3,
    cols: 12,
    levelBonus: 1000,
    introText: 'Activeer minimaal 3 explosieve stenen en ruim daarna het hele veld op.',
    firstBombTip:
      'Explosieve stenen vernietigen omliggende stenen. Gebruik ze om meerdere stenen tegelijk te raken!',
    bricks: parseAdventurePattern(
      [
        'NNNNNNNNNNNN',
        'NNENNEENNENN',
        'NNNNNNNNNNNN',
        'SSESSEESSESS',
      ],
      'classic',
    ),
    powerUps: {
      enabled: true,
      dropChance: 0.1,
      multiBall: true,
      fireball: false,
      laser: false,
      magnet: false,
      timeFreeze: false,
      megaBomb: false,
    },
    explosions: { enabled: true, radius: 1, chainReactions: true },
    objectives: [
      { id: 'l3-main', type: 'TRIGGER_BOMBS', label: 'Activeer 3 bommen & ruim veld op', target: 3, required: true },
      { id: 'l3-exp', type: 'DESTROY_BY_EXPLOSION', label: '10 stenen via explosies', target: 10, required: false },
      { id: 'l3-noloss', type: 'NO_LIFE_LOST', label: 'Zonder leven te verliezen', target: 1, required: false },
    ],
  },

  // ── Level 7: Chain Reaction (Adventure 4 · 60 bricks, 12 explosive) ──
  {
    id: 7,
    name: 'Chain Reaction',
    world: 2,
    worldName: 'Adventure Arena',
    theme: 'classic',
    ballSpeed: 375,
    paddleWidth: 120,
    timeLimitSeconds: 180,
    maxBalls: 3,
    cols: 12,
    levelBonus: 1000,
    introText: 'Maak een kettingreactie van minstens 3 bommen binnen 180 seconden!',
    bricks: parseAdventurePattern(
      [
        'NNNNNNNNNNNN',
        'NEEENNNEEENN',
        'SSSEEESSSEEE',
        'NNNNNNNNNNNN',
        'SSSSSSSSSSSS',
      ],
      'classic',
    ),
    powerUps: {
      enabled: true,
      dropChance: 0.14,
      multiBall: true,
      fireball: false,
      laser: false,
      magnet: true,
      timeFreeze: false,
      megaBomb: false,
    },
    explosions: { enabled: true, radius: 1, chainReactions: true },
    objectives: [
      {
        id: 'l4-main',
        type: 'CHAIN_REACTION',
        label: 'Kettingreactie ×3 & veld leeg',
        target: 1,
        minimumChainLength: 3,
        required: true,
      },
      {
        id: 'l4-chains',
        type: 'CHAIN_REACTION',
        label: 'Minimaal 2 kettingreacties',
        target: 2,
        minimumChainLength: 2,
        required: false,
      },
      { id: 'l4-time', type: 'MIN_TIME_REMAINING', label: '≥60 sec overhouden', target: 60, required: false },
    ],
  },

  // ── Level 8: Stone Guardian (Boss 1 · HP 100) ──
  {
    id: 8,
    name: 'Stone Guardian',
    world: 2,
    worldName: 'Adventure Arena',
    theme: 'classic',
    ballSpeed: 400,
    paddleWidth: 120,
    timeLimitSeconds: 240,
    maxBalls: 3,
    cols: 12,
    levelBonus: 1500,
    introText: 'Eindbaas: Stone Guardian! Breek de bescherming, ontwijk vallende stenen en raak de kern.',
    bricks: parseAdventurePattern(
      [
        '............',
        '............',
        '............',
        '.SS.E..E.SS.',
        '.NNE.SS.ENN.',
      ],
      'classic',
    ),
    powerUps: {
      enabled: true,
      dropChance: 0.22,
      multiBall: true,
      fireball: false,
      laser: true,
      magnet: true,
      timeFreeze: true,
      megaBomb: false,
    },
    explosions: { enabled: true, radius: 1, chainReactions: true },
    boss: {
      kind: 'stone_guardian',
      name: 'Stone Guardian',
      maxHp: 100,
      ballDamage: 5,
      fireballDamage: 8,
      explosionDamage: 10,
      laserDamage: 2,
    },
    objectives: [
      { id: 'l5-main', type: 'DEFEAT_BOSS', label: 'Versla de Stone Guardian (100 HP)', target: 1, required: true },
      { id: 'l5-noloss', type: 'NO_LIFE_LOST', label: 'Zonder leven te verliezen', target: 1, required: false },
      { id: 'l5-time', type: 'FINISH_WITHIN_SECONDS', label: 'Versla binnen 180 sec', target: 180, required: false },
    ],
  },

  // ── Level 9: Ice Breaker (30 bricks, 20 Ice) ──
  {
    id: 9,
    name: 'Ice Breaker',
    world: 3,
    worldName: 'Frozen World',
    theme: 'frozen',
    ballSpeed: 355,
    paddleWidth: 125,
    timeLimitSeconds: null,
    maxBalls: 3,
    cols: 12,
    levelBonus: 1000,
    introText: 'Welkom in Frozen World! IJsstenen hebben 2 treffers nodig: ontdooi en breek ze.',
    bricks: parseAdventurePattern(
      [
        '.CCCCCCCCCC.',
        '.NNNNNNNNNN.',
        '.CCCCCCCCCC.',
      ],
      'frozen',
    ),
    powerUps: {
      enabled: true,
      dropChance: 0.14,
      multiBall: true,
      fireball: false,
      laser: false,
      magnet: true,
      timeFreeze: false,
      megaBomb: true,
    },
    explosions: { enabled: true, radius: 1, chainReactions: true },
    objectives: [
      { id: 'l6-main', type: 'DESTROY_ALL_BRICKS', label: 'Vernietig alle 30 stenen (20 ijs)', target: 30, required: true },
      { id: 'l6-iceexp', type: 'DESTROY_ICE_BY_EXPLOSION', label: '5 ijsstenen via explosies', target: 5, required: false },
      { id: 'l6-noloss', type: 'NO_LIFE_LOST', label: 'Zonder leven te verliezen', target: 1, required: false },
    ],
  },

  // ── Level 10: Frozen Fortress (48 bricks, 12 Reinforced Ice) ──
  {
    id: 10,
    name: 'Frozen Fortress',
    world: 3,
    worldName: 'Frozen World',
    theme: 'frozen',
    ballSpeed: 375,
    paddleWidth: 120,
    timeLimitSeconds: 180,
    maxBalls: 3,
    cols: 12,
    levelBonus: 1500,
    introText: 'Versterkte ijsstenen vereisen 3 treffers. Gebruik explosies en Multi-Ball slim!',
    bricks: parseAdventurePattern(
      [
        'QQQQQQQQQQQQ',
        'CCCCCCCCCCCC',
        'SSSSSSSSSSSS',
        'NNNNNNNNNNNN',
      ],
      'frozen',
    ),
    powerUps: {
      enabled: true,
      dropChance: 0.16,
      multiBall: true,
      fireball: false,
      laser: true,
      magnet: false,
      timeFreeze: false,
      megaBomb: true,
    },
    explosions: { enabled: true, radius: 1, chainReactions: true },
    objectives: [
      { id: 'l7-main', type: 'DESTROY_ALL_BRICKS', label: 'Vernietig alle 48 stenen', target: 48, required: true },
      { id: 'l7-exp', type: 'DESTROY_BY_EXPLOSION', label: '10 stenen via explosies', target: 10, required: false },
      { id: 'l7-time', type: 'MIN_TIME_REMAINING', label: '≥60 sec overhouden', target: 60, required: false },
    ],
  },

  // ── Level 11: Snowstorm (48 bricks, Moving Ice + Snowstorm every 20s) ──
  {
    id: 11,
    name: 'Snowstorm',
    world: 3,
    worldName: 'Frozen World',
    theme: 'frozen',
    ballSpeed: 400,
    paddleWidth: 120,
    timeLimitSeconds: 180,
    maxBalls: 3,
    cols: 12,
    levelBonus: 2000,
    introText: 'Elke 20 seconden bevriest de sneeuwstorm 3 normale stenen. Blijf in beweging!',
    bricks: parseAdventurePattern(
      [
        'MMMMMMMMMMMM',
        'NNNNNNNNNNNN',
        'CCCCCCCCCCCC',
        'MMMMMMMMMMMM',
      ],
      'frozen',
    ),
    powerUps: {
      enabled: true,
      dropChance: 0.16,
      multiBall: true,
      fireball: false,
      laser: true,
      magnet: true,
      timeFreeze: true,
      megaBomb: false,
    },
    explosions: { enabled: true, radius: 1, chainReactions: true },
    snowstorm: { enabled: true, intervalSeconds: 20, freezeCount: 3 },
    objectives: [
      { id: 'l8-main', type: 'DESTROY_ALL_BRICKS', label: 'Vernietig alle 48 stenen', target: 48, required: true },
      { id: 'l8-mov', type: 'DESTROY_MOVING_ICE', label: '10 bewegende ijsstenen', target: 10, required: false },
      { id: 'l8-noloss', type: 'NO_LIFE_LOST', label: 'Zonder leven te verliezen', target: 1, required: false },
    ],
  },

  // ── Level 12: Frozen Chaos (60 bricks, Ice + Explosions + 5 balls) ──
  {
    id: 12,
    name: 'Frozen Chaos',
    world: 3,
    worldName: 'Frozen World',
    theme: 'frozen',
    ballSpeed: 425,
    paddleWidth: 115,
    timeLimitSeconds: 210,
    maxBalls: 5,
    cols: 12,
    levelBonus: 2500,
    introText: 'Maximaal 5 ballen tegelijk, ijsstenen en kettingreacties in één chaos!',
    bricks: parseAdventurePattern(
      [
        'CCCCCCCCCCCC',
        'EEENNNNNNEEE',
        'QQQQQQQQQQQQ',
        'EEESSSSSSEEE',
        'NNNNNNNNNNNN',
      ],
      'frozen',
    ),
    powerUps: {
      enabled: true,
      dropChance: 0.2,
      multiBall: true,
      fireball: false,
      laser: false,
      magnet: true,
      timeFreeze: true,
      megaBomb: true,
    },
    explosions: { enabled: true, radius: 1, chainReactions: true },
    objectives: [
      { id: 'l9-main', type: 'DESTROY_ALL_BRICKS', label: 'Vernietig alle 60 stenen', target: 60, required: true },
      {
        id: 'l9-chain',
        type: 'CHAIN_REACTION',
        label: '2 kettingreacties van 3+',
        target: 2,
        minimumChainLength: 3,
        required: false,
      },
      { id: 'l9-mb', type: 'DESTROY_WITH_MULTIBALL', label: '20 stenen tijdens Multi-Ball', target: 20, required: false },
    ],
  },

  // ── Level 13: Glacial Vault (48 bricks, pre-boss ice & bomb vault) ──
  {
    id: 13,
    name: 'Glacial Vault',
    world: 3,
    worldName: 'Frozen World',
    theme: 'frozen',
    ballSpeed: 435,
    paddleWidth: 115,
    timeLimitSeconds: 210,
    maxBalls: 5,
    cols: 12,
    levelBonus: 2750,
    introText: 'De laatste poort vóór het Ice Monster. Gebruik Fireball en bommen tegen de ijsmuur!',
    bricks: parseAdventurePattern(
      [
        '.QQBE..EBQQ.',
        'CCCCEEEECCCC',
        '.SSMBBBBMSS.',
        'NNNNCEECNNNN',
        '..CCCCCCCC..',
      ],
      'frozen',
    ),
    powerUps: {
      enabled: true,
      dropChance: 0.22,
      multiBall: true,
      fireball: true,
      laser: true,
      magnet: true,
      timeFreeze: true,
      megaBomb: true,
    },
    explosions: { enabled: true, radius: 1, chainReactions: true },
    objectives: [
      { id: 'l13-main', type: 'DESTROY_ALL_BRICKS', label: 'Vernietig alle stenen in de kluis', target: 48, required: true },
      { id: 'l13-exp', type: 'DESTROY_BY_EXPLOSION', label: '12 stenen via explosies', target: 12, required: false },
      { id: 'l13-noloss', type: 'NO_LIFE_LOST', label: 'Zonder leven te verliezen', target: 1, required: false },
    ],
  },

  // ── Level 14: Ice Monster (Boss 2 · HP 150, Finale!) ──
  {
    id: 14,
    name: 'Ice Monster',
    world: 3,
    worldName: 'Frozen World',
    theme: 'frozen',
    ballSpeed: 450,
    paddleWidth: 115,
    timeLimitSeconds: 300,
    maxBalls: 5,
    cols: 12,
    levelBonus: 3000,
    introText:
      'Finale van Frozen World! Verzamel Fireball om de ijskern extra hard te raken en ontwijk Ice Rain.',
    bricks: parseAdventurePattern(
      [
        '............',
        '............',
        '............',
        '.CQ.E..E.QC.',
        '.CFE.QQ.EFC.',
      ],
      'frozen',
    ),
    powerUps: {
      enabled: true,
      dropChance: 0.24,
      multiBall: true,
      fireball: true,
      laser: true,
      magnet: true,
      timeFreeze: true,
      megaBomb: true,
    },
    explosions: { enabled: true, radius: 1, chainReactions: true },
    boss: {
      kind: 'ice_monster',
      name: 'Ice Monster',
      maxHp: 150,
      ballDamage: 5,
      fireballDamage: 10,
      explosionDamage: 15,
      laserDamage: 2,
    },
    objectives: [
      { id: 'l10-main', type: 'DEFEAT_BOSS', label: 'Versla het Ice Monster (150 HP)', target: 1, required: true },
      { id: 'l10-noloss', type: 'NO_LIFE_LOST', label: 'Zonder leven te verliezen', target: 1, required: false },
      { id: 'l10-time', type: 'MIN_TIME_REMAINING', label: '≥90 sec overhouden', target: 90, required: false },
    ],
  },
];

// Set exact brick count & labels for Level 3 Stepping Stones and Level 13 Glacial Vault
{
  const vault = ADVENTURE_LEVELS[12];
  const vaultMain = vault.objectives.find((o) => o.id === 'l13-main');
  if (vaultMain) {
    vaultMain.target = vault.bricks.length;
    vaultMain.label = `Vernietig alle ${vault.bricks.length} stenen`;
  }
  const stepping = ADVENTURE_LEVELS[2];
  const steppingMain = stepping.objectives.find((o) => o.id === 'c3-main');
  if (steppingMain) {
    steppingMain.target = stepping.bricks.length;
    steppingMain.label = `Vernietig alle ${stepping.bricks.length} stenen`;
  }
}

export function getAdventureLevel(levelNumber: number): AdventureLevelDefinition {
  const clamped = Math.max(1, Math.min(ADVENTURE_LEVELS.length, levelNumber));
  return ADVENTURE_LEVELS[clamped - 1];
}
