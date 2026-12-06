import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeTrajectoryPreview,
  createSlingshotWorld,
  getRemainingJars,
  launchStone,
  stepSlingshotWorld,
  toggleHeavyAmmo,
} from './physics';

test('launching stone decrements shots and follows gravity arc', () => {
  const world = createSlingshotWorld(1);
  const shotsBefore = world.shotsLeft;
  assert.equal(launchStone(world, -0.55, 0.8), true);
  assert.equal(world.shotsLeft, shotsBefore - 1);
  assert.equal(world.phase, 'flying');
  const startX = world.projectile!.x;
  for (let i = 0; i < 20; i++) stepSlingshotWorld(world, 1 / 60);
  assert.ok(world.projectile!.x > startX + 70);
});

test('trajectory preview returns descending parabolic coordinates', () => {
  const pts = computeTrajectoryPreview(-0.6, 0.85, 10);
  assert.ok(pts.length >= 6);
  assert.ok(pts[pts.length - 1].x > pts[0].x);
});

test('heavy iron stone toggle consumes 1 charge upon launch', () => {
  const world = createSlingshotWorld(1);
  assert.equal(toggleHeavyAmmo(world), true);
  assert.equal(world.heavySelected, true);
  const chargesBefore = world.heavyCharges;
  assert.equal(launchStone(world, -0.5, 0.75), true);
  assert.equal(world.heavyCharges, chargesBefore - 1);
  assert.equal(world.projectile?.heavy, true);
});

test('shattering all spirit jars advances stage and awards bonus score', () => {
  const world = createSlingshotWorld(1);
  for (const b of world.blocks) {
    if (b.kind === 'jar') b.destroyed = true;
  }
  const ev = stepSlingshotWorld(world, 1 / 60);
  assert.equal(ev.stageCleared, true);
  assert.equal(world.stage, 2);
  assert.ok(world.score >= 240);
  assert.ok(getRemainingJars(world) >= 2);
});

test('running out of shots with jars remaining transitions to gameover', () => {
  const world = createSlingshotWorld(1);
  world.shotsLeft = 0;
  world.phase = 'flying';
  world.projectile = null;
  let over = false;
  for (let i = 0; i < 30; i++) {
    const ev = stepSlingshotWorld(world, 1 / 60);
    if (ev.gameOver) over = true;
  }
  assert.equal(over, true);
  assert.equal(world.phase, 'gameover');
});
