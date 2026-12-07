import { useMemo, useState } from 'react';
import { Trash2, ArrowUpRight, ExternalLink, Music, ImageDown } from 'lucide-react';
import type { OsuMode, SavedScoreEntry } from '../types/osu';
import { TRANSLATIONS, type Lang } from '../i18n/translations';
import {
  getDifficultyColor,
  getDifficultyTierLabel,
  type DiffColorStyle,
} from '../settings/appSettings';
import type { ThemeConfig } from '../theme/themeEngine';
import { renderScoreCardBlob, triggerBlobDownload } from '../utils/shareScoreCard';

interface SavedScoresTrayProps {
  lang: Lang;
  decimals: 0 | 1 | 2;
  diffColorStyle: DiffColorStyle;
  theme: ThemeConfig;
  entries: SavedScoreEntry[];
  onDelete: (id: string) => void;
  onClearAll: () => void;
  onLoadEntry: (entry: SavedScoreEntry) => void;
}

const MODE_LABELS: Record<OsuMode, string> = {
  osu: 'osu!',
  taiko: 'Taiko',
  fruits: 'Catch',
  mania: 'Mania',
};

function getGradeColor(grade: string): string {
  const g = grade.toUpperCase();
  if (g === 'SS' || g === 'X') return '#FACC15';
  if (g === 'SSH' || g === 'XH') return '#E2E8F0';
  if (g === 'S') return '#F59E0B';
  if (g === 'SH') return '#CBD5E1';
  if (g === 'A') return '#22C55E';
  if (g === 'B') return '#38BDF8';
  if (g === 'C') return '#C084FC';
  return '#FB7185';
}

function formatSavedTime(ts: number, lang: Lang): string {
  if (!ts || Number.isNaN(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return lang === 'ar' ? 'الآن' : 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return lang === 'ar' ? `منذ ${diffMin} د` : `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return lang === 'ar' ? `منذ ${diffHr} س` : `${diffHr}h ago`;
  try {
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA' : 'en-US', {
      month: 'short',
      day: 'numeric',
    }).format(new Date(ts));
  } catch {
    return '';
  }
}

interface WeightInfo {
  rank: number;
  weightPct: number;
  weightedPp: number;
}

export default function SavedScoresTray({
  lang,
  decimals,
  diffColorStyle,
  theme,
  entries,
  onDelete,
  onClearAll,
  onLoadEntry,
}: SavedScoresTrayProps) {
  const t = TRANSLATIONS[lang];
  const [sortBy, setSortBy] = useState<'newest' | 'pp'>('newest');

  // Compute osu! profile-style Total Weighted PP (best play per unique beatmapId, weighted by 0.95^idx)
  const { totalWeightedPp, weightById } = useMemo(() => {
    const bestPerMap = new Map<number, SavedScoreEntry>();
    for (const e of entries) {
      const prev = bestPerMap.get(e.beatmapId);
      if (!prev || e.pp > prev.pp) {
        bestPerMap.set(e.beatmapId, e);
      }
    }
    const ranked = [...bestPerMap.values()].sort((a, b) => b.pp - a.pp);
    const mapWeights = new Map<string, WeightInfo>();
    let total = 0;
    ranked.forEach((entry, idx) => {
      const weight = Math.pow(0.95, idx);
      const weightedPp = entry.pp * weight;
      total += weightedPp;
      mapWeights.set(entry.id, {
        rank: idx + 1,
        weightPct: weight * 100,
        weightedPp,
      });
    });
    return { totalWeightedPp: total, weightById: mapWeights };
  }, [entries]);

  const sortedEntries = [...entries].sort((a, b) =>
    sortBy === 'pp' ? b.pp - a.pp : b.createdAt - a.createdAt
  );

  const bestPp = entries.length > 0 ? Math.max(...entries.map((e) => e.pp)) : 0;
  const avgPp =
    entries.length > 0
      ? entries.reduce((sum, e) => sum + e.pp, 0) / entries.length
      : 0;

  return (
    <section
      id="saved"
      className="flex flex-col gap-5 p-5"
      style={{
        backgroundColor: 'var(--bg-surface)',
        border: '1px solid var(--border-hairline)',
        borderRadius: 'var(--radius-card)',
      }}
    >
      {/* Header + Summary Strip + Sort Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-base font-bold font-display">{t.savedScoresTitle}</h2>
          {entries.length > 0 && (
            <div
              className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs"
              style={{ color: 'var(--text-secondary)' }}
            >
              <span className="font-mono-tabular">
                {t.totalWeightedLabel}:{' '}
                <strong dir="ltr" style={{ color: 'var(--accent)' }}>
                  {totalWeightedPp.toFixed(decimals)} pp
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">
                <strong style={{ color: 'var(--text-primary)' }}>{entries.length}</strong>{' '}
                {t.savedCountLabel}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">
                {t.bestPpLabel}:{' '}
                <strong dir="ltr" style={{ color: 'var(--text-primary)' }}>
                  {bestPp.toFixed(decimals)} pp
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">
                {t.avgPpLabel}:{' '}
                <strong dir="ltr" style={{ color: 'var(--text-primary)' }}>
                  {avgPp.toFixed(decimals)} pp
                </strong>
              </span>
            </div>
          )}
        </div>

        {entries.length > 0 && (
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Sort segmented toggle */}
            <div
              className="inline-flex items-center gap-1 p-1"
              style={{
                backgroundColor: 'var(--bg-surface-alt)',
                border: '1px solid var(--border-hairline)',
                borderRadius: 'var(--radius-control)',
              }}
            >
              <button
                type="button"
                onClick={() => setSortBy('newest')}
                className="px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                style={{
                  borderRadius: 'calc(var(--radius-control) - 2px)',
                  backgroundColor: sortBy === 'newest' ? 'var(--accent)' : 'transparent',
                  color: sortBy === 'newest' ? 'var(--accent-contrast)' : 'var(--text-secondary)',
                }}
              >
                {t.sortNewest}
              </button>
              <button
                type="button"
                onClick={() => setSortBy('pp')}
                className="px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                style={{
                  borderRadius: 'calc(var(--radius-control) - 2px)',
                  backgroundColor: sortBy === 'pp' ? 'var(--accent)' : 'transparent',
                  color: sortBy === 'pp' ? 'var(--accent-contrast)' : 'var(--text-secondary)',
                }}
              >
                {t.sortHighestPp}
              </button>
            </div>

            <button
              type="button"
              onClick={onClearAll}
              className="px-3 py-1.5 text-xs font-medium hover:underline cursor-pointer whitespace-nowrap shrink-0"
              style={{ color: 'var(--text-secondary)' }}
            >
              {t.clearSaved}
            </button>
          </div>
        )}
      </div>

      {entries.length === 0 ? (
        <div
          className="py-10 px-4 text-center text-sm"
          style={{
            backgroundColor: 'var(--bg-surface-alt)',
            border: '1px dashed var(--border-strong)',
            borderRadius: 'var(--radius-control)',
            color: 'var(--text-secondary)',
          }}
        >
          {t.savedEmpty}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {sortedEntries.map((entry) => (
            <SavedScoreCard
              key={entry.id}
              entry={entry}
              weightInfo={weightById.get(entry.id) ?? null}
              lang={lang}
              decimals={decimals}
              diffColorStyle={diffColorStyle}
              theme={theme}
              onLoad={() => onLoadEntry(entry)}
              onDelete={() => onDelete(entry.id)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function SavedScoreCard({
  entry,
  weightInfo,
  lang,
  decimals,
  diffColorStyle,
  theme,
  onLoad,
  onDelete,
}: {
  entry: SavedScoreEntry;
  weightInfo: WeightInfo | null;
  lang: Lang;
  decimals: 0 | 1 | 2;
  diffColorStyle: DiffColorStyle;
  theme: ThemeConfig;
  onLoad: () => void;
  onDelete: () => void;
}) {
  const t = TRANSLATIONS[lang];
  // 0 = card@2x.jpg, 1 = cover.jpg, 2 = gradient fallback
  const [imgStage, setImgStage] = useState<0 | 1 | 2>(entry.beatmapsetId > 0 ? 0 : 2);
  const [exporting, setExporting] = useState(false);

  const coverUrl =
    imgStage === 0
      ? `https://assets.ppy.sh/beatmaps/${entry.beatmapsetId}/covers/card@2x.jpg`
      : `https://assets.ppy.sh/beatmaps/${entry.beatmapsetId}/covers/cover.jpg`;

  const diffColor = getDifficultyColor(entry.stars, diffColorStyle);
  const diffTier = getDifficultyTierLabel(entry.stars, lang);
  const gradeColor = getGradeColor(entry.grade);

  const isFc =
    entry.misses === 0 &&
    entry.maxCombo > 0 &&
    entry.combo >= entry.maxCombo;

  const comboPct =
    entry.maxCombo > 0
      ? Math.min(100, Math.max(0, (entry.combo / entry.maxCombo) * 100))
      : 100;

  const ppUpside = entry.ifFcPp - entry.pp;
  const showUpside = !isFc && ppUpside >= 0.5;

  const modsText = entry.mods.length > 0 ? `+${entry.mods.join('')}` : 'NM';
  const showCustomRate =
    Math.abs(entry.clockRate - 1) > 0.01 &&
    !entry.mods.includes('DT') &&
    !entry.mods.includes('NC') &&
    !entry.mods.includes('HT');

  const osuUrl = `https://osu.ppy.sh/beatmapsets/${entry.beatmapsetId}#${entry.mode}/${entry.beatmapId}`;
  const savedTimeText = formatSavedTime(entry.createdAt, lang);

  const handleExportPng = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const blob = await renderScoreCardBlob(entry, theme, decimals, diffColorStyle, lang);
      const safeName = `${entry.beatmapsetId}_${entry.grade}_${Math.round(entry.pp)}pp`;
      triggerBlobDownload(blob, `osuPPStudio_${safeName}.png`);
    } catch {
      // ignore export errors
    } finally {
      setExporting(false);
    }
  };

  return (
    <article
      className="flex flex-col overflow-hidden transition-transform duration-150 hover:-translate-y-0.5"
      style={{
        backgroundColor: 'var(--bg-surface-alt)',
        border: '1px solid var(--border-hairline)',
        borderRadius: 'var(--radius-control)',
      }}
    >
      {/* Beatmap Cover Art Header */}
      <div className="relative h-28 overflow-hidden flex flex-col justify-between p-3.5">
        {imgStage < 2 ? (
          <img
            src={coverUrl}
            alt={`${entry.artist} - ${entry.title}`}
            referrerPolicy="no-referrer"
            onError={() => setImgStage((s) => (s === 0 ? 1 : 2))}
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : (
          <div
            className="absolute inset-0 flex items-center justify-center"
            style={{
              background:
                'linear-gradient(135deg, var(--accent-soft), var(--secondary-soft))',
            }}
          >
            <Music className="w-8 h-8 opacity-60" style={{ color: 'var(--accent)' }} />
          </div>
        )}

        {/* Measured Scrim for 4.5:1+ WCAG Contrast */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(to top, rgba(8, 10, 16, 0.94) 0%, rgba(8, 10, 16, 0.56) 55%, rgba(8, 10, 16, 0.34) 100%)',
          }}
        />

        {/* Top Meta Overlay (Unboxed Typography) */}
        <div className="relative z-10 flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="font-display font-extrabold text-base leading-none tracking-tight shrink-0"
              dir="ltr"
              style={{ color: gradeColor }}
            >
              {entry.grade}
            </span>
            <span className="text-white/40" aria-hidden="true">
              ·
            </span>
            <span className="text-[11px] font-semibold text-white/90 shrink-0" dir="ltr">
              {MODE_LABELS[entry.mode] || 'osu!'}
            </span>
            <span className="text-white/40" aria-hidden="true">
              ·
            </span>
            <span className="text-[11px] text-white/80 truncate" dir="ltr">
              {entry.lazer ? 'osu!lazer' : 'Classic'}
            </span>
          </div>

          {savedTimeText && (
            <span className="text-[11px] text-white/75 font-mono-tabular shrink-0">
              {savedTimeText}
            </span>
          )}
        </div>

        {/* Bottom Song Title + Artist & Difficulty Overlay */}
        <div className="relative z-10 min-w-0">
          <h3 className="text-sm font-bold text-white truncate leading-snug">
            {entry.title}
          </h3>
          <p className="text-xs text-white/80 truncate">
            <span>{entry.artist}</span>
            <span className="mx-1.5 text-white/45" aria-hidden="true">
              ·
            </span>
            <span className="font-medium text-white/95">[{entry.version}]</span>
          </p>
        </div>
      </div>

      {/* Primary PP + Star Rating + Mods Summary Row */}
      <div className="px-3.5 pt-3 pb-2.5 flex items-baseline justify-between gap-3">
        <div className="flex flex-col gap-0.5 min-w-0">
          <div className="flex items-baseline gap-1.5" dir="ltr">
            <span
              className="text-2xl font-bold font-mono-tabular tracking-tight leading-none"
              style={{ color: 'var(--accent)' }}
            >
              {entry.pp.toFixed(decimals)}
            </span>
            <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              pp
            </span>
          </div>
          {weightInfo && (
            <span
              className="text-[10px] font-mono-tabular"
              dir="ltr"
              style={{ color: 'var(--text-muted)' }}
            >
              #{weightInfo.rank} · {weightInfo.weightPct.toFixed(0)}% → +
              {weightInfo.weightedPp.toFixed(Math.min(1, decimals))} pp
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-x-2 gap-y-0.5 text-xs">
          <span
            className="font-mono-tabular font-bold inline-flex items-center gap-1 whitespace-nowrap"
            dir="ltr"
            style={{ color: diffColor.hex }}
          >
            <span>{entry.stars.toFixed(decimals)}★</span>
            <span className="text-[11px] font-medium opacity-90">({diffTier})</span>
          </span>
          <span style={{ color: 'var(--text-muted)' }} aria-hidden="true">
            ·
          </span>
          <span
            className="font-mono-tabular font-semibold whitespace-nowrap"
            dir="ltr"
            style={{ color: 'var(--text-primary)' }}
          >
            {modsText}
            {showCustomRate ? ` ${entry.clockRate.toFixed(2)}x` : ''}
          </span>
        </div>
      </div>

      {/* 4-Column Score Details Row */}
      <div
        className="px-3.5 py-2.5 grid grid-cols-4 gap-2 text-xs"
        style={{ borderTop: '1px solid var(--border-hairline)' }}
      >
        <div className="flex flex-col gap-0.5 min-w-0">
          <span className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
            {t.accuracyLabel}
          </span>
          <span
            className="font-mono-tabular font-semibold truncate"
            dir="ltr"
            style={{ color: 'var(--text-primary)' }}
          >
            {entry.accuracy.toFixed(2)}%
          </span>
        </div>

        <div className="flex flex-col gap-0.5 min-w-0">
          <span className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
            {t.comboLabel}
          </span>
          <span
            className="font-mono-tabular font-semibold truncate"
            dir="ltr"
            style={{ color: isFc ? '#22C55E' : 'var(--text-primary)' }}
          >
            {entry.combo}/{entry.maxCombo}x
          </span>
        </div>

        <div className="flex flex-col gap-0.5 min-w-0">
          <span className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
            {t.missesLabel}
          </span>
          <span
            className="font-mono-tabular font-semibold truncate"
            dir="ltr"
            style={{
              color:
                entry.misses === 0
                  ? '#22C55E'
                  : entry.misses <= 2
                    ? '#F59E0B'
                    : '#F43F5E',
            }}
          >
            {entry.misses === 0 && isFc ? t.fcTag : `${entry.misses}m`}
          </span>
        </div>

        <div className="flex flex-col gap-0.5 min-w-0">
          <span className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
            {t.ifFcLabel}
          </span>
          <span
            className="font-mono-tabular font-semibold truncate"
            dir="ltr"
            style={{ color: showUpside ? 'var(--secondary-accent)' : 'var(--text-secondary)' }}
          >
            {entry.ifFcPp.toFixed(decimals)}
            {showUpside ? ` (+${ppUpside.toFixed(0)})` : ' pp'}
          </span>
        </div>
      </div>

      {/* Combo Reach Progress Line */}
      <div className="px-3.5 pb-2.5 flex items-center gap-2">
        <span className="text-[10px] shrink-0" style={{ color: 'var(--text-muted)' }}>
          {t.comboProgressLabel}
        </span>
        <div
          className="flex-1 h-1.5 overflow-hidden"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderRadius: '999px',
          }}
        >
          <div
            className="h-full transition-all"
            style={{
              width: `${comboPct}%`,
              backgroundColor: isFc ? '#22C55E' : diffColor.hex,
              borderRadius: '999px',
            }}
          />
        </div>
        <span
          className="text-[10px] font-mono-tabular shrink-0"
          dir="ltr"
          style={{ color: 'var(--text-muted)' }}
        >
          {Math.round(comboPct)}%
        </span>
      </div>

      {/* Action Footer */}
      <div
        className="px-3.5 py-2.5 flex items-center justify-between gap-2 mt-auto"
        style={{
          borderTop: '1px solid var(--border-hairline)',
          backgroundColor: 'var(--bg-surface)',
        }}
      >
        <button
          type="button"
          onClick={onLoad}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold transition-opacity hover:opacity-90 cursor-pointer whitespace-nowrap shrink-0"
          style={{
            backgroundColor: 'var(--accent)',
            color: 'var(--accent-contrast)',
            borderRadius: 'calc(var(--radius-control) - 2px)',
          }}
        >
          <ArrowUpRight className="w-3.5 h-3.5" />
          <span>{t.loadInCalc}</span>
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleExportPng}
            disabled={exporting}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium hover:opacity-80 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
            style={{
              backgroundColor: 'var(--bg-surface-alt)',
              border: '1px solid var(--border-hairline)',
              borderRadius: 'calc(var(--radius-control) - 2px)',
              color: 'var(--text-primary)',
            }}
          >
            <ImageDown className="w-3 h-3" />
            <span>{exporting ? t.exportingCard : t.shareCardBtn}</span>
          </button>

          {entry.beatmapId > 0 && (
            <a
              href={osuUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium hover:opacity-80 whitespace-nowrap shrink-0"
              style={{
                backgroundColor: 'var(--bg-surface-alt)',
                border: '1px solid var(--border-hairline)',
                borderRadius: 'calc(var(--radius-control) - 2px)',
                color: 'var(--text-secondary)',
              }}
            >
              <ExternalLink className="w-3 h-3" />
              <span>{t.openMapLink}</span>
            </a>
          )}

          <button
            type="button"
            onClick={onDelete}
            className="p-1.5 hover:opacity-80 cursor-pointer shrink-0"
            style={{
              color: 'var(--text-muted)',
              borderRadius: 'calc(var(--radius-control) - 2px)',
            }}
            aria-label={t.deleteRow}
            title={t.deleteRow}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </article>
  );
}
