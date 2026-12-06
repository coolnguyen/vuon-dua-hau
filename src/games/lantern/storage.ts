export interface LanternRecord {
  bestScore: number;
  bestStage: number;
  totalLanternsLit: number;
  bestShotCombo: number;
  gamesPlayed: number;
}

const RECORD_KEY = 'den_long_rung_tre_record_v1';
const MUTE_KEY = 'den_long_rung_tre_muted_v1';

const DEFAULT_RECORD: LanternRecord = {
  bestScore: 0,
  bestStage: 1,
  totalLanternsLit: 0,
  bestShotCombo: 0,
  gamesPlayed: 0,
};

let memoryRecord: LanternRecord = { ...DEFAULT_RECORD };
let memoryMuted = false;

export function loadRecord(): LanternRecord {
  try {
    const raw = window.localStorage.getItem(RECORD_KEY);
    if (!raw) return { ...memoryRecord };
    const parsed = JSON.parse(raw) as Partial<LanternRecord>;
    const clean: LanternRecord = {
      bestScore: typeof parsed.bestScore === 'number' && Number.isFinite(parsed.bestScore) ? Math.max(0, Math.floor(parsed.bestScore)) : 0,
      bestStage: typeof parsed.bestStage === 'number' && Number.isFinite(parsed.bestStage) ? Math.max(1, Math.floor(parsed.bestStage)) : 1,
      totalLanternsLit: typeof parsed.totalLanternsLit === 'number' && Number.isFinite(parsed.totalLanternsLit) ? Math.max(0, Math.floor(parsed.totalLanternsLit)) : 0,
      bestShotCombo: typeof parsed.bestShotCombo === 'number' && Number.isFinite(parsed.bestShotCombo) ? Math.max(0, Math.floor(parsed.bestShotCombo)) : 0,
      gamesPlayed: typeof parsed.gamesPlayed === 'number' && Number.isFinite(parsed.gamesPlayed) ? Math.max(0, Math.floor(parsed.gamesPlayed)) : 0,
    };
    memoryRecord = clean;
    return { ...clean };
  } catch {
    return { ...memoryRecord };
  }
}

import { sanitizeNonNegInt } from '../../core/storage';

export function saveRecord(update: Partial<LanternRecord>): LanternRecord {
  const current = loadRecord();
  const next: LanternRecord = {
    bestScore: Math.max(current.bestScore, sanitizeNonNegInt(update.bestScore, 0)),
    bestStage: Math.max(current.bestStage, sanitizeNonNegInt(update.bestStage, 1)),
    totalLanternsLit: Math.max(
      current.totalLanternsLit,
      sanitizeNonNegInt(update.totalLanternsLit, current.totalLanternsLit),
    ),
    bestShotCombo: Math.max(current.bestShotCombo, sanitizeNonNegInt(update.bestShotCombo, 0)),
    gamesPlayed: Math.max(
      current.gamesPlayed,
      sanitizeNonNegInt(update.gamesPlayed, current.gamesPlayed),
    ),
  };
  memoryRecord = next;
  try {
    window.localStorage.setItem(RECORD_KEY, JSON.stringify(next));
  } catch {
    // Graceful in-memory fallback when storage is unavailable
  }
  return { ...next };
}

export function loadMuted(): boolean {
  try {
    const raw = window.localStorage.getItem(MUTE_KEY);
    if (raw === null) return memoryMuted;
    memoryMuted = raw === '1';
    return memoryMuted;
  } catch {
    return memoryMuted;
  }
}

export function saveMuted(muted: boolean): void {
  memoryMuted = muted;
  try {
    window.localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    // Ignore storage errors
  }
}
