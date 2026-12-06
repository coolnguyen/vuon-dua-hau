export interface FireworksRecord {
  bestScore: number;
  bestChain: number;
  bestWave: number;
}

const KEY = 'khu_vuon_fireworks_record_v1';

export function loadFireworksRecord(): FireworksRecord {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return { bestScore: 0, bestChain: 0, bestWave: 1 };
    const parsed = JSON.parse(raw) as Partial<FireworksRecord>;
    return {
      bestScore: typeof parsed.bestScore === 'number' && Number.isFinite(parsed.bestScore) ? Math.max(0, Math.floor(parsed.bestScore)) : 0,
      bestChain: typeof parsed.bestChain === 'number' && Number.isFinite(parsed.bestChain) ? Math.max(0, Math.floor(parsed.bestChain)) : 0,
      bestWave: typeof parsed.bestWave === 'number' && Number.isFinite(parsed.bestWave) ? Math.max(1, Math.floor(parsed.bestWave)) : 1,
    };
  } catch {
    return { bestScore: 0, bestChain: 0, bestWave: 1 };
  }
}

export function saveFireworksRecord(next: FireworksRecord): FireworksRecord {
  const cur = loadFireworksRecord();
  const merged: FireworksRecord = {
    bestScore: Math.max(cur.bestScore, Math.floor(next.bestScore)),
    bestChain: Math.max(cur.bestChain, Math.floor(next.bestChain)),
    bestWave: Math.max(cur.bestWave, Math.floor(next.bestWave)),
  };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(merged));
  } catch {
    // ignore storage errors
  }
  return merged;
}
