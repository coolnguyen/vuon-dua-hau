import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createKoiWorld,
  getKoiBall,
  getRemainingTargets,
  launchKoiShot,
  stepKoiWorld,
  triggerWaterRipple,
} from './physics';

test('launching koi consumes 1 shot, imparts velocity, and settles via water drag', () => {
  const world = createKoiWorld(1);
  const shotsBefore = world.shotsLeft;
  assert.equal(launchKoiShot(world, -Math.PI / 2, 0.8), true);
  assert.equal(world.shotsLeft, shotsBefore - 1);
  assert.equal(world.phase, 'moving');
  // Cannot double-shoot while moving
  assert.equal(launchKoiShot(world, 0, 0.5), false);

  for (let i = 0; i < 240; i++) stepKoiWorld(world, 1 / 60);
  assert.equal(world.phase, 'aiming');
});

test('koi collides elastically with lotus orb and transfers momentum', () => {
  const world = createKoiWorld(1);
  const koi = getKoiBall(world);
  const target = world.balls.find((b) => b.kind === 'lotus')!;
  world.balls = [koi, target];
  target.x = koi.x;
  target.y = koi.y - 50;
  const startTargetY = target.y;
  launchKoiShot(world, -Math.PI / 2, 0.9);

  let hitOccurred = false;
  for (let i = 0; i < 40; i++) {
    const ev = stepKoiWorld(world, 1 / 60);
    if (ev.hits.length > 0) hitOccurred = true;
  }
  assert.equal(hitOccurred, true);
  assert.ok(target.y < startTargetY - 40, 'expected target orb to move upward after collision');
});

test('pocketing golden lotus orb awards points and +1 bonus shot', () => {
  const world = createKoiWorld(1);
  const gold = world.balls.find((b) => b.kind === 'gold')!;
  const pocket = world.pockets[0];
  gold.x = pocket.x + 8;
  gold.y = pocket.y + 8;
  gold.vx = -60;
  gold.vy = -60;
  world.phase = 'moving';
  const shotsBefore = world.shotsLeft;

  const ev = stepKoiWorld(world, 1 / 60);
  assert.equal(ev.pocketed.length, 1);
  assert.equal(gold.pocketed, true);
  assert.ok(world.score >= 120);
  assert.equal(world.shotsLeft, shotsBefore + 1);
});

test('clearing all targets advances to next pond round and awards bonus score', () => {
  const world = createKoiWorld(1);
  for (const b of world.balls) {
    if (b.kind === 'lotus' || b.kind === 'gold') b.pocketed = true;
  }
  world.phase = 'moving';
  const ev = stepKoiWorld(world, 1 / 60);
  assert.equal(ev.roundCleared, true);
  assert.equal(world.round, 2);
  assert.ok(getRemainingTargets(world) >= 5);
});

test('water ripple pushes nearby orbs outward and consumes 1 charge', () => {
  const world = createKoiWorld(1);
  const koi = getKoiBall(world);
  const orb = world.balls.find((b) => b.kind === 'lotus')!;
  orb.x = koi.x + 60;
  orb.y = koi.y;
  const charges = world.rippleCharges;
  assert.equal(triggerWaterRipple(world), true);
  assert.equal(world.rippleCharges, charges - 1);
  assert.ok(orb.vx > 80);
});
