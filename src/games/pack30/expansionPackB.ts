import {
  drawAtmosphericMist,
  drawBeveledTile,
  drawCornerLantern,
  drawEnergyBeam,
  drawFacetedGem,
  drawFlame,
  drawGaugeBar,
  drawGlowCircle,
  drawLightningArc,
  drawPaperGrain,
  drawStarfield,
  drawVignette,
} from '../../core/gfx';
import { PACK_H, PACK_W, type Pack30BaseState, type Pack30GameDef } from './types';

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/* ============================================================================
 * #36. ĐẤU SĨ BÓNG TRĂNG (moon-duelist) — Action
 * ========================================================================== */
interface MoonFoe {
  x: number;
  stance: 'high' | 'low';
  speed: number;
  feints: boolean;
  feinted: boolean;
  defeated: boolean;
}

interface MoonDuelistState extends Pack30BaseState {
  stance: 'high' | 'low';
  slashTimer: number;
  dashCd: number;
  foe: MoonFoe;
  kills: number;
  nextSpawn: number;
}

const DUEL_HERO_X = 148;
const DUEL_FLOOR_Y = 330;

function makeMoonFoe(rng: () => number, kills: number): MoonFoe {
  const isMaster = kills > 0 && (kills + 1) % 4 === 0;
  return {
    x: PACK_W + 24,
    stance: rng() < 0.5 ? 'high' : 'low',
    speed: 175 + Math.min(185, kills * 12) + (isMaster ? 22 : 0),
    feints: isMaster,
    feinted: false,
    defeated: false,
  };
}

export const moonDuelistGame: Pack30GameDef<MoonDuelistState> = {
  id: 'moon-duelist',
  number: 36,
  title: 'Đấu Sĩ Bóng Trăng',
  category: 'action',
  categoryLabel: 'Hành động',
  difficulty: 'Cao thủ',
  rule5s: 'Đọc thế kiếm kẻ địch đang lao tới — nhấn W/Lên đỡ THƯỢNG hoặc S/Xuống đỡ HẠ đúng vùng giao kiếm!',
  twist: 'Mỗi tên địch thứ 4 là Kiếm Sư Song Đao sẽ đổi thế bất ngờ giữa đường; nhấn Space tung Lướt Bóng xuyên phá!',
  controlsPc: 'W/Lên: Thế Thượng · S/Xuống: Thế Hạ · Space: Lướt Bóng (hồi 6s)',
  controlsMobile: 'Chạm nửa trên màn hình (Thượng) hoặc nửa dưới (Hạ)',
  theme: 'dark',
  bgHex: '#180E17',
  surfaceHex: '#251523',
  borderHex: '#4C2847',
  accentHex: '#F43F5E',
  textHex: '#FFF1F2',
  mutedHex: '#CFA6BC',
  mobilePad: 'action2',
  actionLabel: 'Thế Thượng',
  secondaryLabel: 'Thế Hạ',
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
      stance: 'high',
      slashTimer: 0,
      dashCd: 0,
      foe: makeMoonFoe(rng, 0),
      kills: 0,
      nextSpawn: 0,
    };
  },
  step(s, dt, input, juice, audio) {
    s.elapsed += dt;
    if (s.slashTimer > 0) s.slashTimer = Math.max(0, s.slashTimer - dt);
    if (s.dashCd > 0) s.dashCd = Math.max(0, s.dashCd - dt);

    let strikeStance: 'high' | 'low' | null = null;
    if (
      input.justPressed.has('KeyW') ||
      input.justPressed.has('ArrowUp') ||
      input.justPressed.has('ArrowLeft') ||
      input.justPressed.has('KeyA')
    ) {
      strikeStance = 'high';
    } else if (
      input.justPressed.has('KeyS') ||
      input.justPressed.has('ArrowDown') ||
      input.justPressed.has('ArrowRight') ||
      input.justPressed.has('KeyD')
    ) {
      strikeStance = 'low';
    } else if (input.justClicked) {
      strikeStance = input.pointerY < PACK_H * 0.5 ? 'high' : 'low';
    }

    // Shadow Dash ultimate ([Space], 6s cooldown)
    if (input.justPressed.has('Space') && s.dashCd <= 0 && !s.foe.defeated) {
      s.dashCd = 6;
      s.slashTimer = 0.25;
      s.foe.defeated = true;
      s.kills += 1;
      s.combo += 1;
      const pts = 140 + s.combo * 20;
      s.score += pts;
      s.nextSpawn = 0.45;
      juice.sparkBurst(s.foe.x, DUEL_FLOOR_Y - 38, '#F43F5E', 20, 260, 80);
      juice.addFlash('#F43F5E', 0.2);
      juice.addHitstop(0.045);
      juice.popup(s.foe.x, DUEL_FLOOR_Y - 76, `LƯỚT BÓNG! +${pts}`, '#FDA4AF');
      audio.playFanfare();
    }

    if (strikeStance) {
      s.stance = strikeStance;
      s.slashTimer = 0.2;
      if (!s.foe.defeated) {
        const dist = s.foe.x - DUEL_HERO_X;
        if (dist >= 24 && dist <= 128) {
          if (strikeStance === s.foe.stance) {
            // Perfect counter finisher!
            const perfect = dist <= 78;
            s.foe.defeated = true;
            s.kills += 1;
            s.combo += 1;
            const pts = (perfect ? 150 : 100) + s.combo * 22 + (s.foe.feints ? 60 : 0);
            s.score += pts;
            s.nextSpawn = 0.48;
            juice.sparkBurst(DUEL_HERO_X + 44, DUEL_FLOOR_Y - (strikeStance === 'high' ? 54 : 18), '#FDE047', 22, 270, 90);
            juice.ring(DUEL_HERO_X + 44, DUEL_FLOOR_Y - 38, '#F43F5E', 58);
            juice.addHitstop(0.05);
            juice.addShake(6);
            juice.popup(DUEL_HERO_X + 54, DUEL_FLOOR_Y - 82, perfect ? `PHẢN ĐÒN HOÀN HẢO! +${pts}` : `CHẶN ĐÒN! +${pts}`, '#FEF08A');
            audio.playParry();
          } else {
            // Wrong stance clash!
            s.lives -= 1;
            s.combo = 0;
            s.foe.defeated = true;
            s.nextSpawn = 0.65;
            juice.addShake(10);
            juice.addFlash('#EF4444', 0.28);
            juice.popup(DUEL_HERO_X + 20, DUEL_FLOOR_Y - 70, 'SAI THẾ KIẾM! -1 HP', '#FCA5A5');
            audio.playHurt();
            if (s.lives <= 0) {
              s.over = true;
              s.overReason = `Đỡ nhầm thế kiếm trước đối thủ thứ ${s.kills + 1}.`;
              return;
            }
          }
        } else {
          audio.playTap(300);
        }
      }
    }

    if (s.foe.defeated) {
      s.nextSpawn -= dt;
      if (s.nextSpawn <= 0) {
        s.foe = makeMoonFoe(s.rng, s.kills);
      }
      return;
    }

    // Move enemy ronin toward hero
    s.foe.x -= s.foe.speed * dt;

    // Master feints stance once at mid-bridge!
    if (s.foe.feints && !s.foe.feinted && s.foe.x < 330) {
      s.foe.feinted = true;
      s.foe.stance = s.foe.stance === 'high' ? 'low' : 'high';
      juice.ring(s.foe.x, DUEL_FLOOR_Y - 40, '#FACC15', 42);
      juice.popup(s.foe.x, DUEL_FLOOR_Y - 86, 'ĐỔI THẾ!', '#FDE047');
      audio.playTap(660);
    }

    // Enemy struck hero without being countered
    if (s.foe.x <= DUEL_HERO_X + 26) {
      s.lives -= 1;
      s.combo = 0;
      s.foe.defeated = true;
      s.nextSpawn = 0.7;
      juice.addShake(11);
      juice.addFlash('#EF4444', 0.3);
      juice.sparkBurst(DUEL_HERO_X + 16, DUEL_FLOOR_Y - 36, '#EF4444', 18, 220, 100);
      juice.popup(DUEL_HERO_X + 12, DUEL_FLOOR_Y - 76, 'CHẬM NHỊP! -1 HP', '#FCA5A5');
      audio.playHurt();
      if (s.lives <= 0) {
        s.over = true;
        s.overReason = `Bị kiếm khách hạ gục trên cầu Trăng Máu sau ${s.kills} trận thắng.`;
      }
    }
  },
  render(ctx, s) {
    // Blood-moon twilight sky
    const sky = ctx.createLinearGradient(0, 0, 0, PACK_H);
    sky.addColorStop(0, '#1C0915');
    sky.addColorStop(0.65, '#321024');
    sky.addColorStop(1, '#120810');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, PACK_W, PACK_H);

    // Giant crimson blood moon
    drawGlowCircle(ctx, 415, 118, 115, 'rgba(244, 63, 94, 0.38)', 'rgba(244, 63, 94, 0)');
    const mg = ctx.createRadialGradient(398, 102, 10, 415, 118, 62);
    mg.addColorStop(0, '#FFE4E6');
    mg.addColorStop(0.55, '#FB7185');
    mg.addColorStop(1, '#BE123C');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(415, 118, 56, 0, Math.PI * 2);
    ctx.fill();

    // Swaying dark bamboo silhouettes in background
    for (let i = 0; i < 8; i++) {
      const bx = 38 + i * 74;
      const sway = Math.sin(s.elapsed * 1.4 + i) * 7;
      ctx.strokeStyle = 'rgba(18, 8, 18, 0.72)';
      ctx.lineWidth = 6 + (i % 2) * 3;
      ctx.beginPath();
      ctx.moveTo(bx, DUEL_FLOOR_Y);
      ctx.quadraticCurveTo(bx + sway * 0.5, 190, bx + sway, 30);
      ctx.stroke();
    }

    drawAtmosphericMist(ctx, PACK_W, PACK_H, s.elapsed, 'rgba(253, 164, 175, 0.08)', 3);

    // Timber cliff bridge floor & railing posts
    drawBeveledTile(ctx, 0, DUEL_FLOOR_Y, PACK_W, PACK_H - DUEL_FLOOR_Y, 0, '#2B1B1D', '#160D0F', '#6B3442');
    for (let x = 28; x < PACK_W; x += 84) {
      ctx.fillStyle = '#4A242E';
      ctx.fillRect(x, DUEL_FLOOR_Y - 22, 8, 22);
    }
    ctx.fillStyle = '#6B3442';
    ctx.fillRect(0, DUEL_FLOOR_Y - 18, PACK_W, 4);

    // Clash zone golden bracket on bridge
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.35)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.strokeRect(DUEL_HERO_X + 26, DUEL_FLOOR_Y - 94, 98, 92);
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(254, 240, 138, 0.65)';
    ctx.font = '800 9.5px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('VÙNG GIAO KIẾM', DUEL_HERO_X + 75, DUEL_FLOOR_Y + 18);

    // Hero Duelist (white-silver haori + crimson scarf + stance katana)
    const hBob = Math.sin(s.elapsed * 5) * 2;
    ctx.save();
    ctx.translate(DUEL_HERO_X, DUEL_FLOOR_Y + hBob);
    // Flowing scarf
    ctx.strokeStyle = '#F43F5E';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-4, -52);
    ctx.quadraticCurveTo(-24, -56 + Math.sin(s.elapsed * 9) * 5, -42, -46);
    ctx.stroke();
    // Body silhouette
    drawBeveledTile(ctx, -14, -54, 28, 44, 7, '#E2E8F0', '#94A3B8', '#FFFFFF');
    // Ronin hat
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.moveTo(-22, -56);
    ctx.lineTo(0, -70);
    ctx.lineTo(22, -56);
    ctx.closePath();
    ctx.fill();
    // Katana in current stance (high or low)
    const high = s.stance === 'high';
    ctx.strokeStyle = high ? '#FDE047' : '#38BDF8';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(10, -34);
    ctx.lineTo(44, high ? -68 : -8);
    ctx.stroke();
    // Slash crescent VFX
    if (s.slashTimer > 0) {
      ctx.strokeStyle = high ? '#FDE047' : '#38BDF8';
      ctx.globalAlpha = s.slashTimer / 0.25;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(16, high ? -52 : -22, 46, -0.8, 0.8);
      ctx.stroke();
    }
    ctx.restore();

    // Approaching Enemy Ronin with bold Stance Telegraph Banner!
    if (!s.foe.defeated) {
      const fx = s.foe.x;
      const fHigh = s.foe.stance === 'high';
      const teleCol = fHigh ? '#FACC15' : '#38BDF8';
      drawGlowCircle(ctx, fx, DUEL_FLOOR_Y - (fHigh ? 58 : 18), 32, fHigh ? 'rgba(250, 204, 21, 0.35)' : 'rgba(56, 189, 248, 0.35)', 'rgba(0,0,0,0)');

      ctx.save();
      ctx.translate(fx, DUEL_FLOOR_Y);
      drawBeveledTile(ctx, -15, -56, 30, 46, 7, s.foe.feints ? '#7C2D12' : '#4C1D95', '#1E1B4B', teleCol);
      // Glowing blade at high or low height
      ctx.strokeStyle = teleCol;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-10, -34);
      ctx.lineTo(-46, fHigh ? -68 : -10);
      ctx.stroke();
      ctx.restore();

      // Explicit Stance Telegraph Label above enemy
      ctx.fillStyle = teleCol;
      ctx.font = '900 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(fHigh ? '▲ THƯỢNG [W]' : '▼ HẠ [S]', fx, DUEL_FLOOR_Y - 84);
      if (s.foe.feints && !s.foe.feinted) {
        ctx.fillStyle = '#FDA4AF';
        ctx.font = '800 10px system-ui, sans-serif';
        ctx.fillText('KIẾM SƯ (SẼ ĐỔI THẾ)', fx, DUEL_FLOOR_Y - 100);
      }
    }

    // Bottom Shadow Dash cooldown readout
    ctx.textAlign = 'left';
    ctx.font = '800 11px system-ui, sans-serif';
    ctx.fillStyle = s.dashCd <= 0 ? '#FDA4AF' : '#94A3B8';
    ctx.fillText(
      s.dashCd <= 0 ? '[SPACE] LƯỚT BÓNG SẴN SÀNG' : `LƯỚT BÓNG HỒI: ${s.dashCd.toFixed(1)}s`,
      18,
      PACK_H - 18,
    );

    drawVignette(ctx, PACK_W, PACK_H, 0.35);
  },
  getHud(s) {
    return {
      score: s.score,
      combo: s.combo,
      lives: s.lives,
      maxLives: s.maxLives,
      metricLabel: 'Hạ gục',
      metricValue: `${s.kills}`,
      dangerText: s.lives === 1 ? 'CẬN TỬ!' : undefined,
    };
  },
};

/* ============================================================================
 * #37. MÊ CUNG BĂNG TRƯỢT (ice-slide-crypt) — Puzzle
 * ========================================================================== */
type IceCell = 0 | 1 | 2 | 3; // 0:ice, 1:pillar, 2:thin-ice, 3:hole

interface IceSlideState extends Pack30BaseState {
  stage: number;
  grid: IceCell[][];
  px: number;
  py: number;
  vpx: number;
  vpy: number;
  goalX: number;
  goalY: number;
  shards: Array<{ x: number; y: number }>;
  frostTimer: number;
  maxFrostTimer: number;
}

const ICE_N = 6;
const ICE_CELL = 54;
const ICE_OX = (PACK_W - ICE_N * ICE_CELL) / 2;
const ICE_OY = 76;

/** Compute deterministic frictionless slide stop position on Ice Grid. */
export function simulateIceSlide(
  grid: IceCell[][],
  sx: number,
  sy: number,
  dx: number,
  dy: number,
): { endX: number; endY: number; path: Array<[number, number]>; fellInHole: boolean } {
  const n = grid.length;
  let x = sx;
  let y = sy;
  const path: Array<[number, number]> = [];
  for (let steps = 0; steps < n; steps++) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx < 0 || nx >= n || ny < 0 || ny >= n) break;
    if (grid[ny][nx] === 1) break;
    x = nx;
    y = ny;
    path.push([x, y]);
    if (grid[y][x] === 3) return { endX: x, endY: y, path, fellInHole: true };
  }
  return { endX: x, endY: y, path, fellInHole: false };
}

function buildIceStage(s: IceSlideState): void {
  const g: IceCell[][] = Array.from({ length: ICE_N }, () => Array<IceCell>(ICE_N).fill(0));
  // Place deterministic pillars with guaranteed open lanes
  const pillarCount = 5 + Math.min(4, s.stage);
  const startX = 0;
  const startY = ICE_N - 1;
  s.px = startX;
  s.py = startY;
  s.vpx = startX;
  s.vpy = startY;

  for (let i = 0; i < pillarCount; i++) {
    const x = Math.floor(s.rng() * ICE_N);
    const y = Math.floor(s.rng() * ICE_N);
    if ((x === startX && y === startY) || (x === startX + 1 && y === startY) || (x === startX && y === startY - 1)) {
      continue;
    }
    g[y][x] = 1;
  }

  // BFS over slide states to pick a genuinely reachable Goal and 2 reachable Shards!
  const visited = new Map<string, number>([[`${startX},${startY}`, 0]]);
  const queue: Array<[number, number]> = [[startX, startY]];
  const dirs: Array<[number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  let head = 0;
  while (head < queue.length) {
    const [cx, cy] = queue[head++];
    const d = visited.get(`${cx},${cy}`) ?? 0;
    for (const [dx, dy] of dirs) {
      const res = simulateIceSlide(g, cx, cy, dx, dy);
      const key = `${res.endX},${res.endY}`;
      if (!visited.has(key)) {
        visited.set(key, d + 1);
        queue.push([res.endX, res.endY]);
      }
    }
  }

  // Pick farthest reachable cell as Goal Portal
  let bestKey = `${ICE_N - 1},0`;
  let bestDist = -1;
  const reachableStops: Array<[number, number]> = [];
  for (const [k, d] of visited.entries()) {
    const [rx, ry] = k.split(',').map(Number);
    if (d > 0) reachableStops.push([rx, ry]);
    if (d > bestDist) {
      bestDist = d;
      bestKey = k;
    }
  }
  const [gx, gy] = bestKey.split(',').map(Number);
  s.goalX = gx;
  s.goalY = gy;
  g[gy][gx] = 0;

  // Pick up to 2 intermediate shards on reachable stops
  s.shards = [];
  for (const [rx, ry] of reachableStops) {
    if ((rx === gx && ry === gy) || (rx === startX && ry === startY)) continue;
    if (s.shards.length < 2 && s.rng() < 0.45) {
      s.shards.push({ x: rx, y: ry });
    }
  }
  if (s.shards.length === 0 && reachableStops.length > 0) {
    const pick = reachableStops[0];
    if (pick[0] !== gx || pick[1] !== gy) s.shards.push({ x: pick[0], y: pick[1] });
  }

  // Sprinkle 2 thin-ice hazard tiles on unused cells
  for (let i = 0; i < 2; i++) {
    const tx = 1 + Math.floor(s.rng() * (ICE_N - 2));
    const ty = 1 + Math.floor(s.rng() * (ICE_N - 2));
    if (g[ty][tx] === 0 && !(tx === gx && ty === gy) && !s.shards.some((sh) => sh.x === tx && sh.y === ty)) {
      g[ty][tx] = 2;
    }
  }

  s.grid = g;
  s.maxFrostTimer = Math.max(15, 25 - s.stage * 0.9);
  s.frostTimer = s.maxFrostTimer;
}

export const iceSlideCryptGame: Pack30GameDef<IceSlideState> = {
  id: 'ice-slide-crypt',
  number: 37,
  title: 'Mê Cung Băng Trượt',
  category: 'puzzle',
  categoryLabel: 'Giải đố',
  difficulty: 'Thử thách',
  rule5s: 'Trượt thẳng không ma sát tới khi chạm Cột Băng — gom hết Mảnh Cực Quang rồi vào Cổng Băng!',
  twist: 'Ô Băng Mỏng sẽ vỡ thành hố nước băng ngay sau khi bạn lướt qua — tuyệt đối không trượt lại ô vỡ!',
  controlsPc: 'WASD / Phím mũi tên để trượt băng · R tạo lại màn',
  controlsMobile: 'Dùng phím D-Pad để trượt theo 4 hướng',
  theme: 'dark',
  bgHex: '#0A1626',
  surfaceHex: '#13243B',
  borderHex: '#284A73',
  accentHex: '#38BDF8',
  textHex: '#F0F9FF',
  mutedHex: '#8FB8D9',
  mobilePad: 'dpad',
  init(rng) {
    const s: IceSlideState = {
      score: 0,
      combo: 0,
      lives: 3,
      maxLives: 3,
      over: false,
      overReason: '',
      rng,
      elapsed: 0,
      stage: 1,
      grid: [],
      px: 0,
      py: ICE_N - 1,
      vpx: 0,
      vpy: ICE_N - 1,
      goalX: ICE_N - 1,
      goalY: 0,
      shards: [],
      frostTimer: 24,
      maxFrostTimer: 24,
    };
    buildIceStage(s);
    return s;
  },
  step(s, dt, input, juice, audio) {
    s.elapsed += dt;
    const lerp = 1 - Math.exp(-15 * dt);
    s.vpx += (s.px - s.vpx) * lerp;
    s.vpy += (s.py - s.vpy) * lerp;

    s.frostTimer -= dt;
    if (s.frostTimer <= 0) {
      s.lives = Math.max(0, s.lives - 1);
      s.combo = 0;
      juice.addShake(8);
      juice.addFlash('#38BDF8', 0.25);
      juice.popup(PACK_W / 2, 64, 'ĐÓNG BĂNG! -1 HP', '#7DD3FC');
      audio.playHurt();
      if (s.lives <= 0) {
        s.over = true;
        s.overReason = `Bị đóng băng tại Màn ${s.stage} của Mê Cung Băng.`;
        return;
      }
      buildIceStage(s);
      return;
    }

    let dx = 0;
    let dy = 0;
    if (input.justPressed.has('ArrowLeft') || input.justPressed.has('KeyA')) dx = -1;
    else if (input.justPressed.has('ArrowRight') || input.justPressed.has('KeyD')) dx = 1;
    else if (input.justPressed.has('ArrowUp') || input.justPressed.has('KeyW')) dy = -1;
    else if (input.justPressed.has('ArrowDown') || input.justPressed.has('KeyS')) dy = 1;
    else if (input.justClicked) {
      const heroPx = ICE_OX + s.px * ICE_CELL + ICE_CELL / 2;
      const heroPy = ICE_OY + s.py * ICE_CELL + ICE_CELL / 2;
      const vx = input.pointerX - heroPx;
      const vy = input.pointerY - heroPy;
      if (Math.hypot(vx, vy) > 18) {
        if (Math.abs(vx) > Math.abs(vy)) dx = vx > 0 ? 1 : -1;
        else dy = vy > 0 ? 1 : -1;
      }
    }

    if (dx === 0 && dy === 0) return;

    const prevX = s.px;
    const prevY = s.py;
    const res = simulateIceSlide(s.grid, s.px, s.py, dx, dy);
    if (res.path.length === 0) {
      audio.playTap(190);
      return;
    }

    // If the player was resting on thin ice, shatter it as they slide off it
    if (s.grid[prevY][prevX] === 2) {
      s.grid[prevY][prevX] = 3;
      juice.burst(
        ICE_OX + prevX * ICE_CELL + ICE_CELL / 2,
        ICE_OY + prevY * ICE_CELL + ICE_CELL / 2,
        '#BAE6FD',
        10,
        120,
        60,
      );
    }

    // Check every cell traversed along the slide
    for (let idx = 0; idx < res.path.length; idx++) {
      const [cx, cy] = res.path[idx];
      const pxC = ICE_OX + cx * ICE_CELL + ICE_CELL / 2;
      const pyC = ICE_OY + cy * ICE_CELL + ICE_CELL / 2;

      // Collect Aurora Shard passed through
      const shIdx = s.shards.findIndex((sh) => sh.x === cx && sh.y === cy);
      if (shIdx >= 0) {
        s.shards.splice(shIdx, 1);
        s.combo += 1;
        const pts = 95 + s.combo * 15;
        s.score += pts;
        juice.sparkBurst(pxC, pyC, '#34D399', 14, 170, 40);
        juice.popup(pxC, pyC - 12, `+${pts} CỰC QUANG`, '#6EE7B7');
        audio.playScore(4);
      }

      // Shatter thin ice strictly passed through (keep final resting tile intact until sliding off it)
      const isFinalStop = idx === res.path.length - 1 && !res.fellInHole;
      if (!isFinalStop && s.grid[cy][cx] === 2) {
        s.grid[cy][cx] = 3;
        juice.burst(pxC, pyC, '#BAE6FD', 10, 120, 60);
      }
    }

    s.px = res.endX;
    s.py = res.endY;

    if (res.fellInHole) {
      s.lives = Math.max(0, s.lives - 1);
      s.combo = 0;
      juice.addShake(9);
      juice.addFlash('#EF4444', 0.24);
      juice.popup(ICE_OX + s.px * ICE_CELL + ICE_CELL / 2, ICE_OY + s.py * ICE_CELL, 'RƠI HỐ BĂNG! -1 HP', '#FCA5A5');
      audio.playHurt();
      if (s.lives <= 0) {
        s.over = true;
        s.overReason = `Trượt rơi xuống hố băng vỡ ở Màn ${s.stage}.`;
        return;
      }
      buildIceStage(s);
      return;
    }

    audio.playTap(480);

    // Check Portal finish
    if (s.px === s.goalX && s.py === s.goalY && s.shards.length === 0) {
      const timeBonus = Math.round(s.frostTimer * 10);
      const pts = 200 + timeBonus;
      s.score += pts;
      s.stage += 1;
      s.combo += 1;
      juice.addFlash('#34D399', 0.2);
      juice.popup(PACK_W / 2, ICE_OY + 14, `QUA MÀN ${s.stage - 1}! +${pts}`, '#6EE7B7');
      audio.playFanfare();
      buildIceStage(s);
    }
  },
  render(ctx, s) {
    // Glacial aurora night backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, PACK_H);
    bg.addColorStop(0, '#071324');
    bg.addColorStop(1, '#112945');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, PACK_W, PACK_H);

    // Shimmering aurora mist ribbons
    drawAtmosphericMist(ctx, PACK_W, PACK_H, s.elapsed, 'rgba(52, 211, 153, 0.08)', 3);

    // Top frostbite timer gauge
    const ratio = clamp(s.frostTimer / s.maxFrostTimer, 0, 1);
    drawGaugeBar(ctx, ICE_OX, 22, ICE_N * ICE_CELL, 13, ratio, ratio < 0.3 ? '#EF4444' : '#38BDF8', '#152A44');
    ctx.fillStyle = '#E0F2FE';
    ctx.font = '800 11.5px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`MÀN ${s.stage} · MẢNH CÒN: ${s.shards.length}`, ICE_OX, 54);
    ctx.textAlign = 'right';
    ctx.fillStyle = s.shards.length === 0 ? '#34D399' : '#7DD3FC';
    ctx.fillText(s.shards.length === 0 ? 'CỔNG BĂNG ĐÃ MỞ!' : 'GOM MẢNH CỰC QUANG', ICE_OX + ICE_N * ICE_CELL, 54);

    // Board frame
    drawBeveledTile(ctx, ICE_OX - 8, ICE_OY - 8, ICE_N * ICE_CELL + 16, ICE_N * ICE_CELL + 16, 12, '#0F223A', '#081322', '#38BDF8');

    // Ice cells
    for (let y = 0; y < ICE_N; y++) {
      for (let x = 0; x < ICE_N; x++) {
        const tx = ICE_OX + x * ICE_CELL;
        const ty = ICE_OY + y * ICE_CELL;
        const cell = s.grid[y][x];
        if (cell === 3) {
          // Freezing abyssal water hole
          drawBeveledTile(ctx, tx + 3, ty + 3, ICE_CELL - 6, ICE_CELL - 6, 8, '#050C17', '#02060D', '#1E3A5F');
        } else if (cell === 1) {
          // Carved glacial pillar
          drawBeveledTile(ctx, tx + 3, ty + 3, ICE_CELL - 6, ICE_CELL - 6, 9, '#7DD3FC', '#0369A1', '#E0F2FE');
          ctx.fillStyle = 'rgba(255,255,255,0.35)';
          ctx.fillRect(tx + 9, ty + 9, 12, 6);
        } else {
          // Frictionless ice sheet
          drawBeveledTile(
            ctx,
            tx + 3,
            ty + 3,
            ICE_CELL - 6,
            ICE_CELL - 6,
            8,
            cell === 2 ? '#1E3F5C' : '#1A3652',
            '#12263C',
            cell === 2 ? 'rgba(125, 211, 252, 0.5)' : 'rgba(186, 230, 253, 0.14)',
          );
          if (cell === 2) {
            // Cracked thin ice fissures
            ctx.strokeStyle = '#7DD3FC';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(tx + 12, ty + 14);
            ctx.lineTo(tx + 28, ty + 27);
            ctx.lineTo(tx + 42, ty + 19);
            ctx.moveTo(tx + 28, ty + 27);
            ctx.lineTo(tx + 20, ty + 42);
            ctx.stroke();
          }
        }
      }
    }

    // Goal Portal
    const gx = ICE_OX + s.goalX * ICE_CELL + ICE_CELL / 2;
    const gy = ICE_OY + s.goalY * ICE_CELL + ICE_CELL / 2;
    const unlocked = s.shards.length === 0;
    drawGlowCircle(ctx, gx, gy, 28, unlocked ? 'rgba(52, 211, 153, 0.48)' : 'rgba(148, 163, 184, 0.25)', 'rgba(0,0,0,0)');
    ctx.strokeStyle = unlocked ? '#34D399' : '#64748B';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(gx, gy, 17, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = unlocked ? '#A7F3D0' : '#94A3B8';
    ctx.font = '900 9px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(unlocked ? 'CỔNG' : 'KHÓA', gx, gy + 3.5);

    // Aurora Shards
    for (const sh of s.shards) {
      const sx = ICE_OX + sh.x * ICE_CELL + ICE_CELL / 2;
      const sy = ICE_OY + sh.y * ICE_CELL + ICE_CELL / 2 + Math.sin(s.elapsed * 5 + sh.x) * 2.5;
      drawGlowCircle(ctx, sx, sy, 22, 'rgba(52, 211, 153, 0.35)', 'rgba(0,0,0,0)');
      drawFacetedGem(ctx, sx, sy, 13, '#34D399', '#D1FAE5', '#047857');
    }

    // Frost Explorer smoothly gliding across ice
    const px = ICE_OX + s.vpx * ICE_CELL + ICE_CELL / 2;
    const py = ICE_OY + s.vpy * ICE_CELL + ICE_CELL / 2;
    drawGlowCircle(ctx, px, py, 24, 'rgba(250, 204, 21, 0.35)', 'rgba(0,0,0,0)');
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.arc(px, py, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FEF3C7';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(px - 7, py - 5, 4, 4);
    ctx.fillRect(px + 3, py - 5, 4, 4);

    drawVignette(ctx, PACK_W, PACK_H, 0.3);
  },
  getHud(s) {
    return {
      score: s.score,
      combo: s.combo,
      lives: s.lives,
      maxLives: s.maxLives,
      metricLabel: 'Màn · Mảnh',
      metricValue: `M${s.stage} · ${s.shards.length}`,
      dangerText: s.frostTimer < 4 ? 'SẮP ĐÓNG BĂNG!' : undefined,
    };
  },
};

/* ============================================================================
 * #38. HẦM MỎ KHOAN LÕI (core-driller) — Roguelike
 * ========================================================================== */
type DrillBlock = 0 | 1 | 2 | 3 | 4 | 5; // 0:empty, 1:dirt, 2:gold, 3:crystal, 4:fuel, 5:magma

interface CoreDrillerState extends Pack30BaseState {
  cols: number;
  rows: DrillBlock[][]; // visible buffer scrolled downward
  px: number;
  depth: number;
  fuel: number; // 0..100
  drillGlow: number;
}

const DR_COLS = 7;
const DR_ROWS = 7;
const DR_CELL = 52;
const DR_OX = (PACK_W - DR_COLS * DR_CELL) / 2;
const DR_OY = 54;

function makeDrillRow(rng: () => number, depth: number): DrillBlock[] {
  const row: DrillBlock[] = [];
  for (let c = 0; c < DR_COLS; c++) {
    const roll = rng();
    const magmaChance = Math.min(0.24, 0.1 + depth * 0.004);
    if (roll < magmaChance) row.push(5);
    else if (roll < magmaChance + 0.14) row.push(4);
    else if (roll < magmaChance + 0.25) row.push(3);
    else if (roll < magmaChance + 0.44) row.push(2);
    else row.push(1);
  }
  // Guarantee at least one non-magma safe block per row
  if (row.every((b) => b === 5)) (row as DrillBlock[])[Math.floor(rng() * DR_COLS)] = 4;
  return row;
}

export const coreDrillerGame: Pack30GameDef<CoreDrillerState> = {
  id: 'core-driller',
  number: 38,
  title: 'Hầm Mỏ Khoan Lõi',
  category: 'roguelike',
  categoryLabel: 'Roguelike',
  difficulty: 'Thử thách',
  rule5s: 'Lái Máy Khoan đào sâu xuống lòng đất gom Quặng Vàng, Tinh Thể Tím và Bình Nhiên Liệu!',
  twist: 'Nhiên liệu tụt nhanh hơn theo độ sâu — tránh khoan trúng Túi Dung Nham Đỏ để giữ nguyên mũi khoan!',
  controlsPc: 'A / D / S hoặc Phím mũi tên (hoặc Click ô trái/phải/dưới)',
  controlsMobile: 'Dùng phím D-Pad trái / phải / xuống để khoan',
  theme: 'dark',
  bgHex: '#18110E',
  surfaceHex: '#261B16',
  borderHex: '#4A3329',
  accentHex: '#F59E0B',
  textHex: '#FFFBEB',
  mutedHex: '#C7AE9B',
  mobilePad: 'dpad',
  init(rng) {
    const rows: DrillBlock[][] = [
      Array<DrillBlock>(DR_COLS).fill(0),
      Array<DrillBlock>(DR_COLS).fill(0),
    ];
    for (let r = 2; r < DR_ROWS; r++) rows.push(makeDrillRow(rng, r));
    return {
      score: 0,
      combo: 0,
      lives: 3,
      maxLives: 3,
      over: false,
      overReason: '',
      rng,
      elapsed: 0,
      cols: DR_COLS,
      rows,
      px: 3,
      depth: 0,
      fuel: 100,
      drillGlow: 0,
    };
  },
  step(s, dt, input, juice, audio) {
    s.elapsed += dt;
    if (s.drillGlow > 0) s.drillGlow = Math.max(0, s.drillGlow - dt * 4);

    // Fuel drains steadily & faster deeper underground
    const drain = 6.2 + Math.min(6.5, s.depth * 0.14);
    s.fuel -= drain * dt;
    if (s.fuel <= 0) {
      s.lives -= 1;
      s.combo = 0;
      s.fuel = 65;
      juice.addShake(9);
      juice.addFlash('#EF4444', 0.24);
      juice.popup(PACK_W / 2, 110, 'HẾT NHIÊN LIỆU! -1 HP', '#FCA5A5');
      audio.playHurt();
      if (s.lives <= 0) {
        s.over = true;
        s.overReason = `Máy khoan cạn nhiên liệu ở độ sâu ${s.depth}m.`;
        return;
      }
    }

    let dx = 0;
    let digDown = false;
    if (input.justPressed.has('ArrowLeft') || input.justPressed.has('KeyA')) dx = -1;
    else if (input.justPressed.has('ArrowRight') || input.justPressed.has('KeyD')) dx = 1;
    else if (input.justPressed.has('ArrowDown') || input.justPressed.has('KeyS') || input.justPressed.has('Space')) digDown = true;
    else if (input.justClicked) {
      const c = Math.floor((input.pointerX - DR_OX) / DR_CELL);
      const r = Math.floor((input.pointerY - DR_OY) / DR_CELL);
      if (r === 2 && c === s.px) digDown = true;
      else if (r === 1 && Math.abs(c - s.px) === 1) dx = c - s.px;
      else if (r >= 2) digDown = true;
    }

    if (dx === 0 && !digDown) return;

    const targetRow = digDown ? 2 : 1;
    const targetCol = clamp(s.px + dx, 0, DR_COLS - 1);
    if (!digDown && targetCol === s.px) return;

    const block = s.rows[targetRow][targetCol];
    const cx = DR_OX + targetCol * DR_CELL + DR_CELL / 2;
    const cy = DR_OY + targetRow * DR_CELL + DR_CELL / 2;

    if (block === 5) {
      // Magma pocket damage!
      s.lives -= 1;
      s.combo = 0;
      s.rows[targetRow][targetCol] = 0;
      juice.addShake(11);
      juice.addFlash('#EF4444', 0.28);
      juice.sparkBurst(cx, cy, '#EF4444', 20, 220, 120);
      juice.popup(cx, cy - 12, 'DUNG NHAM! -1 HP', '#FCA5A5');
      audio.playHurt();
      if (s.lives <= 0) {
        s.over = true;
        s.overReason = `Khoan trúng túi dung nham nóng chảy ở độ sâu ${s.depth}m.`;
        return;
      }
      return;
    }

    // Consume mined block & scroll cavern if digging downward
    s.rows[targetRow][targetCol] = 0;
    s.px = targetCol;
    s.drillGlow = 1;
    s.fuel = Math.max(0, s.fuel - 1.6);

    if (block === 4) {
      s.fuel = Math.min(100, s.fuel + 26);
      s.score += 55;
      s.combo += 1;
      juice.burst(cx, cy, '#34D399', 14, 150, 60);
      juice.popup(cx, cy - 12, '+26% NHIÊN LIỆU', '#6EE7B7');
      audio.playScore(4);
    } else if (block === 3) {
      s.combo += 1;
      const pts = 140 + s.combo * 18;
      s.score += pts;
      juice.sparkBurst(cx, cy, '#C084FC', 18, 200, 80);
      juice.popup(cx, cy - 12, `TINH THỂ! +${pts}`, '#E9D5FF');
      audio.playParry();
    } else if (block === 2) {
      s.combo += 1;
      const pts = 85 + s.combo * 12;
      s.score += pts;
      juice.sparkBurst(cx, cy, '#FACC15', 14, 180, 90);
      juice.popup(cx, cy - 12, `+${pts} VÀNG`, '#FEF08A');
      audio.playScore(3);
    } else {
      s.score += 15;
      juice.burst(cx, cy, '#A16207', 8, 120, 110);
      audio.playTap(260);
    }

    if (digDown) {
      s.depth += 1;
      s.rows.shift();
      s.rows.push(makeDrillRow(s.rng, s.depth + DR_ROWS));
    }
  },
  render(ctx, s) {
    // Subterranean rock cavern backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, PACK_H);
    bg.addColorStop(0, '#1D1410');
    bg.addColorStop(1, '#2B140E');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, PACK_W, PACK_H);

    // Side cavern lantern accents
    drawCornerLantern(ctx, 44, 110, s.elapsed, 0.5, '#F59E0B');
    drawCornerLantern(ctx, PACK_W - 44, 110, s.elapsed, 2.2, '#F59E0B');

    // Top Fuel Gauge
    drawGaugeBar(ctx, DR_OX, 18, DR_COLS * DR_CELL, 13, s.fuel / 100, s.fuel < 26 ? '#EF4444' : '#34D399', '#2E1E17');
    ctx.fillStyle = '#FEF3C7';
    ctx.font = '800 11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`ĐỘ SÂU: ${s.depth}m`, DR_OX, 45);
    ctx.textAlign = 'right';
    ctx.fillStyle = s.fuel < 26 ? '#FCA5A5' : '#6EE7B7';
    ctx.fillText(`NHIÊN LIỆU: ${Math.round(s.fuel)}%`, DR_OX + DR_COLS * DR_CELL, 45);

    // Cavern shaft frame
    drawBeveledTile(ctx, DR_OX - 6, DR_OY - 6, DR_COLS * DR_CELL + 12, DR_ROWS * DR_CELL + 12, 10, '#120C09', '#090605', '#5C3D2E');

    // Underground blocks
    for (let r = 0; r < DR_ROWS; r++) {
      for (let c = 0; c < DR_COLS; c++) {
        const b = s.rows[r][c];
        if (b === 0) continue;
        const tx = DR_OX + c * DR_CELL;
        const ty = DR_OY + r * DR_CELL;
        const cx = tx + DR_CELL / 2;
        const cy = ty + DR_CELL / 2;

        if (b === 5) {
          // Glowing magma pocket
          drawBeveledTile(ctx, tx + 2, ty + 2, DR_CELL - 4, DR_CELL - 4, 8, '#DC2626', '#7F1D1D', '#FCA5A5');
          drawFlame(ctx, cx, cy + 4, 12, s.elapsed + c);
        } else {
          drawBeveledTile(
            ctx,
            tx + 2,
            ty + 2,
            DR_CELL - 4,
            DR_CELL - 4,
            7,
            b === 3 ? '#4C2858' : b === 2 ? '#5A4123' : b === 4 ? '#1B4332' : '#4E3524',
            '#2B1C12',
            'rgba(255,255,255,0.1)',
          );
          if (b === 2) {
            // Gold nuggets
            ctx.fillStyle = '#FACC15';
            ctx.beginPath();
            ctx.arc(cx - 6, cy - 3, 5.5, 0, Math.PI * 2);
            ctx.arc(cx + 7, cy + 4, 4.5, 0, Math.PI * 2);
            ctx.fill();
          } else if (b === 3) {
            drawFacetedGem(ctx, cx, cy, 12, '#C084FC', '#F5D0FE', '#6B21A8');
          } else if (b === 4) {
            // Green fuel cell canister
            drawBeveledTile(ctx, cx - 10, cy - 12, 20, 24, 5, '#10B981', '#047857', '#A7F3D0');
            ctx.fillStyle = '#ECFDF5';
            ctx.beginPath();
            ctx.moveTo(cx + 2, cy - 7);
            ctx.lineTo(cx - 4, cy + 1);
            ctx.lineTo(cx, cy + 1);
            ctx.lineTo(cx - 2, cy + 7);
            ctx.lineTo(cx + 4, cy - 1);
            ctx.lineTo(cx, cy - 1);
            ctx.closePath();
            ctx.fill();
          }
        }
      }
    }

    // Core Drill Rig at row 1, col s.px
    const dx = DR_OX + s.px * DR_CELL + DR_CELL / 2;
    const dy = DR_OY + 1 * DR_CELL + DR_CELL / 2;
    drawGlowCircle(ctx, dx, dy, 30, 'rgba(251, 191, 36, 0.32)', 'rgba(0,0,0,0)');
    // Cockpit
    drawBeveledTile(ctx, dx - 16, dy - 18, 32, 24, 7, '#F59E0B', '#B45309', '#FEF3C7');
    ctx.fillStyle = '#38BDF8';
    roundRect(ctx, dx - 9, dy - 13, 18, 10, 4);
    ctx.fill();
    // Spinning steel drill cone pointing downward
    const spin = Math.sin(s.elapsed * 26) * 2;
    ctx.fillStyle = '#E2E8F0';
    ctx.beginPath();
    ctx.moveTo(dx - 13, dy + 6);
    ctx.lineTo(dx + 13, dy + 6);
    ctx.lineTo(dx + spin, dy + 25);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    drawVignette(ctx, PACK_W, PACK_H, 0.36);
  },
  getHud(s) {
    return {
      score: s.score,
      combo: s.combo,
      lives: s.lives,
      maxLives: s.maxLives,
      metricLabel: 'Độ sâu · Khí',
      metricValue: `${s.depth}m · ${Math.round(s.fuel)}%`,
      dangerText: s.fuel < 24 ? 'SẮP HẾT NHIÊN LIỆU!' : undefined,
    };
  },
};

/* ============================================================================
 * #39. THÁP BÀI PHÉP THUẬT (arcana-spire) — Roguelike
 * ========================================================================== */
interface ArcanaCard {
  id: number;
  name: string;
  elem: 'fire' | 'ice' | 'bolt' | 'soul';
  value: number;
  desc: string;
  col: string;
}

interface SpireEnemy {
  name: string;
  hp: number;
  maxHp: number;
  intentAtk: number;
  kind: 'wraith' | 'golem' | 'dragon';
}

interface ArcanaSpireState extends Pack30BaseState {
  floor: number;
  shield: number;
  lastElem: ArcanaCard['elem'] | null;
  hand: ArcanaCard[];
  enemy: SpireEnemy;
  turnClock: number;
  maxTurnClock: number;
  beamTimer: number;
  beamCol: string;
  nextId: number;
}

function drawArcanaHand(rng: () => number, nextIdRef: { id: number }): ArcanaCard[] {
  const pool: Omit<ArcanaCard, 'id'>[] = [
    { name: 'HỎA CẦU', elem: 'fire', value: 4, desc: 'Gây 4 Sát Thương', col: '#EF4444' },
    { name: 'KHIÊN BĂNG', elem: 'ice', value: 4, desc: 'Tạo +4 Giáp Chặn', col: '#38BDF8' },
    { name: 'LÔI XÍCH', elem: 'bolt', value: 3, desc: '3 ST + Giảm 2 Công địch', col: '#FACC15' },
    { name: 'HÚT HỒN', elem: 'soul', value: 2, desc: '2 ST + Hồi +1 Tim', col: '#C084FC' },
  ];
  // Fisher-Yates shuffle so every hand always offers 3 distinct tactical choices
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  return pool.slice(0, 3).map((pick) => ({ ...pick, id: nextIdRef.id++ }));
}

function makeSpireEnemy(rng: () => number, floor: number): SpireEnemy {
  const isBoss = floor % 3 === 0;
  const kind: SpireEnemy['kind'] = isBoss ? 'dragon' : floor % 2 === 0 ? 'golem' : 'wraith';
  const maxHp = (isBoss ? 14 : 8) + floor * 2;
  const intentAtk = 2 + Math.floor(floor * 0.6) + (rng() < 0.35 ? 1 : 0);
  return {
    name: kind === 'dragon' ? 'RỒNG TINH TÚ' : kind === 'golem' ? 'GOLEM PHA LÊ' : 'BÓNG MA CỔ',
    hp: maxHp,
    maxHp,
    intentAtk,
    kind,
  };
}

export const arcanaSpireGame: Pack30GameDef<ArcanaSpireState> = {
  id: 'arcana-spire',
  number: 39,
  title: 'Tháp Bài Phép Thuật',
  category: 'roguelike',
  categoryLabel: 'Roguelike',
  difficulty: 'Thử thách',
  rule5s: 'Chọn 1 trong 3 lá bài Ma Pháp (phím 1/2/3 hoặc Click) để tấn công, tạo giáp hoặc hút máu trước khi hết lượt!',
  twist: 'Đánh 2 lá cùng nguyên tố liên tiếp kích hoạt Cộng Hưởng Ma Pháp (+50% uy lực); hết đồng hồ lượt địch đánh ngay!',
  controlsPc: 'Phím 1 / 2 / 3 hoặc Click trực tiếp lên 3 lá bài',
  controlsMobile: 'Chạm trực tiếp vào lá bài muốn tung phép',
  theme: 'dark',
  bgHex: '#110E24',
  surfaceHex: '#1C173B',
  borderHex: '#3B2F75',
  accentHex: '#A855F7',
  textHex: '#F5F3FF',
  mutedHex: '#B6A8E6',
  mobilePad: 'lanes4',
  init(rng) {
    const idRef = { id: 1 };
    return {
      score: 0,
      combo: 0,
      lives: 5,
      maxLives: 5,
      over: false,
      overReason: '',
      rng,
      elapsed: 0,
      floor: 1,
      shield: 0,
      lastElem: null,
      hand: drawArcanaHand(rng, idRef),
      enemy: makeSpireEnemy(rng, 1),
      turnClock: 9,
      maxTurnClock: 9,
      beamTimer: 0,
      beamCol: '#A855F7',
      nextId: idRef.id,
    };
  },
  step(s, dt, input, juice, audio) {
    s.elapsed += dt;
    if (s.beamTimer > 0) s.beamTimer = Math.max(0, s.beamTimer - dt);

    const resolveEnemyStrike = (reasonPrefix: string) => {
      const dmg = Math.max(0, s.enemy.intentAtk - s.shield);
      s.shield = Math.max(0, s.shield - s.enemy.intentAtk);
      if (dmg > 0) {
        s.lives -= Math.min(2, Math.ceil(dmg / 2));
        s.combo = 0;
        juice.addShake(9);
        juice.addFlash('#EF4444', 0.24);
        juice.popup(PACK_W / 2, 236, `${reasonPrefix} -HP`, '#FCA5A5');
        audio.playHurt();
        if (s.lives <= 0) {
          s.lives = 0;
          s.over = true;
          s.overReason = `Gục ngã trước ${s.enemy.name} tại Tầng ${s.floor}.`;
        }
      } else {
        juice.ring(PACK_W / 2, 240, '#38BDF8', 48);
        juice.popup(PACK_W / 2, 236, 'CHẶN SẠCH SÁT THƯƠNG!', '#7DD3FC');
        audio.playParry();
      }
      s.enemy.intentAtk = 2 + Math.floor(s.floor * 0.65) + (s.rng() < 0.4 ? 1 : 0);
      s.turnClock = s.maxTurnClock;
    };

    s.turnClock -= dt;
    if (s.turnClock <= 0) {
      resolveEnemyStrike('HẾT GIỜ!');
      return;
    }

    // Pick card 0, 1, or 2
    let pickIdx = -1;
    if (input.justPressed.has('Digit1') || input.justPressed.has('ArrowLeft') || input.justPressed.has('KeyA')) pickIdx = 0;
    else if (input.justPressed.has('Digit2') || input.justPressed.has('ArrowUp') || input.justPressed.has('Space')) pickIdx = 1;
    else if (input.justPressed.has('Digit3') || input.justPressed.has('ArrowRight') || input.justPressed.has('KeyD')) pickIdx = 2;
    else if (input.justClicked && input.pointerY >= 260) {
      if (input.pointerX >= 42 && input.pointerX < 200) pickIdx = 0;
      else if (input.pointerX >= 200 && input.pointerX < 360) pickIdx = 1;
      else if (input.pointerX >= 360 && input.pointerX <= 518) pickIdx = 2;
    }

    if (pickIdx < 0 || pickIdx >= s.hand.length) return;

    const card = s.hand[pickIdx];
    const resonance = s.lastElem === card.elem;
    const mult = resonance ? 1.5 : 1;
    const val = Math.round(card.value * mult);
    s.lastElem = card.elem;
    s.beamTimer = 0.25;
    s.beamCol = card.col;

    if (card.elem === 'fire') {
      s.enemy.hp -= val;
      juice.sparkBurst(PACK_W / 2, 138, '#EF4444', 18, 220, 60);
      juice.popup(PACK_W / 2, 108, resonance ? `CỘNG HƯỞNG HỎA! -${val}` : `-${val} HP`, '#FCA5A5');
      audio.playParry();
    } else if (card.elem === 'ice') {
      s.shield += val;
      juice.ring(PACK_W / 2, 236, '#38BDF8', 54);
      juice.popup(PACK_W / 2, 212, resonance ? `CỘNG HƯỞNG GIÁP +${val}` : `+${val} GIÁP`, '#7DD3FC');
      audio.playScore(4);
    } else if (card.elem === 'bolt') {
      s.enemy.hp -= val;
      s.enemy.intentAtk = Math.max(0, s.enemy.intentAtk - 2);
      juice.sparkBurst(PACK_W / 2, 138, '#FACC15', 18, 240, 40);
      juice.popup(PACK_W / 2, 108, `LÔI XÍCH -${val} · LÀM YẾU!`, '#FEF08A');
      audio.playParry();
    } else {
      s.enemy.hp -= val;
      if (s.lives < s.maxLives) s.lives += 1;
      juice.burst(PACK_W / 2, 138, '#C084FC', 16, 170, 50);
      juice.popup(PACK_W / 2, 108, `HÚT HỒN -${val} · +1 HP`, '#E9D5FF');
      audio.playScore(5);
    }

    s.score += resonance ? 75 : 40;
    s.combo += 1;

    // Check enemy defeat
    if (s.enemy.hp <= 0) {
      const clearPts = 180 + s.floor * 45 + s.combo * 15;
      s.score += clearPts;
      s.floor += 1;
      s.shield = 0;
      s.enemy = makeSpireEnemy(s.rng, s.floor);
      s.maxTurnClock = Math.max(5.5, 9.2 - s.floor * 0.35);
      s.turnClock = s.maxTurnClock;
      juice.addFlash('#A855F7', 0.22);
      juice.popup(PACK_W / 2, 92, `LÊN TẦNG ${s.floor}! +${clearPts}`, '#E9D5FF');
      audio.playFanfare();
    } else {
      resolveEnemyStrike('ĐỊCH PHẢN CÔNG!');
    }

    // Draw 3 fresh arcane cards
    const idRef = { id: s.nextId };
    s.hand = drawArcanaHand(s.rng, idRef);
    s.nextId = idRef.id;
  },
  render(ctx, s) {
    // Starry astral tower backdrop
    const bg = ctx.createRadialGradient(PACK_W / 2, 140, 30, PACK_W / 2, 220, 340);
    bg.addColorStop(0, '#271A4D');
    bg.addColorStop(1, '#0B0918');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, PACK_W, PACK_H);
    drawStarfield(ctx, PACK_W, PACK_H, s.elapsed, 48);

    // Top Turn Clock gauge
    const ratio = clamp(s.turnClock / s.maxTurnClock, 0, 1);
    drawGaugeBar(ctx, 90, 18, 380, 12, ratio, ratio < 0.32 ? '#EF4444' : '#A855F7', '#1D1638');
    ctx.fillStyle = '#E9D5FF';
    ctx.font = '800 11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`TẦNG ${s.floor} · GIÁP ${s.shield}`, 90, 46);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#FDE047';
    ctx.fillText(`THỜI GIAN LƯỢT: ${s.turnClock.toFixed(1)}s`, 470, 46);

    // Levitating Astral Enemy
    const ex = PACK_W / 2;
    const ey = 136 + Math.sin(s.elapsed * 3.4) * 5;
    drawGlowCircle(ctx, ex, ey, 54, 'rgba(168, 85, 247, 0.32)', 'rgba(0,0,0,0)');
    if (s.enemy.kind === 'dragon') {
      ctx.fillStyle = '#9333EA';
      ctx.beginPath();
      ctx.moveTo(ex, ey - 32);
      ctx.lineTo(ex + 38, ey + 10);
      ctx.lineTo(ex, ey + 24);
      ctx.lineTo(ex - 38, ey + 10);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    } else if (s.enemy.kind === 'golem') {
      drawBeveledTile(ctx, ex - 26, ey - 26, 52, 52, 10, '#4F46E5', '#1E1B4B', '#C7D2FE');
    } else {
      ctx.fillStyle = '#6D28D9';
      ctx.beginPath();
      ctx.arc(ex, ey - 4, 26, Math.PI, 0);
      ctx.lineTo(ex + 26, ey + 24);
      ctx.lineTo(ex + 10, ey + 14);
      ctx.lineTo(ex, ey + 24);
      ctx.lineTo(ex - 10, ey + 14);
      ctx.lineTo(ex - 26, ey + 24);
      ctx.closePath();
      ctx.fill();
    }
    // Glowing enemy eyes
    ctx.fillStyle = '#FEF08A';
    ctx.fillRect(ex - 11, ey - 8, 6, 4);
    ctx.fillRect(ex + 5, ey - 8, 6, 4);

    // Enemy name, HP bar & clear Attack Intent badge
    ctx.fillStyle = '#F5F3FF';
    ctx.font = '900 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(s.enemy.name, ex, 82);
    drawGaugeBar(ctx, ex - 64, 178, 128, 10, s.enemy.hp / s.enemy.maxHp, '#EF4444', '#1E1B4B');
    ctx.fillStyle = '#FCA5A5';
    ctx.font = '800 11px system-ui, sans-serif';
    ctx.fillText(`HP ${Math.max(0, s.enemy.hp)}/${s.enemy.maxHp} · ĐÒN ĐỊCH ${s.enemy.intentAtk}`, ex, 206);

    // Spell cast VFX beam
    if (s.beamTimer > 0) {
      drawLightningArc(ctx, PACK_W / 2, 265, ex, ey, s.beamCol, '#FFFFFF', 4, Math.floor(s.elapsed * 30));
    }

    // 3 Richly Illustrated Arcane Tarot Cards
    for (let i = 0; i < s.hand.length; i++) {
      const card = s.hand[i];
      const cx = 56 + i * 158;
      const cy = 266;
      const isRes = s.lastElem === card.elem;
      drawBeveledTile(ctx, cx, cy, 134, 146, 12, '#241B4B', '#140F2D', isRes ? '#FDE047' : card.col);
      if (isRes) {
        ctx.fillStyle = '#FDE047';
        ctx.font = '900 9px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('CỘNG HƯỞNG ×1.5', cx + 67, cy + 16);
      }
      // Card elemental jewel
      drawGlowCircle(ctx, cx + 67, cy + 56, 26, card.col, 'rgba(0,0,0,0)');
      drawFacetedGem(ctx, cx + 67, cy + 56, 16, card.col, '#FFFFFF', '#0F172A');

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 12.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`[${i + 1}] ${card.name}`, cx + 67, cy + 98);

      ctx.fillStyle = '#CBD5E1';
      ctx.font = '700 10px system-ui, sans-serif';
      ctx.fillText(card.desc, cx + 67, cy + 118);
    }

    drawVignette(ctx, PACK_W, PACK_H, 0.34);
  },
  getHud(s) {
    return {
      score: s.score,
      combo: s.combo,
      lives: s.lives,
      maxLives: s.maxLives,
      metricLabel: 'Tầng · Giáp',
      metricValue: `T${s.floor} · Giáp ${s.shield}`,
      dangerText: s.turnClock < 2.5 ? 'ĐỊCH SẮP ĐÁNH!' : undefined,
    };
  },
};

/* ============================================================================
 * #40. TIỆM BÁNH NƯỚNG GIỜ VÀNG (golden-bakery) — Sim
 * ========================================================================== */
interface BrickOven {
  id: number;
  state: 'idle' | 'baking' | 'burnt';
  prog: number; // 0..1.35 (0.72..1.00 = Golden Crisp Zone, >1.05 = Burnt!)
  burnCd: number;
  pastry: 'croissant' | 'berry' | 'loaf';
}

interface BakeryOrder {
  id: number;
  pastry: 'croissant' | 'berry' | 'loaf';
  patience: number;
  maxPatience: number;
}

interface GoldenBakeryState extends Pack30BaseState {
  ovens: BrickOven[];
  orders: BakeryOrder[];
  aromaTimer: number;
  orderTimer: number;
  served: number;
  nextId: number;
}

const PASTRY_META = {
  croissant: { label: 'SỪNG BÒ', col: '#D97706' },
  berry: { label: 'BÁNH DÂU', col: '#E11D48' },
  loaf: { label: 'BÁNH MÌ', col: '#B45309' },
} as const;

const PASTRY_LIST: Array<'croissant' | 'berry' | 'loaf'> = ['croissant', 'berry', 'loaf'];

export const goldenBakeryGame: Pack30GameDef<GoldenBakeryState> = {
  id: 'golden-bakery',
  number: 40,
  title: 'Tiệm Bánh Nướng Giờ Vàng',
  category: 'sim',
  categoryLabel: 'Mô phỏng',
  difficulty: 'Vừa',
  rule5s: 'Bấm 1/2/3 (hoặc Click Lò) cho bánh vào nướng, rồi lấy ra đúng Vùng Vàng Giòn phục vụ khách!',
  twist: 'Lấy bánh đúng chuẩn Vàng Hoàn Hảo kích hoạt Hương Thơm Giờ Vàng (làm chậm khách giận & ×2 tiền thưởng); để cháy lò phải chờ lau khói!',
  controlsPc: 'Phím 1 / 2 / 3 hoặc Click trực tiếp vào 3 Lò Nướng',
  controlsMobile: 'Chạm trực tiếp vào 3 Lò Nướng bên dưới',
  theme: 'light',
  bgHex: '#FBF3E4',
  surfaceHex: '#FFFDF8',
  borderHex: '#DFC9A6',
  accentHex: '#D97706',
  textHex: '#2C1D11',
  mutedHex: '#7A5E44',
  mobilePad: 'lanes4',
  init(rng) {
    return {
      score: 0,
      combo: 0,
      lives: 4,
      maxLives: 4,
      over: false,
      overReason: '',
      rng,
      elapsed: 0,
      ovens: [
        { id: 0, state: 'idle', prog: 0, burnCd: 0, pastry: 'croissant' },
        { id: 1, state: 'idle', prog: 0, burnCd: 0, pastry: 'berry' },
        { id: 2, state: 'idle', prog: 0, burnCd: 0, pastry: 'loaf' },
      ],
      orders: [
        { id: 1, pastry: 'croissant', patience: 16, maxPatience: 16 },
        { id: 2, pastry: 'berry', patience: 18, maxPatience: 18 },
      ],
      aromaTimer: 0,
      orderTimer: 3.5,
      served: 0,
      nextId: 3,
    };
  },
  step(s, dt, input, juice, audio) {
    s.elapsed += dt;
    if (s.aromaTimer > 0) s.aromaTimer = Math.max(0, s.aromaTimer - dt);

    // Spawn incoming customer orders
    s.orderTimer -= dt;
    if (s.orderTimer <= 0 && s.orders.length < 3) {
      s.orderTimer = Math.max(2.6, 5.4 - s.elapsed * 0.03);
      const p = PASTRY_LIST[Math.floor(s.rng() * 3)];
      const maxP = Math.max(10.5, 17 - s.elapsed * 0.06);
      s.orders.push({ id: s.nextId++, pastry: p, patience: maxP, maxPatience: maxP });
    }

    // Drain customer patience (slowed 50% during Golden Aroma!)
    const patienceMult = s.aromaTimer > 0 ? 0.5 : 1;
    for (let i = s.orders.length - 1; i >= 0; i--) {
      const o = s.orders[i];
      o.patience -= dt * patienceMult;
      if (o.patience <= 0) {
        s.orders.splice(i, 1);
        s.lives -= 1;
        s.combo = 0;
        juice.addShake(8);
        juice.addFlash('#EF4444', 0.22);
        juice.popup(120 + i * 160, 88, 'KHÁCH BỎ ĐI! -1 HP', '#DC2626');
        audio.playHurt();
        if (s.lives <= 0) {
          s.over = true;
          s.overReason = `Quá nhiều khách đợi lâu tại Tiệm Bánh sau ${s.served} đơn thành công.`;
          return;
        }
      }
    }

    // Advance ovens
    const bakeRate = 0.27 + Math.min(0.14, s.elapsed * 0.002);
    for (let i = 0; i < s.ovens.length; i++) {
      const ov = s.ovens[i];
      if (ov.state === 'baking') {
        ov.prog += bakeRate * dt;
        if (ov.prog >= 1.05) {
          ov.state = 'burnt';
          ov.burnCd = 2.4;
          s.combo = 0;
          juice.burst(112 + i * 168, 290, '#475569', 14, 110, -40);
          juice.popup(112 + i * 168, 240, 'CHÁY BÁNH! CHỜ LAU LÒ', '#DC2626');
          audio.playHurt();
        }
      } else if (ov.state === 'burnt') {
        ov.burnCd -= dt;
        if (ov.burnCd <= 0) {
          ov.state = 'idle';
          ov.prog = 0;
        }
      }
    }

    // Player clicks or presses 1/2/3 to load/pull an oven
    let ovenIdx = -1;
    if (input.justPressed.has('Digit1') || input.justPressed.has('KeyA') || input.justPressed.has('ArrowLeft')) ovenIdx = 0;
    else if (input.justPressed.has('Digit2') || input.justPressed.has('KeyW') || input.justPressed.has('Space')) ovenIdx = 1;
    else if (input.justPressed.has('Digit3') || input.justPressed.has('KeyD') || input.justPressed.has('ArrowRight')) ovenIdx = 2;
    else if (input.justClicked && input.pointerY >= 200) {
      if (input.pointerX < 200) ovenIdx = 0;
      else if (input.pointerX < 360) ovenIdx = 1;
      else ovenIdx = 2;
    }

    if (ovenIdx < 0) return;
    const ov = s.ovens[ovenIdx];
    const ox = 112 + ovenIdx * 168;

    if (ov.state === 'idle') {
      ov.state = 'baking';
      ov.prog = 0;
      audio.playTap(440);
    } else if (ov.state === 'baking') {
      if (ov.prog >= 0.72 && ov.prog < 1.05) {
        // Golden Crisp Loaf pulled cleanly!
        const perfect = ov.prog >= 0.84 && ov.prog <= 0.98;
        ov.state = 'idle';
        ov.prog = 0;

        // Match first waiting customer order for this oven's pastry (or any waiting order as backup)
        let matchIdx = s.orders.findIndex((o) => o.pastry === ov.pastry);
        const exactMatch = matchIdx >= 0;
        if (matchIdx < 0 && s.orders.length > 0) matchIdx = 0;

        if (matchIdx >= 0) {
          s.orders.splice(matchIdx, 1);
          s.served += 1;
          s.combo += 1;
          if (perfect) s.aromaTimer = 4.5;
          const pts = (exactMatch ? 120 : 65) * (perfect ? 2 : 1) + s.combo * 15;
          s.score += pts;
          juice.sparkBurst(ox, 260, '#F59E0B', 16, 170, 50);
          juice.popup(ox, 232, perfect ? `VÀNG HOÀN HẢO ×2! +${pts}` : `PHỤC VỤ +${pts}`, perfect ? '#B45309' : '#15803D');
          if (perfect) audio.playFanfare();
          else audio.playParry();
        } else {
          // Baked ahead for bonus shelf stock!
          s.score += 45;
          juice.popup(ox, 232, 'BÁNH THƠM +45', '#B45309');
          audio.playScore(3);
        }
      } else {
        // Pulled out undercooked dough!
        ov.state = 'idle';
        ov.prog = 0;
        s.combo = 0;
        juice.popup(ox, 232, 'CÒN SỐNG!', '#DC2626');
        audio.playTap(190);
      }
    }
  },
  render(ctx, s) {
    // Cozy warm cream sunlit artisan bakery backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, PACK_H);
    bg.addColorStop(0, '#FDF7EB');
    bg.addColorStop(1, '#EFE0C6');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, PACK_W, PACK_H);
    drawPaperGrain(ctx, PACK_W, PACK_H, false);

    // Golden Aroma sparkle glow across counter when active
    if (s.aromaTimer > 0) {
      drawGlowCircle(ctx, PACK_W / 2, 165, 220, 'rgba(251, 191, 36, 0.25)', 'rgba(251, 191, 36, 0)');
    }

    // Header status line
    ctx.fillStyle = '#4A311C';
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`ĐƠN ĐÃ PHỤC VỤ: ${s.served}`, 24, 28);
    ctx.textAlign = 'right';
    ctx.fillStyle = s.aromaTimer > 0 ? '#D97706' : '#7A5E44';
    ctx.fillText(
      s.aromaTimer > 0 ? `GIỜ VÀNG HƯƠNG THƠM (${s.aromaTimer.toFixed(1)}s)` : 'LẤY BÁNH TẠI VÙNG VÀNG GIÒN',
      PACK_W - 24,
      28,
    );

    // Waiting Village Customer Order Cards (top shelf)
    for (let i = 0; i < 3; i++) {
      const ox = 36 + i * 168;
      const order = s.orders[i];
      if (!order) {
        drawBeveledTile(ctx, ox, 48, 152, 92, 12, 'rgba(255,255,255,0.35)', 'rgba(225,205,176,0.35)', 'rgba(180,150,115,0.35)');
        ctx.fillStyle = '#9C7E63';
        ctx.font = '700 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Chờ khách mới...', ox + 76, 98);
        continue;
      }
      const meta = PASTRY_META[order.pastry];
      const ratio = clamp(order.patience / order.maxPatience, 0, 1);
      drawBeveledTile(ctx, ox, 48, 152, 92, 12, '#FFFDF9', '#F4E8D4', ratio < 0.3 ? '#EF4444' : '#D4B58D');
      // Pastry badge icon + high-contrast espresso order label
      ctx.fillStyle = meta.col;
      ctx.beginPath();
      ctx.arc(ox + 76, 76, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FEF3C7';
      ctx.beginPath();
      ctx.ellipse(ox + 76, 77, 7, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3B2314';
      ctx.font = '900 11.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(meta.label, ox + 76, 108);
      drawGaugeBar(ctx, ox + 14, 120, 124, 9, ratio, ratio < 0.3 ? '#EF4444' : '#16A34A', '#E7D8C1');
    }

    // Wooden Bakery Countertop
    drawBeveledTile(ctx, 18, 162, PACK_W - 36, 18, 6, '#B87B44', '#855024', '#DFB07C');

    // 3 Glowing Brick Ovens
    for (let i = 0; i < 3; i++) {
      const ov = s.ovens[i];
      const ox = 36 + i * 168;
      const oy = 198;
      const meta = PASTRY_META[ov.pastry];

      // Brick arch housing
      drawBeveledTile(ctx, ox, oy, 152, 212, 16, '#9A4B2E', '#6B2F1A', '#D97706');
      // Recessed hearth opening
      ctx.fillStyle = ov.state === 'burnt' ? '#1E293B' : '#2C140A';
      ctx.beginPath();
      ctx.arc(ox + 76, oy + 78, 52, Math.PI, 0);
      ctx.lineTo(ox + 128, oy + 128);
      ctx.lineTo(ox + 24, oy + 128);
      ctx.closePath();
      ctx.fill();

      if (ov.state === 'baking') {
        drawFlame(ctx, ox + 42, oy + 118, 12, s.elapsed + i);
        drawFlame(ctx, ox + 110, oy + 118, 12, s.elapsed + i + 2);
        // Rising golden pastry loaf puffing up as prog increases!
        const puff = 14 + Math.min(1, ov.prog) * 10;
        const brown = ov.prog < 0.72 ? '#FDE68A' : ov.prog < 1.05 ? '#D97706' : '#292524';
        ctx.fillStyle = brown;
        ctx.beginPath();
        ctx.ellipse(ox + 76, oy + 114, puff * 1.45, puff * 0.85, 0, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        if (ov.prog >= 0.72 && ov.prog < 1.05) {
          drawGlowCircle(ctx, ox + 76, oy + 104, 34, 'rgba(250, 204, 21, 0.45)', 'rgba(0,0,0,0)');
        }
      } else if (ov.state === 'burnt') {
        ctx.fillStyle = '#94A3B8';
        ctx.font = '900 12px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`CHÁY! (${ov.burnCd.toFixed(1)}s)`, ox + 76, oy + 96);
      } else {
        ctx.fillStyle = 'rgba(254, 243, 199, 0.72)';
        ctx.font = '800 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('NHẤP ĐỂ NƯỚNG', ox + 76, oy + 96);
      }

      // Baking Progress Track with highlighted Golden Crisp Zone (72%..100%)
      const barX = ox + 16;
      const barY = oy + 144;
      const barW = 120;
      ctx.fillStyle = '#3B1D12';
      roundRect(ctx, barX, barY, barW, 14, 7);
      ctx.fill();
      // Golden Crisp target zone highlight
      ctx.fillStyle = 'rgba(250, 204, 21, 0.48)';
      roundRect(ctx, barX + barW * 0.72, barY + 1, barW * 0.28, 12, 4);
      ctx.fill();
      if (ov.state === 'baking') {
        const fillW = Math.min(barW, barW * ov.prog);
        ctx.fillStyle = ov.prog >= 0.72 ? '#FACC15' : '#FB923C';
        roundRect(ctx, barX, barY, fillW, 14, 7);
        ctx.fill();
      }

      // Oven label & shortcut key
      ctx.fillStyle = '#FEF3C7';
      ctx.font = '900 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`[${i + 1}] ${meta.label}`, ox + 76, oy + 184);
    }

    drawVignette(ctx, PACK_W, PACK_H, 0.14);
  },
  getHud(s) {
    return {
      score: s.score,
      combo: s.combo,
      lives: s.lives,
      maxLives: s.maxLives,
      metricLabel: 'Đã phục vụ',
      metricValue: `${s.served}`,
      dangerText: s.lives === 1 ? 'TIỆM SẮP ĐÓNG!' : undefined,
    };
  },
};

export const EXPANSION_PACK_B: Pack30GameDef<any>[] = [
  moonDuelistGame,
  iceSlideCryptGame,
  coreDrillerGame,
  arcanaSpireGame,
  goldenBakeryGame,
];
