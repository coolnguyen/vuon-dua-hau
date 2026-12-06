export interface BridgeRecord {
  bestScore: number;
  bestCombo: number;
}

const KEY = 'khu_vuon_bridge_record_v1';

export function loadBridgeRecord(): BridgeRecord {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return { bestScore: 0, bestCombo: 0 };
    const parsed = JSON.parse(raw) as Partial<BridgeRecord>;
    return {
      bestScore: typeof parsed.bestScore === 'number' && Number.isFinite(parsed.bestScore) ? Math.max(0, Math.floor(parsed.bestScore)) : 0,
      bestCombo: typeof parsed.bestCombo === 'number' && Number.isFinite(parsed.bestCombo) ? Math.max(0, Math.floor(parsed.bestCombo)) : 0,
    };
  } catch {
    return { bestScore: 0, bestCombo: 0 };
  }
}

import { sanitizeNonNegInt } from '../../core/storage';

export function saveBridgeRecord(next: BridgeRecord): BridgeRecord {
  const cur = loadBridgeRecord();
  const merged: BridgeRecord = {
    bestScore: Math.max(cur.bestScore, sanitizeNonNegInt(next.bestScore, 0)),
    bestCombo: Math.max(cur.bestCombo, sanitizeNonNegInt(next.bestCombo, 0)),
  };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(merged));
  } catch {
    // ignore storage errors
  }
  return merged;
}
