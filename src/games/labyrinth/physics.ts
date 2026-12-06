export const BOARD_SIZE = 480;
export const BORDER = 22;
export const BALL_RADIUS = 12;
export const TILT_GRAVITY = 520;

export interface WallRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PitHazard {
  x: number;
  y: number;
  r: number;
}

export interface AmberGem {
  id: number;
  x: number;
  y: number;
  collected: boolean;
}

export interface LabyrinthStageDef {
  start: { x: number; y: number };
  goal: { x: number; y: number; r: number };
  walls: WallRect[];
  pits: PitHazard[];
  gems: Array<{ x: number; y: number }>;
}

export interface LabyrinthEvents {
  wallHitSpeed: number;
  gemCollected: boolean;
  pitFall: boolean;
  stageCleared: boolean;
  gameOver: boolean;
}

export interface LabyrinthWorld {
  stage: number;
  score: number;
  lives: number;
  ballX: number;
  ballY: number;
  ballVx: number;
  ballVy: number;
  tiltX: number;
  tiltY: number;
  start: { x: number; y: number };
  goal: { x: number; y: number; r: number };
  walls: WallRect[];
  pits: PitHazard[];
  gems: AmberGem[];
  stageElapsed: number;
  isGameOver: boolean;
}

const STAGES: LabyrinthStageDef[] = [
  {
    // Stage 1: Clean S-corridor warm-up
    start: { x: 64, y: 64 },
    goal: { x: 416, y: 416, r: 19 },
    walls: [
      { x: 22, y: 136, w: 320, h: 16 },
      { x: 138, y: 248, w: 320, h: 16 },
      { x: 22, y: 356, w: 310, h: 16 },
    ],
    pits: [
      { x: 240, y: 92, r: 16 },
      { x: 295, y: 196, r: 16 },
      { x: 175, y: 310, r: 16 },
    ],
    gems: [
      { x: 396, y: 80 },
      { x: 84, y: 198 },
      { x: 400, y: 306 },
    ],
  },
  {
    // Stage 2: Twin chambers with diagonal pit guards
    start: { x: 66, y: 414 },
    goal: { x: 414, y: 68, r: 19 },
    walls: [
      { x: 128, y: 118, w: 16, h: 340 },
      { x: 242, y: 22, w: 16, h: 324 },
      { x: 352, y: 124, w: 16, h: 334 },
    ],
    pits: [
      { x: 76, y: 235, r: 16 },
      { x: 192, y: 180, r: 16 },
      { x: 298, y: 270, r: 16 },
      { x: 412, y: 224, r: 16 },
    ],
    gems: [
      { x: 76, y: 84 },
      { x: 192, y: 400 },
      { x: 302, y: 84 },
    ],
  },
  {
    // Stage 3: Spiral sanctuary
    start: { x: 64, y: 64 },
    goal: { x: 240, y: 240, r: 19 },
    walls: [
      { x: 22, y: 116, w: 350, h: 16 },
      { x: 356, y: 116, w: 16, h: 256 },
      { x: 110, y: 356, w: 262, h: 16 },
      { x: 110, y: 196, w: 16, h: 176 },
      { x: 110, y: 196, w: 168, h: 16 },
      { x: 262, y: 196, w: 16, h: 98 },
    ],
    pits: [
      { x: 220, y: 74, r: 16 },
      { x: 416, y: 245, r: 16 },
      { x: 236, y: 416, r: 16 },
      { x: 68, y: 280, r: 16 },
    ],
    gems: [
      { x: 416, y: 74 },
      { x: 416, y: 416 },
      { x: 68, y: 416 },
    ],
  },
  {
    // Stage 4: Zig-zag brass bridge
    start: { x: 414, y: 66 },
    goal: { x: 68, y: 414, r: 19 },
    walls: [
      { x: 118, y: 120, w: 340, h: 16 },
      { x: 22, y: 226, w: 210, h: 16 },
      { x: 294, y: 226, w: 164, h: 16 },
      { x: 122, y: 334, w: 336, h: 16 },
    ],
    pits: [
      { x: 256, y: 74, r: 16 },
      { x: 170, y: 182, r: 16 },
      { x: 338, y: 182, r: 16 },
      { x: 264, y: 288, r: 16 },
      { x: 220, y: 406, r: 16 },
    ],
    gems: [
      { x: 68, y: 74 },
      { x: 412, y: 286 },
      { x: 396, y: 406 },
    ],
  },
  {
    // Stage 5: Grand walnut vault
    start: { x: 66, y: 240 },
    goal: { x: 416, y: 240, r: 19 },
    walls: [
      { x: 132, y: 22, w: 16, h: 162 },
      { x: 132, y: 296, w: 16, h: 162 },
      { x: 236, y: 108, w: 16, h: 264 },
      { x: 338, y: 22, w: 16, h: 162 },
      { x: 338, y: 296, w: 16, h: 162 },
    ],
    pits: [
      { x: 190, y: 170, r: 16 },
      { x: 190, y: 310, r: 16 },
      { x: 292, y: 170, r: 16 },
      { x: 292, y: 310, r: 16 },
      { x: 414, y: 120, r: 16 },
    ],
    gems: [
      { x: 190, y: 68 },
      { x: 292, y: 412 },
      { x: 414, y: 374 },
    ],
  },
];

function getStageDef(stage: number): LabyrinthStageDef {
  const safeStage = Number.isFinite(stage) ? Math.max(1, Math.floor(stage)) : 1;
  return STAGES[(((safeStage - 1) % STAGES.length) + STAGES.length) % STAGES.length];
}

export function createLabyrinthWorld(stage = 1, score = 0, lives = 3): LabyrinthWorld {
  const safeStage = Number.isFinite(stage) ? Math.max(1, Math.floor(stage)) : 1;
  const safeScore = Number.isFinite(score) ? Math.max(0, Math.floor(score)) : 0;
  const safeLives = Number.isFinite(lives) ? Math.max(0, Math.floor(lives)) : 3;
  const def = getStageDef(safeStage);
  return {
    stage: safeStage,
    score: safeScore,
    lives: safeLives,
    ballX: def.start.x,
    ballY: def.start.y,
    ballVx: 0,
    ballVy: 0,
    tiltX: 0,
    tiltY: 0,
    start: { ...def.start },
    goal: { ...def.goal },
    walls: def.walls.map((w) => ({ ...w })),
    pits: def.pits.map((p) => ({ ...p })),
    gems: def.gems.map((g, idx) => ({ id: idx + 1, x: g.x, y: g.y, collected: false })),
    stageElapsed: 0,
    isGameOver: false,
  };
}

export function stepLabyrinthWorld(
  world: LabyrinthWorld,
  rawDt: number,
  targetTiltX: number,
  targetTiltY: number,
): LabyrinthEvents {
  const dt = Number.isFinite(rawDt) ? Math.min(Math.max(rawDt, 0), 0.033) : 0;
  const ev: LabyrinthEvents = { wallHitSpeed: 0, gemCollected: false, pitFall: false, stageCleared: false, gameOver: false };
  if (world.isGameOver || dt <= 0) return ev;

  world.stageElapsed += dt;

  // Smooth tilt response normalized to the unit disk (eliminates +41.4% diagonal gravity)
  let tx = Number.isFinite(targetTiltX) ? Math.max(-1, Math.min(1, targetTiltX)) : 0;
  let ty = Number.isFinite(targetTiltY) ? Math.max(-1, Math.min(1, targetTiltY)) : 0;
  const tiltMag = Math.hypot(tx, ty);
  if (tiltMag > 1) {
    tx /= tiltMag;
    ty /= tiltMag;
  }
  const tiltLerp = 1 - Math.exp(-14 * dt);
  world.tiltX += (tx - world.tiltX) * tiltLerp;
  world.tiltY += (ty - world.tiltY) * tiltLerp;

  const substeps = Math.max(4, Math.ceil(dt * 240));
  const sdt = dt / substeps;
  const drag = Math.exp(-1.9 * sdt);
  const maxSpeed = 340;
  const minPos = BORDER + BALL_RADIUS;
  const maxPos = BOARD_SIZE - BORDER - BALL_RADIUS;

  for (let s = 0; s < substeps; s++) {
    // Symplectic Euler velocity update
    world.ballVx += world.tiltX * TILT_GRAVITY * sdt;
    world.ballVy += world.tiltY * TILT_GRAVITY * sdt;
    world.ballVx *= drag;
    world.ballVy *= drag;

    // Chamfer lip pull near pit rims
    for (const pit of world.pits) {
      const pdx = pit.x - world.ballX;
      const pdy = pit.y - world.ballY;
      const pdist = Math.hypot(pdx, pdy);
      if (pdist < pit.r + 8 && pdist > 0.5) {
        const pull = (1 - pdist / (pit.r + 8)) * 320;
        world.ballVx += (pdx / pdist) * pull * sdt;
        world.ballVy += (pdy / pdist) * pull * sdt;
      }
    }

    const sp = Math.hypot(world.ballVx, world.ballVy);
    if (sp > maxSpeed) {
      world.ballVx = (world.ballVx / sp) * maxSpeed;
      world.ballVy = (world.ballVy / sp) * maxSpeed;
    }

    world.ballX += world.ballVx * sdt;
    world.ballY += world.ballVy * sdt;

    // 2-iteration position & velocity projection against walls and borders (prevents corner snag/tunneling)
    for (let iter = 0; iter < 2; iter++) {
      if (world.ballX < minPos) {
        world.ballX = minPos;
        if (world.ballVx < 0) {
          const impact = -world.ballVx;
          if (impact > 20) {
            ev.wallHitSpeed = Math.max(ev.wallHitSpeed, impact);
            world.ballVx = impact * 0.38;
          } else {
            world.ballVx = 0;
          }
        }
      } else if (world.ballX > maxPos) {
        world.ballX = maxPos;
        if (world.ballVx > 0) {
          const impact = world.ballVx;
          if (impact > 20) {
            ev.wallHitSpeed = Math.max(ev.wallHitSpeed, impact);
            world.ballVx = -impact * 0.38;
          } else {
            world.ballVx = 0;
          }
        }
      }
      if (world.ballY < minPos) {
        world.ballY = minPos;
        if (world.ballVy < 0) {
          const impact = -world.ballVy;
          if (impact > 20) {
            ev.wallHitSpeed = Math.max(ev.wallHitSpeed, impact);
            world.ballVy = impact * 0.38;
          } else {
            world.ballVy = 0;
          }
        }
      } else if (world.ballY > maxPos) {
        world.ballY = maxPos;
        if (world.ballVy > 0) {
          const impact = world.ballVy;
          if (impact > 20) {
            ev.wallHitSpeed = Math.max(ev.wallHitSpeed, impact);
            world.ballVy = -impact * 0.38;
          } else {
            world.ballVy = 0;
          }
        }
      }

      for (const w of world.walls) {
        const cx = Math.max(w.x, Math.min(world.ballX, w.x + w.w));
        const cy = Math.max(w.y, Math.min(world.ballY, w.y + w.h));
        const dx = world.ballX - cx;
        const dy = world.ballY - cy;
        const dist = Math.hypot(dx, dy);

        if (dist < BALL_RADIUS) {
          let nx = 0;
          let ny = 0;
          let pen = 0;
          if (dist > 0.0001) {
            nx = dx / dist;
            ny = dy / dist;
            pen = BALL_RADIUS - dist;
          } else {
            // Ball center embedded inside AABB: eject along shallowest axis
            const toLeft = world.ballX - w.x;
            const toRight = w.x + w.w - world.ballX;
            const toTop = world.ballY - w.y;
            const toBottom = w.y + w.h - world.ballY;
            const minEdge = Math.min(toLeft, toRight, toTop, toBottom);
            if (minEdge === toLeft) {
              nx = -1;
              pen = toLeft + BALL_RADIUS;
            } else if (minEdge === toRight) {
              nx = 1;
              pen = toRight + BALL_RADIUS;
            } else if (minEdge === toTop) {
              ny = -1;
              pen = toTop + BALL_RADIUS;
            } else {
              ny = 1;
              pen = toBottom + BALL_RADIUS;
            }
          }

          world.ballX += nx * pen;
          world.ballY += ny * pen;
          const vn = world.ballVx * nx + world.ballVy * ny;
          if (vn < 0) {
            const impact = -vn;
            if (impact > 20) {
              ev.wallHitSpeed = Math.max(ev.wallHitSpeed, impact);
              world.ballVx -= 1.38 * vn * nx;
              world.ballVy -= 1.38 * vn * ny;
            } else {
              world.ballVx -= vn * nx;
              world.ballVy -= vn * ny;
            }
          }
        }
      }
    }

    // Amber gem collection per substep
    for (const g of world.gems) {
      if (!g.collected && Math.hypot(world.ballX - g.x, world.ballY - g.y) < BALL_RADIUS + 11) {
        g.collected = true;
        world.score += 100;
        ev.gemCollected = true;
      }
    }

    // Goal socket check per substep (checked BEFORE pit & 28s timeout so buzzer-beater / grazing finishes win!)
    if (Math.hypot(world.ballX - world.goal.x, world.ballY - world.goal.y) < world.goal.r - 1) {
      const timeBonus = Math.max(40, Math.round(240 - world.stageElapsed * 8));
      world.score += 220 + timeBonus;
      const nextStage = world.stage + 1;
      const next = createLabyrinthWorld(nextStage, world.score, Math.min(3, world.lives));
      Object.assign(world, next);
      ev.stageCleared = true;
      return ev;
    }

    // Pit fall check per substep
    for (const pit of world.pits) {
      if (Math.hypot(pit.x - world.ballX, pit.y - world.ballY) < pit.r - 1) {
        world.lives = Math.max(0, world.lives - 1);
        ev.pitFall = true;
        if (world.lives <= 0) {
          world.isGameOver = true;
          ev.gameOver = true;
        } else {
          world.ballX = world.start.x;
          world.ballY = world.start.y;
          world.ballVx = 0;
          world.ballVy = 0;
          world.stageElapsed = 0;
        }
        return ev;
      }
    }
  }

  // Stage time limit pressure (28 seconds per maze)
  if (world.stageElapsed >= 28) {
    world.lives = Math.max(0, world.lives - 1);
    ev.pitFall = true;
    if (world.lives <= 0) {
      world.isGameOver = true;
      ev.gameOver = true;
    } else {
      world.ballX = world.start.x;
      world.ballY = world.start.y;
      world.ballVx = 0;
      world.ballVy = 0;
      world.stageElapsed = 0;
    }
    return ev;
  }

  return ev;
}
