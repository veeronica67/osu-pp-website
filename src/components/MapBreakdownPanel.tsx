import { ExternalLink, Pause, Play, Music } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { BeatmapSummary, BeatmapsetSummary, CalculationResponse } from '../types/osu';
import { TRANSLATIONS } from '../i18n/translations';
import {
  getDifficultyColor,
  getDifficultyTierLabel,
  type AppSettings,
} from '../settings/appSettings';
import StrainChart from './StrainChart';

interface MapBreakdownPanelProps {
  settings: AppSettings;
  beatmapset: BeatmapsetSummary | null;
  selectedDiff: BeatmapSummary | null;
  onSelectDiff: (diff: BeatmapSummary) => void;
  calc: CalculationResponse | null;
  loading: boolean;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export default function MapBreakdownPanel({
  settings,
  beatmapset,
  selectedDiff,
  onSelectDiff,
  calc,
  loading,
}: MapBreakdownPanelProps) {
  const lang = settings.lang;
  const t = TRANSLATIONS[lang];
  const [coverFailed, setCoverFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    setCoverFailed(false);
    setPlaying(false);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
  }, [beatmapset?.id]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = settings.previewVolume;
    }
  }, [settings.previewVolume]);

  const togglePreview = () => {
    if (!audioRef.current || !beatmapset) return;
    if (playing) {
      audioRef.current.pause();
      setPlaying(false);
    } else {
      audioRef.current.volume = settings.previewVolume;
      audioRef.current
        .play()
        .then(() => setPlaying(true))
        .catch(() => setPlaying(false));
    }
  };

  if (!beatmapset || !selectedDiff) {
    return (
      <section
        id="map-pp"
        className="p-8 text-center"
        style={{
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-hairline)',
          borderRadius: 'var(--radius-card)',
          color: 'var(--text-secondary)',
        }}
      >
        {t.loadingMap}
      </section>
    );
  }

  const displayTitle = settings.useUnicode
    ? beatmapset.title_unicode || beatmapset.title
    : beatmapset.title;
  const displayArtist = settings.useUnicode
    ? beatmapset.artist_unicode || beatmapset.artist
    : beatmapset.artist;

  const sortedDiffs = [...beatmapset.beatmaps].sort((a, b) =>
    settings.diffSortOrder === 'desc'
      ? b.difficulty_rating - a.difficulty_rating
      : a.difficulty_rating - b.difficulty_rating
  );

  const osuLink = `https://osu.ppy.sh/beatmapsets/${beatmapset.id}#${selectedDiff.mode}/${selectedDiff.id}`;
  const effectiveDuration = calc
    ? Math.round(selectedDiff.total_length / Math.max(0.5, calc.clockRate))
    : selectedDiff.total_length;

  const activeStars = calc ? calc.stars : selectedDiff.difficulty_rating;
  const activeDiffColor = getDifficultyColor(activeStars, settings.diffColorStyle);

  const legendStops = [1.5, 2.5, 3.8, 5.0, 6.2, 7.8].map((sr) =>
    getDifficultyColor(sr, settings.diffColorStyle).hex
  );

  return (
    <section
      id="map-pp"
      className="flex flex-col gap-5 p-5"
      style={{
        backgroundColor: 'var(--bg-surface)',
        border: '1px solid var(--border-hairline)',
        borderRadius: 'var(--radius-card)',
      }}
    >
      {/* Beatmapset Cover Header */}
      <div
        className="relative overflow-hidden min-h-[172px] flex flex-col justify-end p-5"
        style={{
          borderRadius: 'var(--radius-control)',
          border: '1px solid var(--border-hairline)',
          backgroundColor: 'var(--bg-surface-alt)',
        }}
      >
        {!coverFailed ? (
          <img
            src={beatmapset.covers['cover@2x'] || beatmapset.covers.cover}
            alt={`${displayArtist} - ${displayTitle}`}
            referrerPolicy="no-referrer"
            onError={() => setCoverFailed(true)}
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : (
          <div
            className="absolute inset-0 flex items-center justify-end p-8 opacity-40"
            style={{
              background:
                'linear-gradient(120deg, var(--accent-soft), var(--secondary-soft))',
            }}
          >
            <Music className="w-20 h-20" style={{ color: 'var(--accent)' }} />
          </div>
        )}

        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/60 to-black/25" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="min-w-0 flex flex-col gap-1">
            <h2 className="text-xl sm:text-2xl font-bold text-white font-display truncate">
              {displayTitle}
            </h2>
            <p className="text-sm text-slate-200 truncate">{displayArtist}</p>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300 pt-1">
              <span>
                {t.mapperLabel}: {beatmapset.creator}
              </span>
              <span aria-hidden="true">·</span>
              <span className="capitalize">{beatmapset.status}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular" dir="ltr">
                {calc ? `${calc.effectiveBpm} BPM` : `${selectedDiff.bpm} BPM`}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular" dir="ltr">
                {formatDuration(effectiveDuration)}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <audio
              ref={audioRef}
              src={beatmapset.preview_url}
              onEnded={() => setPlaying(false)}
              preload="none"
            />
            <button
              type="button"
              onClick={togglePreview}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-white/15 hover:bg-white/25 backdrop-blur-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
              style={{ borderRadius: 'var(--radius-control)' }}
            >
              {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{playing ? t.pausePreview : t.playPreview}</span>
            </button>

            <a
              href={osuLink}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold transition-opacity hover:opacity-90 whitespace-nowrap shrink-0"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-contrast)',
                borderRadius: 'var(--radius-control)',
              }}
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>{t.openOnOsu}</span>
            </a>
          </div>
        </div>
      </div>

      {/* Difficulty selector with easy-to-hard color spectrum */}
      <div className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
            {t.difficulties}
          </span>

          {/* Easy -> Hard Spectrum Legend */}
          <div className="flex items-center gap-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
            <span>{t.easyLabel}</span>
            <span className="inline-flex items-center gap-1" dir="ltr">
              {legendStops.map((hex) => (
                <span
                  key={hex}
                  className="w-2.5 h-2.5 rounded-full inline-block"
                  style={{ backgroundColor: hex }}
                />
              ))}
            </span>
            <span>{t.hardLabel}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {sortedDiffs.map((diff) => {
            const active = diff.id === selectedDiff.id;
            const dColor = getDifficultyColor(diff.difficulty_rating, settings.diffColorStyle);
            const tierLabel = getDifficultyTierLabel(diff.difficulty_rating, lang);

            return (
              <button
                key={diff.id}
                type="button"
                onClick={() => onSelectDiff(diff)}
                title={`${diff.version} · ${diff.difficulty_rating.toFixed(2)}★ (${tierLabel})`}
                className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 max-w-[240px]"
                style={{
                  borderRadius: 'var(--radius-control)',
                  backgroundColor: active ? dColor.hex : dColor.softBg,
                  color: active ? dColor.contrastText : 'var(--text-primary)',
                  border: active ? `1px solid ${dColor.hex}` : `1px solid ${dColor.border}`,
                  boxShadow: active ? `0 0 0 2px ${dColor.softBg}` : 'none',
                }}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{
                    backgroundColor: active ? dColor.contrastText : dColor.hex,
                  }}
                />
                <span className="truncate">{diff.version}</span>
                <span
                  className="font-mono-tabular shrink-0"
                  dir="ltr"
                  style={{
                    color: active ? dColor.contrastText : dColor.hex,
                    fontWeight: 700,
                  }}
                >
                  {diff.difficulty_rating.toFixed(settings.decimals)}★
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Mod-Adjusted Beatmap Specs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
        <SpecCell
          label="Star Rating"
          value={`${activeStars.toFixed(settings.decimals)}★`}
          customColor={activeDiffColor.hex}
        />
        <SpecCell
          label="Max Combo"
          value={calc ? `${calc.maxCombo}x` : `${selectedDiff.max_combo ?? '-'}x`}
        />
        <SpecCell
          label="BPM"
          value={calc ? `${calc.effectiveBpm}` : `${selectedDiff.bpm}`}
        />
        <SpecCell
          label="AR"
          value={calc ? `${calc.attributes.ar}` : `${selectedDiff.ar}`}
        />
        <SpecCell
          label="CS"
          value={calc ? `${calc.attributes.cs}` : `${selectedDiff.cs}`}
        />
        <SpecCell
          label="OD"
          value={calc ? `${calc.attributes.od}` : `${selectedDiff.accuracy}`}
        />
        <SpecCell
          label="HP"
          value={calc ? `${calc.attributes.hp}` : `${selectedDiff.drain}`}
        />
        <SpecCell
          label={t.objectsLabel}
          value={
            calc
              ? `${calc.objects.total}`
              : `${selectedDiff.count_circles + selectedDiff.count_sliders + selectedDiff.count_spinners}`
          }
        />
      </div>

      {/* Objects & Hit Windows detail line (Zero-Pill metadata) */}
      {calc && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 text-xs pt-1"
          style={{ color: 'var(--text-secondary)' }}
        >
          <div className="flex flex-wrap items-center gap-2 font-mono-tabular" dir="ltr">
            <span>
              {t.circlesLabel}: {calc.objects.circles}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {t.slidersLabel}: {calc.objects.sliders}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {t.spinnersLabel}: {calc.objects.spinners}
            </span>
          </div>
          {calc.attributes.greatHitWindow != null && (
            <div className="flex flex-wrap items-center gap-2 font-mono-tabular" dir="ltr">
              <span>{t.hitWindowsLabel}:</span>
              <span>300 ±{calc.attributes.greatHitWindow}ms</span>
              {calc.attributes.okHitWindow != null && (
                <>
                  <span aria-hidden="true">/</span>
                  <span>100 ±{calc.attributes.okHitWindow}ms</span>
                </>
              )}
              {calc.attributes.mehHitWindow != null && (
                <>
                  <span aria-hidden="true">/</span>
                  <span>50 ±{calc.attributes.mehHitWindow}ms</span>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* Full Combo PP Accuracy Table */}
      <div className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
            {t.milestonesTitle}
          </h3>
          {loading && (
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {t.loadingMap}
            </span>
          )}
        </div>

        <div
          className="overflow-x-auto"
          style={{
            border: '1px solid var(--border-hairline)',
            borderRadius: 'var(--radius-control)',
          }}
        >
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr
                style={{
                  backgroundColor: 'var(--bg-surface-alt)',
                  color: 'var(--text-secondary)',
                  borderBottom: '1px solid var(--border-hairline)',
                }}
              >
                <th className="py-2.5 px-3 text-start font-medium">Accuracy</th>
                <th className="py-2.5 px-3 text-end font-medium">Total PP</th>
                <th className="py-2.5 px-3 text-end font-medium">{t.aimPp}</th>
                <th className="py-2.5 px-3 text-end font-medium">{t.speedPp}</th>
                <th className="py-2.5 px-3 text-end font-medium">{t.accPp}</th>
              </tr>
            </thead>
            <tbody className="font-mono-tabular">
              {(calc?.milestones || []).map((row) => (
                <tr
                  key={row.accuracy}
                  className="transition-colors"
                  style={{ borderBottom: '1px solid var(--border-hairline)' }}
                >
                  <td
                    className="py-2.5 px-3 font-semibold"
                    dir="ltr"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {row.accuracy}% {row.accuracy === 100 ? '(SS)' : '(FC)'}
                  </td>
                  <td
                    className="py-2.5 px-3 text-end font-bold"
                    dir="ltr"
                    style={{ color: 'var(--accent)' }}
                  >
                    {row.pp.toFixed(settings.decimals)} pp
                  </td>
                  <td
                    className="py-2.5 px-3 text-end"
                    dir="ltr"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {row.ppAim != null ? row.ppAim.toFixed(Math.min(1, settings.decimals)) : '—'}
                  </td>
                  <td
                    className="py-2.5 px-3 text-end"
                    dir="ltr"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {row.ppSpeed != null
                      ? row.ppSpeed.toFixed(Math.min(1, settings.decimals))
                      : '—'}
                  </td>
                  <td
                    className="py-2.5 px-3 text-end"
                    dir="ltr"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {row.ppAccuracy != null
                      ? row.ppAccuracy.toFixed(Math.min(1, settings.decimals))
                      : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Difficulty Strain Timeline */}
      {settings.showStrainChart && calc?.strains && calc.strains.buckets.length > 1 && (
        <div className="flex flex-col gap-2 pt-1">
          <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
            {t.strainChartTitle}
          </h3>
          <StrainChart
            primaryLabel={calc.strains.primaryLabel}
            secondaryLabel={calc.strains.secondaryLabel}
            buckets={calc.strains.buckets}
          />
        </div>
      )}
    </section>
  );
}

function SpecCell({
  label,
  value,
  customColor,
}: {
  label: string;
  value: string;
  customColor?: string;
}) {
  return (
    <div
      className="px-3 py-2.5 flex flex-col gap-0.5"
      style={{
        backgroundColor: 'var(--bg-surface-alt)',
        border: '1px solid var(--border-hairline)',
        borderRadius: 'var(--radius-control)',
      }}
    >
      <span className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
        {label}
      </span>
      <span
        className="text-sm font-bold font-mono-tabular truncate"
        dir="ltr"
        style={{ color: customColor ?? 'var(--text-primary)' }}
      >
        {value}
      </span>
    </div>
  );
}
