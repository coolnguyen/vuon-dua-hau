import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOX_BOTTOM,
  BOX_LEFT,
  BOX_RIGHT,
  DANGER_LIMIT_SECONDS,
  DANGER_LINE_Y,
  DROP_COOLDOWN,
  FRUITS,
  INITIAL_SHAKE_CHARGES,
  MAX_TIER,
  MERGE_FUSION_DURATION,
  SHAKE_CHARGE_SCORE_STEP,
  WATERMELON_DOUBLE_BONUS,
} from './constants';
import {
  clampAimX,
  computeMergePoints,
  createFruitBody,
  createSuikaWorld,
  dropCurrentFruit,
  injectJellyImpulse,
  predictDropCenterY,
  stepSuikaWorld,
  swapCurrentWithNext,
  triggerCrateShake,
} from './physics';

function advanceThroughFusion(world: ReturnType<typeof createSuikaWorld>) {
  const allMerges = [];
  const steps = Math.ceil((MERGE_FUSION_DURATION + 0.06) / (1 / 60));
  for (let i = 0; i < steps; i++) {
    const res = stepSuikaWorld(world, 1 / 60);
    allMerges.push(...res.merges);
  }
  return allMerges;
}

test('aim position stays strictly inside crate walls for every fruit tier', () => {
  for (const fruit of FRUITS) {
    assert.ok(clampAimX(-500, fruit.tier) >= BOX_LEFT + fruit.radius);
    assert.ok(clampAimX(9999, fruit.tier) <= BOX_RIGHT - fruit.radius);
  }
});

test('dropping enforces cooldown and prevents spam double-spawning', () => {
  const world = createSuikaWorld(() => 0.1);
  const first = dropCurrentFruit(world, () => 0.1);
  assert.ok(first !== null);
  assert.equal(dropCurrentFruit(world, () => 0.1), null);
  for (let i = 0; i < Math.ceil((DROP_COOLDOWN + 0.05) / (1 / 60)); i++) {
    stepSuikaWorld(world, 1 / 60);
  }
  assert.ok(dropCurrentFruit(world, () => 0.2) !== null);
});

test('gravity settles fruit onto crate floor with genuine rotational rolling coupling', () => {
  const world = createSuikaWorld(() => 0.1);
  const body = createFruitBody(world.nextId++, 2, 160, BOX_BOTTOM - FRUITS[2].radius - 2, {
    vx: 180,
    vy: 20,
    omega: 0,
  });
  world.bodies.push(body);
  let peakOmega = 0;
  for (let i = 0; i < 40; i++) {
    stepSuikaWorld(world, 1 / 60);
    if (body.omega > peakOmega) peakOmega = body.omega;
  }
  assert.ok(body.y + body.radius <= BOX_BOTTOM + 0.5);
  assert.ok(peakOmega > 0.5, `expected positive clockwise spin impulse, got peak ${peakOmega}`);
  assert.ok(body.angle > 0.4, `expected clockwise rolling angle > 0.4 rad, got ${body.angle}`);
});

test('2nd-order jelly spring oscillates and settles back to rest smoothly', () => {
  const world = createSuikaWorld(() => 0.1);
  const body = createFruitBody(world.nextId++, 3, 200, BOX_BOTTOM - FRUITS[3].radius, {
    hasSettled: true,
  });
  world.bodies.push(body);
  injectJellyImpulse(body, 4.5, Math.PI / 2);

  let sawPositive = false;
  let sawOvershoot = false;
  for (let i = 0; i < 90; i++) {
    stepSuikaWorld(world, 1 / 60);
    if (body.squash > 0.08) sawPositive = true;
    if (body.squash < -0.015) sawOvershoot = true;
  }
  assert.equal(sawPositive, true);
  assert.equal(sawOvershoot, true);
  assert.ok(Math.abs(body.squash) < 0.01);
});

test('two identical fruits enter magnetic fusion then pop into next tier with exact score', () => {
  const world = createSuikaWorld(() => 0.1);
  world.bodies.push(createFruitBody(world.nextId++, 1, 185, 420, { hasSettled: true }));
  world.bodies.push(createFruitBody(world.nextId++, 1, 210, 420, { hasSettled: true }));

  stepSuikaWorld(world, 1 / 60);
  assert.equal(world.mergingPairs.length, 1);
  assert.equal(world.bodies.length, 0);

  const merges = advanceThroughFusion(world);
  assert.equal(merges.length, 1);
  assert.equal(merges[0].newTier, 2);
  assert.equal(world.bodies.length, 1);
  assert.equal(world.score, FRUITS[2].score);
});

test('three colliding identical fruits perform exactly one atomic merge', () => {
  const world = createSuikaWorld(() => 0.1);
  world.bodies.push(createFruitBody(world.nextId++, 0, 190, 440, { hasSettled: true }));
  world.bodies.push(createFruitBody(world.nextId++, 0, 204, 440, { hasSettled: true }));
  world.bodies.push(createFruitBody(world.nextId++, 0, 218, 440, { hasSettled: true }));

  const merges = advanceThroughFusion(world);
  assert.equal(merges.length, 1);
  assert.equal(world.bodies.length, 2);
});

test('double watermelon merge awards bonus points and clears both watermelons', () => {
  const world = createSuikaWorld(() => 0.1);
  world.bodies.push(createFruitBody(world.nextId++, MAX_TIER, 160, 400, { hasSettled: true }));
  world.bodies.push(createFruitBody(world.nextId++, MAX_TIER, 240, 400, { hasSettled: true }));

  const merges = advanceThroughFusion(world);
  assert.equal(merges.length, 1);
  assert.equal(merges[0].isDoubleWatermelon, true);
  assert.equal(world.bodies.length, 0);
  assert.equal(world.score, WATERMELON_DOUBLE_BONUS);
});

test('combo multiplier scales consecutive merges within combo window', () => {
  assert.equal(computeMergePoints(3, false, 1), 10);
  assert.equal(computeMergePoints(3, false, 2), 13);
  assert.equal(computeMergePoints(3, false, 3), 15);
  assert.equal(computeMergePoints(3, false, 5), 20);
});

test('freshly dropped fruit crossing danger line does not cause false danger alarm', () => {
  const world = createSuikaWorld(() => 0.1);
  world.bodies.push(createFruitBody(world.nextId++, 0, 200, DANGER_LINE_Y - 10, { hasSettled: false }));
  stepSuikaWorld(world, 1 / 60);
  assert.equal(world.dangerTimer, 0);
});

test('settled fruit sustained above danger line triggers game over after grace period', () => {
  const world = createSuikaWorld(() => 0.1);
  const stuck = createFruitBody(world.nextId++, 6, 200, DANGER_LINE_Y, { hasSettled: true });
  world.bodies.push(stuck);

  let triggered = false;
  for (let i = 0; i < Math.ceil((DANGER_LIMIT_SECONDS + 0.5) / (1 / 60)); i++) {
    stuck.y = DANGER_LINE_Y;
    stuck.vy = 0;
    const res = stepSuikaWorld(world, 1 / 60);
    if (res.gameOverTriggered) {
      triggered = true;
      break;
    }
  }
  assert.equal(triggered, true);
  assert.equal(world.isGameOver, true);
});

test('swapCurrentWithNext swaps once per drop and resets after next drop', () => {
  const world = createSuikaWorld(() => 0.1);
  world.currentTier = 0;
  world.nextTier = 3;
  assert.equal(swapCurrentWithNext(world), true);
  assert.equal(world.currentTier, 3);
  assert.equal(world.nextTier, 0);
  assert.equal(swapCurrentWithNext(world), false);
  dropCurrentFruit(world, () => 0.4);
  assert.equal(world.swappedThisTurn, false);
});

test('triggerCrateShake consumes charge, imparts velocity, and recharges at score milestone', () => {
  const world = createSuikaWorld(() => 0.1);
  assert.equal(world.shakeCharges, INITIAL_SHAKE_CHARGES);
  assert.equal(triggerCrateShake(world), false);

  const b = createFruitBody(world.nextId++, 2, 200, BOX_BOTTOM - FRUITS[2].radius, { hasSettled: true });
  world.bodies.push(b);
  assert.equal(triggerCrateShake(world, () => 0.2), true);
  assert.equal(world.shakeCharges, INITIAL_SHAKE_CHARGES - 1);
  assert.ok(b.vy < -50);

  world.score = SHAKE_CHARGE_SCORE_STEP - 5;
  world.bodies.push(createFruitBody(world.nextId++, 3, 180, 420, { hasSettled: true }));
  world.bodies.push(createFruitBody(world.nextId++, 3, 210, 420, { hasSettled: true }));
  advanceThroughFusion(world);
  assert.equal(world.shakeCharges, INITIAL_SHAKE_CHARGES);
});

test('predictDropCenterY lands accurately on crate floor and atop existing fruits', () => {
  const world = createSuikaWorld(() => 0.1);
  assert.equal(predictDropCenterY(world, 200, 1), BOX_BOTTOM - FRUITS[1].radius);
  const existing = createFruitBody(world.nextId++, 4, 200, BOX_BOTTOM - FRUITS[4].radius, {
    hasSettled: true,
  });
  world.bodies.push(existing);
  const expectedY = existing.y - (existing.radius + FRUITS[1].radius);
  assert.ok(Math.abs(predictDropCenterY(world, 200, 1) - expectedY) < 0.01);
});
