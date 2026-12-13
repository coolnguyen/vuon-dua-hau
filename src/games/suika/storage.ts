import { MAX_TIER } from './constants';

function sanitizeNonNegInt(val: unknown, min = 0): number {
  return typeof val === 'number' && Number.isFinite(val) ? Math.max(min, Math.floor(val)) : min;
}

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
      bestScore: sanitizeNonNegInt(parsed.bestScore),
      bestTier: Math.min(MAX_TIER, sanitizeNonNegInt(parsed.bestTier)),
      gamesPlayed: sanitizeNonNegInt(parsed.gamesPlayed),
      watermelonsCreated: sanitizeNonNegInt(parsed.watermelonsCreated),
    };
    memoryRecord = clean;
    return { ...clean };
  } catch {
    return { ...memoryRecord };
  }
}

export function saveSuikaRecord(update: Partial<SuikaRecord>): SuikaRecord {
  const current = loadSuikaRecord();
  const next: SuikaRecord = {
    bestScore: Math.max(current.bestScore, sanitizeNonNegInt(update.bestScore, 0)),
    bestTier: Math.min(MAX_TIER, Math.max(current.bestTier, sanitizeNonNegInt(update.bestTier, 0))),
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
