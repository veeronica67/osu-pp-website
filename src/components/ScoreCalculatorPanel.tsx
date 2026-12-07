import { Bookmark, Check, ChevronDown, ChevronUp, ImageDown, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import type { CalculationResponse, OsuMode } from '../types/osu';
import { TRANSLATIONS, type Lang } from '../i18n/translations';

export interface ScoreCalcState {
  mods: string[];
  clockRate: number;
  lazer: boolean;
  inputMode: 'accuracy' | 'counts';
  accuracy: number;
  combo: number;
  misses: number;
  n300: number;
  n100: number;
  n50: number;
  nGeki: number;
  nKatu: number;
  customAr: number | null;
  customCs: number | null;
  customOd: number | null;
  customHp: number | null;
}

interface ScoreCalculatorPanelProps {
  lang: Lang;
  decimals: 0 | 1 | 2;
  showPpBreakdown: boolean;
  mode: OsuMode;
  state: ScoreCalcState;
  onChangeState: (updater: (prev: ScoreCalcState) => ScoreCalcState) => void;
  calc: CalculationResponse | null;
  loading: boolean;
  onSaveScore: () => void;
  justSaved: boolean;
  onExportPng?: () => Promise<void> | void;
  exportingPng?: boolean;
}

const MOD_LIST = ['EZ', 'NF', 'HT', 'HR', 'SD', 'DT', 'NC', 'HD', 'FL', 'SO'];

export function toggleModWithConflicts(currentMods: string[], mod: string): string[] {
  const exists = currentMods.includes(mod);
  if (exists) {
    return currentMods.filter((m) => m !== mod);
  }
  let next = [...currentMods];
  // Speed conflicts
  if (mod === 'DT') next = next.filter((m) => m !== 'NC' && m !== 'HT');
  if (mod === 'NC') next = next.filter((m) => m !== 'DT' && m !== 'HT');
  if (mod === 'HT') next = next.filter((m) => m !== 'DT' && m !== 'NC');
  // Difficulty conflicts
  if (mod === 'HR') next = next.filter((m) => m !== 'EZ');
  if (mod === 'EZ') next = next.filter((m) => m !== 'HR');
  // Fail conflicts
  if (mod === 'NF') next = next.filter((m) => m !== 'SD' && m !== 'PF');
  if (mod === 'SD') next = next.filter((m) => m !== 'NF' && m !== 'PF');
  if (mod === 'PF') next = next.filter((m) => m !== 'NF' && m !== 'SD');

  next.push(mod);
  return next;
}

function getGradeColor(grade: string): string {
  switch (grade) {
    case 'SS':
    case 'SSH':
      return '#F59E0B';
    case 'S':
    case 'SH':
      return '#38BDF8';
    case 'A':
      return '#22C55E';
    case 'B':
      return '#3B82F6';
    case 'C':
      return '#A855F7';
    default:
      return '#EF4444';
  }
}

export default function ScoreCalculatorPanel({
  lang,
  decimals,
  showPpBreakdown,
  mode,
  state,
  onChangeState,
  calc,
  loading,
  onSaveScore,
  justSaved,
  onExportPng,
  exportingPng,
}: ScoreCalculatorPanelProps) {
  const t = TRANSLATIONS[lang];
  const [showAdvanced, setShowAdvanced] = useState(false);

  const maxCombo = calc?.maxCombo ?? Math.max(1, state.combo);
  const totalObjects = calc?.objects.total ?? 1000;

  const ppScore = calc?.score.pp ?? 0;
  const ppIfFc = calc?.ifFc.pp ?? 0;

  // Component breakdown bars
  const components =
    mode === 'osu'
      ? [
          { label: t.aimPp, value: calc?.score.ppAim ?? 0, color: 'var(--accent)' },
          { label: t.speedPp, value: calc?.score.ppSpeed ?? 0, color: 'var(--secondary-accent)' },
          { label: t.accPp, value: calc?.score.ppAccuracy ?? 0, color: '#10B981' },
          ...(calc?.score.ppFlashlight
            ? [{ label: t.flPp, value: calc.score.ppFlashlight, color: '#F59E0B' }]
            : []),
        ]
      : [
          { label: t.diffPp, value: calc?.score.ppDifficulty ?? 0, color: 'var(--accent)' },
          ...(calc?.score.ppAccuracy != null
            ? [{ label: t.accPp, value: calc.score.ppAccuracy, color: 'var(--secondary-accent)' }]
            : []),
        ];

  const maxComp = Math.max(1, ...components.map((c) => c.value));

  return (
    <section
      id="calculator"
      className="flex flex-col gap-5 p-5"
      style={{
        backgroundColor: 'var(--bg-surface)',
        border: '1px solid var(--border-hairline)',
        borderRadius: 'var(--radius-card)',
      }}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b" style={{ borderColor: 'var(--border-hairline)' }}>
        <h2 className="text-base font-bold font-display">{t.scoreCalcTitle}</h2>

        {/* Lazer vs Classic ruleset switch */}
        <div
          className="inline-flex items-center gap-1 p-1"
          style={{
            backgroundColor: 'var(--bg-surface-alt)',
            borderRadius: 'var(--radius-control)',
          }}
        >
          <button
            type="button"
            onClick={() => onChangeState((s) => ({ ...s, lazer: true }))}
            className="px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            style={{
              borderRadius: 'calc(var(--radius-control) - 2px)',
              backgroundColor: state.lazer ? 'var(--accent)' : 'transparent',
              color: state.lazer ? 'var(--accent-contrast)' : 'var(--text-secondary)',
            }}
          >
            {t.rulesetLazer}
          </button>
          <button
            type="button"
            onClick={() => onChangeState((s) => ({ ...s, lazer: false }))}
            className="px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            style={{
              borderRadius: 'calc(var(--radius-control) - 2px)',
              backgroundColor: !state.lazer ? 'var(--accent)' : 'transparent',
              color: !state.lazer ? 'var(--accent-contrast)' : 'var(--text-secondary)',
            }}
          >
            {t.rulesetStable}
          </button>
        </div>
      </div>

      {/* Hero PP Result Banner */}
      <div
        className="p-4 flex flex-col gap-3"
        style={{
          backgroundColor: 'var(--bg-surface-alt)',
          border: '1px solid var(--border-strong)',
          borderRadius: 'var(--radius-control)',
        }}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-0.5">
            <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              {t.yourScorePp}
            </span>
            <div className="flex items-baseline gap-2" dir="ltr">
              <span
                className="text-3xl sm:text-4xl font-bold font-mono-tabular tracking-tight"
                style={{ color: 'var(--accent)' }}
              >
                {loading && !calc ? '...' : ppScore.toFixed(decimals)}
              </span>
              <span className="text-sm font-semibold" style={{ color: 'var(--text-secondary)' }}>
                pp
              </span>
            </div>
          </div>

          {/* Grade */}
          <div className="flex flex-col items-end gap-0.5">
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {t.gradeLabel}
            </span>
            <span
              className="text-2xl font-bold font-display leading-none"
              style={{ color: getGradeColor(calc?.score.grade ?? 'SS') }}
            >
              {calc?.score.grade ?? 'SS'}
            </span>
          </div>
        </div>

        {/* If FC + UR + Accuracy */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t text-xs"
          style={{
            borderColor: 'var(--border-hairline)',
            color: 'var(--text-secondary)',
          }}
        >
          <div className="flex items-center gap-1.5">
            <span>{t.ifFcLabel}:</span>
            <span className="font-mono-tabular font-bold" dir="ltr" style={{ color: 'var(--text-primary)' }}>
              {ppIfFc.toFixed(decimals)} pp
            </span>
          </div>

          <div className="flex items-center gap-3 font-mono-tabular" dir="ltr">
            {calc?.score.estimatedUnstableRate != null && (
              <span>
                {t.estUrLabel}: {calc.score.estimatedUnstableRate}
              </span>
            )}
            <span>
              {calc ? `${calc.score.accuracy.toFixed(2)}%` : `${state.accuracy.toFixed(2)}%`}
            </span>
          </div>
        </div>

        {/* Component breakdown bars */}
        {showPpBreakdown && (
          <div className="grid grid-cols-1 gap-2 pt-1">
            {components.map((comp) => (
              <div key={comp.label} className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span style={{ color: 'var(--text-secondary)' }}>{comp.label}</span>
                  <span className="font-mono-tabular font-semibold" dir="ltr" style={{ color: 'var(--text-primary)' }}>
                    {comp.value.toFixed(Math.min(1, decimals))} pp
                  </span>
                </div>
                <div
                  className="h-1.5 w-full overflow-hidden rounded-full"
                  style={{ backgroundColor: 'var(--bg-surface)' }}
                >
                  <div
                    className="h-full rounded-full transition-all duration-200"
                    style={{
                      width: `${Math.min(100, (comp.value / maxComp) * 100)}%`,
                      backgroundColor: comp.color,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Mods Selector */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
            {t.modsLabel}
          </span>
          {state.mods.length > 0 && (
            <button
              type="button"
              onClick={() =>
                onChangeState((s) => ({ ...s, mods: [], clockRate: 1.0 }))
              }
              className="text-xs hover:underline cursor-pointer"
              style={{ color: 'var(--accent)' }}
            >
              {t.clearMods}
            </button>
          )}
        </div>
        <div className="grid grid-cols-5 gap-1.5" dir="ltr">
          {MOD_LIST.map((mod) => {
            const active = state.mods.includes(mod);
            return (
              <button
                key={mod}
                type="button"
                onClick={() =>
                  onChangeState((s) => {
                    const nextMods = toggleModWithConflicts(s.mods, mod);
                    const autoRate =
                      nextMods.includes('DT') || nextMods.includes('NC')
                        ? 1.5
                        : nextMods.includes('HT')
                          ? 0.75
                          : 1.0;
                    return { ...s, mods: nextMods, clockRate: autoRate };
                  })
                }
                className="py-2 text-xs font-bold font-mono-tabular transition-colors cursor-pointer"
                style={{
                  borderRadius: 'var(--radius-control)',
                  backgroundColor: active ? 'var(--accent)' : 'var(--bg-surface-alt)',
                  color: active ? 'var(--accent-contrast)' : 'var(--text-primary)',
                  border: active
                    ? '1px solid transparent'
                    : '1px solid var(--border-hairline)',
                }}
              >
                {mod}
              </button>
            );
          })}
        </div>
      </div>

      {/* Clock Rate / Speed */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between text-xs">
          <span style={{ color: 'var(--text-secondary)' }}>{t.clockRateLabel}</span>
          <div className="flex items-center gap-2" dir="ltr">
            <span className="font-mono-tabular font-semibold" style={{ color: 'var(--text-primary)' }}>
              {state.clockRate.toFixed(2)}x
            </span>
            {Math.abs(state.clockRate - 1) > 0.01 && (
              <button
                type="button"
                onClick={() => onChangeState((s) => ({ ...s, clockRate: 1.0 }))}
                className="text-[11px] hover:underline cursor-pointer"
                style={{ color: 'var(--accent)' }}
              >
                {t.resetRate}
              </button>
            )}
          </div>
        </div>
        <input
          type="range"
          min={0.5}
          max={2.0}
          step={0.05}
          value={state.clockRate}
          onChange={(e) =>
            onChangeState((s) => ({ ...s, clockRate: parseFloat(e.target.value) }))
          }
          className="osu-slider w-full"
          dir="ltr"
        />
      </div>

      {/* Input Mode Switch (Accuracy % vs Hit Counts) */}
      <div
        className="grid grid-cols-2 gap-1 p-1"
        style={{
          backgroundColor: 'var(--bg-surface-alt)',
          borderRadius: 'var(--radius-control)',
        }}
      >
        <button
          type="button"
          onClick={() => onChangeState((s) => ({ ...s, inputMode: 'accuracy' }))}
          className="py-2 px-3 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
          style={{
            borderRadius: 'calc(var(--radius-control) - 2px)',
            backgroundColor: state.inputMode === 'accuracy' ? 'var(--accent)' : 'transparent',
            color:
              state.inputMode === 'accuracy' ? 'var(--accent-contrast)' : 'var(--text-secondary)',
          }}
        >
          {t.inputModeAcc}
        </button>
        <button
          type="button"
          onClick={() =>
            onChangeState((s) => ({
              ...s,
              inputMode: 'counts',
              n300: calc?.score.n300 ?? s.n300,
              n100: calc?.score.n100 ?? s.n100,
              n50: calc?.score.n50 ?? s.n50,
              nGeki: calc?.score.nGeki ?? s.nGeki,
              nKatu: calc?.score.nKatu ?? s.nKatu,
            }))
          }
          className="py-2 px-3 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
          style={{
            borderRadius: 'calc(var(--radius-control) - 2px)',
            backgroundColor: state.inputMode === 'counts' ? 'var(--accent)' : 'transparent',
            color:
              state.inputMode === 'counts' ? 'var(--accent-contrast)' : 'var(--text-secondary)',
          }}
        >
          {t.inputModeCounts}
        </button>
      </div>

      {/* Score Inputs */}
      {state.inputMode === 'accuracy' ? (
        <div className="flex flex-col gap-4">
          {/* Accuracy Slider + Number */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                {t.accuracyLabel}
              </label>
              <div className="flex items-center gap-1" dir="ltr">
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={0.01}
                  value={state.accuracy}
                  onChange={(e) => {
                    const val = Math.min(100, Math.max(0, Number(e.target.value) || 0));
                    onChangeState((s) => ({ ...s, accuracy: val }));
                  }}
                  className="w-20 px-2 py-1 text-xs font-mono-tabular text-end"
                  style={{
                    backgroundColor: 'var(--bg-surface-alt)',
                    border: '1px solid var(--border-strong)',
                    borderRadius: 'var(--radius-control)',
                    color: 'var(--text-primary)',
                  }}
                />
                <span className="text-xs font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
                  %
                </span>
              </div>
            </div>
            <input
              type="range"
              min={70}
              max={100}
              step={0.1}
              value={Math.max(70, state.accuracy)}
              onChange={(e) =>
                onChangeState((s) => ({ ...s, accuracy: parseFloat(e.target.value) }))
              }
              className="osu-slider w-full"
              dir="ltr"
            />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5" dir="ltr">
          {mode === 'mania' && (
            <>
              <CountInput
                label="MAX (320)"
                value={state.nGeki}
                onChange={(v) => onChangeState((s) => ({ ...s, nGeki: v }))}
              />
              <CountInput
                label="200"
                value={state.nKatu}
                onChange={(v) => onChangeState((s) => ({ ...s, nKatu: v }))}
              />
            </>
          )}
          <CountInput
            label={mode === 'fruits' ? 'Fruits' : '300'}
            value={state.n300}
            onChange={(v) => onChangeState((s) => ({ ...s, n300: v }))}
          />
          <CountInput
            label={mode === 'fruits' ? 'Drops' : '100'}
            value={state.n100}
            onChange={(v) => onChangeState((s) => ({ ...s, n100: v }))}
          />
          {mode !== 'taiko' && (
            <CountInput
              label={mode === 'fruits' ? 'Droplets' : '50'}
              value={state.n50}
              onChange={(v) => onChangeState((s) => ({ ...s, n50: v }))}
            />
          )}
        </div>
      )}

      {/* Combo & Misses */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {mode !== 'mania' && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                {t.comboLabel}
              </label>
              <button
                type="button"
                onClick={() => onChangeState((s) => ({ ...s, combo: maxCombo }))}
                className="text-[11px] font-mono-tabular hover:underline cursor-pointer"
                dir="ltr"
                style={{ color: 'var(--accent)' }}
              >
                {t.maxComboShort}: {maxCombo}x
              </button>
            </div>
            <div className="flex items-center gap-2" dir="ltr">
              <input
                type="range"
                min={0}
                max={maxCombo}
                step={1}
                value={Math.min(state.combo, maxCombo)}
                onChange={(e) =>
                  onChangeState((s) => ({ ...s, combo: parseInt(e.target.value, 10) || 0 }))
                }
                className="osu-slider flex-1"
              />
              <input
                type="number"
                min={0}
                max={maxCombo}
                value={Math.min(state.combo, maxCombo)}
                onChange={(e) => {
                  const val = Math.min(maxCombo, Math.max(0, parseInt(e.target.value, 10) || 0));
                  onChangeState((s) => ({ ...s, combo: val }));
                }}
                className="w-16 px-2 py-1 text-xs font-mono-tabular text-end"
                style={{
                  backgroundColor: 'var(--bg-surface-alt)',
                  border: '1px solid var(--border-strong)',
                  borderRadius: 'var(--radius-control)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>
          </div>
        )}

        <div className="flex flex-col gap-2">
          <label className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
            {t.missesLabel}
          </label>
          <div className="flex items-center gap-1.5" dir="ltr">
            <button
              type="button"
              onClick={() =>
                onChangeState((s) => ({ ...s, misses: Math.max(0, s.misses - 1) }))
              }
              className="px-3 py-1.5 text-sm font-bold cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-surface-alt)',
                border: '1px solid var(--border-hairline)',
                borderRadius: 'var(--radius-control)',
                color: 'var(--text-primary)',
              }}
            >
              -
            </button>
            <input
              type="number"
              min={0}
              max={totalObjects}
              value={state.misses}
              onChange={(e) => {
                const val = Math.min(totalObjects, Math.max(0, parseInt(e.target.value, 10) || 0));
                onChangeState((s) => ({ ...s, misses: val }));
              }}
              className="flex-1 min-w-0 px-2 py-1.5 text-xs font-mono-tabular text-center"
              style={{
                backgroundColor: 'var(--bg-surface-alt)',
                border: '1px solid var(--border-strong)',
                borderRadius: 'var(--radius-control)',
                color: 'var(--text-primary)',
              }}
            />
            <button
              type="button"
              onClick={() =>
                onChangeState((s) => ({
                  ...s,
                  misses: Math.min(totalObjects, s.misses + 1),
                }))
              }
              className="px-3 py-1.5 text-sm font-bold cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-surface-alt)',
                border: '1px solid var(--border-hairline)',
                borderRadius: 'var(--radius-control)',
                color: 'var(--text-primary)',
              }}
            >
              +
            </button>
          </div>
        </div>
      </div>

      {/* Collapsible Advanced Map Overrides */}
      <div className="pt-1 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className="w-full flex items-center justify-between py-1.5 text-xs font-medium cursor-pointer"
          style={{ color: 'var(--text-secondary)' }}
        >
          <span>{t.advancedOverrides}</span>
          {showAdvanced ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showAdvanced && (
          <div className="pt-3 flex flex-col gap-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" dir="ltr">
              <OverrideField
                label="AR"
                value={state.customAr}
                placeholder={calc ? String(calc.attributes.ar) : '9'}
                max={11}
                onChange={(v) => onChangeState((s) => ({ ...s, customAr: v }))}
              />
              <OverrideField
                label="CS"
                value={state.customCs}
                placeholder={calc ? String(calc.attributes.cs) : '4'}
                max={10}
                onChange={(v) => onChangeState((s) => ({ ...s, customCs: v }))}
              />
              <OverrideField
                label="OD"
                value={state.customOd}
                placeholder={calc ? String(calc.attributes.od) : '8'}
                max={11}
                onChange={(v) => onChangeState((s) => ({ ...s, customOd: v }))}
              />
              <OverrideField
                label="HP"
                value={state.customHp}
                placeholder={calc ? String(calc.attributes.hp) : '6'}
                max={10}
                onChange={(v) => onChangeState((s) => ({ ...s, customHp: v }))}
              />
            </div>
            <button
              type="button"
              onClick={() =>
                onChangeState((s) => ({
                  ...s,
                  customAr: null,
                  customCs: null,
                  customOd: null,
                  customHp: null,
                }))
              }
              className="self-start inline-flex items-center gap-1.5 text-xs hover:underline cursor-pointer"
              style={{ color: 'var(--accent)' }}
            >
              <RotateCcw className="w-3 h-3" />
              <span>{t.resetOverrides}</span>
            </button>
          </div>
        )}
      </div>

      {/* Save Score + Export PNG Actions */}
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={onSaveScore}
          disabled={!calc}
          className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          style={{
            backgroundColor: 'var(--accent)',
            color: 'var(--accent-contrast)',
            borderRadius: 'var(--radius-control)',
          }}
        >
          {justSaved ? <Check className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
          <span>{justSaved ? t.savedSuccess : t.saveScoreBtn}</span>
        </button>

        {onExportPng && (
          <button
            type="button"
            onClick={onExportPng}
            disabled={!calc || exportingPng}
            className="inline-flex items-center justify-center gap-1.5 py-2.5 px-4 text-sm font-semibold transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
            style={{
              backgroundColor: 'var(--bg-surface-alt)',
              border: '1px solid var(--border-strong)',
              color: 'var(--text-primary)',
              borderRadius: 'var(--radius-control)',
            }}
          >
            <ImageDown className="w-4 h-4" />
            <span>{exportingPng ? t.exportingCard : t.shareCardBtn}</span>
          </button>
        )}
      </div>
    </section>
  );
}

function CountInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
        {label}
      </label>
      <input
        type="number"
        min={0}
        value={value}
        onChange={(e) => onChange(Math.max(0, parseInt(e.target.value, 10) || 0))}
        className="w-full px-2.5 py-1.5 text-xs font-mono-tabular"
        style={{
          backgroundColor: 'var(--bg-surface-alt)',
          border: '1px solid var(--border-strong)',
          borderRadius: 'var(--radius-control)',
          color: 'var(--text-primary)',
        }}
      />
    </div>
  );
}

function OverrideField({
  label,
  value,
  placeholder,
  max,
  onChange,
}: {
  label: string;
  value: number | null;
  placeholder: string;
  max: number;
  onChange: (v: number | null) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
        {label}
      </label>
      <input
        type="number"
        min={0}
        max={max}
        step={0.1}
        value={value ?? ''}
        placeholder={placeholder}
        onChange={(e) => {
          if (e.target.value === '') {
            onChange(null);
          } else {
            const parsed = parseFloat(e.target.value);
            if (Number.isFinite(parsed)) onChange(Math.min(max, Math.max(0, parsed)));
          }
        }}
        className="w-full px-2.5 py-1.5 text-xs font-mono-tabular"
        style={{
          backgroundColor: 'var(--bg-surface-alt)',
          border: '1px solid var(--border-hairline)',
          borderRadius: 'var(--radius-control)',
          color: 'var(--text-primary)',
        }}
      />
    </div>
  );
}
