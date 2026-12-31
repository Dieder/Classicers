import { ACHIEVEMENTS } from '../data/achievements';
import type { AchievementDef, AchievementProgressInput } from '../types';

export function evaluateNewAchievements(
  unlockedIds: string[],
  progress: AchievementProgressInput,
): AchievementDef[] {
  const already = new Set(unlockedIds);
  const newlyUnlocked: AchievementDef[] = [];

  for (const rule of ACHIEVEMENTS) {
    if (!already.has(rule.id) && rule.check(progress)) {
      newlyUnlocked.push({
        id: rule.id,
        title: rule.title,
        description: rule.description,
        badgeColor: rule.badgeColor,
      });
    }
  }

  return newlyUnlocked;
}
