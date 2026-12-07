import { Download, Moon, Palette, RotateCcw, SlidersHorizontal, Sun, X } from 'lucide-react';
import {
  DEFAULT_THEME,
  THEME_PRESETS,
  type RadiusScale,
  type ThemeConfig,
  type ThemeMode,
} from '../theme/themeEngine';
import {
  DEFAULT_SETTINGS,
  type AppSettings,
  type DiffColorStyle,
  type DiffSortOrder,
} from '../settings/appSettings';
import { TRANSLATIONS, type Lang } from '../i18n/translations';
import type { SavedScoreEntry } from '../types/osu';

export type DrawerTab = 'settings' | 'colors';

interface ThemeStudioDrawerProps {
  open: boolean;
  activeTab: DrawerTab;
  onChangeTab: (tab: DrawerTab) => void;
  onClose: () => void;
  theme: ThemeConfig;
  onChangeTheme: (next: ThemeConfig) => void;
  settings: AppSettings;
  onChangeSettings: (next: AppSettings) => void;
  savedScores: SavedScoreEntry[];
}

const ACCENT_SWATCHES = [
  '#EC4899',
  '#06B6D4',
  '#10B981',
  '#F59E0B',
  '#8B5CF6',
  '#EF4444',
  '#2563EB',
  '#84CC16',
];

export default function ThemeStudioDrawer({
  open,
  activeTab,
  onChangeTab,
  onClose,
  theme,
  onChangeTheme,
  settings,
  onChangeSettings,
  savedScores,
}: ThemeStudioDrawerProps) {
  if (!open) return null;
  const lang = settings.lang;
  const t = TRANSLATIONS[lang];

  const handleModeSwitch = (mode: ThemeMode) => {
    if (mode === theme.mode) return;
    if (mode === 'light') {
      onChangeTheme({
        ...theme,
        presetId: 'custom',
        mode: 'light',
        canvas: '#F6F8FB',
        surface: '#FFFFFF',
      });
    } else {
      onChangeTheme({
        ...theme,
        presetId: 'custom',
        mode: 'dark',
        canvas: '#0B0D12',
        surface: '#121620',
      });
    }
  };

  const updateThemeField = <K extends keyof ThemeConfig>(key: K, value: ThemeConfig[K]) => {
    onChangeTheme({
      ...theme,
      presetId: 'custom',
      [key]: value,
    });
  };

  const updateSetting = <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    onChangeSettings({
      ...settings,
      [key]: value,
    });
  };

  const handleExportSaved = () => {
    const blob = new Blob([JSON.stringify(savedScores, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'osupp-saved-scores.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <aside
        className="w-full max-w-md h-full overflow-y-auto p-6 flex flex-col gap-5 shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderInlineStart: '1px solid var(--border-strong)',
          color: 'var(--text-primary)',
        }}
        onClick={(e) => e.stopPropagation()}
        aria-label={t.themeStudioTitle}
      >
        {/* Drawer Header */}
        <div
          className="flex items-center justify-between gap-4 pb-4 border-b"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <h2 className="text-lg font-bold font-display">{t.themeStudioTitle}</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 transition-colors hover:opacity-80 cursor-pointer whitespace-nowrap shrink-0"
            style={{
              backgroundColor: 'var(--bg-surface-alt)',
              borderRadius: 'var(--radius-control)',
              color: 'var(--text-primary)',
            }}
            aria-label={t.close}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Two Tabs: General Settings | Colors & Theme */}
        <div
          className="grid grid-cols-2 gap-1 p-1"
          style={{
            backgroundColor: 'var(--bg-surface-alt)',
            borderRadius: 'var(--radius-control)',
          }}
        >
          <button
            type="button"
            onClick={() => onChangeTab('settings')}
            className="flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap"
            style={{
              borderRadius: 'calc(var(--radius-control) - 2px)',
              backgroundColor: activeTab === 'settings' ? 'var(--accent)' : 'transparent',
              color: activeTab === 'settings' ? 'var(--accent-contrast)' : 'var(--text-secondary)',
            }}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{t.tabSettings}</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeTab('colors')}
            className="flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap"
            style={{
              borderRadius: 'calc(var(--radius-control) - 2px)',
              backgroundColor: activeTab === 'colors' ? 'var(--accent)' : 'transparent',
              color: activeTab === 'colors' ? 'var(--accent-contrast)' : 'var(--text-secondary)',
            }}
          >
            <Palette className="w-3.5 h-3.5" />
            <span>{t.tabColors}</span>
          </button>
        </div>

        {activeTab === 'settings' ? (
          <div className="flex flex-col gap-5 flex-1">
            {/* Language Switch */}
            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                {t.languageLabel}
              </span>
              <SegmentedRow
                options={[
                  { id: 'ar', label: 'العربية' },
                  { id: 'en', label: 'English' },
                ]}
                value={settings.lang}
                onChange={(val) => updateSetting('lang', val as Lang)}
              />
            </div>

            {/* Difficulty Color Scale */}
            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                {t.diffColorStyleSetting}
              </span>
              <SegmentedRow
                options={[
                  { id: 'official', label: t.diffStyleOfficial },
                  { id: 'heat', label: t.diffStyleHeat },
                  { id: 'monochrome', label: t.diffStyleMono },
                ]}
                value={settings.diffColorStyle}
                onChange={(val) => updateSetting('diffColorStyle', val as DiffColorStyle)}
              />
            </div>

            {/* Difficulty Sort Order */}
            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                {t.diffSortSetting}
              </span>
              <SegmentedRow
                options={[
                  { id: 'asc', label: t.sortAsc },
                  { id: 'desc', label: t.sortDesc },
                ]}
                value={settings.diffSortOrder}
                onChange={(val) => updateSetting('diffSortOrder', val as DiffSortOrder)}
              />
            </div>

            {/* Default Ruleset */}
            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                {t.defaultRulesetSetting}
              </span>
              <SegmentedRow
                options={[
                  { id: 'lazer', label: t.rulesetLazer },
                  { id: 'stable', label: t.rulesetStable },
                ]}
                value={settings.defaultLazer ? 'lazer' : 'stable'}
                onChange={(val) => updateSetting('defaultLazer', val === 'lazer')}
              />
            </div>

            {/* Default Mode on Startup */}
            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                {t.defaultModeSetting}
              </span>
              <div
                className="grid grid-cols-5 gap-1 p-1"
                style={{
                  backgroundColor: 'var(--bg-surface-alt)',
                  borderRadius: 'var(--radius-control)',
                }}
              >
                {[
                  { id: '', label: t.modeAll },
                  { id: '0', label: 'osu!' },
                  { id: '1', label: 'Taiko' },
                  { id: '2', label: 'Catch' },
                  { id: '3', label: 'Mania' },
                ].map((m) => (
                  <button
                    key={m.id || 'all'}
                    type="button"
                    dir={m.id ? 'ltr' : undefined}
                    onClick={() => updateSetting('defaultMode', m.id as AppSettings['defaultMode'])}
                    className="py-1.5 px-1 text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap"
                    style={{
                      borderRadius: 'calc(var(--radius-control) - 2px)',
                      backgroundColor: settings.defaultMode === m.id ? 'var(--accent)' : 'transparent',
                      color:
                        settings.defaultMode === m.id
                          ? 'var(--accent-contrast)'
                          : 'var(--text-secondary)',
                    }}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Decimal Precision */}
            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                {t.decimalsSetting}
              </span>
              <SegmentedRow
                options={[
                  { id: '0', label: '0 (884)' },
                  { id: '1', label: '1 (884.1)' },
                  { id: '2', label: '2 (884.10)' },
                ]}
                value={String(settings.decimals)}
                onChange={(val) => updateSetting('decimals', Number(val) as 0 | 1 | 2)}
              />
            </div>

            {/* Audio Preview Volume */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs">
                <span style={{ color: 'var(--text-secondary)' }}>{t.volumeSetting}</span>
                <span className="font-mono-tabular font-semibold" dir="ltr">
                  {Math.round(settings.previewVolume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.previewVolume}
                onChange={(e) => updateSetting('previewVolume', parseFloat(e.target.value))}
                className="osu-slider w-full"
                dir="ltr"
              />
            </div>

            {/* Toggle switches */}
            <div
              className="flex flex-col gap-3 pt-3 border-t"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <ToggleRow
                label={t.unicodeSetting}
                checked={settings.useUnicode}
                onChange={(v) => updateSetting('useUnicode', v)}
              />
              <ToggleRow
                label={t.showStrainsSetting}
                checked={settings.showStrainChart}
                onChange={(v) => updateSetting('showStrainChart', v)}
              />
              <ToggleRow
                label={t.showBreakdownSetting}
                checked={settings.showPpBreakdown}
                onChange={(v) => updateSetting('showPpBreakdown', v)}
              />
            </div>

            {/* Export & Reset Settings */}
            <div
              className="mt-auto pt-4 border-t flex flex-col gap-2"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              {savedScores.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportSaved}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold transition-colors cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-surface-alt)',
                    border: '1px solid var(--border-strong)',
                    borderRadius: 'var(--radius-control)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t.exportSavedBtn}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onChangeSettings(DEFAULT_SETTINGS)}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold transition-colors cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-surface-alt)',
                  border: '1px solid var(--border-strong)',
                  borderRadius: 'var(--radius-control)',
                  color: 'var(--text-primary)',
                }}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t.resetAllSettings}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-5 flex-1">
            {/* Base mode */}
            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                {t.themeModeLabel}
              </span>
              <div
                className="grid grid-cols-2 gap-1 p-1"
                style={{
                  backgroundColor: 'var(--bg-surface-alt)',
                  borderRadius: 'var(--radius-control)',
                }}
              >
                <button
                  type="button"
                  onClick={() => handleModeSwitch('dark')}
                  className="flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap"
                  style={{
                    borderRadius: 'calc(var(--radius-control) - 2px)',
                    backgroundColor: theme.mode === 'dark' ? 'var(--accent)' : 'transparent',
                    color:
                      theme.mode === 'dark' ? 'var(--accent-contrast)' : 'var(--text-secondary)',
                  }}
                >
                  <Moon className="w-3.5 h-3.5" />
                  <span>{t.darkMode}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleModeSwitch('light')}
                  className="flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap"
                  style={{
                    borderRadius: 'calc(var(--radius-control) - 2px)',
                    backgroundColor: theme.mode === 'light' ? 'var(--accent)' : 'transparent',
                    color:
                      theme.mode === 'light' ? 'var(--accent-contrast)' : 'var(--text-secondary)',
                  }}
                >
                  <Sun className="w-3.5 h-3.5" />
                  <span>{t.lightMode}</span>
                </button>
              </div>
            </div>

            {/* Curated Presets */}
            <div className="flex flex-col gap-2.5">
              <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                {t.themePresetsLabel}
              </span>
              <div className="grid grid-cols-2 gap-2.5">
                {THEME_PRESETS.map((preset) => {
                  const active = theme.presetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        onChangeTheme({
                          presetId: preset.id,
                          ...preset.config,
                        })
                      }
                      className="flex items-center justify-between gap-2 p-2.5 text-start transition-all cursor-pointer"
                      style={{
                        backgroundColor: preset.config.surface,
                        border: active
                          ? `2px solid ${preset.config.accent}`
                          : '1px solid var(--border-hairline)',
                        borderRadius: 'var(--radius-control)',
                        color: preset.config.mode === 'dark' ? '#F1F5F9' : '#0F172A',
                      }}
                    >
                      <span className="text-xs font-semibold truncate">
                        {lang === 'ar' ? preset.nameAr : preset.nameEn}
                      </span>
                      <span className="flex items-center gap-1 shrink-0">
                        <span
                          className="w-3.5 h-3.5 rounded-full"
                          style={{ backgroundColor: preset.config.accent }}
                        />
                        <span
                          className="w-3.5 h-3.5 rounded-full"
                          style={{ backgroundColor: preset.config.secondaryAccent }}
                        />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Primary Accent */}
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                  {t.accentPrimaryLabel}
                </span>
                <span
                  className="text-xs font-mono-tabular"
                  dir="ltr"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {theme.accent.toUpperCase()}
                </span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {ACCENT_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => updateThemeField('accent', hex)}
                    className="w-7 h-7 rounded-full transition-transform hover:scale-110 cursor-pointer shrink-0"
                    style={{
                      backgroundColor: hex,
                      outline:
                        theme.accent.toLowerCase() === hex.toLowerCase()
                          ? '2px solid var(--text-primary)'
                          : 'none',
                      outlineOffset: '2px',
                    }}
                    aria-label={`Select accent ${hex}`}
                  />
                ))}
                <input
                  type="color"
                  value={theme.accent}
                  onChange={(e) => updateThemeField('accent', e.target.value)}
                  className="w-8 h-8 cursor-pointer bg-transparent border-0 p-0"
                  aria-label={t.accentPrimaryLabel}
                />
              </div>
            </div>

            {/* Custom Surface, Canvas, Secondary Colors */}
            <div
              className="grid grid-cols-1 gap-3 pt-2 border-t"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <ColorPickerRow
                label={t.accentSecondaryLabel}
                value={theme.secondaryAccent}
                onChange={(v) => updateThemeField('secondaryAccent', v)}
              />
              <ColorPickerRow
                label={t.canvasBgLabel}
                value={theme.canvas}
                onChange={(v) => updateThemeField('canvas', v)}
              />
              <ColorPickerRow
                label={t.surfaceBgLabel}
                value={theme.surface}
                onChange={(v) => updateThemeField('surface', v)}
              />
            </div>

            {/* Corner Radius */}
            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                {t.radiusLabel}
              </span>
              <div
                className="grid grid-cols-3 gap-1 p-1"
                style={{
                  backgroundColor: 'var(--bg-surface-alt)',
                  borderRadius: 'var(--radius-control)',
                }}
              >
                {(
                  [
                    ['sharp', t.radiusSharp],
                    ['medium', t.radiusMedium],
                    ['soft', t.radiusSoft],
                  ] as [RadiusScale, string][]
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => updateThemeField('radius', val)}
                    className="py-1.5 px-2 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap"
                    style={{
                      borderRadius: 'calc(var(--radius-control) - 2px)',
                      backgroundColor: theme.radius === val ? 'var(--accent)' : 'transparent',
                      color:
                        theme.radius === val
                          ? 'var(--accent-contrast)'
                          : 'var(--text-secondary)',
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Reset Colors */}
            <div
              className="mt-auto pt-4 border-t"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <button
                type="button"
                onClick={() => onChangeTheme(DEFAULT_THEME)}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold transition-colors cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-surface-alt)',
                  border: '1px solid var(--border-strong)',
                  borderRadius: 'var(--radius-control)',
                  color: 'var(--text-primary)',
                }}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t.resetTheme}</span>
              </button>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}

function SegmentedRow({
  options,
  value,
  onChange,
}: {
  options: { id: string; label: string }[];
  value: string;
  onChange: (val: string) => void;
}) {
  return (
    <div
      className="grid gap-1 p-1"
      style={{
        gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))`,
        backgroundColor: 'var(--bg-surface-alt)',
        borderRadius: 'var(--radius-control)',
      }}
    >
      {options.map((opt) => {
        const active = opt.id === value;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            className="py-2 px-2 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap truncate"
            style={{
              borderRadius: 'calc(var(--radius-control) - 2px)',
              backgroundColor: active ? 'var(--accent)' : 'transparent',
              color: active ? 'var(--accent-contrast)' : 'var(--text-secondary)',
            }}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

function ToggleRow({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (val: boolean) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className="flex items-center justify-between gap-3 py-1 text-start cursor-pointer"
    >
      <span className="text-xs font-medium" style={{ color: 'var(--text-primary)' }}>
        {label}
      </span>
      <span
        className="w-10 h-5.5 rounded-full p-0.5 transition-colors flex items-center shrink-0"
        dir="ltr"
        style={{
          backgroundColor: checked ? 'var(--accent)' : 'var(--bg-surface-alt)',
          border: checked ? '1px solid transparent' : '1px solid var(--border-strong)',
          justifyContent: checked ? 'flex-end' : 'flex-start',
        }}
      >
        <span
          className="w-4 h-4 rounded-full transition-transform"
          style={{
            backgroundColor: checked ? 'var(--accent-contrast)' : 'var(--text-secondary)',
          }}
        />
      </span>
    </button>
  );
}

function ColorPickerRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
        {label}
      </span>
      <div className="flex items-center gap-2" dir="ltr">
        <input
          type="text"
          value={value.toUpperCase()}
          onChange={(e) => {
            const v = e.target.value;
            if (/^#[0-9A-Fa-f]{6}$/.test(v)) onChange(v);
          }}
          maxLength={7}
          className="w-20 px-2 py-1 text-xs font-mono-tabular text-center"
          style={{
            backgroundColor: 'var(--bg-surface-alt)',
            border: '1px solid var(--border-hairline)',
            borderRadius: 'var(--radius-control)',
            color: 'var(--text-primary)',
          }}
        />
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-8 h-8 cursor-pointer bg-transparent border-0 p-0"
          aria-label={label}
        />
      </div>
    </div>
  );
}
