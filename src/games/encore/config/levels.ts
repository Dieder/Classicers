import type {
  EncoreColor,
  EncoreColorDieFace,
  EncoreLevelConfig,
  EncoreLevelId,
  EncoreRowBonus,
  EncoreSpecialFace,
  IntersectionCategory,
  PowerDieFace,
  TreasureType,
  XTokenEffect,
} from '../types';

export const ENCORE_ROWS = 7; // P..V
export const ENCORE_COLS = 15; // A..O
export const ENCORE_START_COL = 7; // H
export const ENCORE_ROW_LABELS = ['P', 'Q', 'R', 'S', 'T', 'U', 'V'];
export const ENCORE_COL_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O'];
export const ENCORE_COL_SCORES_FIRST = [5, 3, 3, 3, 2, 2, 2, 1, 2, 2, 2, 3, 3, 3, 5];
export const ENCORE_COL_SCORES_OTHER = [3, 2, 2, 2, 1, 1, 1, 0, 1, 1, 1, 2, 2, 2, 3];
export const ENCORE_ROW_SCORES_FIRST = [5, 5, 5, 5, 5, 5, 5];
export const ENCORE_ROW_SCORES_OTHER = [3, 3, 3, 3, 3, 3, 3];
export const ENCORE_COLORS: EncoreColor[] = ['green', 'yellow', 'blue', 'pink', 'orange'];

export const ENCORE_ROW_BONUSES: EncoreRowBonus[] = [
  'bomb',
  'specialDie',
  'heart',
  'specialDie',
  'bomb',
  'heart',
  'specialDie',
];

export const ENCORE_COLOR_LABELS: Record<EncoreColorDieFace, string> = {
  green: 'Groen',
  yellow: 'Geel',
  blue: 'Blauw',
  pink: 'Roze',
  orange: 'Oranje',
  joker: 'Joker (X)',
};

export const ENCORE_SPECIAL_LABELS: Record<EncoreSpecialFace, string> = {
  bomb: 'Bom (2×2)',
  heart: 'Hart (+1 kolompt)',
  stars: '2 Sterren',
  threeInRow: '3 op een rij',
  colorBlock: 'Heel kleurblok',
};

export const POWER_DIE_FACES: PowerDieFace[] = [
  'bomb',
  'lightning',
  'rainbow',
  'freeze',
  'swap',
  'wild',
];

export const POWER_DIE_META: Record<
  PowerDieFace,
  {
    name: string;
    shortRule: string;
    detailRule: string;
    targetCountLabel: string;
  }
> = {
  bomb: {
    name: 'Bomb',
    shortRule: '2×2 vierkant · 1 kleur',
    detailRule: 'Kruis een vierkant gebied van 2×2 vakjes (4 vakjes) aan van één kleur.',
    targetCountLabel: '4 vakjes (2×2)',
  },
  lightning: {
    name: 'Lightning',
    shortRule: '3 op rij/kolom · 1 kleur',
    detailRule: 'Kruis 3 aaneengesloten vakjes aan in één rij of één kolom van dezelfde kleur.',
    targetCountLabel: '3 op één lijn',
  },
  rainbow: {
    name: 'Rainbow',
    shortRule: '4 aangrenzend · 4 kleuren',
    detailRule: 'Kruis 4 aangrenzende vakjes aan die ieder een andere kleur hebben.',
    targetCountLabel: '4 vakjes (4 kl.)',
  },
  freeze: {
    name: 'Freeze',
    shortRule: '1 willekeurig vakje',
    detailRule: 'Kleur 1 willekeurig leeg vakje naar keuze aan (elke kleur toegestaan).',
    targetCountLabel: '1 vakje',
  },
  swap: {
    name: 'Swap',
    shortRule: '2 van 1 kl. + 1 andere kl.',
    detailRule: 'Kleur 2 vakjes van één kleur samen met 1 aangrenzend vakje van een andere kleur.',
    targetCountLabel: '3 vakjes (2+1)',
  },
  wild: {
    name: 'Wild',
    shortRule: 'Tot 5 vakjes · min. 3 kl.',
    detailRule: 'Kleur tot 5 willekeurige aangrenzende vakjes aan, maar gebruik minimaal 3 kleuren.',
    targetCountLabel: '3–5 vakjes (3+ kl.)',
  },
};

export const TREASURE_META: Record<
  TreasureType,
  { name: string; points: number; jokers: number; rewardLabel: string }
> = {
  bronze: { name: 'Bronzen schat', points: 10, jokers: 0, rewardLabel: '+10 punten' },
  silver: { name: 'Zilveren schat', points: 25, jokers: 0, rewardLabel: '+25 punten' },
  gold: { name: 'Gouden schat', points: 50, jokers: 0, rewardLabel: '+50 punten' },
  magic: { name: 'Magische schat', points: 0, jokers: 2, rewardLabel: '+2 gratis jokers' },
};

export const TREASURE_SET_BONUS = 100; // 3 distinct treasure types

export function getChainBonusForStep(chainStep: number): number {
  if (chainStep <= 1) return 0;
  if (chainStep === 2) return 10;
  if (chainStep === 3) return 25;
  return 50;
}

export function getComboMultiplier(streak: number): number {
  if (streak >= 5) return 3;
  if (streak === 4) return 2;
  if (streak === 3) return 1.5;
  if (streak === 2) return 1.2;
  return 1;
}

export const PASS_TRACK_MILESTONES: Record<number, { type: 'unlockJoker' | 'diamond' | 'removeX' | 'bonusCross'; label: string }> = {
  2: { type: 'unlockJoker', label: 'Joker vrijgespeeld!' },
  4: { type: 'diamond', label: '+1 Diamant!' },
  6: { type: 'removeX', label: '1 X-fiche verwijderd!' },
  8: { type: 'unlockJoker', label: 'Joker vrijgespeeld!' },
  10: { type: 'removeX', label: '1 X-fiche verwijderd!' },
};

export const DIAMOND_TRACK_MILESTONES: Record<number, { type: 'unlockJoker' | 'removeX' | 'bonusCross'; label: string }> = {
  2: { type: 'unlockJoker', label: 'Joker vrijgespeeld!' },
  4: { type: 'bonusCross', label: 'Gratis extra kruisje!' },
  6: { type: 'removeX', label: '1 X-fiche verwijderd!' },
  8: { type: 'removeX', label: '1 X-fiche verwijderd!' },
};

export const INTERSECTION_CATEGORY_REWARDS: Record<IntersectionCategory, { type: 'unlockJoker' | 'removeX' | 'bonusCross'; label: string }> = {
  I: { type: 'unlockJoker', label: 'Kruispunt I compleet: +1 Joker!' },
  II: { type: 'bonusCross', label: 'Kruispunt II compleet: Gratis kruisje!' },
  III: { type: 'removeX', label: 'Kruispunt III compleet: 1 X-fiche weg!' },
};

export const X_TOKEN_DECK_TEMPLATE: { effect: XTokenEffect; label: string }[] = [
  { effect: 'unlockJoker', label: 'Joker +1' },
  { effect: 'advanceDiamond', label: 'Diamant +1' },
  { effect: 'bonusCross', label: 'Vrij kruisje' },
  { effect: 'unlockJoker', label: 'Joker +1' },
  { effect: 'advanceDiamond', label: 'Diamant +1' },
  { effect: 'bonusCross', label: 'Vrij kruisje' },
  { effect: 'removeExtra', label: 'Bonusstap' },
  { effect: 'unlockJoker', label: 'Joker +1' },
  { effect: 'opponentDelay', label: 'Hinder' },
  { effect: 'advanceDiamond', label: 'Diamant +1' },
];

export const ENCORE_LEVELS: EncoreLevelConfig[] = [
  {
    id: 1,
    name: 'Classic',
    nameNl: 'Klassiek',
    ruleset: 'classic',
    rulesetLabel: 'CrossQuest 1',
    difficulty: 'easy',
    difficultyLabel: 'Makkelijk',
    description: '15×7 scoreblad met Power Die (3e keuze!), 2 kleur + 2 getal stenen, 8 jokers en sterren.',
    features: ['Power Die', '8 jokers', 'Kolom- & kleurbonussen'],
    hasSpecialDie: false,
    hasRowBonuses: false,
    hasHeartTrack: false,
    hasXTokens: false,
    hasPassTrack: false,
    hasDiamonds: false,
    hasIntersections: false,
    hasJokerProgression: false,
    startingJokersAvailable: 8,
    totalJokers: 8,
    startingSpecialDice: 0,
    maxSpecialDice: 0,
    xTokenCount: 0,
    passTrackLength: 0,
    diamondTrackLength: 0,
    soloMaxTurns: 30,
  },
  {
    id: 2,
    name: 'Advanced',
    nameNl: 'Gevorderd',
    ruleset: 'classic',
    rulesetLabel: 'CrossQuest 1',
    difficulty: 'medium',
    difficultyLabel: 'Gemiddeld',
    description: 'Zelfde klassieke regels met Power Die op een uitdagender verdeeld kleurpatroon over A–O.',
    features: ['Power Die', 'Verspreide blokken', 'Strategische sterren'],
    hasSpecialDie: false,
    hasRowBonuses: false,
    hasHeartTrack: false,
    hasXTokens: false,
    hasPassTrack: false,
    hasDiamonds: false,
    hasIntersections: false,
    hasJokerProgression: false,
    startingJokersAvailable: 8,
    totalJokers: 8,
    startingSpecialDice: 0,
    maxSpecialDice: 0,
    xTokenCount: 0,
    passTrackLength: 0,
    diamondTrackLength: 0,
    soloMaxTurns: 30,
  },
  {
    id: 3,
    name: 'Special Dice',
    nameNl: 'Speciale Steen',
    ruleset: 'keeropkeer2',
    rulesetLabel: 'CrossQuest 2',
    difficulty: 'medium',
    difficultyLabel: 'Gemiddeld',
    description: 'Power Die + extra speciale steen: Bom (2×2), Hart, 2 Sterren, 3 op een rij en Kleurblok.',
    features: ['Power Die & Speciale steen', 'Bom & Hartenspoor', 'Gouden dobbelstenen'],
    hasSpecialDie: true,
    hasRowBonuses: true,
    hasHeartTrack: true,
    hasXTokens: false,
    hasPassTrack: false,
    hasDiamonds: false,
    hasIntersections: false,
    hasJokerProgression: false,
    startingJokersAvailable: 8,
    totalJokers: 8,
    startingSpecialDice: 1,
    maxSpecialDice: 6,
    xTokenCount: 0,
    passTrackLength: 0,
    diamondTrackLength: 0,
    soloMaxTurns: 30,
  },
  {
    id: 4,
    name: 'Bonus Challenge',
    nameNl: 'Bonusuitdaging',
    ruleset: 'keeropkeer2',
    rulesetLabel: 'CrossQuest 2',
    difficulty: 'hard',
    difficultyLabel: 'Moeilijk',
    description: 'CrossQuest 2-regels met rijbonussen en Power Die op een complexer scoreblad.',
    features: ['Rijbonussen (P–V)', 'Power Die', 'Complex raster'],
    hasSpecialDie: true,
    hasRowBonuses: true,
    hasHeartTrack: true,
    hasXTokens: false,
    hasPassTrack: false,
    hasDiamonds: false,
    hasIntersections: false,
    hasJokerProgression: false,
    startingJokersAvailable: 8,
    totalJokers: 8,
    startingSpecialDice: 1,
    maxSpecialDice: 6,
    xTokenCount: 0,
    passTrackLength: 0,
    diamondTrackLength: 0,
    soloMaxTurns: 30,
  },
  {
    id: 5,
    name: 'X Challenge',
    nameNl: 'X-Uitdaging',
    ruleset: 'keeropkeer3',
    rulesetLabel: 'CrossQuest 3',
    difficulty: 'medium',
    difficultyLabel: 'Gemiddeld',
    description: 'Speel alle 10 X-fiches weg met hulp van Power Die, passpoor, diamanten en jokers.',
    features: ['10 X-fiches', 'Power Die', 'Diamantenspoor & Jokers'],
    hasSpecialDie: false,
    hasRowBonuses: false,
    hasHeartTrack: false,
    hasXTokens: true,
    hasPassTrack: true,
    hasDiamonds: true,
    hasIntersections: false,
    hasJokerProgression: true,
    startingJokersAvailable: 2,
    totalJokers: 8,
    startingSpecialDice: 0,
    maxSpecialDice: 0,
    xTokenCount: 10,
    passTrackLength: 10,
    diamondTrackLength: 8,
    soloMaxTurns: 36,
  },
  {
    id: 6,
    name: 'Master Challenge',
    nameNl: 'Meesteruitdaging',
    ruleset: 'keeropkeer3',
    rulesetLabel: 'CrossQuest 3',
    difficulty: 'hard',
    difficultyLabel: 'Moeilijk',
    description: 'CrossQuest 3 met Power Die en 4-vaks kruispunten (I, II, III) op een tactisch raster.',
    features: ['Kruispunten I/II/III', 'Power Die', '10 X-fiches'],
    hasSpecialDie: false,
    hasRowBonuses: false,
    hasHeartTrack: false,
    hasXTokens: true,
    hasPassTrack: true,
    hasDiamonds: true,
    hasIntersections: true,
    hasJokerProgression: true,
    startingJokersAvailable: 2,
    totalJokers: 8,
    startingSpecialDice: 0,
    maxSpecialDice: 0,
    xTokenCount: 10,
    passTrackLength: 10,
    diamondTrackLength: 8,
    soloMaxTurns: 38,
  },
  {
    id: 7,
    name: 'Ultimate Challenge',
    nameNl: 'Ultieme Uitdaging',
    ruleset: 'keeropkeer3',
    rulesetLabel: 'CrossQuest 3',
    difficulty: 'expert',
    difficultyLabel: 'Expert',
    description: 'De zwaarste v3-indeling met X-fiches, diamanten, passpoor, kruispunten en Power Die.',
    features: ['Expert raster', 'Power Die', '10 X-fiches race'],
    hasSpecialDie: false,
    hasRowBonuses: false,
    hasHeartTrack: false,
    hasXTokens: true,
    hasPassTrack: true,
    hasDiamonds: true,
    hasIntersections: true,
    hasJokerProgression: true,
    startingJokersAvailable: 2,
    totalJokers: 8,
    startingSpecialDice: 0,
    maxSpecialDice: 0,
    xTokenCount: 10,
    passTrackLength: 10,
    diamondTrackLength: 8,
    soloMaxTurns: 40,
  },
  {
    id: 8,
    name: 'Treasure Hunt',
    nameNl: 'Schattenjacht',
    ruleset: 'treasure',
    rulesetLabel: 'Treasure Hunt',
    difficulty: 'hard',
    difficultyLabel: 'Moeilijk',
    description: 'Basisspel met schatkisten (Brons, Zilver, Goud, Magisch), 2 explosies, 2 bonusjokers en chain reactions (+10/+25/+50)!',
    features: ['Schatkisten (+100 set)', '2 Explosies & 2 Jokers', 'Chain Reactions'],
    hasSpecialDie: false,
    hasRowBonuses: false,
    hasHeartTrack: false,
    hasXTokens: false,
    hasPassTrack: false,
    hasDiamonds: false,
    hasIntersections: false,
    hasJokerProgression: false,
    hasTreasures: true,
    hasExplosions: true,
    hasBonusJokers: true,
    hasChainReactions: true,
    hasRowScores: true,
    startingJokersAvailable: 8,
    totalJokers: 8,
    startingSpecialDice: 0,
    maxSpecialDice: 0,
    xTokenCount: 0,
    passTrackLength: 0,
    diamondTrackLength: 0,
    soloMaxTurns: 32,
  },
  {
    id: 9,
    name: 'Combo & Mystery',
    nameNl: 'Combo & Mysterie',
    ruleset: 'treasure',
    rulesetLabel: 'Treasure Hunt+',
    difficulty: 'expert',
    difficultyLabel: 'Expert',
    description: 'Alles van Level 8 plus Combo Multiplier (×1.2 tot ×3 op bonuspunten) en 4 geheime Mysterie-vakjes (?)!',
    features: ['Combo Multiplier ×3', '4× Mysterie (?)', 'Schatten & Chain Reactions'],
    hasSpecialDie: false,
    hasRowBonuses: false,
    hasHeartTrack: false,
    hasXTokens: false,
    hasPassTrack: false,
    hasDiamonds: false,
    hasIntersections: false,
    hasJokerProgression: false,
    hasTreasures: true,
    hasExplosions: true,
    hasBonusJokers: true,
    hasChainReactions: true,
    hasComboMultiplier: true,
    hasMysteryTiles: true,
    hasRowScores: true,
    startingJokersAvailable: 8,
    totalJokers: 8,
    startingSpecialDice: 0,
    maxSpecialDice: 0,
    xTokenCount: 0,
    passTrackLength: 0,
    diamondTrackLength: 0,
    soloMaxTurns: 34,
  },
];

export function getLevelConfig(levelId: EncoreLevelId): EncoreLevelConfig {
  return ENCORE_LEVELS.find((l) => l.id === levelId) ?? ENCORE_LEVELS[0];
}
