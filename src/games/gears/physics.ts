export const CLOCK_WIDTH = 520;
export const CLOCK_HEIGHT = 480;
export const GRAVITY = 380;
export const FUNNEL_Y = 438;

export interface BrassGear {
  id: number;
  x: number;
  y: number;
  radius: number;
  teeth: number;
  angle: number;
  dir: 1 | -1; // +1 clockwise, -1 counter-clockwise
  omega: number; // rad/s
  flash: number;
}

export interface ClockMarble {
  id: number;
  kind: 'silver' | 'gold';
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
}

export interface GearsStepEvents {
  gearContact: boolean;
  delivered: number;
  jammed: boolean;
  gameOver: boolean;
}

export interface GearsWorld {
  gears: BrassGear[];
  marbles: ClockMarble[];
  score: number;
  delivered: number;
  combo: number;
  lives: number;
  spawnTimer: number;
  nextId: number;
  elapsed: number;
  isGameOver: boolean;
}

export function createGearsWorld(): GearsWorld {
  return {
    gears: [
      { id: 1, x: 162, y: 146, radius: 52, teeth: 12, angle: 0, dir: -1, omega: 2.3, flash: 0 },
      { id: 2, x: 358, y: 146, radius: 52, teeth: 12, angle: 0.4, dir: 1, omega: 2.3, flash: 0 },
      { id: 3, x: 260, y: 248, radius: 58, teeth: 14, angle: 0.2, dir: 1, omega: 2.1, flash: 0 },
      { id: 4, x: 144, y: 344, radius: 48, teeth: 10, angle: 0.1, dir: -1, omega: 2.4, flash: 0 },
      { id: 5, x: 376, y: 344, radius: 48, teeth: 10, angle: 0.6, dir: 1, omega: 2.4, flash: 0 },
    ],
    marbles: [
      { id: 1, kind: 'silver', x: 168, y: 38, vx: 12, vy: 20, radius: 11 },
    ],
    score: 0,
    delivered: 0,
    combo: 0,
    lives: 3,
    spawnTimer: 2.2,
    nextId: 2,
    elapsed: 0,
    isGameOver: false,
  };
}

export function toggleGearDirection(world: GearsWorld, gearId: number): boolean {
  if (world.isGameOver) return false;
  const g = world.gears.find((item) => item.id === gearId);
  if (!g) return false;
  g.dir = g.dir === 1 ? -1 : 1;
  g.flash = 0.28;
  return true;
}

export function toggleAllGears(world: GearsWorld): boolean {
  if (world.isGameOver) return false;
  for (const g of world.gears) {
    g.dir = g.dir === 1 ? -1 : 1;
    g.flash = 0.28;
  }
  return true;
}

export function findGearAtPoint(world: GearsWorld, x: number, y: number): BrassGear | null {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  for (const g of world.gears) {
    if (Math.hypot(x - g.x, y - g.y) <= g.radius + 14) {
      return g;
    }
  }
  return null;
}

export function stepGearsWorld(
  world: GearsWorld,
  rawDt: number,
  rng: () => number = Math.random,
): GearsStepEvents {
  const dt = Number.isFinite(rawDt) ? Math.min(Math.max(rawDt, 0), 0.033) : 0;
  const ev: GearsStepEvents = { gearContact: false, delivered: 0, jammed: false, gameOver: false };
  if (world.isGameOver || dt <= 0) return ev;

  world.elapsed += dt;

  const TWO_PI = Math.PI * 2;
  for (const g of world.gears) {
    g.angle = (g.angle + g.dir * g.omega * dt) % TWO_PI;
    if (g.flash > 0) g.flash = Math.max(0, g.flash - dt);
  }

  // Spawn marbles from upper left, center (45% danger!), or right clock chutes
  world.spawnTimer -= dt;
  if (world.spawnTimer <= 0 && world.marbles.length < 5) {
    world.spawnTimer = Math.max(0.95, 1.75 - world.elapsed * 0.015);
    const chuteRoll = rng();
    const spawnX = chuteRoll < 0.28 ? 162 : chuteRoll < 0.72 ? 260 : 358;
    const isGold = rng() < 0.25;
    world.marbles.push({
      id: world.nextId++,
      kind: isGold ? 'gold' : 'silver',
      x: spawnX + (rng() - 0.5) * 18,
      y: 24,
      vx: (rng() - 0.5) * 28,
      vy: 25,
      radius: isGold ? 12 : 11,
    });
  }

  const substeps = Math.max(1, Math.ceil(dt / (1 / 180)));
  const sdt = dt / substeps;
  const drag = Math.exp(-0.25 * sdt);
  const driveK = 1 - Math.exp(-22 * sdt);

  for (let s = 0; s < substeps; s++) {
    for (const m of world.marbles) {
      m.vy += GRAVITY * sdt;
      m.vx *= drag;
      m.x += m.vx * sdt;
      m.y += m.vy * sdt;

      // Outer clock housing walls
      if (m.x - m.radius < 14) {
        m.x = 14 + m.radius;
        if (m.vx < 0) m.vx = Math.abs(m.vx) * 0.72;
      } else if (m.x + m.radius > CLOCK_WIDTH - 14) {
        m.x = CLOCK_WIDTH - 14 - m.radius;
        if (m.vx > 0) m.vx = -Math.abs(m.vx) * 0.72;
      }

      // Rotating gear collisions (orthonormal normal restitution + exponential tangential tooth drive)
      for (const g of world.gears) {
        const dx = m.x - g.x;
        const dy = m.y - g.y;
        const dist = Math.hypot(dx, dy);
        const minDist = g.radius + m.radius + 4; // +4 accounts for gear teeth rim
        if (dist < minDist) {
          let nx: number;
          let ny: number;
          if (dist > 1e-5) {
            nx = dx / dist;
            ny = dy / dist;
          } else {
            nx = 0;
            ny = -1;
          }
          m.x = g.x + nx * minDist;
          m.y = g.y + ny * minDist;

          // Tangent vector in screen coords (y-down): clockwise (+1) tangent at (nx, ny) is (-ny, nx)
          const tx = -ny * g.dir;
          const ty = nx * g.dir;
          const surfaceSpeed = g.omega * g.radius * 1.35;

          const vn = m.vx * nx + m.vy * ny;
          const vt = m.vx * tx + m.vy * ty;
          const isBounceImpact = vn < -18;
          const newVn = isBounceImpact ? -0.48 * vn : Math.max(0, vn);
          // Discrete bounce engages cog teeth once impulsively; sustained riding accelerates exponentially with sdt
          const blend = isBounceImpact ? 0.65 : driveK;
          const newVt = vt + (surfaceSpeed - vt) * blend;
          m.vx = newVn * nx + newVt * tx;
          m.vy = newVn * ny + newVt * ty;
          ev.gearContact = true;
        }
      }
    }

    // Elastic 2D marble-to-marble collisions (gold marbles carry more momentum than silver)
    for (let i = 0; i < world.marbles.length; i++) {
      const a = world.marbles[i];
      for (let j = i + 1; j < world.marbles.length; j++) {
        const b = world.marbles[j];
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
          const invA = a.kind === 'gold' ? 1 / 1.45 : 1;
          const invB = b.kind === 'gold' ? 1 / 1.45 : 1;
          const invSum = invA + invB;

          a.x -= nx * overlap * (invA / invSum);
          a.y -= ny * overlap * (invA / invSum);
          b.x += nx * overlap * (invB / invSum);
          b.y += ny * overlap * (invB / invSum);

          const rvx = b.vx - a.vx;
          const rvy = b.vy - a.vy;
          const velAlongNormal = rvx * nx + rvy * ny;
          if (velAlongNormal < 0) {
            const restitution = 0.86;
            const impulse = (-(1 + restitution) * velAlongNormal) / invSum;
            a.vx -= impulse * invA * nx;
            a.vy -= impulse * invA * ny;
            b.vx += impulse * invB * nx;
            b.vy += impulse * invB * ny;
          }
        }
      }
    }

    // Re-clamp outer walls after marble-marble separation
    for (const m of world.marbles) {
      if (m.x - m.radius < 14) {
        m.x = 14 + m.radius;
        if (m.vx < 0) m.vx = Math.abs(m.vx) * 0.72;
      } else if (m.x + m.radius > CLOCK_WIDTH - 14) {
        m.x = CLOCK_WIDTH - 14 - m.radius;
        if (m.vx > 0) m.vx = -Math.abs(m.vx) * 0.72;
      }
    }
  }

  // Bottom chute evaluation:
  // Left chime funnel: x < 176
  // Center red jam trap: 176 <= x <= 344
  // Right chime funnel: x > 344
  const remaining: ClockMarble[] = [];
  for (const m of world.marbles) {
    if (world.isGameOver) {
      remaining.push(m);
      continue;
    }
    if (m.y >= FUNNEL_Y) {
      const inJamTrap = m.x >= 176 && m.x <= 344;
      if (inJamTrap) {
        if (world.elapsed > 0.8) {
          world.lives = Math.max(0, world.lives - 1);
          world.combo = 0;
          ev.jammed = true;
          if (world.lives <= 0) {
            world.isGameOver = true;
            ev.gameOver = true;
          }
        }
      } else {
        world.delivered += 1;
        world.combo += 1;
        const pts = (m.kind === 'gold' ? 140 : 75) + Math.min(80, world.combo * 12);
        world.score += pts;
        ev.delivered += 1;
      }
      continue;
    }

    remaining.push(m);
  }
  world.marbles = remaining;

  return ev;
}
