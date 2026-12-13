import assert from 'node:assert/strict';
import test from 'node:test';
import { BOX_BOTTOM, BOX_LEFT, BOX_RIGHT, DROP_Y, FRUITS, MAX_TIER } from './constants';
import { advanceJelly, fruitPose, injectJellyImpulse } from './jelly';
import { createFruitBody, createSuikaWorld, stepSuikaWorld, triggerCrateShake } from './physics';

function sampleLanding(tier: number, fps: number) {
  const world = createSuikaWorld();
  const body = createFruitBody(1, tier, 200, DROP_Y, { vy: 54 });
  world.bodies.push(body);
  let landed = false;
  let peak = 0;
  let bounceHeight = 0;
  let stretch = 0;
  let contactTime = 0;
  for (let i = 0; i < fps * 3; i++) {
    const { bumps } = stepSuikaWorld(world, 1 / fps);
    if (bumps.length) landed = true;
    if (!landed) continue;
    const pose = fruitPose(body, i / fps, false);
    const gap = BOX_BOTTOM - pose.y - pose.ry;
    assert.ok(gap >= -1e-7);
    if (body.reboundSpeed > 0) {
      contactTime += 1 / fps;
      assert.ok(Math.abs(gap) < 1e-7);
      peak = Math.max(peak, body.squash);
    }
    bounceHeight = Math.max(bounceHeight, gap);
    stretch = Math.min(stretch, body.squash);
  }
  assert.ok(peak > 0.13 && stretch < -0.025);
  assert.ok(bounceHeight > 2 && bounceHeight < 17);
  assert.ok(Math.abs(body.squash) < 0.005 && body.reboundSpeed === 0);
  return { peak, bounceHeight, contactTime };
}

test('fruit compresses on the floor before rebounding consistently across frame rates', () => {
  const reference = sampleLanding(4, 120);
  for (const fps of [30, 60, 144]) {
    const result = sampleLanding(4, fps);
    assert.ok(Math.abs(reference.peak - result.peak) < 0.025);
    assert.ok(Math.abs(reference.bounceHeight - result.bounceHeight) < 1);
  }
});

test('larger fruit stay compressed longer and bounce less', () => {
  const small = sampleLanding(0, 120);
  const large = sampleLanding(MAX_TIER, 120);
  assert.ok(large.contactTime > small.contactTime);
  assert.ok(large.bounceHeight < small.bounceHeight);
});

test('oblique impacts preserve visual area and stay inside the walls', () => {
  const b = createFruitBody(1, 4, BOX_LEFT + FRUITS[4].radius, BOX_BOTTOM - FRUITS[4].radius);
  injectJellyImpulse(b, 4.5, Math.PI / 2, 180);
  for (let i = 0; i < 12; i++) advanceJelly(b, 1 / 360);
  const before = fruitPose(b, 0, false);
  assert.ok(Math.abs(before.xy) > 0.01);
  assert.ok(Math.abs(fruitPose(b, 0, true).xy) < Math.abs(before.xy));
  injectJellyImpulse(b, 3, 0.43);
  const after = fruitPose(b, 0, false);
  assert.ok(Math.abs(after.xy - before.xy) < 1e-7);
  for (let i = 0; i < 180; i++) {
    advanceJelly(b, 1 / 360);
    const p = fruitPose(b, i / 360, false);
    assert.ok(Math.abs(p.xx * p.yy - p.xy ** 2 - 1) < 1e-7);
    assert.ok(p.x - p.rx >= BOX_LEFT - 1e-7 && p.x + p.rx <= BOX_RIGHT + 1e-7);
    assert.ok(p.y + p.ry <= BOX_BOTTOM + 1e-7);
  }
});

test('a crate shake cancels a stored floor rebound', () => {
  const world = createSuikaWorld();
  const b = createFruitBody(1, 3, 200, BOX_BOTTOM - FRUITS[3].radius, { vy: 530 });
  world.bodies.push(b);
  stepSuikaWorld(world, 1 / 120);
  assert.ok(b.reboundSpeed > 0);
  assert.ok(triggerCrateShake(world));
  stepSuikaWorld(world, 1 / 120);
  assert.equal(b.reboundSpeed, 0);
  assert.ok(b.vy < 0);
});
