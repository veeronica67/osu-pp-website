import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  Beatmap,
  BeatmapAttributesBuilder,
  Difficulty,
  GameMode,
  Performance,
} from 'rosu-pp-js';
import type {
  AccuracyMilestone,
  BeatmapSummary,
  BeatmapsetSummary,
  CalculationRequest,
  CalculationResponse,
  OsuMode,
  StrainBucket,
} from './src/types/osu.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const OSU_BASE = 'https://osu.ppy.sh';
const ALLOWED_MODS = new Set([
  'EZ',
  'NF',
  'HT',
  'HR',
  'SD',
  'PF',
  'DT',
  'NC',
  'HD',
  'FL',
  'SO',
  'RX',
  'AP',
  'TD',
  'CL',
]);

// Bounded LRU caches in memory
const osuFileCache = new Map<number, string>();
const beatmapsetCache = new Map<number, { data: BeatmapsetSummary; ts: number }>();

function cacheGetOsu(id: number): string | undefined {
  const hit = osuFileCache.get(id);
  if (hit !== undefined) {
    osuFileCache.delete(id);
    osuFileCache.set(id, hit);
  }
  return hit;
}

function cacheSetOsu(id: number, content: string): void {
  if (osuFileCache.size >= 120) {
    const oldest = osuFileCache.keys().next().value;
    if (oldest !== undefined) osuFileCache.delete(oldest);
  }
  osuFileCache.set(id, content);
}

function cacheGetSet(id: number): BeatmapsetSummary | undefined {
  const hit = beatmapsetCache.get(id);
  if (!hit) return undefined;
  if (Date.now() - hit.ts > 10 * 60 * 1000) {
    beatmapsetCache.delete(id);
    return undefined;
  }
  return hit.data;
}

function cacheSetSet(id: number, data: BeatmapsetSummary): void {
  if (beatmapsetCache.size >= 60) {
    const oldest = beatmapsetCache.keys().next().value;
    if (oldest !== undefined) beatmapsetCache.delete(oldest);
  }
  beatmapsetCache.set(id, { data, ts: Date.now() });
}

function normalizeBeatmapset(raw: Record<string, any>): BeatmapsetSummary {
  const beatmapsRaw = Array.isArray(raw.beatmaps) ? raw.beatmaps : [];
  const beatmaps: BeatmapSummary[] = beatmapsRaw
    .map((b: Record<string, any>) => ({
      id: Number(b.id),
      beatmapset_id: Number(b.beatmapset_id || raw.id),
      difficulty_rating: Number(b.difficulty_rating || 0),
      mode: (b.mode || 'osu') as OsuMode,
      mode_int: Number(b.mode_int ?? 0),
      status: String(b.status || raw.status || 'ranked'),
      total_length: Number(b.total_length || 0),
      hit_length: Number(b.hit_length || 0),
      version: String(b.version || 'Normal'),
      accuracy: Number(b.accuracy || 0),
      ar: Number(b.ar || 0),
      bpm: Number(b.bpm || raw.bpm || 0),
      cs: Number(b.cs || 0),
      drain: Number(b.drain || 0),
      max_combo: b.max_combo != null ? Number(b.max_combo) : null,
      count_circles: Number(b.count_circles || 0),
      count_sliders: Number(b.count_sliders || 0),
      count_spinners: Number(b.count_spinners || 0),
      passcount: Number(b.passcount || 0),
      playcount: Number(b.playcount || 0),
      url: String(b.url || `https://osu.ppy.sh/beatmaps/${b.id}`),
    }))
    .sort((a, b) => a.difficulty_rating - b.difficulty_rating);

  const previewRaw = String(raw.preview_url || '');
  const previewUrl = previewRaw.startsWith('//')
    ? `https:${previewRaw}`
    : previewRaw || `https://b.ppy.sh/preview/${raw.id}.mp3`;

  const rawCovers = raw.covers || {};
  return {
    id: Number(raw.id),
    artist: String(raw.artist || ''),
    artist_unicode: String(raw.artist_unicode || raw.artist || ''),
    title: String(raw.title || ''),
    title_unicode: String(raw.title_unicode || raw.title || ''),
    creator: String(raw.creator || ''),
    user_id: Number(raw.user_id || 0),
    status: String(raw.status || 'ranked'),
    bpm: Number(raw.bpm || 0),
    play_count: Number(raw.play_count || 0),
    favourite_count: Number(raw.favourite_count || 0),
    preview_url: previewUrl,
    source: String(raw.source || ''),
    tags: String(raw.tags || ''),
    covers: {
      cover: String(rawCovers.cover || `https://assets.ppy.sh/beatmaps/${raw.id}/covers/cover.jpg`),
      'cover@2x': String(
        rawCovers['cover@2x'] ||
          rawCovers.cover ||
          `https://assets.ppy.sh/beatmaps/${raw.id}/covers/cover@2x.jpg`
      ),
      card: String(rawCovers.card || `https://assets.ppy.sh/beatmaps/${raw.id}/covers/card.jpg`),
      'card@2x': String(
        rawCovers['card@2x'] ||
          rawCovers.card ||
          `https://assets.ppy.sh/beatmaps/${raw.id}/covers/card@2x.jpg`
      ),
      list: String(rawCovers.list || `https://assets.ppy.sh/beatmaps/${raw.id}/covers/list.jpg`),
      slimcover: String(
        rawCovers.slimcover || `https://assets.ppy.sh/beatmaps/${raw.id}/covers/slimcover.jpg`
      ),
    },
    beatmaps,
  };
}

async function fetchJsonSafe(url: string, headers: Record<string, string>): Promise<any> {
  const response = await fetch(url, { headers });
  const text = await response.text();
  const trimmed = text.trim();
  if (!response.ok) {
    throw new Error(`Upstream returned HTTP ${response.status}`);
  }
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) {
    throw new Error('Upstream returned non-JSON response');
  }
  return JSON.parse(trimmed);
}

async function fetchOsuBeatmapsetById(setId: number): Promise<BeatmapsetSummary> {
  const cached = cacheGetSet(setId);
  if (cached) return cached;

  // Try osu.direct API v2 first (fast JSON, no HTML scraping)
  try {
    const parsed = await fetchJsonSafe(`https://osu.direct/api/v2/s/${setId}`, {
      'User-Agent': 'osuPPStudio/1.0',
      Accept: 'application/json',
    });
    if (parsed && parsed.id) {
      const normalized = normalizeBeatmapset(parsed);
      cacheSetSet(setId, normalized);
      return normalized;
    }
  } catch {
    // Fallback to osu.ppy.sh HTML embedded JSON
  }

  const targetUrl = `${OSU_BASE}/beatmapsets/${setId}`;
  const response = await fetch(targetUrl, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36',
      Accept: 'text/html,application/xhtml+xml',
    },
  });
  if (!response.ok) {
    throw new Error(`Beatmapset ${setId} not found (HTTP ${response.status})`);
  }
  const html = await response.text();
  const match = html.match(
    /<script\s+id=["']json-beatmapset["']\s+type=["']application\/json["']>([\s\S]*?)<\/script>/i
  );
  if (!match || !match[1]) {
    throw new Error('Could not parse beatmapset metadata from osu.ppy.sh');
  }
  const parsed = JSON.parse(match[1]);
  const normalized = normalizeBeatmapset(parsed);
  cacheSetSet(setId, normalized);
  return normalized;
}

async function resolveBeatmapIdToSetId(beatmapId: number): Promise<{ setId: number; beatmapId: number }> {
  try {
    const parsed = await fetchJsonSafe(`https://osu.direct/api/v2/b/${beatmapId}`, {
      'User-Agent': 'osuPPStudio/1.0',
      Accept: 'application/json',
    });
    if (parsed && parsed.beatmapset_id) {
      return { setId: Number(parsed.beatmapset_id), beatmapId };
    }
  } catch {
    // Fallback to osu.ppy.sh redirect
  }

  const response = await fetch(`${OSU_BASE}/beatmaps/${beatmapId}`, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36',
      Accept: 'text/html,application/xhtml+xml',
    },
    redirect: 'follow',
  });
  if (!response.ok) {
    throw new Error(`Beatmap ${beatmapId} not found (HTTP ${response.status})`);
  }
  const finalUrl = response.url;
  const setMatch = finalUrl.match(/\/beatmapsets\/(\d+)/);
  if (setMatch) {
    return { setId: Number(setMatch[1]), beatmapId };
  }
  const html = await response.text();
  const jsonMatch = html.match(
    /<script\s+id=["']json-beatmapset["']\s+type=["']application\/json["']>([\s\S]*?)<\/script>/i
  );
  if (jsonMatch && jsonMatch[1]) {
    const parsed = JSON.parse(jsonMatch[1]);
    if (parsed.id) {
      return { setId: Number(parsed.id), beatmapId };
    }
  }
  throw new Error('Could not resolve beatmap ID to beatmapset');
}

let nextLocalOsuId = -100;

function parseOsuFileMetadata(content: string): {
  title: string;
  titleUnicode: string;
  artist: string;
  artistUnicode: string;
  creator: string;
  version: string;
  beatmapId: number;
  beatmapSetId: number;
  hp: number;
  cs: number;
  od: number;
  ar: number;
  bpm: number;
  totalLength: number;
} {
  const lines = content.split(/\r?\n/);
  let section = '';
  const meta: Record<string, string> = {};
  const diff: Record<string, string> = {};
  let firstTimingBpm = 120;
  let foundRedTiming = false;
  let minTimeMs = Infinity;
  let maxTimeMs = 0;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('//')) continue;
    if (line.startsWith('[') && line.endsWith(']')) {
      section = line;
      continue;
    }
    if (section === '[Metadata]' || section === '[Difficulty]') {
      const idx = line.indexOf(':');
      if (idx > 0) {
        const k = line.slice(0, idx).trim();
        const v = line.slice(idx + 1).trim();
        if (section === '[Metadata]') meta[k] = v;
        else diff[k] = v;
      }
    } else if (section === '[TimingPoints]' && !foundRedTiming) {
      const parts = line.split(',');
      if (parts.length >= 2) {
        const beatLen = Number(parts[1]);
        const uninherited = parts.length >= 7 ? parts[6] !== '0' : beatLen > 0;
        if (uninherited && Number.isFinite(beatLen) && beatLen > 0) {
          firstTimingBpm = Math.round((60000 / beatLen) * 10) / 10;
          foundRedTiming = true;
        }
      }
    } else if (section === '[HitObjects]') {
      const parts = line.split(',');
      if (parts.length >= 3) {
        const t = Number(parts[2]);
        if (Number.isFinite(t)) {
          if (t < minTimeMs) minTimeMs = t;
          if (t > maxTimeMs) maxTimeMs = t;
        }
      }
    }
  }

  const parsedMapId = Number(meta.BeatmapID);
  const parsedSetId = Number(meta.BeatmapSetID);
  const od = Number(diff.OverallDifficulty ?? 5);
  const ar = Number(diff.ApproachRate ?? od);
  const totalLength =
    Number.isFinite(minTimeMs) && maxTimeMs > minTimeMs
      ? Math.max(1, Math.round(maxTimeMs / 1000))
      : 120;

  return {
    title: meta.Title || 'Local Beatmap',
    titleUnicode: meta.TitleUnicode || meta.Title || 'Local Beatmap',
    artist: meta.Artist || 'Unknown Artist',
    artistUnicode: meta.ArtistUnicode || meta.Artist || 'Unknown Artist',
    creator: meta.Creator || 'Local Mapper',
    version: meta.Version || 'Normal',
    beatmapId: Number.isInteger(parsedMapId) && parsedMapId > 0 ? parsedMapId : 0,
    beatmapSetId: Number.isInteger(parsedSetId) && parsedSetId > 0 ? parsedSetId : 0,
    hp: Number.isFinite(Number(diff.HPDrainRate)) ? Number(diff.HPDrainRate) : 5,
    cs: Number.isFinite(Number(diff.CircleSize)) ? Number(diff.CircleSize) : 4,
    od: Number.isFinite(od) ? od : 5,
    ar: Number.isFinite(ar) ? ar : 5,
    bpm: firstTimingBpm,
    totalLength,
  };
}

async function fetchOsuFile(beatmapId: number): Promise<string> {
  const cached = cacheGetOsu(beatmapId);
  if (cached) return cached;
  if (beatmapId < 0) {
    throw new Error('Local beatmap file expired from session cache. Please upload it again.');
  }

  const sources = [
    `${OSU_BASE}/osu/${beatmapId}`,
    `https://osu.direct/api/osu/${beatmapId}`,
  ];

  for (const url of sources) {
    try {
      const response = await fetch(url, {
        headers: {
          'User-Agent': 'osuPPStudio/1.0',
        },
      });
      if (!response.ok) continue;
      const text = await response.text();
      if (text.includes('osu file format') || text.includes('[HitObjects]')) {
        cacheSetOsu(beatmapId, text);
        return text;
      }
    } catch {
      // try next mirror
    }
  }

  throw new Error(`Failed to fetch .osu file for beatmap ${beatmapId}`);
}

function parseOsuInput(rawInput: string): { kind: 'set' | 'map'; id: number; selectedMapId?: number } | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  if (/^\d+$/.test(trimmed)) {
    const num = Number(trimmed);
    if (num > 0 && num < 100_000_000) {
      return { kind: 'set', id: num };
    }
    return null;
  }

  let url: URL;
  try {
    url = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }

  if (url.hostname !== 'osu.ppy.sh' && url.hostname !== 'old.ppy.sh') {
    return null;
  }

  const setWithHash = url.pathname.match(/^\/beatmapsets\/(\d+)/);
  if (setWithHash) {
    const setId = Number(setWithHash[1]);
    const hashMatch = url.hash.match(/\/(\d+)$/);
    const selectedMapId = hashMatch ? Number(hashMatch[1]) : undefined;
    return { kind: 'set', id: setId, selectedMapId };
  }

  const mapMatch = url.pathname.match(/^\/(?:beatmaps|b)\/(\d+)/);
  if (mapMatch) {
    return { kind: 'map', id: Number(mapMatch[1]) };
  }

  const sMatch = url.pathname.match(/^\/s\/(\d+)/);
  if (sMatch) {
    return { kind: 'set', id: Number(sMatch[1]) };
  }

  return null;
}

function sanitizeMods(mods: unknown): string[] {
  if (!Array.isArray(mods)) return [];
  const unique: string[] = [];
  for (const m of mods) {
    if (typeof m === 'string') {
      const upper = m.trim().toUpperCase();
      if (ALLOWED_MODS.has(upper) && !unique.includes(upper)) {
        unique.push(upper);
      }
    }
  }
  return unique;
}

function modeIntToOsuMode(modeInt: number): OsuMode {
  switch (modeInt) {
    case GameMode.Taiko:
      return 'taiko';
    case GameMode.Catch:
      return 'fruits';
    case GameMode.Mania:
      return 'mania';
    default:
      return 'osu';
  }
}

function computeAccuracyFromCounts(
  modeInt: number,
  n300: number,
  n100: number,
  n50: number,
  misses: number,
  nGeki: number,
  nKatu: number,
  lazer: boolean
): number {
  if (modeInt === GameMode.Osu) {
    const total = n300 + n100 + n50 + misses;
    if (total === 0) return 100;
    return ((n300 * 300 + n100 * 100 + n50 * 50) / (total * 300)) * 100;
  }
  if (modeInt === GameMode.Taiko) {
    const total = n300 + n100 + misses;
    if (total === 0) return 100;
    return ((n300 + 0.5 * n100) / total) * 100;
  }
  if (modeInt === GameMode.Catch) {
    const total = n300 + n100 + n50 + misses + nKatu;
    if (total === 0) return 100;
    return ((n300 + n100 + n50) / total) * 100;
  }
  // Mania
  const total = nGeki + n300 + nKatu + n100 + n50 + misses;
  if (total === 0) return 100;
  const maxWeight = lazer ? 305 : 300;
  const gekiWeight = lazer ? 305 : 300;
  return (
    ((nGeki * gekiWeight + n300 * 300 + nKatu * 200 + n100 * 100 + n50 * 50) /
      (total * maxWeight)) *
    100
  );
}

function computeGrade(
  modeInt: number,
  accuracy: number,
  n300: number,
  n100: number,
  n50: number,
  misses: number,
  mods: string[]
): string {
  const hasSilver = mods.includes('HD') || mods.includes('FL');
  if (modeInt === GameMode.Osu) {
    const total = n300 + n100 + n50 + misses;
    if (misses === 0 && n100 === 0 && n50 === 0 && accuracy >= 99.995) {
      return hasSilver ? 'SSH' : 'SS';
    }
    const ratio300 = total > 0 ? n300 / total : 1;
    const ratio50 = total > 0 ? n50 / total : 0;
    if (ratio300 > 0.9 && ratio50 <= 0.01 && misses === 0) {
      return hasSilver ? 'SH' : 'S';
    }
    if ((ratio300 > 0.8 && misses === 0) || ratio300 > 0.9) return 'A';
    if ((ratio300 > 0.7 && misses === 0) || ratio300 > 0.8) return 'B';
    if (ratio300 > 0.6) return 'C';
    return 'D';
  }
  if (accuracy >= 99.995 && misses === 0) return hasSilver ? 'SSH' : 'SS';
  if (accuracy >= 95 && misses === 0) return hasSilver ? 'SH' : 'S';
  if (accuracy >= 90) return 'A';
  if (accuracy >= 80) return 'B';
  if (accuracy >= 70) return 'C';
  return 'D';
}

function downsampleStrains(
  primaryArr: Float64Array | undefined,
  secondaryArr: Float64Array | undefined,
  sectionLengthMs: number,
  clockRate: number
): StrainBucket[] {
  const len = Math.max(primaryArr?.length ?? 0, secondaryArr?.length ?? 0);
  if (len === 0) return [];
  const targetBuckets = 72;
  const step = Math.max(1, Math.ceil(len / targetBuckets));
  const buckets: StrainBucket[] = [];

  for (let i = 0; i < len; i += step) {
    let maxP = 0;
    let maxS = 0;
    const end = Math.min(len, i + step);
    for (let j = i; j < end; j++) {
      const p = primaryArr?.[j] ?? 0;
      const s = secondaryArr?.[j] ?? 0;
      if (p > maxP) maxP = p;
      if (s > maxS) maxS = s;
    }
    const timeSec = Math.round(((i * sectionLengthMs) / 1000) / clockRate);
    buckets.push({
      timeSec,
      primary: Number(maxP.toFixed(2)),
      secondary: Number(maxS.toFixed(2)),
      total: Number((maxP + maxS).toFixed(2)),
    });
  }
  return buckets;
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function safeFree(obj: { free?: () => void; __wbg_ptr?: number } | null | undefined): void {
  if (!obj) return;
  try {
    if (typeof obj.__wbg_ptr === 'number' && obj.__wbg_ptr === 0) return;
    obj.free?.();
  } catch {
    // ignore already-freed WASM pointers
  }
}

async function startServer() {
  const app = express();

  app.post('/api/osu-file/import', express.json({ limit: '2mb' }), (req, res) => {
    const rawContent = typeof req.body?.content === 'string' ? req.body.content : '';
    if (
      rawContent.length < 32 ||
      (!rawContent.includes('osu file format') && !rawContent.includes('[HitObjects]'))
    ) {
      res.status(400).json({ error: 'Invalid .osu beatmap file.' });
      return;
    }

    let map: Beatmap | null = null;
    let diffCalc: Difficulty | null = null;
    let diffAttrs: ReturnType<Difficulty['calculate']> | null = null;
    try {
      map = new Beatmap(rawContent);
      if (map.isSuspicious()) {
        res.status(422).json({ error: 'Beatmap is flagged as suspicious for calculation' });
        return;
      }
      diffCalc = new Difficulty({ mods: [], lazer: true });
      diffAttrs = diffCalc.calculate(map);

      const meta = parseOsuFileMetadata(rawContent);
      const localBeatmapId = nextLocalOsuId--;
      if (nextLocalOsuId < -100_000_000) nextLocalOsuId = -100;
      cacheSetOsu(localBeatmapId, rawContent);

      const setId = meta.beatmapSetId > 0 ? meta.beatmapSetId : Math.abs(localBeatmapId);
      const modeInt = diffAttrs.mode;
      const mode = modeIntToOsuMode(modeInt);
      const bpm = Number((map.bpm || meta.bpm || 120).toFixed(1));
      const stars = Number((diffAttrs.stars || 0).toFixed(2));
      const maxCombo = diffAttrs.maxCombo || 0;

      const beatmapSummary: BeatmapSummary = {
        id: localBeatmapId,
        beatmapset_id: setId,
        difficulty_rating: stars,
        mode,
        mode_int: modeInt,
        status: meta.beatmapSetId > 0 ? 'local' : 'unranked',
        total_length: meta.totalLength,
        hit_length: meta.totalLength,
        version: meta.version,
        accuracy: meta.od,
        ar: meta.ar,
        bpm,
        cs: meta.cs,
        drain: meta.hp,
        max_combo: maxCombo,
        count_circles: map.nCircles,
        count_sliders: map.nSliders,
        count_spinners: map.nSpinners,
        passcount: 0,
        playcount: 0,
        url:
          meta.beatmapId > 0
            ? `https://osu.ppy.sh/beatmaps/${meta.beatmapId}`
            : 'https://osu.ppy.sh/beatmapsets',
      };

      const hasOnlineSet = meta.beatmapSetId > 0;
      const beatmapset: BeatmapsetSummary = {
        id: setId,
        artist: meta.artist,
        artist_unicode: meta.artistUnicode,
        title: meta.title,
        title_unicode: meta.titleUnicode,
        creator: meta.creator,
        user_id: 0,
        status: hasOnlineSet ? 'local' : 'unranked',
        bpm,
        play_count: 0,
        favourite_count: 0,
        preview_url: hasOnlineSet ? `https://b.ppy.sh/preview/${setId}.mp3` : '',
        source: '',
        tags: '',
        covers: {
          cover: hasOnlineSet ? `https://assets.ppy.sh/beatmaps/${setId}/covers/cover.jpg` : '',
          'cover@2x': hasOnlineSet
            ? `https://assets.ppy.sh/beatmaps/${setId}/covers/cover@2x.jpg`
            : '',
          card: hasOnlineSet ? `https://assets.ppy.sh/beatmaps/${setId}/covers/card.jpg` : '',
          'card@2x': hasOnlineSet
            ? `https://assets.ppy.sh/beatmaps/${setId}/covers/card@2x.jpg`
            : '',
          list: hasOnlineSet ? `https://assets.ppy.sh/beatmaps/${setId}/covers/list.jpg` : '',
          slimcover: hasOnlineSet
            ? `https://assets.ppy.sh/beatmaps/${setId}/covers/slimcover.jpg`
            : '',
        },
        beatmaps: [beatmapSummary],
      };

      res.json({ beatmapset, selectedBeatmapId: localBeatmapId });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to parse .osu file';
      res.status(400).json({ error: message });
    } finally {
      safeFree(diffAttrs);
      safeFree(diffCalc);
      safeFree(map);
    }
  });

  app.use(express.json({ limit: '128kb' }));

  app.get('/api/beatmapsets/search', async (req, res) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 120).trim() : '';
      const m =
        typeof req.query.m === 'string' && ['0', '1', '2', '3'].includes(req.query.m)
          ? req.query.m
          : '';
      const s =
        typeof req.query.s === 'string' &&
        ['ranked', 'loved', 'qualified', 'pending', 'graveyard', 'any'].includes(req.query.s)
          ? req.query.s
          : 'ranked';

      const statusMap: Record<string, string> = {
        ranked: '1',
        qualified: '3',
        loved: '4',
        pending: '0',
        graveyard: '-2',
      };

      const params = new URLSearchParams();
      params.set('amount', '18');
      if (q) params.set('q', q);
      if (m) params.set('mode', m);
      if (s !== 'any' && statusMap[s]) params.set('status', statusMap[s]);

      let beatmapsets: BeatmapsetSummary[] = [];

      try {
        const directData = await fetchJsonSafe(
          `https://osu.direct/api/v2/search?${params.toString()}`,
          {
            'User-Agent': 'osuPPStudio/1.0',
            Accept: 'application/json',
          }
        );
        if (Array.isArray(directData)) {
          beatmapsets = directData.map((item: Record<string, any>) => normalizeBeatmapset(item));
        }
      } catch {
        // Fallback to osu.ppy.sh/beatmapsets/search with safe JSON parse
        const osuParams = new URLSearchParams();
        if (q) osuParams.set('q', q);
        if (m) osuParams.set('m', m);
        if (s) osuParams.set('s', s);
        const osuData = await fetchJsonSafe(
          `${OSU_BASE}/beatmapsets/search?${osuParams.toString()}`,
          {
            'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36',
            Accept: 'application/json',
          }
        );
        if (Array.isArray(osuData?.beatmapsets)) {
          beatmapsets = osuData.beatmapsets.map((item: Record<string, any>) =>
            normalizeBeatmapset(item)
          );
        }
      }

      res.setHeader('Cache-Control', 'no-store');
      res.json({
        beatmapsets,
        total: beatmapsets.length,
        cursor_string: null,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Search failed';
      res.status(502).json({ error: message });
    }
  });

  app.get('/api/beatmapsets/resolve', async (req, res) => {
    try {
      const rawInput = typeof req.query.input === 'string' ? req.query.input : '';
      const parsed = parseOsuInput(rawInput);
      if (!parsed) {
        res.status(400).json({
          error: 'الرابط أو المعرف غير صالح. أدخل رابط osu.ppy.sh/beatmapsets/... أو رقم الماب.',
        });
        return;
      }

      if (parsed.kind === 'set') {
        try {
          const set = await fetchOsuBeatmapsetById(parsed.id);
          res.json({ beatmapset: set, selectedBeatmapId: parsed.selectedMapId || null });
          return;
        } catch {
          // If numeric ID wasn't a set ID, try resolving it as a beatmap ID
          if (/^\d+$/.test(rawInput.trim())) {
            const resolved = await resolveBeatmapIdToSetId(parsed.id);
            const set = await fetchOsuBeatmapsetById(resolved.setId);
            res.json({ beatmapset: set, selectedBeatmapId: resolved.beatmapId });
            return;
          }
          throw new Error(`لم يتم العثور على الماب رقم ${parsed.id}`);
        }
      } else {
        const resolved = await resolveBeatmapIdToSetId(parsed.id);
        const set = await fetchOsuBeatmapsetById(resolved.setId);
        res.json({ beatmapset: set, selectedBeatmapId: resolved.beatmapId });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to resolve beatmapset';
      res.status(404).json({ error: message });
    }
  });

  app.get('/api/beatmapsets/resolve-md5', async (req, res) => {
    try {
      const hash = typeof req.query.hash === 'string' ? req.query.hash.trim().toLowerCase() : '';
      if (!/^[a-f0-9]{32}$/.test(hash)) {
        res.status(400).json({ error: 'Invalid beatmap MD5 hash from replay.' });
        return;
      }

      const data = await fetchJsonSafe(`https://osu.direct/api/v2/md5/${hash}`, {
        'User-Agent': 'osuPPStudio/1.0',
        Accept: 'application/json',
      });
      const setId = Number(data?.beatmapset_id);
      const mapId = Number(data?.id);
      if (!Number.isInteger(setId) || setId <= 0 || !Number.isInteger(mapId) || mapId <= 0) {
        res.status(404).json({ error: 'Replay beatmap was not found in online database.' });
        return;
      }
      const set = await fetchOsuBeatmapsetById(setId);
      res.json({ beatmapset: set, selectedBeatmapId: mapId });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not resolve replay beatmap';
      res.status(404).json({ error: message });
    }
  });

  app.get('/api/covers/proxy', async (req, res) => {
    const setId = Number(req.query.setId);
    if (!Number.isInteger(setId) || setId <= 0 || setId > 100_000_000) {
      res.status(400).end();
      return;
    }
    const candidates = [
      `https://assets.ppy.sh/beatmaps/${setId}/covers/cover@2x.jpg`,
      `https://assets.ppy.sh/beatmaps/${setId}/covers/card@2x.jpg`,
    ];
    for (const url of candidates) {
      try {
        const upstream = await fetch(url, {
          headers: { 'User-Agent': 'osuPPStudio/1.0' },
        });
        if (!upstream.ok) continue;
        const buf = Buffer.from(await upstream.arrayBuffer());
        res.setHeader('Content-Type', upstream.headers.get('content-type') || 'image/jpeg');
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.send(buf);
        return;
      } catch {
        // try next
      }
    }
    res.status(404).end();
  });

  app.post('/api/calculate', async (req, res) => {
    const body = (req.body || {}) as Partial<CalculationRequest>;
    const beatmapId = Number(body.beatmapId);
    const isValidPositive = Number.isInteger(beatmapId) && beatmapId > 0 && beatmapId <= 100_000_000;
    const isValidLocal = Number.isInteger(beatmapId) && beatmapId < 0 && osuFileCache.has(beatmapId);
    if (!isValidPositive && !isValidLocal) {
      res.status(400).json({ error: 'Invalid beatmapId' });
      return;
    }

    const mods = sanitizeMods(body.mods);
    const lazer = body.lazer !== false;
    const modsPayload = lazer ? mods : mods.includes('CL') ? mods : [...mods, 'CL'];
    const clockRateOverride =
      typeof body.clockRate === 'number' && Number.isFinite(body.clockRate)
        ? clamp(body.clockRate, 0.5, 2.0)
        : null;

    const customAr =
      typeof body.customAr === 'number' && Number.isFinite(body.customAr)
        ? clamp(body.customAr, 0, 11)
        : null;
    const customCs =
      typeof body.customCs === 'number' && Number.isFinite(body.customCs)
        ? clamp(body.customCs, 0, 10)
        : null;
    const customOd =
      typeof body.customOd === 'number' && Number.isFinite(body.customOd)
        ? clamp(body.customOd, 0, 11)
        : null;
    const customHp =
      typeof body.customHp === 'number' && Number.isFinite(body.customHp)
        ? clamp(body.customHp, 0, 10)
        : null;

    let map: Beatmap | null = null;
    let diffCalc: Difficulty | null = null;
    let diffAttrs: ReturnType<Difficulty['calculate']> | null = null;
    let attrBuilder: BeatmapAttributesBuilder | null = null;
    let beatmapAttrs: ReturnType<BeatmapAttributesBuilder['build']> | null = null;

    try {
      const osuContent = await fetchOsuFile(beatmapId);
      map = new Beatmap(osuContent);
      if (map.isSuspicious()) {
        res.status(422).json({ error: 'Beatmap is flagged as suspicious for calculation' });
        return;
      }

      const diffArgs: Record<string, any> = {
        mods: modsPayload,
        lazer,
      };
      if (clockRateOverride !== null) diffArgs.clockRate = clockRateOverride;
      if (customAr !== null) {
        diffArgs.ar = customAr;
        diffArgs.fixedAr = true;
      }
      if (customCs !== null) {
        diffArgs.cs = customCs;
        diffArgs.fixedCs = true;
      }
      if (customOd !== null) {
        diffArgs.od = customOd;
        diffArgs.fixedOd = true;
      }
      if (customHp !== null) {
        diffArgs.hp = customHp;
        diffArgs.fixedHp = true;
      }

      diffCalc = new Difficulty(diffArgs);
      diffAttrs = diffCalc.calculate(map);

      attrBuilder = new BeatmapAttributesBuilder({
        map,
        mods: modsPayload,
        ...(clockRateOverride !== null ? { clockRate: clockRateOverride } : {}),
        ...(customAr !== null ? { ar: customAr, fixedAr: true } : {}),
        ...(customCs !== null ? { cs: customCs, fixedCs: true } : {}),
        ...(customOd !== null ? { od: customOd, fixedOd: true } : {}),
        ...(customHp !== null ? { hp: customHp, fixedHp: true } : {}),
      });
      beatmapAttrs = attrBuilder.build();
      attrBuilder = null; // build() consumes attrBuilder in WASM

      const maxCombo = diffAttrs.maxCombo || 0;
      const modeInt = diffAttrs.mode;

      // Milestones (100, 99, 98, 95, 90)
      const milestoneAccs = [100, 99, 98, 95, 90];
      const milestones: AccuracyMilestone[] = milestoneAccs.map((acc) => {
        const pCalc = new Performance({
          ...diffArgs,
          accuracy: acc,
          combo: maxCombo,
          misses: 0,
        });
        try {
          const pRes = pCalc.calculate(diffAttrs!);
          try {
            return {
              accuracy: acc,
              pp: Number((pRes.pp || 0).toFixed(2)),
              ppAim: pRes.ppAim != null ? Number(pRes.ppAim.toFixed(2)) : null,
              ppSpeed: pRes.ppSpeed != null ? Number(pRes.ppSpeed.toFixed(2)) : null,
              ppAccuracy: pRes.ppAccuracy != null ? Number(pRes.ppAccuracy.toFixed(2)) : null,
              ppFlashlight: pRes.ppFlashlight != null ? Number(pRes.ppFlashlight.toFixed(2)) : null,
            };
          } finally {
            safeFree(pRes);
          }
        } finally {
          safeFree(pCalc);
        }
      });

      // User score calculation
      const inputMode = body.inputMode === 'counts' ? 'counts' : 'accuracy';
      const misses = Math.max(0, Math.floor(Number(body.misses || 0)));
      const requestedCombo =
        body.combo != null && Number.isFinite(Number(body.combo))
          ? clamp(Math.floor(Number(body.combo)), 0, Math.max(maxCombo, 1))
          : maxCombo;

      const scorePerfArgs: Record<string, any> = {
        ...diffArgs,
        combo: requestedCombo,
        misses,
      };

      if (inputMode === 'counts') {
        if (body.n300 != null) scorePerfArgs.n300 = Math.max(0, Math.floor(Number(body.n300)));
        if (body.n100 != null) scorePerfArgs.n100 = Math.max(0, Math.floor(Number(body.n100)));
        if (body.n50 != null) scorePerfArgs.n50 = Math.max(0, Math.floor(Number(body.n50)));
        if (body.nGeki != null) scorePerfArgs.nGeki = Math.max(0, Math.floor(Number(body.nGeki)));
        if (body.nKatu != null) scorePerfArgs.nKatu = Math.max(0, Math.floor(Number(body.nKatu)));
      } else {
        scorePerfArgs.accuracy = clamp(Number(body.accuracy ?? 100), 0, 100);
      }

      const scorePerf = new Performance(scorePerfArgs);
      const scoreRes = scorePerf.calculate(diffAttrs);
      const state = scoreRes.state;

      const resN300 = state?.n300 ?? 0;
      const resN100 = state?.n100 ?? 0;
      const resN50 = state?.n50 ?? 0;
      const resNGeki = state?.nGeki ?? 0;
      const resNKatu = state?.nKatu ?? 0;
      const resMisses = state?.misses ?? misses;
      const computedAcc =
        inputMode === 'counts'
          ? computeAccuracyFromCounts(
              modeInt,
              resN300,
              resN100,
              resN50,
              resMisses,
              resNGeki,
              resNKatu,
              lazer
            )
          : clamp(Number(body.accuracy ?? 100), 0, 100);

      // If FC calculation
      const ifFcAcc =
        inputMode === 'counts'
          ? computeAccuracyFromCounts(
              modeInt,
              resN300 + resMisses,
              resN100,
              resN50,
              0,
              resNGeki,
              resNKatu,
              lazer
            )
          : computedAcc;
      const ifFcPerf = new Performance({
        ...diffArgs,
        accuracy: ifFcAcc,
        combo: maxCombo,
        misses: 0,
      });
      const ifFcRes = ifFcPerf.calculate(diffAttrs);

      let strainsPayload: CalculationResponse['strains'];
      if (body.includeStrains) {
        const strains = diffCalc.strains(map);
        try {
          if (modeInt === GameMode.Osu) {
            strainsPayload = {
              primaryLabel: 'Aim',
              secondaryLabel: 'Speed',
              buckets: downsampleStrains(
                strains.aim,
                strains.speed,
                strains.sectionLength,
                beatmapAttrs.clockRate
              ),
            };
          } else if (modeInt === GameMode.Taiko) {
            strainsPayload = {
              primaryLabel: 'Stamina',
              secondaryLabel: 'Rhythm',
              buckets: downsampleStrains(
                strains.stamina,
                strains.rhythm,
                strains.sectionLength,
                beatmapAttrs.clockRate
              ),
            };
          } else if (modeInt === GameMode.Catch) {
            strainsPayload = {
              primaryLabel: 'Movement',
              secondaryLabel: 'Total',
              buckets: downsampleStrains(
                strains.movement,
                undefined,
                strains.sectionLength,
                beatmapAttrs.clockRate
              ),
            };
          } else {
            strainsPayload = {
              primaryLabel: 'Strain',
              secondaryLabel: 'Total',
              buckets: downsampleStrains(
                strains.strains,
                undefined,
                strains.sectionLength,
                beatmapAttrs.clockRate
              ),
            };
          }
        } finally {
          safeFree(strains);
        }
      }

      const payload: CalculationResponse = {
        beatmapId,
        mode: modeIntToOsuMode(modeInt),
        modeInt,
        stars: Number((diffAttrs.stars || 0).toFixed(2)),
        maxCombo,
        bpm: Number((map.bpm || 0).toFixed(1)),
        effectiveBpm: Number(((map.bpm || 0) * beatmapAttrs.clockRate).toFixed(1)),
        clockRate: Number(beatmapAttrs.clockRate.toFixed(2)),
        attributes: {
          ar: Number(beatmapAttrs.ar.toFixed(2)),
          od: Number(beatmapAttrs.od.toFixed(2)),
          cs: Number(beatmapAttrs.cs.toFixed(2)),
          hp: Number(beatmapAttrs.hp.toFixed(2)),
          baseAr: Number(beatmapAttrs.baseAr.toFixed(2)),
          baseOd: Number(beatmapAttrs.baseOd.toFixed(2)),
          greatHitWindow:
            beatmapAttrs.odGreatHitWindow != null
              ? Number(beatmapAttrs.odGreatHitWindow.toFixed(1))
              : null,
          okHitWindow:
            beatmapAttrs.odOkHitWindow != null ? Number(beatmapAttrs.odOkHitWindow.toFixed(1)) : null,
          mehHitWindow:
            beatmapAttrs.odMehHitWindow != null
              ? Number(beatmapAttrs.odMehHitWindow.toFixed(1))
              : null,
        },
        objects: {
          circles: map.nCircles,
          sliders: map.nSliders,
          spinners: map.nSpinners,
          total: map.nObjects,
        },
        difficultySkills: {
          aim: diffAttrs.aim != null ? Number(diffAttrs.aim.toFixed(2)) : null,
          speed: diffAttrs.speed != null ? Number(diffAttrs.speed.toFixed(2)) : null,
          flashlight: diffAttrs.flashlight != null ? Number(diffAttrs.flashlight.toFixed(2)) : null,
          stamina: diffAttrs.stamina != null ? Number(diffAttrs.stamina.toFixed(2)) : null,
          rhythm: diffAttrs.rhythm != null ? Number(diffAttrs.rhythm.toFixed(2)) : null,
          color: diffAttrs.color != null ? Number(diffAttrs.color.toFixed(2)) : null,
          reading: diffAttrs.reading != null ? Number(diffAttrs.reading.toFixed(2)) : null,
        },
        score: {
          pp: Number((scoreRes.pp || 0).toFixed(2)),
          ppAim: scoreRes.ppAim != null ? Number(scoreRes.ppAim.toFixed(2)) : null,
          ppSpeed: scoreRes.ppSpeed != null ? Number(scoreRes.ppSpeed.toFixed(2)) : null,
          ppAccuracy: scoreRes.ppAccuracy != null ? Number(scoreRes.ppAccuracy.toFixed(2)) : null,
          ppFlashlight:
            scoreRes.ppFlashlight != null ? Number(scoreRes.ppFlashlight.toFixed(2)) : null,
          ppDifficulty:
            scoreRes.ppDifficulty != null ? Number(scoreRes.ppDifficulty.toFixed(2)) : null,
          accuracy: Number(computedAcc.toFixed(2)),
          combo: state?.maxCombo ?? requestedCombo,
          misses: resMisses,
          n300: resN300,
          n100: resN100,
          n50: resN50,
          nGeki: resNGeki,
          nKatu: resNKatu,
          grade: computeGrade(
            modeInt,
            computedAcc,
            resN300,
            resN100,
            resN50,
            resMisses,
            mods
          ),
          effectiveMissCount:
            scoreRes.effectiveMissCount != null
              ? Number(scoreRes.effectiveMissCount.toFixed(2))
              : null,
          estimatedUnstableRate:
            scoreRes.estimatedUnstableRate != null
              ? Number(scoreRes.estimatedUnstableRate.toFixed(1))
              : null,
        },
        ifFc: {
          pp: Number((ifFcRes.pp || 0).toFixed(2)),
          accuracy: Number(ifFcAcc.toFixed(2)),
        },
        milestones,
        ...(strainsPayload ? { strains: strainsPayload } : {}),
      };

      safeFree(ifFcRes);
      safeFree(ifFcPerf);
      safeFree(scoreRes);
      safeFree(scorePerf);

      res.json(payload);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Calculation failed';
      res.status(500).json({ error: message });
    } finally {
      safeFree(beatmapAttrs);
      safeFree(attrBuilder);
      safeFree(diffAttrs);
      safeFree(diffCalc);
      safeFree(map);
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
