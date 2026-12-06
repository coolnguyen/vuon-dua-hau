export const COURT_WIDTH = 580;
export const COURT_HEIGHT = 400;
export const GROUND_Y = 358;
export const SLING_X = 104;
export const SLING_Y = 296;
export const MAX_PULL = 82;
export const GRAVITY = 560;
export const LAUNCH_SCALE = 8.4;

export type BlockKind = 'wood' | 'ceramic' | 'jar';

export interface FortBlock {
  id: number;
  kind: BlockKind;
  x: number; // left
  y: number; // top
  w: number;
  h: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  destroyed: boolean;
  hitCooldown?: number;
}

export interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  heavy: boolean;
  active: boolean;
  trail: Array<{ x: number; y: number }>;
  restTimer: number;
}

export interface ShardParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  life: number;
  maxLife: number;
}

export interface SlingshotEvents {
  impacts: BlockKind[];
  jarBroken: number;
  stageCleared: boolean;
  gameOver: boolean;
}

export interface SlingshotWorld {
  stage: number;
  score: number;
  shotsLeft: number;
  heavyCharges: number;
  heavySelected: boolean;
  blocks: FortBlock[];
  projectile: Projectile | null;
  particles: ShardParticle[];
  phase: 'aiming' | 'flying' | 'gameover';
  aimAngle: number; // radians, negative is upward-right
  aimPower: number; // 0.25..1
  settleTimer: number;
}

function buildStageBlocks(stage: number): FortBlock[] {
  const safeStage = Number.isFinite(stage) ? Math.max(1, Math.floor(stage)) : 1;
  const layoutIndex = ((((safeStage - 1) % 4) + 4) % 4) + 1;
  let id = 1;
  const make = (kind: BlockKind, x: number, bottomY: number, w: number, h: number): FortBlock => {
    const hp = kind === 'jar' ? 1 : kind === 'wood' ? 2 : 3;
    return {
      id: id++,
      kind,
      x,
      y: bottomY - h,
      w,
      h,
      vx: 0,
      vy: 0,
      hp,
      maxHp: hp,
      destroyed: false,
      hitCooldown: 0,
    };
  };

  if (layoutIndex === 1) {
    // Twin kiln gate with 2 spirit jars
    return [
      make('wood', 340, GROUND_Y, 18, 72),
      make('wood', 432, GROUND_Y, 18, 72),
      make('wood', 332, GROUND_Y - 72, 126, 16),
      make('jar', 382, GROUND_Y, 26, 30),
      make('ceramic', 356, GROUND_Y - 88, 16, 54),
      make('ceramic', 418, GROUND_Y - 88, 16, 54),
      make('wood', 350, GROUND_Y - 142, 90, 14),
      make('jar', 382, GROUND_Y - 88, 26, 30),
    ];
  }
  if (layoutIndex === 2) {
    // Stepped ceramic terrace with 3 jars
    return [
      make('ceramic', 318, GROUND_Y, 22, 62),
      make('wood', 388, GROUND_Y, 18, 62),
      make('wood', 314, GROUND_Y - 62, 98, 15),
      make('jar', 348, GROUND_Y, 26, 30),
      make('wood', 436, GROUND_Y, 18, 86),
      make('ceramic', 506, GROUND_Y, 20, 86),
      make('ceramic', 430, GROUND_Y - 86, 102, 16),
      make('jar', 466, GROUND_Y, 26, 30),
      make('jar', 466, GROUND_Y - 102, 26, 30),
    ];
  }
  if (layoutIndex === 3) {
    // Tall pagoda watchtower with 3 jars
    return [
      make('ceramic', 352, GROUND_Y, 20, 76),
      make('ceramic', 456, GROUND_Y, 20, 76),
      make('wood', 344, GROUND_Y - 76, 140, 16),
      make('jar', 382, GROUND_Y, 26, 30),
      make('jar', 420, GROUND_Y, 26, 30),
      make('wood', 368, GROUND_Y - 92, 18, 64),
      make('wood', 442, GROUND_Y - 92, 18, 64),
      make('ceramic', 360, GROUND_Y - 156, 108, 16),
      make('jar', 401, GROUND_Y - 92, 26, 30),
    ];
  }
  // Stage 4: Fortress courtyard with front shield wall + 3 jars
  return [
    make('ceramic', 292, GROUND_Y, 20, 92),
    make('wood', 346, GROUND_Y, 18, 68),
    make('wood', 416, GROUND_Y, 18, 68),
    make('wood', 340, GROUND_Y - 68, 100, 15),
    make('jar', 376, GROUND_Y, 26, 30),
    make('ceramic', 452, GROUND_Y, 18, 76),
    make('ceramic', 518, GROUND_Y, 18, 76),
    make('wood', 446, GROUND_Y - 76, 96, 15),
    make('jar', 480, GROUND_Y, 26, 30),
    make('jar', 376, GROUND_Y - 83, 26, 30),
  ];
}

export function createSlingshotWorld(stage = 1, score = 0): SlingshotWorld {
  const safeStage = Number.isFinite(stage) ? Math.max(1, Math.floor(stage)) : 1;
  const safeScore = Number.isFinite(score) ? Math.max(0, Math.floor(score)) : 0;
  return {
    stage: safeStage,
    score: safeScore,
    shotsLeft: 3 + (safeStage >= 3 ? 1 : 0),
    heavyCharges: 1,
    heavySelected: false,
    blocks: buildStageBlocks(safeStage),
    projectile: null,
    particles: [],
    phase: 'aiming',
    aimAngle: -0.58,
    aimPower: 0.78,
    settleTimer: 0,
  };
}

export function getRemainingJars(world: SlingshotWorld): number {
  return world.blocks.filter((b) => b.kind === 'jar' && !b.destroyed).length;
}

export function toggleHeavyAmmo(world: SlingshotWorld): boolean {
  if (world.phase !== 'aiming') return false;
  if (!world.heavySelected && world.heavyCharges <= 0) return false;
  world.heavySelected = !world.heavySelected;
  return true;
}

export function computeLaunchVelocity(angle: number, power: number): { vx: number; vy: number } {
  const safeAngle = Number.isFinite(angle) ? angle : -0.58;
  const safePower = Number.isFinite(power) ? power : 0.5;
  const clamped = Math.max(0.22, Math.min(1, safePower));
  const speed = clamped * MAX_PULL * LAUNCH_SCALE;
  return {
    vx: Math.cos(safeAngle) * speed,
    vy: Math.sin(safeAngle) * speed,
  };
}

export function computeTrajectoryPreview(angle: number, power: number, steps = 12): Array<{ x: number; y: number }> {
  if (!Number.isFinite(angle) || !Number.isFinite(power)) return [];
  const safeSteps = Number.isFinite(steps) ? Math.max(0, Math.min(120, Math.floor(steps))) : 12;
  const { vx, vy } = computeLaunchVelocity(angle, power);
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 1; i <= safeSteps; i++) {
    const t = i * 0.065;
    const x = SLING_X + vx * t;
    const y = SLING_Y + vy * t + 0.5 * GRAVITY * t * t;
    if (y > GROUND_Y) break;
    pts.push({ x, y });
  }
  return pts;
}

export function launchStone(world: SlingshotWorld, angle: number, power: number): boolean {
  if (world.phase !== 'aiming' || world.shotsLeft <= 0) return false;
  if (!Number.isFinite(angle) || !Number.isFinite(power)) return false;
  const heavy = world.heavySelected && world.heavyCharges > 0;
  if (heavy) {
    world.heavyCharges -= 1;
    world.heavySelected = false;
  }
  world.shotsLeft -= 1;
  world.aimAngle = angle;
  world.aimPower = Math.max(0.22, Math.min(1, power));
  const { vx, vy } = computeLaunchVelocity(world.aimAngle, world.aimPower);
  world.projectile = {
    x: SLING_X,
    y: SLING_Y,
    vx,
    vy,
    radius: heavy ? 14 : 11,
    heavy,
    active: true,
    trail: [{ x: SLING_X, y: SLING_Y }],
    restTimer: 0,
  };
  world.phase = 'flying';
  world.settleTimer = 0;
  return true;
}

function spawnShards(world: SlingshotWorld, x: number, y: number, kind: BlockKind, count = 8): void {
  const color = kind === 'jar' ? '#F5B82E' : kind === 'ceramic' ? '#C45B3F' : '#B97A45';
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count + 0.25;
    const sp = 55 + ((i * 37) % 110);
    world.particles.push({
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 65,
      color,
      size: 3 + (i % 3),
      life: 0.45 + (i % 3) * 0.12,
      maxLife: 0.7,
    });
  }
}

export function stepSlingshotWorld(world: SlingshotWorld, rawDt: number): SlingshotEvents {
  const dt = Number.isFinite(rawDt) ? Math.min(Math.max(rawDt, 0), 0.033) : 0;
  const ev: SlingshotEvents = { impacts: [], jarBroken: 0, stageCleared: false, gameOver: false };
  if (dt <= 0) return ev;

  // Update shard particles
  const shardRollDrag = Math.exp(-6.0 * dt);
  world.particles = world.particles.filter((p) => {
    p.life -= dt;
    if (p.life <= 0) return false;
    p.x += p.vx * dt;
    p.y += p.vy * dt + 0.35 * GRAVITY * dt * dt;
    p.vy += GRAVITY * 0.7 * dt;
    if (p.y > GROUND_Y) {
      p.y = GROUND_Y;
      if (p.vy > 28) {
        p.vy *= -0.35;
        p.vx *= 0.85;
      } else {
        p.vy = 0;
        p.vx *= shardRollDrag;
      }
    }
    return true;
  });

  if (world.phase === 'gameover') return ev;

  // Step projectile with Velocity Verlet & dynamic substeps so stones never tunnel through 16px-18px pillars
  const proj = world.projectile;
  if (proj && proj.active) {
    const projSubsteps = Math.max(4, Math.ceil(dt / (1 / 240)));
    const sdt = dt / projSubsteps;
    const rollDrag = Math.exp(-5.5 * sdt);

    for (let s = 0; s < projSubsteps && proj.active; s++) {
      for (const b of world.blocks) {
        if (b.hitCooldown && b.hitCooldown > 0) {
          b.hitCooldown = Math.max(0, b.hitCooldown - sdt);
        }
      }

      proj.x += proj.vx * sdt;
      proj.y += proj.vy * sdt + 0.5 * GRAVITY * sdt * sdt;
      proj.vy += GRAVITY * sdt;

      // Ground bounce / rolling friction
      if (proj.y + proj.radius > GROUND_Y) {
        proj.y = GROUND_Y - proj.radius;
        if (proj.vy > 32) {
          proj.vy = -proj.vy * 0.44;
          proj.vx *= 0.82;
        } else {
          proj.vy = 0;
          proj.vx *= rollDrag;
        }
      }

      // Collide projectile with blocks
      for (const b of world.blocks) {
        if (b.destroyed) continue;
        const cx = Math.max(b.x, Math.min(proj.x, b.x + b.w));
        const cy = Math.max(b.y, Math.min(proj.y, b.y + b.h));
        const dx = proj.x - cx;
        const dy = proj.y - cy;
        const dist = Math.hypot(dx, dy);
        if (dist < proj.radius) {
          let nx: number;
          let ny: number;
          let pushDist: number;
          if (dist > 0.001) {
            nx = dx / dist;
            ny = dy / dist;
            pushDist = proj.radius - dist + 0.5;
          } else {
            // Projectile center is embedded inside block AABB: compute shallowest MTV ejection axis
            const dLeft = proj.x - b.x;
            const dRight = b.x + b.w - proj.x;
            const dTop = proj.y - b.y;
            const dBottom = b.y + b.h - proj.y;
            const minEdge = Math.min(dLeft, dRight, dTop, dBottom);
            if (minEdge === dLeft) {
              nx = -1; ny = 0; pushDist = dLeft + proj.radius + 0.5;
            } else if (minEdge === dRight) {
              nx = 1; ny = 0; pushDist = dRight + proj.radius + 0.5;
            } else if (minEdge === dTop) {
              nx = 0; ny = -1; pushDist = dTop + proj.radius + 0.5;
            } else {
              nx = 0; ny = 1; pushDist = dBottom + proj.radius + 0.5;
            }
          }

          const vn = proj.vx * nx + proj.vy * ny;
          const speed = Math.hypot(proj.vx, proj.vy);
          const canDamage = (!b.hitCooldown || b.hitCooldown <= 0) && (vn < -12 || speed > 55);

          if (canDamage) {
            const dmg = proj.heavy ? 2.4 : speed > 280 ? 1.5 : 1;
            b.hp -= dmg;
            b.hitCooldown = 0.08;
            b.vx += proj.vx * (proj.heavy ? 0.48 : 0.3);
            b.vy += proj.vy * 0.14;
            ev.impacts.push(b.kind);
          }

          if (b.hp <= 0) {
            b.destroyed = true;
            spawnShards(world, b.x + b.w / 2, b.y + b.h / 2, b.kind, b.kind === 'jar' ? 12 : 7);
            if (b.kind === 'jar') {
              ev.jarBroken += 1;
              world.score += 180;
            } else {
              world.score += b.kind === 'ceramic' ? 60 : 40;
            }
            const damp = proj.heavy ? 0.78 : 0.52;
            proj.vx *= damp;
            proj.vy *= damp;
          } else {
            proj.x += nx * pushDist;
            proj.y += ny * pushDist;
            if (vn < 0) {
              proj.vx -= 1.45 * vn * nx;
              proj.vy -= 1.45 * vn * ny;
              proj.vx *= 0.74;
              proj.vy *= 0.74;
            }
          }
        }
      }
    }

    const lastPt = proj.trail[proj.trail.length - 1];
    if (!lastPt || Math.hypot(proj.x - lastPt.x, proj.y - lastPt.y) > 10) {
      proj.trail.push({ x: proj.x, y: proj.y });
      if (proj.trail.length > 26) proj.trail.shift();
    }

    // Check if projectile stopped or left arena
    if (proj.x > COURT_WIDTH + 30 || proj.x < -30) {
      proj.active = false;
    } else if (Math.hypot(proj.vx, proj.vy) < 28 && proj.y + proj.radius >= GROUND_Y - 2) {
      proj.restTimer += dt;
      if (proj.restTimer > 0.42) proj.active = false;
    } else {
      proj.restTimer = 0;
    }
  }

  // Gravity, horizontal domino collisions & vertical stacking settlement for surviving blocks
  let anyBlockMoving = false;
  const activeBlocks = world.blocks.filter((b) => !b.destroyed).sort((a, b) => b.y + b.h - (a.y + a.h));
  for (const b of activeBlocks) {
    if (b.hitCooldown && b.hitCooldown > 0) {
      b.hitCooldown = Math.max(0, b.hitCooldown - dt);
    }
    b.vx *= Math.exp(-4.5 * dt);
    b.x += b.vx * dt;
    b.x = Math.max(190, Math.min(COURT_WIDTH - b.w - 10, b.x));
  }

  // Horizontal domino momentum transfer & side-impact crushing
  for (let i = 0; i < activeBlocks.length; i++) {
    const a = activeBlocks[i];
    if (a.destroyed) continue;
    for (let j = i + 1; j < activeBlocks.length; j++) {
      const b = activeBlocks[j];
      if (b.destroyed) continue;
      const vertOverlap = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (vertOverlap <= 6) continue;
      const horizOverlap = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      if (horizOverlap <= 0) continue;

      const aCenter = a.x + a.w * 0.5;
      const bCenter = b.x + b.w * 0.5;
      const dir = aCenter <= bCenter ? 1 : -1;
      a.x = Math.max(190, Math.min(COURT_WIDTH - a.w - 10, a.x - dir * horizOverlap * 0.5));
      b.x = Math.max(190, Math.min(COURT_WIDTH - b.w - 10, b.x + dir * horizOverlap * 0.5));

      const relVx = (a.vx - b.vx) * dir;
      if (relVx > 8) {
        const massA = a.kind === 'ceramic' ? 1.8 : a.kind === 'wood' ? 1.2 : 0.7;
        const massB = b.kind === 'ceramic' ? 1.8 : b.kind === 'wood' ? 1.2 : 0.7;
        const invSum = 1 / massA + 1 / massB;
        const impulse = (1.35 * relVx) / invSum;
        a.vx -= (impulse / massA) * dir;
        b.vx += (impulse / massB) * dir;
        anyBlockMoving = true;

        if (relVx > 85) {
          const hitDmg = relVx > 160 ? 1.2 : 0.75;
          for (const target of [a, b]) {
            if (target.destroyed) continue;
            target.hp -= target.kind === 'jar' ? hitDmg * 1.6 : hitDmg * 0.6;
            if (target.hp <= 0) {
              target.destroyed = true;
              ev.impacts.push(target.kind);
              spawnShards(
                world,
                target.x + target.w / 2,
                target.y + target.h / 2,
                target.kind,
                target.kind === 'jar' ? 12 : 7,
              );
              if (target.kind === 'jar') {
                ev.jarBroken += 1;
                world.score += 180;
              } else {
                world.score += target.kind === 'ceramic' ? 60 : 40;
              }
            }
          }
          if (a.destroyed) break;
        }
      }
    }
  }

  for (const b of activeBlocks) {
    if (b.destroyed) continue;
    const prevBottom = b.y + b.h;
    // Find highest support at or below prevBottom (swept support prevents tunneling through 14px beams)
    let supportY = GROUND_Y;
    let supportBlock: FortBlock | null = null;
    for (const other of activeBlocks) {
      if (other.id === b.id || other.destroyed) continue;
      const horizOverlap = Math.min(b.x + b.w, other.x + other.w) - Math.max(b.x, other.x);
      if (horizOverlap > 6 && other.y >= prevBottom - 4) {
        if (other.y < supportY) {
          supportY = other.y;
          supportBlock = other;
        }
      }
    }

    if (prevBottom < supportY - 0.5 || b.vy < 0) {
      b.y += b.vy * dt + 0.5 * GRAVITY * dt * dt;
      b.vy += GRAVITY * dt;
      anyBlockMoving = true;
      const nextBottom = b.y + b.h;
      if (nextBottom >= supportY) {
        const impactVy = b.vy;
        b.y = supportY - b.h;
        b.vy = 0;
        // Heavy fall crushes jar underneath or damages falling jar
        if (impactVy > 155) {
          if (b.kind === 'jar') {
            b.hp = 0;
            b.destroyed = true;
            ev.jarBroken += 1;
            ev.impacts.push('jar');
            world.score += 180;
            spawnShards(world, b.x + b.w / 2, b.y + b.h / 2, 'jar', 12);
          }
          if (supportBlock && supportBlock.kind === 'jar' && !supportBlock.destroyed) {
            supportBlock.hp = 0;
            supportBlock.destroyed = true;
            ev.jarBroken += 1;
            ev.impacts.push('jar');
            world.score += 180;
            spawnShards(world, supportBlock.x + supportBlock.w / 2, supportBlock.y + supportBlock.h / 2, 'jar', 12);
          }
        }
      }
    } else {
      b.y = supportY - b.h;
      b.vy = 0;
    }
    if (Math.abs(b.vx) > 12) anyBlockMoving = true;
  }

  // Stage clear check
  if (getRemainingJars(world) === 0) {
    world.score += 240 + world.shotsLeft * 95;
    world.stage += 1;
    world.shotsLeft = 3 + (world.stage >= 3 ? 1 : 0);
    world.heavyCharges = 1;
    world.heavySelected = false;
    world.blocks = buildStageBlocks(world.stage);
    world.projectile = null;
    world.phase = 'aiming';
    ev.stageCleared = true;
    return ev;
  }

  // Turn transition when projectile finishes & structure settles
  if (world.phase === 'flying') {
    if ((!proj || !proj.active) && !anyBlockMoving) {
      world.settleTimer += dt;
      if (world.settleTimer >= 0.32) {
        world.projectile = null;
        if (world.shotsLeft <= 0) {
          world.phase = 'gameover';
          ev.gameOver = true;
        } else {
          world.phase = 'aiming';
        }
      }
    } else {
      world.settleTimer = 0;
    }
  }

  return ev;
}
