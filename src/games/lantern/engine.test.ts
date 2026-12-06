import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARENA_LEFT,
  ARENA_RIGHT,
  BOAT_Y,
  INITIAL_ORBS,
  MAX_AIM_ANGLE,
  MIN_AIM_ANGLE,
  POND_Y,
  SCORE_FREE_BOAT_BONUS,
  STAGES,
} from './constants';
import {
  advanceToNextStage,
  aimAngleFromTarget,
  clampAimAngle,
  createWorld,
  getRemainingLotusCount,
  launchOrb,
  predictTrajectory,
  stepWorld,
  toggleSplitOrb,
  triggerChimePulse,
} from './engine';

test('aim angle clamps cleanly within downward firing arc', () => {
  assert.equal(clampAimAngle(-1), MIN_AIM_ANGLE);
  assert.equal(clampAimAngle(5), MAX_AIM_ANGLE);
  const straightDown = aimAngleFromTarget(240, 400);
  assert.ok(Math.abs(straightDown - Math.PI / 2) < 0.01);
});

test('all 5 stages generate well-formed peg layouts with lotus lanterns', () => {
  for (let s = 0; s < STAGES.length; s++) {
    const world = createWorld(s);
    const lotusCount = getRemainingLotusCount(world);
    assert.ok(lotusCount >= 10, `stage ${s} should have at least 10 lotus lanterns, got ${lotusCount}`);
    for (const p of world.pegs) {
      assert.ok(p.x - p.radius >= ARENA_LEFT - 1, `peg ${p.id} inside left wall`);
      assert.ok(p.x + p.radius <= ARENA_RIGHT + 1, `peg ${p.id} inside right wall`);
    }
  }
});

test('launching an orb consumes 1 orb and enters flying state', () => {
  const world = createWorld(0);
  const orb = launchOrb(world);
  assert.ok(orb !== null);
  assert.equal(world.orbsLeft, INITIAL_ORBS - 1);
  assert.equal(world.shotPhase, 'flying');
  assert.equal(world.pulseAvailableThisShot, true);

  // Double-firing while already flying is blocked
  assert.equal(launchOrb(world), null);
});

test('orb bounces cleanly off side walls and obeys gravity', () => {
  const world = createWorld(0);
  world.pegs = []; // clear pegs for pure ballistic test
  world.aimAngle = MIN_AIM_ANGLE; // steep right shot
  launchOrb(world);

  let bouncedRight = false;
  for (let i = 0; i < 60; i++) {
    const ev = stepWorld(world, 1 / 60);
    if (ev.wallBounces.some((b) => b.x === ARENA_RIGHT)) {
      bouncedRight = true;
    }
  }
  assert.equal(bouncedRight, true);
});

test('orb striking a lotus lantern lights it, triggers jelly squash, and awards points', () => {
  const world = createWorld(0);
  world.pegs = [
    {
      id: 99,
      kind: 'lotus',
      baseX: 240,
      baseY: 180,
      x: 240,
      y: 180,
      radius: 13.5,
      moveAmpX: 0,
      moveSpeed: 0,
      movePhase: 0,
      lit: false,
      cleared: false,
      hitCount: 0,
      squash: 0,
      squashVel: 0,
      squashAngle: 0,
      flashTimer: 0,
      bloomProgress: 0,
    },
  ];
  world.aimAngle = Math.PI / 2;
  launchOrb(world);

  let hitLotus = false;
  for (let i = 0; i < 40; i++) {
    const ev = stepWorld(world, 1 / 60);
    if (ev.pegHits.some((h) => h.kind === 'lotus' && h.firstLit)) {
      hitLotus = true;
      break;
    }
  }
  assert.equal(hitLotus, true);
  assert.equal(world.pegs[0].lit, true);
  assert.ok(world.score > 0);
  assert.ok(Math.abs(world.pegs[0].squashVel) > 0 || Math.abs(world.pegs[0].squash) > 0);
});

test('Split-Orb splits into 2 active orbs on first peg contact', () => {
  const world = createWorld(0);
  world.pegs = [
    {
      id: 101,
      kind: 'bamboo',
      baseX: 240,
      baseY: 170,
      x: 240,
      y: 170,
      radius: 12,
      moveAmpX: 0,
      moveSpeed: 0,
      movePhase: 0,
      lit: false,
      cleared: false,
      hitCount: 0,
      squash: 0,
      squashVel: 0,
      squashAngle: 0,
      flashTimer: 0,
      bloomProgress: 0,
    },
  ];

  assert.equal(toggleSplitOrb(world), true);
  assert.equal(world.splitSelected, true);
  world.aimAngle = Math.PI / 2;
  launchOrb(world);
  assert.equal(world.splitCharges, 0);

  let splitFired = false;
  for (let i = 0; i < 35; i++) {
    const ev = stepWorld(world, 1 / 60);
    if (ev.splitTriggered) {
      splitFired = true;
      break;
    }
  }
  assert.equal(splitFired, true);
  assert.equal(world.orbs.length, 2);
});

test('Chime Pulse mid-flight lifts orb, lights nearby pegs, and is single-use per shot', () => {
  const world = createWorld(0);
  world.pegs = [
    {
      id: 201,
      kind: 'lotus',
      baseX: 280,
      baseY: 160,
      x: 280,
      y: 160,
      radius: 13.5,
      moveAmpX: 0,
      moveSpeed: 0,
      movePhase: 0,
      lit: false,
      cleared: false,
      hitCount: 0,
      squash: 0,
      squashVel: 0,
      squashAngle: 0,
      flashTimer: 0,
      bloomProgress: 0,
    },
  ];
  world.aimAngle = Math.PI / 2;
  launchOrb(world);
  // Step orb down near y=160
  for (let i = 0; i < 10; i++) stepWorld(world, 1 / 60);
  const pulse = triggerChimePulse(world);
  assert.ok(pulse !== null);
  assert.equal(pulse.litCount, 1);
  assert.equal(world.pegs[0].lit, true);
  assert.ok(world.orbs[0].vy < 0, 'Chime pulse should lift orb upward');
  // Second pulse on same shot blocked
  assert.equal(triggerChimePulse(world), null);
});

test('Paper Boat catching falling orb awards +1 free orb and bonus points', () => {
  const world = createWorld(0);
  // Keep 1 unlit lotus off to the side so stage clear bonus does not trigger on turn end
  world.pegs = world.pegs.filter((p) => p.kind === 'lotus').slice(0, 1);
  world.pegs[0].x = 60;
  world.pegs[0].baseX = 60;
  world.boat.x = 240;
  world.boat.vx = 0;
  world.aimAngle = Math.PI / 2;
  launchOrb(world);
  const orbsBeforeCatch = world.orbsLeft;
  world.orbs[0].x = 240;
  world.orbs[0].y = BOAT_Y - 12;
  world.orbs[0].vx = 0;
  world.orbs[0].vy = 260;

  let caught = false;
  for (let i = 0; i < 10; i++) {
    const ev = stepWorld(world, 1 / 60);
    if (ev.boatCatch) {
      caught = true;
      break;
    }
  }
  assert.equal(caught, true);
  assert.equal(world.orbsLeft, orbsBeforeCatch + 1);
  assert.equal(world.score, SCORE_FREE_BOAT_BONUS);
});

test('clearing the final lotus lantern clears stage and advanceToNextStage loads next stage', () => {
  const world = createWorld(0);
  world.pegs = [
    {
      id: 301,
      kind: 'lotus',
      baseX: 240,
      baseY: 160,
      x: 240,
      y: 160,
      radius: 13.5,
      moveAmpX: 0,
      moveSpeed: 0,
      movePhase: 0,
      lit: true,
      cleared: false,
      hitCount: 1,
      squash: 0,
      squashVel: 0,
      squashAngle: 0,
      flashTimer: 0,
      bloomProgress: 1,
    },
  ];
  world.shotPhase = 'resolving';
  world.resolveTimer = 0;

  let clearedEvent = false;
  for (let i = 0; i < 15; i++) {
    const ev = stepWorld(world, 1 / 60);
    if (ev.stageCleared) {
      clearedEvent = true;
      break;
    }
  }
  assert.equal(clearedEvent, true);
  assert.equal(world.shotPhase, 'stage_clear');

  advanceToNextStage(world);
  assert.equal(world.stageIndex, 1);
  assert.equal(world.shotPhase, 'aiming');
  assert.ok(getRemainingLotusCount(world) >= 10);
});

test('running out of orbs with unlit lotus lanterns triggers game over', () => {
  const world = createWorld(0);
  world.orbsLeft = 1;
  world.boat.x = 80;
  world.boat.vx = 0;
  world.aimAngle = Math.PI / 2;
  launchOrb(world);
  assert.equal(world.orbsLeft, 0);

  // Drop orb straight past pond avoiding boat
  world.orbs[0].x = 400;
  world.orbs[0].y = POND_Y + 4;
  world.orbs[0].vx = 0;
  world.orbs[0].vy = 300;

  let gameOver = false;
  for (let i = 0; i < 10; i++) {
    const ev = stepWorld(world, 1 / 60);
    if (ev.gameOverTriggered) {
      gameOver = true;
      break;
    }
  }
  assert.equal(gameOver, true);
  assert.equal(world.isGameOver, true);
});

test('predictTrajectory returns valid ballistic arc and detects peg collision', () => {
  const world = createWorld(0);
  world.aimAngle = Math.PI / 2;
  const preview = predictTrajectory(world);
  assert.ok(preview.points.length >= 4);
  assert.ok(preview.hitPoint !== null);
});
