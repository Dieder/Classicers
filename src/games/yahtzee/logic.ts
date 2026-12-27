import type { YahtzeeCategory } from '../../types/game';

export interface CategoryMeta {
  id: YahtzeeCategory;
  label: string;
  section: 'upper' | 'lower';
  hint: string;
}

export const YAHTZEE_CATEGORIES: CategoryMeta[] = [
  { id: 'ones', label: 'Ones', section: 'upper', hint: 'Sum of 1s' },
  { id: 'twos', label: 'Twos', section: 'upper', hint: 'Sum of 2s' },
  { id: 'threes', label: 'Threes', section: 'upper', hint: 'Sum of 3s' },
  { id: 'fours', label: 'Fours', section: 'upper', hint: 'Sum of 4s' },
  { id: 'fives', label: 'Fives', section: 'upper', hint: 'Sum of 5s' },
  { id: 'sixes', label: 'Sixes', section: 'upper', hint: 'Sum of 6s' },
  { id: 'threeOfKind', label: 'Three of a Kind', section: 'lower', hint: 'Sum all dice' },
  { id: 'fourOfKind', label: 'Four of a Kind', section: 'lower', hint: 'Sum all dice' },
  { id: 'fullHouse', label: 'Full House', section: 'lower', hint: '25 pts' },
  { id: 'smallStraight', label: 'Small Straight', section: 'lower', hint: '30 pts' },
  { id: 'largeStraight', label: 'Large Straight', section: 'lower', hint: '40 pts' },
  { id: 'yahtzee', label: 'Yahtzee', section: 'lower', hint: '50 pts' },
  { id: 'chance', label: 'Chance', section: 'lower', hint: 'Sum all dice' },
];

export const UPPER_CATEGORIES: YahtzeeCategory[] = [
  'ones',
  'twos',
  'threes',
  'fours',
  'fives',
  'sixes',
];

export const LOWER_CATEGORIES: YahtzeeCategory[] = [
  'threeOfKind',
  'fourOfKind',
  'fullHouse',
  'smallStraight',
  'largeStraight',
  'yahtzee',
  'chance',
];

export function rollDiceArray(current: number[], held: boolean[]): number[] {
  return current.map((val, idx) => (held[idx] ? val : Math.floor(Math.random() * 6) + 1));
}

function getCounts(dice: number[]): number[] {
  const counts = [0, 0, 0, 0, 0, 0, 0];
  for (const d of dice) {
    if (d >= 1 && d <= 6) counts[d]++;
  }
  return counts;
}

export function isYahtzeeRoll(dice: number[]): boolean {
  const counts = getCounts(dice);
  return counts.some((c) => c === 5);
}

export function scoreCategory(category: YahtzeeCategory, dice: number[]): number {
  const counts = getCounts(dice);
  const sum = dice.reduce((a, b) => a + b, 0);
  const maxCount = Math.max(...counts);
  const nonZeroCounts = counts.slice(1).filter((c) => c > 0);
  const uniqueStr = Array.from(new Set(dice))
    .sort((a, b) => a - b)
    .join('');

  switch (category) {
    case 'ones':
      return counts[1] * 1;
    case 'twos':
      return counts[2] * 2;
    case 'threes':
      return counts[3] * 3;
    case 'fours':
      return counts[4] * 4;
    case 'fives':
      return counts[5] * 5;
    case 'sixes':
      return counts[6] * 6;
    case 'threeOfKind':
      return maxCount >= 3 ? sum : 0;
    case 'fourOfKind':
      return maxCount >= 4 ? sum : 0;
    case 'fullHouse':
      return nonZeroCounts.length === 2 && nonZeroCounts.includes(3) && nonZeroCounts.includes(2)
        ? 25
        : 0;
    case 'smallStraight':
      return uniqueStr.includes('1234') || uniqueStr.includes('2345') || uniqueStr.includes('3456')
        ? 30
        : 0;
    case 'largeStraight':
      return uniqueStr === '12345' || uniqueStr === '23456' ? 40 : 0;
    case 'yahtzee':
      return maxCount === 5 ? 50 : 0;
    case 'chance':
      return sum;
  }
}

export function computeTotals(
  scores: Partial<Record<YahtzeeCategory, number>>,
  yahtzeeBonus: number,
): { upperSum: number; upperBonus: number; lowerSum: number; grandTotal: number; filled: number } {
  let upperSum = 0;
  let lowerSum = 0;
  let filled = 0;

  for (const cat of UPPER_CATEGORIES) {
    if (scores[cat] !== undefined) {
      upperSum += scores[cat]!;
      filled++;
    }
  }
  const upperBonus = upperSum >= 63 ? 35 : 0;

  for (const cat of LOWER_CATEGORIES) {
    if (scores[cat] !== undefined) {
      lowerSum += scores[cat]!;
      filled++;
    }
  }
  return {
    upperSum,
    upperBonus,
    lowerSum,
    grandTotal: upperSum + upperBonus + lowerSum + yahtzeeBonus,
    filled,
  };
}

/**
 * Smart heuristic AI hold selector for Yahtzee.
 */
export function chooseAiHolds(
  dice: number[],
  openCategories: YahtzeeCategory[],
): boolean[] {
  const counts = getCounts(dice);
  // Check for Yahtzee or Large Straight
  if (isYahtzeeRoll(dice) && openCategories.includes('yahtzee')) {
    return [true, true, true, true, true];
  }
  if (scoreCategory('largeStraight', dice) === 40 && openCategories.includes('largeStraight')) {
    return [true, true, true, true, true];
  }
  if (scoreCategory('fullHouse', dice) === 25 && openCategories.includes('fullHouse')) {
    return [true, true, true, true, true];
  }

  // Keep most frequent face if count >= 2
  let bestFace = 0;
  let bestCount = 0;
  for (let face = 6; face >= 1; face--) {
    if (counts[face] > bestCount) {
      bestCount = counts[face];
      bestFace = face;
    }
  }

  if (bestCount >= 2) {
    return dice.map((d) => d === bestFace);
  }

  // Look for a 4-long straight run if straights are open
  if (openCategories.includes('smallStraight') || openCategories.includes('largeStraight')) {
    const runs = [
      [1, 2, 3, 4],
      [2, 3, 4, 5],
      [3, 4, 5, 6],
    ];
    for (const run of runs) {
      const present = run.filter((v) => counts[v] > 0);
      if (present.length >= 3) {
        const used = new Set<number>();
        return dice.map((d) => {
          if (present.includes(d) && !used.has(d)) {
            used.add(d);
            return true;
          }
          return false;
        });
      }
    }
  }

  // Otherwise hold 5s and 6s
  return dice.map((d) => d >= 5);
}

export function chooseAiCategory(
  dice: number[],
  openCategories: YahtzeeCategory[],
): YahtzeeCategory {
  let bestCat = openCategories[0];
  let bestWeight = -Infinity;

  for (const cat of openCategories) {
    const pts = scoreCategory(cat, dice);
    let weight = pts;

    if (cat === 'yahtzee' && pts === 50) weight += 100;
    if (cat === 'largeStraight' && pts === 40) weight += 25;
    if (cat === 'smallStraight' && pts === 30) weight += 18;
    if (cat === 'fullHouse' && pts === 25) weight += 16;

    // Avoid wasting high-value categories on 0 if better dumps exist
    if (pts === 0) {
      if (cat === 'ones') weight = -1;
      else if (cat === 'twos') weight = -2;
      else if (cat === 'yahtzee') weight = -3;
      else if (cat === 'fourOfKind') weight = -6;
      else if (cat === 'largeStraight') weight = -8;
      else weight = -12;
    }

    // Prefer upper section bonus pacing slightly
    if (UPPER_CATEGORIES.includes(cat)) {
      const face = UPPER_CATEGORIES.indexOf(cat) + 1;
      if (pts >= face * 3) weight += 8;
    }

    // Save chance slightly if better score exists
    if (cat === 'chance' && pts < 20) weight -= 6;

    if (weight > bestWeight) {
      bestWeight = weight;
      bestCat = cat;
    }
  }
  return bestCat;
}
