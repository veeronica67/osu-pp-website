import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import type { AppSettings } from './settings/appSettings';
import type { ThemeConfig } from './theme/themeEngine';
import type { OsuMode, SavedScoreEntry } from './types/osu';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export interface LastSessionState {
  beatmapsetId: number;
  beatmapId: number;
  mods: string[];
  clockRate: number;
  lazer: boolean;
  inputMode: 'accuracy' | 'counts';
  accuracy: number;
  combo: number;
  misses: number;
}

export interface CloudWorkspaceData {
  theme: ThemeConfig;
  settings: AppSettings;
  lastSession?: LastSessionState;
}

function sanitizeHex(hex: string, fallback: string): string {
  return /^#[0-9A-Fa-f]{6}$/.test(hex) ? hex : fallback;
}

function sanitizePresetId(id: string): string {
  const clean = (id || 'custom').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return clean || 'custom';
}

export function sanitizeThemeForFirestore(t: ThemeConfig): ThemeConfig {
  return {
    presetId: sanitizePresetId(t.presetId),
    mode: t.mode === 'light' ? 'light' : 'dark',
    canvas: sanitizeHex(t.canvas, '#0B0D12'),
    surface: sanitizeHex(t.surface, '#121620'),
    accent: sanitizeHex(t.accent, '#EC4899'),
    secondaryAccent: sanitizeHex(t.secondaryAccent, '#38BDF8'),
    radius: t.radius === 'sharp' || t.radius === 'soft' ? t.radius : 'medium',
  };
}

export function sanitizeSettingsForFirestore(s: AppSettings): AppSettings {
  return {
    lang: s.lang === 'en' ? 'en' : 'ar',
    defaultLazer: Boolean(s.defaultLazer),
    decimals: s.decimals === 0 || s.decimals === 1 ? s.decimals : 2,
    previewVolume: Math.min(1, Math.max(0, Number(s.previewVolume) || 0)),
    diffColorStyle:
      s.diffColorStyle === 'heat' || s.diffColorStyle === 'monochrome'
        ? s.diffColorStyle
        : 'official',
    defaultMode: ['0', '1', '2', '3'].includes(s.defaultMode) ? s.defaultMode : '',
    useUnicode: Boolean(s.useUnicode),
    showStrainChart: Boolean(s.showStrainChart),
    showPpBreakdown: Boolean(s.showPpBreakdown),
    diffSortOrder: s.diffSortOrder === 'desc' ? 'desc' : 'asc',
  };
}

export function sanitizeLastSessionForFirestore(ls: LastSessionState): LastSessionState {
  return {
    beatmapsetId: Math.max(1, Math.floor(Number(ls.beatmapsetId) || 1)),
    beatmapId: Math.max(1, Math.floor(Number(ls.beatmapId) || 1)),
    mods: Array.isArray(ls.mods)
      ? ls.mods.filter((m): m is string => typeof m === 'string' && m.length <= 8).slice(0, 15)
      : [],
    clockRate: Math.min(2.0, Math.max(0.5, Number(ls.clockRate) || 1.0)),
    lazer: Boolean(ls.lazer),
    inputMode: ls.inputMode === 'counts' ? 'counts' : 'accuracy',
    accuracy: Math.min(100, Math.max(0, Number(ls.accuracy) || 0)),
    combo: Math.max(0, Math.floor(Number(ls.combo) || 0)),
    misses: Math.max(0, Math.floor(Number(ls.misses) || 0)),
  };
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export async function loadUserWorkspace(
  uid: string
): Promise<{ workspace: CloudWorkspaceData | null; scores: SavedScoreEntry[] }> {
  const userPath = `users/${uid}`;
  let workspace: CloudWorkspaceData | null = null;

  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (snap.exists()) {
      const data = snap.data();
      workspace = {
        theme: data.theme as ThemeConfig,
        settings: data.settings as AppSettings,
        ...(data.lastSession ? { lastSession: data.lastSession as LastSessionState } : {}),
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  const scoresPath = `users/${uid}/scores`;
  const scores: SavedScoreEntry[] = [];
  try {
    const q = query(collection(db, 'users', uid, 'scores'), where('uid', '==', uid), limit(30));
    const snap = await getDocs(q);
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const ts = d.createdAt as Timestamp | undefined;
      scores.push({
        id: docSnap.id,
        createdAt: ts && typeof ts.toMillis === 'function' ? ts.toMillis() : Date.now(),
        beatmapsetId: Number(d.beatmapsetId),
        beatmapId: Number(d.beatmapId),
        title: String(d.title || ''),
        artist: String(d.artist || ''),
        version: String(d.version || ''),
        mode: (d.mode || 'osu') as OsuMode,
        mods: Array.isArray(d.mods) ? d.mods : [],
        clockRate: Number(d.clockRate ?? 1),
        lazer: Boolean(d.lazer),
        stars: Number(d.stars ?? 0),
        accuracy: Number(d.accuracy ?? 0),
        combo: Number(d.combo ?? 0),
        maxCombo: Number(d.maxCombo ?? 0),
        misses: Number(d.misses ?? 0),
        grade: String(d.grade || 'SS'),
        pp: Number(d.pp ?? 0),
        ifFcPp: Number(d.ifFcPp ?? 0),
      });
    });
    scores.sort((a, b) => b.createdAt - a.createdAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, scoresPath);
  }

  return { workspace, scores };
}

export async function createUserWorkspace(
  uid: string,
  data: CloudWorkspaceData
): Promise<void> {
  const userPath = `users/${uid}`;
  const payload: Record<string, unknown> = {
    uid,
    theme: sanitizeThemeForFirestore(data.theme),
    settings: sanitizeSettingsForFirestore(data.settings),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (data.lastSession && data.lastSession.beatmapId > 0) {
    payload.lastSession = sanitizeLastSessionForFirestore(data.lastSession);
  }
  try {
    await setDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, userPath);
  }
}

export async function updateUserWorkspaceFields(
  uid: string,
  partial: Partial<CloudWorkspaceData>
): Promise<void> {
  const userPath = `users/${uid}`;
  const updates: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (partial.theme) updates.theme = sanitizeThemeForFirestore(partial.theme);
  if (partial.settings) updates.settings = sanitizeSettingsForFirestore(partial.settings);
  if (partial.lastSession && partial.lastSession.beatmapId > 0) {
    updates.lastSession = sanitizeLastSessionForFirestore(partial.lastSession);
  }
  try {
    await updateDoc(doc(db, 'users', uid), updates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export async function saveScoreToCloud(
  uid: string,
  entry: SavedScoreEntry
): Promise<void> {
  const scoreId = entry.id.replace(/[^a-zA-Z0-9_-]/g, '') || `score_${Date.now()}`;
  const scorePath = `users/${uid}/scores/${scoreId}`;

  const gradeClean = (entry.grade || 'SS').replace(/[^A-Za-z]/g, '').slice(0, 8) || 'SS';

  const payload = {
    uid,
    beatmapsetId: Math.max(1, Math.floor(entry.beatmapsetId)),
    beatmapId: Math.max(1, Math.floor(entry.beatmapId)),
    title: (entry.title || 'Unknown').slice(0, 240),
    artist: (entry.artist || 'Unknown').slice(0, 240),
    version: (entry.version || 'Normal').slice(0, 160),
    mode: ['osu', 'taiko', 'fruits', 'mania'].includes(entry.mode) ? entry.mode : 'osu',
    mods: Array.isArray(entry.mods)
      ? entry.mods.filter((m) => typeof m === 'string' && m.length <= 8).slice(0, 15)
      : [],
    clockRate: Math.min(2.0, Math.max(0.5, Number(entry.clockRate) || 1.0)),
    lazer: Boolean(entry.lazer),
    stars: Math.max(0, Number(entry.stars) || 0),
    accuracy: Math.min(100, Math.max(0, Number(entry.accuracy) || 0)),
    combo: Math.max(0, Math.floor(entry.combo || 0)),
    maxCombo: Math.max(0, Math.floor(entry.maxCombo || 0)),
    misses: Math.max(0, Math.floor(entry.misses || 0)),
    grade: gradeClean,
    pp: Math.max(0, Number(entry.pp) || 0),
    ifFcPp: Math.max(0, Number(entry.ifFcPp) || 0),
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'scores', scoreId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, scorePath);
  }
}

export async function deleteScoreFromCloud(uid: string, scoreId: string): Promise<void> {
  const cleanId = scoreId.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleanId) return;
  const scorePath = `users/${uid}/scores/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'scores', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, scorePath);
  }
}

export async function clearAllScoresFromCloud(uid: string, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const path = `users/${uid}/scores`;
  try {
    const batch = writeBatch(db);
    for (const id of ids.slice(0, 30)) {
      const cleanId = id.replace(/[^a-zA-Z0-9_-]/g, '');
      if (cleanId) {
        batch.delete(doc(db, 'users', uid, 'scores', cleanId));
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
