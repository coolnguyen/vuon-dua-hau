export interface SlingshotRecord {
  bestScore: number;
  bestStage: number;
}

const KEY = 'khu_vuon_slingshot_record_v1';

export function loadSlingshotRecord(): SlingshotRecord {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return { bestScore: 0, bestStage: 1 };
    const parsed = JSON.parse(raw) as Partial<SlingshotRecord>;
    return {
      bestScore: typeof parsed.bestScore === 'number' && Number.isFinite(parsed.bestScore) ? Math.max(0, Math.floor(parsed.bestScore)) : 0,
      bestStage: typeof parsed.bestStage === 'number' && Number.isFinite(parsed.bestStage) ? Math.max(1, Math.floor(parsed.bestStage)) : 1,
    };
  } catch {
    return { bestScore: 0, bestStage: 1 };
  }
}

import { sanitizeNonNegInt } from '../../core/storage';

export function saveSlingshotRecord(next: SlingshotRecord): SlingshotRecord {
  const cur = loadSlingshotRecord();
  const merged: SlingshotRecord = {
    bestScore: Math.max(cur.bestScore, sanitizeNonNegInt(next.bestScore, 0)),
    bestStage: Math.max(cur.bestStage, sanitizeNonNegInt(next.bestStage, 1)),
  };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(merged));
  } catch {
    // ignore storage quota errors
  }
  return merged;
}
