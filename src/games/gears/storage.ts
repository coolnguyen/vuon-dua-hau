export interface GearsRecord {
  bestScore: number;
  bestDelivered: number;
}

const KEY = 'khu_vuon_gears_record_v1';

export function loadGearsRecord(): GearsRecord {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return { bestScore: 0, bestDelivered: 0 };
    const parsed = JSON.parse(raw) as Partial<GearsRecord>;
    return {
      bestScore: typeof parsed.bestScore === 'number' && Number.isFinite(parsed.bestScore) ? Math.max(0, Math.floor(parsed.bestScore)) : 0,
      bestDelivered: typeof parsed.bestDelivered === 'number' && Number.isFinite(parsed.bestDelivered) ? Math.max(0, Math.floor(parsed.bestDelivered)) : 0,
    };
  } catch {
    return { bestScore: 0, bestDelivered: 0 };
  }
}

import { sanitizeNonNegInt } from '../../core/storage';

export function saveGearsRecord(next: GearsRecord): GearsRecord {
  const cur = loadGearsRecord();
  const merged: GearsRecord = {
    bestScore: Math.max(cur.bestScore, sanitizeNonNegInt(next.bestScore, 0)),
    bestDelivered: Math.max(cur.bestDelivered, sanitizeNonNegInt(next.bestDelivered, 0)),
  };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(merged));
  } catch {
    // ignore storage errors
  }
  return merged;
}
