import { ENCORE_COLORS, POWER_DIE_FACES } from '../config/levels';
import type {
  EncoreColorDie,
  EncoreColorDieFace,
  EncoreNumberDie,
  EncorePassCombo,
  EncoreSpecialFace,
  MysteryRewardType,
  PowerDieFace,
} from '../types';

export function nextRand(rng: number): [number, number] {
  let t = (rng + 0x6d2b79f5) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, (rng + 0x6d2b79f5) >>> 0];
}

export const COLOR_FACES: EncoreColorDieFace[] = ['green', 'yellow', 'blue', 'pink', 'orange', 'joker'];
export const NUMBER_FACES: number[] = [1, 2, 3, 4, 5, 0];
export const SPECIAL_FACES: EncoreSpecialFace[] = ['bomb', 'heart', 'stars', 'threeInRow', 'colorBlock'];
export const MYSTERY_REWARDS: MysteryRewardType[] = ['joker', 'points5', 'points10', 'extraCross'];

export function rollColorAndNumberDice(params: {
  rngState: number;
  dieCount: number;
  includeSpecialDie: boolean;
}): {
  rngState: number;
  colorDice: EncoreColorDie[];
  numberDice: EncoreNumberDie[];
  specialDie: EncoreSpecialFace;
  powerDie: PowerDieFace;
} {
  let rng = params.rngState;
  const colorDice: EncoreColorDie[] = [];
  for (let i = 0; i < params.dieCount; i++) {
    const [r, nr] = nextRand(rng);
    rng = nr;
    colorDice.push({
      id: i,
      face: COLOR_FACES[Math.floor(r * COLOR_FACES.length)],
      usedByActive: false,
    });
  }
  const numberDice: EncoreNumberDie[] = [];
  for (let i = 0; i < params.dieCount; i++) {
    const [r, nr] = nextRand(rng);
    rng = nr;
    numberDice.push({
      id: i,
      value: NUMBER_FACES[Math.floor(r * NUMBER_FACES.length)],
      usedByActive: false,
    });
  }
  let specialDie: EncoreSpecialFace = 'bomb';
  if (params.includeSpecialDie) {
    const [sr, nr] = nextRand(rng);
    rng = nr;
    specialDie = SPECIAL_FACES[Math.floor(sr * SPECIAL_FACES.length)];
  }
  const [pr, nrPower] = nextRand(rng);
  rng = nrPower;
  const powerDie: PowerDieFace = POWER_DIE_FACES[Math.floor(pr * POWER_DIE_FACES.length)];

  return { rngState: rng, colorDice, numberDice, specialDie, powerDie };
}

export function rollMysteryReward(rngState: number): { rngState: number; reward: MysteryRewardType } {
  const [r, nr] = nextRand(rngState);
  return {
    rngState: nr,
    reward: MYSTERY_REWARDS[Math.floor(r * MYSTERY_REWARDS.length)],
  };
}

/** Pre-game pass track combo for Keer op Keer 3 (non-joker colour + non-joker number). */
export function rollPassCombo(rngState: number): { rngState: number; combo: EncorePassCombo } {
  let rng = rngState;
  const [rc, nr1] = nextRand(rng);
  rng = nr1;
  const [rn, nr2] = nextRand(rng);
  rng = nr2;
  return {
    rngState: rng,
    combo: {
      color: ENCORE_COLORS[Math.floor(rc * ENCORE_COLORS.length)],
      number: 1 + Math.floor(rn * 5),
    },
  };
}
