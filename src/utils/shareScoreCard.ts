import type { SavedScoreEntry } from '../types/osu';
import { getDifficultyColor, type DiffColorStyle } from '../settings/appSettings';
import type { ThemeConfig } from '../theme/themeEngine';
import type { Lang } from '../i18n/translations';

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

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}...`).width > maxWidth) {
    cut = cut.slice(0, -1);
  }
  return `${cut}...`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function loadCoverImage(setId: number): Promise<HTMLImageElement | null> {
  if (!setId || setId <= 0) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => resolve(null), 3500);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = `/api/covers/proxy?setId=${setId}`;
  });
}

export async function renderScoreCardBlob(
  entry: SavedScoreEntry,
  theme: ThemeConfig,
  decimals: 0 | 1 | 2,
  diffColorStyle: DiffColorStyle,
  lang: Lang
): Promise<Blob> {
  const width = 1200;
  const height = 630;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }

  // Base background
  ctx.fillStyle = '#0B0E14';
  ctx.fillRect(0, 0, width, height);

  // Beatmap cover backdrop
  const cover = await loadCoverImage(entry.beatmapsetId);
  if (cover) {
    const scale = Math.max(width / cover.width, height / cover.height);
    const dw = cover.width * scale;
    const dh = cover.height * scale;
    ctx.drawImage(cover, (width - dw) / 2, (height - dh) / 2, dw, dh);
  } else {
    const bgGrad = ctx.createLinearGradient(0, 0, width, height);
    bgGrad.addColorStop(0, theme.canvas || '#0B0D12');
    bgGrad.addColorStop(1, theme.surface || '#151926');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);
  }

  // Rich atmospheric scrim
  const scrim = ctx.createLinearGradient(0, 0, 0, height);
  scrim.addColorStop(0, 'rgba(8, 10, 16, 0.72)');
  scrim.addColorStop(0.5, 'rgba(8, 10, 16, 0.80)');
  scrim.addColorStop(1, 'rgba(8, 10, 16, 0.96)');
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, width, height);

  // Outer frame border
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, 28, 28, width - 56, height - 56, 22);
  ctx.stroke();

  // Top Header: Brand + Ruleset + Mode
  ctx.fillStyle = theme.accent || '#EC4899';
  ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('osu!PP Studio', 68, 82);

  const modeLabel =
    entry.mode === 'taiko'
      ? 'Taiko'
      : entry.mode === 'fruits'
        ? 'Catch'
        : entry.mode === 'mania'
          ? 'Mania'
          : 'osu!';
  const rulesetText = `${modeLabel}  ·  ${entry.lazer ? 'osu!lazer' : 'Classic'}`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.font = '600 20px "Plus Jakarta Sans", system-ui, sans-serif';
  const rw = ctx.measureText(rulesetText).width;
  ctx.fillText(rulesetText, width - 68 - rw, 82);

  // Grade Letter on Top-Right / Left side
  const gradeColor = getGradeColor(entry.grade);
  ctx.fillStyle = gradeColor;
  ctx.font = '800 132px "Outfit", "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(entry.grade, 68, 252);

  // Title, Artist, Difficulty next to Grade
  const gradeWidth = Math.max(150, ctx.measureText(entry.grade).width + 42);
  const metaX = 68 + gradeWidth;
  const maxMetaW = width - metaX - 68;

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 42px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(truncateText(ctx, entry.title, maxMetaW), metaX, 178);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.80)';
  ctx.font = '500 26px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(truncateText(ctx, entry.artist, maxMetaW), metaX, 220);

  const diffColor = getDifficultyColor(entry.stars, diffColorStyle).hex;
  const modsStr = entry.mods.length > 0 ? `+${entry.mods.join('')}` : 'NM';
  const rateStr =
    Math.abs(entry.clockRate - 1) > 0.01 &&
    !entry.mods.includes('DT') &&
    !entry.mods.includes('NC') &&
    !entry.mods.includes('HT')
      ? ` (${entry.clockRate.toFixed(2)}x)`
      : '';

  ctx.fillStyle = diffColor;
  ctx.font = '700 25px "JetBrains Mono", monospace';
  const starsText = `${entry.stars.toFixed(decimals)}★`;
  ctx.fillText(starsText, metaX, 266);

  const starsW = ctx.measureText(starsText).width;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.font = '600 24px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(
    truncateText(ctx, `  ·  [${entry.version}]  ·  ${modsStr}${rateStr}`, maxMetaW - starsW),
    metaX + starsW,
    266
  );

  // Divider line
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(68, 326);
  ctx.lineTo(width - 68, 326);
  ctx.stroke();

  // Big PP Readout
  ctx.fillStyle = theme.accent || '#EC4899';
  ctx.font = '800 96px "JetBrains Mono", monospace';
  const ppVal = entry.pp.toFixed(decimals);
  ctx.fillText(ppVal, 68, 452);

  const ppValW = ctx.measureText(ppVal).width;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.font = '700 32px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('pp', 82 + ppValW, 452);

  // If FC sub-note
  const ifFcText =
    lang === 'ar'
      ? `لو كان FC بنفس الدقة: ${entry.ifFcPp.toFixed(decimals)} pp`
      : `If FC at same accuracy: ${entry.ifFcPp.toFixed(decimals)} pp`;
  ctx.fillStyle = theme.secondaryAccent || '#38BDF8';
  ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(ifFcText, 68, 500);

  // Right-side 3 Metric Columns (Accuracy, Combo, Misses)
  const statsStartX = 640;
  const colW = 165;
  const metrics = [
    {
      label: lang === 'ar' ? 'الدقة' : 'Accuracy',
      value: `${entry.accuracy.toFixed(2)}%`,
      color: '#FFFFFF',
    },
    {
      label: lang === 'ar' ? 'الكومبو' : 'Combo',
      value: `${entry.combo}/${entry.maxCombo}x`,
      color: entry.misses === 0 && entry.combo >= entry.maxCombo ? '#22C55E' : '#FFFFFF',
    },
    {
      label: lang === 'ar' ? 'الأخطاء' : 'Misses',
      value: `${entry.misses}`,
      color: entry.misses === 0 ? '#22C55E' : '#F59E0B',
    },
  ];

  metrics.forEach((m, idx) => {
    const cx = statsStartX + idx * colW;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.56)';
    ctx.font = '500 20px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(m.label, cx, 398);

    ctx.fillStyle = m.color;
    ctx.font = '700 34px "JetBrains Mono", monospace';
    ctx.fillText(m.value, cx, 444);
  });

  // Footer Beatmap URL hint
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.font = '500 18px "JetBrains Mono", monospace';
  const footerUrl =
    entry.beatmapId > 0
      ? `https://osu.ppy.sh/beatmapsets/${entry.beatmapsetId}#${entry.mode}/${entry.beatmapId}`
      : 'osu!PP Studio Local Beatmap';
  ctx.fillText(footerUrl, 68, 570);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Could not export score card image'));
    }, 'image/png');
  });
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
