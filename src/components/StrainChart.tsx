import { useState } from 'react';
import type { StrainBucket } from '../types/osu';

interface StrainChartProps {
  primaryLabel: string;
  secondaryLabel: string;
  buckets: StrainBucket[];
}

function formatSec(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export default function StrainChart({
  primaryLabel,
  secondaryLabel,
  buckets,
}: StrainChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (!buckets || buckets.length < 2) return null;

  const width = 760;
  const height = 160;
  const padX = 8;
  const padY = 14;

  const maxVal = Math.max(
    1,
    ...buckets.map((b) => Math.max(b.primary, b.secondary))
  );

  const toX = (idx: number) =>
    padX + (idx / Math.max(1, buckets.length - 1)) * (width - padX * 2);
  const toY = (val: number) =>
    height - padY - (val / maxVal) * (height - padY * 2);

  const primaryPoints = buckets.map((b, i) => `${toX(i).toFixed(1)},${toY(b.primary).toFixed(1)}`);
  const secondaryPoints = buckets.map(
    (b, i) => `${toX(i).toFixed(1)},${toY(b.secondary).toFixed(1)}`
  );

  const primaryArea = `M ${toX(0).toFixed(1)},${height - padY} L ${primaryPoints.join(' L ')} L ${toX(
    buckets.length - 1
  ).toFixed(1)},${height - padY} Z`;

  const hasSecondary = buckets.some((b) => b.secondary > 0);
  const hovered = hoverIdx !== null ? buckets[hoverIdx] : null;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-4 text-xs" style={{ color: 'var(--text-secondary)' }}>
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-2.5 h-2.5 rounded-xs inline-block"
              style={{ backgroundColor: 'var(--accent)' }}
            />
            <span>{primaryLabel}</span>
          </span>
          {hasSecondary && (
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-xs inline-block"
                style={{ backgroundColor: 'var(--secondary-accent)' }}
              />
              <span>{secondaryLabel}</span>
            </span>
          )}
        </div>
        {hovered && (
          <div className="flex items-center gap-3 font-mono-tabular" dir="ltr">
            <span>{formatSec(hovered.timeSec)}</span>
            <span style={{ color: 'var(--accent)' }}>
              {primaryLabel}: {hovered.primary.toFixed(1)}
            </span>
            {hasSecondary && (
              <span style={{ color: 'var(--secondary-accent)' }}>
                {secondaryLabel}: {hovered.secondary.toFixed(1)}
              </span>
            )}
          </div>
        )}
      </div>

      <div
        className="relative w-full overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-surface-alt)',
          borderRadius: 'var(--radius-control)',
          border: '1px solid var(--border-hairline)',
        }}
      >
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-36 block"
          preserveAspectRatio="none"
          onMouseLeave={() => setHoverIdx(null)}
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
            const idx = Math.round(ratio * (buckets.length - 1));
            setHoverIdx(idx);
          }}
        >
          <defs>
            <linearGradient id="strainAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.32" />
              <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* Subtle horizontal grid lines */}
          {[0.25, 0.5, 0.75].map((r) => (
            <line
              key={r}
              x1={0}
              x2={width}
              y1={padY + r * (height - padY * 2)}
              y2={padY + r * (height - padY * 2)}
              stroke="var(--border-hairline)"
              strokeDasharray="3 4"
              strokeWidth="1"
            />
          ))}

          <path d={primaryArea} fill="url(#strainAreaGrad)" />

          {hasSecondary && (
            <polyline
              fill="none"
              stroke="var(--secondary-accent)"
              strokeWidth="1.75"
              strokeLinejoin="round"
              strokeLinecap="round"
              points={secondaryPoints.join(' ')}
              opacity="0.88"
            />
          )}

          <polyline
            fill="none"
            stroke="var(--accent)"
            strokeWidth="2.2"
            strokeLinejoin="round"
            strokeLinecap="round"
            points={primaryPoints.join(' ')}
          />

          {hoverIdx !== null && (
            <line
              x1={toX(hoverIdx)}
              x2={toX(hoverIdx)}
              y1={0}
              y2={height}
              stroke="var(--text-secondary)"
              strokeWidth="1"
              strokeDasharray="2 2"
            />
          )}
        </svg>
      </div>
    </div>
  );
}
