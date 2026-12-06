import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createFireworksWorld,
  launchMortarShell,
  stepFireworksWorld,
  toggleGrandShell,
} from './physics';

test('launching mortar shell consumes 1 shell and detonates at target into shockwave', () => {
  const world = createFireworksWorld(1, 0, 0, () => 0.4);
  const before = world.shellsLeft;
  assert.equal(launchMortarShell(world, 280, 220), true);
  assert.equal(world.shellsLeft, before - 1);

  let bursted = false;
  for (let i = 0; i < 40; i++) {
    const ev = stepFireworksWorld(world, 1 / 60, () => 0.4);
    if (ev.bursts > 0) bursted = true;
  }
  assert.equal(bursted, true);
});

test('shockwave triggers multi-pod chain reaction and increments score & maxChain', () => {
  const world = createFireworksWorld(1, 0, 0, () => 0.5);
  world.pods = [
    { id: 1, x: 260, y: 200, vx: 0, vy: 0, radius: 11, color: '#FFD166', ignited: false },
    { id: 2, x: 305, y: 200, vx: 0, vy: 0, radius: 11, color: '#FF6B6B', ignited: false },
    { id: 3, x: 350, y: 200, vx: 0, vy: 0, radius: 11, color: '#4ECDC4', ignited: false },
  ];
  launchMortarShell(world, 260, 200);

  for (let i = 0; i < 90; i++) stepFireworksWorld(world, 1 / 60, () => 0.5);
  assert.equal(world.ignitedInWave, 3);
  assert.ok(world.maxChain >= 3);
  assert.ok(world.score > 200);
});

test('grand peony toggle consumes 1 charge upon launch', () => {
  const world = createFireworksWorld(1, 0, 0, () => 0.5);
  assert.equal(toggleGrandShell(world), true);
  assert.equal(world.grandSelected, true);
  assert.equal(launchMortarShell(world, 280, 180), true);
  assert.equal(world.grandCharges, 0);
  assert.equal(world.shells[0].grand, true);
});

test('meeting wave quota advances to wave 2 while failing quota triggers gameover', () => {
  const w1 = createFireworksWorld(1, 0, 0, () => 0.5);
  w1.shellsLeft = 0;
  w1.ignitedInWave = w1.quota;
  let cleared = false;
  for (let i = 0; i < 40; i++) {
    const ev = stepFireworksWorld(w1, 1 / 60, () => 0.5);
    if (ev.waveCleared) cleared = true;
  }
  assert.equal(cleared, true);
  assert.equal(w1.wave, 2);

  const w2 = createFireworksWorld(1, 0, 0, () => 0.5);
  w2.shellsLeft = 0;
  w2.ignitedInWave = 0;
  let over = false;
  for (let i = 0; i < 40; i++) {
    const ev = stepFireworksWorld(w2, 1 / 60, () => 0.5);
    if (ev.gameOver) over = true;
  }
  assert.equal(over, true);
  assert.equal(w2.isGameOver, true);
});
