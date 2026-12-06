import {
  ARENA_LEFT,
  ARENA_RIGHT,
  ARENA_TOP,
  BOAT_WIDTH,
  BOAT_Y,
  BUMPER_MIN_LAUNCH_SPEED,
  BUMPER_RESTITUTION,
  CHIME_PULSE_LIFT,
  CHIME_PULSE_RADIUS,
  DRAMATIC_SLOWMO_RADIUS,
  DRAMATIC_TIME_SCALE,
  GRAVITY,
  INITIAL_ORBS,
  INITIAL_SPLIT_CHARGES,
  JELLY_DAMPING,
  JELLY_STIFFNESS,
  LAUNCH_SPEED,
  LAUNCHER_X,
  LAUNCHER_Y,
  MAX_AIM_ANGLE,
  MAX_DT,
  MAX_ORB_SPEED,
  MAX_SPLIT_CHARGES,
  MIN_AIM_ANGLE,
  ORB_RADIUS,
  PEG_RESTITUTION,
  POND_Y,
  SCORE_BAMBOO_PEG,
  SCORE_FREE_BOAT_BONUS,
  SCORE_LOTUS_LANTERN,
  SCORE_MOSS_BUMPER,
  SCORE_STAGE_CLEAR_PER_ORB,
  SPLIT_COMBO_THRESHOLD,
  STAGE_BONUS_ORBS,
  STAGES,
  STALL_SPEED_THRESHOLD,
  STALL_TIME_LIMIT,
  SUBSTEPS,
  WALL_RESTITUTION,
  WORLD_WIDTH,
} from './constants';
import { generateStagePegs, type PegKind } from './levels';

export type ShotPhase = 'aiming' | 'flying' | 'resolving' | 'stage_clear';

export interface Peg {
  id: number;
  kind: PegKind;
  baseX: number;
  baseY: number;
  x: number;
  y: number;
  radius: number;
  moveAmpX: number;
  moveSpeed: number;
  movePhase: number;
  lit: boolean;
  cleared: boolean;
  hitCount: number;
  squash: number;
  squashVel: number;
  squashAngle: number;
  flashTimer: number;
  bloomProgress: number;
}

export interface TrailPoint {
  x: number;
  y: number;
}

export interface DewOrb {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  isSplitArmed: boolean;
  trail: TrailPoint[];
  trailAccum: number;
  stallTimer: number;
  age: number;
  squash: number;
  squashVel: number;
  squashAngle: number;
}

export interface PaperBoat {
  x: number;
  vx: number;
  width: number;
  bobPhase: number;
  catchAnimTimer: number;
}

export interface ChimeWave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
}

export interface PegHitEvent {
  x: number;
  y: number;
  kind: PegKind;
  firstLit: boolean;
  combo: number;
  points: number;
}

export interface PegPopEvent {
  x: number;
  y: number;
  kind: PegKind;
  points: number;
}

export interface StepEvents {
  pegHits: PegHitEvent[];
  pegPops: PegPopEvent[];
  wallBounces: Array<{ x: number; y: number; speed: number }>;
  splitTriggered: { x: number; y: number } | null;
  chimePulseTriggered: { x: number; y: number; litCount: number } | null;
  boatCatch: { x: number; y: number; bonusPoints: number } | null;
  earnedSplitCharge: boolean;
  stageCleared: { stageIndex: number; stageBonus: number; isFinalStage: boolean } | null;
  gameOverTriggered: boolean;
}

export interface LanternWorld {
  stageIndex: number;
  pegs: Peg[];
  orbs: DewOrb[];
  waves: ChimeWave[];
  boat: PaperBoat;
  nextId: number;
  elapsed: number;
  shotPhase: ShotPhase;
  aimAngle: number;
  launcherRecoil: number;
  orbsLeft: number;
  score: number;
  shotHits: number;
  shotPoints: number;
  bestShotCombo: number;
  totalLanternsLit: number;
  splitCharges: number;
  splitSelected: boolean;
  splitAwardedThisShot: boolean;
  pulseAvailableThisShot: boolean;
  resolveTimer: number;
  dramaticSlowMo: boolean;
  hitstopTimer: number;
  shakeTrauma: number;
  isGameOver: boolean;
  isVictory: boolean;
  demoFireTimer: number;
}

export interface TrajectoryPreview {
  points: TrailPoint[];
  hitPoint: TrailPoint | null;
  hitKind: PegKind | 'wall' | null;
}

export function clampAimAngle(angle: number): number {
  if (!Number.isFinite(angle)) return Math.PI / 2;
  return Math.max(MIN_AIM_ANGLE, Math.min(MAX_AIM_ANGLE, angle));
}

export function aimAngleFromTarget(targetX: number, targetY: number): number {
  if (!Number.isFinite(targetX) || !Number.isFinite(targetY)) return Math.PI / 2;
  const dx = targetX - LAUNCHER_X;
  const dy = Math.max(18, targetY - LAUNCHER_Y);
  return clampAimAngle(Math.atan2(dy, dx));
}

export function getRemainingLotusCount(world: LanternWorld): number {
  let count = 0;
  for (let i = 0; i < world.pegs.length; i++) {
    const p = world.pegs[i];
    if (p.kind === 'lotus' && !p.cleared && !p.lit) {
      count++;
    }
  }
  return count;
}

export function getTotalLotusCount(world: LanternWorld): number {
  let count = 0;
  for (let i = 0; i < world.pegs.length; i++) {
    if (world.pegs[i].kind === 'lotus') count++;
  }
  return count;
}

export function getLitLotusCount(world: LanternWorld): number {
  let count = 0;
  for (let i = 0; i < world.pegs.length; i++) {
    const p = world.pegs[i];
    if (p.kind === 'lotus' && (p.lit || p.cleared)) count++;
  }
  return count;
}

export function getShotMultiplier(shotHits: number): number {
  if (shotHits >= 12) return 4;
  if (shotHits >= 8) return 3;
  if (shotHits >= 4) return 2;
  return 1;
}

function normalizeStageIndex(stageIndex: number): number {
  if (!Number.isFinite(stageIndex)) return 0;
  return Math.max(0, Math.floor(stageIndex));
}

function getStageMeta(stageIndex: number) {
  const safe = normalizeStageIndex(stageIndex);
  return STAGES[((safe % STAGES.length) + STAGES.length) % STAGES.length];
}

function buildStagePegs(stageIndex: number, startId: number): { pegs: Peg[]; nextId: number } {
  const safeStage = normalizeStageIndex(stageIndex);
  const specs = generateStagePegs(safeStage);
  let id = startId;
  const pegs: Peg[] = specs.map((s) => ({
    id: id++,
    kind: s.kind,
    baseX: s.x,
    baseY: s.y,
    x: s.x,
    y: s.y,
    radius: s.radius,
    moveAmpX: s.moveAmpX ?? 0,
    moveSpeed: s.moveSpeed ?? 0,
    movePhase: s.movePhase ?? 0,
    lit: false,
    cleared: false,
    hitCount: 0,
    squash: 0,
    squashVel: 0,
    squashAngle: Math.PI / 2,
    flashTimer: 0,
    bloomProgress: 0,
  }));
  return { pegs, nextId: id };
}

export function createWorld(stageIndex = 0): LanternWorld {
  const safeStage = normalizeStageIndex(stageIndex);
  const stageMeta = getStageMeta(safeStage);
  const { pegs, nextId } = buildStagePegs(safeStage, 1);

  return {
    stageIndex: safeStage,
    pegs,
    orbs: [],
    waves: [],
    boat: {
      x: WORLD_WIDTH / 2,
      vx: stageMeta.boatSpeed,
      width: BOAT_WIDTH,
      bobPhase: 0,
      catchAnimTimer: 0,
    },
    nextId,
    elapsed: 0,
    shotPhase: 'aiming',
    aimAngle: Math.PI / 2,
    launcherRecoil: 0,
    orbsLeft: INITIAL_ORBS,
    score: 0,
    shotHits: 0,
    shotPoints: 0,
    bestShotCombo: 0,
    totalLanternsLit: 0,
    splitCharges: INITIAL_SPLIT_CHARGES,
    splitSelected: false,
    splitAwardedThisShot: false,
    pulseAvailableThisShot: false,
    resolveTimer: 0,
    dramaticSlowMo: false,
    hitstopTimer: 0,
    shakeTrauma: 0,
    isGameOver: false,
    isVictory: false,
    demoFireTimer: 0.7,
  };
}

export function advanceToNextStage(world: LanternWorld): void {
  const nextStage = normalizeStageIndex(world.stageIndex) + 1;
  const stageMeta = getStageMeta(nextStage);
  const { pegs, nextId } = buildStagePegs(nextStage, world.nextId);

  world.stageIndex = nextStage;
  world.pegs = pegs;
  world.nextId = nextId;
  world.orbs = [];
  world.waves = [];
  world.boat.x = WORLD_WIDTH / 2;
  world.boat.vx = stageMeta.boatSpeed;
  world.boat.catchAnimTimer = 0;
  world.shotPhase = 'aiming';
  world.aimAngle = Math.PI / 2;
  world.orbsLeft = Math.min(12, Math.max(INITIAL_ORBS, world.orbsLeft + STAGE_BONUS_ORBS));
  world.shotHits = 0;
  world.shotPoints = 0;
  world.splitSelected = false;
  world.splitAwardedThisShot = false;
  world.pulseAvailableThisShot = false;
  world.dramaticSlowMo = false;
  world.hitstopTimer = 0;
  world.shakeTrauma = 0;
  world.isGameOver = false;
  world.isVictory = false;
}

export function toggleSplitOrb(world: LanternWorld): boolean {
  if (world.shotPhase !== 'aiming' || world.isGameOver) return false;
  if (!world.splitSelected && world.splitCharges <= 0) return false;
  world.splitSelected = !world.splitSelected;
  return true;
}

export function launchOrb(world: LanternWorld, isDemo = false): DewOrb | null {
  if (world.isGameOver || world.shotPhase !== 'aiming') return null;
  if (!isDemo && world.orbsLeft <= 0) return null;

  const angle = clampAimAngle(world.aimAngle);
  world.aimAngle = angle;
  const useSplit = !isDemo && world.splitSelected && world.splitCharges > 0;
  if (useSplit) {
    world.splitCharges -= 1;
    world.splitSelected = false;
  }
  if (!isDemo) {
    world.orbsLeft -= 1;
  }

  const spawnX = LAUNCHER_X + Math.cos(angle) * 24;
  const spawnY = LAUNCHER_Y + Math.sin(angle) * 24;

  const orb: DewOrb = {
    id: world.nextId++,
    x: spawnX,
    y: spawnY,
    vx: Math.cos(angle) * LAUNCH_SPEED,
    vy: Math.sin(angle) * LAUNCH_SPEED,
    radius: ORB_RADIUS,
    isSplitArmed: useSplit,
    trail: [{ x: spawnX, y: spawnY }],
    trailAccum: 0,
    stallTimer: 0,
    age: 0,
    squash: -0.16,
    squashVel: -1.6,
    squashAngle: angle,
  };

  world.orbs = [orb];
  world.shotPhase = 'flying';
  world.shotHits = 0;
  world.shotPoints = 0;
  world.splitAwardedThisShot = false;
  world.pulseAvailableThisShot = !isDemo;
  world.launcherRecoil = 1.0;
  world.dramaticSlowMo = false;

  return orb;
}

export function triggerChimePulse(world: LanternWorld): { x: number; y: number; litCount: number } | null {
  if (world.isGameOver || world.shotPhase !== 'flying' || !world.pulseAvailableThisShot || world.orbs.length === 0) {
    return null;
  }

  world.pulseAvailableThisShot = false;
  let totalLit = 0;
  const primary = world.orbs[0];

  for (let i = 0; i < world.orbs.length; i++) {
    const orb = world.orbs[i];
    // Give each orb a graceful upward harmonic lift & ripple wave
    orb.vy = Math.min(orb.vy * 0.45, 0) - CHIME_PULSE_LIFT;
    orb.squash = 0.2;
    orb.squashVel = -4.2;
    orb.squashAngle = Math.PI / 2;

    world.waves.push({
      x: orb.x,
      y: orb.y,
      radius: orb.radius + 4,
      maxRadius: CHIME_PULSE_RADIUS,
      life: 0.36,
      maxLife: 0.36,
    });

    for (let j = 0; j < world.pegs.length; j++) {
      const peg = world.pegs[j];
      if (peg.cleared) continue;
      const dist = Math.hypot(peg.x - orb.x, peg.y - orb.y);
      if (dist <= CHIME_PULSE_RADIUS + peg.radius) {
        peg.squashVel = Math.max(-7, Math.min(7, peg.squashVel + 4.2));
        peg.squashAngle = Math.atan2(peg.y - orb.y, peg.x - orb.x);
        peg.flashTimer = 0.14;
        if (peg.kind !== 'bumper' && !peg.lit) {
          peg.lit = true;
          peg.hitCount += 1;
          world.shotHits += 1;
          world.bestShotCombo = Math.max(world.bestShotCombo, world.shotHits);
          const basePts = peg.kind === 'lotus' ? SCORE_LOTUS_LANTERN : SCORE_BAMBOO_PEG;
          const pts = basePts * getShotMultiplier(world.shotHits);
          world.shotPoints += pts;
          world.score += pts;
          if (peg.kind === 'lotus') {
            world.totalLanternsLit += 1;
          }
          totalLit += 1;
        }
      }
    }
  }

  world.shakeTrauma = Math.min(1, world.shakeTrauma + 0.28);
  return { x: primary.x, y: primary.y, litCount: totalLit };
}

export function predictTrajectory(world: LanternWorld): TrajectoryPreview {
  const angle = clampAimAngle(world.aimAngle);
  let x = LAUNCHER_X + Math.cos(angle) * 24;
  let y = LAUNCHER_Y + Math.sin(angle) * 24;
  let vx = Math.cos(angle) * LAUNCH_SPEED;
  let vy = Math.sin(angle) * LAUNCH_SPEED;

  const points: TrailPoint[] = [{ x, y }];
  let hitPoint: TrailPoint | null = null;
  let hitKind: PegKind | 'wall' | null = null;
  let bounces = 0;

  // Match exact substep resolution (1/240s) and speed/ceiling/bumper rules of stepWorld
  const stepDt = 1 / 240;
  const maxSteps = 220;

  for (let s = 0; s < maxSteps; s++) {
    vy += GRAVITY * stepDt;
    const spd = Math.hypot(vx, vy);
    if (spd > MAX_ORB_SPEED) {
      const f = MAX_ORB_SPEED / spd;
      vx *= f;
      vy *= f;
    }
    x += vx * stepDt;
    y += vy * stepDt;

    if (y > POND_Y - 12) break;

    if (x - ORB_RADIUS < ARENA_LEFT) {
      x = ARENA_LEFT + ORB_RADIUS;
      if (vx < 0) vx = Math.abs(vx) * WALL_RESTITUTION;
      if (bounces === 0) {
        hitPoint = { x, y };
        hitKind = 'wall';
      }
      bounces++;
    } else if (x + ORB_RADIUS > ARENA_RIGHT) {
      x = ARENA_RIGHT - ORB_RADIUS;
      if (vx > 0) vx = -Math.abs(vx) * WALL_RESTITUTION;
      if (bounces === 0) {
        hitPoint = { x, y };
        hitKind = 'wall';
      }
      bounces++;
    }

    if (y - ORB_RADIUS < ARENA_TOP) {
      y = ARENA_TOP + ORB_RADIUS;
      if (vy < 0) vy = -vy * WALL_RESTITUTION;
    }

    let struckPeg = false;
    for (let i = 0; i < world.pegs.length; i++) {
      const p = world.pegs[i];
      if (p.cleared) continue;
      const dx = x - p.x;
      const dy = y - p.y;
      const minDist = ORB_RADIUS + p.radius;
      const distSq = dx * dx + dy * dy;
      if (distSq < minDist * minDist) {
        let nx: number;
        let ny: number;
        if (distSq > 1e-10) {
          const dist = Math.sqrt(distSq);
          nx = dx / dist;
          ny = dy / dist;
        } else {
          nx = 0;
          ny = -1;
        }
        x = p.x + nx * minDist;
        y = p.y + ny * minDist;
        const vn = vx * nx + vy * ny;
        if (vn < 0) {
          const rest = p.kind === 'bumper' ? BUMPER_RESTITUTION : PEG_RESTITUTION;
          vx -= (1 + rest) * vn * nx;
          vy -= (1 + rest) * vn * ny;
          if (p.kind === 'bumper') {
            const postSpeed = Math.hypot(vx, vy);
            if (postSpeed < BUMPER_MIN_LAUNCH_SPEED) {
              const boost = BUMPER_MIN_LAUNCH_SPEED / Math.max(1, postSpeed);
              vx *= boost;
              vy *= boost;
            }
          }
        }
        if (bounces === 0) {
          hitPoint = { x, y };
          hitKind = p.kind;
        }
        bounces++;
        struckPeg = true;
        break;
      }
    }

    if (s % 7 === 0 || struckPeg) {
      points.push({ x, y });
    }
    if (bounces >= 1 && points.length >= 16) {
      // Show a crisp short preview tail after first bounce
      if (bounces >= 2 || s > 130) break;
    }
  }

  return { points, hitPoint, hitKind };
}

export function stepWorld(
  world: LanternWorld,
  rawDt: number,
  options?: { isDemo?: boolean },
): StepEvents {
  const isDemo = Boolean(options?.isDemo);
  const dt = Number.isFinite(rawDt) ? Math.min(Math.max(rawDt, 0), MAX_DT) : 0;

  const events: StepEvents = {
    pegHits: [],
    pegPops: [],
    wallBounces: [],
    splitTriggered: null,
    chimePulseTriggered: null,
    boatCatch: null,
    earnedSplitCharge: false,
    stageCleared: null,
    gameOverTriggered: false,
  };

  if (dt <= 0) return events;

  // Visual timers always tick in real dt
  world.launcherRecoil = Math.max(0, world.launcherRecoil - dt * 5.4);
  world.shakeTrauma = Math.max(0, world.shakeTrauma - dt * 2.1);
  if (world.boat.catchAnimTimer > 0) {
    world.boat.catchAnimTimer = Math.max(0, world.boat.catchAnimTimer - dt);
  }

  // Update active Chime Pulse waves
  for (let i = world.waves.length - 1; i >= 0; i--) {
    const w = world.waves[i];
    w.life -= dt;
    const t = 1 - Math.max(0, w.life / w.maxLife);
    w.radius = 12 + (w.maxRadius - 12) * (1 - (1 - t) * (1 - t));
    if (w.life <= 0) {
      world.waves.splice(i, 1);
    }
  }

  updatePegSprings(world, dt);

  // Freeze gameplay state once game over or stage victory is reached (prevents repeated gameOverTriggered!)
  if (world.isGameOver) {
    return events;
  }

  if (world.hitstopTimer > 0) {
    world.hitstopTimer = Math.max(0, world.hitstopTimer - dt);
    return events;
  }

  // Evaluate Dramatic Last-Lantern Slow-Mo
  let timeScale = 1;
  world.dramaticSlowMo = false;
  if (!isDemo && world.shotPhase === 'flying' && world.orbs.length > 0 && getRemainingLotusCount(world) === 1) {
    const finalLotus = world.pegs.find((p) => p.kind === 'lotus' && !p.cleared && !p.lit);
    if (finalLotus) {
      for (const orb of world.orbs) {
        const dx = finalLotus.x - orb.x;
        const dy = finalLotus.y - orb.y;
        const dist = Math.hypot(dx, dy);
        const approach = dx * orb.vx + dy * orb.vy;
        if (dist < DRAMATIC_SLOWMO_RADIUS && approach > 0) {
          world.dramaticSlowMo = true;
          timeScale = DRAMATIC_TIME_SCALE;
          break;
        }
      }
    }
  }

  const simDt = dt * timeScale;
  const elapsedStart = world.elapsed;
  world.elapsed += simDt;

  // Glide Origami Paper Boat across pond
  world.boat.bobPhase = (world.boat.bobPhase + simDt * 3.1) % (Math.PI * 2);
  world.boat.x += world.boat.vx * simDt;
  const boatMinX = ARENA_LEFT + world.boat.width / 2 + 8;
  const boatMaxX = ARENA_RIGHT - world.boat.width / 2 - 8;
  if (world.boat.x < boatMinX) {
    world.boat.x = boatMinX;
    world.boat.vx = Math.abs(world.boat.vx);
  } else if (world.boat.x > boatMaxX) {
    world.boat.x = boatMaxX;
    world.boat.vx = -Math.abs(world.boat.vx);
  }

  // Autonomous demo orb on Title screen
  if (isDemo && world.shotPhase === 'aiming') {
    world.aimAngle = Math.PI / 2 + Math.sin(world.elapsed * 0.9) * 0.68;
    world.demoFireTimer -= dt;
    if (world.demoFireTimer <= 0) {
      launchOrb(world, true);
      world.demoFireTimer = 1.6;
    }
  }

  // Move swaying pegs when not flying (when flying, pegs advance per substep below)
  if (world.shotPhase !== 'flying') {
    for (let i = 0; i < world.pegs.length; i++) {
      const p = world.pegs[i];
      if (p.moveAmpX > 0 && !p.cleared) {
        p.x = p.baseX + Math.sin(world.elapsed * p.moveSpeed + p.movePhase) * p.moveAmpX;
      }
    }
  }

  // Flying orbs sub-stepped ballistic simulation
  if (world.shotPhase === 'flying') {
    const substeps = Math.max(SUBSTEPS, Math.ceil(simDt * 240));
    const subDt = simDt / substeps;
    const spawnedSplits: DewOrb[] = [];

    for (let step = 0; step < substeps; step++) {
      const subElapsed = elapsedStart + (step + 1) * subDt;
      for (let pi = 0; pi < world.pegs.length; pi++) {
        const p = world.pegs[pi];
        if (p.moveAmpX > 0 && !p.cleared) {
          p.x = p.baseX + Math.sin(subElapsed * p.moveSpeed + p.movePhase) * p.moveAmpX;
        }
      }

      for (let oi = world.orbs.length - 1; oi >= 0; oi--) {
        const orb = world.orbs[oi];
        orb.age += subDt;
        orb.vy += GRAVITY * subDt;

        // Clamp top velocity so moss bumpers stay punchy without tunneling
        const speed = Math.hypot(orb.vx, orb.vy);
        if (speed > MAX_ORB_SPEED) {
          const factor = MAX_ORB_SPEED / speed;
          orb.vx *= factor;
          orb.vy *= factor;
        }

        orb.x += orb.vx * subDt;
        orb.y += orb.vy * subDt;

        // Top, Left, Right bamboo frame bounces
        if (orb.x - orb.radius < ARENA_LEFT) {
          orb.x = ARENA_LEFT + orb.radius;
          if (orb.vx < 0) {
            const impact = -orb.vx;
            orb.vx = impact * WALL_RESTITUTION;
            orb.squashAngle = 0;
            orb.squashVel = Math.min(5.2, orb.squashVel + impact / 120);
            if (impact > 90) events.wallBounces.push({ x: ARENA_LEFT, y: orb.y, speed: impact });
          }
        } else if (orb.x + orb.radius > ARENA_RIGHT) {
          orb.x = ARENA_RIGHT - orb.radius;
          if (orb.vx > 0) {
            const impact = orb.vx;
            orb.vx = -impact * WALL_RESTITUTION;
            orb.squashAngle = 0;
            orb.squashVel = Math.min(5.2, orb.squashVel + impact / 120);
            if (impact > 90) events.wallBounces.push({ x: ARENA_RIGHT, y: orb.y, speed: impact });
          }
        }

        if (orb.y - orb.radius < ARENA_TOP) {
          orb.y = ARENA_TOP + orb.radius;
          if (orb.vy < 0) {
            orb.vy = -orb.vy * WALL_RESTITUTION;
          }
        }

        // Peg & Bumper Collisions
        for (let pi = 0; pi < world.pegs.length; pi++) {
          const peg = world.pegs[pi];
          if (peg.cleared) continue;
          const dx = orb.x - peg.x;
          const dy = orb.y - peg.y;
          const minDist = orb.radius + peg.radius;
          const distSq = dx * dx + dy * dy;

          if (distSq < minDist * minDist) {
            let nx: number;
            let ny: number;
            if (distSq > 1e-10) {
              const dist = Math.sqrt(distSq);
              nx = dx / dist;
              ny = dy / dist;
            } else {
              nx = 0;
              ny = -1;
            }
            const contactAngle = Math.atan2(ny, nx);

            // Resolve overlap cleanly
            orb.x = peg.x + nx * minDist;
            orb.y = peg.y + ny * minDist;

            // Include moving peg instantaneous horizontal velocity in relative impact normal
            const pegVx =
              peg.moveAmpX > 0
                ? Math.cos(subElapsed * peg.moveSpeed + peg.movePhase) * peg.moveAmpX * peg.moveSpeed
                : 0;
            const vn = (orb.vx - pegVx) * nx + orb.vy * ny;
            if (vn < 0) {
              const rest = peg.kind === 'bumper' ? BUMPER_RESTITUTION : PEG_RESTITUTION;
              orb.vx -= (1 + rest) * vn * nx;
              orb.vy -= (1 + rest) * vn * ny;

              // Ensure moss bumpers always give an invigorating rebound!
              if (peg.kind === 'bumper') {
                const postSpeed = Math.hypot(orb.vx, orb.vy);
                if (postSpeed < BUMPER_MIN_LAUNCH_SPEED) {
                  const boost = BUMPER_MIN_LAUNCH_SPEED / Math.max(1, postSpeed);
                  orb.vx *= boost;
                  orb.vy *= boost;
                }
              }

              // Jelly squash impulse on both orb & peg
              const impact = -vn;
              const kick = Math.min(5.8, impact / 95);
              orb.squashAngle = contactAngle;
              orb.squashVel = Math.min(6.5, orb.squashVel + kick);
              peg.squashAngle = contactAngle;
              peg.squashVel = Math.min(7.2, peg.squashVel + (peg.kind === 'bumper' ? kick * 1.45 : kick));
              peg.flashTimer = 0.14;

              // Light peg & award score
              const firstLit = peg.kind !== 'bumper' && !peg.lit;
              peg.hitCount += 1;
              if (peg.kind !== 'bumper') {
                peg.lit = true;
              }

              let points = 0;
              if (!isDemo) {
                if (firstLit || peg.kind === 'bumper') {
                  world.shotHits += 1;
                  world.bestShotCombo = Math.max(world.bestShotCombo, world.shotHits);
                  const base =
                    peg.kind === 'lotus'
                      ? SCORE_LOTUS_LANTERN
                      : peg.kind === 'bumper'
                        ? SCORE_MOSS_BUMPER
                        : SCORE_BAMBOO_PEG;
                  points = base * getShotMultiplier(world.shotHits);
                  world.shotPoints += points;
                  world.score += points;

                  if (firstLit && peg.kind === 'lotus') {
                    world.totalLanternsLit += 1;
                    world.shakeTrauma = Math.min(1, world.shakeTrauma + 0.22);
                    // Crisp hitstop when lighting the final golden lotus!
                    if (getRemainingLotusCount(world) === 0) {
                      world.hitstopTimer = 0.065;
                      world.shakeTrauma = Math.min(1, world.shakeTrauma + 0.45);
                    }
                  } else if (peg.kind === 'bumper') {
                    world.shakeTrauma = Math.min(1, world.shakeTrauma + 0.16);
                  }

                  // Reward +1 Split-Orb when reaching Combo x5 in a shot!
                  if (
                    !world.splitAwardedThisShot &&
                    world.shotHits >= SPLIT_COMBO_THRESHOLD &&
                    world.splitCharges < MAX_SPLIT_CHARGES
                  ) {
                    world.splitAwardedThisShot = true;
                    world.splitCharges += 1;
                    events.earnedSplitCharge = true;
                  }
                }
              }

              events.pegHits.push({
                x: peg.x,
                y: peg.y,
                kind: peg.kind,
                firstLit,
                combo: world.shotHits,
                points,
              });

              // Split-Orb triggers cleanly on first peg strike!
              if (orb.isSplitArmed) {
                orb.isSplitArmed = false;
                const spd = Math.max(290, Math.hypot(orb.vx, orb.vy));
                const baseDir = Math.atan2(orb.vy, orb.vx);
                orb.vx = Math.cos(baseDir - 0.34) * spd;
                orb.vy = Math.sin(baseDir - 0.34) * spd;

                spawnedSplits.push({
                  id: world.nextId++,
                  x: orb.x,
                  y: orb.y,
                  vx: Math.cos(baseDir + 0.34) * spd,
                  vy: Math.sin(baseDir + 0.34) * spd,
                  radius: ORB_RADIUS,
                  isSplitArmed: false,
                  trail: [{ x: orb.x, y: orb.y }],
                  trailAccum: 0,
                  stallTimer: 0,
                  age: 0,
                  squash: 0.18,
                  squashVel: -3.2,
                  squashAngle: baseDir + 0.34,
                });

                events.splitTriggered = { x: orb.x, y: orb.y };
                world.hitstopTimer = Math.max(world.hitstopTimer, 0.032);
                world.shakeTrauma = Math.min(1, world.shakeTrauma + 0.25);
              }
            }
          }
        }

        // Paper Boat Catch Detection (Free Ball!)
        const boatLeft = world.boat.x - world.boat.width / 2 + 4;
        const boatRight = world.boat.x + world.boat.width / 2 - 4;
        if (
          orb.vy > 0 &&
          orb.y + orb.radius >= BOAT_Y - 8 &&
          orb.y - orb.radius <= BOAT_Y + 12 &&
          orb.x >= boatLeft &&
          orb.x <= boatRight
        ) {
          world.orbs.splice(oi, 1);
          world.boat.catchAnimTimer = 0.55;
          if (!isDemo) {
            world.orbsLeft += 1;
            world.score += SCORE_FREE_BOAT_BONUS;
            world.shotPoints += SCORE_FREE_BOAT_BONUS;
            events.boatCatch = {
              x: world.boat.x,
              y: BOAT_Y - 8,
              bonusPoints: SCORE_FREE_BOAT_BONUS,
            };
          }
          continue;
        }

        // Pond Exit at Bottom
        if (orb.y - orb.radius > POND_Y + 14) {
          world.orbs.splice(oi, 1);
          continue;
        }

        // Anti-Stall Wind Gust Safety (zero wedged orbs!)
        if (Math.hypot(orb.vx, orb.vy) < STALL_SPEED_THRESHOLD) {
          orb.stallTimer += subDt;
          if (orb.stallTimer >= STALL_TIME_LIMIT) {
            orb.stallTimer = 0;
            orb.vy = -195;
            orb.vx = orb.x < WORLD_WIDTH / 2 ? 110 : -110;
            // Clear any peg directly trapping this orb and credit unlit lotus/bamboo fairly
            for (const p of world.pegs) {
              if (!p.cleared && p.kind !== 'bumper') {
                if (Math.hypot(p.x - orb.x, p.y - orb.y) <= p.radius + orb.radius + 8) {
                  const wasUnlit = !p.lit;
                  p.lit = true;
                  p.cleared = true;
                  if (wasUnlit && !isDemo) {
                    const base = p.kind === 'lotus' ? SCORE_LOTUS_LANTERN : SCORE_BAMBOO_PEG;
                    const pts = base * getShotMultiplier(world.shotHits);
                    world.shotPoints += pts;
                    world.score += pts;
                    if (p.kind === 'lotus') {
                      world.totalLanternsLit += 1;
                    }
                  }
                }
              }
            }
          }
        } else {
          orb.stallTimer = Math.max(0, orb.stallTimer - subDt * 2);
        }
      }

      if (spawnedSplits.length > 0) {
        world.orbs.push(...spawnedSplits);
        spawnedSplits.length = 0;
      }

      if (world.hitstopTimer > 0) {
        world.elapsed = subElapsed;
        break;
      }
    }

    // Update orb ribbon trails & jelly springs once per frame
    for (const orb of world.orbs) {
      orb.trailAccum += simDt;
      if (orb.trailAccum >= 0.011) {
        orb.trailAccum %= 0.011;
        orb.trail.unshift({ x: orb.x, y: orb.y });
        if (orb.trail.length > 16) orb.trail.pop();
      }
      stepJellyOscillator(orb, dt);
    }

    // All active orbs exited -> transition to rhythmic peg-clear resolution
    if (world.orbs.length === 0) {
      world.dramaticSlowMo = false;
      world.pulseAvailableThisShot = false;
      if (isDemo) {
        // Reset lit pegs quietly for continuous demo backdrop
        for (const p of world.pegs) {
          p.lit = false;
          p.cleared = false;
          p.bloomProgress = 0;
        }
        world.shotPhase = 'aiming';
      } else {
        const hasLitPegs = world.pegs.some((p) => p.lit && !p.cleared && p.kind !== 'bumper');
        if (hasLitPegs) {
          world.shotPhase = 'resolving';
          world.resolveTimer = 0.04;
        } else {
          finalizeTurn(world, events);
        }
      }
    }
  } else if (world.shotPhase === 'resolving') {
    world.resolveTimer -= dt;
    if (world.resolveTimer <= 0) {
      const nextLit = world.pegs.find((p) => p.lit && !p.cleared && p.kind !== 'bumper');
      if (nextLit) {
        nextLit.cleared = true;
        const pts = nextLit.kind === 'lotus' ? SCORE_LOTUS_LANTERN : SCORE_BAMBOO_PEG;
        events.pegPops.push({
          x: nextLit.x,
          y: nextLit.y,
          kind: nextLit.kind,
          points: pts,
        });
        world.resolveTimer = 0.055;
      } else {
        finalizeTurn(world, events);
      }
    }
  }

  return events;
}

function finalizeTurn(world: LanternWorld, events: StepEvents): void {
  const remainingLotus = getRemainingLotusCount(world);
  if (remainingLotus === 0) {
    const stageBonus = world.orbsLeft * SCORE_STAGE_CLEAR_PER_ORB;
    world.score += stageBonus;
    const isFinalStage = world.stageIndex >= STAGES.length - 1;
    world.shotPhase = 'stage_clear';
    if (isFinalStage) {
      world.isVictory = true;
      world.isGameOver = true;
    }
    events.stageCleared = {
      stageIndex: world.stageIndex,
      stageBonus,
      isFinalStage,
    };
    return;
  }

  if (world.orbsLeft <= 0) {
    world.isGameOver = true;
    world.isVictory = false;
    events.gameOverTriggered = true;
    return;
  }

  world.shotPhase = 'aiming';
}

function stepJellyOscillator(
  obj: { squash: number; squashVel: number },
  dt: number,
): void {
  const steps = Math.max(2, Math.ceil(dt * 120));
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    const accel = -JELLY_STIFFNESS * obj.squash - JELLY_DAMPING * obj.squashVel;
    obj.squashVel += accel * h;
    obj.squash += obj.squashVel * h;
    if (obj.squash > 0.28) {
      obj.squash = 0.28;
      if (obj.squashVel > 0) obj.squashVel = -obj.squashVel * 0.35;
    } else if (obj.squash < -0.28) {
      obj.squash = -0.28;
      if (obj.squashVel < 0) obj.squashVel = -obj.squashVel * 0.35;
    }
  }
  if (Math.abs(obj.squash) < 0.0005 && Math.abs(obj.squashVel) < 0.005) {
    obj.squash = 0;
    obj.squashVel = 0;
  }
}

function updatePegSprings(world: LanternWorld, dt: number): void {
  for (let i = 0; i < world.pegs.length; i++) {
    const p = world.pegs[i];
    if (p.cleared) continue;
    stepJellyOscillator(p, dt);
    if (p.flashTimer > 0) {
      p.flashTimer = Math.max(0, p.flashTimer - dt);
    }
    if (p.lit && p.bloomProgress < 1) {
      p.bloomProgress = Math.min(1, p.bloomProgress + dt * 5.2);
    }
  }
}
