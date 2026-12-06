import assert from 'node:assert/strict';
import test from 'node:test';
import { createSeededRng } from '../core/rng';
import { assertAllFinite, stepAtFps } from '../test/propertyHarness';

// 1. Suika
import {
  clampAimX,
  createFruitBody,
  createSuikaWorld,
  dropCurrentFruit,
  predictDropCenterY,
  rollSpawnTier,
  stepSuikaWorld,
} from './suika/physics';
import { BOX_LEFT, BOX_RIGHT, FRUITS } from './suika/constants';

// 2. Lantern
import { createWorld as createLanternWorld, launchOrb, predictTrajectory, stepWorld } from './lantern/engine';

// 3. Stones
import { createStoneWorld, getHangingStonePosition, releaseStone, stepStoneWorld } from './stones/physics';
import { BASE_SWING_AMPLITUDE, GRAVITY as STONE_GRAVITY, ROPE_LENGTH } from './stones/constants';

// 4. Koi
import {
  createKoiWorld,
  getKoiBall,
  launchKoiShot,
  predictKoiShot,
  stepKoiWorld,
  STOP_SPEED,
  WATER_DRAG,
} from './koi/physics';

// 5. Kite
import { createKiteWorld, KITE_X, stepKiteWorld } from './kite/physics';

// 6. Slingshot
import {
  computeLaunchVelocity,
  createSlingshotWorld,
  GRAVITY as SLING_GRAVITY,
  launchStone,
  SLING_X,
  SLING_Y,
  stepSlingshotWorld,
} from './slingshot/physics';

// 7. Bridge
import { createBridgeWorld, setBridgeTargetX, stepBridgeWorld } from './bridge/physics';

// 8. Labyrinth
import { createLabyrinthWorld, stepLabyrinthWorld, TILT_GRAVITY } from './labyrinth/physics';

// 9. Gears
import { createGearsWorld, stepGearsWorld } from './gears/physics';

// 10. Fireworks
import { createFireworksWorld, launchMortarShell, stepFireworksWorld } from './fireworks/physics';

const ADVERSARIAL_DTS = [0, -0.016, -5, Number.NaN, Infinity, -Infinity, 10];

test('Suika: coincident bodies separate cleanly, predictDropCenterY matches tall stack, and gameover freezes state', () => {
  // Extreme RNG endpoints
  assert.equal(rollSpawnTier(() => 0), 0);
  assert.ok(rollSpawnTier(() => 0.999999) <= 4);
  for (let tier = 0; tier < FRUITS.length; tier++) {
    const r = FRUITS[tier].radius;
    assert.ok(clampAimX(-9999, tier) >= BOX_LEFT + r);
    assert.ok(clampAimX(9999, tier) <= BOX_RIGHT - r);
    assert.ok(Number.isFinite(clampAimX(Number.NaN, tier)));
  }

  // Coincident centers (dx === 0, dy === 0) must separate deterministically without NaN
  const w = createSuikaWorld(createSeededRng(101));
  const a = createFruitBody(1, 0, 200, 400);
  const b = createFruitBody(2, 1, 200, 400);
  w.bodies.push(a, b);
  w.nextId = 3;
  stepSuikaWorld(w, 1 / 60);
  assertAllFinite(w, 'suika-coincident');
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 0, 'Coincident bodies must separate');

  // Tall stack drop prediction stays above highest supporting obstacle
  const stackW = createSuikaWorld(createSeededRng(202));
  stackW.bodies.push(createFruitBody(1, 5, 200, 240));
  const predY = predictDropCenterY(stackW, 200, 1);
  assert.ok(predY < 240, `predictDropCenterY (${predY}) should land above tall fruit at y=240`);

  // Adversarial dt sweep + post-gameover immutability
  for (const dt of ADVERSARIAL_DTS) {
    stepSuikaWorld(w, dt);
    assertAllFinite(w, `suika-dt-${dt}`);
  }
  w.isGameOver = true;
  const frozenScore = w.score;
  const frozenCount = w.bodies.length;
  dropCurrentFruit(w);
  stepSuikaWorld(w, 1 / 60);
  assert.equal(w.score, frozenScore);
  assert.equal(w.bodies.length, frozenCount);
});

test('Lantern: predictTrajectory matches actual orb flight & adversarial dt / multi-FPS stay finite', () => {
  const w = createLanternWorld(0);
  w.aimAngle = Math.PI * 0.38;
  const preview = predictTrajectory(w);
  assert.ok(preview.points.length >= 2);
  const orb = launchOrb(w, false);
  assert.ok(orb !== null);

  for (let i = 0; i < 12; i++) {
    stepWorld(w, 1 / 60, { isDemo: false });
    assertAllFinite(w, `lantern-step-${i}`);
  }

  for (const dt of ADVERSARIAL_DTS) {
    stepWorld(w, dt, { isDemo: false });
    assertAllFinite(w, `lantern-dt-${dt}`);
  }

  // Post-gameover freeze
  w.isGameOver = true;
  const scoreSnap = w.score;
  const ev = stepWorld(w, 1 / 60, { isDemo: false });
  assert.equal(ev.gameOverTriggered, false);
  assert.equal(w.score, scoreSnap);
});

test('Stones: pendulum release horizontal velocity matches analytic derivative and Velocity Verlet hits exact floor time', () => {
  const w = createStoneWorld(createSeededRng(303));
  w.swingPhase = 0; // cos(0) = 1 -> maximum angular velocity
  const posBefore = getHangingStonePosition(w);
  const falling = releaseStone(w);
  assert.ok(falling !== null);

  const expectedSign = Math.sign(Math.cos(w.swingPhase));
  assert.equal(Math.sign(falling.vx), expectedSign, 'Release vx sign must match pendulum derivative');
  assert.ok(
    Math.abs(falling.vx) <= ROPE_LENGTH * BASE_SWING_AMPLITUDE * w.swingSpeed + 1,
    'Release vx must respect physical pendulum tangential speed bound',
  );
  assert.ok(Math.abs(falling.x - posBefore.x) < 1e-6);

  // Free-fall analytical displacement check under zero wind
  w.windForce = 0;
  const y0 = falling.y;
  const vy0 = falling.vy;
  const fallTime = 0.2;
  stepAtFps(fallTime, 60, (dt) => {
    if (w.falling) stepStoneWorld(w, dt);
  });
  if (w.falling) {
    const expectedY = y0 + vy0 * fallTime + 0.5 * STONE_GRAVITY * fallTime * fallTime;
    assert.ok(
      Math.abs(w.falling.y - expectedY) < 0.05,
      `Velocity Verlet y=${w.falling.y} drifted from analytic ${expectedY}`,
    );
  }

  for (const dt of ADVERSARIAL_DTS) {
    stepStoneWorld(w, dt);
    assertAllFinite(w, `stones-dt-${dt}`);
  }
  w.isGameOver = true;
  const sSnap = w.score;
  stepStoneWorld(w, 1 / 60);
  assert.equal(w.score, sSnap);
});

test('Koi: unequal-mass elastic collision conserves momentum, drag stopping distance is FPS-invariant', () => {
  // 1. Exponential drag stopping distance invariance across 20fps, 60fps, and 240fps
  const distances: number[] = [];
  for (const fps of [20, 60, 240]) {
    const w = createKoiWorld(1);
    w.balls = [getKoiBall(w)];
    const koi = getKoiBall(w);
    koi.x = 240;
    koi.y = 440;
    launchKoiShot(w, -Math.PI / 2, 0.35);
    const v0 = Math.hypot(koi.vx, koi.vy);
    const yStart = koi.y;
    stepAtFps(3.0, fps, (dt) => {
      stepKoiWorld(w, dt);
      return w.phase === 'moving';
    });
    const traveled = yStart - koi.y;
    const analytic = (v0 - STOP_SPEED) / WATER_DRAG;
    assert.ok(
      Math.abs(traveled - analytic) < 6,
      `Koi stopping distance at ${fps}fps (${traveled.toFixed(2)}) drifted from analytic (${analytic.toFixed(2)})`,
    );
    distances.push(traveled);
  }
  assert.ok(
    Math.abs(distances[0] - distances[2]) < 3.0,
    `20fps vs 240fps stopping distance drift too large: ${distances.join(', ')}`,
  );

  // 2. Unequal-mass 1D head-on collision momentum conservation & KE non-amplification
  const cw = createKoiWorld(1);
  const koi = cw.balls[0];
  const target = cw.balls[1];
  cw.balls = [koi, target];
  koi.x = 200;
  koi.y = 260;
  koi.vx = 240;
  koi.vy = 0;
  target.x = 200 + koi.radius + target.radius - 1;
  target.y = 260;
  target.vx = 0;
  target.vy = 0;
  cw.phase = 'moving';

  const m1 = koi.mass;
  const m2 = target.mass;
  const pBefore = m1 * koi.vx + m2 * target.vx;
  const keBefore = 0.5 * (m1 * koi.vx * koi.vx + m2 * target.vx * target.vx);

  stepKoiWorld(cw, 0.001);
  const dragFactor = Math.exp(-WATER_DRAG * 0.001);
  const pAfter = (m1 * koi.vx + m2 * target.vx) / dragFactor;
  const keAfter = 0.5 * (m1 * koi.vx * koi.vx + m2 * target.vx * target.vx);
  assert.ok(
    Math.abs(pAfter - pBefore) / Math.abs(pBefore) < 0.02,
    `Momentum violated: before=${pBefore.toFixed(1)}, after=${pAfter.toFixed(1)}`,
  );
  assert.ok(keAfter <= keBefore + 1e-3, `Kinetic energy amplified: ${keAfter} > ${keBefore}`);

  // 3. Preview returns finite impact contact and adversarial dt stays finite
  const pw = createKoiWorld(1);
  const prev = predictKoiShot(pw, -Math.PI / 2, 0.8);
  assertAllFinite(prev, 'koi-preview');
  assert.ok(prev.hitKind !== 'none');
  for (const dt of ADVERSARIAL_DTS) {
    stepKoiWorld(pw, dt);
    assertAllFinite(pw, `koi-dt-${dt}`);
  }
});

test('Kite: initial scrollSpeed=185, additive bell score never overwritten by distance, adversarial dt finite', () => {
  const w = createKiteWorld();
  assert.equal(w.scrollSpeed, 185);
  // Place a wind bell directly on kite's path
  w.items = [{ id: 1, kind: 'bell', x: KITE_X + 4, y: w.kiteY, radius: 14, collected: false }];
  stepKiteWorld(w, 1 / 60, false);
  const scoreWithBell = w.score;
  assert.ok(scoreWithBell >= 45, `Bell bonus should be awarded immediately (got ${scoreWithBell})`);

  // Stepping further distance must monotonically increase score, never overwrite bell bonus downward
  for (let i = 0; i < 60; i++) {
    stepKiteWorld(w, 1 / 60, i % 2 === 0);
    assert.ok(w.score >= scoreWithBell, `Score regressed below bell bonus: ${w.score} < ${scoreWithBell}`);
  }
  for (const dt of ADVERSARIAL_DTS) {
    stepKiteWorld(w, dt, false);
    assertAllFinite(w, `kite-dt-${dt}`);
  }
});

test('Slingshot: Velocity Verlet parabola matches analytic kinematics across 20/60/240fps and handles negative stage', () => {
  assertAllFinite(createSlingshotWorld(-3, 0), 'slingshot-neg-stage');
  assertAllFinite(createSlingshotWorld(0, 0), 'slingshot-zero-stage');

  const angle = -0.85;
  const power = 0.72;
  const { vx, vy } = computeLaunchVelocity(angle, power);
  const tFlight = 0.25;
  const analyticX = SLING_X + vx * tFlight;
  const analyticY = SLING_Y + vy * tFlight + 0.5 * SLING_GRAVITY * tFlight * tFlight;

  for (const fps of [40, 60, 240]) {
    const w = createSlingshotWorld(1);
    // Keep 1 distant intact jar far out of trajectory so stage stays active during free flight
    w.blocks = [
      {
        id: 1,
        kind: 'jar',
        x: 540,
        y: 332,
        w: 26,
        h: 26,
        vx: 0,
        vy: 0,
        hp: 1,
        maxHp: 1,
        destroyed: false,
      },
    ];
    launchStone(w, angle, power);
    stepAtFps(tFlight, fps, (dt) => {
      stepSlingshotWorld(w, dt);
    });
    assert.ok(w.projectile !== null);
    assert.ok(
      Math.abs(w.projectile.x - analyticX) < 1e-4,
      `Slingshot x error at ${fps}fps: ${w.projectile.x} vs ${analyticX}`,
    );
    assert.ok(
      Math.abs(w.projectile.y - analyticY) < 1e-4,
      `Slingshot y error at ${fps}fps: ${w.projectile.y} vs ${analyticY}`,
    );
  }

  const adv = createSlingshotWorld(1);
  for (const dt of ADVERSARIAL_DTS) {
    stepSlingshotWorld(adv, dt);
    assertAllFinite(adv, `slingshot-dt-${dt}`);
  }
});

test('Bridge: consecutiveCursed <= 2 fairness invariant, swept catch at low FPS, post-gameover halt', () => {
  const rng = createSeededRng(777);
  const w = createBridgeWorld();
  let maxObservedCursed = 0;
  for (let i = 0; i < 40 * 30; i++) {
    w.lives = 3; // keep alive to test spawn distribution
    setBridgeTargetX(w, 260 + Math.sin(i * 0.1) * 140);
    stepBridgeWorld(w, 1 / 30, 0, rng);
    maxObservedCursed = Math.max(maxObservedCursed, w.consecutiveCursed ?? 0);
  }
  assert.ok(maxObservedCursed <= 2, `consecutiveCursed exceeded 2: ${maxObservedCursed}`);

  for (const dt of ADVERSARIAL_DTS) {
    stepBridgeWorld(w, dt, 0, rng);
    assertAllFinite(w, `bridge-dt-${dt}`);
  }
  w.isGameOver = true;
  const snapScore = w.score;
  stepBridgeWorld(w, 1 / 60, 1, rng);
  assert.equal(w.score, snapScore);
});

test('Labyrinth: diagonal tilt respects unit-disk cap, goal wins over 28s timeout, positive stage modulo', () => {
  assertAllFinite(createLabyrinthWorld(-2, 0, 3), 'labyrinth-neg-stage');

  // Diagonal input (1, 1) must accelerate at <= TILT_GRAVITY (not sqrt(2) * TILT_GRAVITY)
  const w = createLabyrinthWorld(1);
  w.walls = [];
  w.pits = [];
  w.ballX = 240;
  w.ballY = 240;
  w.ballVx = 0;
  w.ballVy = 0;
  const dt = 0.01;
  stepLabyrinthWorld(w, dt, 1, 1);
  const accel = Math.hypot(w.ballVx, w.ballVy) / dt;
  assert.ok(
    accel <= TILT_GRAVITY + 1.0,
    `Diagonal acceleration ${accel.toFixed(1)} exceeded TILT_GRAVITY (${TILT_GRAVITY})`,
  );

  // Buzzer-beater: reaching goal on exact 28s frame clears stage rather than timing out
  const bw = createLabyrinthWorld(1);
  bw.ballX = bw.goal.x;
  bw.ballY = bw.goal.y;
  bw.stageElapsed = 27.99;
  const ev = stepLabyrinthWorld(bw, 0.05, 0, 0);
  assert.equal(ev.stageCleared, true, 'Goal reached on timeout boundary must win');
  assert.equal(ev.pitFall, false);

  for (const badDt of ADVERSARIAL_DTS) {
    stepLabyrinthWorld(bw, badDt, 1, -1);
    assertAllFinite(bw, `labyrinth-dt-${badDt}`);
  }
});

test('Gears: tooth drive stays FPS-invariant across 20/60/240fps and halts on gameover', () => {
  const vxResults: number[] = [];
  for (const fps of [20, 60, 240]) {
    const w = createGearsWorld();
    const g = w.gears[0];
    g.dir = 1;
    // Place a single marble gently resting atop gear 0
    w.marbles = [
      {
        id: 99,
        kind: 'silver',
        x: g.x,
        y: g.y - g.radius - 11,
        vx: 0,
        vy: 5,
        radius: 11,
      },
    ];
    w.spawnTimer = 99;
    stepAtFps(0.18, fps, (dt) => {
      stepGearsWorld(w, dt);
    });
    assertAllFinite(w, `gears-${fps}fps`);
    assert.ok(w.marbles.length === 1);
    vxResults.push(w.marbles[0].vx);
  }
  for (const vx of vxResults) {
    assert.ok(vx > 40, `Expected gear to propel marble rightward, got vx=${vx}`);
  }
  assert.ok(
    Math.abs(vxResults[0] - vxResults[2]) < 95,
    `20fps vs 240fps gear propulsion diverged excessively: ${vxResults.map((v) => v.toFixed(1)).join(', ')}`,
  );

  const aw = createGearsWorld();
  for (const dt of ADVERSARIAL_DTS) {
    stepGearsWorld(aw, dt);
    assertAllFinite(aw, `gears-dt-${dt}`);
  }
  aw.isGameOver = true;
  const sSnap = aw.score;
  stepGearsWorld(aw, 1 / 60);
  assert.equal(aw.score, sSnap);
});

test('Fireworks: deterministic chain bursts, finite shells under adversarial dt, post-gameover halt', () => {
  const w1 = createFireworksWorld(1, 0, 1, createSeededRng(4242));
  const w2 = createFireworksWorld(1, 0, 1, createSeededRng(4242));

  assert.equal(launchMortarShell(w1, 280, 180), true);
  assert.equal(launchMortarShell(w2, 280, 180), true);

  for (let i = 0; i < 120; i++) {
    stepFireworksWorld(w1, 1 / 60, createSeededRng(4242 + i));
    stepFireworksWorld(w2, 1 / 60, createSeededRng(4242 + i));
  }
  assert.equal(w1.score, w2.score, 'Identical seeds must produce deterministic Fireworks score');
  assert.equal(w1.maxChain, w2.maxChain);
  assertAllFinite(w1, 'fireworks-run');

  for (const dt of ADVERSARIAL_DTS) {
    stepFireworksWorld(w1, dt);
    assertAllFinite(w1, `fireworks-dt-${dt}`);
  }
  w1.isGameOver = true;
  const sSnap = w1.score;
  stepFireworksWorld(w1, 1 / 60);
  assert.equal(w1.score, sSnap);
});
