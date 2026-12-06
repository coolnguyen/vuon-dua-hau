export const SKY_WIDTH = 560;
export const SKY_HEIGHT = 440;
export const KITE_X = 126;
export const GROUND_Y = 398;
export const CEILING_Y = 26;
export const GRAVITY = 490;
export const LIFT_ACCEL = 1120;
export const MAX_DT = 0.05;

export interface SkyItem {
  id: number;
  kind: 'bell' | 'cloud' | 'thermal';
  x: number;
  y: number;
  radius: number;
  width?: number;
  collected?: boolean;
  hit?: boolean;
}

export interface KiteStepEvents {
  bellCollected: boolean;
  cloudHit: boolean;
  gameOver: boolean;
}

export interface KiteWorld {
  kiteY: number;
  kiteVy: number;
  kiteAngle: number;
  tailPoints: Array<{ x: number; y: number }>;
  scrollSpeed: number;
  distance: number;
  lastDistScore?: number;
  score: number;
  combo: number;
  lives: number;
  invulnTimer: number;
  gustCharges: number;
  items: SkyItem[];
  nextId: number;
  spawnTimer: number;
  graceTimer: number; // opening safe glide seconds
  isGameOver: boolean;
}

export function createKiteWorld(): KiteWorld {
  const startY = SKY_HEIGHT * 0.44;
  return {
    kiteY: startY,
    kiteVy: -35,
    kiteAngle: -0.08,
    tailPoints: Array.from({ length: 12 }, (_, i) => ({ x: KITE_X - i * 8, y: startY + i * 2 })),
    scrollSpeed: 185,
    distance: 0,
    lastDistScore: 0,
    score: 0,
    combo: 0,
    lives: 3,
    invulnTimer: 0,
    gustCharges: 1,
    items: [
      { id: 1, kind: 'bell', x: 320, y: 175, radius: 15 },
      { id: 2, kind: 'cloud', x: 430, y: 210, radius: 28 },
      { id: 3, kind: 'thermal', x: 510, y: GROUND_Y, radius: 34, width: 68 },
    ],
    nextId: 4,
    spawnTimer: 0.65,
    graceTimer: 0.9,
    isGameOver: false,
  };
}

export function triggerUpdraftGust(world: KiteWorld): boolean {
  if (world.isGameOver || world.gustCharges <= 0) return false;
  world.gustCharges -= 1;
  world.kiteVy = -265;
  world.invulnTimer = Math.max(world.invulnTimer, 0.7);
  return true;
}

export function stepKiteWorld(
  world: KiteWorld,
  rawDt: number,
  pullingLift: boolean,
  rng: () => number = Math.random,
): KiteStepEvents {
  const dt = Number.isFinite(rawDt) ? Math.min(Math.max(rawDt, 0), MAX_DT) : 0;
  const ev: KiteStepEvents = { bellCollected: false, cloudHit: false, gameOver: false };
  if (world.isGameOver || dt <= 0) return ev;

  if (world.invulnTimer > 0) world.invulnTimer = Math.max(0, world.invulnTimer - dt);
  if (world.graceTimer > 0) world.graceTimer = Math.max(0, world.graceTimer - dt);

  // Smooth speed progression & additive distance scoring (preserves bell bonuses cleanly!)
  world.scrollSpeed = Math.min(340, 185 + world.distance * 0.045);
  const prevDistScore = world.lastDistScore ?? Math.floor(world.distance * 2);
  world.distance += world.scrollSpeed * dt * 0.14;
  const nextDistScore = Math.floor(world.distance * 2);
  if (nextDistScore > prevDistScore) {
    world.score += nextDistScore - prevDistScore;
  }
  world.lastDistScore = nextDistScore;

  // Check thermal updraft column force
  let inThermal = false;
  for (const it of world.items) {
    if (it.kind === 'thermal' && Math.abs(it.x - KITE_X) < (it.width ?? 64) * 0.52) {
      inThermal = true;
      break;
    }
  }

  // Aerodynamic vertical integration
  let ay = GRAVITY;
  if (pullingLift) ay -= LIFT_ACCEL;
  if (inThermal) ay -= 620;
  // Gentle opening buoyant cushion so game survives opening seconds cleanly without input
  if (world.graceTimer > 0 && world.kiteY > SKY_HEIGHT * 0.56) {
    ay -= 640;
  }

  world.kiteVy += ay * dt;
  world.kiteVy *= Math.exp(-1.15 * dt);
  world.kiteVy = Math.max(-340, Math.min(360, world.kiteVy));
  world.kiteY += world.kiteVy * dt;

  // Ceiling & ground gentle elastic bounds
  if (world.kiteY < CEILING_Y) {
    world.kiteY = CEILING_Y;
    world.kiteVy = Math.max(0, world.kiteVy * -0.2);
  } else if (world.kiteY > GROUND_Y - 16) {
    world.kiteY = GROUND_Y - 16;
    if (world.graceTimer <= 0 && world.invulnTimer <= 0) {
      world.lives = Math.max(0, world.lives - 1);
      world.invulnTimer = 1.4;
      world.combo = 0;
      world.kiteVy = -210;
      ev.cloudHit = true;
      if (world.lives <= 0) {
        world.isGameOver = true;
        ev.gameOver = true;
      }
    } else {
      world.kiteVy = -140;
    }
  }

  world.kiteAngle = Math.atan2(world.kiteVy, world.scrollSpeed) * 0.72;

  // Update flowing kite ribbon tail (frame-rate independent exponential smoothing)
  const tailK = 1 - Math.exp(-14 * dt);
  world.tailPoints[0] = { x: KITE_X - 10, y: world.kiteY };
  for (let i = 1; i < world.tailPoints.length; i++) {
    const prev = world.tailPoints[i - 1];
    const cur = world.tailPoints[i];
    cur.x = prev.x - 9;
    cur.y += (prev.y + Math.sin(world.distance * 0.25 + i * 0.65) * 4 - cur.y) * tailK;
  }

  if (world.isGameOver) return ev;

  // Scroll & spawn sky items
  world.spawnTimer -= dt;
  if (world.spawnTimer <= 0) {
    world.spawnTimer = Math.max(0.48, 0.92 - world.distance * 0.0007);
    const roll = rng();
    if (roll < 0.36) {
      // Wind bell arc
      const baseY = 72 + rng() * 230;
      world.items.push({ id: world.nextId++, kind: 'bell', x: SKY_WIDTH + 30, y: baseY, radius: 15 });
      if (rng() < 0.55) {
        world.items.push({
          id: world.nextId++,
          kind: 'bell',
          x: SKY_WIDTH + 92,
          y: Math.max(60, Math.min(315, baseY + (rng() - 0.5) * 70)),
          radius: 15,
        });
      }
    } else if (roll < 0.85 && world.graceTimer <= 0) {
      // Storm cloud hazard
      world.items.push({
        id: world.nextId++,
        kind: 'cloud',
        x: SKY_WIDTH + 48,
        y: 66 + rng() * 255,
        radius: 26 + rng() * 8,
      });
    } else {
      // Warm thermal updraft column
      world.items.push({
        id: world.nextId++,
        kind: 'thermal',
        x: SKY_WIDTH + 50,
        y: GROUND_Y,
        radius: 34,
        width: 72,
      });
    }
  }

  // Move & collide items
  const remaining: SkyItem[] = [];
  for (const it of world.items) {
    it.x -= world.scrollSpeed * dt;
    if (it.x < -90) continue;

    if (!world.isGameOver) {
      if (it.kind === 'bell' && !it.collected) {
        if (Math.hypot(it.x - KITE_X, it.y - world.kiteY) < it.radius + 18) {
          it.collected = true;
          world.combo += 1;
          world.score += 35 + Math.min(60, world.combo * 10);
          if (world.combo % 6 === 0 && world.gustCharges < 3) {
            world.gustCharges += 1;
          }
          ev.bellCollected = true;
          continue;
        }
      } else if (it.kind === 'cloud' && !it.hit && world.graceTimer <= 0 && world.invulnTimer <= 0) {
        if (Math.hypot(it.x - KITE_X, it.y - world.kiteY) < it.radius + 12) {
          it.hit = true;
          world.lives = Math.max(0, world.lives - 1);
          world.combo = 0;
          world.invulnTimer = 1.4;
          world.kiteVy = 110;
          ev.cloudHit = true;
          if (world.lives <= 0) {
            world.isGameOver = true;
            ev.gameOver = true;
          }
        }
      }
    }
    remaining.push(it);
  }
  world.items = remaining;

  return ev;
}
