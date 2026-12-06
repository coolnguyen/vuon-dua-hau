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

function rgbToHex(r: number, g: number, b: number): string {
  const to2 = (v: number) =>
    Math.max(0, Math.min(255, Math.round(v)))
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
  return `#${to2(r)}${to2(g)}${to2(b)}`;
}

/**
 * Computes WCAG 2.1 relative luminance for a 3- or 6-digit hex color.
 */
export function getRelativeLuminance(hex: string): number {
  const rgb = parseHexRgb(hex);
  if (!rgb) return 0;

  const toLinear = (channel255: number): number => {
    const s = channel255 / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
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
  const darkSlate = getContrastRatio(bgHex, '#0B1220');
  const pureWhite = getContrastRatio(bgHex, '#FFFFFF');
  if (darkSlate >= 4.5 || pureWhite >= 4.5) {
    return darkSlate >= pureWhite ? '#0B1220' : '#FFFFFF';
  }
  const pureBlack = getContrastRatio(bgHex, '#000000');
  if (pureBlack >= pureWhite && pureBlack >= darkSlate) {
    return '#000000';
  }
  return pureWhite >= darkSlate ? '#FFFFFF' : '#0B1220';
}

/**
 * Preserves a semantic foreground hue (accent, muted, medal, or rank grade) while
 * smoothly darkening or lightening it just enough to meet WCAG AA (>= 4.5:1) against bgHex.
 */
export function ensureReadableTextHex(fgHex: string, bgHex: string, minRatio = 4.55): string {
  if (getContrastRatio(fgHex, bgHex) >= minRatio) {
    return fgHex;
  }
  const fgRgb = parseHexRgb(fgHex);
  if (!fgRgb) {
    return getContrastTextHex(bgHex);
  }

  const ratioBlack = getContrastRatio('#000000', bgHex);
  const ratioWhite = getContrastRatio('#FFFFFF', bgHex);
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
    if (getContrastRatio(cand, bgHex) >= minRatio) {
      best = cand;
      hi = mid;
    } else {
      lo = mid;
    }
  }
  return best;
}

/**
 * Computes flow/fever state from the player's current combo streak.
 * Pure function so Fever escalation is deterministic and unit-tested.
 */
export function computeFeverState(combo: number): FeverState {
  const c = Math.max(0, Math.floor(combo));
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
  const s = Math.max(0, score);
  if (s >= 2800) return 'diamond';
  if (s >= 1400) return 'gold';
  if (s >= 600) return 'silver';
  if (s >= 200) return 'bronze';
  return 'none';
}

export function getNextMedalInfo(score: number): NextMedalInfo {
  const s = Math.max(0, Math.floor(score));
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
  const s = Math.max(0, score);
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
  const s = Math.max(0, Math.floor(score));
  const best = Math.max(0, Math.floor(prevBest));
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
      if (nextInfo.remaining > 0 && (nextInfo.remaining <= Math.max(70, Math.round(span * 0.35)) || s >= 120)) {
        nearMissText = `Còn ${nextInfo.remaining.toLocaleString('vi-VN')} điểm nữa chạm Huy chương ${nextInfo.next.label}!`;
      }
    }
  }

  return { grade, medal, isNewBest, nearMissText };
}

export function countMedals(bestScores: Record<string, number>): number {
  return Object.values(bestScores).filter((s) => getMedalTier(s) !== 'none').length;
}
