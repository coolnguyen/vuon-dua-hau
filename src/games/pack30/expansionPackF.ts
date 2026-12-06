import {
  drawBeveledTile,
  drawEnergyBeam,
  drawFlame,
  drawFloatingEmbers,
  drawGaugeBar,
  drawGlowCircle,
  drawMagicCircle,
  drawPaperGrain,
  drawStarfield,
  drawSteamCurl,
  drawSunShafts,
  drawVignette,
} from '../../core/gfx';
import type { Pack30BaseState, Pack30GameDef } from './types';
import { PACK_H, PACK_W } from './types';

// ============================================================================
// Pure exported helper for unit testing
// ============================================================================

/**
 * Computes origami crane vertical velocity and horizontal airspeed boost under gravity, pitch lift, and updrafts.
 */
export function stepGliderLift(
  vy: number,
  pitchUp: boolean,
  thermalBoost: number,
  dt: number,
): { vy: number; speedBonus: number } {
  const safeVy = Number.isFinite(vy) ? Math.max(-240, Math.min(260, vy)) : 0;
  const speedBonus = pitchUp ? -18 : 34;
  if (!Number.isFinite(dt) || dt <= 0) {
    return { vy: safeVy, speedBonus };
  }
  const safeDt = Math.min(dt, 0.2);
  const safeBoost = Number.isFinite(thermalBoost) ? thermalBoost : 0;
  const gravity = 285;
  const lift = pitchUp ? -520 : 0;
  const nextVy = Math.max(-240, Math.min(260, safeVy + (gravity + lift - safeBoost) * safeDt));
  return { vy: nextVy, speedBonus };
}

// ============================================================================
// #56 Phở Nóng Giờ Cao Điểm (pho-express) — Sim
// ============================================================================

interface PhoOrder {
  id: number;
  name: string;
  recipe: number[]; // Sequence of ingredient IDs 0..3 ending with 3 (broth)
  patience: number;
  maxPatience: number;
}

interface PhoState extends Pack30BaseState {
  orders: PhoOrder[];
  bowl: number[];
  simmerPhase: number;
  served: number;
  spawnTimer: number;
  nextId: number;
}

const PHO_STATIONS = [
  { name: 'BÁNH PHỞ', col: '#F8FAFC', border: '#CBD5E1', text: '#334155' },
  { name: 'THỊT BÒ', col: '#B91C1C', border: '#FCA5A5', text: '#FFF1F2' },
  { name: 'HÀNH NGÒ', col: '#15803D', border: '#86EFAC', text: '#ECFDF5' },
  { name: 'CHAN NƯỚC', col: '#D97706', border: '#FDE68A', text: '#FFFBEB' },
];

const PHO_RECIPES: { name: string; recipe: number[] }[] = [
  { name: 'Phở Tái', recipe: [0, 1, 3] },
  { name: 'Phở Hành', recipe: [0, 2, 3] },
  { name: 'Phở Đặc Biệt', recipe: [0, 1, 2, 3] },
];

function makePhoOrder(rng: () => number, id: number, served: number): PhoOrder {
  const r = PHO_RECIPES[Math.floor(rng() * PHO_RECIPES.length)];
  const maxP = Math.max(10, 18 - served * 0.28);
  return { id, name: r.name, recipe: r.recipe, patience: maxP, maxPatience: maxP };
}

export const phoExpressGame: Pack30GameDef<PhoState> = {
  id: 'pho-express',
  number: 56,
  title: 'Phở Nóng Giờ Cao Điểm',
  category: 'sim',
  categoryLabel: 'Mô phỏng',
  difficulty: 'Vừa',
  rule5s: 'Chuẩn bị đúng thứ tự Bánh Phở → Thịt/Hành → Chan Nước Lèo để phục vụ thực khách đầu hàng!',
  twist: 'Chan Nước Lèo [4] đúng lúc nồi nước dùng Sôi Sùng Sục (vùng vàng) được thưởng x2 điểm Phở Thượng Hạng!',
  controlsPc: 'Phím 1 / 2 / 3 / 4 hoặc Click vào 4 khay nguyên liệu',
  controlsMobile: 'Chạm trực tiếp vào 4 khay nguyên liệu phía dưới',
  theme: 'light',
  bgHex: '#FBF3E4',
  surfaceHex: '#FFFDF8',
  borderHex: '#E5CFB0',
  accentHex: '#D97706',
  textHex: '#2B1B0F',
  mutedHex: '#7A5E47',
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
      orders: [makePhoOrder(rng, 1, 0), makePhoOrder(rng, 2, 0)],
      bowl: [],
      simmerPhase: 0,
      served: 0,
      spawnTimer: 4.5,
      nextId: 3,
    };
  },
  step(s, dt, input, juice, audio) {
    s.elapsed += dt;
    s.simmerPhase = (s.simmerPhase + dt * 1.45) % 1;

    // Spawn orders up to 3 diners
    s.spawnTimer -= dt;
    if (s.spawnTimer <= 0 && s.orders.length < 3) {
      s.orders.push(makePhoOrder(s.rng, s.nextId++, s.served));
      s.spawnTimer = Math.max(2.4, 5.2 - s.served * 0.12);
    }

    // Drain patience
    for (let i = s.orders.length - 1; i >= 0; i--) {
      const o = s.orders[i];
      o.patience -= dt;
      if (o.patience <= 0) {
        s.orders.splice(i, 1);
        s.lives = Math.max(0, s.lives - 1);
        s.combo = 0;
        if (i === 0) s.bowl = [];
        juice.addShake(10);
        juice.addFlash('#EF4444', 0.22);
        juice.popup(PACK_W / 2, 120, 'KHÁCH BỎ ĐI! -1 Mạng', '#DC2626');
        audio.playHurt();
        if (s.lives <= 0) {
          s.over = true;
          s.overReason = 'Thực khách đợi phở quá lâu — quán mất uy tín!';
          return;
        }
      }
    }
    if (s.orders.length === 0) {
      s.orders.push(makePhoOrder(s.rng, s.nextId++, s.served));
    }

    // Pick station 0..3
    let pick = -1;
    const keys = ['Digit1', 'Digit2', 'Digit3', 'Digit4'];
    for (let i = 0; i < 4; i++) {
      if (input.justPressed.has(keys[i])) pick = i;
    }
    if (input.justClicked && input.pointerY >= 310) {
      for (let i = 0; i < 4; i++) {
        const sx = 92 + i * 124;
        if (Math.abs(input.pointerX - sx) < 52) pick = i;
      }
    }

    if (pick >= 0) {
      const target = s.orders[0];
      const expected = target.recipe[s.bowl.length];
      if (pick === expected) {
        s.bowl.push(pick);
        juice.burst(PACK_W / 2, 232, PHO_STATIONS[pick].border, 9);
        audio.playTap(440 + s.bowl.length * 80);

        if (s.bowl.length === target.recipe.length) {
          const goldenSimmer = s.simmerPhase >= 0.58 && s.simmerPhase <= 0.88;
          s.served++;
          s.combo++;
          const pts = (goldenSimmer ? 260 : 140) + Math.min(180, s.combo * 20);
          s.score += pts;
          s.bowl = [];
          s.orders.shift();
          // Restore slight patience to waiting customers on golden simmer
          if (goldenSimmer) {
            for (const o of s.orders) o.patience = Math.min(o.maxPatience, o.patience + 2.5);
          }
          juice.starBurst(PACK_W / 2, 224, goldenSimmer ? '#FACC15' : '#FB923C', 16, 200);
          juice.addZoom(0.025);
          juice.popup(
            PACK_W / 2,
            174,
            goldenSimmer ? `PHỞ THƯỢNG HẠNG x2! +${pts}` : `PHỤC VỤ NGON +${pts}`,
            goldenSimmer ? '#B45309' : '#15803D',
          );
          if (goldenSimmer) audio.playFanfare();
          else audio.playScore(s.combo);
        }
      } else {
        // Wrong ingredient order!
        s.bowl = [];
        s.combo = 0;
        s.lives--;
        juice.addShake(8);
        juice.popup(PACK_W / 2, 186, 'SAI CÔNG THỨC! -1 Mạng', '#DC2626');
        audio.playHurt();
        if (s.lives <= 0) {
          s.over = true;
          s.overReason = 'Pha nhầm quá nhiều tô phở khiến thực khách thất vọng!';
          return;
        }
      }
    }
  },
  render(ctx, s) {
    ctx.fillStyle = '#FBF3E4';
    ctx.fillRect(0, 0, PACK_W, PACK_H);
    drawPaperGrain(ctx, PACK_W, PACK_H, false);
    drawSunShafts(ctx, PACK_W, PACK_H, s.elapsed, 'rgba(251, 191, 36, 0.12)', 3);

    // Warm timber counter shelf
    ctx.fillStyle = '#B87B44';
    ctx.fillRect(0, 160, PACK_W, 12);
    ctx.fillStyle = '#F2E3C9';
    ctx.fillRect(0, 172, PACK_W, 134);

    // Customer Order Tickets at top
    for (let i = 0; i < s.orders.length; i++) {
      const o = s.orders[i];
      const ox = 28 + i * 174;
      const isActive = i === 0;
      drawBeveledTile(
        ctx,
        ox,
        24,
        158,
        122,
        12,
        isActive ? '#FFFDF8' : '#F3E8D4',
        isActive ? '#FEF3C7' : '#E7D5B8',
        isActive ? '#D97706' : '#CBB392',
      );
      ctx.fillStyle = '#2B1B0F';
      ctx.font = '800 13px Plus Jakarta Sans, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(o.name, ox + 79, 46);

      // Recipe steps dots
      const stepW = 132 / o.recipe.length;
      for (let k = 0; k < o.recipe.length; k++) {
        const ing = o.recipe[k];
        const done = isActive && k < s.bowl.length;
        const bx = ox + 14 + k * stepW + stepW / 2;
        ctx.fillStyle = done ? '#15803D' : PHO_STATIONS[ing].col;
        ctx.strokeStyle = done ? '#BBF7D0' : '#78350F';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(bx, 76, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = done ? '#FFF' : PHO_STATIONS[ing].text;
        ctx.font = '800 11px Plus Jakarta Sans, system-ui, sans-serif';
        ctx.fillText(done ? 'OK' : `${ing + 1}`, bx, 80);
      }

      drawGaugeBar(
        ctx,
        ox + 16,
        118,
        126,
        9,
        o.patience / o.maxPatience,
        o.patience < 4 ? '#DC2626' : '#16A34A',
        'rgba(43, 27, 15, 0.12)',
      );
    }

    // Center ceramic Pho bowl & Golden Simmer pot gauge
    drawSteamCurl(ctx, PACK_W / 2, 198, 38, s.elapsed, 0, 0.45, '#FFFDF7');
    ctx.fillStyle = '#E2E8F0';
    ctx.strokeStyle = '#1D4ED8';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(PACK_W / 2, 214, 34, 0, Math.PI, false);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Broth & toppings inside bowl
    ctx.fillStyle = s.bowl.includes(3) ? '#D97706' : s.bowl.includes(0) ? '#FEF9C3' : '#CBD5E1';
    ctx.beginPath();
    ctx.ellipse(PACK_W / 2, 214, 31, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    if (s.bowl.includes(1)) {
      ctx.fillStyle = '#991B1B';
      ctx.fillRect(PACK_W / 2 - 15, 210, 12, 6);
      ctx.fillRect(PACK_W / 2 + 2, 211, 12, 5);
    }
    if (s.bowl.includes(2)) {
      ctx.fillStyle = '#16A34A';
      ctx.beginPath();
      ctx.arc(PACK_W / 2, 214, 4.5, 0, Math.PI * 2);
      ctx.arc(PACK_W / 2 - 9, 215, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Boiling Broth Simmer Bar cleanly below the bowl
    ctx.fillStyle = '#7A5E47';
    ctx.font = '700 10px Plus Jakarta Sans, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ĐỘ SÔI NƯỚC DÙNG (VÙNG VÀNG x2)', PACK_W / 2, 294);
    const barX = 140;
    const barW = 280;
    ctx.fillStyle = 'rgba(43, 27, 15, 0.14)';
    ctx.beginPath();
    ctx.roundRect(barX, 268, barW, 10, 5);
    ctx.fill();
    // Golden simmer window 0.58..0.88
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(barX + barW * 0.58, 268, barW * 0.3, 10);
    // Moving indicator needle
    const nx = barX + s.simmerPhase * barW;
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(nx - 3, 265, 6, 16);

    // 4 Station Buttons at bottom
    for (let i = 0; i < 4; i++) {
      const st = PHO_STATIONS[i];
      const sx = 92 + i * 124;
      const sy = 368;
      const needed = s.orders[0]?.recipe[s.bowl.length] === i;
      drawBeveledTile(
        ctx,
        sx - 52,
        sy - 40,
        104,
        80,
        12,
        st.col,
        st.col,
        needed ? '#D97706' : st.border,
      );
      if (needed) {
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(sx - 55, sy - 43, 110, 86, 14);
        ctx.stroke();
      }
      ctx.fillStyle = st.text;
      ctx.font = '800 12px Plus Jakarta Sans, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`[${i + 1}]`, sx, sy - 8);
      ctx.fillText(st.name, sx, sy + 14);
    }
  },
  getHud(s) {
    return {
      score: s.score,
      combo: s.combo,
      lives: s.lives,
      maxLives: s.maxLives,
      metricLabel: 'Tô đã bán',
      metricValue: `${s.served}`,
      dangerText: s.lives === 1 ? 'Coi chừng mất khách!' : undefined,
    };
  },
};

// ============================================================================
// #57 Hạc Giấy Lướt Sảnh (origami-glider) — Action
// ============================================================================

interface HallObstacle {
  id: number;
  x: number;
  gapY: number;
  gapH: number;
  passed: boolean;
  hoopY: number;
  hoopGot: boolean;
}

interface GliderState extends Pack30BaseState {
  py: number;
  vy: number;
  invuln: number;
  obstacles: HallObstacle[];
  spawnTimer: number;
  hoops: number;
  nextId: number;
  scrollX: number;
}

export const origamiGliderGame: Pack30GameDef<GliderState> = {
  id: 'origami-glider',
  number: 57,
  title: 'Hạc Giấy Lướt Sảnh',
  category: 'action',
  categoryLabel: 'Hành động',
  difficulty: 'Thử thách',
  rule5s: 'Giữ phím để nâng cánh hạc giấy lướt qua cột gỗ cổ và chui vào vòng hương vàng!',
  twist: 'Lướt xuyên Vòng Giấy Vàng tạo luồng khí nóng nâng cánh tức thì + nhân điểm combo!',
  controlsPc: 'Giữ Space / W / Chuột trái để nâng cánh · Thả để lượn xuống',
  controlsMobile: 'Chạm giữ màn hình để nâng cánh hạc giấy',
  theme: 'light',
  bgHex: '#F7EFE3',
  surfaceHex: '#FFFDF8',
  borderHex: '#DFCEB7',
  accentHex: '#EA580C',
  textHex: '#2B1F16',
  mutedHex: '#7A6452',
  mobilePad: 'tap-only',
  actionLabel: 'Nâng Cánh',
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
      py: 200,
      vy: 0,
      invuln: 0,
      obstacles: [],
      spawnTimer: 1.0,
      hoops: 0,
      nextId: 1,
      scrollX: 0,
    };
  },
  step(s, dt, input, juice, audio) {
    s.elapsed += dt;
    s.invuln = Math.max(0, s.invuln - dt);

    const pitchUp =
      input.keys.has('Space') ||
      input.keys.has('ArrowUp') ||
      input.keys.has('KeyW') ||
      input.pointerDown;

    const phys = stepGliderLift(s.vy, pitchUp, 0, dt);
    s.vy = phys.vy;
    s.py += s.vy * dt;

    const spd = 148 + Math.min(95, s.elapsed * 2.2) + phys.speedBonus * 0.4;
    s.scrollX += spd * dt;

    // Floor or ceiling collision
    if (s.py < 24 || s.py > PACK_H - 28) {
      if (s.invuln <= 0) {
        s.lives--;
        s.combo = 0;
        s.invuln = 1.1;
        s.py = Math.max(48, Math.min(PACK_H - 56, s.py));
        s.vy = s.py < 100 ? 90 : -130;
        juice.addShake(10);
        juice.addFlash('#EA580C', 0.2);
        juice.burst(132, s.py, '#EA580C', 14);
        juice.popup(132, s.py - 18, 'VA XÀ GỖ! -1 Mạng', '#DC2626');
        audio.playHurt();
        if (s.lives <= 0) {
          s.over = true;
          s.overReason = 'Cánh hạc giấy rách nát khi va chạm xà đình!';
          return;
        }
      } else {
        const hitTop = s.py < 24;
        s.py = Math.max(24, Math.min(PACK_H - 28, s.py));
        if ((hitTop && s.vy < 0) || (!hitTop && s.vy > 0)) {
          s.vy = Math.abs(s.vy) > 20 ? -s.vy * 0.4 : 0;
        }
      }
    }

    // Spawn wooden pillars & golden paper hoops
    s.spawnTimer -= dt;
    if (s.spawnTimer <= 0) {
      const gapH = Math.max(114, 152 - s.elapsed * 0.5);
      const gapY = 92 + s.rng() * (PACK_H - 184);
      s.obstacles.push({
        id: s.nextId++,
        x: PACK_W + 34,
        gapY,
        gapH,
        passed: false,
        hoopY: gapY + (s.rng() - 0.5) * (gapH * 0.36),
        hoopGot: false,
      });
      s.spawnTimer = Math.max(1.25, 1.95 - s.elapsed * 0.012);
    }

    const craneX = 132;
    for (let i = s.obstacles.length - 1; i >= 0; i--) {
      const ob = s.obstacles[i];
      ob.x -= spd * dt;

      // Golden hoop pickup
      if (!ob.hoopGot && Math.hypot(craneX - ob.x, s.py - ob.hoopY) < 28) {
        ob.hoopGot = true;
        s.hoops++;
        s.combo++;
        const pts = 110 + Math.min(150, s.combo * 18);
        s.score += pts;
        s.vy = Math.min(s.vy, -85);
        juice.starBurst(ob.x, ob.hoopY, '#F59E0B', 12, 180);
        juice.ring(ob.x, ob.hoopY, '#EA580C', 38);
        juice.popup(ob.x, ob.hoopY - 20, `VÒNG VÀNG +${pts}`, '#B45309');
        audio.playScore(s.combo);
      }

      // Pillar hit check
      if (Math.abs(craneX - ob.x) < 22 && s.invuln <= 0) {
        const topEdge = ob.gapY - ob.gapH / 2;
        const botEdge = ob.gapY + ob.gapH / 2;
        if (s.py - 11 < topEdge || s.py + 11 > botEdge) {
          s.lives = Math.max(0, s.lives - 1);
          s.combo = 0;
          s.invuln = 1.1;
          juice.addShake(11);
          juice.addFlash('#EF4444', 0.24);
          juice.burst(craneX, s.py, '#EA580C', 16);
          juice.popup(craneX, s.py - 18, 'VA ĐÈN LỒNG! -1 Mạng', '#DC2626');
          audio.playHurt();
          if (s.lives <= 0) {
            s.over = true;
            s.overReason = 'Hạc giấy va trúng cột gỗ giữa hành lang cổ!';
            return;
          }
        }
      }

      if (!ob.passed && ob.x < craneX - 24) {
        ob.passed = true;
        s.score += 40;
      }

      if (ob.x < -50) s.obstacles.splice(i, 1);
    }
  },
  render(ctx, s) {
    const bg = ctx.createLinearGradient(0, 0, 0, PACK_H);
    bg.addColorStop(0, '#FDF8F0');
    bg.addColorStop(1, '#EFE0CA');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, PACK_W, PACK_H);
    drawSunShafts(ctx, PACK_W, PACK_H, s.elapsed, 'rgba(249, 115, 22, 0.09)', 3);

    // Parallax Shoji lattice background
    ctx.strokeStyle = 'rgba(139, 98, 63, 0.14)';
    ctx.lineWidth = 2;
    const offset = -(s.scrollX * 0.35) % 80;
    for (let x = offset; x < PACK_W + 80; x += 80) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, PACK_H);
      ctx.stroke();
    }
    for (let y = 70; y < PACK_H; y += 90) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(PACK_W, y);
      ctx.stroke();
    }

    // Wooden pillars & golden hoops
    for (const ob of s.obstacles) {
      const topH = ob.gapY - ob.gapH / 2;
      const botY = ob.gapY + ob.gapH / 2;
      drawBeveledTile(ctx, ob.x - 16, 0, 32, Math.max(0, topH), 4, '#7C3F1E', '#542912', '#3B1A0B');
      drawBeveledTile(ctx, ob.x - 16, botY, 32, Math.max(0, PACK_H - botY), 4, '#7C3F1E', '#542912', '#3B1A0B');

      // Decorative red lantern cap on top pillar
      ctx.fillStyle = '#DC2626';
      ctx.beginPath();
      ctx.arc(ob.x, Math.max(12, topH - 10), 9, 0, Math.PI * 2);
      ctx.fill();

      // Golden hoop inside gap
      if (!ob.hoopGot) {
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(ob.x, ob.hoopY, 10, 22, 0, 0, Math.PI * 2);
        ctx.stroke();
        drawSteamCurl(ctx, ob.x, ob.hoopY + 20, 36, s.elapsed, ob.id, 0.28, '#F59E0B');
      }
    }

    // Handcrafted Origami Crane
    const blink = s.invuln > 0 && Math.sin(s.elapsed * Math.PI * 5) > 0;
    if (!blink) {
      const flap = Math.sin(s.elapsed * 14) * 5;
      ctx.save();
      ctx.translate(132, s.py);
      ctx.rotate(Math.max(-0.42, Math.min(0.42, s.vy * 0.0022)));
      // Back wing
      ctx.fillStyle = '#FDBA74';
      ctx.beginPath();
      ctx.moveTo(-4, 0);
      ctx.lineTo(-14, -20 + flap);
      ctx.lineTo(10, -4);
      ctx.closePath();
      ctx.fill();
      // Main folded body
      ctx.fillStyle = '#FFFDF8';
      ctx.strokeStyle = '#EA580C';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-22, -4);
      ctx.lineTo(22, 2);
      ctx.lineTo(4, 10);
      ctx.lineTo(-16, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Front folded wing
      ctx.fillStyle = '#FB923C';
      ctx.beginPath();
      ctx.moveTo(-6, 2);
      ctx.lineTo(-10, -18 - flap);
      ctx.lineTo(12, 2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  },
  getHud(s) {
    return {
      score: s.score,
      combo: s.combo,
      lives: s.lives,
      maxLives: s.maxLives,
      metricLabel: 'Vòng vàng',
      metricValue: `${s.hoops}`,
      dangerText: s.lives === 1 ? 'Cẩn thận gãy cánh!' : undefined,
    };
  },
};

// ============================================================================
// #58 Nối Chòm Sao Phương Nam (star-constellation) — Puzzle
// ============================================================================

interface StarNode {
  x: number;
  y: number;
  order: number; // 1..N (0 = decoy star)
}

interface ConstellationState extends Pack30BaseState {
  stars: StarNode[];
  nextOrder: number;
  totalOrder: number;
  stage: number;
  timer: number;
  maxTimer: number;
}

function createConstellation(rng: () => number, stage: number): { stars: StarNode[]; totalOrder: number } {
  const totalOrder = Math.min(8, 4 + Math.floor((stage - 1) / 2));
  const stars: StarNode[] = [];
  const tryPlace = (order: number) => {
    for (let attempt = 0; attempt < 40; attempt++) {
      const x = 76 + rng() * (PACK_W - 152);
      const y = 84 + rng() * (PACK_H - 148);
      if (stars.every((st) => Math.hypot(st.x - x, st.y - y) > 58)) {
        stars.push({ x, y, order });
        return;
      }
    }
    stars.push({ x: 90 + (order * 61) % 380, y: 100 + (order * 79) % 240, order });
  };
  for (let i = 1; i <= totalOrder; i++) tryPlace(i);
  // Add 3 decoy stars
  for (let d = 0; d < 3; d++) tryPlace(0);
  return { stars, totalOrder };
}

export const starConstellationGame: Pack30GameDef<ConstellationState> = {
  id: 'star-constellation',
  number: 58,
  title: 'Nối Chòm Sao Phương Nam',
  category: 'puzzle',
  categoryLabel: 'Giải đố',
  difficulty: 'Vừa',
  rule5s: 'Nối lần lượt các ngôi sao được đánh số 1 → 2 → 3... trước khi bình minh ló dạng!',
  twist: 'Đừng chạm nhầm sao nhiễu không số — nối liền mạch cả chòm sao sẽ kích hoạt Vòng Thiên Văn + thời gian!',
  controlsPc: 'Click lần lượt ngôi sao theo số thứ tự · hoặc Space chọn sao gần con trỏ',
  controlsMobile: 'Chạm trực tiếp vào từng ngôi sao theo thứ tự 1 → N',
  theme: 'dark',
  bgHex: '#060C1D',
  surfaceHex: '#0D1733',
  borderHex: '#1C2E59',
  accentHex: '#38BDF8',
  textHex: '#F0F9FF',
  mutedHex: '#93C5FD',
  mobilePad: 'tap-only',
  init(rng) {
    const { stars, totalOrder } = createConstellation(rng, 1);
    return {
      score: 0,
      combo: 0,
      lives: 3,
      maxLives: 3,
      over: false,
      overReason: '',
      rng,
      elapsed: 0,
      stars,
      nextOrder: 1,
      totalOrder,
      stage: 1,
      timer: 26,
      maxTimer: 26,
    };
  },
  step(s, dt, input, juice, audio) {
    s.elapsed += dt;
    s.timer -= dt;
    if (s.timer <= 0) {
      s.timer = 0;
      s.lives = 0;
      s.over = true;
      s.overReason = 'Bình minh đã lên — các chòm sao phương Nam tan biến!';
      audio.playHurt();
      return;
    }

    if (input.justClicked || input.justPressed.has('Space') || input.justPressed.has('Enter')) {
      let clicked: StarNode | null = null;
      let bestD = input.justClicked ? 34 : 72;
      for (const st of s.stars) {
        const d = Math.hypot(input.pointerX - st.x, input.pointerY - st.y);
        if (d < bestD) {
          bestD = d;
          clicked = st;
        }
      }

      if (clicked) {
        if (clicked.order === s.nextOrder) {
          s.nextOrder++;
          s.combo++;
          const pts = 70 + s.combo * 12;
          s.score += pts;
          juice.starBurst(clicked.x, clicked.y, '#38BDF8', 12, 160);
          juice.ring(clicked.x, clicked.y, '#FDE047', 34);
          audio.playScore(s.combo);

          if (s.nextOrder > s.totalOrder) {
            const bonus = 220 + Math.round(s.timer * 10);
            s.score += bonus;
            s.stage++;
            s.maxTimer = Math.max(16, 26 - s.stage * 0.9);
            s.timer = Math.min(s.maxTimer, s.timer + 10);
            const next = createConstellation(s.rng, s.stage);
            s.stars = next.stars;
            s.totalOrder = next.totalOrder;
            s.nextOrder = 1;
            juice.starBurst(PACK_W / 2, PACK_H / 2, '#FACC15', 22, 240);
            juice.addZoom(0.03);
            juice.popup(PACK_W / 2, 72, `CHÒM SAO HOÀN TẤT +${bonus}`, '#FDE047');
            audio.playFanfare();
          }
        } else if (clicked.order === 0 || clicked.order > s.nextOrder) {
          s.lives = Math.max(0, s.lives - 1);
          s.combo = 0;
          juice.addShake(9);
          juice.addFlash('#EF4444', 0.22);
          juice.popup(clicked.x, clicked.y - 18, 'SAI SAO! -1 Mạng', '#FCA5A5');
          audio.playHurt();
          if (s.lives <= 0) {
            s.over = true;
            s.overReason = 'Nối sai quá nhiều ngôi sao làm đứt mạch thiên văn!';
            return;
          }
        }
      }
    }
  },
  render(ctx, s) {
    const bg = ctx.createLinearGradient(0, 0, 0, PACK_H);
    bg.addColorStop(0, '#050917');
    bg.addColorStop(1, '#0E1C3D');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, PACK_W, PACK_H);

    drawStarfield(ctx, PACK_W, PACK_H, s.elapsed, 55, 11);
    drawMagicCircle(ctx, PACK_W / 2, PACK_H / 2 + 12, 165, s.elapsed * 0.4, '#38BDF8', 0.14);

    // Dawn timer bar
    drawGaugeBar(
      ctx,
      64,
      20,
      PACK_W - 128,
      9,
      s.timer / s.maxTimer,
      s.timer < 7 ? '#F43F5E' : '#38BDF8',
      'rgba(255,255,255,0.12)',
    );
    ctx.fillStyle = '#BAE6FD';
    ctx.font = '700 11px Plus Jakarta Sans, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`CHÒM SAO #${s.stage} · CẦN NỐI SAO SỐ ${s.nextOrder}/${s.totalOrder}`, PACK_W / 2, 48);

    // Connected star beams
    const ordered = s.stars.filter((st) => st.order > 0).sort((a, b) => a.order - b.order);
    for (let i = 0; i < s.nextOrder - 2; i++) {
      const a = ordered[i];
      const b = ordered[i + 1];
      if (a && b) drawEnergyBeam(ctx, a.x, a.y, b.x, b.y, '#38BDF8', '#FEF9C3', 3.2);
    }

    // Draw all stars
    for (const st of s.stars) {
      const isDone = st.order > 0 && st.order < s.nextOrder;
      const isNext = st.order === s.nextOrder;
      const isDecoy = st.order === 0;

      if (isNext) {
        const pulse = 22 + Math.sin(s.elapsed * 6) * 4;
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(st.x, st.y, pulse, 0, Math.PI * 2);
        ctx.stroke();
      }

      drawGlowCircle(
        ctx,
        st.x,
        st.y,
        isDone ? 24 : isNext ? 26 : 16,
        isDone ? 'rgba(56, 189, 248, 0.42)' : isNext ? 'rgba(250, 204, 21, 0.45)' : 'rgba(148, 163, 184, 0.2)',
        'rgba(0,0,0,0)',
      );

      ctx.fillStyle = isDone ? '#38BDF8' : isNext ? '#FEF08A' : isDecoy ? '#64748B' : '#E0F2FE';
      ctx.beginPath();
      ctx.arc(st.x, st.y, isDecoy ? 8 : 13, 0, Math.PI * 2);
      ctx.fill();

      if (!isDecoy) {
        ctx.fillStyle = '#060C1D';
        ctx.font = '900 12px Plus Jakarta Sans, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`${st.order}`, st.x, st.y + 4);
      }
    }

    drawVignette(ctx, PACK_W, PACK_H, 0.34);
  },
  getHud(s) {
    return {
      score: s.score,
      combo: s.combo,
      lives: s.lives,
      maxLives: s.maxLives,
      metricLabel: 'Chòm sao',
      metricValue: `#${s.stage}`,
      dangerText: s.timer < 7 ? 'Bình minh sắp lên!' : undefined,
    };
  },
};

// ============================================================================
// #59 Nghệ Nhân Tỉa Bonsai (bonsai-trim) — Sim
// ============================================================================

interface BranchSprout {
  branch: number; // 0..3
  kind: 'none' | 'thorn' | 'sakura';
  growth: number; // 0..1
}

interface BonsaiState extends Pack30BaseState {
  branches: BranchSprout[];
  vitality: number; // 0..100
  trimmed: number;
  spawnTimer: number;
  shearFlash: number[];
}

const BRANCH_COORDS: [number, number][] = [
  [145, 218],
  [218, 128],
  [346, 134],
  [418, 224],
];

export const bonsaiTrimGame: Pack30GameDef<BonsaiState> = {
  id: 'bonsai-trim',
  number: 59,
  title: 'Nghệ Nhân Tỉa Bonsai',
  category: 'sim',
  categoryLabel: 'Mô phỏng',
  difficulty: 'Vừa',
  rule5s: 'Cắt tỉa ngay các chồi gai dại màu đỏ trên 4 tán cây và giữ nguyên những đóa hoa anh đào!',
  twist: 'Cắt chồi gai lúc mới nhú (<65%) tạo vết cắt hoàn mỹ, hồi sức sống cho cây và nở thêm hoa!',
  controlsPc: 'Phím 1 / 2 / 3 / 4 hoặc Click trực tiếp vào 4 tán cây',
  controlsMobile: 'Chạm trực tiếp vào 4 tán bonsai có chồi gai đỏ',
  theme: 'light',
  bgHex: '#F3F7EC',
  surfaceHex: '#FCFEF8',
  borderHex: '#CEDEC0',
  accentHex: '#15803D',
  textHex: '#1A2E1A',
  mutedHex: '#577355',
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
      branches: [0, 1, 2, 3].map((b) => ({ branch: b, kind: 'none', growth: 0 })),
      vitality: 100,
      trimmed: 0,
      spawnTimer: 0.65,
      shearFlash: [0, 0, 0, 0],
    };
  },
  step(s, dt, input, juice, audio) {
    s.elapsed += dt;
    for (let i = 0; i < 4; i++) s.shearFlash[i] = Math.max(0, s.shearFlash[i] - dt * 4);

    // Spawn thorns or blossoms on empty branches
    s.spawnTimer -= dt;
    if (s.spawnTimer <= 0) {
      const empties = s.branches.filter((b) => b.kind === 'none');
      if (empties.length > 0) {
        const pick = empties[Math.floor(s.rng() * empties.length)];
        pick.kind = s.rng() < 0.72 ? 'thorn' : 'sakura';
        pick.growth = 0.05;
      }
      s.spawnTimer = Math.max(0.55, 1.35 - s.elapsed * 0.015);
    }

    // Grow sprouts & drain vitality if thorns mature
    const growRate = 0.24 + Math.min(0.24, s.elapsed * 0.005);
    for (const b of s.branches) {
      if (b.kind === 'none') continue;
      b.growth += growRate * dt;
      if (b.kind === 'thorn' && b.growth >= 1) {
        b.kind = 'none';
        b.growth = 0;
        s.vitality -= 26;
        s.lives = Math.max(0, Math.ceil(s.vitality / 25));
        s.combo = 0;
        const [bx, by] = BRANCH_COORDS[b.branch];
        juice.addShake(9);
        juice.addFlash('#DC2626', 0.2);
        juice.burst(bx, by, '#DC2626', 12);
        juice.popup(bx, by - 18, 'GAI HÚT NHỰA! -26%', '#DC2626');
        audio.playHurt();
        if (s.vitality <= 0) {
          s.vitality = 0;
          s.lives = 0;
          s.over = true;
          s.overReason = 'Cành gai dại mọc um tùm làm suy kiệt sức sống cây bonsai!';
          return;
        }
      } else if (b.kind === 'sakura' && b.growth >= 1) {
        // Sakura bloomed cleanly!
        b.kind = 'none';
        b.growth = 0;
        s.score += 65;
        s.vitality = Math.min(100, s.vitality + 5);
        const [bx, by] = BRANCH_COORDS[b.branch];
        juice.petalBurst(bx, by, '#F472B6', 8, 120);
        juice.popup(bx, by - 14, 'HOA NỞ +65', '#DB2777');
      }
    }

    // Trim input
    let trimIdx = -1;
    const keys = ['Digit1', 'Digit2', 'Digit3', 'Digit4'];
    for (let i = 0; i < 4; i++) {
      if (input.justPressed.has(keys[i])) trimIdx = i;
    }
    if (input.justClicked) {
      let bestD = 68;
      for (let i = 0; i < 4; i++) {
        const [bx, by] = BRANCH_COORDS[i];
        const d = Math.hypot(input.pointerX - bx, input.pointerY - by);
        if (d < bestD) {
          bestD = d;
          trimIdx = i;
        }
      }
    }

    if (trimIdx >= 0) {
      s.shearFlash[trimIdx] = 1;
      const b = s.branches[trimIdx];
      const [bx, by] = BRANCH_COORDS[trimIdx];
      if (b.kind === 'thorn') {
        const clean = b.growth < 0.65;
        b.kind = 'none';
        b.growth = 0;
        s.trimmed++;
        s.combo++;
        const pts = (clean ? 130 : 85) + Math.min(120, s.combo * 14);
        s.score += pts;
        if (clean) s.vitality = Math.min(100, s.vitality + 6);
        s.lives = Math.max(1, Math.ceil(s.vitality / 25));
        juice.petalBurst(bx, by, '#4ADE80', 10, 150);
        juice.popup(bx, by - 18, clean ? `TỈA GỌN +${pts}` : `CẮT GAI +${pts}`, '#15803D');
        audio.playScore(s.combo);
      } else if (b.kind === 'sakura') {
        b.kind = 'none';
        b.growth = 0;
        s.combo = 0;
        s.vitality = Math.max(0, s.vitality - 22);
        s.lives = Math.max(0, Math.ceil(s.vitality / 25));
        juice.petalBurst(bx, by, '#F472B6', 14, 140);
        juice.addShake(7);
        juice.popup(bx, by - 18, 'CẮT NHẦM HOA! -22%', '#BE185D');
        audio.playHurt();
        if (s.vitality <= 0) {
          s.over = true;
          s.overReason = 'Tỉa nhầm quá nhiều hoa anh đào làm hỏng thế cây bonsai!';
          return;
        }
      }
    }
  },
  render(ctx, s) {
    ctx.fillStyle = '#F3F7EC';
    ctx.fillRect(0, 0, PACK_W, PACK_H);
    drawPaperGrain(ctx, PACK_W, PACK_H, false);
    drawSunShafts(ctx, PACK_W, PACK_H, s.elapsed, 'rgba(134, 239, 172, 0.12)', 3);

    // Vitality bar at top
    drawGaugeBar(
      ctx,
      84,
      24,
      PACK_W - 168,
      11,
      s.vitality / 100,
      s.vitality < 35 ? '#DC2626' : '#16A34A',
      'rgba(26, 46, 26, 0.14)',
    );
    ctx.fillStyle = '#1A2E1A';
    ctx.font = '700 11px Plus Jakarta Sans, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`SỨC SỐNG BONSAI: ${Math.round(s.vitality)}%`, PACK_W / 2, 54);

    // Ceramic pot & wooden stand
    ctx.fillStyle = '#78350F';
    ctx.fillRect(156, 376, 248, 12);
    ctx.fillStyle = '#1E3A5F';
    ctx.strokeStyle = '#93C5FD';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(196, 326);
    ctx.lineTo(364, 326);
    ctx.lineTo(346, 376);
    ctx.lineTo(214, 376);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Winding bonsai trunk and 4 sculptural branches
    ctx.strokeStyle = '#5C3A21';
    ctx.lineCap = 'round';
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.moveTo(280, 328);
    ctx.bezierCurveTo(260, 274, 304, 248, 280, 196);
    ctx.stroke();

    ctx.lineWidth = 11;
    for (const [bx, by] of BRANCH_COORDS) {
      ctx.beginPath();
      ctx.moveTo(280, 224);
      ctx.quadraticCurveTo((280 + bx) * 0.5, by + 34, bx, by);
      ctx.stroke();
    }

    // 4 Canopy pads + sprouts
    for (let i = 0; i < 4; i++) {
      const [bx, by] = BRANCH_COORDS[i];
      const b = s.branches[i];
      const fl = s.shearFlash[i];

      // Lush green foliage cloud
      ctx.fillStyle = '#15803D';
      ctx.beginPath();
      ctx.ellipse(bx, by + 6, 46, 24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#22C55E';
      ctx.beginPath();
      ctx.ellipse(bx - 12, by - 2, 26, 15, 0, 0, Math.PI * 2);
      ctx.ellipse(bx + 14, by, 24, 14, 0, 0, Math.PI * 2);
      ctx.fill();

      // Sprout visualization
      if (b.kind === 'thorn') {
        const h = 14 + b.growth * 34;
        ctx.strokeStyle = '#DC2626';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(bx, by - 4);
        ctx.lineTo(bx - 6, by - h);
        ctx.moveTo(bx, by - 4);
        ctx.lineTo(bx + 9, by - h * 0.85);
        ctx.stroke();
        // Danger ring
        ctx.strokeStyle = `rgba(220, 38, 38, ${0.35 + b.growth * 0.6})`;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(bx, by - h * 0.55, 16 + b.growth * 12, 0, Math.PI * 2);
        ctx.stroke();
      } else if (b.kind === 'sakura') {
        const r = 8 + b.growth * 8;
        ctx.fillStyle = '#F472B6';
        for (let p = 0; p < 5; p++) {
          const a = (p * Math.PI * 2) / 5 + s.elapsed;
          ctx.beginPath();
          ctx.arc(bx + Math.cos(a) * (r * 0.6), by - 12 + Math.sin(a) * (r * 0.6), r * 0.45, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#FEF08A';
        ctx.beginPath();
        ctx.arc(bx, by - 12, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }

      if (fl > 0) {
        ctx.strokeStyle = `rgba(255,255,255,${fl})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(bx - 18, by - 18);
        ctx.lineTo(bx + 18, by + 10);
        ctx.stroke();
      }

      // Hotkey tag
      ctx.fillStyle = '#14532D';
      ctx.font = '800 11px Plus Jakarta Sans, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`[${i + 1}]`, bx, by + 40);
    }
  },
  getHud(s) {
    return {
      score: s.score,
      combo: s.combo,
      lives: s.lives,
      maxLives: s.maxLives,
      metricLabel: 'Gai đã tỉa',
      metricValue: `${s.trimmed}`,
      dangerText: s.vitality < 35 ? 'Cây bonsai sắp héo!' : undefined,
    };
  },
};

// ============================================================================
// #60 Phượng Hoàng Tái Sinh (phoenix-ascent) — Action
// ============================================================================

interface VolcanoShard {
  id: number;
  x: number;
  y: number;
  vy: number;
  r: number;
  kind: 'basalt' | 'feather';
}

interface PhoenixState extends Pack30BaseState {
  px: number;
  vx: number;
  flame: number; // 0..100
  invuln: number;
  novaRing: number;
  items: VolcanoShard[];
  spawnTimer: number;
  altitude: number;
  scoreAccum?: number;
  nextId: number;
}

export const phoenixAscentGame: Pack30GameDef<PhoenixState> = {
  id: 'phoenix-ascent',
  number: 60,
  title: 'Phượng Hoàng Tái Sinh',
  category: 'action',
  categoryLabel: 'Hành động',
  difficulty: 'Cao thủ',
  rule5s: 'Lao vút lên đỉnh núi lửa, né mảnh đá đen và gom Lông Vũ Lửa để giữ ngọn lửa bất diệt!',
  twist: 'Khi Ngọn Lửa ≥ 50%, nhấn Space / Click để bùng nổ Hỏa Vũ Tái Sinh thiêu rụi toàn bộ đá rơi thành điểm!',
  controlsPc: 'A/D hoặc ←/→ hoặc Chuột di chuyển · Space / Click kích hoạt Hỏa Vũ',
  controlsMobile: 'Chạm kéo trái/phải để né · Nút Hỏa Vũ để bùng nổ lửa',
  theme: 'dark',
  bgHex: '#1A090D',
  surfaceHex: '#2B1017',
  borderHex: '#571E2C',
  accentHex: '#F59E0B',
  textHex: '#FFFBEB',
  mutedHex: '#FDBA74',
  mobilePad: 'lr-action',
  actionLabel: 'Hỏa Vũ',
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
      px: PACK_W / 2,
      vx: 0,
      flame: 85,
      invuln: 0,
      novaRing: 0,
      items: [],
      spawnTimer: 0.4,
      altitude: 0,
      scoreAccum: 0,
      nextId: 1,
    };
  },
  step(s, dt, input, juice, audio) {
    s.elapsed += dt;
    s.invuln = Math.max(0, s.invuln - dt);
    if (s.novaRing > 0) s.novaRing = Math.max(0, s.novaRing - dt * 2.2);

    // Continuous ascent & inner flame burn (fractional accumulator for FPS invariance)
    const climbSpeed = 140 + Math.min(140, s.elapsed * 2.6);
    s.altitude += climbSpeed * dt * 0.1;
    s.scoreAccum = (s.scoreAccum ?? 0) + dt * 12;
    const wholePts = Math.floor(s.scoreAccum);
    if (wholePts > 0) {
      s.score += wholePts;
      s.scoreAccum -= wholePts;
    }
    s.flame -= (4.8 + Math.min(4.2, s.elapsed * 0.08)) * dt;
    if (s.flame <= 0) {
      s.flame = 0;
      s.lives = 0;
      s.over = true;
      s.overReason = 'Ngọn lửa Phượng Hoàng đã lụi tàn giữa bầu trời tro bụi!';
      audio.playHurt();
      return;
    }

    // Horizontal steering
    let dir = 0;
    if (input.keys.has('ArrowLeft') || input.keys.has('KeyA')) dir -= 1;
    if (input.keys.has('ArrowRight') || input.keys.has('KeyD')) dir += 1;
    if (dir !== 0) {
      s.vx += dir * 1350 * dt;
    } else if (input.pointerDown) {
      const dx = input.pointerX - s.px;
      s.vx += Math.max(-1, Math.min(1, dx / 42)) * 1200 * dt;
    }
    s.vx *= Math.pow(0.84, dt * 60);
    s.px += s.vx * dt;
    if (s.px < 40) {
      s.px = 40;
      if (s.vx < 0) s.vx = 0;
    } else if (s.px > PACK_W - 40) {
      s.px = PACK_W - 40;
      if (s.vx > 0) s.vx = 0;
    }

    // Rebirth Nova burst
    if ((input.justPressed.has('Space') || input.justClicked) && s.flame >= 50) {
      s.flame = Math.max(20, s.flame - 35);
      s.novaRing = 1;
      let cleared = 0;
      for (let i = s.items.length - 1; i >= 0; i--) {
        if (s.items[i].kind === 'basalt') {
          const it = s.items[i];
          juice.starBurst(it.x, it.y, '#FACC15', 8, 160);
          s.items.splice(i, 1);
          cleared++;
        }
      }
      const pts = 150 + cleared * 55;
      s.score += pts;
      s.combo += Math.max(1, cleared);
      juice.addShake(10);
      juice.addZoom(0.035);
      juice.addFlash('#F59E0B', 0.25);
      juice.popup(s.px, 310, `HỎA VŨ TÁI SINH +${pts}`, '#FDE047');
      audio.playFever(3);
    }

    // Spawn basalt shards and solar feathers
    s.spawnTimer -= dt;
    if (s.spawnTimer <= 0) {
      const feather = s.rng() < 0.34;
      const aimAtPlayer = !feather && s.rng() < 0.45;
      const x = aimAtPlayer
        ? Math.max(40, Math.min(PACK_W - 40, s.px + (s.rng() - 0.5) * 60))
        : 44 + s.rng() * (PACK_W - 88);
      s.items.push({
        id: s.nextId++,
        x,
        y: -26,
        vy: climbSpeed + 70 + s.rng() * 75,
        r: feather ? 14 : 16 + s.rng() * 9,
        kind: feather ? 'feather' : 'basalt',
      });
      s.spawnTimer = Math.max(0.28, 0.66 - s.elapsed * 0.008);
    }

    const py = 342;
    for (let i = s.items.length - 1; i >= 0; i--) {
      const it = s.items[i];
      it.y += it.vy * dt;
      const d = Math.hypot(s.px - it.x, py - it.y);
      if (it.kind === 'feather' && d < it.r + 22) {
        s.items.splice(i, 1);
        s.flame = Math.min(100, s.flame + 22);
        s.combo++;
        const pts = 90 + Math.min(150, s.combo * 15);
        s.score += pts;
        juice.starBurst(it.x, it.y, '#FDE047', 10, 170);
        juice.popup(it.x, it.y - 14, `LÔNG LỬA +${pts}`, '#FDE047');
        audio.playScore(s.combo);
        continue;
      }
      if (it.kind === 'basalt' && d < it.r + 16 && s.invuln <= 0) {
        s.items.splice(i, 1);
        s.lives = Math.max(0, s.lives - 1);
        s.flame = Math.max(8, s.flame - 16);
        s.combo = 0;
        s.invuln = 1.05;
        juice.addShake(12);
        juice.addFlash('#EF4444', 0.28);
        juice.burst(s.px, py, '#F97316', 18);
        juice.popup(s.px, py - 24, 'VA ĐÁ NÚI LỬA! -1 Mạng', '#FCA5A5');
        audio.playHurt();
        if (s.lives <= 0) {
          s.over = true;
          s.overReason = 'Phượng Hoàng bị mưa đá núi lửa đánh gục giữa tầng mây!';
          return;
        }
        continue;
      }
      if (it.y > PACK_H + 36) s.items.splice(i, 1);
    }
  },
  render(ctx, s) {
    const bg = ctx.createLinearGradient(0, 0, 0, PACK_H);
    bg.addColorStop(0, '#14060B');
    bg.addColorStop(0.55, '#2A0D16');
    bg.addColorStop(1, '#4C1615');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, PACK_W, PACK_H);

    drawFloatingEmbers(ctx, PACK_W, PACK_H, s.elapsed, 28, '#F59E0B', 9);

    // Volcanic spire walls on left & right
    ctx.fillStyle = '#1E1117';
    ctx.fillRect(0, 0, 20, PACK_H);
    ctx.fillRect(PACK_W - 20, 0, 20, PACK_H);

    // Expanding Rebirth Nova shockwave
    if (s.novaRing > 0) {
      const rad = (1 - s.novaRing) * 340;
      ctx.strokeStyle = `rgba(253, 224, 71, ${s.novaRing})`;
      ctx.lineWidth = 8 * s.novaRing;
      ctx.beginPath();
      ctx.arc(s.px, 342, rad, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Falling basalt shards & solar feathers
    for (const it of s.items) {
      if (it.kind === 'feather') {
        drawGlowCircle(ctx, it.x, it.y, 26, 'rgba(250, 204, 21, 0.45)', 'rgba(249, 115, 22, 0)');
        ctx.fillStyle = '#FACC15';
        ctx.strokeStyle = '#FEF9C3';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(it.x, it.y, 7, 15, Math.sin(s.elapsed * 5 + it.id) * 0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillStyle = '#334155';
        ctx.strokeStyle = '#F97316';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(it.x, it.y - it.r);
        ctx.lineTo(it.x + it.r * 0.85, it.y - it.r * 0.2);
        ctx.lineTo(it.x + it.r * 0.5, it.y + it.r);
        ctx.lineTo(it.x - it.r * 0.75, it.y + it.r * 0.65);
        ctx.lineTo(it.x - it.r * 0.9, it.y - it.r * 0.35);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    // Golden Phoenix Player
    const py = 342;
    const blink = s.invuln > 0 && Math.sin(s.elapsed * Math.PI * 5) > 0;
    if (!blink) {
      drawGlowCircle(ctx, s.px, py, 44, 'rgba(249, 115, 22, 0.4)', 'rgba(249, 115, 22, 0)');
      drawFlame(ctx, s.px, py + 24, 15, s.elapsed * 1.4);

      const flap = Math.sin(s.elapsed * 16) * 8;
      ctx.save();
      ctx.translate(s.px, py);
      ctx.rotate(s.vx * 0.0012);
      // Sweeping fire wings
      ctx.fillStyle = '#F97316';
      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.quadraticCurveTo(22, -6 + flap, 34, 8 + flap);
      ctx.lineTo(10, 14);
      ctx.lineTo(0, 22);
      ctx.lineTo(-10, 14);
      ctx.lineTo(-34, 8 + flap);
      ctx.quadraticCurveTo(-22, -6 + flap, 0, -18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Golden crest core
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.arc(0, -4, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Inner Phoenix Flame Gauge at top
    drawGaugeBar(
      ctx,
      78,
      20,
      PACK_W - 156,
      10,
      s.flame / 100,
      s.flame >= 50 ? '#FACC15' : s.flame < 25 ? '#EF4444' : '#F97316',
      'rgba(255,255,255,0.14)',
    );
    ctx.fillStyle = '#FDE68A';
    ctx.font = '700 11px Plus Jakarta Sans, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      s.flame >= 50 ? 'HỎA VŨ SẴN SÀNG [SPACE / CLICK]' : `NGỌN LỬA TÁI SINH: ${Math.round(s.flame)}%`,
      PACK_W / 2,
      48,
    );

    drawVignette(ctx, PACK_W, PACK_H, 0.34);
  },
  getHud(s) {
    return {
      score: s.score,
      combo: s.combo,
      lives: s.lives,
      maxLives: s.maxLives,
      metricLabel: 'Độ cao',
      metricValue: `${Math.round(s.altitude)}m`,
      dangerText: s.flame < 25 ? 'Ngọn lửa sắp tắt!' : undefined,
    };
  },
};

export const EXPANSION_PACK_F: Pack30GameDef<any>[] = [
  phoExpressGame,
  origamiGliderGame,
  starConstellationGame,
  bonsaiTrimGame,
  phoenixAscentGame,
];
