import { getContrastText } from '../theme/themeEngine';
import type { Lang } from '../i18n/translations';

export type DiffColorStyle = 'official' | 'heat' | 'monochrome';
export type DiffSortOrder = 'asc' | 'desc';

export interface AppSettings {
  lang: Lang;
  defaultLazer: boolean;
  decimals: 0 | 1 | 2;
  previewVolume: number; // 0 to 1
  diffColorStyle: DiffColorStyle;
  defaultMode: '' | '0' | '1' | '2' | '3';
  useUnicode: boolean;
  showStrainChart: boolean;
  showPpBreakdown: boolean;
  diffSortOrder: DiffSortOrder;
}

export const DEFAULT_SETTINGS: AppSettings = {
  lang: 'ar',
  defaultLazer: true,
  decimals: 2,
  previewVolume: 0.35,
  diffColorStyle: 'official',
  defaultMode: '',
  useUnicode: false,
  showStrainChart: true,
  showPpBreakdown: true,
  diffSortOrder: 'asc',
};

const SETTINGS_STORAGE_KEY = 'osupp_settings_v1';

export function loadSavedSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) {
      const oldLang = localStorage.getItem('osupp_lang_v1');
      return {
        ...DEFAULT_SETTINGS,
        lang: oldLang === 'en' ? 'en' : 'ar',
      };
    }
    return {
      ...DEFAULT_SETTINGS,
      ...JSON.parse(raw),
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

interface ColorStop {
  stars: number;
  rgb: [number, number, number];
}

const OFFICIAL_STOPS: ColorStop[] = [
  { stars: 0.1, rgb: [79, 192, 255] },   // Easy: Sky Blue
  { stars: 2.0, rgb: [102, 255, 145] },  // Normal: Mint Green
  { stars: 2.7, rgb: [246, 240, 92] },   // Hard: Sunny Yellow
  { stars: 4.0, rgb: [255, 128, 104] },  // Insane: Coral Orange
  { stars: 5.3, rgb: [255, 78, 155] },   // Expert: Hot Pink
  { stars: 6.5, rgb: [148, 86, 255] },   // Expert+: Vivid Purple
  { stars: 8.0, rgb: [75, 58, 195] },    // Master: Deep Indigo
  { stars: 9.5, rgb: [220, 38, 38] },    // Ultra: Crimson Red
];

const HEAT_STOPS: ColorStop[] = [
  { stars: 0.5, rgb: [56, 189, 248] },   // Cool Sky
  { stars: 2.5, rgb: [34, 197, 94] },    // Green
  { stars: 4.5, rgb: [245, 158, 11] },   // Amber
  { stars: 6.5, rgb: [239, 68, 68] },    // Red
  { stars: 8.5, rgb: [153, 27, 27] },    // Deep Crimson
];

const MONO_STOPS: ColorStop[] = [
  { stars: 0.5, rgb: [148, 163, 184] },  // Slate
  { stars: 3.0, rgb: [96, 165, 250] },   // Soft Blue
  { stars: 5.5, rgb: [59, 130, 246] },   // Blue
  { stars: 8.0, rgb: [37, 99, 235] },    // Deep Blue
];

function rgbToHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [r, g, b]
      .map((n) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, '0'))
      .join('')
  );
}

export function getDifficultyColor(
  stars: number,
  style: DiffColorStyle = 'official'
): {
  hex: string;
  softBg: string;
  border: string;
  contrastText: '#FFFFFF' | '#0F172A';
} {
  const stops =
    style === 'heat' ? HEAT_STOPS : style === 'monochrome' ? MONO_STOPS : OFFICIAL_STOPS;

  let r = stops[0].rgb[0];
  let g = stops[0].rgb[1];
  let b = stops[0].rgb[2];

  if (stars <= stops[0].stars) {
    [r, g, b] = stops[0].rgb;
  } else if (stars >= stops[stops.length - 1].stars) {
    [r, g, b] = stops[stops.length - 1].rgb;
  } else {
    for (let i = 0; i < stops.length - 1; i++) {
      const left = stops[i];
      const right = stops[i + 1];
      if (stars >= left.stars && stars <= right.stars) {
        const t = (stars - left.stars) / (right.stars - left.stars);
        r = left.rgb[0] + (right.rgb[0] - left.rgb[0]) * t;
        g = left.rgb[1] + (right.rgb[1] - left.rgb[1]) * t;
        b = left.rgb[2] + (right.rgb[2] - left.rgb[2]) * t;
        break;
      }
    }
  }

  const hex = rgbToHex(r, g, b);
  return {
    hex,
    softBg: `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, 0.14)`,
    border: `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, 0.45)`,
    contrastText: getContrastText(hex),
  };
}

export function getDifficultyTierLabel(stars: number, lang: Lang): string {
  if (stars < 2.0) return lang === 'ar' ? 'سهل' : 'Easy';
  if (stars < 2.7) return lang === 'ar' ? 'عادي' : 'Normal';
  if (stars < 4.0) return lang === 'ar' ? 'صعب' : 'Hard';
  if (stars < 5.3) return lang === 'ar' ? 'صعب جداً' : 'Insane';
  if (stars < 6.5) return lang === 'ar' ? 'خبير' : 'Expert';
  if (stars < 8.0) return lang === 'ar' ? 'خبير+' : 'Expert+';
  return lang === 'ar' ? 'أسطوري' : 'Master';
}
