export type OsuMode = 'osu' | 'taiko' | 'fruits' | 'mania';

export interface BeatmapSummary {
  id: number;
  beatmapset_id: number;
  difficulty_rating: number;
  mode: OsuMode;
  mode_int: number;
  status: string;
  total_length: number;
  hit_length: number;
  version: string;
  accuracy: number;
  ar: number;
  bpm: number;
  cs: number;
  drain: number;
  max_combo: number | null;
  count_circles: number;
  count_sliders: number;
  count_spinners: number;
  passcount: number;
  playcount: number;
  url: string;
}

export interface BeatmapsetSummary {
  id: number;
  artist: string;
  artist_unicode: string;
  title: string;
  title_unicode: string;
  creator: string;
  user_id: number;
  status: string;
  bpm: number;
  play_count: number;
  favourite_count: number;
  preview_url: string;
  source: string;
  tags: string;
  covers: {
    cover: string;
    'cover@2x': string;
    card: string;
    'card@2x': string;
    list: string;
    slimcover: string;
  };
  beatmaps: BeatmapSummary[];
}

export interface StrainBucket {
  timeSec: number;
  primary: number;
  secondary: number;
  total: number;
}

export interface AccuracyMilestone {
  accuracy: number;
  pp: number;
  ppAim: number | null;
  ppSpeed: number | null;
  ppAccuracy: number | null;
  ppFlashlight: number | null;
}

export interface CalculationRequest {
  beatmapId: number;
  mods: string[];
  clockRate?: number | null;
  lazer: boolean;
  inputMode: 'accuracy' | 'counts';
  accuracy: number;
  combo?: number | null;
  misses: number;
  n300?: number | null;
  n100?: number | null;
  n50?: number | null;
  nGeki?: number | null;
  nKatu?: number | null;
  customAr?: number | null;
  customCs?: number | null;
  customOd?: number | null;
  customHp?: number | null;
  includeStrains?: boolean;
}

export interface CalculationResponse {
  beatmapId: number;
  mode: OsuMode;
  modeInt: number;
  stars: number;
  maxCombo: number;
  bpm: number;
  effectiveBpm: number;
  clockRate: number;
  attributes: {
    ar: number;
    od: number;
    cs: number;
    hp: number;
    baseAr: number;
    baseOd: number;
    greatHitWindow: number | null;
    okHitWindow: number | null;
    mehHitWindow: number | null;
  };
  objects: {
    circles: number;
    sliders: number;
    spinners: number;
    total: number;
  };
  difficultySkills: {
    aim: number | null;
    speed: number | null;
    flashlight: number | null;
    stamina: number | null;
    rhythm: number | null;
    color: number | null;
    reading: number | null;
  };
  score: {
    pp: number;
    ppAim: number | null;
    ppSpeed: number | null;
    ppAccuracy: number | null;
    ppFlashlight: number | null;
    ppDifficulty: number | null;
    accuracy: number;
    combo: number;
    misses: number;
    n300: number;
    n100: number;
    n50: number;
    nGeki: number;
    nKatu: number;
    grade: string;
    effectiveMissCount: number | null;
    estimatedUnstableRate: number | null;
  };
  ifFc: {
    pp: number;
    accuracy: number;
  };
  milestones: AccuracyMilestone[];
  strains?: {
    primaryLabel: string;
    secondaryLabel: string;
    buckets: StrainBucket[];
  };
}

export interface SavedScoreEntry {
  id: string;
  createdAt: number;
  beatmapsetId: number;
  beatmapId: number;
  title: string;
  artist: string;
  version: string;
  mode: OsuMode;
  mods: string[];
  clockRate: number;
  lazer: boolean;
  stars: number;
  accuracy: number;
  combo: number;
  maxCombo: number;
  misses: number;
  grade: string;
  pp: number;
  ifFcPp: number;
}
