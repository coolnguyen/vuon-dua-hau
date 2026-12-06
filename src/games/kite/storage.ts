export interface KiteRecord {
  bestScore: number;
  bestDistance: number;
}

const KEY = 'canh_dieu_luot_gio_record_v1';
let mem: KiteRecord = { bestScore: 0, bestDistance: 0 };

export function loadKiteRecord(): KiteRecord {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return { ...mem };
    const p = JSON.parse(raw) as Partial<KiteRecord>;
    mem = {
      bestScore: typeof p.bestScore === 'number' && Number.isFinite(p.bestScore) ? Math.max(0, Math.floor(p.bestScore)) : 0,
      bestDistance: typeof p.bestDistance === 'number' && Number.isFinite(p.bestDistance) ? Math.max(0, Math.floor(p.bestDistance)) : 0,
    };
    return { ...mem };
  } catch {
    return { ...mem };
  }
}

import { sanitizeNonNegInt } from '../../core/storage';

export function saveKiteRecord(update: Partial<KiteRecord>): KiteRecord {
  const cur = loadKiteRecord();
  const next: KiteRecord = {
    bestScore: Math.max(cur.bestScore, sanitizeNonNegInt(update.bestScore, 0)),
    bestDistance: Math.max(cur.bestDistance, sanitizeNonNegInt(update.bestDistance, 0)),
  };
  mem = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // fallback
  }
  return { ...next };
}
