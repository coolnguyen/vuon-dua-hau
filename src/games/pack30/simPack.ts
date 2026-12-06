import {
  drawBeveledTile,
  drawCornerLantern,
  drawGaugeBar,
  drawGlowCircle,
  drawPaperGrain,
  drawSteamCurl,
  drawSunShafts,
  drawVignette,
} from '../../core/gfx';
import type { Pack30BaseState, Pack30GameDef } from './types';
import { PACK_H, PACK_W } from './types';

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
 * #26 Quán Trà Đạo Cao Điểm (tea-house)
 * Serve 3 seats with matching teas before customer patience expires!
 * ========================================================================== */
type TeaType = 0 | 1 | 2; // 0: Lục Trà, 1: Ô Long, 2: Hoa Nhài
const TEA_NAMES = ['Lục Trà', 'Ô Long', 'Hoa Nhài'];
const TEA_COLORS = ['#2F855A', '#C05621', '#D53F8C'];

interface TeaSeat {
  active: boolean;
  orders: TeaType[];
  patience: number;
  maxPatience: number;
  respawnTimer: number;
}

interface TeaHouseState extends Pack30BaseState {
  served: number;
  seats: TeaSeat[];
  potAnim: number[];
  seatPop: number[];
  pourArc: { fromX: number; toX: number; color: string; timer: number } | null;
}

function spawnTeaGuest(seat: TeaSeat, rng: () => number, served: number): void {
  seat.active = true;
  const isVip = served >= 6 && rng() < 0.32;
  seat.orders = [Math.floor(rng() * 3) as TeaType];
  if (isVip) seat.orders.push(Math.floor(rng() * 3) as TeaType);
  seat.maxPatience = Math.max(4.4, 8.8 - served * 0.14) + (isVip ? 2.2 : 0);
  seat.patience = seat.maxPatience;
  seat.respawnTimer = 0;
}

const teaHouseGame: Pack30GameDef<TeaHouseState> = {
  id: 'tea-house',
  number: 26,
  title: 'Quán Trà Đạo Cao Điểm',
  category: 'sim',
  categoryLabel: 'Mô phỏng',
  difficulty: 'Vừa',
  rule5s: 'Pha đúng loại trà khách đang gọi (Lục Trà, Ô Long, Hoa Nhài) trước khi khách mất kiên nhẫn.',
  twist: 'Pha nhầm loại không ai gọi sẽ đổ trà làm mất nhịp toàn bàn — khách VIP đòi 2 tách liên tiếp!',
  controlsPc: '[1] Lục Trà · [2] Ô Long · [3] Hoa Nhài (hoặc ← / ↓ / → / Click ấm trà)',
  controlsMobile: 'Chạm trực tiếp vào 1 trong 3 ấm trà phía dưới quầy',
  theme: 'light',
  bgHex: '#F9F3E7',
  surfaceHex: '#FFFDF8',
  borderHex: '#DFCDAE',
  accentHex: '#2F7A4D',
  textHex: '#2C2218',
  mutedHex: '#6F5D48',
  mobilePad: 'tap-only',
  init(rng) {
    const seats: TeaSeat[] = [0, 1, 2].map(() => ({
      active: false,
      orders: [],
      patience: 0,
      maxPatience: 8,
      respawnTimer: 0.4,
    }));
    spawnTeaGuest(seats[0], rng, 0);
    spawnTeaGuest(seats[1], rng, 0);
    seats[2].respawnTimer = 1.6;
    return {
      score: 0,
      combo: 0,
      lives: 3,
      maxLives: 3,
      over: false,
      overReason: '',
      rng,
      elapsed: 0,
      served: 0,
      seats,
      potAnim: [0, 0, 0],
      seatPop: [0.4, 0.4, 0],
      pourArc: null,
    };
  },
  step(s, dt, input, juice, audio) {
    s.elapsed += dt;
    for (let i = 0; i < 3; i++) {
      s.potAnim[i] = Math.max(0, s.potAnim[i] - dt * 3.8);
      s.seatPop[i] = Math.max(0, s.seatPop[i] - dt * 3.2);
    }
    if (s.pourArc) {
      s.pourArc.timer -= dt;
      if (s.pourArc.timer <= 0) s.pourArc = null;
    }

    for (let i = 0; i < s.seats.length; i++) {
      const seat = s.seats[i];
      if (!seat.active) {
        seat.respawnTimer -= dt;
        if (seat.respawnTimer <= 0) {
          spawnTeaGuest(seat, s.rng, s.served);
          s.seatPop[i] = 1;
        }
      } else {
        seat.patience -= dt;
        if (seat.patience <= 0) {
          seat.active = false;
          seat.respawnTimer = 1.2;
          s.lives -= 1;
          s.combo = 0;
          audio.playHurt();
          juice.addShake(9);
          juice.addFlash('#DC2626', 0.22);
          juice.popup(110 + i * 170, 145, 'KHÁCH BỎ ĐI! -1', '#DC2626');
          if (s.lives <= 0) {
            s.over = true;
            s.overReason = `3 thực khách bỏ về vì chờ quá lâu (đã phục vụ ${s.served} bàn).`;
            return;
          }
        }
      }
    }

    let tea: TeaType | null = null;
    if (input.justPressed.has('Digit1') || input.justPressed.has('ArrowLeft') || input.justPressed.has('KeyA')) {
      tea = 0;
    } else if (
      input.justPressed.has('Digit2') ||
      input.justPressed.has('ArrowDown') ||
      input.justPressed.has('KeyS')
    ) {
      tea = 1;
    } else if (
      input.justPressed.has('Digit3') ||
      input.justPressed.has('ArrowRight') ||
      input.justPressed.has('KeyD')
    ) {
      tea = 2;
    } else if (input.justClicked && input.pointerY > 250) {
      if (input.pointerX < PACK_W / 3) tea = 0;
      else if (input.pointerX < (PACK_W * 2) / 3) tea = 1;
      else tea = 2;
    }

    if (tea === null) return;
    s.potAnim[tea] = 1;

    // Serve the most urgent active seat needing this tea
    let bestIdx = -1;
    let lowestP = Infinity;
    for (let i = 0; i < s.seats.length; i++) {
      const seat = s.seats[i];
      if (seat.active && seat.orders[0] === tea && seat.patience < lowestP) {
        lowestP = seat.patience;
        bestIdx = i;
      }
    }

    if (bestIdx >= 0) {
      const seat = s.seats[bestIdx];
      seat.orders.shift();
      const fromX = 110 + tea * 170;
      const sx = 110 + bestIdx * 170;
      s.pourArc = { fromX, toX: sx, color: TEA_COLORS[tea], timer: 0.36 };
      s.seatPop[bestIdx] = 0.85;

      if (seat.orders.length === 0) {
        seat.active = false;
        seat.respawnTimer = Math.max(0.45, 1.3 - s.served * 0.025);
        s.served += 1;
        s.combo += 1;
        const tip = Math.round((seat.patience / seat.maxPatience) * 60);
        const pts = 90 + tip + s.combo * 15;
        s.score += pts;
        audio.playScore(Math.min(8, s.combo));
        juice.starBurst(sx, 165, TEA_COLORS[tea], 10, 175);
        juice.petalBurst(sx, 155, tea === 2 ? '#F9A8D4' : '#86EFAC', 8, 120);
        juice.addZoom(0.014);
        juice.popup(sx, 125, `HÀI LÒNG +${pts}`, '#15803D');
      } else {
        seat.patience = Math.min(seat.maxPatience, seat.patience + 2.2);
        s.score += 50;
        audio.playTap(520);
        juice.burst(sx, 165, TEA_COLORS[tea], 8, 115, 60);
        juice.popup(sx, 130, 'CÒN 1 TÁCH!', '#B45309');
      }
    } else {
      // Wrong brew hurts patience of all active guests
      s.combo = 0;
      for (const seat of s.seats) {
        if (seat.active) seat.patience -= 1.35;
      }
      audio.playHurt();
      juice.addShake(6);
      juice.smokePuff(110 + tea * 170, 295, '#94A3B8', 5, 48);
      juice.popup(110 + tea * 170, 290, 'ĐỔ TRÀ! (-Kiên nhẫn)', '#DC2626');
    }
  },
  render(ctx, s) {
    // Warm sunlit traditional shoji tea pavilion backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, 232);
    bg.addColorStop(0, '#FFFBF2');
    bg.addColorStop(1, '#F1E2C8');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, PACK_W, PACK_H);

    // Shoji wooden lattice behind customers
    ctx.strokeStyle = 'rgba(161, 128, 88, 0.2)';
    ctx.lineWidth = 2;
    for (let x = 28; x < PACK_W; x += 56) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 224);
      ctx.stroke();
    }
    for (let y = 38; y < 224; y += 48) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(PACK_W, y);
      ctx.stroke();
    }

    // Warm golden morning sunlight shafts slanting across the tea pavilion
    drawSunShafts(ctx, PACK_W, 240, s.elapsed, 'rgba(251, 191, 36, 0.13)', 3);

    // Flanking wooden paper lanterns under eaves
    drawCornerLantern(ctx, 16, 46, s.elapsed, 0.4, '#DC2626');
    drawCornerLantern(ctx, PACK_W - 16, 46, s.elapsed, 1.9, '#D97706');

    // Grained hinoki wooden tea counter with beveled edge
    drawBeveledTile(ctx, -4, 222, PACK_W + 8, 22, 0, '#C69D6B', '#9E7342');
    const cg = ctx.createLinearGradient(0, 244, 0, PACK_H);
    cg.addColorStop(0, '#EFE2CA');
    cg.addColorStop(1, '#DECAA8');
    ctx.fillStyle = cg;
    ctx.fillRect(0, 244, PACK_W, PACK_H - 244);
    drawPaperGrain(ctx, PACK_W, PACK_H, false);

    // 3 illustrated tea house seats with lively breathing & mood expressions
    const kimonoColors = ['#3B6E5C', '#8C4A32', '#6B4C7A'];
    for (let i = 0; i < 3; i++) {
      const sx = 34 + i * 170;
      const seat = s.seats[i];
      const urgent = seat.active && seat.patience < 2.4;
      const popLift = Math.sin(s.seatPop[i] * Math.PI) * 5;
      const shiverX = urgent ? Math.sin(s.elapsed * 34 + i) * 2.2 : 0;

      drawBeveledTile(
        ctx,
        sx,
        28 - popLift * 0.4,
        152,
        184,
        16,
        '#FFFDF9',
        '#F7EFE0',
        urgent ? '#DC2626' : '#D9C3A0',
      );

      if (!seat.active) {
        ctx.fillStyle = '#B09B80';
        ctx.font = '700 12px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Đang chờ khách...', sx + 76, 124);
        continue;
      }

      const pRatio = clamp(seat.patience / seat.maxPatience, 0, 1);
      const breath = Math.sin(s.elapsed * 3.1 + i * 2.1) * 1.8;
      const gx = sx + 76 + shiverX;
      const gy = 76 + breath - popLift;

      // Illustrated tea guest (kimono shoulders, bun, warm face & mood expression)
      ctx.fillStyle = kimonoColors[i];
      ctx.beginPath();
      ctx.arc(gx, gy + 42, 30, Math.PI, 0);
      ctx.fill();
      // White kimono collar V
      ctx.strokeStyle = '#FFFBEB';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(gx - 10, gy + 22);
      ctx.lineTo(gx, gy + 36);
      ctx.lineTo(gx + 10, gy + 22);
      ctx.stroke();

      // Hair bun & head
      ctx.fillStyle = '#3B2B22';
      ctx.beginPath();
      ctx.arc(gx, gy - 24, 9, 0, Math.PI * 2);
      ctx.arc(gx, gy - 3, 21, 0, Math.PI * 2);
      ctx.fill();

      // Golden hairpin crown for VIP 2-cup guests
      if (seat.orders.length > 1) {
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(gx - 15, gy - 24);
        ctx.lineTo(gx + 15, gy - 24);
        ctx.stroke();
        ctx.fillStyle = '#FACC15';
        ctx.beginPath();
        ctx.arc(gx + 15, gy - 24, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Face
      ctx.fillStyle = pRatio < 0.32 ? '#FECACA' : '#FDE6C4';
      ctx.beginPath();
      ctx.arc(gx, gy, 16, 0, Math.PI * 2);
      ctx.fill();

      // Soft rosy cheeks when happy
      if (pRatio > 0.5) {
        ctx.fillStyle = 'rgba(244, 114, 182, 0.25)';
        ctx.beginPath();
        ctx.arc(gx - 9, gy + 3, 3.4, 0, Math.PI * 2);
        ctx.arc(gx + 9, gy + 3, 3.4, 0, Math.PI * 2);
        ctx.fill();
      }

      // Blinking eyes & reactive expression
      const blink = Math.sin(s.elapsed * 2.2 + i * 3.7) > 0.96;
      ctx.fillStyle = '#2C2218';
      if (blink) {
        ctx.fillRect(gx - 8, gy - 2, 4.5, 1.4);
        ctx.fillRect(gx + 3.5, gy - 2, 4.5, 1.4);
      } else {
        ctx.beginPath();
        ctx.arc(gx - 6, gy - 2, 2.1, 0, Math.PI * 2);
        ctx.arc(gx + 6, gy - 2, 2.1, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.strokeStyle = '#2C2218';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      if (pRatio > 0.55) {
        ctx.arc(gx, gy + 4, 4.5, 0.15 * Math.PI, 0.85 * Math.PI);
      } else if (pRatio > 0.3) {
        ctx.moveTo(gx - 4, gy + 7);
        ctx.lineTo(gx + 4, gy + 7);
      } else {
        ctx.arc(gx, gy + 11, 4.5, 1.15 * Math.PI, 1.85 * Math.PI);
      }
      ctx.stroke();

      // Impatient sweat drop when patience is low
      if (urgent) {
        const dropY = gy - 10 + ((s.elapsed * 18 + i) % 8);
        ctx.fillStyle = '#38BDF8';
        ctx.beginPath();
        ctx.arc(gx + 15, dropY, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Order badge with cup indicator
      const firstTea = seat.orders[0];
      drawBeveledTile(ctx, sx + 16, 124, 120, 36, 10, TEA_COLORS[firstTea], TEA_COLORS[firstTea], 'rgba(255,255,255,0.45)');
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        seat.orders.length > 1 ? `${TEA_NAMES[firstTea]} ×${seat.orders.length}` : TEA_NAMES[firstTea],
        sx + 76,
        147,
      );

      // Glossy patience bar
      drawGaugeBar(
        ctx,
        sx + 16,
        176,
        120,
        14,
        pRatio,
        pRatio < 0.32 ? '#DC2626' : pRatio < 0.6 ? '#D97706' : '#2F855A',
        '#E6D6BC',
      );
    }

    // Animated parabolic hot tea pouring arc flying from spout to guest seat!
    if (s.pourArc) {
      const prog = 1 - s.pourArc.timer / 0.36;
      const midX = (s.pourArc.fromX + s.pourArc.toX) * 0.5;
      const midY = 178 - Math.abs(s.pourArc.toX - s.pourArc.fromX) * 0.14;
      ctx.save();
      ctx.strokeStyle = s.pourArc.color;
      ctx.lineWidth = 6 * (1 - prog * 0.45);
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.85 * (1 - prog * 0.6);
      ctx.beginPath();
      ctx.moveTo(s.pourArc.fromX + 26, 298);
      ctx.quadraticCurveTo(midX, midY, s.pourArc.toX, 178);
      ctx.stroke();

      // Glossy hot liquid highlight thread
      ctx.strokeStyle = '#FFFBEB';
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.7 * (1 - prog);
      ctx.stroke();
      ctx.restore();
    }

    // 3 glazed ceramic teapots with tilting pour recoil & rising fragrant steam curls
    const potShades = [
      { top: '#38A169', bot: '#22543D', rim: '#9AE6B4' },
      { top: '#DD6B20', bot: '#9C4221', rim: '#FBD38D' },
      { top: '#D53F8C', bot: '#97266D', rim: '#FBB6CE' },
    ];
    for (let i = 0; i < 3; i++) {
      const kx = 34 + i * 170;
      const cx = kx + 76;
      const sh = potShades[i];
      const tilt = Math.sin(s.potAnim[i] * Math.PI);
      const lift = tilt * 6;
      drawBeveledTile(ctx, kx, 266 - lift * 0.35, 152, 134, 18, sh.top, sh.bot, sh.rim);

      // Rich organic rising steam curls above each hot ceramic teapot
      drawSteamCurl(ctx, cx + 12, 298 - lift, 32, s.elapsed, i * 0.37, 0.48, '#FFFBEB');

      // Tilting ceramic teapot silhouette (handle, spout, body, glaze highlight, lid knob)
      ctx.save();
      ctx.translate(cx, 318 - lift);
      ctx.rotate(tilt * 0.24);

      ctx.strokeStyle = 'rgba(255,255,255,0.88)';
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(-21, 0, 9, Math.PI * 0.5, Math.PI * 1.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(18, 4);
      ctx.quadraticCurveTo(30, -2, 33, -14);
      ctx.stroke();

      const pg = ctx.createRadialGradient(-7, -6, 3, 0, 0, 23);
      pg.addColorStop(0, 'rgba(255,255,255,0.52)');
      pg.addColorStop(1, 'rgba(255,255,255,0.14)');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.ellipse(0, 0, 22, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Lid knob
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, -18, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`[${i + 1}] ${TEA_NAMES[i]}`, cx, 366);
      ctx.font = '600 11px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.fillText('Chạm để rót trà nóng', cx, 386);
    }

    drawVignette(ctx, PACK_W, PACK_H, 0.16);
  },
  getHud(s) {
    return {
      score: s.score,
      combo: s.combo,
      lives: s.lives,
      maxLives: s.maxLives,
      metricLabel: 'Đã phục vụ',
      metricValue: `${s.served} khách`,
      dangerText: s.seats.some((x) => x.active && x.patience < 2.2) ? 'KHÁCH SẮP BỎ VỀ!' : undefined,
    };
  },
};

/* ============================================================================
 * #27 Lò Gốm Xoay Tay (pottery-wheel)
 * Sculpt 5 clay height rings to match the target vase before kiln timer fires!
 * ========================================================================== */
interface PotteryWheelState extends Pack30BaseState {
  potsDone: number;
  selectedBand: number;
  clay: number[]; // 5 radii in [26..116]
  clayVel: number[]; // radial sculpting velocity for elastic wet-clay wobble
  target: number[]; // 5 target radii
  timer: number;
  maxTimer: number;
  slipTimer: number;
}

/**
 * Pure coupled 5-band wet-clay plasticity physics step:
 * sculpting band `activeBand` gently pulls adjacent bands and damps elastic wobble.
 */
export function stepClayPhysics(
  clay: number[],
  clayVel: number[],
  activeBand: number,
  force: number,
  dt: number,
): void {
  if (
    !Array.isArray(clay) ||
    !Array.isArray(clayVel) ||
    clay.length < 5 ||
    clayVel.length < 5 ||
    !Number.isFinite(dt) ||
    dt <= 0 ||
    !Number.isFinite(force)
  ) {
    return;
  }
  const safeDt = Math.min(dt, 0.2);
  const band = Number.isInteger(activeBand) && activeBand >= 0 && activeBand <= 4 ? activeBand : -1;
  if (band >= 0 && Math.abs(force) > 0.01) {
    clayVel[band] = (Number.isFinite(clayVel[band]) ? clayVel[band] : 0) + force * safeDt;
    if (band > 0) clayVel[band - 1] = (Number.isFinite(clayVel[band - 1]) ? clayVel[band - 1] : 0) + force * 0.22 * safeDt;
    if (band < 4) clayVel[band + 1] = (Number.isFinite(clayVel[band + 1]) ? clayVel[band + 1] : 0) + force * 0.22 * safeDt;
  }
  const damp = Math.exp(-11 * safeDt);
  for (let i = 0; i < 5; i++) {
    const v = Number.isFinite(clayVel[i]) ? clayVel[i] * damp : 0;
    clayVel[i] = v;
    const c0 = Number.isFinite(clay[i]) ? clay[i] : 70;
    const next = clamp(c0 + v * safeDt, 26, 116);
    clay[i] = next;
    if ((next <= 26 && v < 0) || (next >= 116 && v > 0)) {
      clayVel[i] = Math.abs(v) > 8 ? -v * 0.25 : 0;
    }
  }
}

function nextPotBlueprint(s: PotteryWheelState): void {
  s.clay = [70, 70, 70, 70, 70];
  s.clayVel = [0, 0, 0, 0, 0];
  s.target = [0, 1, 2, 3, 4].map(() => Math.round(34 + s.rng() * 72));
  s.selectedBand = 2;
  s.maxTimer = Math.max(8.5, 13.5 - s.potsDone * 0.6);
  s.timer = s.maxTimer;
}

function potteryAccuracy(clay: number[], target: number[]): number {
  let err = 0;
  for (let i = 0; i < 5; i++) {
    err += Math.abs(clay[i] - target[i]);
  }
  const avgErr = err / 5;
  return clamp(Math.round(100 - avgErr * 1.45), 0, 100);
}

export const potteryWheelGame: Pack30GameDef<PotteryWheelState> = {
  id: 'pottery-wheel',
  number: 27,
  title: 'Lò Gốm Xoay Tay',
  category: 'sim',
  categoryLabel: 'Mô phỏng',
  difficulty: 'Vừa',
  rule5s: 'Nắn 5 tầng đất sét khớp khung nét đứt (≥72%) rồi bấm Space để nung bình gốm.',
  twist: 'Đất sét ẩm có độ dẻo liên kết giữa các tầng — nắn khéo léo trước khi lò nung đóng cửa!',
  controlsPc: '↑/↓ Chọn tầng · ←/→ Ép/Nở đất · Space Nung sớm (hoặc Kéo chuột trực tiếp)',
  controlsMobile: 'Chạm kéo trực tiếp trên thân bình đất sét để nắn độ rộng từng tầng',
  theme: 'light',
  bgHex: '#FBF1E4',
  surfaceHex: '#FFF9F0',
  borderHex: '#DFC3A5',
  accentHex: '#C25634',
  textHex: '#331E14',
  mutedHex: '#7A5948',
  mobilePad: 'dpad',
  init(rng) {
    const s: PotteryWheelState = {
      score: 0,
      combo: 0,
      lives: 3,
      maxLives: 3,
      over: false,
      overReason: '',
      rng,
      elapsed: 0,
      potsDone: 0,
      selectedBand: 2,
      clay: [70, 70, 70, 70, 70],
      clayVel: [0, 0, 0, 0, 0],
      target: [48, 86, 98, 62, 76],
      timer: 13.5,
      maxTimer: 13.5,
      slipTimer: 0,
    };
    nextPotBlueprint(s);
    return s;
  },
  step(s, dt, input, juice, audio) {
    s.elapsed += dt;
    s.timer -= dt;
    s.slipTimer = Math.max(0, s.slipTimer - dt);

    if (input.justPressed.has('ArrowUp') || input.justPressed.has('KeyW')) {
      s.selectedBand = Math.max(0, s.selectedBand - 1);
      audio.playTap(380);
    }
    if (input.justPressed.has('ArrowDown') || input.justPressed.has('KeyS')) {
      s.selectedBand = Math.min(4, s.selectedBand + 1);
      audio.playTap(320);
    }

    let sculptForce = 0;
    if (input.keys.has('ArrowLeft') || input.keys.has('KeyA')) {
      sculptForce -= 1280;
    }
    if (input.keys.has('ArrowRight') || input.keys.has('KeyD')) {
      sculptForce += 1280;
    }

    // Direct pointer sculpting on the wet clay silhouette
    if (input.pointerDown && input.pointerY >= 86 && input.pointerY <= 336) {
      const band = clamp(Math.floor((input.pointerY - 86) / 50), 0, 4);
      s.selectedBand = band;
      const desiredR = clamp(Math.abs(input.pointerX - PACK_W / 2), 26, 116);
      const diff = desiredR - s.clay[band];
      sculptForce += clamp(diff * 46, -1500, 1500);
    }

    stepClayPhysics(s.clay, s.clayVel, s.selectedBand, sculptForce, dt);

    // Emit centrifugal wet terracotta slip droplets while actively sculpting
    if (Math.abs(s.clayVel[s.selectedBand]) > 35 && s.slipTimer <= 0) {
      s.slipTimer = 0.08;
      const sy = 86 + s.selectedBand * 50 + 25;
      const sr = s.clay[s.selectedBand];
      const side = s.rng() < 0.5 ? -1 : 1;
      juice.sparkBurst(PACK_W / 2 + side * (sr + 2), sy, '#C25634', 3, 95, 190);
    }

    const fireNow =
      s.timer <= 0 ||
      input.justPressed.has('Space') ||
      input.justPressed.has('Enter') ||
      (input.justClicked && input.pointerY > 362);

    if (fireNow) {
      const acc = potteryAccuracy(s.clay, s.target);
      if (acc >= 72) {
        s.potsDone += 1;
        s.combo += 1;
        const pts = 120 + acc * 2 + s.combo * 25;
        s.score += pts;
        audio.playFanfare();
        juice.sparkBurst(PACK_W / 2, 210, '#F59E0B', 20, 185, 120);
        juice.ring(PACK_W / 2, 210, '#16A34A', 76);
        juice.popup(PACK_W / 2, 120, `ĐẠT ${acc}%! +${pts}`, '#15803D');
        nextPotBlueprint(s);
      } else {
        s.lives -= 1;
        s.combo = 0;
        audio.playHurt();
        juice.addShake(10);
        juice.addFlash('#DC2626', 0.25);
        juice.sparkBurst(PACK_W / 2, 210, '#9A3412', 18, 175, 220);
        juice.popup(PACK_W / 2, 130, `CHỈ ${acc}% (<72%) — NỨT LÒ!`, '#DC2626');
        if (s.lives <= 0) {
          s.over = true;
          s.overReason = `3 bình gốm nứt vỡ vì sai khuôn (hoàn thành ${s.potsDone} bình).`;
        } else {
          nextPotBlueprint(s);
        }
      }
    }
  },
  render(ctx, s) {
    // Warm sunlit terracotta ceramic workshop backdrop
    const bg = ctx.createRadialGradient(PACK_W / 2, 200, 30, PACK_W / 2, 220, 345);
    bg.addColorStop(0, '#FFF9F0');
    bg.addColorStop(1, '#EAD7BF');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, PACK_W, PACK_H);
    drawPaperGrain(ctx, PACK_W, PACK_H, false);

    // Warm diagonal sunlit studio window shaft
    ctx.fillStyle = 'rgba(255, 250, 235, 0.24)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(195, 0);
    ctx.lineTo(360, PACK_H);
    ctx.lineTo(130, PACK_H);
    ctx.closePath();
    ctx.fill();

    // Pottery studio wooden shelves with miniature glazed display vases
    ctx.fillStyle = '#B88F68';
    ctx.fillRect(18, 132, 78, 7);
    ctx.fillRect(PACK_W - 96, 174, 78, 7);
    // Miniature jade & cobalt vases on shelves
    ctx.fillStyle = '#2A6F62';
    ctx.beginPath();
    ctx.ellipse(44, 118, 12, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(39, 100, 10, 6);
    ctx.fillStyle = '#B45309';
    ctx.beginPath();
    ctx.ellipse(72, 122, 9, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3B6E8C';
    ctx.beginPath();
    ctx.ellipse(PACK_W - 56, 158, 11, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(PACK_W - 61, 138, 10, 6);

    const acc = potteryAccuracy(s.clay, s.target);
    const tRatio = clamp(s.timer / s.maxTimer, 0, 1);

    // Kiln timer bar
    drawGaugeBar(ctx, 80, 18, 400, 14, tRatio, tRatio < 0.28 ? '#DC2626' : '#C25634', '#E5D1BA');

    ctx.fillStyle = '#331E14';
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      `ĐỘ KHỚP KHUÔN: ${acc}% (Cần ≥72%) · Kéo ngang trên thân đất để nắn`,
      PACK_W / 2,
      54,
    );

    const wheelX = PACK_W / 2;

    // Warm emerald kiln-ready aura behind vase once accuracy >= 72%
    if (acc >= 72) {
      drawGlowCircle(ctx, wheelX, 212, 145, 'rgba(34, 197, 94, 0.2)', 'rgba(34, 197, 94, 0)');
    }

    // Spinning wooden potter's wheel disc & iron spindle
    ctx.fillStyle = '#5C4738';
    ctx.fillRect(wheelX - 18, 348, 36, 22);
    drawBeveledTile(ctx, wheelX - 134, 336, 268, 18, 9, '#A6876E', '#69513F', '#4A3728');
    // Multiple rotating wheel tick marks showing continuous spin
    for (let k = 0; k < 3; k++) {
      const ang = s.elapsed * 10 + (k * Math.PI * 2) / 3;
      if (Math.cos(ang) > -0.1) {
        const sx = wheelX + Math.sin(ang) * 116;
        ctx.fillStyle = `rgba(255, 244, 230, ${0.22 + Math.max(0, Math.cos(ang)) * 0.45})`;
        ctx.fillRect(sx - 5, 341, 10, 6);
      }
    }

    // Build smooth continuous curved vase silhouette across the 5 sculpted radii
    const bandY = [86, 136, 186, 236, 286, 336];
    const traceVasePath = (radii: number[], wobbleAmp: number) => {
      const ptsR = radii.map((r, i) => ({
        x: wheelX + r + Math.sin(s.elapsed * 16 + i * 1.1) * wobbleAmp,
        y: 86 + i * 50 + 25,
      }));
      const ptsL = radii.map((r, i) => ({
        x: wheelX - r + Math.sin(s.elapsed * 16 + i * 1.1) * wobbleAmp,
        y: 86 + i * 50 + 25,
      }));
      ctx.beginPath();
      ctx.moveTo(wheelX - radii[0], bandY[0]);
      ctx.lineTo(wheelX + radii[0], bandY[0]);
      ctx.lineTo(ptsR[0].x, ptsR[0].y);
      for (let i = 0; i < 4; i++) {
        const my = (ptsR[i].y + ptsR[i + 1].y) / 2;
        ctx.bezierCurveTo(ptsR[i].x, my, ptsR[i + 1].x, my, ptsR[i + 1].x, ptsR[i + 1].y);
      }
      ctx.lineTo(wheelX + radii[4], bandY[5]);
      ctx.lineTo(wheelX - radii[4], bandY[5]);
      ctx.lineTo(ptsL[4].x, ptsL[4].y);
      for (let i = 4; i > 0; i--) {
        const my = (ptsL[i].y + ptsL[i - 1].y) / 2;
        ctx.bezierCurveTo(ptsL[i].x, my, ptsL[i - 1].x, my, ptsL[i - 1].x, ptsL[i - 1].y);
      }
      ctx.closePath();
    };

    // Cylindrical 3D wet terracotta clay shading + glossy specular ridge
    const cg = ctx.createLinearGradient(wheelX - 115, 0, wheelX + 115, 0);
    cg.addColorStop(0, '#783219');
    cg.addColorStop(0.24, '#E8855A');
    cg.addColorStop(0.36, '#F5A57E');
    cg.addColorStop(0.58, '#C25634');
    cg.addColorStop(1, '#6B2813');

    ctx.save();
    traceVasePath(s.clay, 1.5);
    ctx.fillStyle = cg;
    ctx.fill();
    ctx.clip();

    // Wet ceramic specular light sheen along left-center curve
    ctx.fillStyle = 'rgba(255, 247, 237, 0.19)';
    ctx.fillRect(wheelX - 58, 84, 24, 256);

    // Horizontal potter's wheel spin rib grooves + selected band highlight
    const spinPhase = (s.elapsed * 22) % 12;
    for (let i = 0; i < 5; i++) {
      const by = 86 + i * 50;
      if (i === s.selectedBand) {
        ctx.fillStyle = 'rgba(255, 247, 237, 0.18)';
        ctx.fillRect(wheelX - 130, by, 260, 50);
      }
      ctx.strokeStyle = 'rgba(70, 25, 10, 0.18)';
      ctx.lineWidth = 1.4;
      for (let ry = by + spinPhase; ry < by + 50; ry += 12) {
        ctx.beginPath();
        ctx.moveTo(wheelX - 130, ry);
        ctx.lineTo(wheelX + 130, ry);
        ctx.stroke();
      }
    }
    ctx.restore();

    // Rim ellipse at top mouth of vase
    ctx.fillStyle = '#5E2310';
    ctx.beginPath();
    ctx.ellipse(wheelX, bandY[0], s.clay[0], 7.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FDBA74';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Crisp dashed blueprint target silhouette + per-band alignment check dots
    ctx.save();
    traceVasePath(s.target, 0);
    ctx.setLineDash([7, 5]);
    ctx.strokeStyle = acc >= 72 ? '#15803D' : '#1E40AF';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.restore();

    // Per-band alignment status indicator dots on right margin
    for (let i = 0; i < 5; i++) {
      const by = 86 + i * 50 + 25;
      const bandErr = Math.abs(s.clay[i] - s.target[i]);
      const matched = bandErr <= 11;
      ctx.fillStyle = matched ? '#16A34A' : bandErr <= 22 ? '#D97706' : '#CBD5E1';
      ctx.beginPath();
      ctx.arc(wheelX + 136, by, i === s.selectedBand ? 5.2 : 3.8, 0, Math.PI * 2);
      ctx.fill();
      if (i === s.selectedBand) {
        ctx.strokeStyle = '#331E14';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
    }

    // Animated sculptor caliper/thumb guides flanking the selected clay band
    const selY = 86 + s.selectedBand * 50 + 25;
    const selR = s.clay[s.selectedBand];
    const pressPulse = Math.sin(s.elapsed * 9) * 2;
    ctx.fillStyle = '#9A3412';
    ctx.strokeStyle = '#FEF3C7';
    ctx.lineWidth = 1.6;
    // Left caliper bracket
    ctx.beginPath();
    ctx.roundRect(wheelX - selR - 20 - pressPulse, selY - 11, 12, 22, 5);
    ctx.fill();
    ctx.stroke();
    // Right caliper bracket
    ctx.beginPath();
    ctx.roundRect(wheelX + selR + 8 + pressPulse, selY - 11, 12, 22, 5);
    ctx.fill();
    ctx.stroke();

    // Sculpted Fire Kiln button
    drawBeveledTile(
      ctx,
      PACK_W / 2 - 115,
      368,
      230,
      48,
      12,
      acc >= 72 ? '#16A34A' : '#B45309',
      acc >= 72 ? '#14532D' : '#7C2D12',
      acc >= 72 ? '#86EFAC' : '#FDBA74',
    );
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 14px system-ui, sans-serif';
    ctx.fillText(`[Space] NUNG BÌNH (${acc}%)`, PACK_W / 2, 397);
  },
  getHud(s) {
    const acc = potteryAccuracy(s.clay, s.target);
    return {
      score: s.score,
      combo: s.combo,
      lives: s.lives,
      maxLives: s.maxLives,
      metricLabel: 'Khớp khuôn',
      metricValue: `${acc}%`,
      dangerText: s.timer < 3 ? 'SẮP ĐÓNG LÒ!' : undefined,
    };
  },
};

/* ============================================================================
 * #28 Cân Bằng Hệ Sinh Thái Hồ (pond-balance)
 * Keep Algae, Small Fish, and Cranes all inside safe bounds (10%..95%)!
 * ========================================================================== */
interface PondBalanceState extends Pack30BaseState {
  algae: number;
  fish: number;
  cranes: number;
  cooldown: number;
  season: 'Nắng ấm' | 'Nắng gắt (Tảo tăng)' | 'Hạc di cư (+Hạc)' | 'Mùa cá đẻ (+Cá)';
  seasonTimer: number;
  scoreAccum: number;
  balanceStreak?: number;
}

const POND_SEASONS: PondBalanceState['season'][] = [
  'Nắng ấm',
  'Nắng gắt (Tảo tăng)',
  'Hạc di cư (+Hạc)',
  'Mùa cá đẻ (+Cá)',
];

const pondBalanceGame: Pack30GameDef<PondBalanceState> = {
  id: 'pond-balance',
  number: 28,
  title: 'Cân Bằng Hệ Sinh Thái Hồ',
  category: 'sim',
  categoryLabel: 'Mô phỏng',
  difficulty: 'Cao thủ',
  rule5s: 'Giữ cả 3 loài Tảo, Cá Nhỏ và Hạc trong vùng an toàn (10%–95%) càng lâu càng tốt.',
  twist: 'Chuỗi thức ăn tự tác động chéo theo thời tiết: Cá ăn Tảo, Hạc ăn Cá — 1 loài tuyệt chủng hoặc quá tải sẽ phá vỡ hồ!',
  controlsPc: '[1] +Tảo · [2] +Cá · [3] -Hạc · [4] +Hạc (hoặc Click 4 nút chăm hồ)',
  controlsMobile: 'Chạm 4 nút điều tiết Tảo / Cá / Hạc ngay trên mặt hồ',
  theme: 'light',
  bgHex: '#EDF6F2',
  surfaceHex: '#FFFFFF',
  borderHex: '#BDD9CE',
  accentHex: '#1D7A67',
  textHex: '#17302A',
  mutedHex: '#4E7067',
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
      algae: 54,
      fish: 50,
      cranes: 46,
      cooldown: 0,
      season: 'Nắng ấm',
      seasonTimer: 6,
      scoreAccum: 0,
      balanceStreak: 0,
    };
  },
  step(s, dt, input, juice, audio) {
    s.elapsed += dt;
    s.cooldown = Math.max(0, s.cooldown - dt);

    // Season rotation
    s.seasonTimer -= dt;
    if (s.seasonTimer <= 0) {
      s.seasonTimer = 6.5;
      s.season = POND_SEASONS[Math.floor(s.rng() * POND_SEASONS.length)];
      juice.popup(PACK_W / 2, 74, `THỜI TIẾT: ${s.season}`, '#0F766E');
    }

    // Lotka-Volterra coupled dynamics integrated with 2nd-order RK2 midpoint method
    const pace = 1 + Math.min(0.85, s.elapsed * 0.015);
    const seasonA = s.season === 'Nắng gắt (Tảo tăng)' ? 11 : 0;
    const seasonC = s.season === 'Hạc di cư (+Hạc)' ? 10 : 0;
    const seasonF = s.season === 'Mùa cá đẻ (+Cá)' ? 10 : 0;

    const deriv = (a: number, f: number, c: number): [number, number, number] => [
      (11.5 - (f - 35) * 0.32) * pace + seasonA,
      ((a - 45) * 0.28 - (c - 36) * 0.34) * pace + seasonF,
      ((f - 48) * 0.28 - 2.2) * pace + seasonC,
    ];
    const [k1A, k1F, k1C] = deriv(s.algae, s.fish, s.cranes);
    const halfDt = dt * 0.5;
    const [k2A, k2F, k2C] = deriv(
      s.algae + k1A * halfDt,
      s.fish + k1F * halfDt,
      s.cranes + k1C * halfDt,
    );

    s.algae += k2A * dt;
    s.fish += k2F * dt;
    s.cranes += k2C * dt;

    // Actions
    let act: number | null = null;
    if (input.justPressed.has('Digit1') || input.justPressed.has('KeyD') || input.justPressed.has('ArrowLeft')) act = 0;
    else if (input.justPressed.has('Digit2') || input.justPressed.has('KeyF') || input.justPressed.has('ArrowDown')) act = 1;
    else if (input.justPressed.has('Digit3') || input.justPressed.has('KeyJ') || input.justPressed.has('ArrowUp')) act = 2;
    else if (input.justPressed.has('Digit4') || input.justPressed.has('KeyK') || input.justPressed.has('ArrowRight')) act = 3;
    else if (input.justClicked && input.pointerY > 330) {
      act = clamp(Math.floor((input.pointerX - 24) / 128), 0, 3);
    }

    if (act !== null && s.cooldown <= 0) {
      s.cooldown = 0.35;
      audio.playTap(360 + act * 75);
      if (act === 0) {
        s.algae = Math.min(98, s.algae + 17);
        juice.popup(115, 250, '+TẢO', '#15803D');
      } else if (act === 1) {
        s.fish = Math.min(98, s.fish + 16);
        s.algae = Math.max(4, s.algae - 6);
        juice.popup(280, 250, '+CÁ', '#0284C7');
      } else if (act === 2) {
        s.cranes = Math.max(4, s.cranes - 18);
        juice.popup(445, 250, 'XUA HẠC', '#B45309');
      } else {
        s.cranes = Math.min(98, s.cranes + 16);
        juice.popup(445, 250, 'GỌI HẠC', '#D97706');
      }
    }

    // Score ticks while balanced
    const inSafe = (v: number) => v >= 12 && v <= 92;
    if (inSafe(s.algae) && inSafe(s.fish) && inSafe(s.cranes)) {
      s.balanceStreak = (s.balanceStreak ?? 0) + dt;
      s.scoreAccum += dt * 32;
      if (s.scoreAccum >= 10) {
        const add = Math.floor(s.scoreAccum);
        s.scoreAccum -= add;
        s.score += add;
        s.combo = Math.floor(s.balanceStreak / 5) + 1;
      }
    }

    // Check collapse
    const checkSpecies = (val: number, name: string): boolean => {
      if (val <= 1 || val >= 99) {
        s.lives = Math.max(0, s.lives - 1);
        s.combo = 0;
        s.balanceStreak = 0;
        audio.playHurt();
        juice.addShake(10);
        juice.addFlash('#DC2626', 0.25);
        juice.popup(PACK_W / 2, 150, `${name} ${val <= 1 ? 'TUYỆT CHỦNG' : 'QUÁ TẢI'}! -1`, '#DC2626');
        if (s.lives <= 0) {
          s.over = true;
          s.overReason = `Hệ sinh thái hồ sụp đổ vì ${name} mất cân bằng (${Math.round(s.elapsed)}s).`;
        }
        return true;
      }
      return false;
    };

    if (checkSpecies(s.algae, 'Tảo')) s.algae = 48;
    else if (checkSpecies(s.fish, 'Cá nhỏ')) s.fish = 48;
    else if (checkSpecies(s.cranes, 'Hạc')) s.cranes = 48;
  },
  render(ctx, s) {
    // Live sunlit botanical pond backdrop
    const pondBg = ctx.createLinearGradient(0, 0, 0, PACK_H);
    pondBg.addColorStop(0, '#E3F5EE');
    pondBg.addColorStop(0.55, '#CBEAE0');
    pondBg.addColorStop(1, '#B3DFD1');
    ctx.fillStyle = pondBg;
    ctx.fillRect(0, 0, PACK_W, PACK_H);

    // Dynamic living ecosystem fauna swimming & gliding behind gauges!
    const algaeDots = Math.round(clamp(s.algae / 8, 1, 12));
    for (let i = 0; i < algaeDots; i++) {
      const ax = 48 + ((i * 61) % (PACK_W - 96));
      const ay = 110 + ((i * 47) % 190) + Math.sin(s.elapsed * 1.8 + i) * 4;
      ctx.fillStyle = 'rgba(22, 163, 74, 0.22)';
      ctx.beginPath();
      ctx.arc(ax, ay, 13, 0.2, Math.PI * 1.9);
      ctx.lineTo(ax, ay);
      ctx.closePath();
      ctx.fill();
    }

    const fishCount = Math.round(clamp(s.fish / 12, 1, 8));
    for (let i = 0; i < fishCount; i++) {
      const fx = ((s.elapsed * (32 + (i % 3) * 10) + i * 97) % (PACK_W + 60)) - 30;
      const fy = 128 + ((i * 43) % 165) + Math.sin(s.elapsed * 3 + i) * 6;
      ctx.fillStyle = 'rgba(2, 132, 199, 0.24)';
      ctx.beginPath();
      ctx.ellipse(fx, fy, 11, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(fx - 9, fy);
      ctx.lineTo(fx - 17, fy - 5);
      ctx.lineTo(fx - 17, fy + 5);
      ctx.closePath();
      ctx.fill();
    }

    const craneCount = Math.round(clamp(s.cranes / 18, 1, 5));
    for (let i = 0; i < craneCount; i++) {
      const cx = PACK_W - (((s.elapsed * 24 + i * 130) % (PACK_W + 80)) - 40);
      const cy = 78 + (i % 3) * 34 + Math.sin(s.elapsed * 2.5 + i) * 5;
      const wing = Math.sin(s.elapsed * 6 + i) * 6;
      ctx.strokeStyle = 'rgba(180, 83, 9, 0.34)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(cx - 12, cy + wing);
      ctx.quadraticCurveTo(cx - 5, cy - 5, cx, cy);
      ctx.quadraticCurveTo(cx + 5, cy - 5, cx + 12, cy + wing);
      ctx.stroke();
    }

    // Season banner pill-free clean header bar
    drawBeveledTile(ctx, 42, 10, PACK_W - 84, 30, 8, 'rgba(255,255,255,0.88)', 'rgba(235,248,243,0.88)', '#A7D3C5');
    ctx.fillStyle = '#17302A';
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`THỜI TIẾT: ${s.season}  ·  An toàn: 12%–92%`, PACK_W / 2, 30);

    // 3 frosted glass vertical ecosystem water-columns
    const species = [
      { name: 'TẢO XANH', val: s.algae, top: '#22C55E', bot: '#15803D', x: 94 },
      { name: 'CÁ NHỎ', val: s.fish, top: '#38BDF8', bot: '#0369A1', x: 254 },
      { name: 'HẠC TRẮNG', val: s.cranes, top: '#F59E0B', bot: '#B45309', x: 414 },
    ];

    for (const sp of species) {
      const gx = sp.x;
      const gy = 70;
      const gw = 52;
      const gh = 216;
      const danger = sp.val < 16 || sp.val > 88;

      // Frosted glass column
      drawBeveledTile(ctx, gx, gy, gw, gh, 14, 'rgba(255,255,255,0.78)', 'rgba(214,234,226,0.78)', '#8BB8A8');

      // Top & bottom danger zone tints
      ctx.fillStyle = 'rgba(220, 38, 38, 0.22)';
      ctx.fillRect(gx + 2, gy + 2, gw - 4, gh * 0.11);
      ctx.fillRect(gx + 2, gy + gh * 0.89 - 2, gw - 4, gh * 0.11);

      // Liquid level fill
      const fillH = Math.max(8, gh * clamp(sp.val / 100, 0, 1));
      const lg = ctx.createLinearGradient(0, gy + gh - fillH, 0, gy + gh);
      lg.addColorStop(0, danger ? '#F87171' : sp.top);
      lg.addColorStop(1, danger ? '#B91C1C' : sp.bot);
      ctx.fillStyle = lg;
      roundRect(ctx, gx + 4, gy + gh - fillH + 2, gw - 8, Math.max(6, fillH - 4), 10);
      ctx.fill();

      // Vertical glass specular streak
      ctx.fillStyle = 'rgba(255,255,255,0.34)';
      ctx.fillRect(gx + 8, gy + 10, 5, gh - 20);

      ctx.fillStyle = '#17302A';
      ctx.font = '900 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(sp.name, gx + gw / 2, gy + gh + 22);
      ctx.fillStyle = danger ? '#DC2626' : '#1E463B';
      ctx.fillText(`${Math.round(sp.val)}%`, gx + gw / 2, gy - 8);
    }

    // 4 sculpted care buttons
    const actions = [
      { label: '[1] +Tảo', top: '#22C55E', bot: '#15803D', rim: '#BBF7D0' },
      { label: '[2] +Cá', top: '#0EA5E9', bot: '#0369A1', rim: '#BAE6FD' },
      { label: '[3] -Hạc', top: '#D97706', bot: '#92400E', rim: '#FDE68A' },
      { label: '[4] +Hạc', top: '#F59E0B', bot: '#B45309', rim: '#FEF08A' },
    ];
    for (let i = 0; i < 4; i++) {
      const bx = 24 + i * 130;
      const onCd = s.cooldown > 0;
      drawBeveledTile(
        ctx,
        bx,
        344,
        122,
        68,
        12,
        onCd ? '#94A3B8' : actions[i].top,
        onCd ? '#64748B' : actions[i].bot,
        onCd ? '#CBD5E1' : actions[i].rim,
      );
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(actions[i].label, bx + 61, 383);
    }
  },
  getHud(s) {
    const danger =
      s.algae < 16 || s.algae > 88 || s.fish < 16 || s.fish > 88 || s.cranes < 16 || s.cranes > 88;
    return {
      score: s.score,
      combo: s.combo,
      lives: s.lives,
      maxLives: s.maxLives,
      metricLabel: 'Sinh tồn',
      metricValue: `${Math.floor(s.elapsed)}s`,
      dangerText: danger ? 'MẤT CÂN BẰNG!' : undefined,
    };
  },
};

/* ============================================================================
 * #29 Điều Phối Ngã Tư Đèn Xanh (crossroad-flow)
 * Flip N-S vs E-W green lights without crashing cars or causing road rage!
 * ========================================================================== */
interface TrafficCar {
  axis: 'ns' | 'ew';
  pos: number; // 0..PACK_H or 0..PACK_W
  speed: number;
  waitTime: number;
  color: string;
  passed: boolean;
}

interface CrossroadFlowState extends Pack30BaseState {
  nsGreen: boolean;
  cars: TrafficCar[];
  spawnTimer: number;
  crossed: number;
}

const CX = PACK_W / 2;
const CY = PACK_H / 2;

const crossroadFlowGame: Pack30GameDef<CrossroadFlowState> = {
  id: 'crossroad-flow',
  number: 29,
  title: 'Điều Phối Ngã Tư Đèn Xanh',
  category: 'sim',
  categoryLabel: 'Mô phỏng',
  difficulty: 'Thử thách',
  rule5s: 'Bấm Space hoặc chạm màn hình đảo Đèn Xanh Bắc–Nam ⇄ Đông–Tây cho xe qua ngã tư an toàn.',
  twist: 'Đổi đèn khi xe còn kẹt giữa giao lộ sẽ gây va chạm — để xe chờ đèn đỏ quá 7 giây sẽ kẹt xe bùng nổ!',
  controlsPc: 'Space / Enter / Click bất kỳ đâu trên ngã tư để đảo đèn',
  controlsMobile: 'Chạm trực tiếp vào ngã tư để đảo đèn xanh/đỏ',
  theme: 'dark',
  bgHex: '#18202C',
  surfaceHex: '#222C3C',
  borderHex: '#35455C',
  accentHex: '#22C55E',
  textHex: '#F8FAFC',
  mutedHex: '#9EB0C7',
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
      nsGreen: true,
      cars: [],
      spawnTimer: 0.4,
      crossed: 0,
    };
  },
  step(s, dt, input, juice, audio) {
    s.elapsed += dt;

    if (
      input.justPressed.has('Space') ||
      input.justPressed.has('Enter') ||
      input.justPressed.has('ArrowUp') ||
      input.justPressed.has('ArrowDown') ||
      input.justClicked
    ) {
      s.nsGreen = !s.nsGreen;
      audio.playTap(s.nsGreen ? 520 : 390);
      juice.ring(CX, CY, s.nsGreen ? '#22C55E' : '#F59E0B', 42);
    }

    s.spawnTimer -= dt;
    if (s.spawnTimer <= 0) {
      s.spawnTimer = Math.max(0.58, 1.35 - s.elapsed * 0.012);
      const axis: 'ns' | 'ew' = s.rng() < 0.5 ? 'ns' : 'ew';
      const palette = ['#38BDF8', '#F59E0B', '#F472B6', '#A78BFA', '#34D399'];
      const tooClose = s.cars.some((c) => c.axis === axis && c.pos < 54);
      if (!tooClose) {
        s.cars.push({
          axis,
          pos: -20,
          speed: 135 + Math.min(60, s.elapsed * 0.9),
          waitTime: 0,
          color: palette[Math.floor(s.rng() * palette.length)],
          passed: false,
        });
      }
    }

    // Move cars with queuing logic
    for (const axis of ['ns', 'ew'] as const) {
      const laneCars = s.cars.filter((c) => c.axis === axis).sort((a, b) => b.pos - a.pos);
      const stopLine = axis === 'ns' ? CY - 56 : CX - 56;
      const isGreen = axis === 'ns' ? s.nsGreen : !s.nsGreen;

      for (let i = 0; i < laneCars.length; i++) {
        const car = laneCars[i];
        const ahead = i > 0 ? laneCars[i - 1] : null;
        let blocked = false;

        if (!isGreen && car.pos <= stopLine && car.pos >= stopLine - 18) {
          blocked = true;
        }
        if (ahead && ahead.pos - car.pos < 44) {
          blocked = true;
        }

        if (blocked) {
          car.waitTime += dt;
          if (car.waitTime >= 7.2) {
            // Road rage jam!
            car.pos = 9999;
            s.lives = Math.max(0, s.lives - 1);
            s.combo = 0;
            audio.playHurt();
            juice.addShake(9);
            juice.addFlash('#EF4444', 0.25);
            juice.popup(CX, CY - 40, 'KẸT XE QUÁ LÂU! -1', '#FCA5A5');
            if (s.lives <= 0) {
              s.over = true;
              s.overReason = `Đèn đỏ kéo dài gây ùn tắc nghiêm trọng (${s.crossed} xe qua).`;
              return;
            }
            continue;
          }
        } else {
          car.waitTime = Math.max(0, car.waitTime - dt * 2);
          car.pos += car.speed * dt;
        }

        const exitLine = axis === 'ns' ? CY + 54 : CX + 54;
        if (!car.passed && car.pos > exitLine) {
          car.passed = true;
          s.crossed += 1;
          s.combo += 1;
          const pts = 35 + Math.min(40, s.combo * 3);
          s.score += pts;
          audio.playScore(Math.min(8, Math.ceil(s.combo / 2)));
        }
      }
    }

    // Check collisions inside intersection box
    const nsInBox = s.cars.filter((c) => c.axis === 'ns' && Math.abs(c.pos - CY) < 28);
    const ewInBox = s.cars.filter((c) => c.axis === 'ew' && Math.abs(c.pos - CX) < 28);
    if (nsInBox.length > 0 && ewInBox.length > 0) {
      nsInBox[0].pos = 9999;
      ewInBox[0].pos = 9999;
      s.lives = Math.max(0, s.lives - 1);
      s.combo = 0;
      audio.playHurt();
      juice.addShake(12);
      juice.addFlash('#EF4444', 0.3);
      juice.burst(CX, CY, '#F97316', 20, 190, 60);
      juice.popup(CX, CY - 24, 'VA CHẠM NGÃ TƯ! -1', '#FCA5A5');
      if (s.lives <= 0) {
        s.over = true;
        s.overReason = `Xảy ra tai nạn tại giao lộ sau ${s.crossed} lượt xe an toàn.`;
      }
    }

    s.cars = s.cars.filter((c) => c.pos < (c.axis === 'ns' ? PACK_H + 35 : PACK_W + 35));
  },
  render(ctx, s) {
    // Twilight urban park lawns
    ctx.fillStyle = '#16272B';
    ctx.fillRect(0, 0, PACK_W, PACK_H);

    // Sidewalk concrete curbs framing the 4 city blocks
    ctx.fillStyle = '#3B4859';
    ctx.fillRect(CX - 50, 0, 100, PACK_H);
    ctx.fillRect(0, CY - 50, PACK_W, 100);

    // Dark asphalt avenues
    ctx.fillStyle = '#252E3C';
    ctx.fillRect(CX - 42, 0, 84, PACK_H);
    ctx.fillRect(0, CY - 42, PACK_W, 84);

    // Corner park trees
    for (const [tx, ty] of [
      [76, 72], [156, 118], [PACK_W - 88, 86], [PACK_W - 150, 112],
      [96, PACK_H - 96], [164, PACK_H - 72], [PACK_W - 92, PACK_H - 86], [PACK_W - 166, PACK_H - 110],
    ]) {
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.arc(tx + 3, ty + 4, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1D4D3E';
      ctx.beginPath();
      ctx.arc(tx, ty, 19, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2A6B56';
      ctx.beginPath();
      ctx.arc(tx - 4, ty - 4, 11, 0, Math.PI * 2);
      ctx.fill();
    }

    // Dashed lane center lines
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.35)';
    ctx.lineWidth = 2;
    ctx.setLineDash([12, 12]);
    ctx.beginPath();
    ctx.moveTo(CX, 0);
    ctx.lineTo(CX, CY - 58);
    ctx.moveTo(CX, CY + 58);
    ctx.lineTo(CX, PACK_H);
    ctx.moveTo(0, CY);
    ctx.lineTo(CX - 58, CY);
    ctx.moveTo(CX + 58, CY);
    ctx.lineTo(PACK_W, CY);
    ctx.stroke();
    ctx.setLineDash([]);

    // White zebra crosswalk stripes
    ctx.fillStyle = 'rgba(241, 245, 249, 0.42)';
    for (let offset = -32; offset <= 24; offset += 14) {
      ctx.fillRect(CX + offset, CY - 54, 8, 10);
      ctx.fillRect(CX + offset, CY + 44, 8, 10);
      ctx.fillRect(CX - 54, CY + offset, 10, 8);
      ctx.fillRect(CX + 44, CY + offset, 10, 8);
    }

    // Glowing traffic light housings with lens halos
    const drawSignal = (x: number, y: number, green: boolean) => {
      drawGlowCircle(ctx, x, y, 26, green ? 'rgba(34,197,94,0.45)' : 'rgba(239,68,68,0.45)', 'rgba(0,0,0,0)');
      drawBeveledTile(ctx, x - 14, y - 14, 28, 28, 8, '#1E293B', '#0F172A', '#64748B');
      ctx.fillStyle = green ? '#4ADE80' : '#F87171';
      ctx.beginPath();
      ctx.arc(x, y, 8.5, 0, Math.PI * 2);
      ctx.fill();
    };
    drawSignal(CX + 62, CY - 62, s.nsGreen);
    drawSignal(CX - 62, CY + 62, !s.nsGreen);

    // Illuminated stop bars
    ctx.fillStyle = s.nsGreen ? '#22C55E' : '#EF4444';
    ctx.fillRect(CX - 36, CY - 44, 72, 4);
    ctx.fillStyle = !s.nsGreen ? '#22C55E' : '#EF4444';
    ctx.fillRect(CX - 44, CY - 36, 4, 72);

    // Glossy top-down vehicles with windshields, headlights & patience bars
    for (const c of s.cars) {
      const angry = c.waitTime > 4.2;
      const bodyCol = angry ? '#EF4444' : c.color;
      if (c.axis === 'ns') {
        // Headlight beams downward
        ctx.fillStyle = 'rgba(254, 240, 138, 0.16)';
        ctx.beginPath();
        ctx.moveTo(CX - 9, c.pos + 18);
        ctx.lineTo(CX - 18, c.pos + 42);
        ctx.lineTo(CX + 18, c.pos + 42);
        ctx.lineTo(CX + 9, c.pos + 18);
        ctx.closePath();
        ctx.fill();

        // Car shadow + glossy chassis
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        roundRect(ctx, CX - 12, c.pos - 16, 26, 36, 7);
        ctx.fill();
        drawBeveledTile(ctx, CX - 13, c.pos - 18, 26, 36, 7, bodyCol, bodyCol, 'rgba(255,255,255,0.45)');
        // Windshield & rear window
        ctx.fillStyle = '#0F172A';
        roundRect(ctx, CX - 9, c.pos + 2, 18, 8, 3);
        ctx.fill();
        roundRect(ctx, CX - 8, c.pos - 12, 16, 5, 2);
        ctx.fill();
        if (c.waitTime > 1.5) {
          drawGaugeBar(ctx, CX - 13, c.pos - 26, 26, 4.5, 1 - c.waitTime / 7.2, angry ? '#F87171' : '#FDE047', 'rgba(0,0,0,0.65)');
        }
      } else {
        // Headlight beams rightward
        ctx.fillStyle = 'rgba(254, 240, 138, 0.16)';
        ctx.beginPath();
        ctx.moveTo(c.pos + 18, CY - 9);
        ctx.lineTo(c.pos + 42, CY - 18);
        ctx.lineTo(c.pos + 42, CY + 18);
        ctx.lineTo(c.pos + 18, CY + 9);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        roundRect(ctx, c.pos - 16, CY - 12, 36, 26, 7);
        ctx.fill();
        drawBeveledTile(ctx, c.pos - 18, CY - 13, 36, 26, 7, bodyCol, bodyCol, 'rgba(255,255,255,0.45)');
        ctx.fillStyle = '#0F172A';
        roundRect(ctx, c.pos + 2, CY - 9, 8, 18, 3);
        ctx.fill();
        roundRect(ctx, c.pos - 12, CY - 8, 5, 16, 2);
        ctx.fill();
        if (c.waitTime > 1.5) {
          drawGaugeBar(ctx, c.pos - 13, CY - 22, 26, 4.5, 1 - c.waitTime / 7.2, angry ? '#F87171' : '#FDE047', 'rgba(0,0,0,0.65)');
        }
      }
    }

    // Crisp bottom status bar
    drawBeveledTile(ctx, 76, PACK_H - 36, PACK_W - 152, 26, 8, 'rgba(15,23,42,0.85)', 'rgba(15,23,42,0.85)', '#475569');
    ctx.fillStyle = '#E2E8F0';
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      s.nsGreen ? 'ĐANG XANH: BẮC–NAM · Space/Chạm để đổi' : 'ĐANG XANH: ĐÔNG–TÂY · Space/Chạm để đổi',
      CX,
      PACK_H - 19,
    );
    drawVignette(ctx, PACK_W, PACK_H, 0.3);
  },
  getHud(s) {
    const rage = s.cars.some((c) => c.waitTime > 4.6);
    return {
      score: s.score,
      combo: s.combo,
      lives: s.lives,
      maxLives: s.maxLives,
      metricLabel: 'Xe an toàn',
      metricValue: `${s.crossed}`,
      dangerText: rage ? 'SẮP KẸT XE!' : undefined,
    };
  },
};

/* ============================================================================
 * #30 Nhà Soạn Nhạc Mưa Rơi (rain-composer)
 * Toggle 4 bronze chimes between Catch (music drops) & Tilt (deflect acid)!
 * ========================================================================== */
interface RainDrop {
  lane: number;
  y: number;
  vy: number;
  kind: 'silver' | 'gold' | 'acid';
}

interface RainComposerState extends Pack30BaseState {
  openLanes: [boolean, boolean, boolean, boolean]; // true = catch music, false = shield acid
  drops: RainDrop[];
  spawnTimer: number;
  notesCaught: number;
  pulse: [number, number, number, number];
}

const LANE_X = [110, 223, 336, 450];
const CHIME_Y = 362;

const rainComposerGame: Pack30GameDef<RainComposerState> = {
  id: 'rain-composer',
  number: 30,
  title: 'Nhà Soạn Nhạc Mưa Rơi',
  category: 'sim',
  categoryLabel: 'Mô phỏng',
  difficulty: 'Thử thách',
  rule5s: 'Bật/tắt 4 thanh chuông đồng: MỞ để hứng Giọt Nhạc Bạc/Vàng, NGHIÊNG để gạt Giọt Axit Tím.',
  twist: 'Để lọt Giọt Vàng hoặc để Giọt Axit rơi trúng chuông đang mở đều làm vỡ bản nhạc (-1 tim)!',
  controlsPc: 'Phím [1][2][3][4] hoặc D / F / J / K hoặc Click từng cột chuông',
  controlsMobile: 'Chạm trực tiếp vào 4 cột chuông đồng để đổi trạng thái Mở / Che',
  theme: 'dark',
  bgHex: '#101928',
  surfaceHex: '#18253A',
  borderHex: '#2B4063',
  accentHex: '#38BDF8',
  textHex: '#F8FAFC',
  mutedHex: '#94A9C7',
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
      openLanes: [true, true, true, true],
      drops: [],
      spawnTimer: 0.45,
      notesCaught: 0,
      pulse: [0, 0, 0, 0],
    };
  },
  step(s, dt, input, juice, audio) {
    s.elapsed += dt;
    for (let i = 0; i < 4; i++) {
      s.pulse[i] = Math.max(0, s.pulse[i] - dt * 4);
    }

    const toggleLane = (idx: number) => {
      s.openLanes[idx] = !s.openLanes[idx];
      audio.playTap(s.openLanes[idx] ? 460 + idx * 55 : 250);
    };

    if (input.justPressed.has('Digit1') || input.justPressed.has('KeyD') || input.justPressed.has('ArrowLeft')) toggleLane(0);
    if (input.justPressed.has('Digit2') || input.justPressed.has('KeyF') || input.justPressed.has('ArrowDown')) toggleLane(1);
    if (input.justPressed.has('Digit3') || input.justPressed.has('KeyJ') || input.justPressed.has('ArrowUp')) toggleLane(2);
    if (input.justPressed.has('Digit4') || input.justPressed.has('KeyK') || input.justPressed.has('ArrowRight')) toggleLane(3);
    if (input.justClicked) {
      const lane = clamp(Math.floor((input.pointerX - 54) / 113), 0, 3);
      toggleLane(lane);
    }

    s.spawnTimer -= dt;
    if (s.spawnTimer <= 0) {
      s.spawnTimer = Math.max(0.38, 0.92 - s.elapsed * 0.009);
      const lane = Math.floor(s.rng() * 4);
      const r = s.rng();
      const kind: RainDrop['kind'] = r < 0.34 ? 'acid' : r < 0.64 ? 'gold' : 'silver';
      s.drops.push({
        lane,
        y: -14,
        vy: 155 + Math.min(115, s.elapsed * 2.1),
        kind,
      });
    }

    for (let i = s.drops.length - 1; i >= 0; i--) {
      const d = s.drops[i];
      d.y += d.vy * dt;
      if (d.y >= CHIME_Y - 12) {
        const lx = LANE_X[d.lane];
        const isOpen = s.openLanes[d.lane];
        s.drops.splice(i, 1);

        if (d.kind === 'acid') {
          if (isOpen) {
            s.lives -= 1;
            s.combo = 0;
            audio.playHurt();
            juice.addShake(9);
            juice.addFlash('#A855F7', 0.25);
            juice.burst(lx, CHIME_Y, '#C084FC', 14, 150, 90);
            juice.popup(lx, CHIME_Y - 26, 'AXIT ĂN MÒN! -1', '#E9D5FF');
            if (s.lives <= 0) {
              s.over = true;
              s.overReason = `Mưa axit làm hỏng bộ chuông đồng (${s.notesCaught} nốt nhạc).`;
              return;
            }
          } else {
            s.score += 45;
            audio.playTap(310);
            juice.burst(lx, CHIME_Y, '#94A3B8', 8, 120, 120);
            juice.popup(lx, CHIME_Y - 22, 'GẠT AXIT +45', '#CBD5E1');
          }
        } else {
          if (isOpen) {
            s.notesCaught += 1;
            s.combo += 1;
            s.pulse[d.lane] = 1;
            const pts = (d.kind === 'gold' ? 120 : 65) + Math.min(60, s.combo * 6);
            s.score += pts;
            audio.playScore(d.lane + 2 + (d.kind === 'gold' ? 2 : 0));
            juice.ring(lx, CHIME_Y, d.kind === 'gold' ? '#FACC15' : '#38BDF8', 36);
            juice.popup(lx, CHIME_Y - 24, `+${pts}`, d.kind === 'gold' ? '#FDE047' : '#7DD3FC');
          } else if (d.kind === 'gold') {
            s.lives -= 1;
            s.combo = 0;
            audio.playHurt();
            juice.addShake(7);
            juice.popup(lx, CHIME_Y - 24, 'LỠ NỐT VÀNG! -1', '#FCA5A5');
            if (s.lives <= 0) {
              s.over = true;
              s.overReason = `Bỏ lỡ quá nhiều giọt nhạc vàng quý giá (${s.notesCaught} nốt).`;
              return;
            }
          }
        }
      }
    }
  },
  render(ctx, s) {
    // Moonlit courtyard nocturnal rain gradient
    const bg = ctx.createLinearGradient(0, 0, 0, PACK_H);
    bg.addColorStop(0, '#0C1628');
    bg.addColorStop(0.75, '#13243B');
    bg.addColorStop(1, '#091220');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, PACK_W, PACK_H);

    // Subtle ambient falling rain streaks in background
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.1)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 28; i++) {
      const rx = (i * 47 + 19) % PACK_W;
      const ry = ((s.elapsed * (260 + (i % 4) * 40) + i * 63) % (PACK_H + 40)) - 20;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 4, ry + 18);
      ctx.stroke();
    }

    // 4 musical rain lanes with subtle shimmer
    for (let i = 0; i < 4; i++) {
      const lx = LANE_X[i];
      const lg = ctx.createLinearGradient(lx, 0, lx, CHIME_Y);
      lg.addColorStop(0, 'rgba(56, 189, 248, 0.01)');
      lg.addColorStop(1, s.openLanes[i] ? 'rgba(56, 189, 248, 0.11)' : 'rgba(148, 163, 184, 0.04)');
      ctx.fillStyle = lg;
      ctx.fillRect(lx - 48, 0, 96, CHIME_Y + 12);

      // Hanging silk guide cord
      ctx.strokeStyle = s.openLanes[i] ? 'rgba(125, 211, 252, 0.22)' : 'rgba(148, 163, 184, 0.12)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(lx, 34);
      ctx.lineTo(lx, CHIME_Y);
      ctx.stroke();
    }

    // Shimmering pond reflection surface at bottom
    ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
    ctx.fillRect(0, CHIME_Y + 18, PACK_W, PACK_H - (CHIME_Y + 18));

    // Legend
    ctx.fillStyle = '#CBD5E1';
    ctx.font = '800 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('VÀNG/XANH: Mở chuông hứng · TÍM (AXIT): Nghiêng chuông gạt', PACK_W / 2, 22);

    // Luminous teardrop musical notes & acid drops
    for (const d of s.drops) {
      const lx = LANE_X[d.lane];
      const col = d.kind === 'acid' ? '#C084FC' : d.kind === 'gold' ? '#FACC15' : '#38BDF8';
      drawGlowCircle(ctx, lx, d.y + 2, 22, `${col}44`, 'rgba(0,0,0,0)');

      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(lx, d.y - 16);
      ctx.quadraticCurveTo(lx + 13, d.y + 4, lx, d.y + 13);
      ctx.quadraticCurveTo(lx - 13, d.y + 4, lx, d.y - 16);
      ctx.fill();

      // Inner specular glint
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.beginPath();
      ctx.ellipse(lx - 3.5, d.y + 1, 2.2, 4.5, -0.25, 0, Math.PI * 2);
      ctx.fill();

      if (d.kind === 'acid') {
        ctx.fillStyle = '#2E1065';
        ctx.font = '900 11px system-ui, sans-serif';
        ctx.fillText('×', lx, d.y + 6);
      } else if (d.kind === 'gold') {
        ctx.fillStyle = '#78350F';
        ctx.font = '900 10px system-ui, sans-serif';
        ctx.fillText('~', lx, d.y + 5);
      }
    }

    // Hammered bronze resonant chimes with acoustic vibration halos
    for (let i = 0; i < 4; i++) {
      const lx = LANE_X[i];
      const isOpen = s.openLanes[i];
      const vib = s.pulse[i];

      if (vib > 0.05) {
        drawGlowCircle(ctx, lx, CHIME_Y, 44 * (1 + (1 - vib) * 0.4), `rgba(250,204,21,${vib * 0.5})`, 'rgba(250,204,21,0)');
        ctx.strokeStyle = `rgba(253, 224, 71, ${vib * 0.7})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(lx, CHIME_Y, 42 + (1 - vib) * 16, 14 + (1 - vib) * 8, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.save();
      ctx.translate(lx, CHIME_Y);
      ctx.rotate(isOpen ? 0 : -0.52);
      drawBeveledTile(
        ctx,
        -40,
        -9,
        80,
        18,
        8,
        isOpen ? (vib > 0.2 ? '#FEF08A' : '#F59E0B') : '#64748B',
        isOpen ? '#92400E' : '#334155',
        isOpen ? '#FDE68A' : '#94A3B8',
      );
      // Pivot pin
      ctx.fillStyle = '#F8FAFC';
      ctx.beginPath();
      ctx.arc(0, 0, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = isOpen ? '#FDE68A' : '#94A3B8';
      ctx.font = '800 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`[${i + 1}] ${isOpen ? 'MỞ' : 'CHE'}`, lx, CHIME_Y + 42);
    }

    drawVignette(ctx, PACK_W, PACK_H, 0.34);
  },
  getHud(s) {
    return {
      score: s.score,
      combo: s.combo,
      lives: s.lives,
      maxLives: s.maxLives,
      metricLabel: 'Nốt nhạc',
      metricValue: `${s.notesCaught} nốt`,
    };
  },
};

export const SIM_PACK: Pack30GameDef<any>[] = [
  teaHouseGame,
  potteryWheelGame,
  pondBalanceGame,
  crossroadFlowGame,
  rainComposerGame,
];
