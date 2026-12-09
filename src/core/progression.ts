export type MedalTier = 'none' | 'bronze' | 'silver' | 'gold' | 'diamond';
export type RunGrade = 'C' | 'B' | 'A' | 'S' | 'S+';

export interface FeverState {
  tier: 0 | 1 | 2 | 3;
  label: string;
  multiplier: number;
  color: string;
}

export interface MedalMeta {
  tier: MedalTier;
  label: string;
  minScore: number;
  color: string;
}

export interface NextMedalInfo {
  current: MedalTier;
  next: MedalMeta | null;
  progress: number;
  remaining: number;
}

export interface RunOutcome {
  grade: RunGrade;
  medal: MedalTier;
  isNewBest: boolean;
  nearMissText: string | null;
}

export const MEDAL_TIERS: readonly MedalMeta[] = [
  { tier: 'bronze', label: 'Đồng', minScore: 200, color: '#D97706' },
  { tier: 'silver', label: 'Bạc', minScore: 600, color: '#94A3B8' },
  { tier: 'gold', label: 'Vàng', minScore: 1400, color: '#F59E0B' },
  { tier: 'diamond', label: 'Kim Cương', minScore: 2800, color: '#38BDF8' },
] as const;

export const MEDAL_META_MAP: Record<MedalTier, MedalMeta> = {
  none: { tier: 'none', label: 'Chưa có', minScore: 0, color: '#64748B' },
  bronze: MEDAL_TIERS[0],
  silver: MEDAL_TIERS[1],
  gold: MEDAL_TIERS[2],
  diamond: MEDAL_TIERS[3],
};

function parseHexRgb(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return null;
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
}

const CONTRAST_TEXT_CACHE = new Map<string, '#0B1220' | '#FFFFFF' | '#000000'>();
const READABLE_HEX_CACHE = new Map<string, string>();
const MAX_COLOR_CACHE = 4096;

function safeNonNegInt(n: number): number {
  return typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
}

function safeNonNeg(n: number): number {
  return typeof n === 'number' && Number.isFinite(n) ? Math.max(0, n) : 0;
}

function rgbToHex(r: number, g: number, b: number): string {
  const to2 = (v: number) =>
    Math.max(0, Math.min(255, Math.round(Number.isFinite(v) ? v : 0)))
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
  return `#${to2(r)}${to2(g)}${to2(b)}`;
}

/**
 * Computes WCAG 2.1 relative luminance for a 3- or 6-digit hex color
 * using the IEC 61966-2-1 / WCAG 2.1 normative sRGB threshold (0.04045).
 */
export function getRelativeLuminance(hex: string): number {
  const rgb = parseHexRgb(hex);
  if (!rgb) return 0;

  const toLinear = (channel255: number): number => {
    const s = channel255 / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };

  return 0.2126 * toLinear(rgb[0]) + 0.7152 * toLinear(rgb[1]) + 0.0722 * toLinear(rgb[2]);
}

/**
 * Computes WCAG 2.1 contrast ratio between two hex colors (range 1..21).
 */
export function getContrastRatio(hexA: string, hexB: string): number {
  const lumA = getRelativeLuminance(hexA);
  const lumB = getRelativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Selects a crisp, high-contrast button foreground color (#0B1220, #FFFFFF, or #000000)
 * guaranteeing WCAG AA >= 4.5:1 across every accent palette in the 70-game catalog.
 */
export function getContrastTextHex(bgHex: string): '#0B1220' | '#FFFFFF' | '#000000' {
  const key = typeof bgHex === 'string' ? bgHex.trim().toUpperCase() : '';
  const cached = CONTRAST_TEXT_CACHE.get(key);
  if (cached) return cached;

  const darkSlate = getContrastRatio(key, '#0B1220');
  const pureWhite = getContrastRatio(key, '#FFFFFF');
  let res: '#0B1220' | '#FFFFFF' | '#000000';
  if (darkSlate >= 4.5 || pureWhite >= 4.5) {
    res = darkSlate >= pureWhite ? '#0B1220' : '#FFFFFF';
  } else {
    const pureBlack = getContrastRatio(key, '#000000');
    if (pureBlack >= pureWhite && pureBlack >= darkSlate) {
      res = '#000000';
    } else {
      res = pureWhite >= darkSlate ? '#FFFFFF' : '#0B1220';
    }
  }
  if (CONTRAST_TEXT_CACHE.size >= MAX_COLOR_CACHE) CONTRAST_TEXT_CACHE.clear();
  CONTRAST_TEXT_CACHE.set(key, res);
  return res;
}

/**
 * Preserves a semantic foreground hue (accent, muted, medal, or rank grade) while
 * smoothly darkening or lightening it just enough to meet WCAG AA (>= minRatio) against bgHex.
 */
export function ensureReadableTextHex(fgHex: string, bgHex: string, minRatio = 4.55): string {
  const targetRatio = Number.isFinite(minRatio) ? Math.max(1, Math.min(21, minRatio)) : 4.55;
  const fgRgb = typeof fgHex === 'string' ? parseHexRgb(fgHex) : null;
  const bgKey = typeof bgHex === 'string' ? bgHex.trim().toUpperCase() : '#000000';
  if (!fgRgb) {
    return getContrastTextHex(bgKey);
  }
  const normalizedFg = rgbToHex(fgRgb[0], fgRgb[1], fgRgb[2]);
  const cacheKey = `${normalizedFg}|${bgKey}|${targetRatio.toFixed(2)}`;
  const cached = READABLE_HEX_CACHE.get(cacheKey);
  if (cached) return cached;

  if (getContrastRatio(normalizedFg, bgKey) >= targetRatio) {
    if (READABLE_HEX_CACHE.size >= MAX_COLOR_CACHE) READABLE_HEX_CACHE.clear();
    READABLE_HEX_CACHE.set(cacheKey, normalizedFg);
    return normalizedFg;
  }

  const ratioBlack = getContrastRatio('#000000', bgKey);
  const ratioWhite = getContrastRatio('#FFFFFF', bgKey);
  const target: [number, number, number] =
    ratioBlack >= ratioWhite ? [0, 0, 0] : [255, 255, 255];

  let lo = 0;
  let hi = 1;
  let best = rgbToHex(target[0], target[1], target[2]);

  for (let i = 0; i < 16; i++) {
    const mid = (lo + hi) * 0.5;
    const cand = rgbToHex(
      fgRgb[0] + (target[0] - fgRgb[0]) * mid,
      fgRgb[1] + (target[1] - fgRgb[1]) * mid,
      fgRgb[2] + (target[2] - fgRgb[2]) * mid,
    );
    if (getContrastRatio(cand, bgKey) >= targetRatio) {
      best = cand;
      hi = mid;
    } else {
      lo = mid;
    }
  }
  if (READABLE_HEX_CACHE.size >= MAX_COLOR_CACHE) READABLE_HEX_CACHE.clear();
  READABLE_HEX_CACHE.set(cacheKey, best);
  return best;
}

/**
 * Adjusts a non-text UI color (icon, border, star, progress fill) to guarantee WCAG 1.4.11 (>= 3.05:1).
 */
export function ensureUiContrastHex(fgHex: string, bgHex: string, minRatio = 3.1): string {
  return ensureReadableTextHex(fgHex, bgHex, minRatio);
}

/**
 * Computes flow/fever state from the player's current combo streak.
 * Pure function so Fever escalation is deterministic and unit-tested.
 */
export function computeFeverState(combo: number): FeverState {
  const c = safeNonNegInt(combo);
  if (c >= 15) {
    return { tier: 3, label: 'HUYỀN THOẠI ×3', multiplier: 3, color: '#F472B6' };
  }
  if (c >= 10) {
    return { tier: 2, label: 'BÙNG NỔ ×2', multiplier: 2, color: '#F59E0B' };
  }
  if (c >= 5) {
    return { tier: 1, label: 'HƯNG PHẤN ×1.5', multiplier: 1.5, color: '#38BDF8' };
  }
  return { tier: 0, label: '', multiplier: 1, color: '#94A3B8' };
}

export function getMedalTier(score: number): MedalTier {
  const s = safeNonNeg(score);
  if (s >= 2800) return 'diamond';
  if (s >= 1400) return 'gold';
  if (s >= 600) return 'silver';
  if (s >= 200) return 'bronze';
  return 'none';
}

export function getNextMedalInfo(score: number): NextMedalInfo {
  const s = safeNonNegInt(score);
  const current = getMedalTier(s);
  const next = MEDAL_TIERS.find((m) => s < m.minScore) ?? null;
  if (!next) {
    return { current, next: null, progress: 1, remaining: 0 };
  }
  const prevThreshold = MEDAL_META_MAP[current].minScore;
  const span = Math.max(1, next.minScore - prevThreshold);
  const progress = Math.max(0, Math.min(1, (s - prevThreshold) / span));
  return {
    current,
    next,
    progress,
    remaining: Math.max(0, next.minScore - s),
  };
}

export function getRunGrade(score: number): RunGrade {
  const s = safeNonNeg(score);
  if (s >= 2400) return 'S+';
  if (s >= 1200) return 'S';
  if (s >= 550) return 'A';
  if (s >= 200) return 'B';
  return 'C';
}

/**
 * Evaluates a finished run to produce rank grade, earned medal, new-record status,
 * and a high-leverage near-miss hook when the player is tantalizingly close to a milestone.
 */
export function evaluateRunOutcome(score: number, prevBest: number): RunOutcome {
  const s = safeNonNegInt(score);
  const best = safeNonNegInt(prevBest);
  const medal = getMedalTier(s);
  const grade = getRunGrade(s);
  const isNewBest = s > 0 && s > best;

  let nearMissText: string | null = null;

  if (!isNewBest && best > 0 && s > 0) {
    const gapToBest = best - s;
    if (gapToBest > 0 && gapToBest <= Math.max(60, Math.round(best * 0.28))) {
      nearMissText = `Chỉ thiếu ${gapToBest.toLocaleString('vi-VN')} điểm nữa là phá kỷ lục!`;
    }
  }

  if (!nearMissText) {
    const nextInfo = getNextMedalInfo(s);
    if (nextInfo.next) {
      const span = Math.max(1, nextInfo.next.minScore - MEDAL_META_MAP[nextInfo.current].minScore);
      const nearNextMedal =
        nextInfo.remaining > 0 &&
        (nextInfo.remaining <= Math.max(70, Math.round(span * 0.35)) ||
          (nextInfo.current === 'none' && s >= 120));
      if (nearNextMedal) {
        nearMissText = `Còn ${nextInfo.remaining.toLocaleString('vi-VN')} điểm nữa chạm Huy chương ${nextInfo.next.label}!`;
      }
    }
  }

  return { grade, medal, isNewBest, nearMissText };
}

export function countMedals(bestScores: Record<string, number>): number {
  return Object.values(bestScores).filter((s) => getMedalTier(s) !== 'none').length;
}


export const ARCADE_COLLECTION_VERSION = '2.1.0';

export interface ArcadeMasteryBreakdown {
  readonly version: string;
  readonly totalGames: number;
  readonly medaledCount: number;
  readonly goldOrHigherCount: number;
  readonly diamondCount: number;
  readonly completionPercent: number;
  readonly nextClosestGameId: string | null;
  readonly nextClosestPointsNeeded: number | null;
}

export function computeArcadeMasterySummary(
  entries: ReadonlyArray<{ readonly id: string; readonly bestScore: number }>,
): ArcadeMasteryBreakdown {
  const safeEntries = Array.isArray(entries) ? entries : [];
  const totalGames = safeEntries.length;
  let medaledCount = 0;
  let goldOrHigherCount = 0;
  let diamondCount = 0;
  let nextClosestGameId: string | null = null;
  let nextClosestPointsNeeded: number | null = null;

  for (const item of safeEntries) {
    const score = Number.isFinite(item.bestScore) && item.bestScore > 0 ? Math.floor(item.bestScore) : 0;
    const tier = getMedalTier(score);
    if (tier !== 'none') medaledCount += 1;
    if (tier === 'gold' || tier === 'diamond') goldOrHigherCount += 1;
    if (tier === 'diamond') diamondCount += 1;

    const nextInfo = getNextMedalInfo(score);
    if (nextInfo && nextInfo.remaining > 0) {
      if (nextClosestPointsNeeded === null || nextInfo.remaining < nextClosestPointsNeeded) {
        nextClosestPointsNeeded = nextInfo.remaining;
        nextClosestGameId = item.id;
      }
    }
  }

  const completionPercent =
    totalGames > 0 ? Math.round((medaledCount / totalGames) * 1000) / 10 : 0;

  return {
    version: ARCADE_COLLECTION_VERSION,
    totalGames,
    medaledCount,
    goldOrHigherCount,
    diamondCount,
    completionPercent,
    nextClosestGameId,
    nextClosestPointsNeeded,
  };
}
