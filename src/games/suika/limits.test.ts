import assert from 'node:assert/strict';
import test from 'node:test';
import { createSeededRng } from '../../core/rng';
import { assertAllFinite } from '../../test/propertyHarness';

import {
  clampAimX,
  createFruitBody,
  createSuikaWorld,
  dropCurrentFruit,
  predictDropCenterY,
  rollSpawnTier,
  stepSuikaWorld,
} from './physics';
import { BOX_LEFT, BOX_RIGHT, FRUITS } from './constants';

const ADVERSARIAL_DTS = [0, -0.016, -5, Number.NaN, Infinity, -Infinity, 10];

test('Suika: coincident bodies separate cleanly, predictDropCenterY matches tall stack, and gameover freezes state', () => {
  // Extreme RNG endpoints
  assert.equal(rollSpawnTier(() => 0), 0);
  assert.ok(rollSpawnTier(() => 0.999999) <= 4);
  for (let tier = 0; tier < FRUITS.length; tier++) {
    const r = FRUITS[tier].radius;
    assert.ok(clampAimX(-9999, tier) >= BOX_LEFT + r);
    assert.ok(clampAimX(9999, tier) <= BOX_RIGHT - r);
    assert.ok(Number.isFinite(clampAimX(Number.NaN, tier)));
  }

  // Coincident centers (dx === 0, dy === 0) must separate deterministically without NaN
  const w = createSuikaWorld(createSeededRng(101));
  const a = createFruitBody(1, 0, 200, 400);
  const b = createFruitBody(2, 1, 200, 400);
  w.bodies.push(a, b);
  w.nextId = 3;
  stepSuikaWorld(w, 1 / 60);
  assertAllFinite(w, 'suika-coincident');
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 0, 'Coincident bodies must separate');

  // Tall stack drop prediction stays above highest supporting obstacle
  const stackW = createSuikaWorld(createSeededRng(202));
  stackW.bodies.push(createFruitBody(1, 5, 200, 240));
  const predY = predictDropCenterY(stackW, 200, 1);
  assert.ok(predY < 240, `predictDropCenterY (${predY}) should land above tall fruit at y=240`);

  // Adversarial dt sweep + post-gameover immutability
  for (const dt of ADVERSARIAL_DTS) {
    stepSuikaWorld(w, dt);
    assertAllFinite(w, `suika-dt-${dt}`);
  }
  w.isGameOver = true;
  const frozenScore = w.score;
  const frozenCount = w.bodies.length;
  dropCurrentFruit(w);
  stepSuikaWorld(w, 1 / 60);
  assert.equal(w.score, frozenScore);
  assert.equal(w.bodies.length, frozenCount);
});
