import {
  getActiveDice,
  getFreeBonusTargets,
  getSilverExtraTargets,
  getTrayDice,
  getValidTargetsForDie,
} from './engine';
import {
  CLEVER_COLOR_LABELS,
  type CleverArea,
  type CleverColor,
  type CleverState,
  type CleverTarget,
  type HintLevel,
} from './types';

export interface HintSuggestion {
  level: 1 | 2 | 3 | 4;
  dieId: number | null;
  dieColor: CleverColor | null;
  dieValue: number | null;
  areas: CleverArea[];
  target: CleverTarget | null;
  title: string;
  detail: string;
}

export function computeHintSuggestion(
  state: CleverState,
  hintLevel: HintLevel,
  idleSeconds: number,
): HintSuggestion | null {
  if (hintLevel === 'off') return null;

  let stage: 1 | 2 | 3 | 4 = 1;
  if (hintLevel === 'subtle') stage = 1;
  else if (hintLevel === 'normal') stage = 2;
  else if (hintLevel === 'detailed') stage = 4;
  else {
    if (idleSeconds >= 30) stage = 4;
    else if (idleSeconds >= 20) stage = 3;
    else if (idleSeconds >= 15) stage = 2;
    else if (idleSeconds >= 10) stage = 1;
    else return null;
  }

  if (state.phase === 'readyToRoll') {
    return {
      level: stage,
      dieId: null,
      dieColor: null,
      dieValue: null,
      areas: [],
      target: null,
      title: 'Gooi de dobbelbeker',
      detail: `Nog ${state.rollsLeft} ${state.rollsLeft === 1 ? 'worp' : 'worpen'} over deze beurt.`,
    };
  }

  if (state.phase === 'silverExtras' && state.pendingSilverMarks.length > 0) {
    const m = state.pendingSilverMarks[0];
    const ts = getSilverExtraTargets(state);
    return {
      level: stage,
      dieId: null,
      dieColor: null,
      dieValue: m.value,
      areas: ['silver'],
      target: ts[0] ?? null,
      title: `Zilver extra: ${m.label}`,
      detail: m.allowedColor
        ? `Streep ${m.value} af in de rij ${CLEVER_COLOR_LABELS[m.allowedColor]}.`
        : `Streep ${m.value} af in een kleurrij naar keuze.`,
    };
  }

  if (state.phase === 'returnDie') {
    return {
      level: stage,
      dieId: null,
      dieColor: null,
      dieValue: null,
      areas: [],
      target: null,
      title: 'Terughalen actief',
      detail: 'Klik een dobbelsteen op het zilveren dienblad om terug te pakken.',
    };
  }

  if (state.phase === 'freeBonus' && state.bonusQueue.length > 0) {
    const fts = getFreeBonusTargets(state);
    if (fts.length === 0) return null;
    const best = [...fts].sort((a, b) => b.scoreGain - a.scoreGain)[0];
    return {
      level: stage,
      dieId: null,
      dieColor: null,
      dieValue: best.value,
      areas: [best.area],
      target: best,
      title: `Bonus: ${state.bonusQueue[0].effect.label}`,
      detail: `Klik direct een oplichtend vakje (${best.label}).`,
    };
  }

  if (state.phase !== 'selectDie' && state.phase !== 'passiveOffer' && state.phase !== 'extraDie') {
    return null;
  }

  const pIdx =
    state.phase === 'passiveOffer' && state.passivePlayerIndex !== null
      ? state.passivePlayerIndex
      : state.activePlayerIndex;
  const sheet = state.players[pIdx].sheet;
  const pool =
    state.phase === 'passiveOffer'
      ? getTrayDice(state)
      : state.phase === 'extraDie'
        ? state.dice.filter((d) => !state.extraUsedDiceIdsThisRound.includes(d.id))
        : getActiveDice(state);

  let bestScore = -9999;
  let bestDie = pool[0] ?? null;
  let bestTarget: CleverTarget | null = null;
  let bestAreas: CleverArea[] = [];

  for (const die of pool) {
    const ts = getValidTargetsForDie(sheet, die, state.dice);
    if (ts.length === 0) continue;
    const areaList = Array.from(new Set(ts.map((t) => t.area)));
    for (const t of ts) {
      const lower =
        state.phase === 'selectDie'
          ? pool.filter((d) => d.id !== die.id && d.value < die.value).length
          : 0;
      const silverBoost = t.area === 'silver' ? lower * 3.5 : -lower * 1.4;
      const yellowCircle = t.area === 'yellow' && t.scoreGain === 0 ? 4 : 0;
      const score = t.scoreGain * 2 + silverBoost + yellowCircle;
      if (score > bestScore) {
        bestScore = score;
        bestDie = die;
        bestTarget = t;
        bestAreas = areaList;
      }
    }
  }

  if (!bestDie || !bestTarget) {
    return {
      level: stage,
      dieId: null,
      dieColor: null,
      dieValue: null,
      areas: [],
      target: null,
      title: 'Geen directe zet',
      detail: 'Gebruik Opnieuw gooien of rond je beurt af.',
    };
  }

  const lbl = `${CLEVER_COLOR_LABELS[bestDie.color]} ${bestDie.value}`;
  if (stage === 1) {
    return {
      level: 1,
      dieId: bestDie.id,
      dieColor: bestDie.color,
      dieValue: bestDie.value,
      areas: [],
      target: null,
      title: `Tip: kijk naar ${lbl}`,
      detail: 'Deze dobbelsteen biedt nu een sterke zet.',
    };
  }
  const lower =
    state.phase === 'selectDie'
      ? pool.filter((d) => d.id !== bestDie!.id && d.value < bestDie!.value).length
      : 0;

  return {
    level: stage,
    dieId: bestDie.id,
    dieColor: bestDie.color,
    dieValue: bestDie.value,
    areas: bestAreas,
    target: bestTarget,
    title: `${lbl} → ${bestTarget.label}`,
    detail:
      bestTarget.area === 'silver' && lower > 0
        ? `Topzet! ${lower} lagere ${lower === 1 ? 'steen mag' : 'stenen mogen'} ook afgestreept worden in Zilver.`
        : lower > 0
          ? `Let op: ${lower} lagere ${lower === 1 ? 'steen gaat' : 'stenen gaan'} naar het zilveren dienblad.`
          : 'Sterke zet: geen stenen gaan verloren!',
  };
}
