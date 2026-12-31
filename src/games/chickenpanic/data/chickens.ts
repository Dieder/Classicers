import type { ChickenSkinConfig, ChickenSkinId, GameStats } from '../types';

export const CHICKEN_SKINS: ChickenSkinConfig[] = [
  {
    id: 'classic',
    name: 'Classic Clucky',
    tagline: 'Pure countryside panic energy.',
    abilityLabel: 'Balanced flight',
    bodyColor: 0xfff8eb,
    wingColor: 0xf5ecd6,
    combColor: 0xe11d48,
    beakColor: 0xf97316,
    feetColor: 0xf59e0b,
    accentColor: 0xef4444,
    unlockRequirement: 'Unlocked from the start',
    unlockStat: { type: 'default', value: 0 },
    perk: {},
  },
  {
    id: 'ninja',
    name: 'Ninja Chicken',
    tagline: 'Silent wings. Loud bawks.',
    abilityLabel: '35% faster steering + 2 egg ammo',
    bodyColor: 0x27272a,
    wingColor: 0x18181b,
    combColor: 0xdc2626,
    beakColor: 0xf59e0b,
    feetColor: 0xd97706,
    accentColor: 0xef4444,
    unlockRequirement: 'Hit 5 targets with eggs',
    unlockStat: { type: 'eggs', value: 5 },
    perk: { extraEggAmmo: 2, steerMult: 1.35 },
  },
  {
    id: 'disco',
    name: 'Disco Chicken',
    tagline: 'Boogies right through hay bales.',
    abilityLabel: '+20% combo score & longer streaks',
    bodyColor: 0xfef08a,
    wingColor: 0xf472b6,
    combColor: 0xa855f7,
    beakColor: 0xf97316,
    feetColor: 0x38bdf8,
    accentColor: 0xc084fc,
    unlockRequirement: 'Collect 25 golden corn',
    unlockStat: { type: 'corn', value: 25 },
    perk: { scoreMult: 1.2, comboTimerBonus: 1.4 },
  },
  {
    id: 'pirate',
    name: 'Pirate Chicken',
    tagline: 'Yarr! Plundering corn with cannon eggs.',
    abilityLabel: 'Explosive eggs + 25% faster Panic',
    bodyColor: 0xf5e6cc,
    wingColor: 0xb45309,
    combColor: 0xbe123c,
    beakColor: 0xea580c,
    feetColor: 0x78350f,
    accentColor: 0xfbbf24,
    unlockRequirement: 'Reach Level 4',
    unlockStat: { type: 'level', value: 4 },
    perk: { panicGainMult: 1.25, defaultEggKind: 'explosive' },
  },
  {
    id: 'robot',
    name: 'Robot Chicken',
    tagline: 'Upgraded chrome feathers, extra armor.',
    abilityLabel: '+1 hit protection & slower Turbo drain',
    bodyColor: 0x94a3b8,
    wingColor: 0x64748b,
    combColor: 0x06b6d4,
    beakColor: 0xfacc15,
    feetColor: 0x475569,
    accentColor: 0x22d3ee,
    unlockRequirement: 'Defeat the Angry Rooster (Level 5)',
    unlockStat: { type: 'boss', value: 1 },
    perk: { turboDrainMult: 0.72, startingLivesBonus: 1 },
  },
  {
    id: 'super',
    name: 'Super Chicken',
    tagline: 'Faster than a speeding tractor!',
    abilityLabel: '+15% stronger flap lift & golden eggs',
    bodyColor: 0xfef3c7,
    wingColor: 0x2563eb,
    combColor: 0xdc2626,
    beakColor: 0xf59e0b,
    feetColor: 0xdc2626,
    accentColor: 0x2563eb,
    unlockRequirement: 'Trigger Super Panic Mode once',
    unlockStat: { type: 'panic', value: 1 },
    perk: { flapBoost: 1.15, defaultEggKind: 'golden' },
  },
  {
    id: 'grandpa',
    name: 'Grandpa Chicken',
    tagline: 'Back in my day, fences were uphill!',
    abilityLabel: 'Slower falling & +1 starting life',
    bodyColor: 0xe5e7eb,
    wingColor: 0xd1d5db,
    combColor: 0xf87171,
    beakColor: 0xfb923c,
    feetColor: 0xd97706,
    accentColor: 0x92400e,
    unlockRequirement: 'Score 10,000+ in a single run',
    unlockStat: { type: 'score', value: 10000 },
    perk: { startingLivesBonus: 1, gravityMult: 0.84 },
  },
];

export function getChickenSkin(id: ChickenSkinId): ChickenSkinConfig {
  return CHICKEN_SKINS.find((s) => s.id === id) ?? CHICKEN_SKINS[0];
}

export function isSkinUnlocked(skin: ChickenSkinConfig, stats: GameStats): boolean {
  if (!skin.unlockStat || skin.unlockStat.type === 'default') return true;
  switch (skin.unlockStat.type) {
    case 'score':
      return stats.highScore >= skin.unlockStat.value;
    case 'corn':
      return stats.totalCorn >= skin.unlockStat.value;
    case 'eggs':
      return stats.totalEggsHit >= skin.unlockStat.value;
    case 'level':
      return stats.bestLevel >= skin.unlockStat.value;
    case 'boss':
      return stats.defeatedBosses.length >= skin.unlockStat.value;
    case 'panic':
      return stats.triggeredPanicMode;
  }
}
