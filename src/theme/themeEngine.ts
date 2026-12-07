export type ThemeMode = 'dark' | 'light';
export type RadiusScale = 'sharp' | 'medium' | 'soft';

export interface ThemeConfig {
  presetId: string;
  mode: ThemeMode;
  canvas: string;
  surface: string;
  accent: string;
  secondaryAccent: string;
  radius: RadiusScale;
}

export interface ThemePreset {
  id: string;
  nameAr: string;
  nameEn: string;
  config: Omit<ThemeConfig, 'presetId'>;
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'sakura-carbon',
    nameAr: 'كربوني وردي',
    nameEn: 'Sakura Carbon',
    config: {
      mode: 'dark',
      canvas: '#0B0D12',
      surface: '#121620',
      accent: '#EC4899',
      secondaryAccent: '#38BDF8',
      radius: 'medium',
    },
  },
  {
    id: 'midnight-cyan',
    nameAr: 'أزرق ليلي',
    nameEn: 'Midnight Cyan',
    config: {
      mode: 'dark',
      canvas: '#080D16',
      surface: '#0F172A',
      accent: '#06B6D4',
      secondaryAccent: '#F59E0B',
      radius: 'medium',
    },
  },
  {
    id: 'emerald-studio',
    nameAr: 'زمردي داكن',
    nameEn: 'Emerald Studio',
    config: {
      mode: 'dark',
      canvas: '#090E0C',
      surface: '#101A16',
      accent: '#10B981',
      secondaryAccent: '#38BDF8',
      radius: 'medium',
    },
  },
  {
    id: 'obsidian-amber',
    nameAr: 'عنبر دافئ',
    nameEn: 'Obsidian Amber',
    config: {
      mode: 'dark',
      canvas: '#100F0D',
      surface: '#1A1814',
      accent: '#F59E0B',
      secondaryAccent: '#FB7185',
      radius: 'medium',
    },
  },
  {
    id: 'violet-slate',
    nameAr: 'بنفسجي عميق',
    nameEn: 'Violet Slate',
    config: {
      mode: 'dark',
      canvas: '#0D0C14',
      surface: '#161422',
      accent: '#8B5CF6',
      secondaryAccent: '#2DD4BF',
      radius: 'medium',
    },
  },
  {
    id: 'crisp-daylight',
    nameAr: 'نهاري نقي',
    nameEn: 'Crisp Daylight',
    config: {
      mode: 'light',
      canvas: '#F6F8FB',
      surface: '#FFFFFF',
      accent: '#2563EB',
      secondaryAccent: '#0EA5E9',
      radius: 'medium',
    },
  },
  {
    id: 'sakura-daylight',
    nameAr: 'ساكورا نهاري',
    nameEn: 'Sakura Daylight',
    config: {
      mode: 'light',
      canvas: '#FAF8FA',
      surface: '#FFFFFF',
      accent: '#DB2777',
      secondaryAccent: '#0284C7',
      radius: 'medium',
    },
  },
];

export const DEFAULT_THEME: ThemeConfig = {
  presetId: 'sakura-carbon',
  ...THEME_PRESETS[0].config,
};

const STORAGE_KEY = 'osupp_theme_v1';

function parseHex(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  if (clean.length === 6) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return [18, 22, 32];
}

export function getRelativeLuminance(hex: string): number {
  const [r, g, b] = parseHex(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function getContrastText(bgHex: string): '#FFFFFF' | '#0F172A' {
  const lum = getRelativeLuminance(bgHex);
  return lum > 0.38 ? '#0F172A' : '#FFFFFF';
}

function hexToRgba(hex: string, alpha: number): string {
  const [r, g, b] = parseHex(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function mixHex(hex1: string, hex2: string, weight: number): string {
  const [r1, g1, b1] = parseHex(hex1);
  const [r2, g2, b2] = parseHex(hex2);
  const r = Math.round(r1 * (1 - weight) + r2 * weight);
  const g = Math.round(g1 * (1 - weight) + g2 * weight);
  const b = Math.round(b1 * (1 - weight) + b2 * weight);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b
    .toString(16)
    .padStart(2, '0')}`;
}

export function applyThemeToDocument(theme: ThemeConfig): void {
  const root = document.documentElement;
  const isLightSurface = getRelativeLuminance(theme.surface) > 0.4;
  const effectiveDark = theme.mode === 'dark' && !isLightSurface;

  if (effectiveDark) {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }

  const textPrimary = isLightSurface ? '#0F172A' : '#F1F5F9';
  const textSecondary = isLightSurface ? '#475569' : '#94A3B8';
  const textMuted = isLightSurface ? '#64748B' : '#64748B';
  const surfaceAlt = isLightSurface
    ? mixHex(theme.surface, '#E2E8F0', 0.45)
    : mixHex(theme.surface, '#FFFFFF', 0.045);

  const borderHairline = isLightSurface ? 'rgba(15, 23, 42, 0.1)' : 'rgba(255, 255, 255, 0.09)';
  const borderStrong = isLightSurface ? 'rgba(15, 23, 42, 0.18)' : 'rgba(255, 255, 255, 0.18)';

  const radiusCard =
    theme.radius === 'sharp' ? '6px' : theme.radius === 'soft' ? '16px' : '12px';
  const radiusControl =
    theme.radius === 'sharp' ? '4px' : theme.radius === 'soft' ? '12px' : '8px';

  root.style.setProperty('--bg-canvas', theme.canvas);
  root.style.setProperty('--bg-surface', theme.surface);
  root.style.setProperty('--bg-surface-alt', surfaceAlt);
  root.style.setProperty('--border-hairline', borderHairline);
  root.style.setProperty('--border-strong', borderStrong);
  root.style.setProperty('--text-primary', textPrimary);
  root.style.setProperty('--text-secondary', textSecondary);
  root.style.setProperty('--text-muted', textMuted);
  root.style.setProperty('--accent', theme.accent);
  root.style.setProperty('--accent-contrast', getContrastText(theme.accent));
  root.style.setProperty('--accent-soft', hexToRgba(theme.accent, isLightSurface ? 0.1 : 0.15));
  root.style.setProperty('--secondary-accent', theme.secondaryAccent);
  root.style.setProperty(
    '--secondary-soft',
    hexToRgba(theme.secondaryAccent, isLightSurface ? 0.1 : 0.15)
  );
  root.style.setProperty('--radius-card', radiusCard);
  root.style.setProperty('--radius-control', radiusControl);
}

export function loadSavedTheme(): ThemeConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_THEME;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_THEME,
      ...parsed,
    };
  } catch {
    return DEFAULT_THEME;
  }
}

export function saveTheme(theme: ThemeConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(theme));
  } catch {
    // ignore storage errors
  }
}
