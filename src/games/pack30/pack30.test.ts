import assert from 'node:assert/strict';
import test from 'node:test';
import { arcadeAudio } from '../../core/audio';
import { JuiceSystem } from '../../core/juice';
import { createGameRng } from '../../core/rng';
import { PACK30_BY_ID, PACK30_GAMES } from './catalog';
import type { Pack30Input } from './types';
import { PACK_H, PACK_W } from './types';

function emptyInput(): Pack30Input {
  return {
    keys: new Set<string>(),
    justPressed: new Set<string>(),
    pointerX: PACK_W / 2,
    pointerY: PACK_H / 2,
    pointerDown: false,
    justClicked: false,
  };
}

test('PACK30_GAMES contains 60 unique games numbered 1..60', () => {
  assert.equal(PACK30_GAMES.length, 60);
  const ids = new Set<string>();
  const nums = new Set<number>();
  for (const g of PACK30_GAMES) {
    assert.ok(!ids.has(g.id), `Duplicate id: ${g.id}`);
    assert.ok(!nums.has(g.number), `Duplicate number: ${g.number}`);
    assert.ok(g.title.trim().length > 0);
    assert.ok(g.rule5s.trim().length > 10);
    assert.ok(g.twist.trim().length > 10);
    assert.equal(PACK30_BY_ID[g.id], g);
    ids.add(g.id);
    nums.add(g.number);
  }
  for (let i = 1; i <= 60; i++) {
    assert.ok(nums.has(i), `Missing game number #${i}`);
  }
});

test('Every game supports deterministic Daily Seed initialization and 3s simulation without NaN', () => {
  arcadeAudio.setMuted(true);
  for (const g of PACK30_GAMES) {
    const s1 = g.init(createGameRng(g.id, true));
    const s2 = g.init(createGameRng(g.id, true));
    const j1 = new JuiceSystem();
    const j2 = new JuiceSystem();

    for (let f = 0; f < 180; f++) {
      const inp = emptyInput();
      if (f === 20) inp.justPressed = new Set(['Space', 'Digit1', 'ArrowRight']);
      if (f === 45) {
        inp.justClicked = true;
        inp.pointerX = PACK_W * 0.4;
        inp.pointerY = PACK_H * 0.65;
      }
      if (!s1.over) g.step(s1, 1 / 60, inp, j1, arcadeAudio);
      if (!s2.over) g.step(s2, 1 / 60, inp, j2, arcadeAudio);
    }

    const h1 = g.getHud(s1);
    const h2 = g.getHud(s2);
    assert.ok(Number.isFinite(h1.score), `${g.id} score must be finite`);
    assert.ok(Number.isFinite(h1.lives), `${g.id} lives must be finite`);
    assert.equal(h1.score, h2.score, `${g.id} Daily Seed score must be deterministic`);
    assert.equal(h1.lives, h2.lives, `${g.id} Daily Seed lives must be deterministic`);
  }
});

test('Every single one of the 60 games has a genuine reachable Game Over condition', () => {
  arcadeAudio.setMuted(true);
  const dt = 0.05; // 20Hz coarse step for fast simulation up to 120s virtual time

  for (const g of PACK30_GAMES) {
    const s = g.init(createGameRng(g.id, true));
    const juice = new JuiceSystem();

    // First try pure inactivity / timeout / incoming hazards (up to 90s virtual time)
    for (let step = 0; step < 1800 && !s.over; step++) {
      const inp = emptyInput();
      // For move-limited turn-based puzzles that wait for player clicks (e.g. chroma-flood, reverse-lock),
      // periodically send valid-but-suboptimal clicks/keys after 10s if still alive
      if (step > 200 && step % 6 === 0) {
        const keyCycle = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Space', 'ArrowLeft', 'ArrowRight'];
        const k = keyCycle[(step / 6) % keyCycle.length];
        inp.justPressed = new Set([k]);
        inp.justClicked = true;
        inp.pointerX = 80 + ((step * 37) % 400);
        inp.pointerY = 120 + ((step * 53) % 260);
      }
      g.step(s, dt, inp, juice, arcadeAudio);
    }

    assert.equal(
      s.over,
      true,
      `Game #${g.number} (${g.id}) never reached Game Over — check lose condition!`,
    );
    assert.ok(
      s.overReason.trim().length > 0,
      `Game #${g.number} (${g.id}) must set a non-empty Vietnamese overReason`,
    );
  }
});
