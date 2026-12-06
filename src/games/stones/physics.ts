import {
  BASE_DROP_POINTS,
  BASE_STONE_WIDTH,
  BASE_SWING_AMPLITUDE,
  BASE_SWING_SPEED,
  CALM_DURATION,
  GRAVITY,
  GROUND_Y,
  INITIAL_CALM_CHARGES,
  INITIAL_SLATE_CHARGES,
  MAX_CALM_CHARGES,
  MAX_DT,
  MAX_LIVES,
  MAX_SLATE_CHARGES,
  MIN_STONE_WIDTH,
  PEDESTAL_TOP_Y,
  PEDESTAL_WIDTH,
  PERFECT_BONUS_POINTS,
  PERFECT_TOLERANCE_PX,
  PIVOT_OFFSET_ABOVE_TOP,
  ROPE_LENGTH,
  STABILITY_OVERHANG_RATIO,
  STONE_HEIGHT,
  STONE_PALETTES,
  WIDE_SLATE_HEIGHT,
  WIDE_SLATE_WIDTH,
  WORLD_WIDTH,
} from './constants';

export interface StackedStone {
  id: number;
  x: number;
  y: number; // center Y
  width: number;
  height: number;
  paletteIndex: number;
  isWideSlate: boolean;
  isPerfect: boolean;
  /** Visual squash spring value (+ = compressed vertically, widened horizontally) */
  squash: number;
  squashVel: number;
  /** Subtle organic roundness seed */
  seed: number;
  /** Slight visual tilt from off-center torque */
  tilt: number;
}

export interface FallingStone {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  omega: number;
  width: number;
  height: number;
  paletteIndex: number;
  isWideSlate: boolean;
  seed: number;
}

export interface TumbledStone extends FallingStone {
  life: number;
}

export interface HangingStone {
  width: number;
  height: number;
  paletteIndex: number;
  isWideSlate: boolean;
  seed: number;
}

export interface LandEvent {
  x: number;
  y: number;
  width: number;
  isPerfect: boolean;
  streak: number;
  pointsAwarded: number;
  newHeight: number;
  earnedCalmCharge: boolean;
  earnedSlateCharge: boolean;
}

export interface ToppleEvent {
  x: number;
  y: number;
  reason: 'overhang' | 'miss' | 'tower_collapse';
  livesRemaining: number;
}

export interface StoneStepResult {
  landed: LandEvent | null;
  toppled: ToppleEvent | null;
  gameOverTriggered: boolean;
}

export interface StoneWorld {
  stack: StackedStone[];
  falling: FallingStone | null;
  tumbled: TumbledStone[];
  hanging: HangingStone;
  nextId: number;
  /** Pendulum state */
  pivotX: number;
  pivotY: number;
  swingPhase: number;
  swingAngle: number;
  swingSpeed: number;
  swingAmplitude: number;
  /** Camera vertical offset (negative moves world DOWN as tower climbs UP) */
  cameraY: number;
  targetCameraY: number;
  /** Wind force (px/s^2 horizontal on falling stones) */
  windForce: number;
  targetWindForce: number;
  /** Gameplay stats */
  score: number;
  lives: number;
  perfectStreak: number;
  bestStreak: number;
  perfectCount: number;
  /** Tactical abilities */
  calmCharges: number;
  calmTimer: number;
  slateCharges: number;
  /** Tower sway & stability telemetry */
  towerSwayPhase: number;
  towerSwayOffset: number;
  instabilityRatio: number; // 0 (rock solid) -> 1 (critical lean)
  shakeTrauma: number;
  hitstopTimer: number;
  isGameOver: boolean;
}

export function getStackTopY(world: StoneWorld): number {
  if (world.stack.length === 0) return PEDESTAL_TOP_Y;
  const top = world.stack[world.stack.length - 1];
  return top.y - top.height * 0.5;
}

export function getSupportTarget(world: StoneWorld): { x: number; halfWidth: number; topY: number } {
  if (world.stack.length === 0) {
    return {
      x: WORLD_WIDTH * 0.5,
      halfWidth: PEDESTAL_WIDTH * 0.5,
      topY: PEDESTAL_TOP_Y,
    };
  }
  const top = world.stack[world.stack.length - 1];
  return {
    x: top.x,
    halfWidth: top.width * 0.5,
    topY: top.y - top.height * 0.5,
  };
}

export function getHangingStonePosition(world: StoneWorld): { x: number; y: number } {
  const x = world.pivotX + Math.sin(world.swingAngle) * ROPE_LENGTH;
  const y = world.pivotY + Math.cos(world.swingAngle) * ROPE_LENGTH;
  return { x, y };
}

function createNextHangingStone(
  height: number,
  perfectStreak: number,
  rng: () => number,
): HangingStone {
  // Gently narrow stones as tower climbs, while rewarding perfect streaks with a slight comfort bonus
  const difficultyShrink = Math.min(42, height * 1.85);
  const streakComfort = Math.min(10, perfectStreak * 2);
  const variance = (rng() - 0.5) * 10;
  const width = Math.max(
    MIN_STONE_WIDTH,
    Math.min(BASE_STONE_WIDTH + 6, Math.round(BASE_STONE_WIDTH - difficultyShrink + streakComfort + variance)),
  );
  const paletteIndex = Math.floor(rng() * STONE_PALETTES.length) % STONE_PALETTES.length;
  return {
    width,
    height: STONE_HEIGHT,
    paletteIndex,
    isWideSlate: false,
    seed: rng() * 1000,
  };
}

function computeNextWind(height: number, rng: () => number): number {
  if (height < 5) return 0;
  const maxWind = Math.min(260, 72 + (height - 5) * 18);
  const dir = rng() < 0.5 ? -1 : 1;
  const strength = 0.45 + rng() * 0.55;
  return Math.round(dir * maxWind * strength);
}

export function createStoneWorld(rng: () => number = Math.random): StoneWorld {
  const topY = PEDESTAL_TOP_Y;
  const pivotY = topY - PIVOT_OFFSET_ABOVE_TOP;
  return {
    stack: [],
    falling: null,
    tumbled: [],
    hanging: createNextHangingStone(0, 0, rng),
    nextId: 1,
    pivotX: WORLD_WIDTH * 0.5,
    pivotY,
    swingPhase: 0.45,
    swingAngle: Math.sin(0.45) * BASE_SWING_AMPLITUDE,
    swingSpeed: BASE_SWING_SPEED,
    swingAmplitude: BASE_SWING_AMPLITUDE,
    cameraY: 0,
    targetCameraY: 0,
    windForce: 0,
    targetWindForce: 0,
    score: 0,
    lives: MAX_LIVES,
    perfectStreak: 0,
    bestStreak: 0,
    perfectCount: 0,
    calmCharges: INITIAL_CALM_CHARGES,
    calmTimer: 0,
    slateCharges: INITIAL_SLATE_CHARGES,
    towerSwayPhase: 0,
    towerSwayOffset: 0,
    instabilityRatio: 0,
    shakeTrauma: 0,
    hitstopTimer: 0,
    isGameOver: false,
  };
}

export function activateCalmBreeze(world: StoneWorld): boolean {
  if (world.isGameOver || world.calmCharges <= 0 || world.calmTimer > 0.4) {
    return false;
  }
  world.calmCharges -= 1;
  world.calmTimer = CALM_DURATION;
  return true;
}

export function activateWideSlate(world: StoneWorld): boolean {
  if (world.isGameOver || world.slateCharges <= 0 || world.falling !== null || world.hanging.isWideSlate) {
    return false;
  }
  world.slateCharges -= 1;
  world.hanging = {
    ...world.hanging,
    width: WIDE_SLATE_WIDTH,
    height: WIDE_SLATE_HEIGHT,
    isWideSlate: true,
  };
  return true;
}

export function releaseStone(world: StoneWorld): FallingStone | null {
  if (world.isGameOver || world.falling !== null) {
    return null;
  }
  const pos = getHangingStonePosition(world);
  const speedScale = world.calmTimer > 0 ? 0.42 : 1.0;
  // Exact horizontal component of pendulum tangential velocity: dx/dt = L * cos(theta) * dtheta/dt
  const angularVel = Math.cos(world.swingPhase) * world.swingAmplitude * world.swingSpeed * speedScale;
  const vx = angularVel * ROPE_LENGTH * Math.cos(world.swingAngle) * 0.34;

  const stone: FallingStone = {
    id: world.nextId++,
    x: pos.x,
    y: pos.y,
    vx,
    vy: 58,
    // In y-down Canvas2D, x = pivotX + sin(theta)*L means positive theta swings right (CCW = negative ctx.rotate)
    angle: -world.swingAngle * 0.25,
    omega: -angularVel * 0.14,
    width: world.hanging.width,
    height: world.hanging.height,
    paletteIndex: world.hanging.paletteIndex,
    isWideSlate: world.hanging.isWideSlate,
    seed: world.hanging.seed,
  };
  world.falling = stone;
  return stone;
}

function recomputeTowerBalance(world: StoneWorld): void {
  if (world.stack.length === 0) {
    world.instabilityRatio = 0;
    return;
  }

  // Exact 2D area-weighted cumulative sub-tower center-of-mass check from pedestal (k = 0) upward
  let maxSubTowerRatio = 0;
  let cumMassX = 0;
  let cumMass = 0;
  for (let k = world.stack.length - 1; k >= 0; k--) {
    const s = world.stack[k];
    const mass = s.width * s.height;
    cumMassX += s.x * mass;
    cumMass += mass;
    const subComX = cumMassX / cumMass;

    const supportCenter = k === 0 ? WORLD_WIDTH * 0.5 : world.stack[k - 1].x;
    const supportHalfWidth = k === 0 ? PEDESTAL_WIDTH * 0.5 : world.stack[k - 1].width * 0.5;
    const safeLimit = supportHalfWidth * (k === 0 ? 0.42 : STABILITY_OVERHANG_RATIO);
    const ratio = Math.abs(subComX - supportCenter) / Math.max(1, safeLimit);
    if (ratio > maxSubTowerRatio) maxSubTowerRatio = ratio;
  }

  // Also track local overhang of each stone relative to the one immediately beneath it
  let maxLocalOverhang = 0;
  for (let i = 1; i < world.stack.length; i++) {
    const cur = world.stack[i];
    const prev = world.stack[i - 1];
    const local = Math.abs(cur.x - prev.x) / (prev.width * 0.5 * STABILITY_OVERHANG_RATIO);
    if (local > maxLocalOverhang) maxLocalOverhang = local;
  }

  world.instabilityRatio = Math.max(0, Math.min(1, Math.max(maxSubTowerRatio * 0.85, maxLocalOverhang * 0.92)));
}

function prepareNextTurn(world: StoneWorld, rng: () => number): void {
  const height = world.stack.length;
  const topY = getStackTopY(world);
  world.pivotY = topY - PIVOT_OFFSET_ABOVE_TOP;
  world.targetCameraY = Math.max(0, PEDESTAL_TOP_Y - topY - 128);

  // Gentle difficulty ramp on swing speed & amplitude
  world.swingSpeed = Math.min(3.35, BASE_SWING_SPEED + height * 0.055);
  world.swingAmplitude = Math.min(0.86, BASE_SWING_AMPLITUDE + height * 0.008);
  world.targetWindForce = computeNextWind(height, rng);
  world.hanging = createNextHangingStone(height, world.perfectStreak, rng);
}

export function stepStoneWorld(
  world: StoneWorld,
  rawDt: number,
  rng: () => number = Math.random,
): StoneStepResult {
  const dt = Number.isFinite(rawDt) ? Math.min(Math.max(rawDt, 0), MAX_DT) : 0;
  let landed: LandEvent | null = null;
  let toppled: ToppleEvent | null = null;
  let gameOverTriggered = false;

  if (dt <= 0) {
    return { landed, toppled, gameOverTriggered };
  }

  // Decay camera shake & hitstop
  world.shakeTrauma = Math.max(0, world.shakeTrauma - dt * 2.4);

  // Smooth camera pan toward target height
  world.cameraY += (world.targetCameraY - world.cameraY) * (1 - Math.exp(-6.5 * dt));

  // Calm breeze timer
  if (world.calmTimer > 0) {
    world.calmTimer = Math.max(0, world.calmTimer - dt);
  }

  // Smoothly interpolate wind (zeroed while Calm Breeze is active)
  const effectiveTargetWind = world.calmTimer > 0 ? 0 : world.targetWindForce;
  world.windForce += (effectiveTargetWind - world.windForce) * (1 - Math.exp(-5.0 * dt));

  // Update stacked stone squash springs (substepped <= 1/120s for numerical stability) & organic sway
  const TWO_PI = Math.PI * 2;
  world.towerSwayPhase = (world.towerSwayPhase + dt * (1.25 + world.instabilityRatio * 1.4)) % TWO_PI;
  const swayMag = Math.min(10, world.stack.length * 0.35 + world.instabilityRatio * 7.5);
  world.towerSwayOffset = Math.sin(world.towerSwayPhase) * swayMag * (world.calmTimer > 0 ? 0.3 : 1);

  const springSteps = Math.max(1, Math.ceil(dt * 120));
  const springH = dt / springSteps;
  for (let i = 0; i < world.stack.length; i++) {
    const s = world.stack[i];
    if (Math.abs(s.squash) > 0.001 || Math.abs(s.squashVel) > 0.001) {
      for (let step = 0; step < springSteps; step++) {
        const accel = -260 * s.squash - 14.5 * s.squashVel;
        s.squashVel += accel * springH;
        s.squash += s.squashVel * springH;
      }
      if (Math.abs(s.squash) < 0.001 && Math.abs(s.squashVel) < 0.01) {
        s.squash = 0;
        s.squashVel = 0;
      }
    }
  }

  // Advance tumbled stones off-screen
  if (world.tumbled.length > 0) {
    const alive: TumbledStone[] = [];
    for (let i = 0; i < world.tumbled.length; i++) {
      const t = world.tumbled[i];
      t.life -= dt;
      t.x += t.vx * dt;
      t.y += t.vy * dt + 0.5 * GRAVITY * dt * dt;
      t.vy += GRAVITY * dt;
      t.angle += t.omega * dt;
      if (t.life > 0 && t.y < GROUND_Y + 260) {
        alive.push(t);
      }
    }
    world.tumbled = alive;
  }

  if (world.hitstopTimer > 0) {
    world.hitstopTimer = Math.max(0, world.hitstopTimer - dt);
    return { landed, toppled, gameOverTriggered };
  }

  if (world.isGameOver) {
    return { landed, toppled, gameOverTriggered };
  }

  // Advance pendulum swing
  const speedScale = world.calmTimer > 0 ? 0.42 : 1.0;
  world.swingPhase = (world.swingPhase + world.swingSpeed * speedScale * dt) % TWO_PI;
  world.swingAngle = Math.sin(world.swingPhase) * world.swingAmplitude;

  // Simulate falling stone with exact Velocity Verlet & quadratic Time-of-Impact interpolation
  if (world.falling !== null) {
    const f = world.falling;
    const activeWind = world.calmTimer > 0 ? 0 : world.windForce;
    const prevX = f.x;
    const prevY = f.y;
    const prevVx = f.vx;
    const prevVy = f.vy;
    const prevBottom = prevY + f.height * 0.5;

    f.x += prevVx * dt + 0.5 * activeWind * dt * dt;
    f.y += prevVy * dt + 0.5 * GRAVITY * dt * dt;
    f.vx += activeWind * dt;
    f.vy += GRAVITY * dt;
    f.omega *= Math.exp(-6.0 * dt);
    f.angle *= Math.exp(-7.5 * dt);
    f.angle += f.omega * dt;

    const support = getSupportTarget(world);
    const bottomY = f.y + f.height * 0.5;

    if (bottomY >= support.topY) {
      // Exact quadratic TOI: 0.5*g*t^2 + prevVy*t + (prevBottom - support.topY) = 0
      const gap = support.topY - prevBottom;
      let tHit = dt;
      if (gap <= 0) {
        tHit = 0;
      } else {
        const disc = prevVy * prevVy + 2 * GRAVITY * gap;
        tHit = Math.max(0, Math.min(dt, (-prevVy + Math.sqrt(Math.max(0, disc))) / GRAVITY));
      }
      const impactX = prevX + prevVx * tHit + 0.5 * activeWind * tHit * tHit;
      const dx = impactX - support.x;
      const absDx = Math.abs(dx);
      const maxStableOffset = support.halfWidth * STABILITY_OVERHANG_RATIO;

      if (absDx <= maxStableOffset) {
        // Successful landing!
        const isPerfect = absDx <= PERFECT_TOLERANCE_PX;
        const settledX = isPerfect ? support.x : impactX;
        const settledY = support.topY - f.height * 0.5;
        const torqueTilt = isPerfect ? 0 : (dx / maxStableOffset) * 0.045;

        const newStone: StackedStone = {
          id: f.id,
          x: settledX,
          y: settledY,
          width: f.width,
          height: f.height,
          paletteIndex: f.paletteIndex,
          isWideSlate: f.isWideSlate,
          isPerfect,
          squash: 0.16,
          squashVel: 1.8,
          seed: f.seed,
          tilt: torqueTilt,
        };

        // Propagate subtle landing compression down the top 3 stones
        for (let k = Math.max(0, world.stack.length - 3); k < world.stack.length; k++) {
          const depthFactor = 1 - (world.stack.length - 1 - k) * 0.28;
          world.stack[k].squashVel += 1.5 * depthFactor;
        }

        world.stack.push(newStone);
        world.falling = null;

        if (isPerfect) {
          world.perfectStreak += 1;
          world.perfectCount += 1;
          if (world.perfectStreak > world.bestStreak) {
            world.bestStreak = world.perfectStreak;
          }
          world.hitstopTimer = 0.032;
          world.shakeTrauma = Math.min(1, world.shakeTrauma + 0.18);
        } else {
          world.perfectStreak = 0;
          world.shakeTrauma = Math.min(1, world.shakeTrauma + 0.14);
        }

        const heightBonus = world.stack.length * 4;
        const streakBonus = isPerfect ? PERFECT_BONUS_POINTS * Math.min(4, world.perfectStreak) : 0;
        const pointsAwarded = BASE_DROP_POINTS + heightBonus + streakBonus;
        world.score += pointsAwarded;

        let earnedCalmCharge = false;
        if (isPerfect && world.perfectCount > 0 && world.perfectCount % 4 === 0 && world.calmCharges < MAX_CALM_CHARGES) {
          world.calmCharges += 1;
          earnedCalmCharge = true;
        }

        let earnedSlateCharge = false;
        if (world.stack.length > 0 && world.stack.length % 7 === 0 && world.slateCharges < MAX_SLATE_CHARGES) {
          world.slateCharges += 1;
          earnedSlateCharge = true;
        }

        recomputeTowerBalance(world);
        prepareNextTurn(world, rng);

        landed = {
          x: settledX,
          y: support.topY,
          width: f.width,
          isPerfect,
          streak: world.perfectStreak,
          pointsAwarded,
          newHeight: world.stack.length,
          earnedCalmCharge,
          earnedSlateCharge,
        };
      } else {
        // Overhang tip or complete miss! Tumble realistically with rotational torque
        const hitEdge = absDx <= support.halfWidth + f.width * 0.45;
        const dir = dx >= 0 ? 1 : -1;
        const tumbleStone: TumbledStone = {
          ...f,
          x: impactX,
          y: support.topY - f.height * 0.5,
          vx: dir * (hitEdge ? 145 : 70) + f.vx * 0.4,
          vy: hitEdge ? -130 : Math.max(80, f.vy * 0.5),
          omega: dir * (hitEdge ? 5.8 : 2.6),
          life: 1.8,
        };
        world.tumbled.push(tumbleStone);
        world.falling = null;
        world.perfectStreak = 0;
        world.lives = Math.max(0, world.lives - 1);
        world.shakeTrauma = Math.min(1, world.shakeTrauma + 0.55);

        toppled = {
          x: impactX,
          y: support.topY,
          reason: hitEdge ? 'overhang' : 'miss',
          livesRemaining: world.lives,
        };

        if (world.lives <= 0) {
          world.isGameOver = true;
          gameOverTriggered = true;
        } else {
          prepareNextTurn(world, rng);
        }
      }
    }
  }

  return { landed, toppled, gameOverTriggered };
}
