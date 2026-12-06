export const GROVE_WIDTH = 520;
export const GROVE_HEIGHT = 460;
export const BRIDGE_Y = 408;
export const BRIDGE_WIDTH = 108;
export const GRAVITY = 445;

export interface JadePearl {
  id: number;
  kind: 'jade' | 'gold' | 'cursed';
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  bounces: number;
}

export interface BambooBasket {
  id: number;
  x: number;
  y: number;
  width: number;
  goldBonus: boolean;
  flash: number;
}

export interface BridgeStepEvents {
  bounced: boolean;
  boostedBounce: boolean;
  scored: number;
  missed: boolean;
  gameOver: boolean;
}

export interface BridgeWorld {
  bridgeX: number;
  bridgeTargetX: number;
  bridgeSag: number;
  bridgeSagVel: number;
  snapTimer: number;
  snapCooldown: number;
  pearls: JadePearl[];
  baskets: BambooBasket[];
  score: number;
  combo: number;
  maxCombo: number;
  lives: number;
  spawnTimer: number;
  nextId: number;
  elapsed: number;
  consecutiveCursed?: number;
  isGameOver: boolean;
}

export function createBridgeWorld(): BridgeWorld {
  return {
    bridgeX: GROVE_WIDTH / 2,
    bridgeTargetX: GROVE_WIDTH / 2,
    bridgeSag: 0,
    bridgeSagVel: 0,
    snapTimer: 0,
    snapCooldown: 0,
    pearls: [
      {
        id: 1,
        kind: 'jade',
        x: GROVE_WIDTH * 0.5,
        y: 86,
        vx: 24,
        vy: 30,
        radius: 13,
        bounces: 0,
      },
    ],
    baskets: [
      { id: 1, x: 112, y: 122, width: 78, goldBonus: false, flash: 0 },
      { id: 2, x: 408, y: 122, width: 78, goldBonus: true, flash: 0 },
    ],
    score: 0,
    combo: 0,
    maxCombo: 0,
    lives: 3,
    spawnTimer: 2.3,
    nextId: 2,
    elapsed: 0,
    consecutiveCursed: 0,
    isGameOver: false,
  };
}

export function triggerBridgeSnap(world: BridgeWorld): boolean {
  if (world.isGameOver || world.snapCooldown > 0) return false;
  world.snapTimer = 0.24;
  world.snapCooldown = 0.55;
  world.bridgeSagVel = -260;
  return true;
}

export function setBridgeTargetX(world: BridgeWorld, x: number): void {
  if (!Number.isFinite(x)) return;
  const half = BRIDGE_WIDTH / 2;
  world.bridgeTargetX = Math.max(half + 10, Math.min(GROVE_WIDTH - half - 10, x));
}

export function stepBridgeWorld(
  world: BridgeWorld,
  rawDt: number,
  moveDir: number,
  rng: () => number = Math.random,
): BridgeStepEvents {
  const dt = Number.isFinite(rawDt) ? Math.min(Math.max(rawDt, 0), 0.033) : 0;
  const ev: BridgeStepEvents = { bounced: false, boostedBounce: false, scored: 0, missed: false, gameOver: false };
  if (world.isGameOver || dt <= 0) return ev;

  world.elapsed += dt;
  if (world.snapTimer > 0) world.snapTimer = Math.max(0, world.snapTimer - dt);
  if (world.snapCooldown > 0) world.snapCooldown = Math.max(0, world.snapCooldown - dt);

  // Move bridge smoothly (keyboard nudges targetX, pointer sets targetX directly)
  const safeMoveDir = Number.isFinite(moveDir) ? Math.max(-1, Math.min(1, moveDir)) : 0;
  if (safeMoveDir !== 0) {
    setBridgeTargetX(world, world.bridgeTargetX + safeMoveDir * 440 * dt);
  }
  world.bridgeX += (world.bridgeTargetX - world.bridgeX) * (1 - Math.exp(-20 * dt));

  // Damped harmonic spring oscillation for elastic bamboo sag (substepped <= 1/120s for stability)
  const k = 220;
  const damping = 12;
  const springSteps = Math.max(1, Math.ceil(dt * 120));
  const springH = dt / springSteps;
  for (let s = 0; s < springSteps; s++) {
    const springAcc = -k * world.bridgeSag - damping * world.bridgeSagVel;
    world.bridgeSagVel += springAcc * springH;
    world.bridgeSag += world.bridgeSagVel * springH;
  }

  // Gently sway baskets horizontally for lively aim targeting
  const sway = Math.sin(world.elapsed * 0.85) * 26;
  world.baskets[0].x = 112 + sway;
  world.baskets[1].x = 408 - sway;
  for (const b of world.baskets) {
    if (b.flash > 0) b.flash = Math.max(0, b.flash - dt);
  }

  // Spawn new pearls & occasional cursed stone hazards from bamboo canopy
  world.spawnTimer -= dt;
  if (world.spawnTimer <= 0 && world.pearls.length < 4) {
    const interval = Math.max(0.95, 1.85 - world.elapsed * 0.018);
    world.spawnTimer = interval;
    const roll = rng();
    const curCursed = world.consecutiveCursed ?? 0;
    let kind: JadePearl['kind'] =
      world.elapsed > 3 && roll < 0.2 ? 'cursed' : roll > 0.78 ? 'gold' : 'jade';
    if (kind === 'cursed' && curCursed >= 2) {
      kind = 'jade';
    }
    world.consecutiveCursed = kind === 'cursed' ? curCursed + 1 : 0;
    world.pearls.push({
      id: world.nextId++,
      kind,
      x: 110 + rng() * (GROVE_WIDTH - 220),
      y: 34,
      vx: (rng() - 0.5) * 95,
      vy: 30,
      radius: kind === 'gold' ? 14 : 13,
      bounces: 0,
    });
  }

  // Step pearls
  const nextPearls: JadePearl[] = [];
  for (const p of world.pearls) {
    if (world.isGameOver) {
      nextPearls.push(p);
      continue;
    }
    const prevX = p.x;
    const prevY = p.y;
    p.x += p.vx * dt;
    p.y += p.vy * dt + 0.5 * GRAVITY * dt * dt;
    p.vy += GRAVITY * dt;

    // Side bamboo wall reflections
    if (p.x - p.radius < 12) {
      p.x = 12 + p.radius;
      if (p.vx < 0) p.vx = Math.abs(p.vx) * 0.9;
    } else if (p.x + p.radius > GROVE_WIDTH - 12) {
      p.x = GROVE_WIDTH - 12 - p.radius;
      if (p.vx > 0) p.vx = -Math.abs(p.vx) * 0.9;
    }
    if (p.y - p.radius < 10) {
      p.y = 10 + p.radius;
      if (p.vy < 0) p.vy = Math.abs(p.vy) * 0.72;
    }

    // Check basket capture (only after pearl has bounced off the bridge at least once)
    let captured = false;
    if (p.bounces > 0) {
      for (const basket of world.baskets) {
        if (
          Math.abs(p.x - basket.x) < basket.width * 0.48 &&
          Math.abs(p.y - basket.y) < 22
        ) {
          captured = true;
          basket.flash = 0.45;
          world.combo += 1;
          world.maxCombo = Math.max(world.maxCombo, world.combo);
          const base = p.kind === 'gold' ? 140 : 70;
          const mult = basket.goldBonus ? 1.5 : 1;
          const gained = Math.round((base + Math.min(80, world.combo * 15)) * mult);
          world.score += gained;
          ev.scored += gained;
          // Swap gold bonus highlight between baskets on every score
          world.baskets[0].goldBonus = !world.baskets[0].goldBonus;
          world.baskets[1].goldBonus = !world.baskets[1].goldBonus;
          break;
        }
      }
    }
    if (captured) continue;

    // Continuous swept elastic bamboo bridge intersection with interpolated horizontal crossing hitX
    const half = BRIDGE_WIDTH / 2;
    const prevBottom = prevY + p.radius;
    const currBottom = p.y + p.radius;
    const sweptHit = prevBottom <= BRIDGE_Y + 8 && currBottom >= BRIDGE_Y - 6;
    const overlapHit = currBottom >= BRIDGE_Y - 6 && p.y - p.radius <= BRIDGE_Y + 18;
    const denom = currBottom - prevBottom;
    const tHit = sweptHit && Math.abs(denom) > 1e-4 ? Math.max(0, Math.min(1, (BRIDGE_Y - prevBottom) / denom)) : 1;
    const hitX = prevX + (p.x - prevX) * tHit;
    if (p.vy > 0 && (sweptHit || overlapHit) && Math.abs(hitX - world.bridgeX) <= half + p.radius * 0.65) {
      if (p.kind === 'cursed') {
        world.lives = Math.max(0, world.lives - 1);
        world.combo = 0;
        world.bridgeSag = 24;
        ev.missed = true;
        if (world.lives <= 0) {
          world.isGameOver = true;
          ev.gameOver = true;
        }
        continue;
      }
      const offsetNorm = Math.max(-1, Math.min(1, (hitX - world.bridgeX) / half));
      const boosted = world.snapTimer > 0;
      const upSpeed = boosted ? 575 : 495;
      p.x = hitX;
      p.y = BRIDGE_Y - p.radius - 2;
      p.vy = -upSpeed;
      p.vx = offsetNorm * 285 + p.vx * 0.25;
      p.bounces += 1;
      world.bridgeSag = Math.min(26, world.bridgeSag + (boosted ? 18 : 13));
      world.bridgeSagVel = boosted ? 160 : 115;
      ev.bounced = true;
      if (boosted) ev.boostedBounce = true;
    }

    // Bottom drop check (cursed stones are meant to be dodged, so dropping them is safe!)
    if (p.y - p.radius > GROVE_HEIGHT + 8) {
      if (p.kind !== 'cursed' && world.elapsed > 0.9) {
        world.lives = Math.max(0, world.lives - 1);
        world.combo = 0;
        ev.missed = true;
        if (world.lives <= 0) {
          world.isGameOver = true;
          ev.gameOver = true;
        }
      }
      continue;
    }

    nextPearls.push(p);
  }

  // Mid-air elastic pearl-to-pearl clinking (jade & gold pearls interact physically)
  for (let i = 0; i < nextPearls.length; i++) {
    const a = nextPearls[i];
    if (a.kind === 'cursed') continue;
    for (let j = i + 1; j < nextPearls.length; j++) {
      const b = nextPearls[j];
      if (b.kind === 'cursed') continue;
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
        const overlap = (minDist - dist) * 0.5;
        a.x -= nx * overlap;
        a.y -= ny * overlap;
        b.x += nx * overlap;
        b.y += ny * overlap;
        const rvx = b.vx - a.vx;
        const rvy = b.vy - a.vy;
        const vn = rvx * nx + rvy * ny;
        if (vn < 0) {
          const jImp = -0.92 * vn;
          a.vx -= jImp * nx;
          a.vy -= jImp * ny;
          b.vx += jImp * nx;
          b.vy += jImp * ny;
        }
      }
    }
  }
  world.pearls = nextPearls;

  // Keep at least one pearl in flight so the player is never waiting
  if (!world.isGameOver && world.pearls.length === 0) {
    world.spawnTimer = Math.min(world.spawnTimer, 0.35);
  }

  return ev;
}
