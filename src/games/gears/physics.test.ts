import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createGearsWorld,
  FUNNEL_Y,
  stepGearsWorld,
  toggleAllGears,
  toggleGearDirection,
} from './physics';

test('toggling a gear flips its rotation direction cleanly', () => {
  const world = createGearsWorld();
  const initialDir = world.gears[0].dir;
  assert.equal(toggleGearDirection(world, 1), true);
  assert.equal(world.gears[0].dir, -initialDir);
  assert.equal(toggleAllGears(world), true);
  assert.equal(world.gears[0].dir, initialDir);
});

test('clockwise gear imparts rightward tangential velocity to marble landing on top', () => {
  const world = createGearsWorld();
  const g = world.gears[2]; // center gear at (260, 248)
  g.dir = 1; // clockwise -> top moves right (+x)
  world.marbles = [
    { id: 5, kind: 'silver', x: g.x, y: g.y - g.radius - 13, vx: 0, vy: 80, radius: 11 },
  ];
  const ev = stepGearsWorld(world, 1 / 60, () => 0.5);
  assert.equal(ev.gearContact, true);
  assert.ok(world.marbles[0].vx > 50, 'expected clockwise top contact to fling marble rightward');
});

test('marble reaching side golden chime funnel scores points and increases delivered count', () => {
  const world = createGearsWorld();
  world.marbles = [
    { id: 6, kind: 'gold', x: 96, y: FUNNEL_Y + 2, vx: 0, vy: 100, radius: 12 },
  ];
  const ev = stepGearsWorld(world, 1 / 60, () => 0.5);
  assert.equal(ev.delivered, 1);
  assert.equal(world.delivered, 1);
  assert.ok(world.score >= 150);
});

test('marble dropping into center red jam trap costs a life and triggers gameover', () => {
  const world = createGearsWorld();
  world.elapsed = 5;
  world.lives = 1;
  world.marbles = [
    { id: 7, kind: 'silver', x: 260, y: FUNNEL_Y + 2, vx: 0, vy: 100, radius: 11 },
  ];
  const ev = stepGearsWorld(world, 1 / 60, () => 0.5);
  assert.equal(ev.jammed, true);
  assert.equal(ev.gameOver, true);
  assert.equal(world.isGameOver, true);
});
