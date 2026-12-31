import type { FingerId, LocalizedText } from '../types';

export interface FingerMeta {
  id: FingerId;
  hand: 'left' | 'right' | 'both';
  colorHex: string;
  bgClass: string;
  borderClass: string;
  textClass: string;
  label: LocalizedText;
}

// Exact fixed finger colors specified by the TypeQuest design
export const FINGER_META: Record<FingerId, FingerMeta> = {
  leftPinky: {
    id: 'leftPinky',
    hand: 'left',
    colorHex: '#A855F7',
    bgClass: 'bg-purple-500/25',
    borderClass: 'border-purple-400',
    textClass: 'text-purple-200',
    label: { nl: 'Linkerpink', en: 'Left pinky' },
  },
  leftRing: {
    id: 'leftRing',
    hand: 'left',
    colorHex: '#3B82F6',
    bgClass: 'bg-blue-500/25',
    borderClass: 'border-blue-400',
    textClass: 'text-blue-200',
    label: { nl: 'Linkerringvinger', en: 'Left ring' },
  },
  leftMiddle: {
    id: 'leftMiddle',
    hand: 'left',
    colorHex: '#10B981',
    bgClass: 'bg-emerald-500/25',
    borderClass: 'border-emerald-400',
    textClass: 'text-emerald-200',
    label: { nl: 'Linkermiddelvinger', en: 'Left middle' },
  },
  leftIndex: {
    id: 'leftIndex',
    hand: 'left',
    colorHex: '#EAB308',
    bgClass: 'bg-yellow-500/25',
    borderClass: 'border-yellow-400',
    textClass: 'text-yellow-100',
    label: { nl: 'Linkerwijsvinger', en: 'Left index' },
  },
  rightIndex: {
    id: 'rightIndex',
    hand: 'right',
    colorHex: '#F97316',
    bgClass: 'bg-orange-500/25',
    borderClass: 'border-orange-400',
    textClass: 'text-orange-100',
    label: { nl: 'Rechterwijsvinger', en: 'Right index' },
  },
  rightMiddle: {
    id: 'rightMiddle',
    hand: 'right',
    colorHex: '#10B981',
    bgClass: 'bg-emerald-500/25',
    borderClass: 'border-emerald-400',
    textClass: 'text-emerald-200',
    label: { nl: 'Rechtermiddelvinger', en: 'Right middle' },
  },
  rightRing: {
    id: 'rightRing',
    hand: 'right',
    colorHex: '#3B82F6',
    bgClass: 'bg-blue-500/25',
    borderClass: 'border-blue-400',
    textClass: 'text-blue-200',
    label: { nl: 'Rechterringvinger', en: 'Right ring' },
  },
  rightPinky: {
    id: 'rightPinky',
    hand: 'right',
    colorHex: '#A855F7',
    bgClass: 'bg-purple-500/25',
    borderClass: 'border-purple-400',
    textClass: 'text-purple-200',
    label: { nl: 'Rechterpink', en: 'Right pinky' },
  },
  thumb: {
    id: 'thumb',
    hand: 'both',
    colorHex: '#64748B',
    bgClass: 'bg-slate-500/25',
    borderClass: 'border-slate-400',
    textClass: 'text-slate-200',
    label: { nl: 'Duimen', en: 'Thumbs' },
  },
};

export interface KeyDef {
  id: string;
  label: string;
  shiftLabel?: string;
  finger: FingerId;
  width?: number; // flex weight
  homeRowBump?: boolean;
  isSpecial?: 'shift-left' | 'shift-right' | 'space' | 'backspace' | 'tab' | 'caps' | 'enter';
}

export const KEYBOARD_ROWS: KeyDef[][] = [
  [
    { id: '`', label: '`', shiftLabel: '~', finger: 'leftPinky' },
    { id: '1', label: '1', shiftLabel: '!', finger: 'leftPinky' },
    { id: '2', label: '2', shiftLabel: '@', finger: 'leftRing' },
    { id: '3', label: '3', shiftLabel: '#', finger: 'leftMiddle' },
    { id: '4', label: '4', shiftLabel: '$', finger: 'leftIndex' },
    { id: '5', label: '5', shiftLabel: '%', finger: 'leftIndex' },
    { id: '6', label: '6', shiftLabel: '^', finger: 'rightIndex' },
    { id: '7', label: '7', shiftLabel: '&', finger: 'rightIndex' },
    { id: '8', label: '8', shiftLabel: '*', finger: 'rightMiddle' },
    { id: '9', label: '9', shiftLabel: '(', finger: 'rightRing' },
    { id: '0', label: '0', shiftLabel: ')', finger: 'rightPinky' },
    { id: '-', label: '-', shiftLabel: '_', finger: 'rightPinky' },
    { id: '=', label: '=', shiftLabel: '+', finger: 'rightPinky' },
    { id: 'Backspace', label: '⌫', finger: 'rightPinky', width: 1.7, isSpecial: 'backspace' },
  ],
  [
    { id: 'Tab', label: 'Tab', finger: 'leftPinky', width: 1.4, isSpecial: 'tab' },
    { id: 'q', label: 'Q', finger: 'leftPinky' },
    { id: 'w', label: 'W', finger: 'leftRing' },
    { id: 'e', label: 'E', finger: 'leftMiddle' },
    { id: 'r', label: 'R', finger: 'leftIndex' },
    { id: 't', label: 'T', finger: 'leftIndex' },
    { id: 'y', label: 'Y', finger: 'rightIndex' },
    { id: 'u', label: 'U', finger: 'rightIndex' },
    { id: 'i', label: 'I', finger: 'rightMiddle' },
    { id: 'o', label: 'O', finger: 'rightRing' },
    { id: 'p', label: 'P', finger: 'rightPinky' },
    { id: '[', label: '[', shiftLabel: '{', finger: 'rightPinky' },
    { id: ']', label: ']', shiftLabel: '}', finger: 'rightPinky' },
    { id: '\\', label: '\\', shiftLabel: '|', finger: 'rightPinky', width: 1.3 },
  ],
  [
    { id: 'Caps', label: 'Caps', finger: 'leftPinky', width: 1.7, isSpecial: 'caps' },
    { id: 'a', label: 'A', finger: 'leftPinky' },
    { id: 's', label: 'S', finger: 'leftRing' },
    { id: 'd', label: 'D', finger: 'leftMiddle' },
    { id: 'f', label: 'F', finger: 'leftIndex', homeRowBump: true },
    { id: 'g', label: 'G', finger: 'leftIndex' },
    { id: 'h', label: 'H', finger: 'rightIndex' },
    { id: 'j', label: 'J', finger: 'rightIndex', homeRowBump: true },
    { id: 'k', label: 'K', finger: 'rightMiddle' },
    { id: 'l', label: 'L', finger: 'rightRing' },
    { id: ';', label: ';', shiftLabel: ':', finger: 'rightPinky' },
    { id: "'", label: "'", shiftLabel: '"', finger: 'rightPinky' },
    { id: 'Enter', label: 'Enter', finger: 'rightPinky', width: 2.0, isSpecial: 'enter' },
  ],
  [
    { id: 'ShiftLeft', label: 'Shift', finger: 'leftPinky', width: 2.2, isSpecial: 'shift-left' },
    { id: 'z', label: 'Z', finger: 'leftPinky' },
    { id: 'x', label: 'X', finger: 'leftRing' },
    { id: 'c', label: 'C', finger: 'leftMiddle' },
    { id: 'v', label: 'V', finger: 'leftIndex' },
    { id: 'b', label: 'B', finger: 'leftIndex' },
    { id: 'n', label: 'N', finger: 'rightIndex' },
    { id: 'm', label: 'M', finger: 'rightIndex' },
    { id: ',', label: ',', shiftLabel: '<', finger: 'rightMiddle' },
    { id: '.', label: '.', shiftLabel: '>', finger: 'rightRing' },
    { id: '/', label: '/', shiftLabel: '?', finger: 'rightPinky' },
    { id: 'ShiftRight', label: 'Shift', finger: 'rightPinky', width: 2.4, isSpecial: 'shift-right' },
  ],
  [
    { id: ' ', label: 'Space', finger: 'thumb', width: 7.5, isSpecial: 'space' },
  ],
];

const SHIFT_CHAR_MAP: Record<string, string> = {
  '~': '`',
  '!': '1',
  '@': '2',
  '#': '3',
  '$': '4',
  '%': '5',
  '^': '6',
  '&': '7',
  '*': '8',
  '(': '9',
  ')': '0',
  '_': '-',
  '+': '=',
  '{': '[',
  '}': ']',
  '|': '\\',
  ':': ';',
  '"': "'",
  '<': ',',
  '>': '.',
  '?': '/',
};

const KEY_LOOKUP = new Map<string, KeyDef>();
for (const row of KEYBOARD_ROWS) {
  for (const key of row) {
    KEY_LOOKUP.set(key.id, key);
  }
}

export interface TargetKeyInfo {
  keyDef: KeyDef;
  needsShift: boolean;
  shiftSide: 'ShiftLeft' | 'ShiftRight' | null;
}

export function resolveTargetKey(char: string | undefined): TargetKeyInfo | null {
  if (!char) return null;
  if (char === ' ') {
    const spaceKey = KEY_LOOKUP.get(' ')!;
    return { keyDef: spaceKey, needsShift: false, shiftSide: null };
  }
  const shiftedBase = SHIFT_CHAR_MAP[char];
  const isUpper = !shiftedBase && char !== char.toLowerCase() && char === char.toUpperCase();
  const baseId = shiftedBase ?? char.toLowerCase();
  const keyDef = KEY_LOOKUP.get(baseId);
  if (!keyDef) return null;

  const needsShift = Boolean(shiftedBase || isUpper);
  const meta = FINGER_META[keyDef.finger];
  const shiftSide: 'ShiftLeft' | 'ShiftRight' | null = !needsShift
    ? null
    : meta.hand === 'left'
      ? 'ShiftRight'
      : 'ShiftLeft';

  return { keyDef, needsShift, shiftSide };
}

export function getFingerForChar(char: string): FingerId {
  const info = resolveTargetKey(char);
  return info ? info.keyDef.finger : 'thumb';
}

export const HOME_ROW_KEYS = ['a', 's', 'd', 'f', 'j', 'k', 'l', ';'];
export const FINGER_LEGEND_ORDER: FingerId[] = [
  'leftPinky',
  'leftRing',
  'leftMiddle',
  'leftIndex',
  'rightIndex',
  'rightMiddle',
  'rightRing',
  'rightPinky',
  'thumb',
];
