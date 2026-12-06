export interface SuikaRecord {
  bestScore: number;
  bestTier: number;
  gamesPlayed: number;
  watermelonsCreated: number;
}

const RECORD_KEY = 'vuon_dua_hau_record_v1';

const DEFAULT_RECORD: SuikaRecord = {
  bestScore: 0,
  bestTier: 0,
  gamesPlayed: 0,
  watermelonsCreated: 0,
};

let memoryRecord: SuikaRecord = { ...DEFAULT_RECORD };

export function loadSuikaRecord(): SuikaRecord {
  try {
    const raw = window.localStorage.getItem(RECORD_KEY);
    if (!raw) return { ...memoryRecord };
    const parsed = JSON.parse(raw) as Partial<SuikaRecord>;
    const clean: SuikaRecord = {
      bestScore: typeof parsed.bestScore === 'number' && Number.isFinite(parsed.bestScore) ? Math.max(0, Math.floor(parsed.bestScore)) : 0,
      bestTier: typeof parsed.bestTier === 'number' && Number.isFinite(parsed.bestTier) ? Math.min(10, Math.max(0, Math.floor(parsed.bestTier))) : 0,
      gamesPlayed: typeof parsed.gamesPlayed === 'number' && Number.isFinite(parsed.gamesPlayed) ? Math.max(0, Math.floor(parsed.gamesPlayed)) : 0,
      watermelonsCreated: typeof parsed.watermelonsCreated === 'number' && Number.isFinite(parsed.watermelonsCreated) ? Math.max(0, Math.floor(parsed.watermelonsCreated)) : 0,
    };
    memoryRecord = clean;
    return { ...clean };
  } catch {
    return { ...memoryRecord };
  }
}

import { sanitizeNonNegInt } from '../../core/storage';

export function saveSuikaRecord(update: Partial<SuikaRecord>): SuikaRecord {
  const current = loadSuikaRecord();
  const next: SuikaRecord = {
    bestScore: Math.max(current.bestScore, sanitizeNonNegInt(update.bestScore, 0)),
    bestTier: Math.min(10, Math.max(current.bestTier, sanitizeNonNegInt(update.bestTier, 0))),
    gamesPlayed: Math.max(
      current.gamesPlayed,
      sanitizeNonNegInt(update.gamesPlayed, current.gamesPlayed),
    ),
    watermelonsCreated: Math.max(
      current.watermelonsCreated,
      sanitizeNonNegInt(update.watermelonsCreated, current.watermelonsCreated),
    ),
  };
  memoryRecord = next;
  try {
    window.localStorage.setItem(RECORD_KEY, JSON.stringify(next));
  } catch {
    // Graceful in-memory fallback
  }
  return { ...next };
}
