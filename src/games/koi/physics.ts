export const POND_WIDTH = 480;
export const POND_HEIGHT = 560;
export const BANK_MARGIN = 22;
export const POCKET_RADIUS = 26;
export const WATER_DRAG = 1.92; // exponential damping per second
export const STOP_SPEED = 11;
export const MAX_LAUNCH_SPEED = 760;
export const MAX_DT = 0.05;

export interface PondBall {
  id: number;
  kind: 'koi' | 'lotus' | 'gold' | 'stone';
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  mass: number;
  facingAngle: number;
  pocketed: boolean;
}

export interface PondPocket {
  x: number;
  y: number;
  radius: number;
}

export interface KoiStepEvents {
  hits: Array<{ x: number; y: number; speed: number }>;
  pocketed: Array<{ x: number; y: number; kind: 'lotus' | 'gold'; points: number }>;
  roundCleared: boolean;
  gameOver: boolean;
}

export interface KoiWorld {
  balls: PondBall[];
  pockets: PondPocket[];
  round: number;
  score: number;
  shotsLeft: number;
  orbsPocketed: number;
  rippleCharges: number;
  phase: 'aiming' | 'moving';
  aimAngle: number;
  aimPower: number; // 0.2 .. 1.0
  shotCombo: number;
  isGameOver: boolean;
}

export function createPockets(): PondPocket[] {
  const m = BANK_MARGIN + 10;
  return [
    { x: m, y: m, radius: POCKET_RADIUS },
    { x: POND_WIDTH - m, y: m, radius: POCKET_RADIUS },
    { x: m, y: POND_HEIGHT - m, radius: POCKET_RADIUS },
    { x: POND_WIDTH - m, y: POND_HEIGHT - m, radius: POCKET_RADIUS },
  ];
}

function buildRoundBalls(round: number): PondBall[] {
  const safeRound = Number.isFinite(round) ? Math.max(1, Math.floor(round)) : 1;
  const cx = POND_WIDTH * 0.5;
  const balls: PondBall[] = [
    {
      id: 1,
      kind: 'koi',
      x: cx,
      y: POND_HEIGHT - 122,
      vx: 0,
      vy: 0,
      radius: 19,
      mass: 2.2,
      facingAngle: -Math.PI / 2,
      pocketed: false,
    },
  ];

  let nextId = 2;
  const count = Math.min(8, 4 + safeRound);
  const topY = 178;
  // Arrange lotus & gold orbs in clean symmetric pond formations per round
  const rows = safeRound % 2 === 1 ? [1, 2, 3, 2] : [2, 3, 2, 1];
  let placed = 0;
  for (let r = 0; r < rows.length && placed < count; r++) {
    const cols = rows[r];
    for (let c = 0; c < cols && placed < count; c++) {
      const x = cx + (c - (cols - 1) * 0.5) * 58;
      const y = topY + r * 50;
      const isGold = placed === Math.floor(count / 2);
      balls.push({
        id: nextId++,
        kind: isGold ? 'gold' : 'lotus',
        x,
        y,
        vx: 0,
        vy: 0,
        radius: isGold ? 16 : 15,
        mass: isGold ? 1.5 : 1.35,
        facingAngle: 0,
        pocketed: false,
      });
      placed++;
    }
  }

  // Add 1-2 static garden stones from round 2+
  if (safeRound >= 2) {
    const stoneOffsets = safeRound >= 4 ? [-115, 115] : [safeRound % 2 === 0 ? -105 : 105];
    for (const dx of stoneOffsets) {
      balls.push({
        id: nextId++,
        kind: 'stone',
        x: cx + dx,
        y: POND_HEIGHT * 0.54,
        vx: 0,
        vy: 0,
        radius: 22,
        mass: 9999,
        facingAngle: 0,
        pocketed: false,
      });
    }
  }

  return balls;
}

export function createKoiWorld(round = 1): KoiWorld {
  const safeRound = Number.isFinite(round) ? Math.max(1, Math.floor(round)) : 1;
  return {
    balls: buildRoundBalls(safeRound),
    pockets: createPockets(),
    round: safeRound,
    score: 0,
    shotsLeft: 5 + Math.min(2, Math.floor(safeRound / 2)),
    orbsPocketed: 0,
    rippleCharges: 1,
    phase: 'aiming',
    aimAngle: -Math.PI / 2,
    aimPower: 0.72,
    shotCombo: 0,
    isGameOver: false,
  };
}

export function getKoiBall(world: KoiWorld): PondBall {
  return world.balls[0];
}

export function getRemainingTargets(world: KoiWorld): number {
  let n = 0;
  for (const b of world.balls) {
    if ((b.kind === 'lotus' || b.kind === 'gold') && !b.pocketed) n++;
  }
  return n;
}

export function launchKoiShot(world: KoiWorld, angle: number, power: number): boolean {
  if (world.isGameOver || world.phase !== 'aiming' || world.shotsLeft <= 0) return false;
  if (!Number.isFinite(angle) || !Number.isFinite(power)) return false;
  const koi = getKoiBall(world);
  const clampedPower = Math.max(0.18, Math.min(1, power));
  const speed = clampedPower * MAX_LAUNCH_SPEED;
  koi.vx = Math.cos(angle) * speed;
  koi.vy = Math.sin(angle) * speed;
  koi.facingAngle = angle;
  world.aimAngle = angle;
  world.aimPower = clampedPower;
  world.shotsLeft -= 1;
  world.shotCombo = 0;
  world.phase = 'moving';
  return true;
}

export function triggerWaterRipple(world: KoiWorld): boolean {
  if (world.isGameOver || world.rippleCharges <= 0) return false;
  const koi = getKoiBall(world);
  world.rippleCharges -= 1;
  if (world.phase === 'aiming') {
    world.shotCombo = 0;
  }
  // Push all nearby orbs radially outward from Koi with a clean wave impulse
  for (const b of world.balls) {
    if (b.kind === 'koi' || b.kind === 'stone' || b.pocketed) continue;
    const dx = b.x - koi.x;
    const dy = b.y - koi.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 1 && dist < 210) {
      const strength = (1 - dist / 210) * 340 + 95;
      b.vx += (dx / dist) * strength;
      b.vy += (dy / dist) * strength;
    }
  }
  world.phase = 'moving';
  return true;
}

export interface KoiShotPreview {
  contactX: number;
  contactY: number;
  hitKind: 'ball' | 'bank' | 'none';
  hitTargetKind?: PondBall['kind'];
  targetX?: number;
  targetY?: number;
  targetDirX: number;
  targetDirY: number;
  cueDeflectX: number;
  cueDeflectY: number;
}

/**
 * Exact analytical swept-circle raycast for the Koi cue ball.
 * Computes the first impact against pond orbs, stones, or wooden cushion banks,
 * returning ghost-ball center, target deflection vector, and true unequal-mass inelastic cue deflection.
 */
export function predictKoiShot(world: KoiWorld, angle: number, power: number): KoiShotPreview {
  const koi = getKoiBall(world);
  const safeAngle = Number.isFinite(angle) ? angle : -Math.PI / 2;
  const safePower = Number.isFinite(power) ? power : 0.72;
  const dx = Math.cos(safeAngle);
  const dy = Math.sin(safeAngle);
  const clampedPower = Math.max(0.18, Math.min(1, safePower));
  // Exact gliding reach under exponential drag stopping at STOP_SPEED: (v0 - STOP_SPEED) / WATER_DRAG
  const v0 = clampedPower * MAX_LAUNCH_SPEED;
  const maxDist = Math.min(460, Math.max(0, (v0 - STOP_SPEED) / WATER_DRAG));

  let bestT = maxDist;
  let hitKind: KoiShotPreview['hitKind'] = 'none';
  let hitBall: PondBall | null = null;
  let bankNormalX = 0;
  let bankNormalY = 0;

  // 1. Ray vs Pond Cushion Banks (inset by koi.radius)
  const minX = BANK_MARGIN + koi.radius;
  const maxX = POND_WIDTH - BANK_MARGIN - koi.radius;
  const minY = BANK_MARGIN + koi.radius;
  const maxY = POND_HEIGHT - BANK_MARGIN - koi.radius;

  if (dx < -1e-5) {
    const t = (minX - koi.x) / dx;
    if (t >= 0 && t < bestT) {
      bestT = t;
      hitKind = 'bank';
      bankNormalX = 1;
      bankNormalY = 0;
    }
  } else if (dx > 1e-5) {
    const t = (maxX - koi.x) / dx;
    if (t >= 0 && t < bestT) {
      bestT = t;
      hitKind = 'bank';
      bankNormalX = -1;
      bankNormalY = 0;
    }
  }
  if (dy < -1e-5) {
    const t = (minY - koi.y) / dy;
    if (t >= 0 && t < bestT) {
      bestT = t;
      hitKind = 'bank';
      bankNormalX = 0;
      bankNormalY = 1;
    }
  } else if (dy > 1e-5) {
    const t = (maxY - koi.y) / dy;
    if (t >= 0 && t < bestT) {
      bestT = t;
      hitKind = 'bank';
      bankNormalX = 0;
      bankNormalY = -1;
    }
  }

  // 2. Swept-circle vs circle quadratic intersection for every active orb/stone
  for (const b of world.balls) {
    if (b.kind === 'koi' || b.pocketed) continue;
    const ox = koi.x - b.x;
    const oy = koi.y - b.y;
    const rSum = koi.radius + b.radius;
    const proj = ox * dx + oy * dy;
    if (proj >= 0) continue; // target is behind ray origin
    const c = ox * ox + oy * oy - rSum * rSum;
    const disc = proj * proj - c;
    if (disc < 0) continue;
    const t = -proj - Math.sqrt(disc);
    if (t > 1e-4 && t < bestT) {
      bestT = t;
      hitKind = 'ball';
      hitBall = b;
    }
  }

  const contactX = koi.x + dx * bestT;
  const contactY = koi.y + dy * bestT;

  if (hitKind === 'ball' && hitBall) {
    const nx = hitBall.x - contactX;
    const ny = hitBall.y - contactY;
    const nLen = Math.hypot(nx, ny) || 1;
    const unx = nx / nLen;
    const uny = ny / nLen;
    const restitution = 0.91;

    if (hitBall.kind === 'stone') {
      // Inelastic reflection off static garden stone (e = 0.91)
      const dot = dx * unx + dy * uny;
      const rx = dx - (1 + restitution) * dot * unx;
      const ry = dy - (1 + restitution) * dot * uny;
      const rLen = Math.hypot(rx, ry) || 1;
      return {
        contactX,
        contactY,
        hitKind: 'ball',
        hitTargetKind: 'stone',
        targetX: hitBall.x,
        targetY: hitBall.y,
        targetDirX: rx / rLen,
        targetDirY: ry / rLen,
        cueDeflectX: rx / rLen,
        cueDeflectY: ry / rLen,
      };
    }

    // True unequal-mass inelastic cue deflection (e = 0.91)
    const vn = dx * unx + dy * uny;
    const tx = -uny;
    const ty = unx;
    const vt = dx * tx + dy * ty;
    const alpha = (koi.mass - restitution * hitBall.mass) / (koi.mass + hitBall.mass);
    const rawDeflectX = alpha * vn * unx + vt * tx;
    const rawDeflectY = alpha * vn * uny + vt * ty;
    const defLen = Math.hypot(rawDeflectX, rawDeflectY) || 1;
    return {
      contactX,
      contactY,
      hitKind: 'ball',
      hitTargetKind: hitBall.kind,
      targetX: hitBall.x,
      targetY: hitBall.y,
      targetDirX: unx,
      targetDirY: uny,
      cueDeflectX: rawDeflectX / defLen,
      cueDeflectY: rawDeflectY / defLen,
    };
  }

  if (hitKind === 'bank') {
    const bankRestitution = 0.84;
    const dot = dx * bankNormalX + dy * bankNormalY;
    const rx = dx - (1 + bankRestitution) * dot * bankNormalX;
    const ry = dy - (1 + bankRestitution) * dot * bankNormalY;
    const rLen = Math.hypot(rx, ry) || 1;
    return {
      contactX,
      contactY,
      hitKind: 'bank',
      targetDirX: rx / rLen,
      targetDirY: ry / rLen,
      cueDeflectX: rx / rLen,
      cueDeflectY: ry / rLen,
    };
  }

  return {
    contactX,
    contactY,
    hitKind: 'none',
    targetDirX: dx,
    targetDirY: dy,
    cueDeflectX: dx,
    cueDeflectY: dy,
  };
}

export function advanceKoiRound(world: KoiWorld): void {
  world.round += 1;
  world.balls = buildRoundBalls(world.round);
  world.shotsLeft = Math.min(11, world.shotsLeft + 6);
  world.rippleCharges = Math.min(3, world.rippleCharges + 1);
  world.phase = 'aiming';
  world.aimAngle = -Math.PI / 2;
  world.shotCombo = 0;
}

export function stepKoiWorld(world: KoiWorld, rawDt: number): KoiStepEvents {
  const dt = Number.isFinite(rawDt) ? Math.min(Math.max(rawDt, 0), MAX_DT) : 0;
  const events: KoiStepEvents = { hits: [], pocketed: [], roundCleared: false, gameOver: false };
  if (world.isGameOver || dt <= 0) return events;

  const substeps = Math.max(4, Math.ceil(dt * 360));
  const sdt = dt / substeps;
  const dragFactor = Math.exp(-WATER_DRAG * sdt);
  // Exact integral of v0 * e^(-k*t) over [0, sdt] is v0 * (1 - e^(-k*sdt)) / k
  const dispScale = (1 - dragFactor) / WATER_DRAG;

  const clampToBanks = (b: PondBall, bounce: boolean) => {
    const minX = BANK_MARGIN + b.radius;
    const maxX = POND_WIDTH - BANK_MARGIN - b.radius;
    const minY = BANK_MARGIN + b.radius;
    const maxY = POND_HEIGHT - BANK_MARGIN - b.radius;

    if (b.x < minX) {
      b.x = minX;
      if (bounce && b.vx < 0) b.vx = Math.abs(b.vx) * 0.84;
    } else if (b.x > maxX) {
      b.x = maxX;
      if (bounce && b.vx > 0) b.vx = -Math.abs(b.vx) * 0.84;
    }
    if (b.y < minY) {
      b.y = minY;
      if (bounce && b.vy < 0) b.vy = Math.abs(b.vy) * 0.84;
    } else if (b.y > maxY) {
      b.y = maxY;
      if (bounce && b.vy > 0) b.vy = -Math.abs(b.vy) * 0.84;
    }
  };

  for (let s = 0; s < substeps; s++) {
    // 1. Integrate velocities with exact exponential water drag & bank cushion bounces
    for (const b of world.balls) {
      if (b.pocketed || b.kind === 'stone') continue;
      b.x += b.vx * dispScale;
      b.y += b.vy * dispScale;
      b.vx *= dragFactor;
      b.vy *= dragFactor;

      const spd = Math.hypot(b.vx, b.vy);
      if (b.kind === 'koi' && spd > 18) {
        b.facingAngle = Math.atan2(b.vy, b.vx);
      }
      clampToBanks(b, true);
    }

    // 2. Elastic 2D ball-ball & ball-stone collisions (2 passes for crisp multi-ball clusters)
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < world.balls.length; i++) {
        const a = world.balls[i];
        if (a.pocketed) continue;
        for (let j = i + 1; j < world.balls.length; j++) {
          const b = world.balls[j];
          if (b.pocketed) continue;
          if (a.kind === 'stone' && b.kind === 'stone') continue;

          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy);
          const minDist = a.radius + b.radius;
          if (dist < minDist) {
            let nx: number;
            let ny: number;
            if (dist > 1e-5) {
              nx = dx / dist;
              ny = dy / dist;
            } else {
              const fallbackAngle = ((a.id + b.id) % 8) * (Math.PI / 4);
              nx = Math.cos(fallbackAngle);
              ny = Math.sin(fallbackAngle);
            }
            const overlap = minDist - dist;
            const invA = a.kind === 'stone' ? 0 : 1 / a.mass;
            const invB = b.kind === 'stone' ? 0 : 1 / b.mass;
            const invSum = invA + invB;

            a.x -= nx * overlap * (invA / invSum);
            a.y -= ny * overlap * (invA / invSum);
            b.x += nx * overlap * (invB / invSum);
            b.y += ny * overlap * (invB / invSum);

            const rvx = b.vx - a.vx;
            const rvy = b.vy - a.vy;
            const velAlongNormal = rvx * nx + rvy * ny;
            if (velAlongNormal < 0) {
              const restitution = 0.91;
              const impulse = (-(1 + restitution) * velAlongNormal) / invSum;
              a.vx -= impulse * invA * nx;
              a.vy -= impulse * invA * ny;
              b.vx += impulse * invB * nx;
              b.vy += impulse * invB * ny;
              if (pass === 0 && Math.abs(velAlongNormal) > 40) {
                events.hits.push({
                  x: a.x + nx * a.radius,
                  y: a.y + ny * a.radius,
                  speed: Math.abs(velAlongNormal),
                });
              }
            }
          }
        }
      }
      for (const b of world.balls) {
        if (!b.pocketed && b.kind !== 'stone') clampToBanks(b, false);
      }
    }

    // 3. Check lily-basin pockets for lotus & gold orbs (with gentle pocket-lip funnel pull)
    for (const b of world.balls) {
      if (b.pocketed || b.kind === 'koi' || b.kind === 'stone') continue;
      for (const p of world.pockets) {
        const pdx = p.x - b.x;
        const pdy = p.y - b.y;
        const d = Math.hypot(pdx, pdy);
        if (d < p.radius + b.radius * 0.38) {
          b.pocketed = true;
          b.vx = 0;
          b.vy = 0;
          world.shotCombo += 1;
          world.orbsPocketed += 1;
          const base = b.kind === 'gold' ? 120 : 50;
          const pts = base * world.shotCombo;
          world.score += pts;
          if (b.kind === 'gold') {
            world.shotsLeft += 1; // Bonus turn for golden lotus!
          }
          events.pocketed.push({ x: p.x, y: p.y, kind: b.kind, points: pts });
          break;
        }
        // Subtle chamfered stone basin funnel when orb lingers slowly on the rim
        if (d > 0.5 && d < p.radius + b.radius * 1.15 && Math.hypot(b.vx, b.vy) < 230) {
          const pull = (1 - d / (p.radius + b.radius * 1.15)) * 220;
          b.vx += (pdx / d) * pull * sdt;
          b.vy += (pdy / d) * pull * sdt;
        }
      }
    }
  }

  // 4. Settle check when all moving balls stop
  if (world.phase === 'moving') {
    let anyMoving = false;
    for (const b of world.balls) {
      if (b.pocketed || b.kind === 'stone') continue;
      if (Math.hypot(b.vx, b.vy) > STOP_SPEED) {
        anyMoving = true;
      } else {
        b.vx = 0;
        b.vy = 0;
      }
    }
    if (!anyMoving) {
      const rem = getRemainingTargets(world);
      if (rem === 0) {
        world.score += world.shotsLeft * 40 + 150;
        events.roundCleared = true;
        advanceKoiRound(world);
      } else if (world.shotsLeft <= 0) {
        world.isGameOver = true;
        events.gameOver = true;
      } else {
        world.phase = 'aiming';
      }
    }
  }

  return events;
}
