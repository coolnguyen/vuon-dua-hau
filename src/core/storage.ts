import { getDailyDateKey } from './rng';

export interface Pack30Record {
  bestScore: number;
  dailyBest: number;
  dailyDate: string;
  plays: number;
}

const PREFIX = 'kvvl_p30_rec_v1_';
const FAVORITES_KEY = 'kvvl_hub_favorites_v1';
const RECENTS_KEY = 'kvvl_hub_recents_v1';
const MAX_RECENTS = 6;

/**
 * Strips Vietnamese diacritics & normalizes casing/spacing for accent-insensitive search.
 * Example: "Vườn Dưa Hấu" -> "vuon dua hau", "Đèn Lồng" -> "den long"
 */
export function normalizeViText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function loadPack30Record(gameId: string): Pack30Record {
  const today = getDailyDateKey();
  try {
    const raw = window.localStorage.getItem(PREFIX + gameId);
    if (!raw) return { bestScore: 0, dailyBest: 0, dailyDate: today, plays: 0 };
    const p = JSON.parse(raw) as Partial<Pack30Record>;
    const sameDay = p.dailyDate === today;
    return {
      bestScore:
        typeof p.bestScore === 'number' && Number.isFinite(p.bestScore)
          ? Math.max(0, Math.floor(p.bestScore))
          : 0,
      dailyBest:
        sameDay && typeof p.dailyBest === 'number' && Number.isFinite(p.dailyBest)
          ? Math.max(0, Math.floor(p.dailyBest))
          : 0,
      dailyDate: today,
      plays:
        typeof p.plays === 'number' && Number.isFinite(p.plays)
          ? Math.max(0, Math.floor(p.plays))
          : 0,
    };
  } catch {
    return { bestScore: 0, dailyBest: 0, dailyDate: today, plays: 0 };
  }
}

export function sanitizeNonNegInt(val: unknown, min = 0): number {
  return typeof val === 'number' && Number.isFinite(val) ? Math.max(min, Math.floor(val)) : min;
}

export function savePack30Record(
  gameId: string,
  score: number,
  isDaily: boolean,
  incrementPlay = false,
): Pack30Record {
  const cur = loadPack30Record(gameId);
  const s = sanitizeNonNegInt(score, 0);
  const next: Pack30Record = {
    bestScore: Math.max(cur.bestScore, s),
    dailyBest: isDaily ? Math.max(cur.dailyBest, s) : cur.dailyBest,
    dailyDate: getDailyDateKey(),
    plays: cur.plays + (incrementPlay ? 1 : 0),
  };
  try {
    window.localStorage.setItem(PREFIX + gameId, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
  return next;
}

export function resetPack30Record(gameId: string): Pack30Record {
  const fresh: Pack30Record = { bestScore: 0, dailyBest: 0, dailyDate: getDailyDateKey(), plays: 0 };
  try {
    window.localStorage.removeItem(PREFIX + gameId);
  } catch {
    // ignore
  }
  return fresh;
}

export function loadFavoriteGames(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(FAVORITES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string' && id.trim().length > 0);
  } catch {
    return [];
  }
}

export function toggleFavoriteGame(gameId: string): string[] {
  const current = loadFavoriteGames();
  const cleanId = typeof gameId === 'string' ? gameId.trim() : '';
  if (!cleanId) return current;
  const exists = current.includes(cleanId);
  const next = exists ? current.filter((id) => id !== cleanId) : [cleanId, ...current];
  try {
    window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function loadRecentGames(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
      .slice(0, MAX_RECENTS);
  } catch {
    return [];
  }
}

export function recordRecentGame(gameId: string): string[] {
  const current = loadRecentGames();
  const cleanId = typeof gameId === 'string' ? gameId.trim() : '';
  if (!cleanId) return current;
  const next = [cleanId, ...current.filter((id) => id !== cleanId)].slice(0, MAX_RECENTS);
  try {
    window.localStorage.setItem(RECENTS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}
