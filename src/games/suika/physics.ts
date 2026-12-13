import {
  AIR_DAMPING,
  ANGULAR_DAMPING,
  BOX_BOTTOM,
  BOX_LEFT,
  BOX_RIGHT,
  COMBO_WINDOW,
  DANGER_DECAY_RATE,
  DANGER_LIMIT_SECONDS,
  DANGER_LINE_Y,
  DROP_COOLDOWN,
  DROP_Y,
  FRICTION,
  FRUITS,
  GRAVITY,
  INITIAL_SHAKE_CHARGES,
  ROLLING_DAMPING,
  MAX_DT,
  MAX_SHAKE_CHARGES,
  MAX_SPAWN_TIER,
  MAX_TIER,
  MERGE_FUSION_DURATION,
  PENETRATION_SLOP,
  POSITION_ITERATIONS,
  RESTITUTION,
  RESTITUTION_SPEED_THRESHOLD,
  SETTLE_GRACE_TIME,
  SHAKE_CHARGE_SCORE_STEP,
  SHAKE_COOLDOWN,
  SLEEP_SPEED_THRESHOLD,
  SUBSTEPS,
  WALL_FRICTION,
  WALL_RESTITUTION,
  WATERMELON_DOUBLE_BONUS,
  WORLD_WIDTH,
} from './constants';
import { advanceJelly, injectJellyImpulse } from './jelly';

export { injectJellyImpulse };

export interface FruitBody {
  id: number;
  tier: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  omega: number;
  radius: number;
  mass: number;
  invMass: number;
  invInertia: number;
  age: number;
  hasSettled: boolean;
  squash: number;
  squashVel: number;
  squashAngle: number;
  shear: number;
  shearVel: number;
  reboundSpeed: number;
  blinkTimer: number;
  isBlinking: boolean;
  flashTimer: number;
  joyTimer: number;
  impactTimer: number;
  breathPhase: number;
  inDanger: boolean;
}

export interface MergingPair {
  id: number;
  tier: number;
  ax: number;
  ay: number;
  aAngle: number;
  bx: number;
  by: number;
  bAngle: number;
  midX: number;
  midY: number;
  vx: number;
  vy: number;
  omega: number;
  progress: number;
}

export interface MergeEvent {
  x: number;
  y: number;
  fromTier: number;
  newTier: number;
  isDoubleWatermelon: boolean;
  pointsAwarded: number;
  combo: number;
  firstWatermelon: boolean;
  milestoneTier: number | null;
}

export interface BumpEvent {
  x: number;
  y: number;
  impactSpeed: number;
}

export interface StepResult {
  merges: MergeEvent[];
  bumps: BumpEvent[];
  gameOverTriggered: boolean;
  dangerRatio: number;
  earnedShakeCharge: boolean;
}

export interface SuikaWorld {
  bodies: FruitBody[];
  mergingPairs: MergingPair[];
  nextId: number;
  score: number;
  combo: number;
  comboTimer: number;
  maxCombo: number;
  mergesCount: number;
  dropsCount: number;
  highestTier: number;
  watermelonUnlocked: boolean;
  watermelonsInRun: number;
  unlockedMilestones: number[];
  aimX: number;
  prevAimX: number;
  aimTilt: number;
  dropperRecoil: number;
  swapAnimTimer: number;
  currentTier: number;
  nextTier: number;
  swappedThisTurn: boolean;
  shakeCharges: number;
  shakeCooldown: number;
  nextShakeMilestone: number;
  crateRattleTimer: number;
  dropCooldown: number;
  dangerTimer: number;
  hitstopTimer: number;
  shakeTrauma: number;
  isGameOver: boolean;
}

const SPAWN_WEIGHTS = [0.27, 0.24, 0.2, 0.16, 0.13];

export function rollSpawnTier(rng: () => number = Math.random): number {
  const r = rng();
  let acc = 0;
  for (let tier = 0; tier <= MAX_SPAWN_TIER; tier++) {
    acc += SPAWN_WEIGHTS[tier];
    if (r <= acc) return tier;
  }
  return 0;
}

function clampTier(tier: number): number {
  if (!Number.isFinite(tier)) return 0;
  return Math.max(0, Math.min(MAX_TIER, Math.floor(tier)));
}

export function clampAimX(x: number, tier: number): number {
  const radius = FRUITS[clampTier(tier)].radius;
  const minX = BOX_LEFT + radius + 2;
  const maxX = BOX_RIGHT - radius - 2;
  if (!Number.isFinite(x)) return (minX + maxX) * 0.5;
  return Math.max(minX, Math.min(maxX, x));
}

// Soft fruit dissipates more energy at low speeds and at larger sizes.
function restitution(speed: number, radius: number, surface: number): number {
  const ramp = Math.min(1, Math.max(0, (speed - RESTITUTION_SPEED_THRESHOLD) / 155));
  return surface * ramp * (1 - radius * 0.0037);
}

export function createFruitBody(
  id: number,
  tier: number,
  x: number,
  y: number,
  options?: Partial<
    Pick<
      FruitBody,
      | 'vx'
      | 'vy'
      | 'omega'
      | 'hasSettled'
      | 'squash'
      | 'squashVel'
      | 'squashAngle'
      | 'flashTimer'
      | 'joyTimer'
    >
  >,
  rng: () => number = Math.random,
): FruitBody {
  const safeTier = clampTier(tier);
  const spec = FRUITS[safeTier];
  const inertia = 0.5 * spec.mass * spec.radius * spec.radius;
  return {
    id,
    tier: safeTier,
    x: Number.isFinite(x) ? x : WORLD_WIDTH * 0.5,
    y: Number.isFinite(y) ? y : DROP_Y,
    vx: options?.vx ?? 0,
    vy: options?.vy ?? 0,
    angle: 0,
    omega: options?.omega ?? 0,
    radius: spec.radius,
    mass: spec.mass,
    invMass: 1 / spec.mass,
    invInertia: 1 / inertia,
    age: 0,
    hasSettled: options?.hasSettled ?? false,
    squash: options?.squash ?? 0,
    squashVel: options?.squashVel ?? 0,
    squashAngle: options?.squashAngle ?? Math.PI / 2,
    shear: 0,
    shearVel: 0,
    reboundSpeed: 0,
    blinkTimer: 1.6 + rng() * 3.4,
    isBlinking: false,
    flashTimer: options?.flashTimer ?? 0,
    joyTimer: options?.joyTimer ?? 0,
    impactTimer: 0,
    breathPhase: rng() * Math.PI * 2,
    inDanger: false,
  };
}

export function createSuikaWorld(rng: () => number = Math.random): SuikaWorld {
  const currentTier = Math.min(2, rollSpawnTier(rng));
  let nextTier = Math.min(3, rollSpawnTier(rng));
  if (nextTier === currentTier && rng() < 0.5) {
    nextTier = (currentTier + 1) % 3;
  }
  return {
    bodies: [],
    mergingPairs: [],
    nextId: 1,
    score: 0,
    combo: 0,
    comboTimer: 0,
    maxCombo: 0,
    mergesCount: 0,
    dropsCount: 0,
    highestTier: currentTier,
    watermelonUnlocked: false,
    watermelonsInRun: 0,
    unlockedMilestones: [],
    aimX: WORLD_WIDTH / 2,
    prevAimX: WORLD_WIDTH / 2,
    aimTilt: 0,
    dropperRecoil: 0,
    swapAnimTimer: 0,
    currentTier,
    nextTier,
    swappedThisTurn: false,
    shakeCharges: INITIAL_SHAKE_CHARGES,
    shakeCooldown: 0,
    nextShakeMilestone: SHAKE_CHARGE_SCORE_STEP,
    crateRattleTimer: 0,
    dropCooldown: 0,
    dangerTimer: 0,
    hitstopTimer: 0,
    shakeTrauma: 0,
    isGameOver: false,
  };
}

export function setAimX(world: SuikaWorld, rawX: number): void {
  if (!Number.isFinite(rawX)) return;
  world.aimX = clampAimX(rawX, world.currentTier);
}

export function predictDropCenterY(world: SuikaWorld, x: number, tier: number): number {
  const safeTier = clampTier(tier);
  const r = FRUITS[safeTier].radius;
  const safeX = clampAimX(x, safeTier);
  let landingCenterY = BOX_BOTTOM - r;
  for (let i = 0; i < world.bodies.length; i++) {
    const b = world.bodies[i];
    if (b.y < DROP_Y) continue;
    const dx = Math.abs(b.x - safeX);
    const sumR = b.radius + r;
    if (dx < sumR) {
      const contactCenterY = Math.max(DROP_Y, b.y - Math.sqrt(Math.max(0, sumR * sumR - dx * dx)));
      if (contactCenterY < landingCenterY) {
        landingCenterY = contactCenterY;
      }
    }
  }
  return landingCenterY;
}

export function swapCurrentWithNext(world: SuikaWorld): boolean {
  if (world.isGameOver || world.swappedThisTurn || world.dropCooldown > 0.14) {
    return false;
  }
  if (world.currentTier === world.nextTier) {
    return false;
  }
  const tmp = world.currentTier;
  world.currentTier = world.nextTier;
  world.nextTier = tmp;
  world.swappedThisTurn = true;
  world.swapAnimTimer = 0.22;
  world.aimX = clampAimX(world.aimX, world.currentTier);
  return true;
}

export function triggerCrateShake(world: SuikaWorld, rng: () => number = Math.random): boolean {
  if (world.isGameOver || world.shakeCharges <= 0 || world.shakeCooldown > 0 || world.bodies.length === 0) {
    return false;
  }
  world.shakeCharges -= 1;
  world.shakeCooldown = SHAKE_COOLDOWN;
  world.crateRattleTimer = 0.44;
  world.shakeTrauma = Math.min(1, world.shakeTrauma + 0.65);

  const dir = rng() < 0.5 ? -1 : 1;
  for (let i = 0; i < world.bodies.length; i++) {
    const b = world.bodies[i];
    const weightScale = Math.max(0.45, Math.min(1.25, 3.2 / Math.sqrt(b.mass)));
    b.vx += (dir * (120 + rng() * 95) + (rng() - 0.5) * 90) * weightScale;
    b.vy -= (155 + rng() * 115) * weightScale;
    b.omega += (rng() - 0.5) * 5.2 * weightScale;
    injectJellyImpulse(b, 2.8, Math.PI / 2);
  }
  return true;
}

export function dropCurrentFruit(
  world: SuikaWorld,
  rng: () => number = Math.random,
): FruitBody | null {
  if (world.isGameOver || world.dropCooldown > 0) {
    return null;
  }

  const tier = clampTier(world.currentTier);
  const spawnX = clampAimX(world.aimX, tier);
  const body = createFruitBody(
    world.nextId++,
    tier,
    spawnX,
    DROP_Y,
    {
      vx: (rng() - 0.5) * 8,
      vy: 54,
      omega: (rng() - 0.5) * 0.85,
      hasSettled: false,
      squash: -0.035,
      squashVel: -1.1,
      squashAngle: Math.PI / 2,
    },
    rng,
  );

  body.angle = world.aimTilt;
  body.shearVel = world.aimTilt * 3;
  world.bodies.push(body);
  world.dropsCount += 1;
  world.highestTier = Math.max(world.highestTier, tier);
  world.currentTier = world.nextTier;
  world.nextTier = rollSpawnTier(rng);
  world.swappedThisTurn = false;
  world.dropperRecoil = 1.0;
  world.aimX = clampAimX(world.aimX, world.currentTier);
  world.dropCooldown = DROP_COOLDOWN;
  return body;
}

export function computeMergePoints(newTier: number, isDoubleWatermelon: boolean, combo: number): number {
  const safeTier = clampTier(newTier);
  const safeCombo = Number.isFinite(combo) ? combo : 1;
  const base = isDoubleWatermelon ? WATERMELON_DOUBLE_BONUS : FRUITS[safeTier].score;
  const multiplier = 1 + Math.min(Math.max(0, safeCombo - 1), 4) * 0.25;
  return Math.round(base * multiplier);
}

export function stepSuikaWorld(
  world: SuikaWorld,
  rawDt: number,
  rng: () => number = Math.random,
): StepResult {
  const dt = Number.isFinite(rawDt) ? Math.min(Math.max(rawDt, 0), MAX_DT) : 0;
  const merges: MergeEvent[] = [];
  const bumps: BumpEvent[] = [];
  let earnedShakeCharge = false;

  if (dt <= 0) {
    return {
      merges,
      bumps,
      gameOverTriggered: false,
      dangerRatio: Math.min(1, world.dangerTimer / DANGER_LIMIT_SECONDS),
      earnedShakeCharge,
    };
  }

  world.shakeTrauma = Math.max(0, world.shakeTrauma - dt * 2.0);
  if (world.crateRattleTimer > 0) world.crateRattleTimer = Math.max(0, world.crateRattleTimer - dt);

  if (world.isGameOver) {
    updateVisualStatesOnly(world, dt, rng, true);
    return {
      merges,
      bumps,
      gameOverTriggered: false,
      dangerRatio: Math.min(1, world.dangerTimer / DANGER_LIMIT_SECONDS),
      earnedShakeCharge,
    };
  }

  const aimVel = dt > 0.0001 ? (world.aimX - world.prevAimX) / dt : 0;
  world.prevAimX = world.aimX;
  const targetTilt = Math.max(-0.26, Math.min(0.26, aimVel * 0.00052));
  world.aimTilt += (targetTilt - world.aimTilt) * (1 - Math.exp(-15 * dt));

  if (world.dropperRecoil > 0) world.dropperRecoil = Math.max(0, world.dropperRecoil - dt * 5.5);
  if (world.swapAnimTimer > 0) world.swapAnimTimer = Math.max(0, world.swapAnimTimer - dt);
  if (world.shakeCooldown > 0) world.shakeCooldown = Math.max(0, world.shakeCooldown - dt);

  if (world.hitstopTimer > 0) {
    world.hitstopTimer = Math.max(0, world.hitstopTimer - dt);
    updateVisualStatesOnly(world, dt, rng, true);
    return {
      merges,
      bumps,
      gameOverTriggered: false,
      dangerRatio: Math.min(1, world.dangerTimer / DANGER_LIMIT_SECONDS),
      earnedShakeCharge,
    };
  }

  if (world.dropCooldown > 0) world.dropCooldown = Math.max(0, world.dropCooldown - dt);

  if (world.comboTimer > 0) {
    world.comboTimer = Math.max(0, world.comboTimer - dt);
    if (world.comboTimer === 0) world.combo = 0;
  }

  if (world.mergingPairs.length > 0) {
    const remainingPairs: MergingPair[] = [];
    for (let i = 0; i < world.mergingPairs.length; i++) {
      const pair = world.mergingPairs[i];
      pair.progress += dt / MERGE_FUSION_DURATION;
      if (pair.progress >= 1) {
        const result = completeMergeFusion(world, pair, rng);
        merges.push(result.event);
        if (result.earnedShakeCharge) earnedShakeCharge = true;
      } else {
        remainingPairs.push(pair);
      }
    }
    world.mergingPairs = remainingPairs;
  }

  const substeps = Math.max(SUBSTEPS, Math.ceil(dt * 360));
  const subDt = dt / substeps;
  const subScale = subDt * 360;
  const airDamp = Math.pow(AIR_DAMPING, subScale);
  const angDamp = Math.pow(ANGULAR_DAMPING, subScale);
  const rollDamp = Math.pow(ROLLING_DAMPING, subScale);
  const sleepLinDamp = Math.pow(0.86, subScale);
  const sleepAngDamp = Math.pow(0.84, subScale);

  for (let step = 0; step < substeps; step++) {
    const bodies = world.bodies;
    const count = bodies.length;

    for (let i = 0; i < count; i++) {
      const b = bodies[i];
      advanceJelly(b, subDt);
      // Store the rebound through compression. Release it at peak squash, unless
      // a shake or another collision has already moved the fruit off the floor.
      if (b.reboundSpeed > 0) {
        if (b.vy < -1 || b.y + b.radius < BOX_BOTTOM - 0.5 || b.squashAngle !== Math.PI / 2) {
          b.reboundSpeed = 0;
        } else if (b.squashVel <= 0) {
          b.vy = -b.reboundSpeed;
          b.reboundSpeed = 0;
        }
      }
      b.vy += GRAVITY * subDt;
      b.vx *= airDamp;
      b.vy *= airDamp;
      b.omega *= angDamp;

      if (
        b.hasSettled &&
        Math.hypot(b.vx, b.vy) < SLEEP_SPEED_THRESHOLD &&
        Math.abs(b.omega) < 0.08 &&
        b.y + b.radius >= BOX_BOTTOM - 1.2
      ) {
        b.vx *= sleepLinDamp;
        b.omega *= sleepAngDamp;
      }

      b.x += b.vx * subDt;
      b.y += b.vy * subDt;
      b.angle += b.omega * subDt;

      if (b.x - b.radius < BOX_LEFT) {
        b.x = BOX_LEFT + b.radius;
        if (b.vx < 0) {
          const impact = -b.vx;
          const e = restitution(impact, b.radius, WALL_RESTITUTION);
          const jn = -(1 + e) * b.vx * b.mass;
          b.vx = impact * e;
          const vt = b.vy - b.omega * b.radius;
          const kt = b.invMass + b.radius * b.radius * b.invInertia;
          let jt = -vt / kt;
          const maxJt = Math.abs(jn) * WALL_FRICTION;
          jt = Math.max(-maxJt, Math.min(maxJt, jt));
          b.vy += jt * b.invMass;
          b.omega -= b.radius * jt * b.invInertia;
          if (impact > 95) {
            bumps.push({ x: BOX_LEFT, y: b.y, impactSpeed: impact });
            injectJellyImpulse(b, Math.min(5.2, impact / 90), 0, vt);
          }
        }
      } else if (b.x + b.radius > BOX_RIGHT) {
        b.x = BOX_RIGHT - b.radius;
        if (b.vx > 0) {
          const impact = b.vx;
          const e = restitution(impact, b.radius, WALL_RESTITUTION);
          const jn = -(1 + e) * b.vx * b.mass;
          b.vx = -impact * e;
          const vt = b.vy + b.omega * b.radius;
          const kt = b.invMass + b.radius * b.radius * b.invInertia;
          let jt = -vt / kt;
          const maxJt = Math.abs(jn) * WALL_FRICTION;
          jt = Math.max(-maxJt, Math.min(maxJt, jt));
          b.vy += jt * b.invMass;
          b.omega += b.radius * jt * b.invInertia;
          if (impact > 95) {
            bumps.push({ x: BOX_RIGHT, y: b.y, impactSpeed: impact });
            injectJellyImpulse(b, Math.min(5.2, impact / 90), 0, -vt);
          }
        }
      }

      if (b.y + b.radius > BOX_BOTTOM) {
        b.y = BOX_BOTTOM - b.radius;
        if (b.vy > 0) {
          const impact = b.vy;
          const e = restitution(impact, b.radius, RESTITUTION);
          const compress = impact > 240;
          const jn = (1 + e) * impact * b.mass;
          b.vy = compress ? 0 : -impact * e;
          if (Math.abs(b.vy) < 12) b.vy = 0;

          const vt = b.vx - b.omega * b.radius;
          const kt = b.invMass + b.radius * b.radius * b.invInertia;
          let jt = -vt / kt;
          const maxJt = Math.max(jn, b.mass * GRAVITY * subDt * 1.5) * FRICTION;
          jt = Math.max(-maxJt, Math.min(maxJt, jt));
          b.vx += jt * b.invMass;
          b.omega -= b.radius * jt * b.invInertia;

          if (e === 0) b.omega *= rollDamp;
          if (impact > 105) {
            bumps.push({ x: b.x, y: BOX_BOTTOM, impactSpeed: impact });
            injectJellyImpulse(b, Math.min(5.1, impact / 102) * Math.min(1, 1.16 - b.radius * 0.0038), Math.PI / 2, vt);
            if (compress) {
              b.reboundSpeed = impact * e;
              b.squash = Math.max(b.squash, Math.min(0.085, impact / 9300));
            }
            if (impact > 270) b.impactTimer = Math.max(b.impactTimer, 0.16);
          }
          b.hasSettled = true;
        }
      }
    }

    const mergedIds = new Set<number>();
    const newlyFusing: Array<{ a: FruitBody; b: FruitBody }> = [];

    for (let i = 0; i < count; i++) {
      const a = bodies[i];
      if (mergedIds.has(a.id)) continue;

      for (let j = i + 1; j < count; j++) {
        const b = bodies[j];
        if (mergedIds.has(b.id)) continue;

        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minDist = a.radius + b.radius;
        const distSq = dx * dx + dy * dy;

        const mergeDist = minDist + 1.5;
        if (a.tier === b.tier && distSq <= mergeDist * mergeDist) {
          mergedIds.add(a.id);
          mergedIds.add(b.id);
          newlyFusing.push({ a, b });
          break;
        }

        if (distSq < minDist * minDist) {
          let nx: number;
          let ny: number;
          if (distSq > 1e-10) {
            const dist = Math.sqrt(distSq);
            nx = dx / dist;
            ny = dy / dist;
          } else {
            const fallbackAngle = ((a.id + b.id) % 8) * (Math.PI / 4);
            nx = Math.cos(fallbackAngle);
            ny = Math.sin(fallbackAngle);
          }

          a.hasSettled = true;
          b.hasSettled = true;

          const vax = a.vx - a.omega * (ny * a.radius);
          const vay = a.vy + a.omega * (nx * a.radius);
          const vbx = b.vx - b.omega * (-ny * b.radius);
          const vby = b.vy + b.omega * (-nx * b.radius);

          const rvx = vbx - vax;
          const rvy = vby - vay;
          const velAlongNormal = rvx * nx + rvy * ny;

          if (velAlongNormal < 0) {
            const impactSpeed = -velAlongNormal;
            const e = restitution(impactSpeed, (a.radius + b.radius) / 2, RESTITUTION);
            const invMassSum = a.invMass + b.invMass;
            const jn = (-(1 + e) * velAlongNormal) / invMassSum;

            const ix = jn * nx;
            const iy = jn * ny;
            a.vx -= ix * a.invMass;
            a.vy -= iy * a.invMass;
            b.vx += ix * b.invMass;
            b.vy += iy * b.invMass;

            const tx = -ny;
            const ty = nx;
            const vt = rvx * tx + rvy * ty;
            const kt =
              invMassSum +
              a.radius * a.radius * a.invInertia +
              b.radius * b.radius * b.invInertia;
            let jt = -vt / kt;
            const maxJt = jn * FRICTION;
            jt = Math.max(-maxJt, Math.min(maxJt, jt));

            a.vx -= jt * tx * a.invMass;
            a.vy -= jt * ty * a.invMass;
            b.vx += jt * tx * b.invMass;
            b.vy += jt * ty * b.invMass;

            a.omega -= a.radius * jt * a.invInertia;
            b.omega -= b.radius * jt * b.invInertia;

            if (impactSpeed > 85) {
              const contactAngle = Math.atan2(ny, nx);
              // Apportion the wobble by velocity change, so a cherry does not
              // flatten a watermelon as much as the watermelon flattens it.
              const kick = Math.min(5.3, impactSpeed / 99);
              injectJellyImpulse(a, kick * Math.sqrt(2 * a.invMass / invMassSum), contactAngle, vt);
              injectJellyImpulse(b, kick * Math.sqrt(2 * b.invMass / invMassSum), contactAngle, vt);
              bumps.push({ x: a.x + nx * a.radius, y: a.y + ny * a.radius, impactSpeed });
              if (impactSpeed > 280) {
                a.impactTimer = Math.max(a.impactTimer, 0.14);
                b.impactTimer = Math.max(b.impactTimer, 0.14);
              }
            }
          }
        }
      }
    }

    if (newlyFusing.length > 0) {
      world.bodies = world.bodies.filter((b) => !mergedIds.has(b.id));
      for (const pair of newlyFusing) {
        const midX = (pair.a.x + pair.b.x) / 2;
        const midY = (pair.a.y + pair.b.y) / 2;
        world.mergingPairs.push({
          id: world.nextId++,
          tier: pair.a.tier,
          ax: pair.a.x,
          ay: pair.a.y,
          aAngle: pair.a.angle,
          bx: pair.b.x,
          by: pair.b.y,
          bAngle: pair.b.angle,
          midX,
          midY,
          vx: (pair.a.vx + pair.b.vx) * 0.45,
          vy: Math.min(110, (pair.a.vy + pair.b.vy) * 0.36) - 48,
          omega: (pair.a.omega + pair.b.omega) * 0.3,
          progress: 0,
        });
      }
    }

    const activeBodies = world.bodies;
    const activeCount = activeBodies.length;
    for (let iter = 0; iter < POSITION_ITERATIONS; iter++) {
      for (let i = 0; i < activeCount; i++) {
        const a = activeBodies[i];
        for (let j = i + 1; j < activeCount; j++) {
          const b = activeBodies[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const minDist = a.radius + b.radius;
          const distSq = dx * dx + dy * dy;
          if (distSq < minDist * minDist) {
            let dist: number;
            let nx: number;
            let ny: number;
            if (distSq > 1e-10) {
              dist = Math.sqrt(distSq);
              nx = dx / dist;
              ny = dy / dist;
            } else {
              dist = 0;
              const fallbackAngle = ((a.id + b.id) % 8) * (Math.PI / 4);
              nx = Math.cos(fallbackAngle);
              ny = Math.sin(fallbackAngle);
            }
            const overlap = minDist - dist;
            if (overlap > PENETRATION_SLOP) {
              const invMassSum = a.invMass + b.invMass;
              const corr = ((overlap - PENETRATION_SLOP) / invMassSum) * 0.72;
              a.x -= nx * corr * a.invMass;
              a.y -= ny * corr * a.invMass;
              b.x += nx * corr * b.invMass;
              b.y += ny * corr * b.invMass;
            }
          }
        }
        if (a.x - a.radius < BOX_LEFT) a.x = BOX_LEFT + a.radius;
        else if (a.x + a.radius > BOX_RIGHT) a.x = BOX_RIGHT - a.radius;
        if (a.y + a.radius > BOX_BOTTOM) a.y = BOX_BOTTOM - a.radius;
      }
    }
  }

  updateVisualStatesOnly(world, dt, rng, false);

  let anyAboveDanger = false;
  for (const b of world.bodies) {
    b.age += dt;
    if (b.age >= SETTLE_GRACE_TIME) b.hasSettled = true;
    const breaching = b.hasSettled && b.y - b.radius < DANGER_LINE_Y;
    b.inDanger = breaching;
    if (breaching) anyAboveDanger = true;
  }

  let gameOverTriggered = false;
  if (!world.isGameOver) {
    if (anyAboveDanger) {
      world.dangerTimer += dt;
      if (world.dangerTimer >= DANGER_LIMIT_SECONDS) {
        world.isGameOver = true;
        gameOverTriggered = true;
      }
    } else {
      world.dangerTimer = Math.max(0, world.dangerTimer - dt * DANGER_DECAY_RATE);
    }
  }

  return {
    merges,
    bumps,
    gameOverTriggered,
    dangerRatio: Math.min(1, world.dangerTimer / DANGER_LIMIT_SECONDS),
    earnedShakeCharge,
  };
}

function completeMergeFusion(
  world: SuikaWorld,
  pair: MergingPair,
  rng: () => number = Math.random,
): { event: MergeEvent; earnedShakeCharge: boolean } {
  const isDoubleWatermelon = pair.tier === MAX_TIER;
  const newTier = isDoubleWatermelon ? MAX_TIER : pair.tier + 1;
  let earnedShakeCharge = false;

  world.combo = world.comboTimer > 0 ? world.combo + 1 : 1;
  world.comboTimer = COMBO_WINDOW;
  world.maxCombo = Math.max(world.maxCombo, world.combo);
  world.mergesCount += 1;

  const pointsAwarded = computeMergePoints(newTier, isDoubleWatermelon, world.combo);
  world.score += pointsAwarded;

  if (Number.isFinite(world.score) && world.score >= world.nextShakeMilestone) {
    const steps = Math.floor((world.score - world.nextShakeMilestone) / SHAKE_CHARGE_SCORE_STEP) + 1;
    world.nextShakeMilestone += steps * SHAKE_CHARGE_SCORE_STEP;
    const prevCharges = world.shakeCharges;
    world.shakeCharges = Math.min(MAX_SHAKE_CHARGES, world.shakeCharges + steps);
    if (world.shakeCharges > prevCharges) {
      earnedShakeCharge = true;
    }
  }

  const firstWatermelon = !isDoubleWatermelon && newTier === MAX_TIER && !world.watermelonUnlocked;
  if (!isDoubleWatermelon && newTier === MAX_TIER) {
    world.watermelonUnlocked = true;
    world.watermelonsInRun += 1;
  }
  world.highestTier = Math.max(world.highestTier, newTier);

  let milestoneTier: number | null = null;
  if (!isDoubleWatermelon && newTier >= 8 && !world.unlockedMilestones.includes(newTier)) {
    world.unlockedMilestones.push(newTier);
    milestoneTier = newTier;
  }

  if (!isDoubleWatermelon) {
    const nextSpec = FRUITS[newTier];
    const clampedX = Math.max(
      BOX_LEFT + nextSpec.radius,
      Math.min(BOX_RIGHT - nextSpec.radius, pair.midX),
    );
    const clampedY = Math.min(BOX_BOTTOM - nextSpec.radius, pair.midY);

    const mergedBody = createFruitBody(
      world.nextId++,
      newTier,
      clampedX,
      clampedY,
      {
        vx: pair.vx,
        vy: pair.vy,
        omega: pair.omega,
        hasSettled: true,
        squash: 0.2,
        squashVel: -4.2,
        squashAngle: Math.atan2(pair.by - pair.ay, pair.bx - pair.ax),
        flashTimer: 0.11,
        joyTimer: 0.85,
      },
      rng,
    );
    world.bodies.push(mergedBody);

    const blastRadius = nextSpec.radius * 2.25;
    for (const other of world.bodies) {
      if (other.id === mergedBody.id) continue;
      const odx = other.x - clampedX;
      const ody = other.y - clampedY;
      const d = Math.hypot(odx, ody);
      if (d > 0.001 && d < blastRadius) {
        const proximity = 1 - d / blastRadius;
        const force = proximity * (88 + newTier * 15) * Math.min(1.2, Math.sqrt(nextSpec.mass / other.mass));
        other.vx += (odx / d) * force;
        other.vy += (ody / d) * force - 22 * proximity;
        injectJellyImpulse(other, proximity * 3.1, Math.atan2(ody, odx));
      }
    }
  } else {
    for (const other of world.bodies) {
      const odx = other.x - pair.midX;
      const ody = other.y - pair.midY;
      const d = Math.hypot(odx, ody);
      if (d > 0.001 && d < 300) {
        const proximity = 1 - d / 300;
        const force = proximity * 260;
        other.vx += (odx / d) * force;
        other.vy += (ody / d) * force - 70 * proximity;
        injectJellyImpulse(other, proximity * 4.5, Math.atan2(ody, odx));
      }
    }
  }

  if (newTier >= 5 || isDoubleWatermelon) {
    world.hitstopTimer = Math.max(
      world.hitstopTimer,
      isDoubleWatermelon ? 0.08 : 0.028 + (newTier - 5) * 0.009,
    );
    world.shakeTrauma = Math.min(
      1,
      world.shakeTrauma + (isDoubleWatermelon ? 0.72 : 0.2 + (newTier - 5) * 0.068),
    );
  } else {
    world.shakeTrauma = Math.min(1, world.shakeTrauma + 0.085);
  }

  return {
    event: {
      x: pair.midX,
      y: pair.midY,
      fromTier: pair.tier,
      newTier,
      isDoubleWatermelon,
      pointsAwarded,
      combo: world.combo,
      firstWatermelon,
      milestoneTier,
    },
    earnedShakeCharge,
  };
}

function updateVisualStatesOnly(
  world: SuikaWorld,
  dt: number,
  rng: () => number,
  frozen: boolean,
): void {
  for (const b of world.bodies) {
    // During the short merge freeze only the visual springs keep moving.
    if (frozen) {
      const steps = Math.ceil(dt * 180);
      for (let i = 0; i < steps; i++) advanceJelly(b, dt / steps);
    }
    if (b.flashTimer > 0) b.flashTimer = Math.max(0, b.flashTimer - dt);
    if (b.joyTimer > 0) b.joyTimer = Math.max(0, b.joyTimer - dt);
    if (b.impactTimer > 0) b.impactTimer = Math.max(0, b.impactTimer - dt);

    b.blinkTimer -= dt;
    if (b.blinkTimer <= 0) {
      if (b.isBlinking) {
        b.isBlinking = false;
        b.blinkTimer = 2.0 + rng() * 3.8;
      } else {
        b.isBlinking = true;
        b.blinkTimer = 0.13;
      }
    }
  }
}
