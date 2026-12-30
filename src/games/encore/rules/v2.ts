import { ENCORE_ROW_BONUSES, ENCORE_ROW_LABELS } from '../config/levels';
import type { EncoreEvent, EncoreSheet } from '../types';

/**
 * Keer op Keer 2 helper: resolve row completion bonus deterministically.
 * Bonus triggers strictly once per player per row (first-claimer rule across round).
 * Returns whether a free 2×2 Bomb bonus should be queued for the active player.
 */
export function resolveV2RowCompletion(params: {
  sheet: EncoreSheet;
  row: number;
  claimedRowsFirst: boolean[];
  roundRows: Set<number>;
  playerName: string;
  events: EncoreEvent[];
  nextId: () => number;
  maxSpecialDice: number;
}): { triggerBomb: boolean } {
  const { sheet, row, claimedRowsFirst, roundRows, playerName, events, nextId, maxSpecialDice } = params;
  sheet.completedRows[row] = true;

  if (!claimedRowsFirst[row]) {
    sheet.claimedRowBonus[row] = true;
    roundRows.add(row);
    const bonus = ENCORE_ROW_BONUSES[row];
    if (bonus === 'bomb') {
      events.push({
        id: nextId(),
        icon: 'bomb',
        label: `${playerName}: rij ${ENCORE_ROW_LABELS[row]} vol!`,
        detail: '+5 pt + GRATIS BOM (2×2)!',
      });
      return { triggerBomb: true };
    }
    if (bonus === 'heart') {
      sheet.hearts = Math.min(5, sheet.hearts + 1);
      events.push({
        id: nextId(),
        icon: 'heart',
        label: `${playerName}: rij ${ENCORE_ROW_LABELS[row]} vol!`,
        detail: `+5 pt + Hart (${sheet.hearts}/5)!`,
      });
      return { triggerBomb: false };
    }
    sheet.specialUnlocked = Math.min(maxSpecialDice, sheet.specialUnlocked + 1);
    events.push({
      id: nextId(),
      icon: 'specialDie',
      label: `${playerName}: rij ${ENCORE_ROW_LABELS[row]} vol!`,
      detail: '+5 pt + Extra speciale steen!',
    });
    return { triggerBomb: false };
  }

  events.push({
    id: nextId(),
    icon: 'points',
    label: `${playerName}: rij ${ENCORE_ROW_LABELS[row]} vol!`,
    detail: '+5 pt',
  });
  return { triggerBomb: false };
}

export function applyV2HeartSpecial(params: {
  sheet: EncoreSheet;
  playerName: string;
  events: EncoreEvent[];
  nextId: () => number;
}): void {
  const { sheet, playerName, events, nextId } = params;
  sheet.hearts = Math.min(5, sheet.hearts + 1);
  events.push({
    id: nextId(),
    icon: 'heart',
    label: `${playerName}: hart erbij!`,
    detail: `Elke nieuwe kolom geeft +${sheet.hearts} extra pt!`,
  });
}

export function getSpecialDieAvailability(sheet: EncoreSheet): {
  available: number;
  used: number;
  earned: number;
} {
  return {
    available: Math.max(0, sheet.specialUnlocked - sheet.specialUsed),
    used: sheet.specialUsed,
    earned: sheet.specialUnlocked,
  };
}
