export interface StoneRecord {
  bestScore: number;
  bestHeight: number;
  bestStreak: number;
  gamesPlayed: number;
}

const RECORD_KEY = 'thap_da_can_bang_record_v1';

const DEFAULT_RECORD: StoneRecord = {
  bestScore: 0,
  bestHeight: 0,
  bestStreak: 0,
  gamesPlayed: 0,
};

let memoryRecord: StoneRecord = { ...DEFAULT_RECORD };

export function loadStoneRecord(): StoneRecord {
  try {
    const raw = window.localStorage.getItem(RECORD_KEY);
    if (!raw) return { ...memoryRecord };
    const parsed = JSON.parse(raw) as Partial<StoneRecord>;
    const clean: StoneRecord = {
      bestScore:
        typeof parsed.bestScore === 'number' && Number.isFinite(parsed.bestScore)
          ? Math.max(0, Math.floor(parsed.bestScore))
          : 0,
      bestHeight:
        typeof parsed.bestHeight === 'number' && Number.isFinite(parsed.bestHeight)
          ? Math.max(0, Math.floor(parsed.bestHeight))
          : 0,
      bestStreak:
        typeof parsed.bestStreak === 'number' && Number.isFinite(parsed.bestStreak)
          ? Math.max(0, Math.floor(parsed.bestStreak))
          : 0,
      gamesPlayed:
        typeof parsed.gamesPlayed === 'number' && Number.isFinite(parsed.gamesPlayed)
          ? Math.max(0, Math.floor(parsed.gamesPlayed))
          : 0,
    };
    memoryRecord = clean;
    return { ...clean };
  } catch {
    return { ...memoryRecord };
  }
}

import { sanitizeNonNegInt } from '../../core/storage';

export function saveStoneRecord(update: Partial<StoneRecord>): StoneRecord {
  const current = loadStoneRecord();
  const next: StoneRecord = {
    bestScore: Math.max(current.bestScore, sanitizeNonNegInt(update.bestScore, 0)),
    bestHeight: Math.max(current.bestHeight, sanitizeNonNegInt(update.bestHeight, 0)),
    bestStreak: Math.max(current.bestStreak, sanitizeNonNegInt(update.bestStreak, 0)),
    gamesPlayed: Math.max(
      current.gamesPlayed,
      sanitizeNonNegInt(update.gamesPlayed, current.gamesPlayed),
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
