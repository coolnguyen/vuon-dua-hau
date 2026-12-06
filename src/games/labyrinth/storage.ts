export interface LabyrinthRecord {
  bestScore: number;
  bestStage: number;
}

const KEY = 'khu_vuon_labyrinth_record_v1';

export function loadLabyrinthRecord(): LabyrinthRecord {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return { bestScore: 0, bestStage: 1 };
    const parsed = JSON.parse(raw) as Partial<LabyrinthRecord>;
    return {
      bestScore: typeof parsed.bestScore === 'number' && Number.isFinite(parsed.bestScore) ? Math.max(0, Math.floor(parsed.bestScore)) : 0,
      bestStage: typeof parsed.bestStage === 'number' && Number.isFinite(parsed.bestStage) ? Math.max(1, Math.floor(parsed.bestStage)) : 1,
    };
  } catch {
    return { bestScore: 0, bestStage: 1 };
  }
}

import { sanitizeNonNegInt } from '../../core/storage';

export function saveLabyrinthRecord(next: LabyrinthRecord): LabyrinthRecord {
  const cur = loadLabyrinthRecord();
  const merged: LabyrinthRecord = {
    bestScore: Math.max(cur.bestScore, sanitizeNonNegInt(next.bestScore, 0)),
    bestStage: Math.max(cur.bestStage, sanitizeNonNegInt(next.bestStage, 1)),
  };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(merged));
  } catch {
    // ignore storage errors
  }
  return merged;
}
