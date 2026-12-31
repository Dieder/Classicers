import type { AchievementDef, AchievementProgressInput } from '../types';

export interface AchievementRule extends AchievementDef {
  check: (progress: AchievementProgressInput) => boolean;
}

export const ACHIEVEMENTS: AchievementRule[] = [
  {
    id: 'first_flight',
    title: 'First Flight',
    description: 'Stay airborne for at least 50 meters without quitting.',
    badgeColor: '#38bdf8',
    check: (p) => p.totalDistance >= 50,
  },
  {
    id: 'corn_addict',
    title: 'Corn Addict',
    description: 'Collect 50 golden corn cobs across your adventures.',
    badgeColor: '#facc15',
    check: (p) => p.totalCorn >= 50,
  },
  {
    id: 'egg_master',
    title: 'Egg Master',
    description: 'Smash 15 obstacles, enemies, or boss weak points with eggs.',
    badgeColor: '#fb923c',
    check: (p) => p.totalEggsHit >= 15,
  },
  {
    id: 'featherless_hero',
    title: 'Featherless Hero',
    description: 'Finish an entire level without losing a single feather (0 hits).',
    badgeColor: '#34d399',
    check: (p) => p.completedLevelWithoutHit,
  },
  {
    id: 'panic_mode',
    title: 'Panic Mode',
    description: 'Fill the Panic Meter to 100% and unleash Super Panic Mode.',
    badgeColor: '#f43f5e',
    check: (p) => p.triggeredPanicMode,
  },
  {
    id: 'rooster_slayer',
    title: 'Rooster Slayer',
    description: 'Defeat the Angry Rooster boss on Level 5.',
    badgeColor: '#ef4444',
    check: (p) => p.defeatedBosses.includes('angry_rooster'),
  },
  {
    id: 'space_chicken',
    title: 'Space Chicken',
    description: 'Launch into the low-gravity Space Chicken Program (Level 9).',
    badgeColor: '#818cf8',
    check: (p) => p.reachedSpace,
  },
  {
    id: 'chicken_legend',
    title: 'Chicken Legend',
    description: 'Defeat Mega Rooster and conquer all 10 levels.',
    badgeColor: '#fbbf24',
    check: (p) => p.completedGame,
  },
];
