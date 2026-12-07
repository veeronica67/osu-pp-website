import { onAuthStateChanged, type User } from 'firebase/auth';
import { AlertTriangle, Cloud, LogIn, LogOut, Palette, SlidersHorizontal } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import BeatmapExplorer from './components/BeatmapExplorer';
import MapBreakdownPanel from './components/MapBreakdownPanel';
import SavedScoresTray from './components/SavedScoresTray';
import ScoreCalculatorPanel, { type ScoreCalcState } from './components/ScoreCalculatorPanel';
import ThemeStudioDrawer, { type DrawerTab } from './components/ThemeStudioDrawer';
import {
  auth,
  clearAllScoresFromCloud,
  createUserWorkspace,
  deleteScoreFromCloud,
  loadUserWorkspace,
  saveScoreToCloud,
  signInWithGoogle,
  signOutUser,
  updateUserWorkspaceFields,
  type LastSessionState,
} from './firebase';
import { TRANSLATIONS } from './i18n/translations';
import {
  loadSavedSettings,
  saveSettings,
  type AppSettings,
} from './settings/appSettings';
import {
  applyThemeToDocument,
  loadSavedTheme,
  saveTheme,
  type ThemeConfig,
} from './theme/themeEngine';
import type {
  BeatmapSummary,
  BeatmapsetSummary,
  CalculationResponse,
  SavedScoreEntry,
} from './types/osu';
import { parseOsrReplay } from './utils/replayParser';
import { renderScoreCardBlob, triggerBlobDownload } from './utils/shareScoreCard';

const SAVED_SCORES_KEY = 'osupp_saved_scores_v1';
const LAST_SESSION_KEY = 'osupp_last_session_v1';

function buildInitialCalcState(lazerDefault: boolean): ScoreCalcState {
  return {
    mods: [],
    clockRate: 1.0,
    lazer: lazerDefault,
    inputMode: 'accuracy',
    accuracy: 99.0,
    combo: 0,
    misses: 0,
    n300: 0,
    n100: 0,
    n50: 0,
    nGeki: 0,
    nKatu: 0,
    customAr: null,
    customCs: null,
    customOd: null,
    customHp: null,
  };
}

function loadLocalLastSession(): LastSessionState | null {
  try {
    const raw = localStorage.getItem(LAST_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LastSessionState;
    if (!parsed.beatmapsetId || !parsed.beatmapId) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveLocalLastSession(session: LastSessionState): void {
  try {
    localStorage.setItem(LAST_SESSION_KEY, JSON.stringify(session));
  } catch {
    // ignore
  }
}

function looksLikeOsuUrlOrId(input: string): boolean {
  const trimmed = input.trim();
  if (!trimmed) return false;
  if (/^\d+$/.test(trimmed)) return true;
  return /osu\.ppy\.sh\/(beatmapsets|beatmaps|b|s)\/\d+/i.test(trimmed);
}

export default function App() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSavedSettings());
  const [theme, setTheme] = useState<ThemeConfig>(() => loadSavedTheme());
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('settings');

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [cloudReady, setCloudReady] = useState(false);

  const [query, setQuery] = useState('');
  const [modeFilter, setModeFilter] = useState<string>(() => loadSavedSettings().defaultMode);
  const [statusFilter, setStatusFilter] = useState('ranked');
  const [beatmapsets, setBeatmapsets] = useState<BeatmapsetSummary[]>([]);
  const [searchLoading, setSearchLoading] = useState(true);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [selectedSet, setSelectedSet] = useState<BeatmapsetSummary | null>(null);
  const [selectedDiff, setSelectedDiff] = useState<BeatmapSummary | null>(null);

  const [calcState, setCalcState] = useState<ScoreCalcState>(() =>
    buildInitialCalcState(loadSavedSettings().defaultLazer)
  );
  const [calcResult, setCalcResult] = useState<CalculationResponse | null>(null);
  const [calcLoading, setCalcLoading] = useState(false);

  const [savedScores, setSavedScores] = useState<SavedScoreEntry[]>(() => {
    try {
      const raw = localStorage.getItem(SAVED_SCORES_KEY);
      return raw ? (JSON.parse(raw) as SavedScoreEntry[]) : [];
    } catch {
      return [];
    }
  });
  const [justSaved, setJustSaved] = useState(false);
  const [fileLoading, setFileLoading] = useState(false);
  const [fileNotice, setFileNotice] = useState<string | null>(null);
  const [exportingActivePng, setExportingActivePng] = useState(false);

  const lastStrainsKeyRef = useRef<string>('');
  const calcAbortRef = useRef<AbortController | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);
  const skipNextCloudSyncRef = useRef<boolean>(false);
  const lastSyncedPayloadRef = useRef<string>('');

  const lang = settings.lang;
  const t = TRANSLATIONS[lang];

  async function safeParseJson(res: Response): Promise<any> {
    const text = await res.text();
    const trimmed = text.trim();
    if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) {
      throw new Error(
        lang === 'ar'
          ? 'تعذر الاتصال بخدمة البحث حالياً، حاول مرة أخرى.'
          : 'Search service returned an invalid response. Please try again.'
      );
    }
    return JSON.parse(trimmed);
  }

  // Apply theme CSS variables and persist locally
  useEffect(() => {
    applyThemeToDocument(theme);
    saveTheme(theme);
  }, [theme]);

  // Persist settings locally & apply RTL/LTR direction & language attribute
  useEffect(() => {
    saveSettings(settings);
    document.documentElement.lang = settings.lang;
    document.documentElement.dir = settings.lang === 'ar' ? 'rtl' : 'ltr';
  }, [settings]);

  // Persist saved scores locally
  useEffect(() => {
    try {
      localStorage.setItem(SAVED_SCORES_KEY, JSON.stringify(savedScores));
    } catch {
      // ignore
    }
  }, [savedScores]);

  const selectBeatmapset = useCallback(
    (
      set: BeatmapsetSummary,
      preferredDiffId?: number | null,
      overrideCalc?: Partial<ScoreCalcState>
    ) => {
      setSelectedSet(set);
      const targetDiff =
        (preferredDiffId ? set.beatmaps.find((b) => b.id === preferredDiffId) : undefined) ||
        set.beatmaps[set.beatmaps.length - 1] ||
        set.beatmaps[0] ||
        null;

      setSelectedDiff(targetDiff);
      if (targetDiff) {
        const total =
          targetDiff.count_circles + targetDiff.count_sliders + targetDiff.count_spinners;
        setCalcState((prev) => ({
          ...prev,
          combo: targetDiff.max_combo ?? total,
          misses: 0,
          n300: total,
          n100: 0,
          n50: 0,
          nGeki: 0,
          nKatu: 0,
          customAr: null,
          customCs: null,
          customOd: null,
          customHp: null,
          ...(overrideCalc || {}),
        }));
      }
    },
    []
  );

  const restoreSessionBeatmap = useCallback(
    async (session: LastSessionState) => {
      try {
        const res = await fetch(`/api/beatmapsets/resolve?input=${session.beatmapsetId}`);
        const data = await res.json();
        if (res.ok && data.beatmapset) {
          const set = data.beatmapset as BeatmapsetSummary;
          setBeatmapsets((prev) => {
            const filtered = prev.filter((item) => item.id !== set.id);
            return [set, ...filtered];
          });
          selectBeatmapset(set, session.beatmapId, {
            mods: session.mods,
            clockRate: session.clockRate,
            lazer: session.lazer,
            inputMode: session.inputMode,
            accuracy: session.accuracy,
            combo: session.combo,
            misses: session.misses,
          });
          return true;
        }
      } catch {
        // ignore and fallback
      }
      return false;
    },
    [selectBeatmapset]
  );

  // Firebase Auth state listener & Cloud Workspace hydration
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        setCloudReady(false);
        return;
      }

      try {
        const { workspace, scores } = await loadUserWorkspace(nextUser.uid);
        if (workspace) {
          skipNextCloudSyncRef.current = true;
          if (workspace.theme) setTheme(workspace.theme);
          if (workspace.settings) setSettings(workspace.settings);
          setSavedScores(scores);
          if (workspace.lastSession) {
            saveLocalLastSession(workspace.lastSession);
            void restoreSessionBeatmap(workspace.lastSession);
          }
        } else {
          // First sign-in: migrate current local workspace + scores to cloud
          const currentLocalSession = loadLocalLastSession();
          await createUserWorkspace(nextUser.uid, {
            theme,
            settings,
            ...(currentLocalSession ? { lastSession: currentLocalSession } : {}),
          });
          for (const entry of savedScores.slice(0, 30)) {
            await saveScoreToCloud(nextUser.uid, entry);
          }
        }
        setCloudReady(true);
      } catch (err) {
        console.error('Failed to sync cloud workspace:', err);
      }
    });
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Save lastSession locally & debounce cloud sync for theme, settings, and lastSession
  useEffect(() => {
    if (selectedSet && selectedDiff) {
      const session: LastSessionState = {
        beatmapsetId: selectedSet.id,
        beatmapId: selectedDiff.id,
        mods: calcState.mods,
        clockRate: calcState.clockRate,
        lazer: calcState.lazer,
        inputMode: calcState.inputMode,
        accuracy: calcState.accuracy,
        combo: calcState.combo,
        misses: calcState.misses,
      };
      saveLocalLastSession(session);
    }

    if (!authReady || !user || !cloudReady) return;
    if (skipNextCloudSyncRef.current) {
      skipNextCloudSyncRef.current = false;
      return;
    }

    const lastSession =
      selectedSet && selectedDiff
        ? {
            beatmapsetId: selectedSet.id,
            beatmapId: selectedDiff.id,
            mods: calcState.mods,
            clockRate: calcState.clockRate,
            lazer: calcState.lazer,
            inputMode: calcState.inputMode,
            accuracy: calcState.accuracy,
            combo: calcState.combo,
            misses: calcState.misses,
          }
        : undefined;

    const fingerprint = JSON.stringify({ theme, settings, lastSession });
    if (fingerprint === lastSyncedPayloadRef.current) return;

    const timer = window.setTimeout(() => {
      lastSyncedPayloadRef.current = fingerprint;
      void updateUserWorkspaceFields(user.uid, {
        theme,
        settings,
        ...(lastSession ? { lastSession } : {}),
      });
    }, 1200);

    return () => window.clearTimeout(timer);
  }, [
    authReady,
    user,
    cloudReady,
    theme,
    settings,
    selectedSet,
    selectedDiff,
    calcState.mods,
    calcState.clockRate,
    calcState.lazer,
    calcState.inputMode,
    calcState.accuracy,
    calcState.combo,
    calcState.misses,
  ]);

  const handleSettingsChange = (next: AppSettings) => {
    if (next.defaultLazer !== settings.defaultLazer) {
      setCalcState((prev) => ({ ...prev, lazer: next.defaultLazer }));
    }
    setSettings(next);
  };

  const openDrawer = (tab: DrawerTab) => {
    setDrawerTab(tab);
    setDrawerOpen(true);
  };

  const handleSignIn = async () => {
    setAuthLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      console.error('Sign in failed:', err);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    setAuthLoading(true);
    try {
      await signOutUser();
    } finally {
      setAuthLoading(false);
    }
  };

  const fetchSearchResults = useCallback(
    async (q: string, m: string, s: string, autoPickFirst: boolean) => {
      searchAbortRef.current?.abort();
      const controller = new AbortController();
      searchAbortRef.current = controller;

      setSearchLoading(true);
      setSearchError(null);
      try {
        const params = new URLSearchParams();
        if (q.trim()) params.set('q', q.trim());
        if (m) params.set('m', m);
        if (s) params.set('s', s);

        const res = await fetch(`/api/beatmapsets/search?${params.toString()}`, {
          signal: controller.signal,
        });
        const data = await safeParseJson(res);
        if (!res.ok) {
          throw new Error(data.error || 'Search failed');
        }
        const sets = (data.beatmapsets || []) as BeatmapsetSummary[];
        setBeatmapsets(sets);
        if (autoPickFirst && sets.length > 0) {
          const savedSession = loadLocalLastSession();
          if (savedSession) {
            const restored = await restoreSessionBeatmap(savedSession);
            if (!restored) selectBeatmapset(sets[0]);
          } else {
            selectBeatmapset(sets[0]);
          }
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setSearchError(err instanceof Error ? err.message : 'Search failed');
        }
      } finally {
        if (searchAbortRef.current === controller) {
          setSearchLoading(false);
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selectBeatmapset, restoreSessionBeatmap, lang]
  );

  const handleSubmitSearch = useCallback(
    async (rawInput: string) => {
      if (looksLikeOsuUrlOrId(rawInput)) {
        searchAbortRef.current?.abort();
        const controller = new AbortController();
        searchAbortRef.current = controller;

        setSearchLoading(true);
        setSearchError(null);
        try {
          const res = await fetch(
            `/api/beatmapsets/resolve?input=${encodeURIComponent(rawInput.trim())}`,
            { signal: controller.signal }
          );
          const data = await safeParseJson(res);
          if (!res.ok) {
            throw new Error(data.error || 'Failed to resolve beatmapset');
          }
          const resolvedSet = data.beatmapset as BeatmapsetSummary;
          setBeatmapsets((prev) => {
            const filtered = prev.filter((item) => item.id !== resolvedSet.id);
            return [resolvedSet, ...filtered];
          });
          selectBeatmapset(resolvedSet, data.selectedBeatmapId);
        } catch (err) {
          if ((err as Error).name !== 'AbortError') {
            setSearchError(err instanceof Error ? err.message : 'Could not resolve beatmap');
          }
        } finally {
          if (searchAbortRef.current === controller) {
            setSearchLoading(false);
          }
        }
      } else {
        await fetchSearchResults(rawInput, modeFilter, statusFilter, false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fetchSearchResults, modeFilter, statusFilter, selectBeatmapset, lang]
  );

  // Initial fetch on mount using defaultMode setting
  useEffect(() => {
    void fetchSearchResults('', modeFilter, 'ranked', true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Refetch when mode or status filter changes
  const isFirstFilterRender = useRef(true);
  useEffect(() => {
    if (isFirstFilterRender.current) {
      isFirstFilterRender.current = false;
      return;
    }
    if (!looksLikeOsuUrlOrId(query)) {
      void fetchSearchResults(query, modeFilter, statusFilter, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modeFilter, statusFilter]);

  // Recalculate PP whenever selectedDiff or calcState changes
  useEffect(() => {
    if (!selectedDiff) return;

    const strainsKey = `${selectedDiff.id}|${calcState.mods.join(',')}|${calcState.clockRate}|${calcState.lazer}`;
    const needsStrains = lastStrainsKeyRef.current !== strainsKey;

    const timer = window.setTimeout(async () => {
      calcAbortRef.current?.abort();
      const controller = new AbortController();
      calcAbortRef.current = controller;

      setCalcLoading(true);
      try {
        const res = await fetch('/api/calculate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            beatmapId: selectedDiff.id,
            mods: calcState.mods,
            clockRate: calcState.clockRate,
            lazer: calcState.lazer,
            inputMode: calcState.inputMode,
            accuracy: calcState.accuracy,
            combo: calcState.combo,
            misses: calcState.misses,
            n300: calcState.n300,
            n100: calcState.n100,
            n50: calcState.n50,
            nGeki: calcState.nGeki,
            nKatu: calcState.nKatu,
            customAr: calcState.customAr,
            customCs: calcState.customCs,
            customOd: calcState.customOd,
            customHp: calcState.customHp,
            includeStrains: needsStrains,
          }),
        });
        const data = (await res.json()) as CalculationResponse;
        if (res.ok) {
          if (needsStrains && data.strains) {
            lastStrainsKeyRef.current = strainsKey;
          }
          setCalcResult((prev) => ({
            ...data,
            strains: data.strains ?? prev?.strains,
          }));
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          console.error(err);
        }
      } finally {
        setCalcLoading(false);
      }
    }, 90);

    return () => {
      window.clearTimeout(timer);
    };
  }, [selectedDiff, calcState]);

  const handleSelectDiff = (diff: BeatmapSummary) => {
    setSelectedDiff(diff);
    const total = diff.count_circles + diff.count_sliders + diff.count_spinners;
    setCalcState((prev) => ({
      ...prev,
      combo: diff.max_combo ?? total,
      misses: 0,
      n300: total,
      n100: 0,
      n50: 0,
      nGeki: 0,
      nKatu: 0,
      customAr: null,
      customCs: null,
      customOd: null,
      customHp: null,
    }));
  };

  const handleSaveScore = async () => {
    if (!selectedSet || !selectedDiff || !calcResult) return;
    const entry: SavedScoreEntry = {
      id: `s_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      createdAt: Date.now(),
      beatmapsetId: selectedSet.id,
      beatmapId: selectedDiff.id,
      title: settings.useUnicode ? selectedSet.title_unicode || selectedSet.title : selectedSet.title,
      artist: settings.useUnicode ? selectedSet.artist_unicode || selectedSet.artist : selectedSet.artist,
      version: selectedDiff.version,
      mode: calcResult.mode,
      mods: calcState.mods,
      clockRate: calcResult.clockRate,
      lazer: calcState.lazer,
      stars: calcResult.stars,
      accuracy: calcResult.score.accuracy,
      combo: calcResult.score.combo,
      maxCombo: calcResult.maxCombo,
      misses: calcResult.score.misses,
      grade: calcResult.score.grade,
      pp: calcResult.score.pp,
      ifFcPp: calcResult.ifFc.pp,
    };
    setSavedScores((prev) => [entry, ...prev].slice(0, 30));
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 1600);

    if (user && cloudReady && entry.beatmapId > 0) {
      try {
        await saveScoreToCloud(user.uid, entry);
      } catch (err) {
        console.error('Cloud save score failed:', err);
      }
    }
  };

  const handleExportActivePng = async () => {
    if (!selectedSet || !selectedDiff || !calcResult || exportingActivePng) return;
    setExportingActivePng(true);
    try {
      const entry: SavedScoreEntry = {
        id: 'preview',
        createdAt: Date.now(),
        beatmapsetId: selectedSet.id,
        beatmapId: selectedDiff.id,
        title: settings.useUnicode
          ? selectedSet.title_unicode || selectedSet.title
          : selectedSet.title,
        artist: settings.useUnicode
          ? selectedSet.artist_unicode || selectedSet.artist
          : selectedSet.artist,
        version: selectedDiff.version,
        mode: calcResult.mode,
        mods: calcState.mods,
        clockRate: calcResult.clockRate,
        lazer: calcState.lazer,
        stars: calcResult.stars,
        accuracy: calcResult.score.accuracy,
        combo: calcResult.score.combo,
        maxCombo: calcResult.maxCombo,
        misses: calcResult.score.misses,
        grade: calcResult.score.grade,
        pp: calcResult.score.pp,
        ifFcPp: calcResult.ifFc.pp,
      };
      const blob = await renderScoreCardBlob(
        entry,
        theme,
        settings.decimals,
        settings.diffColorStyle,
        lang
      );
      const safeName = `${selectedSet.id}_${entry.grade}_${Math.round(entry.pp)}pp`;
      triggerBlobDownload(blob, `osuPPStudio_${safeName}.png`);
    } catch {
      // ignore export errors
    } finally {
      setExportingActivePng(false);
    }
  };

  const handleUploadFile = async (file: File) => {
    const lowerName = file.name.toLowerCase();
    setSearchError(null);
    setFileNotice(null);

    if (!lowerName.endsWith('.osr') && !lowerName.endsWith('.osu')) {
      setSearchError(t.unsupportedFileErr);
      return;
    }

    setFileLoading(true);
    try {
      if (lowerName.endsWith('.osr')) {
        if (file.size > 10 * 1024 * 1024) {
          throw new Error('Replay file is too large (max 10 MB).');
        }
        const buffer = await file.arrayBuffer();
        const replay = parseOsrReplay(buffer);
        const res = await fetch(
          `/api/beatmapsets/resolve-md5?hash=${encodeURIComponent(replay.beatmapHash)}`
        );
        const data = await safeParseJson(res);
        if (!res.ok) {
          throw new Error(data.error || 'Could not find replay beatmap online');
        }
        const set = data.beatmapset as BeatmapsetSummary;
        const targetMapId = Number(data.selectedBeatmapId);
        const diff =
          set.beatmaps.find((b) => b.id === targetMapId) || set.beatmaps[0] || null;

        setBeatmapsets((prev) => {
          const rest = prev.filter((s) => s.id !== set.id);
          return [set, ...rest];
        });
        setSelectedSet(set);
        setSelectedDiff(diff);
        setCalcState({
          mods: replay.mods,
          clockRate: replay.mods.includes('DT') || replay.mods.includes('NC')
            ? 1.5
            : replay.mods.includes('HT')
              ? 0.75
              : 1.0,
          lazer: replay.hasClassicFlag ? false : settings.defaultLazer,
          inputMode: 'counts',
          accuracy: 100,
          combo: replay.combo,
          misses: replay.misses,
          n300: replay.n300,
          n100: replay.n100,
          n50: replay.n50,
          nGeki: replay.nGeki,
          nKatu: replay.nKatu,
          customAr: null,
          customCs: null,
          customOd: null,
          customHp: null,
        });

        const modsLabel = replay.mods.length > 0 ? `+${replay.mods.join('')}` : 'NM';
        setFileNotice(
          `${t.replayLoadedBanner} ${replay.playerName} (${modsLabel} · ${replay.combo}x · ${replay.misses}m)`
        );
      } else {
        if (file.size > 2 * 1024 * 1024) {
          throw new Error('.osu file is too large (max 2 MB).');
        }
        const text = await file.text();
        const res = await fetch('/api/osu-file/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content: text }),
        });
        const data = await safeParseJson(res);
        if (!res.ok) {
          throw new Error(data.error || 'Failed to parse .osu file');
        }
        const set = data.beatmapset as BeatmapsetSummary;
        const targetMapId = Number(data.selectedBeatmapId);
        const diff =
          set.beatmaps.find((b) => b.id === targetMapId) || set.beatmaps[0] || null;

        setBeatmapsets((prev) => {
          const rest = prev.filter((s) => s.id !== set.id);
          return [set, ...rest];
        });
        selectBeatmapset(set, targetMapId);
        setFileNotice(
          `${t.localOsuLoadedBanner} ${set.title} [${diff?.version || 'Normal'}]`
        );
      }
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Failed to load file');
    } finally {
      setFileLoading(false);
    }
  };

  const handleDeleteSavedScore = async (id: string) => {
    setSavedScores((prev) => prev.filter((e) => e.id !== id));
    if (user && cloudReady) {
      try {
        await deleteScoreFromCloud(user.uid, id);
      } catch (err) {
        console.error('Cloud delete score failed:', err);
      }
    }
  };

  const handleClearSavedScores = async () => {
    const ids = savedScores.map((e) => e.id);
    setSavedScores([]);
    if (user && cloudReady && ids.length > 0) {
      try {
        await clearAllScoresFromCloud(user.uid, ids);
      } catch (err) {
        console.error('Cloud clear scores failed:', err);
      }
    }
  };

  const handleLoadSavedEntry = async (entry: SavedScoreEntry) => {
    setCalcState((prev) => ({
      ...prev,
      mods: entry.mods,
      clockRate: entry.clockRate,
      lazer: entry.lazer,
      inputMode: 'accuracy',
      accuracy: entry.accuracy,
      combo: entry.combo,
      misses: entry.misses,
    }));

    if (selectedSet?.id === entry.beatmapsetId) {
      const diff = selectedSet.beatmaps.find((b) => b.id === entry.beatmapId);
      if (diff) {
        setSelectedDiff(diff);
        return;
      }
    }

    const inList = beatmapsets.find((s) =>
      s.beatmaps.some((b) => b.id === entry.beatmapId)
    );
    if (inList) {
      setSelectedSet(inList);
      const diff = inList.beatmaps.find((b) => b.id === entry.beatmapId) || inList.beatmaps[0] || null;
      setSelectedDiff(diff);
      return;
    }

    if (entry.beatmapId <= 0) return;

    try {
      const res = await fetch(`/api/beatmapsets/resolve?input=${entry.beatmapsetId}`);
      const data = await res.json();
      if (res.ok && data.beatmapset) {
        const set = data.beatmapset as BeatmapsetSummary;
        setSelectedSet(set);
        const diff =
          set.beatmaps.find((b) => b.id === entry.beatmapId) || set.beatmaps[0] || null;
        setSelectedDiff(diff);
      }
    } catch {
      // ignore
    }
  };

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{
        backgroundColor: 'var(--bg-canvas)',
        color: 'var(--text-primary)',
      }}
    >
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header
        className="sticky top-0 z-30 backdrop-blur-md"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 88%, transparent)',
          borderBottom: '1px solid var(--border-hairline)',
        }}
      >
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Wordmark */}
          <a
            href="#explore"
            className="text-lg font-bold tracking-tight font-display whitespace-nowrap shrink-0"
            style={{ color: 'var(--text-primary)' }}
          >
            {t.brand}
          </a>

          {/* Zone 2: Concise single-line nav links */}
          <nav
            className="hidden md:flex items-center gap-6 text-sm font-medium"
            style={{ color: 'var(--text-secondary)' }}
          >
            <a
              href="#explore"
              className="hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {t.navExplore}
            </a>
            <a
              href="#map-pp"
              className="hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {t.navMapPp}
            </a>
            <a
              href="#calculator"
              className="hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {t.navCalculator}
            </a>
            <a
              href="#saved"
              className="hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {t.navSaved}
            </a>
            <button
              type="button"
              onClick={() => openDrawer('settings')}
              className="hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.navSettings}
            </button>
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => openDrawer('colors')}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold transition-opacity hover:opacity-90 cursor-pointer whitespace-nowrap shrink-0"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-contrast)',
                borderRadius: 'var(--radius-control)',
              }}
            >
              <Palette className="w-3.5 h-3.5" />
              <span>{t.customizeTheme}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-[1400px] mx-auto px-4 sm:px-6 py-6 flex flex-col gap-6">
        {/* Intro Title + Cloud Account & Quick Language Bar */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="flex flex-col gap-1.5 max-w-3xl">
            <h1
              className="text-2xl sm:text-3xl font-bold font-display tracking-tight"
              style={{ textWrap: 'balance', color: 'var(--text-primary)' }}
            >
              {t.heroHeading}
            </h1>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {t.heroSub}
            </p>
          </div>

          {/* Cloud Auth + Quick Language + Settings Toolbar */}
          <div className="flex flex-col lg:items-end gap-2 shrink-0">
            <div className="flex flex-wrap items-center gap-2">
              {/* Cloud Account Button */}
              {user ? (
                <div
                  className="inline-flex items-center gap-2.5 px-3 py-1.5"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    border: '1px solid var(--border-hairline)',
                    borderRadius: 'var(--radius-control)',
                  }}
                >
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName || 'User'}
                      referrerPolicy="no-referrer"
                      className="w-6 h-6 rounded-full object-cover shrink-0"
                    />
                  ) : (
                    <Cloud className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
                  )}
                  <div className="flex flex-col leading-tight max-w-[140px]">
                    <span className="text-xs font-semibold truncate">
                      {user.displayName || user.email}
                    </span>
                    <span className="text-[10px] truncate" style={{ color: 'var(--accent)' }}>
                      {t.cloudSynced}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    disabled={authLoading}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium hover:opacity-80 cursor-pointer whitespace-nowrap"
                    style={{
                      backgroundColor: 'var(--bg-surface-alt)',
                      borderRadius: 'calc(var(--radius-control) - 2px)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <LogOut className="w-3 h-3" />
                    <span>{t.signOut}</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleSignIn}
                  disabled={authLoading}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    border: '1px solid var(--border-strong)',
                    borderRadius: 'var(--radius-control)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <LogIn className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                  <span>{authLoading ? t.signingIn : t.signInCloud}</span>
                </button>
              )}

              {/* Quick Language Toggle */}
              <div
                className="inline-flex items-center gap-1 p-1"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px solid var(--border-hairline)',
                  borderRadius: 'var(--radius-control)',
                }}
              >
                <button
                  type="button"
                  onClick={() => handleSettingsChange({ ...settings, lang: 'ar' })}
                  className="px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  style={{
                    borderRadius: 'calc(var(--radius-control) - 2px)',
                    backgroundColor: lang === 'ar' ? 'var(--accent)' : 'transparent',
                    color: lang === 'ar' ? 'var(--accent-contrast)' : 'var(--text-secondary)',
                  }}
                >
                  العربية
                </button>
                <button
                  type="button"
                  onClick={() => handleSettingsChange({ ...settings, lang: 'en' })}
                  className="px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  style={{
                    borderRadius: 'calc(var(--radius-control) - 2px)',
                    backgroundColor: lang === 'en' ? 'var(--accent)' : 'transparent',
                    color: lang === 'en' ? 'var(--accent-contrast)' : 'var(--text-secondary)',
                  }}
                >
                  English
                </button>
              </div>

              <button
                type="button"
                onClick={() => openDrawer('settings')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px solid var(--border-hairline)',
                  borderRadius: 'var(--radius-control)',
                  color: 'var(--text-primary)',
                }}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>{t.navSettings}</span>
              </button>
            </div>

            <div
              className="inline-flex items-center gap-1.5 text-[11px] font-medium"
              style={{ color: '#F59E0B' }}
            >
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{t.cloudAccountNotice}</span>
            </div>
          </div>
        </div>

        {/* Explorer */}
        <BeatmapExplorer
          settings={settings}
          query={query}
          onQueryChange={setQuery}
          modeFilter={modeFilter}
          onModeFilterChange={setModeFilter}
          statusFilter={statusFilter}
          onStatusFilterChange={setStatusFilter}
          onSubmitSearch={handleSubmitSearch}
          beatmapsets={beatmapsets}
          selectedSetId={selectedSet?.id ?? null}
          onSelectSet={(set) => selectBeatmapset(set)}
          loading={searchLoading}
          error={searchError}
          onUploadFile={handleUploadFile}
          fileLoading={fileLoading}
          fileNotice={fileNotice}
          onDismissFileNotice={() => setFileNotice(null)}
        />

        {/* Two-Column Main Workspace: Map Breakdown + Score Calculator */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 min-w-0">
            <MapBreakdownPanel
              settings={settings}
              beatmapset={selectedSet}
              selectedDiff={selectedDiff}
              onSelectDiff={handleSelectDiff}
              calc={calcResult}
              loading={calcLoading}
            />
          </div>

          <div className="lg:col-span-5 min-w-0 lg:sticky lg:top-20">
            <ScoreCalculatorPanel
              lang={lang}
              decimals={settings.decimals}
              showPpBreakdown={settings.showPpBreakdown}
              mode={selectedDiff?.mode ?? 'osu'}
              state={calcState}
              onChangeState={setCalcState}
              calc={calcResult}
              loading={calcLoading}
              onSaveScore={handleSaveScore}
              justSaved={justSaved}
              onExportPng={handleExportActivePng}
              exportingPng={exportingActivePng}
            />
          </div>
        </div>

        {/* Saved Score Comparisons */}
        <SavedScoresTray
          lang={lang}
          decimals={settings.decimals}
          diffColorStyle={settings.diffColorStyle}
          theme={theme}
          entries={savedScores}
          onDelete={handleDeleteSavedScore}
          onClearAll={handleClearSavedScores}
          onLoadEntry={handleLoadSavedEntry}
        />
      </main>

      {/* Settings & Theme Customizer Drawer */}
      <ThemeStudioDrawer
        open={drawerOpen}
        activeTab={drawerTab}
        onChangeTab={setDrawerTab}
        onClose={() => setDrawerOpen(false)}
        theme={theme}
        onChangeTheme={setTheme}
        settings={settings}
        onChangeSettings={handleSettingsChange}
        savedScores={savedScores}
      />
    </div>
  );
}
