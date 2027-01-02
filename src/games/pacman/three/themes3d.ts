export type DioramaWallStyle =
  | 'cheese_castle'
  | 'cookie_labyrinth'
  | 'chocolate_fortress'
  | 'candy_garden'
  | 'old_mouse_castle'
  | 'moonlit_pantry';

export type LightingMood = 'bright' | 'twilight' | 'night';

export interface LevelTheme3D {
  style: DioramaWallStyle;
  styleName: string;
  mood: LightingMood;
  skyHex: string;
  fogHex: string;
  fogNear: number;
  fogFar: number;
  surroundHex: string;
  floorBaseHex: string;
  floorAltHex: string;
  wallTopHex: string;
  wallTintHex: string;
  wallEmissiveHex: string;
  wallEmissiveIntensity: number;
  wallRoughness: number;
  wallMetalness: number;
  ambientHex: string;
  ambientIntensity: number;
  hemiSkyHex: string;
  hemiGroundHex: string;
  hemiIntensity: number;
  keyHex: string;
  keyIntensity: number;
  rimHex: string;
  rimIntensity: number;
  spotlightIntensity: number;
  spotlightHex: string;
  spotlightDistance: number;
  spotlightAngle: number;
  spotlightPenumbra: number;
  cheeseEmissiveIntensity: number;
  sourEmissiveIntensity: number;
  highContrastHud: boolean;
  isDarkLevel: boolean;
  propAccentHex: string;
}

const STYLE_BASE: Record<
  DioramaWallStyle,
  {
    styleName: string;
    skyHex: string;
    fogHex: string;
    surroundHex: string;
    floorBaseHex: string;
    floorAltHex: string;
    wallTopHex: string;
    wallTintHex: string;
    wallRoughness: number;
    wallMetalness: number;
    propAccentHex: string;
  }
> = {
  cheese_castle: {
    styleName: 'Cheese Castle',
    skyHex: '#F3DFB4',
    fogHex: '#EFD8A7',
    surroundHex: '#D8B982',
    floorBaseHex: '#8E7355',
    floorAltHex: '#7A6046',
    wallTopHex: '#FDE06B',
    wallTintHex: '#FFFFFF',
    wallRoughness: 0.62,
    wallMetalness: 0.04,
    propAccentHex: '#F59E0B',
  },
  cookie_labyrinth: {
    styleName: 'Cookie Labyrinth',
    skyHex: '#EFE0C9',
    fogHex: '#E9D4B5',
    surroundHex: '#C7A277',
    floorBaseHex: '#7E5D45',
    floorAltHex: '#694C38',
    wallTopHex: '#DDA15E',
    wallTintHex: '#FFFFFF',
    wallRoughness: 0.78,
    wallMetalness: 0.02,
    propAccentHex: '#6F4518',
  },
  chocolate_fortress: {
    styleName: 'Chocolate Fortress',
    skyHex: '#D8B99B',
    fogHex: '#D0AE8E',
    surroundHex: '#7B5237',
    floorBaseHex: '#B69574',
    floorAltHex: '#9E7D5E',
    wallTopHex: '#7F4F2F',
    wallTintHex: '#FFFFFF',
    wallRoughness: 0.34,
    wallMetalness: 0.14,
    propAccentHex: '#D97706',
  },
  candy_garden: {
    styleName: 'Candy Garden',
    skyHex: '#E4F0FB',
    fogHex: '#DCEAF8',
    surroundHex: '#C7B8E6',
    floorBaseHex: '#6D7F9C',
    floorAltHex: '#5D6E8A',
    wallTopHex: '#F9A8D4',
    wallTintHex: '#FFFFFF',
    wallRoughness: 0.42,
    wallMetalness: 0.06,
    propAccentHex: '#EC4899',
  },
  old_mouse_castle: {
    styleName: 'Old Mouse Castle',
    skyHex: '#CBD8D1',
    fogHex: '#C0CFC8',
    surroundHex: '#6E7F74',
    floorBaseHex: '#5D6369',
    floorAltHex: '#4E545A',
    wallTopHex: '#9BA39A',
    wallTintHex: '#FFFFFF',
    wallRoughness: 0.85,
    wallMetalness: 0.05,
    propAccentHex: '#F59E0B',
  },
  moonlit_pantry: {
    styleName: 'Moonlit Pantry',
    skyHex: '#C9B7A2',
    fogHex: '#C0AB93',
    surroundHex: '#6D5845',
    floorBaseHex: '#5E4B3C',
    floorAltHex: '#4D3D30',
    wallTopHex: '#A47E5B',
    wallTintHex: '#FFFFFF',
    wallRoughness: 0.72,
    wallMetalness: 0.06,
    propAccentHex: '#FDE68A',
  },
};

export function getWallStyleForLevel(level: number, worldId: number): DioramaWallStyle {
  // Levels 1–8 rotate cleanly through all 6 charming miniature diorama styles
  switch (level) {
    case 1:
      return 'cheese_castle';
    case 2:
      return 'cookie_labyrinth';
    case 3:
      return 'chocolate_fortress';
    case 4:
      return 'candy_garden';
    case 5:
      return 'old_mouse_castle';
    case 6:
      return 'moonlit_pantry';
    case 7:
      return 'cookie_labyrinth';
    case 8:
      return 'cheese_castle';
    case 9:
      return 'old_mouse_castle';
    case 10:
      return 'moonlit_pantry';
    default: {
      const worldStyles: Record<number, DioramaWallStyle> = {
        1: 'cheese_castle',
        2: 'cookie_labyrinth',
        3: 'candy_garden',
        4: 'old_mouse_castle',
        5: 'chocolate_fortress',
        6: 'moonlit_pantry',
      };
      return worldStyles[worldId] ?? 'cheese_castle';
    }
  }
}

export function getLevelTheme3D(level: number, worldId: number): LevelTheme3D {
  const style = getWallStyleForLevel(level, worldId);
  const base = STYLE_BASE[style];

  // Level 9 — "THE LAST LIGHT": Sunset twilight transition with warm forward spotlight
  if (level === 9) {
    return {
      ...base,
      style,
      mood: 'twilight',
      skyHex: '#2E254E',
      fogHex: '#45315E',
      fogNear: 12,
      fogFar: 32,
      surroundHex: '#2A203F',
      floorBaseHex: '#3E364F',
      floorAltHex: '#312A42',
      wallTopHex: '#8C6F7A',
      wallTintHex: '#D8B4A6',
      wallEmissiveHex: '#2A1829',
      wallEmissiveIntensity: 0.14,
      ambientHex: '#6D547E',
      ambientIntensity: 0.34,
      hemiSkyHex: '#F97316',
      hemiGroundHex: '#1E1B4B',
      hemiIntensity: 0.42,
      keyHex: '#FF9E5E',
      keyIntensity: 0.95,
      rimHex: '#818CF8',
      rimIntensity: 0.65,
      spotlightIntensity: 28,
      spotlightHex: '#FFF0B8',
      spotlightDistance: 20,
      spotlightAngle: Math.PI / 4.2,
      spotlightPenumbra: 0.62,
      cheeseEmissiveIntensity: 0.58,
      sourEmissiveIntensity: 1.55,
      highContrastHud: true,
      isDarkLevel: true,
    };
  }

  // Level 10 — "MIDNIGHT CHEESE RUN": Atmospheric dark climax with focused forward spotlight
  if (level === 10) {
    return {
      ...base,
      style,
      mood: 'night',
      skyHex: '#070B1A',
      fogHex: '#0A1024',
      fogNear: 8,
      fogFar: 22,
      surroundHex: '#0A0F1F',
      floorBaseHex: '#1B2238',
      floorAltHex: '#13192C',
      wallTopHex: '#39466B',
      wallTintHex: '#8295C0',
      wallEmissiveHex: '#090F22',
      wallEmissiveIntensity: 0.08,
      ambientHex: '#1E2D55',
      ambientIntensity: 0.14,
      hemiSkyHex: '#4F67A8',
      hemiGroundHex: '#070A16',
      hemiIntensity: 0.18,
      keyHex: '#93B4FF',
      keyIntensity: 0.32,
      rimHex: '#60A5FA',
      rimIntensity: 0.45,
      spotlightIntensity: 48,
      spotlightHex: '#FFF6C8',
      spotlightDistance: 21,
      spotlightAngle: Math.PI / 4.6,
      spotlightPenumbra: 0.55,
      cheeseEmissiveIntensity: 0.72,
      sourEmissiveIntensity: 2.0,
      highContrastHud: true,
      isDarkLevel: true,
    };
  }

  // Levels 1–8 and 11–30: Bright, inviting Pixar-inspired diorama lighting
  const worldSkyTint =
    worldId === 3
      ? '#DCEEF8'
      : worldId === 4
      ? '#C9D5DA'
      : worldId === 5
      ? '#E7DFD2'
      : base.skyHex;

  return {
    ...base,
    style,
    skyHex: worldSkyTint,
    fogHex: worldSkyTint,
    mood: 'bright',
    fogNear: 20,
    fogFar: 52,
    wallEmissiveHex: '#000000',
    wallEmissiveIntensity: 0,
    ambientHex: '#FFF5E1',
    ambientIntensity: 0.42,
    hemiSkyHex: '#FFF8EB',
    hemiGroundHex: '#7B6753',
    hemiIntensity: 0.75,
    keyHex: '#FFF3D1',
    keyIntensity: 2.15,
    rimHex: '#A5C9FF',
    rimIntensity: 0.65,
    spotlightIntensity: 0,
    spotlightHex: '#FFF6C8',
    spotlightDistance: 16,
    spotlightAngle: Math.PI / 4.5,
    spotlightPenumbra: 0.5,
    cheeseEmissiveIntensity: 0.28,
    sourEmissiveIntensity: 1.15,
    highContrastHud: false,
    isDarkLevel: false,
  };
}
