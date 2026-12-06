export const NIGHT_WIDTH = 560;
export const NIGHT_HEIGHT = 440;
export const CANNON_X = NIGHT_WIDTH / 2;
export const CANNON_Y = 408;

const POD_COLORS = ['#FF6B6B', '#FFD166', '#4ECDC4', '#C78BFF', '#FF9F43'];

export interface SparkPod {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  ignited: boolean;
}

export const SHELL_GRAVITY = 320;

export interface MortarShell {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetX: number;
  targetY: number;
  flightTimer: number;
  grand: boolean;
  trail: Array<{ x: number; y: number }>;
}

export interface ShockwaveBurst {
  id: number;
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface FireworkSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface FireworksEvents {
  bursts: number;
  waveCleared: boolean;
  gameOver: boolean;
}

export interface FireworksWorld {
  wave: number;
  score: number;
  shellsLeft: number;
  grandCharges: number;
  grandSelected: boolean;
  quota: number;
  ignitedInWave: number;
  currentChain: number;
  maxChain: number;
  pods: SparkPod[];
  shells: MortarShell[];
  bursts: ShockwaveBurst[];
  sparks: FireworkSpark[];
  nextId: number;
  settleTimer: number;
  isGameOver: boolean;
}

function createWavePods(wave: number, rng: () => number): SparkPod[] {
  const count = Math.min(26, 11 + wave * 3);
  const pods: SparkPod[] = [];
  for (let i = 0; i < count; i++) {
    const angle = rng() * Math.PI * 2;
    const speed = 28 + rng() * (26 + wave * 4);
    pods.push({
      id: i + 1,
      x: 56 + rng() * (NIGHT_WIDTH - 112),
      y: 54 + rng() * 255,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: 11,
      color: POD_COLORS[i % POD_COLORS.length],
      ignited: false,
    });
  }
  return pods;
}

function getWaveQuota(wave: number, podCount: number): number {
  return Math.min(podCount - 1, Math.max(7, Math.round(podCount * (0.58 + Math.min(0.24, (wave - 1) * 0.06)))));
}

export function createFireworksWorld(
  wave = 1,
  score = 0,
  maxChain = 0,
  rng: () => number = Math.random,
): FireworksWorld {
  const pods = createWavePods(wave, rng);
  return {
    wave,
    score,
    shellsLeft: 2 + (wave >= 3 ? 1 : 0),
    grandCharges: 1,
    grandSelected: false,
    quota: getWaveQuota(wave, pods.length),
    ignitedInWave: 0,
    currentChain: 0,
    maxChain,
    pods,
    shells: [],
    bursts: [],
    sparks: [],
    nextId: pods.length + 10,
    settleTimer: 0,
    isGameOver: false,
  };
}

export function toggleGrandShell(world: FireworksWorld): boolean {
  if (world.isGameOver) return false;
  if (!world.grandSelected && world.grandCharges <= 0) return false;
  world.grandSelected = !world.grandSelected;
  return true;
}

export function launchMortarShell(world: FireworksWorld, targetX: number, targetY: number): boolean {
  if (world.isGameOver || world.shellsLeft <= 0) return false;
  const tx = Math.max(36, Math.min(NIGHT_WIDTH - 36, targetX));
  const ty = Math.max(44, Math.min(340, targetY));
  const dx = tx - CANNON_X;
  const dy = ty - CANNON_Y;
  const dist = Math.max(40, Math.hypot(dx, dy));
  // Solve exact parabolic ballistic arc from mortar cannon to clicked target apex
  const flightTime = Math.max(0.28, Math.min(0.78, dist / 540));
  const vx = dx / flightTime;
  const vy = (dy - 0.5 * SHELL_GRAVITY * flightTime * flightTime) / flightTime;
  const grand = world.grandSelected && world.grandCharges > 0;
  if (grand) {
    world.grandCharges -= 1;
    world.grandSelected = false;
  }
  world.shellsLeft -= 1;
  world.settleTimer = 0;
  world.shells.push({
    id: world.nextId++,
    x: CANNON_X,
    y: CANNON_Y,
    vx,
    vy,
    targetX: tx,
    targetY: ty,
    flightTimer: flightTime,
    grand,
    trail: [{ x: CANNON_X, y: CANNON_Y }],
  });
  return true;
}

function spawnBurst(
  world: FireworksWorld,
  x: number,
  y: number,
  color: string,
  maxRadius: number,
  sparkCount: number,
): void {
  world.bursts.push({
    id: world.nextId++,
    x,
    y,
    radius: 10,
    maxRadius,
    color,
    life: 0.72,
    maxLife: 0.72,
  });
  for (let i = 0; i < sparkCount; i++) {
    const a = (Math.PI * 2 * i) / sparkCount;
    const sp = 55 + ((i * 29) % 105);
    world.sparks.push({
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      color,
      life: 0.65 + (i % 3) * 0.14,
      maxLife: 0.95,
    });
  }
}

export function stepFireworksWorld(
  world: FireworksWorld,
  rawDt: number,
  rng: () => number = Math.random,
): FireworksEvents {
  const dt = Math.min(Math.max(rawDt, 0), 0.033);
  const ev: FireworksEvents = { bursts: 0, waveCleared: false, gameOver: false };
  if (world.isGameOver) return ev;

  // Drift floating spark pods gently within sky bounds
  for (const pod of world.pods) {
    if (pod.ignited) continue;
    pod.x += pod.vx * dt;
    pod.y += pod.vy * dt;
    if (pod.x < 34 || pod.x > NIGHT_WIDTH - 34) {
      pod.vx *= -1;
      pod.x = Math.max(34, Math.min(NIGHT_WIDTH - 34, pod.x));
    }
    if (pod.y < 40 || pod.y > 332) {
      pod.vy *= -1;
      pod.y = Math.max(40, Math.min(332, pod.y));
    }
  }

  // Advance parabolic ballistic mortar shells and detonate at apex
  const activeShells: MortarShell[] = [];
  for (const s of world.shells) {
    s.vy += SHELL_GRAVITY * dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.flightTimer -= dt;
    s.trail.push({ x: s.x, y: s.y });
    if (s.trail.length > 14) s.trail.shift();

    const remainingDist = Math.hypot(s.targetX - s.x, s.targetY - s.y);
    if (s.flightTimer <= 0 || remainingDist <= 14) {
      const r = s.grand ? 108 : 74;
      spawnBurst(world, s.targetX, s.targetY, s.grand ? '#FFD166' : '#FF9F43', r, s.grand ? 24 : 16);
      ev.bursts += 1;
      continue;
    }
    activeShells.push(s);
  }
  world.shells = activeShells;

  // Expand shockwave bursts, trigger chain reaction ignitions & radial air-blast nudge
  const activeBursts: ShockwaveBurst[] = [];
  for (const b of world.bursts) {
    b.life -= dt;
    if (b.life <= 0) continue;
    const prog = 1 - b.life / b.maxLife;
    b.radius = b.maxRadius * Math.min(1, prog * 1.45);

    for (const pod of world.pods) {
      if (pod.ignited) continue;
      const pdx = pod.x - b.x;
      const pdy = pod.y - b.y;
      const d = Math.hypot(pdx, pdy);
      if (d <= b.radius + pod.radius) {
        pod.ignited = true;
        world.ignitedInWave += 1;
        world.currentChain += 1;
        world.maxChain = Math.max(world.maxChain, world.currentChain);
        world.score += 45 + world.currentChain * 25;
        spawnBurst(world, pod.x, pod.y, pod.color, 68, 14);
        ev.bursts += 1;
      } else if (d > 1 && d < b.radius * 1.85) {
        // Gentle radial pressure wave pushes near-miss floating pods organically
        const push = (1 - d / (b.radius * 1.85)) * 68 * dt;
        pod.vx += (pdx / d) * push;
        pod.vy += (pdy / d) * push;
        const sp = Math.hypot(pod.vx, pod.vy);
        if (sp > 115) {
          pod.vx = (pod.vx / sp) * 115;
          pod.vy = (pod.vy / sp) * 115;
        }
      }
    }
    activeBursts.push(b);
  }
  world.bursts = activeBursts;

  // Update visual firework sparks
  world.sparks = world.sparks.filter((sp) => {
    sp.life -= dt;
    if (sp.life <= 0) return false;
    sp.vy += 125 * dt;
    sp.vx *= Math.exp(-1.5 * dt);
    sp.x += sp.vx * dt;
    sp.y += sp.vy * dt;
    return true;
  });

  // Reset active chain counter when sky is calm
  if (world.shells.length === 0 && world.bursts.length === 0) {
    world.currentChain = 0;

    // Early wave advance if all pods are ignited OR wave complete once shells spent
    const allPodsIgnited = world.pods.every((p) => p.ignited);
    if (allPodsIgnited || world.shellsLeft <= 0) {
      world.settleTimer += dt;
      if (world.settleTimer >= 0.45) {
        if (world.ignitedInWave >= world.quota) {
          const waveBonus = 200 + world.shellsLeft * 90 + (allPodsIgnited ? 180 : 0);
          const next = createFireworksWorld(world.wave + 1, world.score + waveBonus, world.maxChain, rng);
          Object.assign(world, next);
          ev.waveCleared = true;
        } else {
          world.isGameOver = true;
          ev.gameOver = true;
        }
      }
    }
  } else {
    world.settleTimer = 0;
  }

  return ev;
}
