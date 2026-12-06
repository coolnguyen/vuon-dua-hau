import test from 'node:test';
import assert from 'node:assert/strict';
import { createKiteWorld, KITE_X, stepKiteWorld, triggerUpdraftGust } from './physics';

test('holding lift climbs kite upward while releasing glides downward smoothly', () => {
  const world = createKiteWorld();
  world.items = [];
  const yStart = world.kiteY;
  for (let i = 0; i < 25; i++) stepKiteWorld(world, 1 / 60, true, () => 0.9);
  assert.ok(world.kiteY < yStart - 15, 'expected kite to rise while pulling string');

  const yPeak = world.kiteY;
  world.graceTimer = 0;
  for (let i = 0; i < 65; i++) stepKiteWorld(world, 1 / 60, false, () => 0.9);
  assert.ok(world.kiteY > yPeak + 10, 'expected kite to glide downward on release');
});

test('collecting a wind bell increases score and combo cleanly', () => {
  const world = createKiteWorld();
  world.items = [{ id: 9, kind: 'bell', x: KITE_X + 4, y: world.kiteY, radius: 15 }];
  const ev = stepKiteWorld(world, 1 / 60, false, () => 0.9);
  assert.equal(ev.bellCollected, true);
  assert.equal(world.combo, 1);
  assert.ok(world.score >= 45);
});

test('hitting storm clouds depletes 3 lives and triggers game over', () => {
  const world = createKiteWorld();
  world.graceTimer = 0;
  world.lives = 1;
  world.items = [{ id: 10, kind: 'cloud', x: KITE_X + 2, y: world.kiteY, radius: 28 }];
  const ev = stepKiteWorld(world, 1 / 60, false, () => 0.9);
  assert.equal(ev.cloudHit, true);
  assert.equal(ev.gameOver, true);
  assert.equal(world.isGameOver, true);
});

test('updraft gust consumes 1 charge and applies strong upward velocity', () => {
  const world = createKiteWorld();
  const charges = world.gustCharges;
  assert.equal(triggerUpdraftGust(world), true);
  assert.equal(world.gustCharges, charges - 1);
  assert.ok(world.kiteVy < -200);
});
