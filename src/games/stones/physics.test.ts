import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BASE_STONE_WIDTH,
  CALM_DURATION,
  MAX_LIVES,
  PEDESTAL_TOP_Y,
  WIDE_SLATE_WIDTH,
  WORLD_WIDTH,
} from './constants';
import {
  activateCalmBreeze,
  activateWideSlate,
  createStoneWorld,
  getHangingStonePosition,
  releaseStone,
  stepStoneWorld,
} from './physics';

test('pendulum swings smoothly and release inherits horizontal swing velocity', () => {
  const world = createStoneWorld(() => 0.5);
  world.swingPhase = 0; // peak angular velocity moving right
  stepStoneWorld(world, 1 / 60, () => 0.5);
  const stone = releaseStone(world);
  assert.ok(stone !== null);
  assert.ok(stone.vx > 15, `expected positive rightward swing velocity, got ${stone.vx}`);
  // Cannot double-release while falling
  assert.equal(releaseStone(world), null);
});

test('centered stone drop lands cleanly with perfect streak bonus and increments height', () => {
  const world = createStoneWorld(() => 0.5);
  // Position stone straight over pedestal center with zero horizontal velocity
  world.swingPhase = Math.PI / 2;
  world.swingAngle = 0;
  const stone = releaseStone(world);
  assert.ok(stone !== null);
  stone.x = WORLD_WIDTH * 0.5;
  stone.vx = 0;

  let landed = null;
  for (let i = 0; i < 120; i++) {
    const res = stepStoneWorld(world, 1 / 60, () => 0.5);
    if (res.landed) {
      landed = res.landed;
      break;
    }
  }
  assert.ok(landed !== null);
  assert.equal(landed.isPerfect, true);
  assert.equal(landed.streak, 1);
  assert.equal(world.stack.length, 1);
  assert.ok(world.score > 0);
  assert.ok(Math.abs(world.stack[0].y + world.stack[0].height * 0.5 - PEDESTAL_TOP_Y) < 0.5);
});

test('offset landing within stable margin settles without perfect streak', () => {
  const world = createStoneWorld(() => 0.5);
  world.perfectStreak = 3;
  const stone = releaseStone(world);
  assert.ok(stone !== null);
  stone.x = WORLD_WIDTH * 0.5 + 24;
  stone.vx = 0;

  let landed = null;
  for (let i = 0; i < 120; i++) {
    const res = stepStoneWorld(world, 1 / 60, () => 0.5);
    if (res.landed) {
      landed = res.landed;
      break;
    }
  }
  assert.ok(landed !== null);
  assert.equal(landed.isPerfect, false);
  assert.equal(world.perfectStreak, 0);
  assert.equal(world.stack.length, 1);
  assert.ok(world.instabilityRatio > 0);
});

test('stone overhanging beyond stability limit topples off with spin and consumes 1 life', () => {
  const world = createStoneWorld(() => 0.5);
  const stone = releaseStone(world);
  assert.ok(stone !== null);
  stone.x = WORLD_WIDTH * 0.5 + 88; // past pedestal stability threshold
  stone.vx = 0;

  let toppled = null;
  for (let i = 0; i < 120; i++) {
    const res = stepStoneWorld(world, 1 / 60, () => 0.5);
    if (res.toppled) {
      toppled = res.toppled;
      break;
    }
  }
  assert.ok(toppled !== null);
  assert.equal(world.stack.length, 0);
  assert.equal(world.lives, MAX_LIVES - 1);
  assert.equal(world.tumbled.length, 1);
  assert.ok(Math.abs(world.tumbled[0].omega) > 1);
});

test('losing all lives triggers game over cleanly', () => {
  const world = createStoneWorld(() => 0.5);
  world.lives = 1;
  const stone = releaseStone(world);
  assert.ok(stone !== null);
  stone.x = WORLD_WIDTH * 0.5 + 150;
  stone.vx = 0;

  let gameOver = false;
  for (let i = 0; i < 120; i++) {
    const res = stepStoneWorld(world, 1 / 60, () => 0.5);
    if (res.gameOverTriggered) {
      gameOver = true;
      break;
    }
  }
  assert.equal(gameOver, true);
  assert.equal(world.isGameOver, true);
  assert.equal(world.lives, 0);
});

test('Calm Breeze slows pendulum swing, suppresses wind, and consumes 1 charge', () => {
  const world = createStoneWorld(() => 0.5);
  world.targetWindForce = 180;
  world.windForce = 180;
  const initialCharges = world.calmCharges;

  assert.equal(activateCalmBreeze(world), true);
  assert.equal(world.calmCharges, initialCharges - 1);
  assert.equal(world.calmTimer, CALM_DURATION);
  // Cannot spam activate while already active
  assert.equal(activateCalmBreeze(world), false);

  const phaseBefore = world.swingPhase;
  stepStoneWorld(world, 0.2, () => 0.5);
  const deltaCalm = world.swingPhase - phaseBefore;
  assert.ok(deltaCalm < world.swingSpeed * 0.2 * 0.6);
  assert.ok(world.windForce < 180);
});

test('Wide Slate widens hanging stone once per turn and consumes 1 charge', () => {
  const world = createStoneWorld(() => 0.5);
  const chargesBefore = world.slateCharges;
  assert.ok(world.hanging.width <= BASE_STONE_WIDTH + 6);

  assert.equal(activateWideSlate(world), true);
  assert.equal(world.slateCharges, chargesBefore - 1);
  assert.equal(world.hanging.isWideSlate, true);
  assert.equal(world.hanging.width, WIDE_SLATE_WIDTH);
  // Cannot double-apply on same stone
  assert.equal(activateWideSlate(world), false);
});

test('stacking taller than 5 floors activates wind and pans camera upward smoothly', () => {
  const world = createStoneWorld(() => 0.8);
  for (let floor = 0; floor < 6; floor++) {
    const stone = releaseStone(world);
    assert.ok(stone !== null);
    stone.x = WORLD_WIDTH * 0.5;
    stone.vx = 0;
    for (let i = 0; i < 120; i++) {
      const res = stepStoneWorld(world, 1 / 60, () => 0.8);
      if (res.landed) break;
    }
  }
  assert.equal(world.stack.length, 6);
  assert.ok(Math.abs(world.targetWindForce) > 0, 'expected wind force from floor 6+');
  assert.ok(world.targetCameraY > 0, 'expected upward camera pan target');
  for (let i = 0; i < 30; i++) stepStoneWorld(world, 1 / 60, () => 0.8);
  assert.ok(world.cameraY > 10);
});

test('getHangingStonePosition stays strictly within canvas horizontal bounds', () => {
  const world = createStoneWorld(() => 0.5);
  for (let i = 0; i < 180; i++) {
    stepStoneWorld(world, 1 / 60, () => 0.5);
    const pos = getHangingStonePosition(world);
    assert.ok(pos.x > 40 && pos.x < WORLD_WIDTH - 40);
  }
});
