import {
  drawAtmosphericMist,
  drawBeveledTile,
  drawEnergyBeam,
  drawFacetedGem,
  drawFlame,
  drawFloatingEmbers,
  drawGaugeBar,
  drawGlowCircle,
  drawMagicCircle,
  drawPaperGrain,
  drawStarfield,
  drawSunShafts,
  drawVignette,
  drawWaterCaustics,
} from '../../core/gfx';
import type { Pack30BaseState, Pack30GameDef } from './types';
import { PACK_H, PACK_W } from './types';

// ============================================================================
// Pure exported helper for unit testing
// ============================================================================

/**
 * Counts how many tiles in the right grid exactly mirror the left grid horizontally.
 */
export function countMirrorMatches(left: number[][], right: number[][]): number {
  let matches = 0;
  for (let r = 0; r < left.length; r++) {
    const cols = left[r].length;
    for (let c = 0; c < cols; c++) {
      if (right[r] && right[r][cols - 1 - c] === left[r][c]) {
        matches++;
      }
    }
  }
  return matches;
}

// ============================================================================
// #51 Đấu Diều Cắt Dây (kite-duel) — Action
// ============================================================================

interface EnemyKite {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  anchorX: number;
  color: string;
  trim: string;
  cut: boolean;
  spin: number;
  gold: boolean;
}

interface KiteState extends Pack30BaseState {
  px: number;
  py: number;
  vx: number;
  vy: number;
  dashTimer: number;
  dashCooldown: number;
  invuln: number;
  kites: EnemyKite[];
  spawnTimer: number;
  cutCount: number;
  nextId: number;
  tail: { x: number; y: number }[];
  windPhase: number;
}

function distToSeg(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  if (l2 < 0.001) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l2));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

export const kiteDuelGame: Pack30GameDef<KiteState> = {
  id: 'kite-duel',
  number: 51,
  title: 'Đấu Diều Cắt Dây',
  category: 'action',
  categoryLabel: 'Hành động',
  difficulty: 'Thử thách',
  rule5s: 'Lượn diều đỏ né diều địch và lao chém cắt đứt dây cước của đối thủ!',
  twist: 'Nhấn Space / Click để Lướt Cước Thủy Tinh — cắt dây đối thủ ăn combo cực lớn!',
  controlsPc: 'W/A/S/D hoặc Chuột để bay · Space / Click để Lướt Cắt Dây',
  controlsMobile: 'Chạm kéo bầu trời để bay · Nút Cắt Dây để lướt chém',
  theme: 'light',
  bgHex: '#DCEEFB',
  surfaceHex: '#F3FAFF',
  borderHex: '#B6D9F2',
  accentHex: '#E11D48',
  textHex: '#152A42',
  mutedHex: '#4E6B8A',
  mobilePad: 'dpad',
  actionLabel: 'Cắt Dây',
  init(rng) {
    const tail = Array.from({ length: 10 }, (_, i) => ({ x: 160 - i * 8, y: 210 + i * 4 }));
    return {
      score: 0,
      combo: 0,
      lives: 3,
      maxLives: 3,
      over: false,
      overReason: '',
      rng,
      elapsed: 0,
      px: 160,
      py: 210,
      vx: 0,
      vy: 0,
      dashTimer: 0,
      dashCooldown: 0,
      invuln: 0,
      kites: [],
      spawnTimer: 0.7,
      cutCount: 0,
      nextId: 1,
      tail,
      windPhase: 0,
    };
  },
  step(s, dt, input, juice, audio) {
    s.elapsed += dt;
    s.windPhase += dt * 2.4;
    s.dashTimer = Math.max(0, s.dashTimer - dt);
    s.dashCooldown = Math.max(0, s.dashCooldown - dt);
    s.invuln = Math.max(0, s.invuln - dt);

    let ax = 0;
    let ay = 0;
    if (input.keys.has('ArrowLeft') || input.keys.has('KeyA')) ax -= 1;
    if (input.keys.has('ArrowRight') || input.keys.has('KeyD')) ax += 1;
    if (input.keys.has('ArrowUp') || input.keys.has('KeyW')) ay -= 1;
    if (input.keys.has('ArrowDown') || input.keys.has('KeyS')) ay += 1;

    if (ax !== 0 || ay !== 0) {
      const len = Math.hypot(ax, ay);
      s.vx += (ax / len) * 980 * dt;
      s.vy += (ay / len) * 980 * dt;
    } else if (input.pointerDown) {
      const dx = input.pointerX - s.px;
      const dy = input.pointerY - s.py;
      const d = Math.hypot(dx, dy);
      if (d > 6) {
        s.vx += (dx / d) * 920 * dt;
        s.vy += (dy / d) * 920 * dt;
      }
    }

    if ((input.justPressed.has('Space') || input.justClicked) && s.dashCooldown <= 0) {
      s.dashTimer = 0.28;
      s.dashCooldown = 0.72;
      const hasKey = ax !== 0 || ay !== 0;
      let dx = hasKey ? ax : input.pointerX - s.px;
      let dy = hasKey ? ay : input.pointerY - s.py;
      const d = Math.hypot(dx, dy);
      if (!hasKey && d < 4) {
        const defLen = Math.hypot(1, -0.15);
        dx = 1 / defLen;
        dy = -0.15 / defLen;
      } else {
        dx /= d;
        dy /= d;
      }
      s.vx = dx * 430;
      s.vy = dy * 430;
      juice.sparkBurst(s.px, s.py, '#FDE047', 12, 200, 90);
      juice.ring(s.px, s.py, '#E11D48', 46);
      audio.playParry();
    }

    const drag = s.dashTimer > 0 ? 0.94 : 0.87;
    s.vx *= Math.pow(drag, dt * 60);
    s.vy *= Math.pow(drag, dt * 60);

    // Subtle wind drift
    s.px += (s.vx + Math.sin(s.windPhase) * 14) * dt;
    s.py += (s.vy + Math.cos(s.windPhase * 0.8) * 10) * dt;
    if (s.px < 36) {
      s.px = 36;
      if (s.vx < 0) s.vx = 0;
    } else if (s.px > PACK_W - 36) {
      s.px = PACK_W - 36;
      if (s.vx > 0) s.vx = 0;
    }
    if (s.py < 46) {
      s.py = 46;
      if (s.vy < 0) s.vy = 0;
    } else if (s.py > PACK_H - 64) {
      s.py = PACK_H - 64;
      if (s.vy > 0) s.vy = 0;
    }

    // Update silk tail
    s.tail[0].x = s.px;
    s.tail[0].y = s.py + 12;
    const tailLerp = 1 - Math.exp(-16 * dt);
    for (let i = 1; i < s.tail.length; i++) {
      const prev = s.tail[i - 1];
      const cur = s.tail[i];
      cur.x += (prev.x - 10 - cur.x) * tailLerp;
      cur.y += (prev.y + 5 + Math.sin(s.windPhase * 2 + i) * 3 - cur.y) * tailLerp;
    }

    // Spawn enemy kites
    s.spawnTimer -= dt;
    if (s.spawnTimer <= 0) {
      const fromRight = s.rng() > 0.25;
      const gold = s.rng() < 0.18;
      const spawnX = fromRight ? PACK_W + 30 : -30;
      const spawnY = 70 + s.rng() * 210;
      const aimX = s.px + (s.rng() - 0.5) * 40;
      const aimY = s.py + (s.rng() - 0.5) * 40;
      const dist = Math.max(1, Math.hypot(aimX - spawnX, aimY - spawnY));
      const spd = 92 + Math.min(95, s.elapsed * 2.1) + s.rng() * 34;
      const palettes = [
        ['#2563EB', '#93C5FD'],
        ['#7C3AED', '#DDD6FE'],
        ['#0D9488', '#99F6E4'],
      ];
      const pal = gold ? ['#D97706', '#FEF08A'] : palettes[Math.floor(s.rng() * palettes.length)];
      s.kites.push({
        id: s.nextId++,
        x: spawnX,
        y: spawnY,
        vx: ((aimX - spawnX) / dist) * spd,
        vy: ((aimY - spawnY) / dist) * spd,
        anchorX: 60 + s.rng() * (PACK_W - 120),
        color: pal[0],
        trim: pal[1],
        cut: false,
        spin: 0,
        gold,
      });
      s.spawnTimer = Math.max(0.68, 1.55 - s.elapsed * 0.015);
    }

    for (let i = s.kites.length - 1; i >= 0; i--) {
      const k = s.kites[i];
      if (k.cut) {
        k.x += k.vx * dt;
        k.y += k.vy * dt;
        k.vy -= 48 * dt;
        k.spin += 6.5 * dt;
        if (k.y < -60 || k.x < -80 || k.x > PACK_W + 80) s.kites.splice(i, 1);
        continue;
      }

      k.x += k.vx * dt;
      k.y += (k.vy + Math.sin(s.elapsed * 3.5 + k.id) * 26) * dt;

      // Check if player dashes through enemy kite string
      if (s.dashTimer > 0) {
        const stringDist = distToSeg(s.px, s.py, k.x, k.y, k.anchorX, PACK_H);
        const bodyDist = Math.hypot(s.px - k.x, s.py - k.y);
        if (stringDist < 26 || bodyDist < 34) {
          k.cut = true;
          k.vx = (k.vx >= 0 ? 1 : -1) * 140;
          k.vy = -120;
          s.cutCount++;
          s.combo++;
          const pts = (k.gold ? 220 : 110) + Math.min(180, s.combo * 20);
          s.score += pts;
          juice.starBurst(k.x, k.y, k.gold ? '#FACC15' : '#FB7185', 14, 210);
          juice.addZoom(0.025);
          juice.addHitstop(0.03);
          juice.popup(k.x, k.y - 14, k.gold ? `CẮT DIỀU VÀNG +${pts}` : `CẮT DÂY +${pts}`, '#B91C1C');
          audio.playScore(s.combo);
          continue;
        }
      } else if (s.invuln <= 0) {
        // Enemy body collides with player kite
        const bodyDist = Math.hypot(s.px - k.x, s.py - k.y);
        if (bodyDist < 24) {
          s.lives = Math.max(0, s.lives - 1);
          s.combo = 0;
          s.invuln = 1.1;
          k.cut = true;
          k.vy = -100;
          juice.addShake(11);
          juice.addFlash('#EF4444', 0.25);
          juice.burst(s.px, s.py, '#E11D48', 16);
          juice.popup(s.px, s.py - 18, 'ĐỨT CƯỚC! -1 Mạng', '#DC2626');
          audio.playHurt();
          if (s.lives <= 0) {
            s.over = true;
            s.overReason = 'Dây diều của bạn bị đối thủ cắt đứt giữa bầu trời!';
            return;
          }
        }
      }

      if (k.x < -80 || k.x > PACK_W + 80 || k.y < -80 || k.y > PACK_H + 80) {
        s.kites.splice(i, 1);
      }
    }
  },
  render(ctx, s) {
    // Crisp sunlit sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, PACK_H);
    sky.addColorStop(0, '#7DD3FC');
    sky.addColorStop(0.58, '#BAE6FD');
    sky.addColorStop(1, '#FEF3C7');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, PACK_W, PACK_H);

    drawSunShafts(ctx, PACK_W, PACK_H, s.elapsed, 'rgba(255, 251, 235, 0.18)', 3);

    // Drifting clouds
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    for (let i = 0; i < 4; i++) {
      const cx = ((s.elapsed * (14 + i * 5) + i * 165) % (PACK_W + 140)) - 70;
      const cy = 62 + (i % 2) * 58 + i * 12;
      ctx.beginPath();
      ctx.arc(cx, cy, 24, 0, Math.PI * 2);
      ctx.arc(cx + 22, cy - 6, 19, 0, Math.PI * 2);
      ctx.arc(cx + 40, cy + 2, 16, 0, Math.PI * 2);
      ctx.fill();
    }

    // Rolling bamboo hills at bottom
    ctx.fillStyle = '#4D7C0F';
    ctx.beginPath();
    ctx.moveTo(0, PACK_H);
    ctx.quadraticCurveTo(PACK_W * 0.28, PACK_H - 52, PACK_W * 0.56, PACK_H - 22);
    ctx.quadraticCurveTo(PACK_W * 0.82, PACK_H - 46, PACK_W, PACK_H - 18);
    ctx.lineTo(PACK_W, PACK_H);
    ctx.closePath();
    ctx.fill();

    // Enemy kites + taut strings
    for (const k of s.kites) {
      if (!k.cut) {
        ctx.strokeStyle = k.gold ? 'rgba(217, 119, 6, 0.75)' : 'rgba(30, 41, 59, 0.45)';
        ctx.lineWidth = k.gold ? 2.4 : 1.7;
        ctx.setLineDash(k.gold ? [] : [5, 4]);
        ctx.beginPath();
        ctx.moveTo(k.anchorX, PACK_H);
        ctx.quadraticCurveTo((k.anchorX + k.x) * 0.5 + 14, (PACK_H + k.y) * 0.5, k.x, k.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.save();
      ctx.translate(k.x, k.y);
      ctx.rotate(k.cut ? k.spin : Math.atan2(k.vy, k.vx) * 0.25);
      // Diamond kite body
      ctx.fillStyle = k.color;
      ctx.strokeStyle = k.trim;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.lineTo(15, 0);
      ctx.lineTo(0, 22);
      ctx.lineTo(-15, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Cross bamboo spars
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, -17);
      ctx.lineTo(0, 21);
      ctx.moveTo(-14, 0);
      ctx.lineTo(14, 0);
      ctx.stroke();
      ctx.restore();
    }

    // Player kite string to ground
    ctx.strokeStyle = s.dashTimer > 0 ? '#E11D48' : 'rgba(159, 18, 57, 0.55)';
    ctx.lineWidth = s.dashTimer > 0 ? 3.2 : 1.8;
    ctx.beginPath();
    ctx.moveTo(110, PACK_H);
    ctx.quadraticCurveTo(s.px * 0.6, (PACK_H + s.py) * 0.52, s.px, s.py);
    ctx.stroke();

    // Flowing red-gold silk tail
    ctx.strokeStyle = '#F43F5E';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < s.tail.length; i++) {
      if (i === 0) ctx.moveTo(s.tail[i].x, s.tail[i].y);
      else ctx.lineTo(s.tail[i].x, s.tail[i].y);
    }
    ctx.stroke();

    // Player crimson phoenix kite
    const blink = s.invuln > 0 && Math.sin(s.elapsed * Math.PI * 5) > 0;
    if (!blink) {
      if (s.dashTimer > 0) {
        drawGlowCircle(ctx, s.px, s.py, 44, 'rgba(250, 204, 21, 0.45)', 'rgba(225, 29, 72, 0)');
      }
      ctx.save();
      ctx.translate(s.px, s.py);
      ctx.rotate(s.vx * 0.0014);
      ctx.fillStyle = '#E11D48';
      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, -21);
      ctx.lineTo(18, 0);
      ctx.lineTo(0, 25);
      ctx.lineTo(-18, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Gold core diamond
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(7, 0);
      ctx.lineTo(0, 8);
      ctx.lineTo(-7, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Dash readiness bar at bottom center
    const readyRatio = s.dashCooldown <= 0 ? 1 : 1 - s.dashCooldown / 0.72;
    drawGaugeBar(ctx, PACK_W / 2 - 75, PACK_H - 22, 150, 9, readyRatio, readyRatio >= 0.99 ? '#E11D48' : '#FB7185', 'rgba(21,42,66,0.18)');
  },
  getHud(s) {
    return {
      score: s.score,
      combo: s.combo,
      lives: s.lives,
      maxLives: s.maxLives,
      metricLabel: 'Dây đã cắt',
      metricValue: `${s.cutCount}`,
      dangerText: s.lives === 1 ? 'Cẩn thận dây cước!' : undefined,
    };
  },
};

// ============================================================================
// #52 Ghép Gạch Đối Xứng (mosaic-mirror) — Puzzle
// ============================================================================

const MOSAIC_COLORS = ['#C2410C', '#1D4ED8', '#15803D', '#CA8A04'];
const MOSAIC_LIGHT = ['#FB923C', '#60A5FA', '#4ADE80', '#FDE047'];

interface MosaicState extends Pack30BaseState {
  left: number[][];
  right: number[][];
  rows: number;
  cols: number;
  cursorR: number;
  cursorC: number;
  timer: number;
  maxTimer: number;
  stage: number;
}

function generateMosaicStage(rng: () => number, stage: number): { left: number[][]; right: number[][] } {
  const rows = 4;
  const cols = 3;
  const paletteSize = stage < 2 ? 3 : 4;
  const left: number[][] = [];
  const right: number[][] = [];
  for (let r = 0; r < rows; r++) {
    const lr: number[] = [];
    const rr: number[] = [];
    for (let c = 0; c < cols; c++) {
      lr.push(Math.floor(rng() * paletteSize));
      rr.push(0);
    }
    left.push(lr);
    right.push(rr);
  }
  // Fill mirrored right grid then scramble N tiles
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      right[r][cols - 1 - c] = left[r][c];
    }
  }
  const scrambles = Math.min(8, 3 + stage);
  for (let i = 0; i < scrambles; i++) {
    const r = Math.floor(rng() * rows);
    const c = Math.floor(rng() * cols);
    right[r][c] = (right[r][c] + 1 + Math.floor(rng() * (paletteSize - 1))) % paletteSize;
  }
  // Guarantee at least 1 mismatch
  if (countMirrorMatches(left, right) === rows * cols) {
    right[0][0] = (right[0][0] + 1) % paletteSize;
  }
  return { left, right };
}

export const mosaicMirrorGame: Pack30GameDef<MosaicState> = {
  id: 'mosaic-mirror',
  number: 52,
  title: 'Ghép Gạch Đối Xứng',
  category: 'puzzle',
  categoryLabel: 'Giải đố',
  difficulty: 'Vừa',
  rule5s: 'Đổi màu các viên gạch bên phải sao cho đối xứng gương tuyệt đối với bản mẫu bên trái!',
  twist: 'Càng lên màn càng mở thêm màu men gốm quý — hoàn thành nhanh được thưởng thời gian lò nung!',
  controlsPc: 'Click trực tiếp viên gạch bên phải · hoặc Phím mũi tên + Space',
  controlsMobile: 'Chạm trực tiếp vào gạch bên phải để xoay màu men',
  theme: 'light',
  bgHex: '#FBF5EC',
  surfaceHex: '#FFFDF9',
  borderHex: '#E5D3BC',
  accentHex: '#C2410C',
  textHex: '#2E1E12',
  mutedHex: '#7A624E',
  mobilePad: 'dpad',
  actionLabel: 'Đổi Màu',
  init(rng) {
    const { left, right } = generateMosaicStage(rng, 1);
    return {
      score: 0,
      combo: 0,
      lives: 3,
      maxLives: 3,
      over: false,
      overReason: '',
      rng,
      elapsed: 0,
      left,
      right,
      rows: 4,
      cols: 3,
      cursorR: 0,
      cursorC: 0,
      timer: 32,
      maxTimer: 32,
      stage: 1,
    };
  },
  step(s, dt, input, juice, audio) {
    s.elapsed += dt;
    s.timer -= dt;
    if (s.timer <= 0) {
      s.timer = 0;
      s.lives = 0;
      s.over = true;
      s.overReason = 'Lớp men gốm đã khô cứng trước khi hoàn tất bức tranh đối xứng!';
      audio.playHurt();
      return;
    }

    const paletteSize = s.stage < 2 ? 3 : 4;
    const tileW = 54;
    const tileH = 54;
    const gap = 8;
    const rightStartX = PACK_W / 2 + 24;
    const startY = 104;

    if (input.justPressed.has('ArrowLeft') || input.justPressed.has('KeyA')) {
      s.cursorC = (s.cursorC + s.cols - 1) % s.cols;
    }
    if (input.justPressed.has('ArrowRight') || input.justPressed.has('KeyD')) {
      s.cursorC = (s.cursorC + 1) % s.cols;
    }
    if (input.justPressed.has('ArrowUp') || input.justPressed.has('KeyW')) {
      s.cursorR = (s.cursorR + s.rows - 1) % s.rows;
    }
    if (input.justPressed.has('ArrowDown') || input.justPressed.has('KeyS')) {
      s.cursorR = (s.cursorR + 1) % s.rows;
    }

    let toggled: [number, number] | null = null;
    if (input.justPressed.has('Space') || input.justPressed.has('Enter')) {
      toggled = [s.cursorR, s.cursorC];
    } else if (input.justClicked) {
      for (let r = 0; r < s.rows; r++) {
        for (let c = 0; c < s.cols; c++) {
          const tx = rightStartX + c * (tileW + gap);
          const ty = startY + r * (tileH + gap);
          if (
            input.pointerX >= tx &&
            input.pointerX <= tx + tileW &&
            input.pointerY >= ty &&
            input.pointerY <= ty + tileH
          ) {
            s.cursorR = r;
            s.cursorC = c;
            toggled = [r, c];
          }
        }
      }
    }

    if (toggled) {
      const [r, c] = toggled;
      s.right[r][c] = (s.right[r][c] + 1) % paletteSize;
      const cx = rightStartX + c * (tileW + gap) + tileW / 2;
      const cy = startY + r * (tileH + gap) + tileH / 2;
      const matched = s.right[r][c] === s.left[r][s.cols - 1 - c];
      juice.burst(cx, cy, MOSAIC_COLORS[s.right[r][c]], matched ? 10 : 5);
      audio.playTap(matched ? 620 : 390);

      const total = s.rows * s.cols;
      if (countMirrorMatches(s.left, s.right) === total) {
        s.combo++;
        const timeBonus = Math.round(s.timer * 10);
        const pts = 240 + s.stage * 45 + timeBonus;
        s.score += pts;
        s.stage++;
        s.maxTimer = Math.max(18, 32 - s.stage * 1.1);
        s.timer = Math.min(s.maxTimer, s.timer + 12);
        const next = generateMosaicStage(s.rng, s.stage);
        s.left = next.left;
        s.right = next.right;
        juice.starBurst(PACK_W / 2, PACK_H / 2, '#F59E0B', 20, 240);
        juice.addZoom(0.03);
        juice.popup(PACK_W / 2, 74, `HOÀN HẢO! +${pts}`, '#B45309');
        audio.playFanfare();
      }
    }
  },
  render(ctx, s) {
    ctx.fillStyle = '#FBF5EC';
    ctx.fillRect(0, 0, PACK_W, PACK_H);
    drawPaperGrain(ctx, PACK_W, PACK_H, false);
    drawSunShafts(ctx, PACK_W, PACK_H, s.elapsed, 'rgba(251, 191, 36, 0.09)', 2);

    // Timer kiln gauge at top
    drawGaugeBar(
      ctx,
      64,
      26,
      PACK_W - 128,
      11,
      s.timer / s.maxTimer,
      s.timer < 8 ? '#DC2626' : '#D97706',
      'rgba(122, 98, 78, 0.16)',
    );
    ctx.fillStyle = '#573D28';
    ctx.font = '700 12px Plus Jakarta Sans, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`MÀN ${s.stage} · THỜI GIAN MEN KHÔ: ${s.timer.toFixed(1)}s`, PACK_W / 2, 58);

    const tileW = 54;
    const tileH = 54;
    const gap = 8;
    const boardW = s.cols * tileW + (s.cols - 1) * gap;
    const leftStartX = PACK_W / 2 - 24 - boardW;
    const rightStartX = PACK_W / 2 + 24;
    const startY = 104;

    // Labels
    ctx.fillStyle = '#7A624E';
    ctx.font = '700 11px Plus Jakarta Sans, system-ui, sans-serif';
    ctx.fillText('BẢN MẪU GỐC', leftStartX + boardW / 2, 92);
    ctx.fillStyle = '#C2410C';
    ctx.fillText('GẠCH ĐỐI XỨNG (CHẠM ĐỔI MÀU)', rightStartX + boardW / 2, 92);

    // Central brass mirror axis
    ctx.strokeStyle = '#C2410C';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.moveTo(PACK_W / 2, 84);
    ctx.lineTo(PACK_W / 2, startY + s.rows * (tileH + gap) + 6);
    ctx.stroke();
    ctx.setLineDash([]);

    // Draw Left Board
    for (let r = 0; r < s.rows; r++) {
      for (let c = 0; c < s.cols; c++) {
        const colIdx = s.left[r][c];
        const x = leftStartX + c * (tileW + gap);
        const y = startY + r * (tileH + gap);
        drawBeveledTile(ctx, x, y, tileW, tileH, 9, MOSAIC_LIGHT[colIdx], MOSAIC_COLORS[colIdx], '#7C2D12');
        // Decorative ceramic motif
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(x + tileW / 2, y + tileH / 2, 11, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Draw Right Editable Board
    for (let r = 0; r < s.rows; r++) {
      for (let c = 0; c < s.cols; c++) {
        const colIdx = s.right[r][c];
        const x = rightStartX + c * (tileW + gap);
        const y = startY + r * (tileH + gap);
        const isMatched = colIdx === s.left[r][s.cols - 1 - c];
        const isCursor = r === s.cursorR && c === s.cursorC;
        drawBeveledTile(
          ctx,
          x,
          y,
          tileW,
          tileH,
          9,
          MOSAIC_LIGHT[colIdx],
          MOSAIC_COLORS[colIdx],
          isCursor ? '#1C1917' : isMatched ? '#FDE047' : 'rgba(60,40,20,0.28)',
        );
        if (isMatched) {
          ctx.fillStyle = 'rgba(255,255,255,0.88)';
          ctx.beginPath();
          ctx.arc(x + tileW - 11, y + 11, 4, 0, Math.PI * 2);
          ctx.fill();
        }
        if (isCursor) {
          ctx.strokeStyle = '#1C1917';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.roundRect(x - 3, y - 3, tileW + 6, tileH + 6, 11);
          ctx.stroke();
        }
      }
    }

    // Match counter footer
    const matchedCount = countMirrorMatches(s.left, s.right);
    ctx.fillStyle = '#4B3624';
    ctx.font = '700 13px Plus Jakarta Sans, system-ui, sans-serif';
    ctx.fillText(`Đã khớp gương: ${matchedCount}/${s.rows * s.cols} viên`, PACK_W / 2, PACK_H - 36);
  },
  getHud(s) {
    return {
      score: s.score,
      combo: s.combo,
      lives: s.timer <= 0 ? 0 : Math.max(1, Math.ceil((s.timer / s.maxTimer) * 3)),
      maxLives: 3,
      metricLabel: 'Màn gốm',
      metricValue: `#${s.stage}`,
      dangerText: s.timer < 8 ? 'Men sắp khô!' : undefined,
    };
  },
};

// ============================================================================
// #53 Thắp Sáng Chuỗi Hải Đăng (beacon-chain) — Strategy
// ============================================================================

const BEACON_LIT_FUEL = 15;

interface Lighthouse {
  x: number;
  y: number;
  fuel: number; // 0..100
  angle: number;
}

interface SeaShip {
  id: number;
  x: number;
  y: number;
  vx: number;
  lane: number;
  guided: boolean;
  safe: boolean;
}

interface BeaconState extends Pack30BaseState {
  towers: Lighthouse[];
  ships: SeaShip[];
  spawnTimer: number;
  guidedCount: number;
  darkTimer: number;
  nextId: number;
}

export const beaconChainGame: Pack30GameDef<BeaconState> = {
  id: 'beacon-chain',
  number: 53,
  title: 'Thắp Sáng Chuỗi Hải Đăng',
  category: 'strategy',
  categoryLabel: 'Chiến thuật',
  difficulty: 'Thử thách',
  rule5s: 'Tiếp lửa cho 5 ngọn hải đăng để dẫn đoàn thuyền buồm vượt rạn đá ngầm trong đêm bão!',
  twist: 'Hai hải đăng liền kề cùng sáng trên 50% tạo Cầu Ánh Sáng Liên Hoàn x2 điểm dẫn tàu!',
  controlsPc: 'Phím 1–5 hoặc Click trực tiếp hải đăng để châm lửa',
  controlsMobile: 'Chạm trực tiếp vào từng tháp hải đăng hoặc bấm nút 1–5',
  theme: 'dark',
  bgHex: '#071324',
  surfaceHex: '#0F2038',
  borderHex: '#1D3759',
  accentHex: '#F59E0B',
  textHex: '#F1F5F9',
  mutedHex: '#94A3B8',
  mobilePad: 'lanes5',
  init(rng) {
    const towers: Lighthouse[] = [
      { x: 84, y: 150, fuel: 76, angle: 0.4 },
      { x: 182, y: 268, fuel: 62, angle: 1.5 },
      { x: 280, y: 136, fuel: 84, angle: 2.7 },
      { x: 378, y: 274, fuel: 58, angle: 4.0 },
      { x: 476, y: 154, fuel: 72, angle: 5.1 },
    ];
    return {
      score: 0,
      combo: 0,
      lives: 3,
      maxLives: 3,
      over: false,
      overReason: '',
      rng,
      elapsed: 0,
      towers,
      ships: [],
      spawnTimer: 1.0,
      guidedCount: 0,
      darkTimer: 0,
      nextId: 1,
    };
  },
  step(s, dt, input, juice, audio) {
    s.elapsed += dt;
    const drainRate = 5.6 + Math.min(5.5, s.elapsed * 0.08);

    // Input to stoke beacons
    let stokedIdx = -1;
    const keys = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'];
    for (let i = 0; i < keys.length; i++) {
      if (input.justPressed.has(keys[i])) stokedIdx = i;
    }
    if (input.justClicked) {
      let best = 62;
      for (let i = 0; i < s.towers.length; i++) {
        const d = Math.hypot(input.pointerX - s.towers[i].x, input.pointerY - s.towers[i].y);
        if (d < best) {
          best = d;
          stokedIdx = i;
        }
      }
    }

    if (stokedIdx >= 0) {
      const t = s.towers[stokedIdx];
      t.fuel = Math.min(100, t.fuel + 48);
      juice.starBurst(t.x, t.y - 18, '#FDE047', 10, 150);
      juice.ring(t.x, t.y - 18, '#F59E0B', 42);
      audio.playTap(420 + stokedIdx * 55);
    }

    let litCount = 0;
    for (let i = 0; i < s.towers.length; i++) {
      const t = s.towers[i];
      t.fuel = Math.max(0, t.fuel - drainRate * dt);
      t.angle += (t.fuel >= BEACON_LIT_FUEL ? 1.9 : 0.2) * dt;
      if (t.fuel >= BEACON_LIT_FUEL) litCount++;
    }

    if (litCount === 0) {
      s.darkTimer += dt;
      if (s.darkTimer >= 2.8) {
        s.lives = 0;
        s.over = true;
        s.overReason = 'Toàn bộ chuỗi hải đăng tắt ngấm giữa biển bão!';
        audio.playHurt();
        return;
      }
    } else {
      s.darkTimer = Math.max(0, s.darkTimer - dt * 2);
    }

    // Spawn sailing ships
    s.spawnTimer -= dt;
    if (s.spawnTimer <= 0) {
      const lane = Math.floor(s.rng() * 2);
      const y = lane === 0 ? 204 : 344;
      s.ships.push({
        id: s.nextId++,
        x: -24,
        y,
        vx: 58 + Math.min(48, s.elapsed * 0.9) + s.rng() * 14,
        lane,
        guided: false,
        safe: true,
      });
      s.spawnTimer = Math.max(1.5, 2.8 - s.elapsed * 0.018);
    }

    // Active chain links count
    let chains = 0;
    for (let i = 0; i < s.towers.length - 1; i++) {
      if (s.towers[i].fuel >= 45 && s.towers[i + 1].fuel >= 45) chains++;
    }

    for (let i = s.ships.length - 1; i >= 0; i--) {
      const ship = s.ships[i];
      ship.x += ship.vx * dt;

      // Check nearest lighthouse illumination as ship passes its X band
      let nearest = s.towers[0];
      let bestDist = Infinity;
      for (const t of s.towers) {
        const d = Math.abs(ship.x - t.x);
        if (d < bestDist) {
          bestDist = d;
          nearest = t;
        }
      }

      if (bestDist < 22 && nearest.fuel < BEACON_LIT_FUEL && ship.safe) {
        // Ship hits dark reef!
        ship.safe = false;
        s.lives = Math.max(0, s.lives - 1);
        s.combo = 0;
        juice.addShake(11);
        juice.addFlash('#EF4444', 0.25);
        juice.burst(ship.x, ship.y, '#EF4444', 18);
        juice.popup(ship.x, ship.y - 18, 'VA ĐÁ NGẦM! -1 Mạng', '#FCA5A5');
        audio.playHurt();
        s.ships.splice(i, 1);
        if (s.lives <= 0) {
          s.over = true;
          s.overReason = 'Quá nhiều thuyền buồm gặp nạn vì hải đăng tắt lửa!';
          return;
        }
        continue;
      }

      if (ship.x > PACK_W + 20) {
        s.guidedCount++;
        s.combo++;
        const mult = 1 + chains * 0.4;
        const pts = Math.round((100 + s.combo * 15) * mult);
        s.score += pts;
        juice.starBurst(PACK_W - 26, ship.y, '#FACC15', 10, 140);
        juice.popup(PACK_W - 76, ship.y - 16, `CẬP BẾN +${pts}`, '#FDE047');
        audio.playScore(s.combo);
        s.ships.splice(i, 1);
      }
    }
  },
  render(ctx, s) {
    const sea = ctx.createLinearGradient(0, 0, 0, PACK_H);
    sea.addColorStop(0, '#050E1E');
    sea.addColorStop(0.5, '#0B1E36');
    sea.addColorStop(1, '#092642');
    ctx.fillStyle = sea;
    ctx.fillRect(0, 0, PACK_W, PACK_H);

    drawStarfield(ctx, PACK_W, 120, s.elapsed, 34, 7);
    drawWaterCaustics(ctx, 0, 100, PACK_W, PACK_H - 100, s.elapsed, 'rgba(56, 189, 248, 0.11)');

    // Chain light beams between adjacent well-lit beacons
    for (let i = 0; i < s.towers.length - 1; i++) {
      const a = s.towers[i];
      const b = s.towers[i + 1];
      if (a.fuel >= 45 && b.fuel >= 45) {
        drawEnergyBeam(ctx, a.x, a.y - 20, b.x, b.y - 20, '#F59E0B', '#FEF9C3', 3.4);
      }
    }

    // Navigation shipping lanes
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.15)';
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 10]);
    for (const ly of [204, 344]) {
      ctx.beginPath();
      ctx.moveTo(0, ly);
      ctx.lineTo(PACK_W, ly);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Draw Lighthouses
    for (let i = 0; i < s.towers.length; i++) {
      const t = s.towers[i];
      const lit = t.fuel >= BEACON_LIT_FUEL;

      // Sweeping golden lighthouse cone
      if (lit) {
        ctx.save();
        ctx.translate(t.x, t.y - 22);
        ctx.rotate(t.angle);
        const coneLen = 64 + t.fuel * 0.65;
        const grad = ctx.createLinearGradient(0, 0, coneLen, 0);
        grad.addColorStop(0, 'rgba(254, 240, 138, 0.42)');
        grad.addColorStop(1, 'rgba(254, 240, 138, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, coneLen, -0.32, 0.32);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Rocky island base
      ctx.fillStyle = '#1E293B';
      ctx.beginPath();
      ctx.ellipse(t.x, t.y + 18, 28, 11, 0, 0, Math.PI * 2);
      ctx.fill();

      // Tower shaft (red-white striped stone)
      ctx.fillStyle = '#E2E8F0';
      ctx.beginPath();
      ctx.moveTo(t.x - 11, t.y + 14);
      ctx.lineTo(t.x - 7, t.y - 18);
      ctx.lineTo(t.x + 7, t.y - 18);
      ctx.lineTo(t.x + 11, t.y + 14);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#DC2626';
      ctx.fillRect(t.x - 9, t.y - 6, 18, 8);

      // Lantern room + flame
      ctx.fillStyle = lit ? '#FEF08A' : '#334155';
      ctx.beginPath();
      ctx.arc(t.x, t.y - 22, 8, 0, Math.PI * 2);
      ctx.fill();
      if (lit) {
        drawGlowCircle(ctx, t.x, t.y - 22, 24, 'rgba(251, 191, 36, 0.42)', 'rgba(251, 191, 36, 0)');
        drawFlame(ctx, t.x, t.y - 24, 7 + t.fuel * 0.05, s.elapsed + i);
      }

      // Fuel bar & hotkey label
      drawGaugeBar(
        ctx,
        t.x - 24,
        t.y + 28,
        48,
        6,
        t.fuel / 100,
        t.fuel < 25 ? '#EF4444' : t.fuel >= 45 ? '#FACC15' : '#FB923C',
        'rgba(255,255,255,0.14)',
      );
      ctx.fillStyle = '#CBD5E1';
      ctx.font = '700 10px Plus Jakarta Sans, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`[${i + 1}]`, t.x, t.y + 46);
    }

    // Draw wooden sailing junks
    for (const ship of s.ships) {
      ctx.save();
      ctx.translate(ship.x, ship.y + Math.sin(s.elapsed * 4 + ship.id) * 2.5);
      // Hull
      ctx.fillStyle = '#92400E';
      ctx.strokeStyle = '#FDE68A';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-16, 0);
      ctx.lineTo(16, 0);
      ctx.lineTo(10, 9);
      ctx.lineTo(-11, 9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Cream junk sail
      ctx.fillStyle = '#FEF3C7';
      ctx.beginPath();
      ctx.moveTo(-4, -2);
      ctx.lineTo(10, -16);
      ctx.lineTo(12, -2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    drawVignette(ctx, PACK_W, PACK_H, 0.36);
  },
  getHud(s) {
    const lit = s.towers.filter((t) => t.fuel >= BEACON_LIT_FUEL).length;
    return {
      score: s.score,
      combo: s.combo,
      lives: s.lives,
      maxLives: s.maxLives,
      metricLabel: 'Tàu cập bến',
      metricValue: `${s.guidedCount}`,
      dangerText: lit <= 1 ? 'Châm lửa gấp!' : undefined,
    };
  },
};

// ============================================================================
// #54 Vũ Điệu Dải Lụa Đỏ (silk-ribbon-dance) — Rhythm
// ============================================================================

interface SilkNote {
  id: number;
  lane: number; // 0..3
  y: number;
  speed: number;
  gold: boolean;
  hit: boolean;
}

interface SilkState extends Pack30BaseState {
  notes: SilkNote[];
  spawnTimer: number;
  laneFlash: number[];
  feverTimer: number;
  nextId: number;
  hitCount: number;
  ribbonX: number;
  ribbonTrail: { x: number; y: number }[];
}

const SILK_LANES = [130, 230, 330, 430];
const SILK_KEYS = ['KeyD', 'KeyF', 'KeyJ', 'KeyK'];
const SILK_DIGITS = ['Digit1', 'Digit2', 'Digit3', 'Digit4'];
const SILK_HIT_Y = 356;

export const silkRibbonDanceGame: Pack30GameDef<SilkState> = {
  id: 'silk-ribbon-dance',
  number: 54,
  title: 'Vũ Điệu Dải Lụa Đỏ',
  category: 'rhythm',
  categoryLabel: 'Nhịp điệu',
  difficulty: 'Vừa',
  rule5s: 'Bắt đúng nhịp hoa đăng rơi xuống 4 làn lụa đào để múa dải lụa rực rỡ trên sân khấu!',
  twist: 'Bắt trúng Hoa Đăng Vàng kích hoạt Lụa Phượng Hoàng x2 điểm trong 5 giây!',
  controlsPc: 'Phím D / F / J / K hoặc 1 / 2 / 3 / 4 hoặc Click vào 4 làn',
  controlsMobile: 'Chạm 4 nút làn hoặc chạm trực tiếp 4 làn sân khấu',
  theme: 'dark',
  bgHex: '#1C0A14',
  surfaceHex: '#2B1120',
  borderHex: '#4E1D38',
  accentHex: '#F43F5E',
  textHex: '#FFF1F2',
  mutedHex: '#FDA4AF',
  mobilePad: 'lanes4',
  init(rng) {
    return {
      score: 0,
      combo: 0,
      lives: 5,
      maxLives: 5,
      over: false,
      overReason: '',
      rng,
      elapsed: 0,
      notes: [],
      spawnTimer: 0.45,
      laneFlash: [0, 0, 0, 0],
      feverTimer: 0,
      nextId: 1,
      hitCount: 0,
      ribbonX: 280,
      ribbonTrail: Array.from({ length: 14 }, (_, i) => ({ x: 280, y: SILK_HIT_Y - i * 8 })),
    };
  },
  step(s, dt, input, juice, audio) {
    s.elapsed += dt;
    s.feverTimer = Math.max(0, s.feverTimer - dt);
    for (let i = 0; i < 4; i++) s.laneFlash[i] = Math.max(0, s.laneFlash[i] - dt * 3.8);

    // Spawn rhythmic notes
    s.spawnTimer -= dt;
    if (s.spawnTimer <= 0) {
      const lane = Math.floor(s.rng() * 4);
      const gold = s.rng() < 0.2;
      const spd = 165 + Math.min(130, s.elapsed * 2.5);
      s.notes.push({ id: s.nextId++, lane, y: -20, speed: spd, gold, hit: false });
      s.spawnTimer = Math.max(0.32, 0.72 - s.elapsed * 0.005);
    }

    // Detect lane taps (deduplicated so simultaneous key + click in same lane never wipes combo)
    const triggered = new Set<number>();
    for (let i = 0; i < 4; i++) {
      if (input.justPressed.has(SILK_KEYS[i]) || input.justPressed.has(SILK_DIGITS[i])) {
        triggered.add(i);
      }
    }
    if (input.justClicked) {
      let bestLane = 0;
      let bestDist = Infinity;
      for (let i = 0; i < 4; i++) {
        const d = Math.abs(input.pointerX - SILK_LANES[i]);
        if (d < bestDist) {
          bestDist = d;
          bestLane = i;
        }
      }
      if (bestDist < 68) triggered.add(bestLane);
    }

    for (const lane of triggered) {
      s.laneFlash[lane] = 1;
      s.ribbonX = SILK_LANES[lane];
      let bestIdx = -1;
      let bestErr = 46;
      for (let i = 0; i < s.notes.length; i++) {
        const n = s.notes[i];
        if (n.lane !== lane || n.hit) continue;
        const err = Math.abs(n.y - SILK_HIT_Y);
        if (err < bestErr) {
          bestErr = err;
          bestIdx = i;
        }
      }

      if (bestIdx >= 0) {
        const n = s.notes[bestIdx];
        n.hit = true;
        s.notes.splice(bestIdx, 1);
        s.combo++;
        s.hitCount++;
        const perfect = bestErr < 18;
        if (n.gold) s.feverTimer = 5.0;
        const mult = s.feverTimer > 0 ? 2 : 1;
        const pts = Math.round(((perfect ? 120 : 75) + Math.min(120, s.combo * 10)) * mult);
        s.score += pts;
        const nx = SILK_LANES[lane];
        juice.petalBurst(nx, SILK_HIT_Y, n.gold ? '#FDE047' : '#FB7185', perfect ? 12 : 7, 150);
        juice.ring(nx, SILK_HIT_Y, n.gold ? '#FACC15' : '#F43F5E', perfect ? 46 : 30);
        juice.popup(nx, SILK_HIT_Y - 22, n.gold ? `HOA ĐĂNG x2! +${pts}` : perfect ? `TUYỆT ĐỈNH +${pts}` : `ĐẸP +${pts}`, n.gold ? '#FDE047' : '#FECDD3');
        if (n.gold) audio.playFever(2);
        else audio.playScore(s.combo);
      } else {
        s.combo = 0;
        audio.playTap(180);
      }
    }

    // Update ribbon trail smoothly (dt-invariant exponential decay)
    const headLerp = 1 - Math.exp(-18 * dt);
    const segLerp = 1 - Math.exp(-14 * dt);
    s.ribbonTrail[0].x += (s.ribbonX - s.ribbonTrail[0].x) * headLerp;
    s.ribbonTrail[0].y = SILK_HIT_Y;
    for (let i = 1; i < s.ribbonTrail.length; i++) {
      const prev = s.ribbonTrail[i - 1];
      const cur = s.ribbonTrail[i];
      cur.x += (prev.x + Math.sin(s.elapsed * 7 + i * 0.6) * 6 - cur.x) * segLerp;
      cur.y = SILK_HIT_Y - i * 11;
    }

    // Advance notes & check misses
    for (let i = s.notes.length - 1; i >= 0; i--) {
      const n = s.notes[i];
      n.y += n.speed * dt;
      if (n.y > PACK_H + 14) {
        s.notes.splice(i, 1);
        s.lives--;
        s.combo = 0;
        juice.addShake(8);
        juice.addFlash('#EF4444', 0.18);
        juice.popup(SILK_LANES[n.lane], SILK_HIT_Y - 12, 'LỠ NHỊP -1 Mạng', '#FCA5A5');
        audio.playHurt();
        if (s.lives <= 0) {
          s.over = true;
          s.overReason = 'Khán đài tắt đèn vì lỡ quá nhiều nhịp lụa đào!';
          return;
        }
      }
    }
  },
  render(ctx, s) {
    const bg = ctx.createLinearGradient(0, 0, 0, PACK_H);
    bg.addColorStop(0, '#1C0A14');
    bg.addColorStop(1, s.feverTimer > 0 ? '#451026' : '#2D1020');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, PACK_W, PACK_H);

    drawFloatingEmbers(ctx, PACK_W, PACK_H, s.elapsed, 18, s.feverTimer > 0 ? '#FDE047' : '#FB7185', 5);

    // 4 Silk stage lanes
    const labels = ['D / 1', 'F / 2', 'J / 3', 'K / 4'];
    for (let i = 0; i < 4; i++) {
      const lx = SILK_LANES[i];
      const fl = s.laneFlash[i];
      ctx.fillStyle = fl > 0 ? `rgba(244, 63, 94, ${0.14 + fl * 0.25})` : 'rgba(255, 255, 255, 0.035)';
      ctx.fillRect(lx - 38, 0, 76, PACK_H);
      ctx.strokeStyle = 'rgba(251, 113, 133, 0.18)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(lx, 0);
      ctx.lineTo(lx, PACK_H);
      ctx.stroke();

      // Judgment lotus ring
      ctx.strokeStyle = fl > 0 ? '#FEF08A' : 'rgba(253, 164, 175, 0.55)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(lx, SILK_HIT_Y, 22 + fl * 5, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#FECDD3';
      ctx.font = '700 11px Plus Jakarta Sans, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(labels[i], lx, PACK_H - 18);
    }

    // Flowing crimson/gold silk ribbon behind notes
    ctx.save();
    ctx.strokeStyle = s.feverTimer > 0 ? '#FACC15' : '#F43F5E';
    ctx.lineWidth = 9;
    ctx.globalAlpha = 0.42;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < s.ribbonTrail.length; i++) {
      if (i === 0) ctx.moveTo(s.ribbonTrail[i].x, s.ribbonTrail[i].y);
      else ctx.lineTo(s.ribbonTrail[i].x, s.ribbonTrail[i].y);
    }
    ctx.stroke();
    ctx.restore();

    // Falling lantern notes
    for (const n of s.notes) {
      const lx = SILK_LANES[n.lane];
      const col = n.gold ? '#FACC15' : '#FB7185';
      drawGlowCircle(ctx, lx, n.y, 26, n.gold ? 'rgba(250,204,21,0.35)' : 'rgba(244,63,94,0.3)', 'rgba(0,0,0,0)');
      ctx.fillStyle = col;
      ctx.strokeStyle = '#FFF1F2';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(lx, n.y, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFBEB';
      ctx.beginPath();
      ctx.arc(lx, n.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    if (s.feverTimer > 0) {
      drawGaugeBar(ctx, PACK_W / 2 - 90, 18, 180, 8, s.feverTimer / 5, '#FACC15', 'rgba(255,255,255,0.16)');
    }
    drawVignette(ctx, PACK_W, PACK_H, 0.34);
  },
  getHud(s) {
    return {
      score: s.score,
      combo: s.combo,
      lives: s.lives,
      maxLives: s.maxLives,
      metricLabel: 'Nhịp lụa',
      metricValue: `${s.hitCount}`,
      dangerText: s.lives <= 1 ? 'Sắp tắt đèn sân khấu!' : undefined,
    };
  },
};

// ============================================================================
// #55 Hầm Độc Dược Giả Kim (alchemist-vault) — Roguelike
// ============================================================================

interface VaultMonster {
  id: number;
  x: number;
  hp: number;
  maxHp: number;
  speed: number;
  weakness: number; // 0: Fire, 1: Water, 2: Venom, 3: Gold
  kind: 'slime' | 'golem';
}

interface AlchemistState extends Pack30BaseState {
  selected: number[]; // up to 2 flasks
  monsters: VaultMonster[];
  spawnTimer: number;
  slain: number;
  wave: number;
  cauldronFlash: number;
  cauldronCol: string;
  brewCooldown: number;
  healCooldown: number;
  nextId: number;
}

const FLASK_META = [
  { name: 'HỎA', col: '#EF4444', light: '#FCA5A5' },
  { name: 'THỦY', col: '#38BDF8', light: '#BAE6FD' },
  { name: 'ĐỘC', col: '#22C55E', light: '#BBF7D0' },
  { name: 'KIM', col: '#FACC15', light: '#FEF08A' },
];

export const alchemistVaultGame: Pack30GameDef<AlchemistState> = {
  id: 'alchemist-vault',
  number: 55,
  title: 'Hầm Độc Dược Giả Kim',
  category: 'roguelike',
  categoryLabel: 'Roguelike',
  difficulty: 'Thử thách',
  rule5s: 'Chọn 2 bình nguyên tố (1–4) để pha chế thuốc phép tiêu diệt quái vật bóng tối đang áp sát!',
  twist: '2 bình giống nhau = Bão Nguyên Tố; Hỏa + Thủy = Sương Hồi 1 Máu; đúng khắc hệ gây x2 sát thương!',
  controlsPc: 'Phím 1 / 2 / 3 / 4 hoặc Click chọn 2 bình nguyên tố',
  controlsMobile: 'Chạm trực tiếp vào 4 bình độc dược phía dưới',
  theme: 'dark',
  bgHex: '#0A1915',
  surfaceHex: '#122923',
  borderHex: '#1E463B',
  accentHex: '#10B981',
  textHex: '#ECFDF5',
  mutedHex: '#6EE7B7',
  mobilePad: 'lanes4',
  init(rng) {
    return {
      score: 0,
      combo: 0,
      lives: 5,
      maxLives: 5,
      over: false,
      overReason: '',
      rng,
      elapsed: 0,
      selected: [],
      monsters: [
        { id: 1, x: 460, hp: 2, maxHp: 2, speed: 34, weakness: 0, kind: 'slime' },
      ],
      spawnTimer: 1.6,
      slain: 0,
      wave: 1,
      cauldronFlash: 0,
      cauldronCol: '#10B981',
      brewCooldown: 0,
      healCooldown: 0,
      nextId: 2,
    };
  },
  step(s, dt, input, juice, audio) {
    s.elapsed += dt;
    s.cauldronFlash = Math.max(0, s.cauldronFlash - dt * 2.5);
    s.brewCooldown = Math.max(0, s.brewCooldown - dt);
    s.healCooldown = Math.max(0, s.healCooldown - dt);

    // Pick flask
    let pick = -1;
    const keys = ['Digit1', 'Digit2', 'Digit3', 'Digit4'];
    for (let i = 0; i < 4; i++) {
      if (input.justPressed.has(keys[i])) pick = i;
    }
    if (input.justClicked && input.pointerY >= 310) {
      for (let i = 0; i < 4; i++) {
        const fx = 110 + i * 114;
        if (Math.abs(input.pointerX - fx) < 46) pick = i;
      }
    }

    if (pick >= 0 && s.brewCooldown <= 0) {
      s.selected.push(pick);
      audio.playTap(360 + pick * 70);
      if (s.selected.length === 2) {
        const [a, b] = s.selected;
        s.selected = [];
        s.brewCooldown = 0.85;
        s.cauldronFlash = 1;
        s.cauldronCol = FLASK_META[a].col;

        // Brew potion effect!
        if ((a === 0 && b === 1) || (a === 1 && b === 0)) {
          if (s.healCooldown <= 0) {
            s.healCooldown = 7.0;
            if (s.lives < s.maxLives) s.lives++;
            for (const m of s.monsters) m.x = Math.min(PACK_W - 24, m.x + 36);
            juice.starBurst(106, 224, '#38BDF8', 16, 180);
            juice.popup(110, 172, 'SƯƠNG HỒI MÁU +1 Mạng', '#7DD3FC');
            audio.playFanfare();
          } else {
            juice.smokePuff(106, 210, '#94A3B8', 8, 80);
            juice.popup(110, 172, 'HỒI MÁU ĐANG NẠP!', '#94A3B8');
            audio.playTap(210);
          }
        } else {
          const same = a === b;
          const dmg = same ? 3 : 2;
          let hits = 0;
          for (let i = s.monsters.length - 1; i >= 0; i--) {
            const m = s.monsters[i];
            const bonus = m.weakness === a || m.weakness === b ? 2 : 1;
            const dealt = dmg * bonus;
            if (same || i === 0) {
              m.hp -= dealt;
              hits++;
              juice.burst(m.x, 224, FLASK_META[a].col, 10);
              if (m.hp <= 0) {
                s.slain++;
                s.combo++;
                s.wave = 1 + Math.floor(s.slain / 5);
                const pts = (m.kind === 'golem' ? 180 : 100) + s.combo * 15;
                s.score += pts;
                juice.starBurst(m.x, 224, '#FDE047', 12, 180);
                juice.popup(m.x, 182, `+${pts}`, '#FDE047');
                s.monsters.splice(i, 1);
              }
            }
          }
          if (hits > 0) {
            juice.addZoom(0.02);
            audio.playScore(s.combo);
          } else {
            juice.smokePuff(106, 210, '#6EE7B7', 6, 70);
          }
        }
      }
    }

    // Spawn vault monsters
    s.spawnTimer -= dt;
    if (s.spawnTimer <= 0) {
      const golem = s.wave >= 2 && s.rng() < 0.35;
      const hp = golem ? 5 + Math.floor(s.wave / 2) : 2 + Math.floor(s.wave / 2);
      s.monsters.push({
        id: s.nextId++,
        x: PACK_W + 24,
        hp,
        maxHp: hp,
        speed: (golem ? 40 : 58) + Math.min(54, s.elapsed * 0.95),
        weakness: Math.floor(s.rng() * 4),
        kind: golem ? 'golem' : 'slime',
      });
      s.spawnTimer = Math.max(0.95, 2.0 - s.wave * 0.14);
    }

    // Advance monsters toward alchemist cauldron at x = 106
    s.monsters.sort((a, b) => a.x - b.x);
    for (let i = s.monsters.length - 1; i >= 0; i--) {
      const m = s.monsters[i];
      m.x -= m.speed * dt;
      if (m.x <= 122) {
        s.monsters.splice(i, 1);
        s.lives--;
        s.combo = 0;
        juice.addShake(11);
        juice.addFlash('#EF4444', 0.25);
        juice.burst(116, 224, '#EF4444', 16);
        juice.popup(116, 174, 'QUÁI TẤN CÔNG! -1 Mạng', '#FCA5A5');
        audio.playHurt();
        if (s.lives <= 0) {
          s.over = true;
          s.overReason = 'Hầm giả kim bị quái vật bóng tối tràn ngập!';
          return;
        }
      }
    }
  },
  render(ctx, s) {
    const bg = ctx.createLinearGradient(0, 0, 0, PACK_H);
    bg.addColorStop(0, '#071411');
    bg.addColorStop(1, '#102922');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, PACK_W, PACK_H);

    drawAtmosphericMist(ctx, PACK_W, PACK_H, s.elapsed, 'rgba(16, 185, 129, 0.08)', 3);

    // Stone laboratory floor
    ctx.fillStyle = '#172E28';
    ctx.fillRect(0, 260, PACK_W, PACK_H - 260);
    ctx.strokeStyle = 'rgba(110, 231, 183, 0.2)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 260);
    ctx.lineTo(PACK_W, 260);
    ctx.stroke();

    // Glowing alchemist cauldron on left
    drawMagicCircle(ctx, 96, 226, 46, s.elapsed, s.cauldronCol, 0.32 + s.cauldronFlash * 0.4);
    ctx.fillStyle = '#1E293B';
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(96, 232, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = s.cauldronCol;
    ctx.beginPath();
    ctx.ellipse(96, 212, 22, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Selected reagent preview above cauldron
    if (s.selected.length === 1) {
      const f = FLASK_META[s.selected[0]];
      drawGlowCircle(ctx, 96, 168, 22, f.col, 'rgba(0,0,0,0)');
      ctx.fillStyle = f.light;
      ctx.font = '800 11px Plus Jakarta Sans, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${f.name} + ?`, 96, 172);
    }

    // Monsters advancing along corridor
    for (const m of s.monsters) {
      const weak = FLASK_META[m.weakness];
      const bob = Math.sin(s.elapsed * 6 + m.id) * 4;
      const r = m.kind === 'golem' ? 24 : 18;
      ctx.fillStyle = m.kind === 'golem' ? '#334155' : '#4C1D95';
      ctx.strokeStyle = weak.col;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(m.x, 234 + bob, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Glowing eyes
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.arc(m.x - 6, 230 + bob, 3, 0, Math.PI * 2);
      ctx.arc(m.x + 2, 230 + bob, 3, 0, Math.PI * 2);
      ctx.fill();

      // Weakness badge & HP bar
      drawGaugeBar(ctx, m.x - 20, 196, 40, 5, m.hp / m.maxHp, weak.col, 'rgba(255,255,255,0.16)');
      ctx.fillStyle = weak.light;
      ctx.font = '700 10px Plus Jakarta Sans, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`Yếu: ${weak.name}`, m.x, 190);
    }

    // 4 Reagent Flask buttons at bottom
    for (let i = 0; i < 4; i++) {
      const f = FLASK_META[i];
      const fx = 110 + i * 114;
      const fy = 344;
      const isPicked = s.selected.includes(i);
      drawBeveledTile(
        ctx,
        fx - 44,
        fy - 42,
        88,
        88,
        12,
        isPicked ? '#244A3E' : '#16332B',
        '#0E221D',
        isPicked ? '#FEF08A' : f.col,
      );
      drawFacetedGem(ctx, fx, fy - 8, 16, f.col, f.light, '#0F172A');
      ctx.fillStyle = '#ECFDF5';
      ctx.font = '800 12px Plus Jakarta Sans, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`[${i + 1}] ${f.name}`, fx, fy + 32);
    }

    drawVignette(ctx, PACK_W, PACK_H, 0.32);
  },
  getHud(s) {
    return {
      score: s.score,
      combo: s.combo,
      lives: s.lives,
      maxLives: s.maxLives,
      metricLabel: 'Đợt quái',
      metricValue: `W${s.wave}`,
      dangerText: s.lives <= 1 ? 'Hầm sắp thất thủ!' : undefined,
    };
  },
};

export const EXPANSION_PACK_E: Pack30GameDef<any>[] = [
  kiteDuelGame,
  mosaicMirrorGame,
  beaconChainGame,
  silkRibbonDanceGame,
  alchemistVaultGame,
];
