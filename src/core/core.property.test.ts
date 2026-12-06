import assert from 'node:assert/strict';
import test from 'node:test';
import { safeAudioFreq, safeAudioGain, safeScaleIndex } from './audio';
import { exportProgressBackup, getDailySpotlightPair, importProgressBackup } from './backup';
import { JuiceSystem, MAX_JUICE_PARTICLES, MAX_JUICE_POPUPS } from './juice';
import {
  computeFeverState,
  ensureReadableTextHex,
  ensureUiContrastHex,
  evaluateRunOutcome,
  getContrastRatio,
  getContrastTextHex,
  getMedalTier,
  getNextMedalInfo,
  getRelativeLuminance,
  getRunGrade,
} from './progression';
import { createGameRng, createSeededRng, hashString } from './rng';
import {
  loadFavoriteGames,
  loadPack30Record,
  normalizeViText,
  sanitizeNonNegInt,
  savePack30Record,
  toggleFavoriteGame,
} from './storage';
import { PACK30_GAMES } from '../games/pack30/catalog';
import { assertAllFinite, installMockLocalStorage } from '../test/propertyHarness';

test('PRNG (mulberry32 + FNV-1a): uniform [0, 1) distribution and strict determinism', () => {
  const seed = hashString('property-audit:2026');
  const rngA = createSeededRng(seed);
  const rngB = createSeededRng(seed);
  const bins = new Array<number>(10).fill(0);
  const N = 20_000;
  let sum = 0;

  for (let i = 0; i < N; i++) {
    const a = rngA();
    const b = rngB();
    assert.equal(a, b, 'Same seed must emit identical sequence');
    assert.ok(a >= 0 && a < 1, `Value out of [0, 1): ${a}`);
    sum += a;
    bins[Math.min(9, Math.floor(a * 10))]++;
  }

  const mean = sum / N;
  assert.ok(mean > 0.485 && mean < 0.515, `Mean ${mean} drifted outside expected uniform bounds`);

  // Chi-squared goodness-of-fit against uniform 10 bins (df=9, critical p=0.001 is 27.88)
  const expected = N / 10;
  const chi2 = bins.reduce((acc, c) => acc + ((c - expected) ** 2) / expected, 0);
  assert.ok(chi2 < 27.88, `Chi-squared ${chi2.toFixed(2)} failed uniformity check`);

  // Daily RNG determinism across two fresh calls
  const d1 = createGameRng('orbit-pulse', true);
  const d2 = createGameRng('orbit-pulse', true);
  for (let i = 0; i < 32; i++) {
    assert.equal(d1(), d2());
  }
});

test('WCAG 2.1 luminance & contrast helpers satisfy mathematical invariants across 200 random pairs & all 60 Pack30 palettes', () => {
  // IEC 61966-2-1 threshold boundary (0.04045): 10/255 = 0.039215 <= 0.04045, 11/255 = 0.043137 > 0.04045
  const lum10 = getRelativeLuminance('#0A0A0A');
  const lum11 = getRelativeLuminance('#0B0B0B');
  assert.ok(Math.abs(lum10 - 10 / 255 / 12.92) < 1e-9);
  assert.ok(Math.abs(lum11 - Math.pow((11 / 255 + 0.055) / 1.055, 2.4)) < 1e-9);
  assert.equal(getContrastRatio('#000000', '#FFFFFF'), 21);
  assert.equal(getContrastRatio('#FFFFFF', '#000000'), 21);

  const rng = createSeededRng(0x5eed1234);
  const randHex = () => {
    const n = Math.floor(rng() * 0xffffff);
    return `#${n.toString(16).padStart(6, '0').toUpperCase()}`;
  };

  for (let i = 0; i < 200; i++) {
    const fg = randHex();
    const bg = randHex();
    const r1 = getContrastRatio(fg, bg);
    const r2 = getContrastRatio(bg, fg);
    assert.ok(Math.abs(r1 - r2) < 1e-12, 'Contrast ratio must be symmetric');
    assert.ok(r1 >= 1 && r1 <= 21, `Contrast ratio out of [1,21]: ${r1}`);

    const textFg = getContrastTextHex(bg);
    assert.ok(
      getContrastRatio(textFg, bg) >= 4.5,
      `getContrastTextHex(${bg}) = ${textFg} below 4.5:1`,
    );

    const readable = ensureReadableTextHex(fg, bg, 4.55);
    assert.ok(
      getContrastRatio(readable, bg) >= 4.5,
      `ensureReadableTextHex(${fg}, ${bg}) = ${readable} ratio=${getContrastRatio(readable, bg)}`,
    );

    const uiColor = ensureUiContrastHex(fg, bg, 3.1);
    assert.ok(
      getContrastRatio(uiColor, bg) >= 3.0,
      `ensureUiContrastHex(${fg}, ${bg}) = ${uiColor} ratio=${getContrastRatio(uiColor, bg)}`,
    );
  }

  // Verify every single one of the 60 Pack30 games achieves WCAG AA text & 1.4.11 UI contrast
  for (const g of PACK30_GAMES) {
    const accentText = ensureReadableTextHex(g.accentHex, g.surfaceHex, 4.55);
    const mutedText = ensureReadableTextHex(g.mutedHex, g.surfaceHex, 4.55);
    const accentUi = ensureUiContrastHex(g.accentHex, g.surfaceHex, 3.1);
    const ctaText = getContrastTextHex(g.accentHex);

    assert.ok(getContrastRatio(accentText, g.surfaceHex) >= 4.5, `${g.id} accent text AA failed`);
    assert.ok(getContrastRatio(mutedText, g.surfaceHex) >= 4.5, `${g.id} muted text AA failed`);
    assert.ok(getContrastRatio(accentUi, g.surfaceHex) >= 3.0, `${g.id} accent UI 1.4.11 failed`);
    assert.ok(getContrastRatio(ctaText, g.accentHex) >= 4.5, `${g.id} CTA text AA failed`);
  }
});

test('Progression scoring, grades, medals, and Fever states are monotonic and resilient to adversarial inputs', () => {
  const medalOrder = { none: 0, bronze: 1, silver: 2, gold: 3, diamond: 4 };
  const gradeOrder = { C: 0, B: 1, A: 2, S: 3, 'S+': 4 };

  let prevMedal = 0;
  let prevGrade = 0;
  for (let s = 0; s <= 3500; s += 25) {
    const m = medalOrder[getMedalTier(s)];
    const g = gradeOrder[getRunGrade(s)];
    assert.ok(m >= prevMedal, `Medal regressed at score ${s}`);
    assert.ok(g >= prevGrade, `Grade regressed at score ${s}`);
    prevMedal = m;
    prevGrade = g;

    const info = getNextMedalInfo(s);
    assert.ok(info.progress >= 0 && info.progress <= 1);
    assert.ok(info.remaining >= 0);
  }

  // Strict new-best inequality: tying prevBest must NOT claim isNewBest!
  assert.equal(evaluateRunOutcome(500, 500).isNewBest, false);
  assert.equal(evaluateRunOutcome(501, 500).isNewBest, true);
  assert.equal(evaluateRunOutcome(0, 0).isNewBest, false);

  // Adversarial NaN / Infinity / negative inputs
  for (const bad of [Number.NaN, -100, -Infinity, Infinity]) {
    assert.equal(getMedalTier(bad), 'none');
    assert.equal(getRunGrade(bad), 'C');
    assert.equal(computeFeverState(bad).tier, 0);
    const out = evaluateRunOutcome(bad, bad);
    assert.equal(out.isNewBest, false);
    assertAllFinite(getNextMedalInfo(bad), 'nextMedalInfo');
  }
});

test('JuiceSystem respects reducedMotion, WCAG 2.3.1 flash cooldown, pool caps, and adversarial inputs', () => {
  const reduced = new JuiceSystem(true);
  reduced.addShake(20);
  reduced.addFlash('#FFFFFF', 0.5);
  reduced.addZoom(0.05);
  reduced.tick(1 / 60);
  assert.equal(reduced.shakeX, 0);
  assert.equal(reduced.shakeY, 0);
  assert.equal(reduced.flashAlpha, 0);
  assert.equal(reduced.zoomOffset, 0);

  // Full motion: flash cooldown strictly >= 0.35s (< 3Hz WCAG 2.3.1)
  const full = new JuiceSystem(false);
  full.addFlash('#FFFFFF', 0.25);
  const firstAlpha = full.flashAlpha;
  assert.ok(firstAlpha > 0 && firstAlpha <= 0.22);
  // Decay flash partially via tick < 0.35s, then attempt immediate re-flash
  full.tick(0.2);
  const alphaAfterDecay = full.flashAlpha;
  full.addFlash('#FFFFFF', 0.25);
  assert.equal(
    full.flashAlpha,
    alphaAfterDecay,
    'Flash re-trigger within 0.35s cooldown must be suppressed',
  );
  // After cooldown passes (> 0.35s total), flash is allowed again
  full.tick(0.2);
  full.addFlash('#FFFFFF', 0.25);
  assert.ok(full.flashAlpha > 0.15, 'Flash should re-trigger after 0.35s cooldown');

  // Pool cap stress: spawn 2000 particles and 200 popups
  for (let i = 0; i < 100; i++) {
    full.burst(100, 100, '#FF0000', 20);
    full.popup(100, 100, `+${i}`);
    full.popup(100, 100, `++${i}`);
  }
  assert.ok(full.particleCount <= MAX_JUICE_PARTICLES);
  assert.ok(full.popupCount <= MAX_JUICE_POPUPS);

  // Adversarial NaN / Infinity / negative dt & coords
  full.addShake(Number.NaN);
  full.addHitstop(Infinity);
  full.burst(Number.NaN, Infinity, '#FFF', 10);
  for (const badDt of [0, -1, Number.NaN, Infinity, 10]) {
    full.tick(badDt);
  }
  assertAllFinite(
    {
      trauma: full.trauma,
      shakeX: full.shakeX,
      shakeY: full.shakeY,
      zoomOffset: full.zoomOffset,
      hitstop: full.hitstop,
      flashAlpha: full.flashAlpha,
    },
    'juice',
  );
});

test('Storage sanitization and Backup Merge vs Overwrite round-trip invariants', () => {
  const mock = installMockLocalStorage();
  try {
    // Corrupt localStorage directly with NaN, Infinity, negative values, and broken JSON
    mock.store.set(
      'kvvl_p30_rec_v1_orbit-pulse',
      JSON.stringify({ bestScore: -999, dailyBest: null, dailyDate: '2099-01-01', plays: -5 }),
    );
    mock.store.set('kvvl_p30_rec_v1_parry-blade', '{broken json');

    const r1 = loadPack30Record('orbit-pulse');
    assert.equal(r1.bestScore, 0);
    assert.equal(r1.plays, 0);
    const r2 = loadPack30Record('parry-blade');
    assert.equal(r2.bestScore, 0);

    // Save high score locally, then test Merge vs Overwrite import
    savePack30Record('orbit-pulse', 1500, true, true);
    toggleFavoriteGame('suika');
    const localSnapshot = exportProgressBackup();

    // Incoming backup has lower orbit-pulse (400) and higher parry-blade (900) + favorite 'lantern'
    const incoming = {
      ...localSnapshot,
      favorites: ['lantern'],
      pack30: {
        'orbit-pulse': { bestScore: 400, dailyBest: 400, dailyDate: localSnapshot.exportedAt, plays: 1 },
        'parry-blade': { bestScore: 900, dailyBest: 900, dailyDate: localSnapshot.exportedAt, plays: 3 },
      },
    };

    const mergeRes = importProgressBackup(JSON.stringify(incoming), { mode: 'merge' });
    assert.equal(mergeRes.ok, true);
    assert.equal(loadPack30Record('orbit-pulse').bestScore, 1500, 'Merge must keep higher local best');
    assert.equal(loadPack30Record('parry-blade').bestScore, 900, 'Merge must adopt higher incoming best');
    const favAfterMerge = loadFavoriteGames();
    assert.ok(favAfterMerge.includes('suika') && favAfterMerge.includes('lantern'), 'Merge must union favorites');

    // Overwrite mode replaces local record with incoming snapshot
    const overwriteRes = importProgressBackup(JSON.stringify(incoming), { mode: 'overwrite' });
    assert.equal(overwriteRes.ok, true);
    assert.equal(loadPack30Record('orbit-pulse').bestScore, 400, 'Overwrite must replace local score');
    assert.deepEqual(loadFavoriteGames(), ['lantern']);

    // Spotlights determinism & helper sanitization
    const p1 = getDailySpotlightPair('2026-12-06');
    const p2 = getDailySpotlightPair('2026-12-06');
    assert.deepEqual(p1, p2);
    assert.equal(normalizeViText('Vườn   Dưa Hấu — Đèn Lồng'), 'vuon dua hau — den long');
    assert.equal(sanitizeNonNegInt(Number.NaN), 0);
    assert.equal(sanitizeNonNegInt(Infinity), 0);
    assert.equal(sanitizeNonNegInt(-42), 0);
    assert.equal(sanitizeNonNegInt(42.9), 42);
  } finally {
    mock.restore();
  }
});

test('Audio clamp helpers stay strictly within safe Web Audio bounds for adversarial numbers', () => {
  for (const v of [Number.NaN, Infinity, -Infinity, -1000, 0, 1e9, Number.EPSILON]) {
    const f = safeAudioFreq(v, 440);
    const g = safeAudioGain(v, 0.0001, 1);
    const i = safeScaleIndex(v, 10);
    assert.ok(Number.isFinite(f) && f >= 20 && f <= 20000, `Invalid freq: ${f}`);
    assert.ok(Number.isFinite(g) && g >= 0.0001 && g <= 1, `Invalid gain: ${g}`);
    assert.ok(Number.isInteger(i) && i >= 0 && i < 10, `Invalid index: ${i}`);
  }
  assert.equal(safeScaleIndex(5, 0), 0);
});
