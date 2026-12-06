import {
  drawAtmosphericMist,
  drawBeveledTile,
  drawCornerLantern,
  drawEnergyBeam,
  drawFacetedGem,
  drawFlame,
  drawFloatingEmbers,
  drawGaugeBar,
  drawGlowCircle,
  drawMagicCircle,
  drawPaperGrain,
  drawSunShafts,
  drawVignette,
} from '../../core/gfx';
import { PACK_H, PACK_W, type Pack30BaseState, type Pack30GameDef } from './types';

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/* ============================================================================
 * #41. CUNG THỦ RỪNG TRÚC (bamboo-archery)
 * Aim and loose bamboo arrows with ballistic gravity at floating targets & masks
 * ========================================================================== */
interface BambooArrow {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gold: boolean;
}

interface ArcheryTarget {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  kind: 'lantern' | 'gold' | 'mask';
}

interface BambooArcheryState extends Pack30BaseState {
  aimAngle: number;
  arrows: BambooArrow[];
  targets: ArcheryTarget[];
  spawnTimer: number;
  cooldown: number;
  recoil: number;
  nextId: number;
}

export function stepArrowArc(
  x: number,
  y: number,
  vx: number,
  vy: number,
  dt: number,
  gravity = 320,
): { x: number; y: number; vx: number; vy: number } {
  const nvy = vy + gravity * dt;
  return { x: x + vx * dt, y: y + nvy * dt, vx, vy: nvy };
}

export const bambooArcheryGame: Pack30GameDef<BambooArcheryState> = {
  id: 'bamboo-archery',
  number: 41,
  title: 'Cung Thủ Rừng Trúc',
  category: 'action',
  categoryLabel: 'Hành động',
  difficulty: 'Vừa',
  rule5s: 'Ngắm và bắn tên tre hạ bia đèn giấy và mặt nạ đỏ trước khi chúng vượt qua hàng rào trái!',
  twist: 'Mũi tên chịu trọng lực cong vòng — bắn trúng chuông vàng hồi dây cung và tăng điểm chuỗi cực lớn!',
  controlsPc: 'Di chuột hoặc ↑/↓ ngắm · Click / Space bắn tên',
  controlsMobile: 'Chạm vào hướng muốn bắn để phóng mũi tên tre',
  theme: 'light',
  bgHex: '#EFE8D5',
  surfaceHex: '#FAF5E8',
  borderHex: '#CBB994',
  accentHex: '#2E7D4F',
  textHex: '#22281E',
  mutedHex: '#5F6653',
  mobilePad: 'tap-only',
  init(rng) {
    return {
      score: 0,
      combo: 0,
      lives: 3,
      maxLives: 3,
      over: false,
      overReason: '',
      rng,
      elapsed: 0,
      aimAngle: -0.22,
      arrows: [],
      targets: [
        { id: 1, x: 430, y: 150, vx: -58, vy: 22, r: 22, kind: 'lantern' },
        { id: 2, x: 520, y: 260, vx: -64, vy: -18, r: 21, kind: 'mask' },
      ],
      spawnTimer: 1.0,
      cooldown: 0,
      recoil: 0,
      nextId: 3,
    };
  },
  step(s, dt, input, juice, audio) {
    s.elapsed += dt;
    s.cooldown = Math.max(0, s.cooldown - dt);
    s.recoil = Math.max(0, s.recoil - dt * 6);

    const bowX = 64;
    const bowY = PACK_H * 0.56;
    if (input.keys.has('ArrowUp') || input.keys.has('KeyW')) s.aimAngle -= 1.8 * dt;
    if (input.keys.has('ArrowDown') || input.keys.has('KeyS')) s.aimAngle += 1.8 * dt;
    if (input.pointerDown || input.justClicked) {
      s.aimAngle = Math.atan2(input.pointerY - bowY, Math.max(20, input.pointerX - bowX));
    }
    s.aimAngle = clamp(s.aimAngle, -1.05, 0.72);

    if ((input.justPressed.has('Space') || input.justClicked) && s.cooldown <= 0) {
      s.cooldown = 0.24;
      s.recoil = 1;
      const spd = 560;
      const gold = s.combo >= 4;
      s.arrows.push({
        x: bowX + Math.cos(s.aimAngle) * 26,
        y: bowY + Math.sin(s.aimAngle) * 26,
        vx: Math.cos(s.aimAngle) * spd,
        vy: Math.sin(s.aimAngle) * spd,
        gold,
      });
      audio.playTap(gold ? 620 : 460);
    }

    s.spawnTimer -= dt;
    if (s.spawnTimer <= 0 && s.targets.length < 6) {
      s.spawnTimer = Math.max(0.55, 1.32 - s.elapsed * 0.015);
      const roll = s.rng();
      const kind: ArcheryTarget['kind'] = roll < 0.2 ? 'gold' : roll < 0.6 ? 'lantern' : 'mask';
      s.targets.push({
        id: s.nextId++,
        x: PACK_W + 24,
        y: 68 + s.rng() * (PACK_H - 150),
        vx: -(62 + Math.min(95, s.elapsed * 1.9) + s.rng() * 30),
        vy: (s.rng() - 0.5) * 48,
        r: kind === 'gold' ? 18 : 22,
        kind,
      });
    }

    for (const a of s.arrows) {
      const next = stepArrowArc(a.x, a.y, a.vx, a.vy, dt, 320);
      a.x = next.x;
      a.y = next.y;
      a.vx = next.vx;
      a.vy = next.vy;
    }

    const hitTargetIds = new Set<number>();
    const keptArrows: BambooArrow[] = [];
    for (const a of s.arrows) {
      if (a.x > PACK_W + 30 || a.y > PACK_H + 30 || a.y < -60) continue;
      let hit = false;
      for (const t of s.targets) {
        if (hitTargetIds.has(t.id)) continue;
        if (Math.hypot(a.x - t.x, a.y - t.y) <= t.r + 10) {
          hitTargetIds.add(t.id);
          hit = !a.gold; // Gold arrows pierce!
          s.combo += 1;
          const pts = (t.kind === 'gold' ? 120 : t.kind === 'mask' ? 85 : 60) + s.combo * 12;
          s.score += pts;
          const col = t.kind === 'gold' ? '#F59E0B' : t.kind === 'mask' ? '#DC2626' : '#10B981';
          juice.starBurst(t.x, t.y, col, t.kind === 'gold' ? 14 : 9, 190);
          juice.ring(t.x, t.y, col, 44);
          juice.addZoom(0.013);
          juice.popup(t.x, t.y - 16, `+${pts}`, col);
          audio.playScore(s.combo);
          if (hit) break;
        }
      }
      if (!hit) keptArrows.push(a);
    }
    s.arrows = keptArrows;

    const keptTargets: ArcheryTarget[] = [];
    for (const t of s.targets) {
      if (hitTargetIds.has(t.id)) continue;
      if (s.over) {
        keptTargets.push(t);
        continue;
      }
      t.x += t.vx * dt;
      t.y += t.vy * dt;
      if (t.y < 52) {
        t.y = 52;
        if (t.vy < 0) t.vy = -t.vy;
      } else if (t.y > PACK_H - 68) {
        t.y = PACK_H - 68;
        if (t.vy > 0) t.vy = -t.vy;
      }
      if (t.x < 78) {
        s.lives = Math.max(0, s.lives - 1);
        s.combo = 0;
        juice.addShake(10);
        juice.addFlash('#DC2626', 0.25);
        juice.popup(110, t.y, 'VỠ HÀNG RÀO! -1', '#DC2626');
        audio.playHurt();
        if (s.lives <= 0) {
          s.over = true;
          s.overReason = 'Bia mặt nạ vượt qua hàng rào trúc của sân tập!';
        }
        continue;
      }
      keptTargets.push(t);
    }
    s.targets = keptTargets;
  },
  render(ctx, s) {
    const bg = ctx.createLinearGradient(0, 0, 0, PACK_H);
    bg.addColorStop(0, '#F7F1E1');
    bg.addColorStop(1, '#DFD2B4');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, PACK_W, PACK_H);
    drawSunShafts(ctx, PACK_W, PACK_H, s.elapsed, 'rgba(253, 224, 71, 0.14)', 3);

    // Tall bamboo stalks silhouette in background
    for (let i = 0; i < 9; i++) {
      const bx = 46 + i * 64 + Math.sin(s.elapsed * 0.9 + i) * 3;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(46, 125, 79, 0.16)' : 'rgba(34, 92, 58, 0.12)';
      ctx.fillRect(bx, 0, 12, PACK_H);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      for (let ny = 42; ny < PACK_H; ny += 64) ctx.fillRect(bx - 1, ny, 14, 3);
    }

    // Courtyard bamboo defense boundary line on left
    ctx.strokeStyle = 'rgba(180, 83, 9, 0.42)';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(86, 20);
    ctx.lineTo(86, PACK_H - 20);
    ctx.stroke();
    ctx.setLineDash([]);

    // Dotted ballistic aim preview matching exact arrow spawn point
    const bowX = 64;
    const bowY = PACK_H * 0.56;
    const spawnX = bowX + Math.cos(s.aimAngle) * 26;
    const spawnY = bowY + Math.sin(s.aimAngle) * 26;
    ctx.fillStyle = 'rgba(46, 125, 79, 0.36)';
    for (let step = 1; step <= 7; step++) {
      const t = step * 0.065;
      const px = spawnX + Math.cos(s.aimAngle) * 560 * t;
      const py = spawnY + Math.sin(s.aimAngle) * 560 * t + 0.5 * 320 * t * t;
      ctx.beginPath();
      ctx.arc(px, py, 3.2 - step * 0.25, 0, Math.PI * 2);
      ctx.fill();
    }

    // Targets
    for (const t of s.targets) {
      const sway = Math.sin(s.elapsed * 5 + t.id) * 2.5;
      if (t.kind === 'gold') {
        drawGlowCircle(ctx, t.x, t.y + sway, 30, 'rgba(245, 158, 11, 0.38)', 'rgba(245, 158, 11, 0)');
        drawFacetedGem(ctx, t.x, t.y + sway, t.r, '#F59E0B', '#FEF08A', '#B45309');
      } else if (t.kind === 'lantern') {
        ctx.fillStyle = '#FFFDF7';
        ctx.strokeStyle = '#15803D';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(t.x, t.y + sway, t.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#DC2626';
        ctx.beginPath();
        ctx.arc(t.x, t.y + sway, t.r * 0.45, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Crimson demon mask target
        drawBeveledTile(ctx, t.x - t.r, t.y - t.r + sway, t.r * 2, t.r * 2, 10, '#DC2626', '#991B1B', '#FCA5A5');
        ctx.fillStyle = '#FEF08A';
        ctx.beginPath();
        ctx.arc(t.x - 7, t.y - 3 + sway, 3.5, 0, Math.PI * 2);
        ctx.arc(t.x + 7, t.y - 3 + sway, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FEF08A';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(t.x - 8, t.y + 8 + sway);
        ctx.lineTo(t.x, t.y + 4 + sway);
        ctx.lineTo(t.x + 8, t.y + 8 + sway);
        ctx.stroke();
      }
    }

    // Flying arrows
    for (const a of s.arrows) {
      const ang = Math.atan2(a.vy, a.vx);
      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.rotate(ang);
      ctx.strokeStyle = a.gold ? '#F59E0B' : '#78350F';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-18, 0);
      ctx.lineTo(12, 0);
      ctx.stroke();
      ctx.fillStyle = a.gold ? '#FEF08A' : '#334155';
      ctx.beginPath();
      ctx.moveTo(16, 0);
      ctx.lineTo(8, -4.5);
      ctx.lineTo(8, 4.5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#DC2626';
      ctx.fillRect(-18, -3, 6, 6);
      ctx.restore();
    }

    // Archer bamboo bow with spring recoil
    ctx.save();
    ctx.translate(bowX, bowY);
    ctx.rotate(s.aimAngle);
    ctx.strokeStyle = '#78350F';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(0, 0, 26, -Math.PI * 0.42, Math.PI * 0.42);
    ctx.stroke();
    ctx.strokeStyle = '#E7D3B0';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(6, -24);
    ctx.lineTo(-4 - s.recoil * 8, 0);
    ctx.lineTo(6, 24);
    ctx.stroke();
    ctx.restore();

    drawPaperGrain(ctx, PACK_W, PACK_H, false);
    drawVignette(ctx, PACK_W, PACK_H, 0.18);
  },
  getHud: (s) => ({
    score: s.score,
    combo: s.combo,
    lives: s.lives,
    maxLives: s.maxLives,
    metricLabel: 'Mục tiêu',
    metricValue: `${s.targets.length} bia`,
  }),
};

/* ============================================================================
 * #42. KHỐI LĂNG KÍNH ĐỔI CHIỀU (prism-shift)
 * 4x4 luminous prism grid: shift rows to align 3+ matching prisms before timer runs out
 * ========================================================================== */
interface PrismShiftState extends Pack30BaseState {
  grid: number[][]; // 4x4 values 0..3
  selectedRow: number;
  timer: number;
  maxTimer: number;
  clears: number;
}

const PRISM_COLS = ['#38BDF8', '#F43F5E', '#FACC15', '#34D399'] as const;

export function countPrismMatches(grid: number[][]): Array<[number, number]> {
  const matched = new Set<string>();
  const size = grid.length;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c <= size - 3; c++) {
      const v = grid[r][c];
      if (v === grid[r][c + 1] && v === grid[r][c + 2]) {
        matched.add(`${r},${c}`);
        matched.add(`${r},${c + 1}`);
        matched.add(`${r},${c + 2}`);
      }
    }
  }
  for (let c = 0; c < size; c++) {
    for (let r = 0; r <= size - 3; r++) {
      const v = grid[r][c];
      if (v === grid[r + 1][c] && v === grid[r + 2][c]) {
        matched.add(`${r},${c}`);
        matched.add(`${r + 1},${c}`);
        matched.add(`${r + 2},${c}`);
      }
    }
  }
  return Array.from(matched).map((k) => {
    const [r, c] = k.split(',').map(Number);
    return [r, c] as [number, number];
  });
}

function createPrismGrid(rng: () => number): number[][] {
  const g: number[][] = Array.from({ length: 4 }, () => [0, 0, 0, 0]);
  // Constructively forbid any color that completes a horizontal or vertical run of 3.
  // With 4 colors and at most 2 forbidden values per cell, >= 2 choices always remain (proven match-free in O(16)).
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const forbidH = c >= 2 && g[r][c - 1] === g[r][c - 2] ? g[r][c - 1] : -1;
      const forbidV = r >= 2 && g[r - 1][c] === g[r - 2][c] ? g[r - 1][c] : -1;
      const allowed: number[] = [];
      for (let v = 0; v < 4; v++) {
        if (v !== forbidH && v !== forbidV) allowed.push(v);
      }
      g[r][c] = allowed[Math.floor(rng() * allowed.length) % allowed.length];
    }
  }
  return g;
}

export const prismShiftGame: Pack30GameDef<PrismShiftState> = {
  id: 'prism-shift',
  number: 42,
  title: 'Khối Lăng Kính Đổi Chiều',
  category: 'puzzle',
  categoryLabel: 'Giải đố',
  difficulty: 'Thử thách',
  rule5s: 'Trượt hàng lăng kính sang trái/phải để ghép thẳng hàng 3 viên cùng màu theo dọc hoặc ngang!',
  twist: 'Mỗi lần trượt không ghép được sẽ hao năng lượng thánh điện — phá chuỗi liên tiếp để hồi thời gian!',
  controlsPc: '↑/↓ chọn hàng · ←/→ hoặc Space trượt hàng · Click ô để trượt',
  controlsMobile: 'Chạm trực tiếp vào hàng lăng kính để xoay trượt sang phải',
  theme: 'dark',
  bgHex: '#0F1021',
  surfaceHex: '#191B36',
  borderHex: '#353A6E',
  accentHex: '#38BDF8',
  textHex: '#F1F5F9',
  mutedHex: '#9BA5C7',
  mobilePad: 'dpad',
  init(rng) {
    return {
      score: 0,
      combo: 0,
      lives: 3,
      maxLives: 3,
      over: false,
      overReason: '',
      rng,
      elapsed: 0,
      grid: createPrismGrid(rng),
      selectedRow: 0,
      timer: 26,
      maxTimer: 26,
      clears: 0,
    };
  },
  step(s, dt, input, juice, audio) {
    s.elapsed += dt;
    s.timer -= dt * (1 + Math.min(0.9, s.clears * 0.04));
    if (s.timer <= 0) {
      s.timer = 0;
      s.lives = 0;
      s.over = true;
      s.overReason = 'Lăng kính mất ổn định khi hết thời gian cộng hưởng!';
      audio.playHurt();
      return;
    }

    if (input.justPressed.has('ArrowUp') || input.justPressed.has('KeyW')) {
      s.selectedRow = (s.selectedRow + 3) % 4;
      audio.playTap(380);
    }
    if (input.justPressed.has('ArrowDown') || input.justPressed.has('KeyS')) {
      s.selectedRow = (s.selectedRow + 1) % 4;
      audio.playTap(380);
    }

    let shiftDir = 0;
    if (input.justPressed.has('ArrowRight') || input.justPressed.has('KeyD') || input.justPressed.has('Space')) {
      shiftDir = 1;
    } else if (input.justPressed.has('ArrowLeft') || input.justPressed.has('KeyA')) {
      shiftDir = -1;
    } else if (input.justClicked) {
      const row = Math.floor((input.pointerY - 82) / 72);
      if (row >= 0 && row < 4) {
        s.selectedRow = row;
        shiftDir = input.pointerX < PACK_W / 2 ? -1 : 1;
      }
    }

    if (shiftDir !== 0) {
      const row = s.grid[s.selectedRow];
      if (shiftDir > 0) {
        const last = row.pop()!;
        row.unshift(last);
      } else {
        const first = row.shift()!;
        row.push(first);
      }

      const matches = countPrismMatches(s.grid);
      if (matches.length > 0) {
        s.combo += 1;
        s.clears += 1;
        const pts = matches.length * 45 + s.combo * 25;
        s.score += pts;
        s.timer = Math.min(s.maxTimer, s.timer + 4.5);
        for (const [r, c] of matches) {
          const cx = 148 + c * 74 + 34;
          const cy = 82 + r * 72 + 32;
          juice.starBurst(cx, cy, PRISM_COLS[s.grid[r][c]], 6, 150);
          s.grid[r][c] = Math.floor(s.rng() * 4);
        }
        juice.addZoom(0.015);
        juice.popup(PACK_W / 2, 74, `CỘNG HƯỞNG +${pts}`, '#FDE047');
        audio.playScore(s.combo);
      } else {
        s.combo = 0;
        s.timer = Math.max(0.2, s.timer - 1.2);
        audio.playTap(230);
      }
    }
    s.lives = s.timer > 16 ? 3 : s.timer > 8 ? 2 : 1;
  },
  render(ctx, s) {
    const bg = ctx.createRadialGradient(PACK_W / 2, PACK_H / 2, 30, PACK_W / 2, PACK_H / 2, 340);
    bg.addColorStop(0, '#1D2047');
    bg.addColorStop(1, '#090B1A');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, PACK_W, PACK_H);
    drawMagicCircle(ctx, PACK_W / 2, PACK_H / 2, 185, s.elapsed * 0.4, '#38BDF8', 0.16);
    drawFloatingEmbers(ctx, PACK_W, PACK_H, s.elapsed, 14, '#7DD3FC', 42);

    // Highlight active row rail
    const ry = 82 + s.selectedRow * 72;
    drawBeveledTile(ctx, 114, ry - 4, 332, 68, 14, 'rgba(56, 189, 248, 0.16)', 'rgba(56, 189, 248, 0.06)', '#38BDF8');

    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const x = 148 + c * 74;
        const y = 82 + r * 72;
        const v = s.grid[r][c];
        drawBeveledTile(ctx, x, y, 64, 60, 12, '#1E2448', '#12152E', 'rgba(148,163,184,0.28)');
        const bob = Math.sin(s.elapsed * 3.2 + r + c) * 2;
        drawGlowCircle(ctx, x + 32, y + 30 + bob, 22, PRISM_COLS[v] + '44', 'rgba(0,0,0,0)');
        drawFacetedGem(ctx, x + 32, y + 30 + bob, 16, PRISM_COLS[v], '#FFFFFF', '#0F172A');
      }
    }

    drawGaugeBar(ctx, 130, 28, 300, 16, s.timer / s.maxTimer, s.timer < 7 ? '#F43F5E' : '#38BDF8');
    ctx.fillStyle = '#E0F2FE';
    ctx.font = '800 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`ỔN ĐỊNH LĂNG KÍNH: ${s.timer.toFixed(1)}s · TRƯỢT HÀNG ${s.selectedRow + 1}`, PACK_W / 2, 60);
    drawVignette(ctx, PACK_W, PACK_H, 0.3);
  },
  getHud: (s) => ({
    score: s.score,
    combo: s.combo,
    lives: s.lives,
    maxLives: s.maxLives,
    metricLabel: 'Chuỗi phá',
    metricValue: `${s.clears} lần`,
    dangerText: s.timer < 7 ? 'SẮP CẠN GIỜ!' : undefined,
  }),
};

/* ============================================================================
 * #43. ĐOÀN THUYỀN MÂY HỘ TỐNG (sky-convoy)
 * Escort cloud-galleon across 3 sky altitudes, fire wind cannons at sky-pirates
 * ========================================================================== */
interface SkyThreat {
  id: number;
  lane: number; // 0..2
  x: number;
  vx: number;
  hp: number;
  kind: 'pirate' | 'mine' | 'crate';
}

interface SkyShot {
  x: number;
  y: number;
  lane: number;
}

interface SkyConvoyState extends Pack30BaseState {
  lane: number;
  visualY: number;
  threats: SkyThreat[];
  shots: SkyShot[];
  spawnTimer: number;
  fireCd: number;
  nextId: number;
  distance: number;
}

const SKY_LANES = [125, 225, 325] as const;

export const skyConvoyGame: Pack30GameDef<SkyConvoyState> = {
  id: 'sky-convoy',
  number: 43,
  title: 'Đoàn Thuyền Mây Hộ Tống',
  category: 'strategy',
  categoryLabel: 'Chiến thuật',
  difficulty: 'Vừa',
  rule5s: 'Đổi 3 tầng mây (↑/↓ hoặc 1-3) và bắn đại bác gió (Space) tiêu diệt tàu cướp biển & thủy lôi trời!',
  twist: 'Nhặt rương vàng trên mây để nạp điểm thưởng, nhưng để tàu địch húc trúng thân thuyền sẽ mất 1 tim!',
  controlsPc: '↑/↓ hoặc 1-3 đổi tầng mây · Space / Click bắn đại bác',
  controlsMobile: 'Chạm trực tiếp vào tầng mây để bay tới & khai hỏa',
  theme: 'light',
  bgHex: '#DCEFFC',
  surfaceHex: '#F3FAFF',
  borderHex: '#9AC6E6',
  accentHex: '#0284C7',
  textHex: '#12283A',
  mutedHex: '#476A85',
  mobilePad: 'dpad',
  init(rng) {
    return {
      score: 0,
      combo: 0,
      lives: 3,
      maxLives: 3,
      over: false,
      overReason: '',
      rng,
      elapsed: 0,
      lane: 1,
      visualY: SKY_LANES[1],
      threats: [{ id: 1, lane: 1, x: 500, vx: -105, hp: 1, kind: 'pirate' }],
      shots: [],
      spawnTimer: 1.0,
      fireCd: 0,
      nextId: 2,
      distance: 0,
    };
  },
  step(s, dt, input, juice, audio) {
    s.elapsed += dt;
    s.distance += dt * 32;
    s.fireCd = Math.max(0, s.fireCd - dt);

    if (input.justPressed.has('ArrowUp') || input.justPressed.has('KeyW')) s.lane = Math.max(0, s.lane - 1);
    if (input.justPressed.has('ArrowDown') || input.justPressed.has('KeyS')) s.lane = Math.min(2, s.lane + 1);
    if (input.justPressed.has('Digit1')) s.lane = 0;
    if (input.justPressed.has('Digit2')) s.lane = 1;
    if (input.justPressed.has('Digit3')) s.lane = 2;
    if (input.justClicked) {
      s.lane = input.pointerY < 175 ? 0 : input.pointerY < 275 ? 1 : 2;
    }

    s.visualY += (SKY_LANES[s.lane] - s.visualY) * (1 - Math.exp(-14 * dt));

    if ((input.justPressed.has('Space') || input.justClicked) && s.fireCd <= 0) {
      s.fireCd = 0.24;
      s.shots.push({ x: 132, y: s.visualY, lane: s.lane });
      juice.smokePuff(132, s.visualY, '#F8FAFC', 3, 40);
      audio.playTap(410);
    }

    s.spawnTimer -= dt;
    if (s.spawnTimer <= 0) {
      s.spawnTimer = Math.max(0.45, 1.12 - s.elapsed * 0.012);
      const roll = s.rng();
      const kind: SkyThreat['kind'] = roll < 0.2 ? 'crate' : roll < 0.55 ? 'mine' : 'pirate';
      s.threats.push({
        id: s.nextId++,
        lane: Math.floor(s.rng() * 3),
        x: PACK_W + 26,
        vx: -(115 + Math.min(140, s.elapsed * 2.2)),
        hp: kind === 'pirate' ? 2 : 1,
        kind,
      });
    }

    const activeShots: SkyShot[] = [];
    for (const sh of s.shots) {
      sh.x += 480 * dt;
      if (sh.x > PACK_W + 20) continue;
      let hit = false;
      for (const th of s.threats) {
        if (th.kind === 'crate' || th.hp <= 0) continue;
        if (th.lane === sh.lane && Math.abs(th.x - sh.x) < 26) {
          th.hp -= 1;
          hit = true;
          juice.sparkBurst(th.x, SKY_LANES[th.lane], '#F97316', 10, 175, 40);
          if (th.hp <= 0) {
            s.combo += 1;
            const pts = 70 + s.combo * 14;
            s.score += pts;
            juice.starBurst(th.x, SKY_LANES[th.lane], '#FACC15', 10, 180);
            juice.popup(th.x, SKY_LANES[th.lane] - 18, `+${pts}`, '#0369A1');
            audio.playScore(s.combo);
          } else {
            audio.playTap(300);
          }
          break;
        }
      }
      if (!hit) activeShots.push(sh);
    }
    s.shots = activeShots;

    const kept: SkyThreat[] = [];
    for (const th of s.threats) {
      if (th.hp <= 0) continue;
      if (s.over) {
        kept.push(th);
        continue;
      }
      th.x += th.vx * dt;
      if (th.lane === s.lane && Math.abs(th.x - 98) < 34) {
        if (th.kind === 'crate') {
          s.combo += 1;
          const pts = 110 + s.combo * 15;
          s.score += pts;
          juice.starBurst(th.x, SKY_LANES[th.lane], '#FACC15', 12, 180);
          juice.popup(th.x, SKY_LANES[th.lane] - 18, `RƯƠNG +${pts}`, '#B45309');
          audio.playScore(s.combo);
        } else {
          s.lives = Math.max(0, s.lives - 1);
          s.combo = 0;
          juice.addShake(11);
          juice.addFlash('#EF4444', 0.28);
          juice.popup(100, s.visualY - 22, 'TRÚNG ĐÒN! -1', '#DC2626');
          audio.playHurt();
          if (s.lives <= 0) {
            s.over = true;
            s.overReason = `Đoàn thuyền mây bị hư hại sau hải trình ${Math.floor(s.distance)} hải lý.`;
          }
        }
        continue;
      }
      if (th.x > -36) kept.push(th);
    }
    s.threats = kept;
  },
  render(ctx, s) {
    const sky = ctx.createLinearGradient(0, 0, 0, PACK_H);
    sky.addColorStop(0, '#7DD3FC');
    sky.addColorStop(0.55, '#BAE6FD');
    sky.addColorStop(1, '#F0F9FF');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, PACK_W, PACK_H);
    drawSunShafts(ctx, PACK_W, PACK_H, s.elapsed, 'rgba(255, 255, 255, 0.25)', 3);

    // Drifting puffy clouds
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    for (let i = 0; i < 6; i++) {
      const cx = PACK_W - (((s.elapsed * (28 + i * 9) + i * 115) % (PACK_W + 140)) - 70);
      const cy = 58 + (i % 3) * 126;
      ctx.beginPath();
      ctx.arc(cx, cy, 22, 0, Math.PI * 2);
      ctx.arc(cx + 18, cy - 6, 18, 0, Math.PI * 2);
      ctx.arc(cx + 34, cy + 2, 16, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3 altitude wind lanes
    for (let i = 0; i < 3; i++) {
      ctx.strokeStyle = i === s.lane ? 'rgba(2, 132, 199, 0.28)' : 'rgba(2, 132, 199, 0.09)';
      ctx.lineWidth = i === s.lane ? 2.5 : 1.2;
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.moveTo(20, SKY_LANES[i]);
      ctx.lineTo(PACK_W - 20, SKY_LANES[i]);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Player golden cloud-galleon
    const bob = Math.sin(s.elapsed * 5) * 3;
    ctx.save();
    ctx.translate(98, s.visualY + bob);
    // Airship balloon canopy
    drawBeveledTile(ctx, -28, -32, 56, 22, 11, '#F59E0B', '#B45309', '#FEF08A');
    // Wooden ship hull
    ctx.fillStyle = '#78350F';
    ctx.beginPath();
    ctx.moveTo(-26, -2);
    ctx.lineTo(30, -2);
    ctx.lineTo(20, 14);
    ctx.lineTo(-20, 14);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#FDE68A';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // Brass nose cannon
    ctx.fillStyle = '#334155';
    ctx.fillRect(24, -4, 14, 7);
    ctx.restore();

    // Cannonballs
    for (const sh of s.shots) {
      drawGlowCircle(ctx, sh.x, sh.y, 14, 'rgba(251, 191, 36, 0.5)', 'rgba(0,0,0,0)');
      ctx.fillStyle = '#1E293B';
      ctx.beginPath();
      ctx.arc(sh.x, sh.y, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Threats
    for (const th of s.threats) {
      const ty = SKY_LANES[th.lane] + Math.sin(s.elapsed * 4 + th.id) * 4;
      if (th.kind === 'crate') {
        drawBeveledTile(ctx, th.x - 15, ty - 14, 30, 28, 6, '#F59E0B', '#B45309', '#FEF08A');
        ctx.fillStyle = '#FEF9C3';
        ctx.font = '900 13px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('+2', th.x, ty + 4);
      } else if (th.kind === 'mine') {
        ctx.fillStyle = '#334155';
        ctx.strokeStyle = '#EF4444';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(th.x, ty, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#EF4444';
        ctx.beginPath();
        ctx.arc(th.x, ty, 5 + Math.sin(s.elapsed * 12) * 1.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        drawBeveledTile(ctx, th.x - 24, ty - 18, 48, 22, 8, '#DC2626', '#7F1D1D', '#FCA5A5');
        ctx.fillStyle = '#1E293B';
        ctx.fillRect(th.x - 18, ty + 4, 36, 10);
      }
    }

    drawVignette(ctx, PACK_W, PACK_H, 0.14);
  },
  getHud: (s) => ({
    score: s.score,
    combo: s.combo,
    lives: s.lives,
    maxLives: s.maxLives,
    metricLabel: 'Hải trình',
    metricValue: `${Math.floor(s.distance)} hải lý`,
  }),
};

/* ============================================================================
 * #44. CHUÔNG CHÙA VANG VỌNG (bell-echo)
 * 4 ancient bronze bells: strike right as converging golden echo rings kiss the rim
 * ========================================================================== */
interface BellEchoRing {
  id: number;
  bell: number; // 0..3
  radius: number; // shrinks from 92 -> 24
  gold: boolean;
}

interface BellEchoState extends Pack30BaseState {
  rings: BellEchoRing[];
  bellRecoil: number[];
  spawnTimer: number;
  serenity: number; // 0..100
  nextId: number;
}

const BELL_POS: ReadonlyArray<[number, number]> = [
  [168, 148],
  [392, 148],
  [168, 304],
  [392, 304],
];

export const bellEchoGame: Pack30GameDef<BellEchoState> = {
  id: 'bell-echo',
  number: 44,
  title: 'Chuông Chùa Vang Vọng',
  category: 'rhythm',
  categoryLabel: 'Nhịp điệu',
  difficulty: 'Thử thách',
  rule5s: 'Gõ phím 1–4 (hoặc D/F/J/K / Click chuông) đúng lúc vòng sóng vàng thu hẹp chạm vành chuông đồng!',
  twist: 'Gõ quá sớm hay để lỡ nhịp sẽ làm tán loạn Thanh Âm — tụt về 0% buổi lễ sẽ kết thúc!',
  controlsPc: 'Phím 1–4 hoặc D / F / J / K hoặc Click trực tiếp 4 quả chuông',
  controlsMobile: 'Chạm trực tiếp vào quả chuông phát sáng hoặc bấm 1–4',
  theme: 'dark',
  bgHex: '#101424',
  surfaceHex: '#1A2038',
  borderHex: '#35406B',
  accentHex: '#F59E0B',
  textHex: '#FEF7E6',
  mutedHex: '#A7B1D1',
  mobilePad: 'lanes4',
  init(rng) {
    return {
      score: 0,
      combo: 0,
      lives: 3,
      maxLives: 3,
      over: false,
      overReason: '',
      rng,
      elapsed: 0,
      rings: [{ id: 1, bell: 0, radius: 88, gold: false }],
      bellRecoil: [0, 0, 0, 0],
      spawnTimer: 0.72,
      serenity: 70,
      nextId: 2,
    };
  },
  step(s, dt, input, juice, audio) {
    s.elapsed += dt;
    for (let i = 0; i < 4; i++) s.bellRecoil[i] = Math.max(0, s.bellRecoil[i] - dt * 5.2);

    s.spawnTimer -= dt;
    if (s.spawnTimer <= 0) {
      s.spawnTimer = Math.max(0.36, 0.78 - s.elapsed * 0.008);
      s.rings.push({
        id: s.nextId++,
        bell: Math.floor(s.rng() * 4),
        radius: 96,
        gold: s.rng() < 0.24,
      });
    }

    const strikes: number[] = [];
    if (input.justPressed.has('Digit1') || input.justPressed.has('KeyD')) strikes.push(0);
    if (input.justPressed.has('Digit2') || input.justPressed.has('KeyF')) strikes.push(1);
    if (input.justPressed.has('Digit3') || input.justPressed.has('KeyJ')) strikes.push(2);
    if (input.justPressed.has('Digit4') || input.justPressed.has('KeyK')) strikes.push(3);
    if (input.justClicked) {
      let best = -1;
      let bd = 72;
      for (let i = 0; i < 4; i++) {
        const d = Math.hypot(input.pointerX - BELL_POS[i][0], input.pointerY - BELL_POS[i][1]);
        if (d < bd) { bd = d; best = i; }
      }
      if (best >= 0) strikes.push(best);
    }

    for (const b of strikes) {
      s.bellRecoil[b] = 1;
      const [bx, by] = BELL_POS[b];
      const idx = s.rings.findIndex((r) => r.bell === b && Math.abs(r.radius - 30) <= 18);
      if (idx >= 0) {
        const ring = s.rings[idx];
        const perf = Math.abs(ring.radius - 30) <= 8;
        s.rings.splice(idx, 1);
        s.combo += 1;
        s.serenity = Math.min(100, s.serenity + (perf ? 10 : 5));
        const pts = (ring.gold ? 95 : 50) * (perf ? 2 : 1) + s.combo * 8;
        s.score += pts;
        juice.ring(bx, by, ring.gold ? '#FDE047' : '#38BDF8', 68);
        juice.starBurst(bx, by, '#FDE047', perf ? 14 : 8, 190);
        if (perf) juice.addZoom(0.014);
        juice.popup(bx, by - 26, perf ? `ĐẠI HỒNG CHUNG +${pts}` : `+${pts}`, '#FDE047');
        audio.playScore(s.combo);
      } else {
        s.combo = 0;
        s.serenity -= 12;
        juice.smokePuff(bx, by, '#94A3B8', 4, 40);
        audio.playTap(150);
      }
    }

    const shrinkSpeed = 48 + Math.min(46, s.elapsed * 0.85);
    s.rings = s.rings.filter((r) => {
      r.radius -= shrinkSpeed * dt;
      if (r.radius < 12) {
        s.combo = 0;
        s.serenity -= 16;
        juice.addShake(6);
        audio.playHurt();
        return false;
      }
      return true;
    });

    s.lives = s.serenity > 66 ? 3 : s.serenity > 33 ? 2 : s.serenity > 0 ? 1 : 0;
    if (s.serenity <= 0) {
      s.serenity = 0;
      s.lives = 0;
      s.over = true;
      s.overReason = 'Hòa âm chuông chùa đã bị đứt quãng!';
    }
  },
  render(ctx, s) {
    const bg = ctx.createRadialGradient(PACK_W / 2, PACK_H / 2, 20, PACK_W / 2, PACK_H / 2, 340);
    bg.addColorStop(0, '#1F2544');
    bg.addColorStop(1, '#090C19');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, PACK_W, PACK_H);

    drawCornerLantern(ctx, 36, 56, s.elapsed, 0.2, '#F59E0B');
    drawCornerLantern(ctx, PACK_W - 36, 56, s.elapsed, 1.8, '#F59E0B');
    drawFloatingEmbers(ctx, PACK_W, PACK_H, s.elapsed, 16, '#FDE047', 44);

    for (let i = 0; i < 4; i++) {
      const [bx, by] = BELL_POS[i];
      const rec = s.bellRecoil[i];
      drawGlowCircle(ctx, bx, by, 44 + rec * 16, 'rgba(245, 158, 11, 0.28)', 'rgba(0,0,0,0)');

      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(Math.sin(rec * Math.PI * 3) * 0.14);
      ctx.scale(1 + rec * 0.12, 1 - rec * 0.08);
      // Bronze temple bell dome
      const g = ctx.createRadialGradient(-6, -8, 3, 0, 0, 30);
      g.addColorStop(0, '#FEF08A');
      g.addColorStop(0.55, '#D97706');
      g.addColorStop(1, '#78350F');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FDE68A';
      ctx.lineWidth = 2.6;
      ctx.stroke();

      ctx.fillStyle = '#451A03';
      ctx.font = '900 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(['D / 1', 'F / 2', 'J / 3', 'K / 4'][i], 0, 5);
      ctx.restore();
    }

    // Converging echo rings
    for (const r of s.rings) {
      const [bx, by] = BELL_POS[r.bell];
      const inZone = Math.abs(r.radius - 30) <= 14;
      ctx.strokeStyle = inZone ? '#FEF08A' : r.gold ? '#F59E0B' : '#38BDF8';
      ctx.lineWidth = inZone ? 4.2 : 2.8;
      ctx.beginPath();
      ctx.arc(bx, by, r.radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    drawGaugeBar(ctx, 130, 22, 300, 14, s.serenity / 100, s.serenity < 30 ? '#F43F5E' : '#F59E0B');
    ctx.fillStyle = '#FEF3C7';
    ctx.font = '800 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`THANH ÂM CHUÔNG CHÙA: ${Math.round(s.serenity)}%`, PACK_W / 2, 52);
    drawVignette(ctx, PACK_W, PACK_H, 0.34);
  },
  getHud: (s) => ({
    score: s.score,
    combo: s.combo,
    lives: s.lives,
    maxLives: s.maxLives,
    metricLabel: 'Thanh âm',
    metricValue: `${Math.round(s.serenity)}%`,
    dangerText: s.serenity < 28 ? 'LẠC NHỊP!' : undefined,
  }),
};

/* ============================================================================
 * #45. THỢ MỎ HỔ PHÁCH SÂU THẲM (amber-miner)
 * Steer subterranean drill downward collecting amber veins & O2 while dodging lava
 * ========================================================================== */
interface MineNode {
  id: number;
  x: number;
  y: number;
  r: number;
  kind: 'amber' | 'o2' | 'lava';
}

interface AmberMinerState extends Pack30BaseState {
  dx: number;
  vx: number;
  depth: number;
  oxygen: number; // 0..100
  nodes: MineNode[];
  spawnTimer: number;
  invuln: number;
  nextId: number;
}

export const amberMinerGame: Pack30GameDef<AmberMinerState> = {
  id: 'amber-miner',
  number: 45,
  title: 'Thợ Mỏ Hổ Phách Sâu Thẳm',
  category: 'roguelike',
  categoryLabel: 'Roguelike',
  difficulty: 'Thử thách',
  rule5s: 'Lái mũi khoan đào sâu thu thập khối Hổ Phách vàng và bình Oxy xanh, né hốc dung nham đỏ!',
  twist: 'Càng xuống sâu mũi khoan càng nhanh và Oxy cạn gấp bội — cạn Oxy hoặc vỡ vỏ khoan là dừng cuộc!',
  controlsPc: 'A/D hoặc ←/→ hoặc Di chuột lái mũi khoan',
  controlsMobile: 'Chạm kéo hoặc bấm Trái / Phải để lái mũi khoan',
  theme: 'dark',
  bgHex: '#1A110C',
  surfaceHex: '#281A12',
  borderHex: '#523422',
  accentHex: '#F59E0B',
  textHex: '#FEF3C7',
  mutedHex: '#C7A98B',
  mobilePad: 'lr-action',
  actionLabel: 'Tăng Tốc',
  init(rng) {
    return {
      score: 0,
      combo: 0,
      lives: 3,
      maxLives: 3,
      over: false,
      overReason: '',
      rng,
      elapsed: 0,
      dx: PACK_W / 2,
      vx: 0,
      depth: 0,
      oxygen: 100,
      nodes: [
        { id: 1, x: 220, y: 270, r: 16, kind: 'amber' },
        { id: 2, x: 350, y: 340, r: 18, kind: 'lava' },
      ],
      spawnTimer: 0.5,
      invuln: 0,
      nextId: 3,
    };
  },
  step(s, dt, input, juice, audio) {
    s.elapsed += dt;
    s.invuln = Math.max(0, s.invuln - dt);

    const boost = input.keys.has('Space') ? 1.45 : 1;
    const drillSpeed = (145 + Math.min(140, s.elapsed * 2.4)) * boost;
    s.depth += drillSpeed * dt * 0.18;
    s.oxygen -= (8.2 + Math.min(5.5, s.elapsed * 0.08)) * dt;
    if (s.oxygen <= 0) {
      s.oxygen = 0;
      s.lives = 0;
      s.over = true;
      s.overReason = `Cạn kiệt Oxy ở độ sâu ${Math.floor(s.depth)}m dưới lòng đất!`;
      audio.playHurt();
      return;
    }

    const prevX = s.dx;
    const dir = (input.keys.has('ArrowRight') || input.keys.has('KeyD') ? 1 : 0) -
      (input.keys.has('ArrowLeft') || input.keys.has('KeyA') ? 1 : 0);
    if (dir !== 0) s.dx += dir * 285 * dt;
    else if (input.pointerDown) s.dx += (input.pointerX - s.dx) * (1 - Math.exp(-14 * dt));
    s.dx = clamp(s.dx, 46, PACK_W - 46);
    s.vx = (s.dx - prevX) / Math.max(0.001, dt);

    s.spawnTimer -= dt;
    if (s.spawnTimer <= 0) {
      s.spawnTimer = Math.max(0.28, 0.62 - s.elapsed * 0.006);
      const r = s.rng();
      const kind: MineNode['kind'] = r < 0.2 ? 'o2' : r < 0.56 ? 'amber' : 'lava';
      s.nodes.push({
        id: s.nextId++,
        x: 54 + s.rng() * (PACK_W - 108),
        y: PACK_H + 26,
        r: kind === 'lava' ? 20 : 16,
        kind,
      });
    }

    const drillY = 128;
    s.nodes = s.nodes.filter((n) => {
      if (s.over) return true;
      n.y -= drillSpeed * dt;
      if (Math.hypot(n.x - s.dx, n.y - drillY) < n.r + 16) {
        if (n.kind === 'amber') {
          s.combo += 1;
          const pts = 65 + s.combo * 12;
          s.score += pts;
          juice.starBurst(n.x, n.y, '#F59E0B', 11, 180);
          juice.popup(n.x, n.y - 12, `+${pts}`, '#FDE047');
          audio.playScore(s.combo);
        } else if (n.kind === 'o2') {
          s.oxygen = Math.min(100, s.oxygen + 36);
          s.score += 45;
          juice.ring(n.x, n.y, '#38BDF8', 46);
          juice.popup(n.x, n.y - 12, '+36% OXY', '#7DD3FC');
          audio.playParry();
        } else if (s.invuln <= 0) {
          s.lives = Math.max(0, s.lives - 1);
          s.combo = 0;
          s.invuln = 1.0;
          juice.addShake(11);
          juice.addFlash('#EF4444', 0.3);
          juice.sparkBurst(s.dx, drillY, '#F97316', 16, 230, 80);
          audio.playHurt();
          if (s.lives <= 0) {
            s.over = true;
            s.overReason = `Mũi khoan tan chảy trong túi dung nham ở độ sâu ${Math.floor(s.depth)}m!`;
          }
        }
        return false;
      }
      return n.y > -32;
    });
  },
  render(ctx, s) {
    const bg = ctx.createLinearGradient(0, 0, 0, PACK_H);
    bg.addColorStop(0, '#2C1A10');
    bg.addColorStop(1, '#120905');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, PACK_W, PACK_H);

    // Scrolling sedimentary rock strata lines
    ctx.strokeStyle = 'rgba(217, 119, 6, 0.12)';
    ctx.lineWidth = 2;
    const off = (s.depth * 18) % 56;
    for (let y = -off; y < PACK_H + 56; y += 56) {
      ctx.beginPath();
      ctx.moveTo(26, y);
      ctx.lineTo(PACK_W - 26, y + 12);
      ctx.stroke();
    }

    // Cavern stone sidewalls
    ctx.fillStyle = '#0D0603';
    ctx.fillRect(0, 0, 26, PACK_H);
    ctx.fillRect(PACK_W - 26, 0, 26, PACK_H);

    drawAtmosphericMist(ctx, PACK_W, PACK_H, s.elapsed, 'rgba(251, 146, 60, 0.05)', 2);

    // Nodes
    for (const n of s.nodes) {
      if (n.kind === 'amber') {
        drawGlowCircle(ctx, n.x, n.y, 26, 'rgba(245, 158, 11, 0.4)', 'rgba(0,0,0,0)');
        drawFacetedGem(ctx, n.x, n.y, n.r, '#F59E0B', '#FEF08A', '#92400E');
      } else if (n.kind === 'o2') {
        drawGlowCircle(ctx, n.x, n.y, 24, 'rgba(56, 189, 248, 0.42)', 'rgba(0,0,0,0)');
        drawBeveledTile(ctx, n.x - 12, n.y - 16, 24, 32, 8, '#38BDF8', '#0284C7', '#E0F2FE');
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '900 10px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('O₂', n.x, n.y + 4);
      } else {
        drawGlowCircle(ctx, n.x, n.y, 32, 'rgba(239, 68, 68, 0.45)', 'rgba(0,0,0,0)');
        ctx.fillStyle = '#991B1B';
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
        ctx.fill();
        drawFlame(ctx, n.x, n.y + 2, 13, s.elapsed * 1.4 + n.id);
      }
    }

    // Steampunk subterranean drill pod
    const drillY = 128;
    const tilt = clamp(-s.vx * 0.0008, -0.35, 0.35);
    const blink = s.invuln > 0 && Math.sin(s.elapsed * Math.PI * 5) > 0;
    ctx.save();
    ctx.translate(s.dx, drillY);
    ctx.rotate(tilt);
    drawGlowCircle(ctx, 0, 14, 34, 'rgba(251, 191, 36, 0.25)', 'rgba(0,0,0,0)');
    // Spinning drill cone pointing down
    ctx.fillStyle = '#CBD5E1';
    ctx.beginPath();
    ctx.moveTo(-13, 6);
    ctx.lineTo(13, 6);
    ctx.lineTo(0, 28);
    ctx.closePath();
    ctx.fill();
    // Drill spirals
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 2;
    const phase = (s.elapsed * 18) % 6;
    ctx.beginPath();
    ctx.moveTo(-9, 10 + phase * 0.5);
    ctx.lineTo(9, 14 + phase * 0.5);
    ctx.stroke();
    // Brass armored pod
    drawBeveledTile(ctx, -16, -18, 32, 26, 8, blink ? '#FCA5A5' : '#D97706', '#78350F', '#FEF08A');
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.arc(0, -6, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    drawGaugeBar(ctx, 130, 16, 300, 14, s.oxygen / 100, s.oxygen < 28 ? '#EF4444' : '#38BDF8');
    ctx.fillStyle = '#E0F2FE';
    ctx.font = '800 10.5px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`OXY KHOAN: ${Math.ceil(s.oxygen)}% · ĐỘ SÂU ${Math.floor(s.depth)}m`, PACK_W / 2, 43);
    drawVignette(ctx, PACK_W, PACK_H, 0.36);
  },
  getHud: (s) => ({
    score: s.score,
    combo: s.combo,
    lives: s.lives,
    maxLives: s.maxLives,
    metricLabel: 'Độ sâu · O₂',
    metricValue: `${Math.floor(s.depth)}m · ${Math.ceil(s.oxygen)}%`,
    dangerText: s.oxygen < 26 ? 'THIẾU OXY!' : undefined,
  }),
};

export const EXPANSION_PACK_C: Pack30GameDef<any>[] = [
  bambooArcheryGame,
  prismShiftGame,
  skyConvoyGame,
  bellEchoGame,
  amberMinerGame,
];
