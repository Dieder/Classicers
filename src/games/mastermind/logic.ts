import type { MastermindGuess, PegColor } from '../../types/game';

export interface PegMeta {
  id: PegColor;
  label: string;
  hex: string;
  border: string;
  text: string;
  glyph: string; // Accessible non-hue identifier
}

export const PEG_COLORS: PegMeta[] = [
  { id: 'ruby', label: 'Ruby', hex: '#B92B37', border: '#7F1D26', text: '#FFFFFF', glyph: '●' },
  { id: 'sapphire', label: 'Sapphire', hex: '#1F5696', border: '#143A66', text: '#FFFFFF', glyph: '◆' },
  { id: 'amber', label: 'Amber', hex: '#D99B26', border: '#9A6C14', text: '#1F1A11', glyph: '▲' },
  { id: 'jade', label: 'Jade', hex: '#1F7A52', border: '#145236', text: '#FFFFFF', glyph: '■' },
  { id: 'ivory', label: 'Ivory', hex: '#F3EEE1', border: '#B9AE96', text: '#1F1D1A', glyph: '○' },
  { id: 'plum', label: 'Plum', hex: '#6B3468', border: '#462144', text: '#FFFFFF', glyph: '✦' },
];

export const PEG_MAP: Record<PegColor, PegMeta> = PEG_COLORS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<PegColor, PegMeta>,
);

export const CODE_LENGTH = 4;
export const MAX_TURNS = 10;

export function generateRandomSecret(): PegColor[] {
  const bytes = new Uint8Array(CODE_LENGTH);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => PEG_COLORS[b % PEG_COLORS.length].id);
}

export function evaluateGuess(
  secret: PegColor[],
  guess: PegColor[],
): { exact: number; partial: number } {
  let exact = 0;
  const secretRemainder: Record<string, number> = {};
  const guessRemainder: Record<string, number> = {};

  for (let i = 0; i < CODE_LENGTH; i++) {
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

function getAllCodes(): PegColor[][] {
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
 * Picks a consistent candidate guess for the AI codebreaker based on scored history.
 */
export function chooseMastermindAiGuess(history: MastermindGuess[]): PegColor[] {
  const scored = history.filter((g) => g.scored);
  if (scored.length === 0) {
    // Classic strong opener: AABB
    return ['ruby', 'ruby', 'sapphire', 'sapphire'];
  }

  const all = getAllCodes();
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
