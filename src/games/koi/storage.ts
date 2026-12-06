export interface KoiRecord {
  bestScore: number;
  bestRound: number;
  orbsPocketed: number;
}

const KEY = 'ho_ca_koi_record_v1';
let mem: KoiRecord = { bestScore: 0, bestRound: 1, orbsPocketed: 0 };

export function loadKoiRecord(): KoiRecord {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return { ...mem };
    const p = JSON.parse(raw) as Partial<KoiRecord>;
    mem = {
      bestScore: typeof p.bestScore === 'number' && Number.isFinite(p.bestScore) ? Math.max(0, Math.floor(p.bestScore)) : 0,
      bestRound: typeof p.bestRound === 'number' && Number.isFinite(p.bestRound) ? Math.max(1, Math.floor(p.bestRound)) : 1,
      orbsPocketed: typeof p.orbsPocketed === 'number' && Number.isFinite(p.orbsPocketed) ? Math.max(0, Math.floor(p.orbsPocketed)) : 0,
    };
    return { ...mem };
  } catch {
    return { ...mem };
  }
}

import { sanitizeNonNegInt } from '../../core/storage';

export function saveKoiRecord(update: Partial<KoiRecord>): KoiRecord {
  const cur = loadKoiRecord();
  const next: KoiRecord = {
    bestScore: Math.max(cur.bestScore, sanitizeNonNegInt(update.bestScore, 0)),
    bestRound: Math.max(cur.bestRound, sanitizeNonNegInt(update.bestRound, cur.bestRound)),
    orbsPocketed: Math.max(
      cur.orbsPocketed,
      sanitizeNonNegInt(update.orbsPocketed, cur.orbsPocketed),
    ),
  };
  mem = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // fallback
  }
  return { ...next };
}
