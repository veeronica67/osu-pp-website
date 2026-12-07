import { Search, Link2, Music, Disc, Upload, X, FileCheck2 } from 'lucide-react';
import { useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import type { BeatmapsetSummary } from '../types/osu';
import { TRANSLATIONS } from '../i18n/translations';
import { getDifficultyColor, type AppSettings } from '../settings/appSettings';

interface BeatmapExplorerProps {
  settings: AppSettings;
  query: string;
  onQueryChange: (q: string) => void;
  modeFilter: string;
  onModeFilterChange: (m: string) => void;
  statusFilter: string;
  onStatusFilterChange: (s: string) => void;
  onSubmitSearch: (raw: string) => void;
  beatmapsets: BeatmapsetSummary[];
  selectedSetId: number | null;
  onSelectSet: (set: BeatmapsetSummary) => void;
  loading: boolean;
  error: string | null;
  onUploadFile: (file: File) => void;
  fileLoading: boolean;
  fileNotice: string | null;
  onDismissFileNotice: () => void;
}

const MODES = [
  { id: '', labelKey: 'modeAll' as const },
  { id: '0', labelText: 'osu!' },
  { id: '1', labelText: 'Taiko' },
  { id: '2', labelText: 'Catch' },
  { id: '3', labelText: 'Mania' },
];

const STATUSES = [
  { id: 'ranked', labelKey: 'statusRanked' as const },
  { id: 'loved', labelKey: 'statusLoved' as const },
  { id: 'qualified', labelKey: 'statusQualified' as const },
  { id: 'any', labelKey: 'statusAny' as const },
];

export default function BeatmapExplorer({
  settings,
  query,
  onQueryChange,
  modeFilter,
  onModeFilterChange,
  statusFilter,
  onStatusFilterChange,
  onSubmitSearch,
  beatmapsets,
  selectedSetId,
  onSelectSet,
  loading,
  error,
  onUploadFile,
  fileLoading,
  fileNotice,
  onDismissFileNotice,
}: BeatmapExplorerProps) {
  const t = TRANSLATIONS[settings.lang];
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [draggingOver, setDraggingOver] = useState(false);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSubmitSearch(query);
  };

  const handleFileInput = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadFile(file);
    }
    e.target.value = '';
  };

  const handleDragOver = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    if (!draggingOver) setDraggingOver(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      setDraggingOver(false);
    }
  };

  const handleDrop = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    setDraggingOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      onUploadFile(file);
    }
  };

  return (
    <section
      id="explore"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="flex flex-col gap-5 p-5 transition-colors"
      style={{
        backgroundColor: 'var(--bg-surface)',
        border: draggingOver
          ? '2px dashed var(--accent)'
          : '1px solid var(--border-hairline)',
        borderRadius: 'var(--radius-card)',
      }}
    >
      {/* Search + URL input */}
      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 absolute top-1/2 -translate-y-1/2 pointer-events-none"
              style={{
                insetInlineStart: '14px',
                color: 'var(--text-muted)',
              }}
            />
            <input
              type="text"
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="w-full py-2.5 text-sm outline-none transition-colors"
              style={{
                paddingInlineStart: '40px',
                paddingInlineEnd: '14px',
                backgroundColor: 'var(--bg-surface-alt)',
                border: '1px solid var(--border-strong)',
                borderRadius: 'var(--radius-control)',
                color: 'var(--text-primary)',
              }}
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold transition-opacity hover:opacity-90 disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-contrast)',
              borderRadius: 'var(--radius-control)',
            }}
          >
            <Link2 className="w-4 h-4" />
            <span>{t.searchButton}</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".osr,.osu"
            onChange={handleFileInput}
            className="hidden"
          />
          <button
            type="button"
            disabled={fileLoading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold transition-colors hover:opacity-90 disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
            style={{
              backgroundColor: 'var(--bg-surface-alt)',
              border: '1px solid var(--border-strong)',
              color: 'var(--text-primary)',
              borderRadius: 'var(--radius-control)',
            }}
          >
            <Upload className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            <span>{fileLoading ? t.parsingFile : t.uploadFileBtn}</span>
          </button>
        </div>

        {/* Filters & Hint */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {/* Mode filter */}
            <div
              className="inline-flex items-center gap-1 p-1"
              style={{
                backgroundColor: 'var(--bg-surface-alt)',
                borderRadius: 'var(--radius-control)',
              }}
            >
              {MODES.map((m) => {
                const active = modeFilter === m.id;
                const label = m.labelKey ? t[m.labelKey] : m.labelText;
                return (
                  <button
                    key={m.id || 'all'}
                    type="button"
                    dir={m.labelText ? 'ltr' : undefined}
                    onClick={() => onModeFilterChange(m.id)}
                    className="px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    style={{
                      borderRadius: 'calc(var(--radius-control) - 2px)',
                      backgroundColor: active ? 'var(--accent)' : 'transparent',
                      color: active ? 'var(--accent-contrast)' : 'var(--text-secondary)',
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            {/* Status filter */}
            <div
              className="inline-flex items-center gap-1 p-1"
              style={{
                backgroundColor: 'var(--bg-surface-alt)',
                borderRadius: 'var(--radius-control)',
              }}
            >
              {STATUSES.map((s) => {
                const active = statusFilter === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onStatusFilterChange(s.id)}
                    className="px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    style={{
                      borderRadius: 'calc(var(--radius-control) - 2px)',
                      backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                      color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                      border: active ? '1px solid var(--border-strong)' : '1px solid transparent',
                    }}
                  >
                    {t[s.labelKey]}
                  </button>
                );
              })}
            </div>
          </div>

          <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
            {t.pasteHint} · {t.dropFileHint}
          </span>
        </div>
      </form>

      {fileNotice && (
        <div
          className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs font-medium"
          style={{
            backgroundColor: 'var(--accent-soft)',
            border: '1px solid var(--border-strong)',
            borderRadius: 'var(--radius-control)',
            color: 'var(--text-primary)',
          }}
        >
          <div className="inline-flex items-center gap-2 min-w-0">
            <FileCheck2 className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
            <span className="truncate">{fileNotice}</span>
          </div>
          <button
            type="button"
            onClick={onDismissFileNotice}
            className="p-1 hover:opacity-75 cursor-pointer shrink-0"
            aria-label={t.close}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {error && (
        <div
          className="px-4 py-3 text-xs font-medium"
          style={{
            backgroundColor: 'rgba(220, 38, 38, 0.12)',
            border: '1px solid rgba(220, 38, 38, 0.35)',
            borderRadius: 'var(--radius-control)',
            color: '#FCA5A5',
          }}
        >
          {error}
        </div>
      )}

      {/* Beatmapset cards grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="h-24 animate-pulse"
              style={{
                backgroundColor: 'var(--bg-surface-alt)',
                borderRadius: 'var(--radius-control)',
              }}
            />
          ))}
        </div>
      ) : beatmapsets.length === 0 ? (
        <div className="py-8 text-center text-sm" style={{ color: 'var(--text-secondary)' }}>
          {t.noResults}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {beatmapsets.slice(0, 9).map((set) => {
            const isSelected = set.id === selectedSetId;
            const minSr = set.beatmaps[0]?.difficulty_rating ?? 0;
            const maxSr = set.beatmaps[set.beatmaps.length - 1]?.difficulty_rating ?? 0;

            return (
              <BeatmapCard
                key={set.id}
                set={set}
                settings={settings}
                isSelected={isSelected}
                minSr={minSr}
                maxSr={maxSr}
                onSelect={() => onSelectSet(set)}
              />
            );
          })}
        </div>
      )}
    </section>
  );
}

function BeatmapCard({
  set,
  settings,
  isSelected,
  minSr,
  maxSr,
  onSelect,
}: {
  set: BeatmapsetSummary;
  settings: AppSettings;
  isSelected: boolean;
  minSr: number;
  maxSr: number;
  onSelect: () => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  const displayTitle = settings.useUnicode ? set.title_unicode || set.title : set.title;
  const displayArtist = settings.useUnicode ? set.artist_unicode || set.artist : set.artist;
  const minColor = getDifficultyColor(minSr, settings.diffColorStyle).hex;
  const maxColor = getDifficultyColor(maxSr, settings.diffColorStyle).hex;

  return (
    <button
      type="button"
      onClick={onSelect}
      className="group relative flex items-stretch overflow-hidden text-start transition-transform active:scale-[0.99] cursor-pointer h-24"
      style={{
        backgroundColor: 'var(--bg-surface-alt)',
        border: isSelected
          ? '2px solid var(--accent)'
          : '1px solid var(--border-hairline)',
        borderRadius: 'var(--radius-control)',
      }}
    >
      {/* Thumbnail */}
      <div className="relative w-24 shrink-0 overflow-hidden">
        {!imgFailed ? (
          <img
            src={set.covers.card}
            alt={`${displayArtist} - ${displayTitle}`}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div
            className="w-full h-full flex items-center justify-center"
            style={{
              background:
                'linear-gradient(135deg, var(--accent-soft), var(--secondary-soft))',
            }}
          >
            <Music className="w-6 h-6" style={{ color: 'var(--accent)' }} />
          </div>
        )}
      </div>

      {/* Info (Zero-Pill unboxed metadata) */}
      <div className="flex-1 min-w-0 p-3 flex flex-col justify-between">
        <div className="min-w-0">
          <div
            className="text-sm font-semibold truncate"
            style={{ color: 'var(--text-primary)' }}
          >
            {displayTitle}
          </div>
          <div
            className="text-xs truncate"
            style={{ color: 'var(--text-secondary)' }}
          >
            {displayArtist}
          </div>
        </div>

        <div
          className="flex items-center gap-1.5 text-[11px] truncate"
          style={{ color: 'var(--text-muted)' }}
        >
          <span className="truncate">{set.creator}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-tabular shrink-0 inline-flex items-center gap-1" dir="ltr">
            <span
              className="w-1.5 h-1.5 rounded-full inline-block"
              style={{ backgroundColor: minColor }}
            />
            <span style={{ color: maxColor, fontWeight: 600 }}>
              {minSr === maxSr
                ? `${minSr.toFixed(settings.decimals)}★`
                : `${minSr.toFixed(1)}–${maxSr.toFixed(1)}★`}
            </span>
          </span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1 shrink-0 capitalize">
            <Disc className="w-3 h-3" />
            {set.beatmaps.length}
          </span>
        </div>
      </div>
    </button>
  );
}
