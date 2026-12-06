import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BRIDGE_Y,
  createBridgeWorld,
  GROVE_HEIGHT,
  stepBridgeWorld,
  triggerBridgeSnap,
} from './physics';

test('falling jade pearl bounces upward off bamboo bridge and bends spring sag', () => {
  const world = createBridgeWorld();
  const pearl = world.pearls[0];
  pearl.x = world.bridgeX + 20;
  pearl.y = BRIDGE_Y - 18;
  pearl.vy = 210;

  let bounced = false;
  for (let i = 0; i < 12; i++) {
    const ev = stepBridgeWorld(world, 1 / 60, 0, () => 0.5);
    if (ev.bounced) bounced = true;
  }
  assert.equal(bounced, true);
  assert.ok(pearl.vy < -250);
  assert.ok(pearl.bounces >= 1);
  assert.ok(Math.abs(world.bridgeSag) > 0.1);
});

test('snap boost imparts stronger upward launch velocity on bounce', () => {
  const world = createBridgeWorld();
  assert.equal(triggerBridgeSnap(world), true);
  const pearl = world.pearls[0];
  pearl.x = world.bridgeX;
  pearl.y = BRIDGE_Y - 16;
  pearl.vy = 200;

  const ev = stepBridgeWorld(world, 1 / 60, 0, () => 0.5);
  assert.equal(ev.boostedBounce, true);
  assert.ok(pearl.vy <= -540);
});

test('bounced pearl entering upper basket scores points and builds combo', () => {
  const world = createBridgeWorld();
  const basket = world.baskets[1];
  world.pearls = [
    { id: 9, kind: 'gold', x: basket.x, y: basket.y, vx: 0, vy: -10, radius: 14, bounces: 1 },
  ];
  const ev = stepBridgeWorld(world, 1 / 60, 0, () => 0.5);
  assert.ok(ev.scored >= 150);
  assert.equal(world.combo, 1);
  assert.equal(world.pearls.length, 0);
});

test('missing pearls after grace period depletes lives and triggers gameover', () => {
  const world = createBridgeWorld();
  world.elapsed = 5;
  world.lives = 1;
  world.pearls = [
    { id: 10, kind: 'jade', x: 60, y: GROVE_HEIGHT + 24, vx: 0, vy: 120, radius: 13, bounces: 0 },
  ];
  const ev = stepBridgeWorld(world, 1 / 60, 0, () => 0.5);
  assert.equal(ev.missed, true);
  assert.equal(ev.gameOver, true);
  assert.equal(world.isGameOver, true);
});
