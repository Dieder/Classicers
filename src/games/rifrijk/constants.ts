import type {
  ActionCard,
  ActionCardType,
  CoralColor,
  DiscoverableTileType,
  FishCard,
  FishCategory,
  FishSpecies,
  HazardCard,
  HazardType,
  OceanTileDef,
  PlayerColor,
  TileType,
} from './types';

export const PLAYER_COLORS: PlayerColor[] = ['red', 'blue', 'yellow', 'purple'];
export const CORAL_COLORS: CoralColor[] = ['red', 'blue', 'yellow', 'purple'];

export const MAX_CORAL_PER_COLOR = 15;
export const TOTAL_DAMAGE_MARKERS = 60;
export const MAX_CORAL_PER_TILE = 4;
export const MAX_DISCOVERED_TILES_PER_PLAYER = 10;
export const MAX_FISH_HAND = 3;
export const MAX_ACTION_HAND = 5;
export const FISH_MARKET_SIZE = 3;
export const RACE_END_FISH_COUNT = 7;

export const PLAYER_COLOR_META: Record<
  PlayerColor,
  {
    name: string;
    fill: string;
    light: string;
    dark: string;
    ring: string;
    text: string;
  }
> = {
  red: {
    name: 'Rood',
    fill: '#DC2626',
    light: '#FEE2E2',
    dark: '#7F1D1D',
    ring: '#F87171',
    text: '#FCA5A5',
  },
  blue: {
    name: 'Blauw',
    fill: '#2563EB',
    light: '#DBEAFE',
    dark: '#1E3A8A',
    ring: '#60A5FA',
    text: '#93C5FD',
  },
  yellow: {
    name: 'Geel',
    fill: '#EAB308',
    light: '#FEF9C3',
    dark: '#713F12',
    ring: '#FACC15',
    text: '#FDE047',
  },
  purple: {
    name: 'Paars',
    fill: '#9333EA',
    light: '#F3E8FF',
    dark: '#581C87',
    ring: '#C084FC',
    text: '#D8B4FE',
  },
};

export const CORAL_META: Record<
  CoralColor,
  {
    name: string;
    shortName: string;
    shapeLabel: string;
    hex: string;
    darkHex: string;
    lightHex: string;
  }
> = {
  red: {
    name: 'Rood vertakt koraal',
    shortName: 'Rood',
    shapeLabel: 'Vertakt',
    hex: '#EF4444',
    darkHex: '#991B1B',
    lightHex: '#FECACA',
  },
  blue: {
    name: 'Blauw steenkoraal',
    shortName: 'Blauw',
    shapeLabel: 'Steenkoraal',
    hex: '#3B82F6',
    darkHex: '#1E40AF',
    lightHex: '#BFDBFE',
  },
  yellow: {
    name: 'Geel hersenkoraal',
    shortName: 'Geel',
    shapeLabel: 'Hersenkoraal',
    hex: '#FACC15',
    darkHex: '#A16207',
    lightHex: '#FEF08A',
  },
  purple: {
    name: 'Paars waaierkoraal',
    shortName: 'Paars',
    shapeLabel: 'Waaierkoraal',
    hex: '#A855F7',
    darkHex: '#6B21A8',
    lightHex: '#E9D5FF',
  },
};

export const TILE_META: Record<
  TileType,
  {
    label: string;
    shortLabel: string;
    bonusText: string;
    hasHazard: boolean;
    fill: string;
    fillAlt: string;
    stroke: string;
    badgeBg: string;
  }
> = {
  central: {
    label: 'Centrale oceaan',
    shortLabel: 'Start',
    bonusText: 'Neutraal startpunt. Niet bouwen of vissen.',
    hasHazard: false,
    fill: '#0E4D64',
    fillAlt: '#093446',
    stroke: '#38BDF8',
    badgeBg: '#0C4A6E',
  },
  start_reef: {
    label: 'Startrif',
    shortLabel: 'Startrif',
    bonusText: 'Telt als Ondiep rif (geen ontdekbonus).',
    hasHazard: false,
    fill: '#136F8A',
    fillAlt: '#0C4B5E',
    stroke: '#22D3EE',
    badgeBg: '#0E7490',
  },
  ondiep_rif: {
    label: 'Ondiep rif',
    shortLabel: 'Ondiep',
    bonusText: 'Bonus: neem 1 koraal naar keuze.',
    hasHazard: false,
    fill: '#0284C7',
    fillAlt: '#0369A1',
    stroke: '#7DD3FC',
    badgeBg: '#0369A1',
  },
  diep_rif: {
    label: 'Diep rif',
    shortLabel: 'Diep',
    bonusText: 'Bekijk bovenste viskaart (boven/onder terug) · Gevaar!',
    hasHazard: true,
    fill: '#1E3A8A',
    fillAlt: '#172554',
    stroke: '#60A5FA',
    badgeBg: '#1D4ED8',
  },
  zeewierbos: {
    label: 'Zeewierbos',
    shortLabel: 'Zeewier',
    bonusText: 'Bonus: neem 1 paars of geel koraal.',
    hasHazard: false,
    fill: '#15803D',
    fillAlt: '#14532D',
    stroke: '#86EFAC',
    badgeBg: '#166534',
  },
  open_water: {
    label: 'Open water',
    shortLabel: 'Open',
    bonusText: 'Geen bonus · Gevaar! (Rifhaai actief hier)',
    hasHazard: true,
    fill: '#0369A1',
    fillAlt: '#0C4A6E',
    stroke: '#38BDF8',
    badgeBg: '#075985',
  },
  grot: {
    label: 'Grot / spleet',
    shortLabel: 'Grot',
    bonusText: 'Geen bonus · Gevaar! (Trekt Mureen aan)',
    hasHazard: true,
    fill: '#78350F',
    fillAlt: '#451A03',
    stroke: '#F59E0B',
    badgeBg: '#92400E',
  },
  scheepswrak: {
    label: 'Scheepswrak',
    shortLabel: 'Wrak',
    bonusText: 'Bonus: trek 1 actiekaart.',
    hasHazard: false,
    fill: '#115E59',
    fillAlt: '#134E4A',
    stroke: '#5EEAD4',
    badgeBg: '#0F766E',
  },
  stromingsroute: {
    label: 'Stromingsroute',
    shortLabel: 'Stroming',
    bonusText: 'Bonus: bouw 1 koraal uit voorraad óf neem 1 koraal.',
    hasHazard: false,
    fill: '#0D9488',
    fillAlt: '#0F766E',
    stroke: '#99F6E4',
    badgeBg: '#0E7490',
  },
};

export interface CoralRequirement {
  kind: 'or' | 'and';
  colors: CoralColor[];
}

export interface FishSpeciesMeta {
  species: FishSpecies;
  name: string;
  category: FishCategory;
  basePoints: number;
  count: number;
  coralText: string;
  coralReq: CoralRequirement;
  habitatReq?: TileType[];
  noMureen?: boolean;
  quietArea?: boolean;
  habitatText: string;
  effectText: string;
  bonusText: string;
  accentColor: string;
  secondaryColor: string;
}

export const TOKEN_ART = {
  shield: '/assets/rifrijk/token_shield.jpg',
  damage: '/assets/rifrijk/token_damage.jpg',
  startShell: '/assets/rifrijk/token_start_shell.jpg',
  boardBackdrop: '/assets/aistudio/scorebord_b6be1852.png',
} as const;

export function getFishArtUrl(species: FishSpecies): string {
  return `/assets/rifrijk/fish_${species}.jpg`;
}

export function getActionArtUrl(type: ActionCardType): string {
  return `/assets/rifrijk/action_${type}.jpg`;
}

export function getHazardArtUrl(type: HazardType): string {
  return `/assets/rifrijk/hazard_${type}.jpg`;
}

export function getCoralArtUrl(color: CoralColor): string {
  return `/assets/rifrijk/coral_${color}.jpg`;
}

export function getTileArtUrl(type: TileType): string | null {
  if (type === 'central') return null;
  if (type === 'start_reef') return '/assets/rifrijk/tile_ondiep_rif.jpg';
  return `/assets/rifrijk/tile_${type}.jpg`;
}

export const FISH_META: Record<FishSpecies, FishSpeciesMeta> = {
  clownvis: {
    species: 'clownvis',
    name: 'Clownvis',
    category: 'gewoon',
    basePoints: 2,
    count: 6,
    coralText: '1 paars of 1 geel',
    coralReq: { kind: 'or', colors: ['purple', 'yellow'] },
    habitatText: 'Geen habitatvereiste',
    effectText: 'Gewone vis',
    bonusText: '+1 als er nergens in je reservaat een actief gevaar is',
    accentColor: '#F97316',
    secondaryColor: '#FFFFFF',
  },
  doktersvis: {
    species: 'doktersvis',
    name: 'Doktersvis',
    category: 'gewoon',
    basePoints: 3,
    count: 4,
    coralText: '1 blauw',
    coralReq: { kind: 'and', colors: ['blue'] },
    habitatText: 'Geen habitatvereiste',
    effectText: 'Gewone vis',
    bonusText: 'Geen eindbonus',
    accentColor: '#2563EB',
    secondaryColor: '#FACC15',
  },
  kardinaalbaars: {
    species: 'kardinaalbaars',
    name: 'Kardinaalbaars',
    category: 'gewoon',
    basePoints: 3,
    count: 4,
    coralText: '1 rood',
    coralReq: { kind: 'and', colors: ['red'] },
    habitatReq: ['ondiep_rif'],
    habitatText: 'Ondiep rif (ook startrif)',
    effectText: 'Gewone vis',
    bonusText: '+1 als je minstens 1 andere gewone vis hebt',
    accentColor: '#EF4444',
    secondaryColor: '#FDE68A',
  },
  vlindervis: {
    species: 'vlindervis',
    name: 'Vlindervis',
    category: 'gewoon',
    basePoints: 4,
    count: 4,
    coralText: '1 geel + 1 blauw',
    coralReq: { kind: 'and', colors: ['yellow', 'blue'] },
    habitatText: 'Geen habitatvereiste',
    effectText: 'Gewone vis',
    bonusText: 'Geen eindbonus',
    accentColor: '#EAB308',
    secondaryColor: '#1E293B',
  },
  papegaaivis: {
    species: 'papegaaivis',
    name: 'Papegaaivis',
    category: 'bijzonder',
    basePoints: 5,
    count: 3,
    coralText: '2 blauw',
    coralReq: { kind: 'and', colors: ['blue', 'blue'] },
    habitatText: 'Geen habitatvereiste',
    effectText: '1 beschadigd koraal telt als gezond (geen −1 schade)',
    bonusText: 'Geen extra eindbonus',
    accentColor: '#06B6D4',
    secondaryColor: '#EC4899',
  },
  zeepaardje: {
    species: 'zeepaardje',
    name: 'Zeepaardje',
    category: 'bijzonder',
    basePoints: 6,
    count: 3,
    coralText: '1 paars',
    coralReq: { kind: 'and', colors: ['purple'] },
    habitatReq: ['zeewierbos'],
    habitatText: 'Zeewierbos',
    effectText: 'Niet beïnvloed door Rifhaai',
    bonusText: 'Geen eindbonus',
    accentColor: '#F59E0B',
    secondaryColor: '#A855F7',
  },
  mandarijnvis: {
    species: 'mandarijnvis',
    name: 'Mandarijnvis',
    category: 'bijzonder',
    basePoints: 6,
    count: 3,
    coralText: '1 paars + 1 geel',
    coralReq: { kind: 'and', colors: ['purple', 'yellow'] },
    noMureen: true,
    habitatText: 'Geen werkzame Mureen op/naast tegel',
    effectText: 'Bijzondere vis',
    bonusText: '+1 als je ≥3 gezonde koraalkleuren hebt',
    accentColor: '#0EA5E9',
    secondaryColor: '#F97316',
  },
  koraalduivel: {
    species: 'koraalduivel',
    name: 'Koraalduivel',
    category: 'bijzonder',
    basePoints: 7,
    count: 3,
    coralText: '1 rood',
    coralReq: { kind: 'and', colors: ['red'] },
    habitatReq: ['diep_rif'],
    habitatText: 'Diep rif',
    effectText: 'Bijzondere vis',
    bonusText: '+1 als er ergens op het bord ≥1 actief gevaar is',
    accentColor: '#DC2626',
    secondaryColor: '#F8FAFC',
  },
  pygmee_zeepaardje: {
    species: 'pygmee_zeepaardje',
    name: 'Pygmee-zeepaardje',
    category: 'zeldzaam',
    basePoints: 9,
    count: 3,
    coralText: '2 paars',
    coralReq: { kind: 'and', colors: ['purple', 'purple'] },
    quietArea: true,
    habitatText: 'Rustig: Startrif/Ondiep/Zeewier & geen actieve Inktwolk',
    effectText: 'Niet beïnvloed door Mureen',
    bonusText: 'Zeldzame vis (telt voor Meeste zeldzaam)',
    accentColor: '#C084FC',
    secondaryColor: '#F472B6',
  },
  adelaarsrog: {
    species: 'adelaarsrog',
    name: 'Adelaarsrog',
    category: 'zeldzaam',
    basePoints: 11,
    count: 3,
    coralText: '1 rood + 1 blauw + 1 geel + 1 paars',
    coralReq: { kind: 'and', colors: ['red', 'blue', 'yellow', 'purple'] },
    habitatReq: ['open_water', 'diep_rif'],
    habitatText: 'Zowel Open water als Diep rif',
    effectText: 'Zeldzame vis',
    bonusText: '+2 als er nergens in je reservaat een schademarker ligt',
    accentColor: '#1E293B',
    secondaryColor: '#38BDF8',
  },
};

export const ACTION_META: Record<
  ActionCardType,
  { name: string; summary: string; count: number; accent: string }
> = {
  rifherstel: {
    name: 'Rifherstel',
    summary: 'Herstel max. 2 beschadigde koralen (niet bij actief Visnet).',
    count: 6,
    accent: '#10B981',
  },
  beschermde_zone: {
    name: 'Beschermde Zone',
    summary: 'Bescherm 1 eigen tegel tot je volgende beurt (onderdrukt alle gevaren).',
    count: 6,
    accent: '#06B6D4',
  },
  planktonbloei: {
    name: 'Planktonbloei',
    summary: 'Trek max. 2 viskaarten, houd er 1 in hand, leg de andere onderop.',
    count: 6,
    accent: '#3B82F6',
  },
  sterke_stroming: {
    name: 'Sterke Stroming',
    summary: 'Verplaats 1 actief gevaar naar een aangrenzende lege tegel.',
    count: 6,
    accent: '#8B5CF6',
  },
  net_verwijderen: {
    name: 'Net Verwijderen',
    summary: 'Verwijder 1 Visnet. Staat er een vis? Bewaar kaart voor +1 punt!',
    count: 6,
    accent: '#F59E0B',
  },
};

export const HAZARD_META: Record<
  HazardType,
  {
    name: string;
    shortName: string;
    temporary: boolean;
    durationLabel: string;
    range: string;
    effect: string;
    rules: string[];
    color: string;
  }
> = {
  mureen: {
    name: 'Mureen in de spleet',
    shortName: 'Mureen',
    temporary: false,
    durationLabel: 'Blijvend',
    range: '01–04',
    effect: 'Blijvend · Blokkeert nieuwe gewone vis · Bestaande gewone vis −2.',
    rules: [
      'Geen nieuwe gewone vis op deze tegel.',
      'Bestaande gewone vis: −2 punten (niet onder 0).',
      'Bijzondere & zeldzame vissen blijven ongemoeid.',
      'Beschadigt geen koraal.',
      'Uitzondering: verschijnt op een aangrenzende eigen Grot / spleet als je die hebt.',
    ],
    color: '#A16207',
  },
  sidderaal: {
    name: 'Sidderaal',
    shortName: 'Sidderaal',
    temporary: true,
    durationLabel: 'Tijdelijk',
    range: '05–08',
    effect: 'Tijdelijk · Blokkeert nieuwe vis op deze + aangrenzende tegels.',
    rules: [
      'Op deze tegel + alle direct aangrenzende tegels: geen nieuwe vissen aantrekken.',
      'Bouwen, herstellen en gevaren bestrijden mag wel.',
      'Bestaande vissen verliezen geen punten.',
      'Beschadigt geen koraal.',
      'Vervalt bij begin volgende beurt van de veroorzaker.',
    ],
    color: '#0284C7',
  },
  inktwolk: {
    name: 'Inktwolk',
    shortName: 'Inktwolk',
    temporary: true,
    durationLabel: 'Tijdelijk',
    range: '09–12',
    effect: 'Tijdelijk · Geen nieuwe vis & telt niet als aangrenzend habitat.',
    rules: [
      'Geen vis aantrekken op de bedekte tegel.',
      'Tegel telt tijdelijk niet als habitat voor aangrenzende locaties.',
      'Koraal blijft gezond.',
      'Vervalt bij begin volgende beurt van de veroorzaker.',
    ],
    color: '#7C3AED',
  },
  rifhaai: {
    name: 'Rifhaai',
    shortName: 'Rifhaai',
    temporary: false,
    durationLabel: 'Blijvend',
    range: '13–16',
    effect: 'Blijvend · Alleen op Open water: geen gewone vis, bestaande gewone −1.',
    rules: [
      'Alleen effect op Open water: geen nieuwe gewone vis.',
      'Bestaande gewone vis op Open water: −1 punt (niet onder 0).',
      'Op andere tegels: geen direct viseffect.',
      'Telt overal wel als actief gevaar (o.a. voor Clownvisbonus).',
    ],
    color: '#475569',
  },
  visnet: {
    name: 'Verloren Visnet',
    shortName: 'Visnet',
    temporary: false,
    durationLabel: 'Blijvend',
    range: '17–20',
    effect: 'Blijvend · Zoekt eigen gezonde tegel · Direct max. 2 schade · Blokkeert bouwen/herstel/vis · −2 einde.',
    rules: [
      'Zoekt een eigen tegel met ≥1 echt gezond koraal (zonder actief Visnet).',
      'Beschadigt daar direct maximaal 2 gezonde koralen.',
      'Blokkeert bouwen, herstellen en vis aantrekken tot verwijderd of beschermd.',
      'Kost −2 punten aan het einde van het spel zolang het actief is.',
    ],
    color: '#B91C1C',
  },
};

export function createOceanTileCatalog(): OceanTileDef[] {
  const specs: { start: number; count: number; type: DiscoverableTileType; hasHazard: boolean }[] = [
    { start: 1, count: 10, type: 'ondiep_rif', hasHazard: false },
    { start: 11, count: 6, type: 'diep_rif', hasHazard: true },
    { start: 17, count: 6, type: 'zeewierbos', hasHazard: false },
    { start: 23, count: 6, type: 'open_water', hasHazard: true },
    { start: 29, count: 4, type: 'grot', hasHazard: true },
    { start: 33, count: 4, type: 'scheepswrak', hasHazard: false },
    { start: 37, count: 4, type: 'stromingsroute', hasHazard: false },
  ];
  const out: OceanTileDef[] = [];
  for (const s of specs) {
    for (let i = 0; i < s.count; i++) {
      const number = s.start + i;
      out.push({
        id: `tile_${String(number).padStart(2, '0')}`,
        number,
        type: s.type,
        hasHazard: s.hasHazard,
      });
    }
  }
  return out;
}

export function createFishDeckCatalog(): FishCard[] {
  const order: FishSpecies[] = [
    'clownvis',
    'doktersvis',
    'kardinaalbaars',
    'vlindervis',
    'papegaaivis',
    'zeepaardje',
    'mandarijnvis',
    'koraalduivel',
    'pygmee_zeepaardje',
    'adelaarsrog',
  ];
  const out: FishCard[] = [];
  for (const species of order) {
    const meta = FISH_META[species];
    for (let i = 1; i <= meta.count; i++) {
      out.push({
        id: `fish_${species}_${i}`,
        species,
        category: meta.category,
        basePoints: meta.basePoints,
      });
    }
  }
  return out;
}

export function createActionDeckCatalog(): ActionCard[] {
  const types: ActionCardType[] = [
    'rifherstel',
    'beschermde_zone',
    'planktonbloei',
    'sterke_stroming',
    'net_verwijderen',
  ];
  const out: ActionCard[] = [];
  for (const type of types) {
    const count = ACTION_META[type].count;
    for (let i = 1; i <= count; i++) {
      out.push({
        id: `action_${type}_${i}`,
        type,
      });
    }
  }
  return out;
}

export function createHazardDeckCatalog(): HazardCard[] {
  const groups: { type: HazardType; start: number }[] = [
    { type: 'mureen', start: 1 },
    { type: 'sidderaal', start: 5 },
    { type: 'inktwolk', start: 9 },
    { type: 'rifhaai', start: 13 },
    { type: 'visnet', start: 17 },
  ];
  const out: HazardCard[] = [];
  for (const g of groups) {
    for (let i = 0; i < 4; i++) {
      const markerNumber = g.start + i;
      out.push({
        id: `hazard_${String(markerNumber).padStart(2, '0')}`,
        markerNumber,
        type: g.type,
      });
    }
  }
  return out;
}

export function getAutoDiscardCount(playerCount: number): number {
  return playerCount >= 4 ? 4 : 3;
}

export const RIFRIJK_LOCALIZED_TITLES: Record<string, string> = {
  nl: 'Rifrijk',
  en: 'Reef Realm',
  es: 'Reino del Arrecife',
  pl: 'Królestwo Rafy',
  it: 'Regno della Barriera',
  de: 'Riffreich',
  fr: 'Royaume du Récif',
};
