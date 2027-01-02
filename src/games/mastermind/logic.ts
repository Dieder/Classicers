import type { MastermindGuess, PegColor } from '../../types/game';

export interface PegMeta {
  id: PegColor;
  label: string;
  hex: string;
  border: string;
  text: string;
  glyph: string; // Accessible non-hue identifier
}

/**
 * First 6 colors are the classic set (used by online 4×6 rooms and Easy/Normal).
 * Colors 7–9 unlock progressively for Hard (7), Expert (8), and Master (9).
 */
export const ALL_PEG_COLORS: PegMeta[] = [
  { id: 'ruby', label: 'Ruby', hex: '#B92B37', border: '#7F1D26', text: '#FFFFFF', glyph: '●' },
  { id: 'sapphire', label: 'Sapphire', hex: '#1F5696', border: '#143A66', text: '#FFFFFF', glyph: '◆' },
  { id: 'amber', label: 'Amber', hex: '#D99B26', border: '#9A6C14', text: '#1F1A11', glyph: '▲' },
  { id: 'jade', label: 'Jade', hex: '#1F7A52', border: '#145236', text: '#FFFFFF', glyph: '■' },
  { id: 'ivory', label: 'Ivory', hex: '#F3EEE1', border: '#B9AE96', text: '#1F1D1A', glyph: '○' },
  { id: 'plum', label: 'Plum', hex: '#6B3468', border: '#462144', text: '#FFFFFF', glyph: '✦' },
  { id: 'coral', label: 'Coral', hex: '#E06D3B', border: '#9E441F', text: '#FFFFFF', glyph: '★' },
  { id: 'teal', label: 'Teal', hex: '#1D9AA6', border: '#11656E', text: '#FFFFFF', glyph: '❖' },
  { id: 'slate', label: 'Slate', hex: '#6D7B8E', border: '#424D5C', text: '#FFFFFF', glyph: '✚' },
];

/** Classic 6-color palette retained for online rooms and backward compatibility. */
export const PEG_COLORS: PegMeta[] = ALL_PEG_COLORS.slice(0, 6);

export const PEG_MAP: Record<PegColor, PegMeta> = ALL_PEG_COLORS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<PegColor, PegMeta>,
);

export const CODE_LENGTH = 4;
export const MAX_TURNS = 10;

function secureRandomInt(maxExclusive: number): number {
  if (maxExclusive <= 1) return 0;
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return arr[0] % maxExclusive;
  }
  return Math.floor(Math.random() * maxExclusive);
}

export function getAvailablePegColors(count: number): PegMeta[] {
  const clamped = Math.min(ALL_PEG_COLORS.length, Math.max(1, count));
  return ALL_PEG_COLORS.slice(0, clamped);
}

export function generateRandomSecret(
  codeLength: number = CODE_LENGTH,
  colorCount: number = PEG_COLORS.length,
  allowDuplicates: boolean = true,
): PegColor[] {
  const pool = getAvailablePegColors(colorCount).map((p) => p.id);
  if (!allowDuplicates) {
    if (codeLength > pool.length) {
      throw new Error(`Cannot generate unique code of length ${codeLength} from ${pool.length} colors`);
    }
    const shuffled = [...pool];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = secureRandomInt(i + 1);
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled.slice(0, codeLength);
  }
  return Array.from({ length: codeLength }, () => pool[secureRandomInt(pool.length)]);
}

export function evaluateGuess(
  secret: PegColor[],
  guess: PegColor[],
): { exact: number; partial: number } {
  const len = Math.min(secret.length, guess.length);
  let exact = 0;
  const secretRemainder: Record<string, number> = {};
  const guessRemainder: Record<string, number> = {};

  for (let i = 0; i < len; i++) {
    if (guess[i] === secret[i]) {
      exact++;
    } else {
      secretRemainder[secret[i]] = (secretRemainder[secret[i]] ?? 0) + 1;
      guessRemainder[guess[i]] = (guessRemainder[guess[i]] ?? 0) + 1;
    }
  }

  let partial = 0;
  for (const color of Object.keys(guessRemainder)) {
    partial += Math.min(guessRemainder[color], secretRemainder[color] ?? 0);
  }
  return { exact, partial };
}

function getAllClassicCodes(): PegColor[][] {
  const ids = PEG_COLORS.map((p) => p.id);
  const out: PegColor[][] = [];
  for (const a of ids) {
    for (const b of ids) {
      for (const c of ids) {
        for (const d of ids) {
          out.push([a, b, c, d]);
        }
      }
    }
  }
  return out;
}

/**
 * Picks a consistent candidate guess for the classic 4×6 AI codebreaker.
 */
export function chooseMastermindAiGuess(history: MastermindGuess[]): PegColor[] {
  const scored = history.filter((g) => g.scored);
  if (scored.length === 0) {
    return ['ruby', 'ruby', 'sapphire', 'sapphire'];
  }

  const all = getAllClassicCodes();
  const candidates = all.filter((code) =>
    scored.every((h) => {
      const res = evaluateGuess(code, h.pegs);
      return res.exact === h.exact && res.partial === h.partial;
    }),
  );

  if (candidates.length === 0) {
    return generateRandomSecret();
  }
  return candidates[Math.floor(Math.random() * candidates.length)];
}
