import test from 'node:test';
import assert from 'node:assert/strict';
import { createLabyrinthWorld, stepLabyrinthWorld } from './physics';

test('tilting board right accelerates steel marble along +X with inertia', () => {
  const world = createLabyrinthWorld(1);
  const startX = world.ballX;
  for (let i = 0; i < 30; i++) stepLabyrinthWorld(world, 1 / 60, 1, 0);
  assert.ok(world.ballX > startX + 20);
  assert.ok(world.ballVx > 50);
});

test('wooden interior wall blocks marble from passing through', () => {
  const world = createLabyrinthWorld(1);
  // Wall 0 sits at y=136..152 directly below start (64, 64)
  for (let i = 0; i < 60; i++) stepLabyrinthWorld(world, 1 / 60, 0, 1);
  assert.ok(world.ballY <= 136 - 11.5, 'marble must stop above top face of wooden wall');
});

test('collecting an amber gem adds 100 points cleanly', () => {
  const world = createLabyrinthWorld(1);
  const gem = world.gems[0];
  world.ballX = gem.x;
  world.ballY = gem.y;
  const ev = stepLabyrinthWorld(world, 1 / 60, 0, 0);
  assert.equal(ev.gemCollected, true);
  assert.equal(gem.collected, true);
  assert.equal(world.score, 100);
});

test('falling into a pit loses 1 life and resets ball to start or triggers gameover', () => {
  const world = createLabyrinthWorld(1);
  const pit = world.pits[0];
  world.ballX = pit.x;
  world.ballY = pit.y;
  const ev1 = stepLabyrinthWorld(world, 1 / 60, 0, 0);
  assert.equal(ev1.pitFall, true);
  assert.equal(world.lives, 2);
  assert.equal(world.ballX, world.start.x);

  world.lives = 1;
  world.ballX = pit.x;
  world.ballY = pit.y;
  const ev2 = stepLabyrinthWorld(world, 1 / 60, 0, 0);
  assert.equal(ev2.gameOver, true);
  assert.equal(world.isGameOver, true);
});

test('rolling into goal socket advances to stage 2 and awards bonus points', () => {
  const world = createLabyrinthWorld(1);
  world.ballX = world.goal.x;
  world.ballY = world.goal.y;
  const ev = stepLabyrinthWorld(world, 1 / 60, 0, 0);
  assert.equal(ev.stageCleared, true);
  assert.equal(world.stage, 2);
  assert.ok(world.score >= 260);
});
