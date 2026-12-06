import {
  drawAtmosphericMist,
  drawBeveledTile,
  drawEnergyBeam,
  drawFacetedGem,
  drawGaugeBar,
  drawGlowCircle,
  drawLightningArc,
  drawPaperGrain,
  drawPineCanopy,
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
 * #31. LƯỚI BẮT SÉT THIÊN LÔI (lightning-harvester) — Action
 * ========================================================================== */
interface StormBolt {
  id: number;
  x: number;
  kind: 'cyan' | 'gold' | 'crimson';
  telegraph: number;
  maxTelegraph: number;
  strikeLife: number;
  resolved: boolean;
  seed: number;
}

interface LightningHarvesterState extends Pack30BaseState {
  rx: number;
  vx: number;
  charge: number; // 0..100 Capacitor
  bolts: StormBolt[];
  spawnTimer: number;
  surgeFlash: number;
  caught: number;
  nextId: number;
}

export const lightningHarvesterGame: Pack30GameDef<LightningHarvesterState> = {
  id: 'lightning-harvester',
  number: 31,
  title: 'Lưới Bắt Sét Thiên Lôi',
  category: 'action',
  categoryLabel: 'Hành động',
  difficulty: 'Thử thách',
  rule5s: 'Di chuyển Cột Thu Lôi hứng tia Sét Xanh/Vàng nạp điện, né Sét Đỏ Tà Lôi!',
  twist: 'Tích đủ 50% Tụ Điện nhấn Space Phóng Sét Quá Tải — chuyển hóa toàn bộ Sét Đỏ thành điểm thưởng!',
  controlsPc: 'A/D / Mũi tên hoặc Chuột di chuyển · Space phóng điện quá tải',
  controlsMobile: 'Chạm kéo vị trí cột thu lôi · Nút phóng sét khi đủ 50%',
  theme: 'dark',
  bgHex: '#0C1220',
  surfaceHex: '#162036',
  borderHex: '#2C3F63',
  accentHex: '#38BDF8',
  textHex: '#F0F9FF',
  mutedHex: '#94B3CE',
  mobilePad: 'lr-action',
  actionLabel: 'Phóng Sét',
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
      rx: PACK_W / 2,
      vx: 0,
      charge: 20,
      bolts: [
        {
          id: 1,
          x: PACK_W * 0.35,
          kind: 'cyan',
          telegraph: 1.05,
          maxTelegraph: 1.05,
          strikeLife: 0,
          resolved: false,
          seed: 7,
        },
      ],
      spawnTimer: 1.1,
      surgeFlash: 0,
      caught: 0,
      nextId: 2,
    };
  },
  step(s, dt, input, juice, audio) {
    s.elapsed += dt;
    if (s.surgeFlash > 0) s.surgeFlash = Math.max(0, s.surgeFlash - dt);

    // Responsive coil movement (keyboard + mouse follow)
    let move = 0;
    if (input.keys.has('ArrowLeft') || input.keys.has('KeyA')) move -= 1;
    if (input.keys.has('ArrowRight') || input.keys.has('KeyD')) move += 1;
    if (move !== 0) {
      s.vx = move * 360;
      s.rx = clamp(s.rx + s.vx * dt, 48, PACK_W - 48);
    } else if (input.pointerDown || input.justClicked) {
      const target = clamp(input.pointerX, 48, PACK_W - 48);
      s.rx += (target - s.rx) * (1 - Math.exp(-15 * dt));
    }

    // Active Skill: Overload Discharge ([Space] when charge >= 50)
    if (input.justPressed.has('Space') && s.charge >= 50) {
      s.charge = Math.max(0, s.charge - 50);
      s.surgeFlash = 0.35;
      let purged = 0;
      for (const b of s.bolts) {
        if (!b.resolved && b.kind === 'crimson') {
          b.resolved = true;
          b.strikeLife = 0.25;
          b.kind = 'gold';
          purged += 1;
          s.combo += 1;
          juice.sparkBurst(b.x, 340, '#FDE047', 16, 220, 80);
        }
      }
      const bonus = 110 + purged * 85;
      s.score += bonus;
      juice.ring(s.rx, 340, '#38BDF8', 150);
      juice.addFlash('#38BDF8', 0.2);
      juice.addShake(7);
      juice.popup(s.rx, 290, purged > 0 ? `QUÁ TẢI HÓA VÀNG! +${bonus}` : `PHÓNG XUNG! +${bonus}`, '#7DD3FC');
      audio.playFanfare();
    }

    // Spawn storm bolts with scaling tempo
    s.spawnTimer -= dt;
    if (s.spawnTimer <= 0) {
      s.spawnTimer = Math.max(0.55, 1.32 - s.elapsed * 0.014);
      const roll = s.rng();
      const kind: StormBolt['kind'] = roll < 0.26 ? 'crimson' : roll < 0.42 ? 'gold' : 'cyan';
      const tele = Math.max(0.68, 1.18 - s.elapsed * 0.008);
      const bx = 56 + s.rng() * (PACK_W - 112);
      s.bolts.push({
        id: s.nextId++,
        x: bx,
        kind,
        telegraph: tele,
        maxTelegraph: tele,
        strikeLife: 0,
        resolved: false,
        seed: s.nextId * 3.7,
      });
    }

    const rodY = 350;
    const nextBolts: StormBolt[] = [];
    for (const b of s.bolts) {
      if (!b.resolved) {
        b.telegraph -= dt;
        if (b.telegraph <= 0) {
          b.resolved = true;
          b.strikeLife = 0.3;
          const dist = Math.abs(b.x - s.rx);
          const caught = dist <= 40;
          if (b.kind === 'crimson') {
            if (caught) {
              s.lives -= 1;
              s.combo = 0;
              s.charge = Math.max(0, s.charge - 20);
              juice.addShake(11);
              juice.addFlash('#EF4444', 0.28);
              juice.sparkBurst(s.rx, rodY - 12, '#EF4444', 18, 220, 120);
              juice.popup(s.rx, rodY - 40, 'TÀ LÔI ĐÁNH TRÚNG! -1 HP', '#FCA5A5');
              audio.playHurt();
              if (s.lives <= 0) {
                s.over = true;
                s.overReason = `Cột Thu Lôi bị Tà Lôi phá hủy sau ${s.caught} tia sét.`;
                return;
              }
            } else {
              // Clean dodge!
              s.score += 30;
              juice.sparkBurst(b.x, 385, '#F87171', 8, 130, 100);
            }
          } else {
            if (caught) {
              s.caught += 1;
              s.combo += 1;
              const isGold = b.kind === 'gold';
              const pts = (isGold ? 130 : 75) + s.combo * 15;
              s.score += pts;
              s.charge = Math.min(100, s.charge + (isGold ? 28 : 18));
              juice.sparkBurst(s.rx, rodY - 18, isGold ? '#FDE047' : '#38BDF8', 18, 240, 90);
              juice.ring(s.rx, rodY - 18, isGold ? '#FACC15' : '#38BDF8', 48);
              juice.addHitstop(0.03);
              juice.popup(s.rx, rodY - 42, isGold ? `THIÊN LÔI VÀNG! +${pts}` : `+${pts}`, isGold ? '#FEF08A' : '#7DD3FC');
              audio.playParry();
            } else {
              // Missed energy bolt drains 1 HP!
              s.lives -= 1;
              s.combo = 0;
              juice.addShake(8);
              juice.addFlash('#F59E0B', 0.2);
              juice.popup(b.x, 355, 'HỤT SÉT! -1 HP', '#FDBA74');
              audio.playHurt();
              if (s.lives <= 0) {
                s.over = true;
                s.overReason = `Trạm điện cạn năng lượng sau khi bỏ lỡ sét ở điểm ${s.score}.`;
                return;
              }
            }
          }
        }
        nextBolts.push(b);
      } else {
        b.strikeLife -= dt;
        if (b.strikeLife > 0) nextBolts.push(b);
      }
    }
    s.bolts = nextBolts;
  },
  render(ctx, s) {
    // Stormy twilight sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, PACK_H);
    sky.addColorStop(0, '#070B16');
    sky.addColorStop(0.55, '#13203A');
    sky.addColorStop(1, '#1B2A42');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, PACK_W, PACK_H);

    // Distant jagged mountain silhouettes
    ctx.fillStyle = '#0D1626';
    ctx.beginPath();
    ctx.moveTo(0, 390);
    ctx.lineTo(80, 290);
    ctx.lineTo(175, 345);
    ctx.lineTo(290, 260);
    ctx.lineTo(415, 330);
    ctx.lineTo(500, 275);
    ctx.lineTo(PACK_W, 335);
    ctx.lineTo(PACK_W, PACK_H);
    ctx.lineTo(0, PACK_H);
    ctx.closePath();
    ctx.fill();

    drawAtmosphericMist(ctx, PACK_W, PACK_H, s.elapsed, 'rgba(125, 211, 252, 0.06)', 3);

    // Rolling thunderclouds at top
    for (let i = 0; i < 9; i++) {
      const cx = ((i * 76 + s.elapsed * (8 + (i % 3) * 4)) % (PACK_W + 90)) - 45;
      const cy = 34 + (i % 2) * 14;
      const g = ctx.createRadialGradient(cx, cy, 6, cx, cy, 52);
      g.addColorStop(0, '#283856');
      g.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, 52, 0, Math.PI * 2);
      ctx.fill();
    }

    // Observatory stone ridge platform
    drawBeveledTile(ctx, 0, 384, PACK_W, 56, 0, '#1E293B', '#0F172A', '#334155');
    // Copper rail tracks
    ctx.fillStyle = '#475569';
    ctx.fillRect(28, 386, PACK_W - 56, 6);
    ctx.fillStyle = '#94A3B8';
    ctx.fillRect(28, 386, PACK_W - 56, 2);

    // Storm bolts (telegraph beams + jagged lightning strikes)
    for (const b of s.bolts) {
      const col = b.kind === 'crimson' ? '#EF4444' : b.kind === 'gold' ? '#FACC15' : '#38BDF8';
      if (!b.resolved) {
        const prog = 1 - clamp(b.telegraph / b.maxTelegraph, 0, 1);
        // Cloud charge glow
        drawGlowCircle(ctx, b.x, 54, 18 + prog * 26, col, 'rgba(0,0,0,0)');
        // Vertical telegraph column
        ctx.save();
        ctx.strokeStyle = col;
        ctx.globalAlpha = 0.22 + prog * 0.52;
        ctx.lineWidth = 1.5 + prog * 3.5;
        ctx.setLineDash([7, 6]);
        ctx.beginPath();
        ctx.moveTo(b.x, 58);
        ctx.lineTo(b.x, 384);
        ctx.stroke();
        ctx.setLineDash([]);
        // Ground target reticle
        ctx.beginPath();
        ctx.ellipse(b.x, 386, 12 + (1 - prog) * 18, 5, 0, 0, Math.PI * 2);
        ctx.stroke();
        // Danger glyph for crimson bolts
        if (b.kind === 'crimson') {
          ctx.globalAlpha = 0.92;
          ctx.fillStyle = '#FCA5A5';
          ctx.font = '900 11px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('NÉ!', b.x, 88);
        }
        ctx.restore();
      } else {
        const hitRod = Math.abs(b.x - s.rx) <= 44;
        const endY = hitRod ? 326 : 386;
        drawLightningArc(ctx, b.x, 48, hitRod ? s.rx : b.x, endY, col, '#FFFFFF', 4.4, b.seed + Math.floor(s.elapsed * 10));
        drawGlowCircle(ctx, hitRod ? s.rx : b.x, endY, 34, col, 'rgba(0,0,0,0)');
      }
    }

    // Surge discharge ring visual
    if (s.surgeFlash > 0) {
      ctx.save();
      ctx.strokeStyle = '#7DD3FC';
      ctx.globalAlpha = s.surgeFlash / 0.35;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(s.rx, 342, (1 - s.surgeFlash / 0.35) * 240 + 30, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Copper Tesla Collector Rig
    const rx = s.rx;
    const ry = 356;
    if (s.charge >= 50) {
      drawGlowCircle(ctx, rx, ry - 14, 46, 'rgba(56, 189, 248, 0.34)', 'rgba(56, 189, 248, 0)');
    }
    // Carriage base
    drawBeveledTile(ctx, rx - 30, ry + 14, 60, 16, 6, '#B45309', '#78350F', '#FDE68A');
    // Spinning copper coils
    for (let i = 0; i < 3; i++) {
      const cy = ry + 6 - i * 11;
      const w = 32 - i * 5;
      drawBeveledTile(ctx, rx - w / 2, cy, w, 7, 3, '#F59E0B', '#92400E', '#FEF3C7');
    }
    // Top orb collector
    const orbG = ctx.createRadialGradient(rx - 4, ry - 32, 2, rx, ry - 28, 14);
    orbG.addColorStop(0, '#FFFFFF');
    orbG.addColorStop(0.45, s.charge >= 50 ? '#38BDF8' : '#94A3B8');
    orbG.addColorStop(1, '#1E3A8A');
    ctx.fillStyle = orbG;
    ctx.beginPath();
    ctx.arc(rx, ry - 28, 12, 0, Math.PI * 2);
    ctx.fill();
    // Catch bracket indicator
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(rx, ry - 28, 22 + Math.sin(s.elapsed * 8) * 2, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();

    // Bottom Capacitor Gauge bar
    drawGaugeBar(ctx, 140, 412, 280, 12, s.charge / 100, s.charge >= 50 ? '#38BDF8' : '#64748B', '#0F172A');
    ctx.fillStyle = s.charge >= 50 ? '#7DD3FC' : '#94A3B8';
    ctx.font = '800 10.5px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      s.charge >= 50
        ? `TỤ ĐIỆN ${Math.round(s.charge)}% · [SPACE] PHÓNG QUÁ TẢI!`
        : `TỤ ĐIỆN ${Math.round(s.charge)}% (Cần 50% để phóng sét)`,
      PACK_W / 2,
      407,
    );

    drawVignette(ctx, PACK_W, PACK_H, 0.34);
  },
  getHud(s) {
    return {
      score: s.score,
      combo: s.combo,
      lives: s.lives,
      maxLives: s.maxLives,
      metricLabel: 'Tụ Điện · Sét',
      metricValue: `${Math.round(s.charge)}% · ${s.caught}`,
      dangerText: s.lives === 1 ? 'NGUY HIỂM!' : undefined,
    };
  },
};

/* ============================================================================
 * #32. CÂU CÁ RỒNG BIỂN SÂU (abyssal-angler) — Sim
 * ========================================================================== */
interface SeaCreature {
  id: number;
  x: number;
  y: number;
  vx: number;
  kind: 'lantern' | 'jelly' | 'dragon' | 'mine';
  r: number;
  value: number;
  weight: number;
}

interface AbyssalAnglerState extends Pack30BaseState {
  angle: number;
  angleDir: 1 | -1;
  hookState: 'swing' | 'extend' | 'retract';
  hookLen: number;
  caughtCreature: SeaCreature | null;
  creatures: SeaCreature[];
  oxygen: number; // 0..100
  catches: number;
  nextId: number;
}

const BOAT_X = PACK_W / 2;
const BOAT_Y = 74;

function populateOcean(s: AbyssalAnglerState): void {
  while (s.creatures.length < 10) {
    const roll = s.rng();
    const isMine = roll < 0.2;
    const isDragon = !isMine && roll > 0.86;
    const isJelly = !isMine && !isDragon && roll > 0.55;
    const kind: SeaCreature['kind'] = isMine ? 'mine' : isDragon ? 'dragon' : isJelly ? 'jelly' : 'lantern';
    const y =
      kind === 'dragon'
        ? 330 + s.rng() * 75
        : kind === 'mine'
          ? 175 + s.rng() * 195
          : 145 + s.rng() * 235;
    const dir = s.rng() < 0.5 ? 1 : -1;
    const spd = kind === 'dragon' ? 88 : kind === 'mine' ? 22 : kind === 'jelly' ? 42 : 64;
    s.creatures.push({
      id: s.nextId++,
      x: 40 + s.rng() * (PACK_W - 80),
      y,
      vx: dir * (spd + s.rng() * 18),
      kind,
      r: kind === 'dragon' ? 18 : kind === 'mine' ? 15 : kind === 'jelly' ? 14 : 13,
      value: kind === 'dragon' ? 260 : kind === 'jelly' ? 120 : 80,
      weight: kind === 'dragon' ? 0.65 : kind === 'jelly' ? 0.85 : 1.0,
    });
  }
}

export const abyssalAnglerGame: Pack30GameDef<AbyssalAnglerState> = {
  id: 'abyssal-angler',
  number: 32,
  title: 'Câu Cá Rồng Biển Sâu',
  category: 'sim',
  categoryLabel: 'Mô phỏng',
  difficulty: 'Vừa',
  rule5s: 'Canh góc móc câu thả xuống đáy biển bắt Cá Đèn Lồng, Sứa Pha Lê và Rồng Biển Vàng!',
  twist: 'Mỗi con cá hồi Bình Khí nhưng chạm Thủy Lôi Cổ sẽ nổ mất 1 tim; nhấn Space khi kéo để Tua Nhanh!',
  controlsPc: 'Space / Click để thả móc câu & bấm giữ tua nhanh',
  controlsMobile: 'Chạm màn hình để thả câu và kéo cá lên',
  theme: 'dark',
  bgHex: '#071724',
  surfaceHex: '#102638',
  borderHex: '#224763',
  accentHex: '#2DD4BF',
  textHex: '#ECFEFF',
  mutedHex: '#8FB5C9',
  mobilePad: 'tap-only',
  actionLabel: 'Thả Câu',
  init(rng) {
    const s: AbyssalAnglerState = {
      score: 0,
      combo: 0,
      lives: 3,
      maxLives: 3,
      over: false,
      overReason: '',
      rng,
      elapsed: 0,
      angle: 0,
      angleDir: 1,
      hookState: 'swing',
      hookLen: 36,
      caughtCreature: null,
      creatures: [],
      oxygen: 100,
      catches: 0,
      nextId: 1,
    };
    populateOcean(s);
    return s;
  },
  step(s, dt, input, juice, audio) {
    s.elapsed += dt;

    // Oxygen slowly drains, faster at deeper combos/time
    const drain = 4.6 + Math.min(3.5, s.elapsed * 0.05);
    s.oxygen -= drain * dt;
    if (s.oxygen <= 0) {
      s.lives -= 1;
      s.combo = 0;
      s.oxygen = 75;
      s.hookState = 'swing';
      s.hookLen = 36;
      s.caughtCreature = null;
      juice.addShake(8);
      juice.addFlash('#EF4444', 0.24);
      juice.popup(BOAT_X, 110, 'CẠN KHÍ! -1 HP', '#FCA5A5');
      audio.playHurt();
      if (s.lives <= 0) {
        s.over = true;
        s.overReason = `Thuyền câu cạn bình khí sau khi bắt được ${s.catches} sinh vật biển sâu.`;
        return;
      }
    }

    // Move swimming sea creatures
    for (const c of s.creatures) {
      c.x += c.vx * dt;
      if (c.x < 34) {
        c.x = 34;
        c.vx = Math.abs(c.vx);
      } else if (c.x > PACK_W - 34) {
        c.x = PACK_W - 34;
        c.vx = -Math.abs(c.vx);
      }
    }

    const trigger = input.justPressed.has('Space') || input.justPressed.has('ArrowDown') || input.justClicked;
    const turbo = input.keys.has('Space') || input.pointerDown;

    if (s.hookState === 'swing') {
      s.angle += s.angleDir * 1.45 * dt;
      if (s.angle > 1.18) {
        s.angle = 1.18;
        s.angleDir = -1;
      } else if (s.angle < -1.18) {
        s.angle = -1.18;
        s.angleDir = 1;
      }
      if (trigger) {
        s.hookState = 'extend';
        audio.playTap(420);
      }
    } else if (s.hookState === 'extend') {
      s.hookLen += 340 * dt;
      const hx = BOAT_X + Math.sin(s.angle) * s.hookLen;
      const hy = BOAT_Y + Math.cos(s.angle) * s.hookLen;

      // Check collision with creatures
      for (let i = 0; i < s.creatures.length; i++) {
        const c = s.creatures[i];
        if (Math.hypot(hx - c.x, hy - c.y) <= c.r + 10) {
          s.creatures.splice(i, 1);
          if (c.kind === 'mine') {
            s.lives -= 1;
            s.combo = 0;
            s.hookState = 'retract';
            s.caughtCreature = null;
            juice.addShake(12);
            juice.addFlash('#EF4444', 0.3);
            juice.sparkBurst(hx, hy, '#F97316', 22, 260, 40);
            juice.popup(hx, hy - 14, 'NỔ THỦY LÔI! -1 HP', '#FCA5A5');
            audio.playHurt();
            populateOcean(s);
            if (s.lives <= 0) {
              s.over = true;
              s.overReason = `Móc câu chạm Thủy Lôi Cổ ở độ sâu ${Math.round(hy)}m.`;
              return;
            }
          } else {
            s.caughtCreature = c;
            s.hookState = 'retract';
            juice.ring(hx, hy, '#2DD4BF', 34);
            audio.playScore(3);
          }
          break;
        }
      }

      if (hx < 18 || hx > PACK_W - 18 || hy > PACK_H - 18) {
        s.hookState = 'retract';
        s.combo = 0;
        audio.playTap(210);
      }
    } else {
      const baseReel = s.caughtCreature ? 260 * s.caughtCreature.weight : 390;
      const speed = baseReel * (turbo ? 1.45 : 1);
      s.hookLen -= speed * dt;
      if (s.hookLen <= 36) {
        s.hookLen = 36;
        s.hookState = 'swing';
        if (s.caughtCreature) {
          const c = s.caughtCreature;
          s.caughtCreature = null;
          s.catches += 1;
          s.combo += 1;
          const pts = c.value + s.combo * 20;
          s.score += pts;
          s.oxygen = Math.min(100, s.oxygen + (c.kind === 'dragon' ? 32 : 18));
          juice.burst(BOAT_X, BOAT_Y + 24, c.kind === 'dragon' ? '#FACC15' : '#2DD4BF', 16, 170, 80);
          juice.popup(
            BOAT_X,
            BOAT_Y - 12,
            c.kind === 'dragon' ? `RỒNG BIỂN VÀNG! +${pts}` : `+${pts} · +KHÍ`,
            c.kind === 'dragon' ? '#FEF08A' : '#5EEAD4',
          );
          audio.playParry();
          populateOcean(s);
        }
      }
    }
  },
  render(ctx, s) {
    // Layered twilight surface to bioluminescent abyss gradient
    const bg = ctx.createLinearGradient(0, 0, 0, PACK_H);
    bg.addColorStop(0, '#0C2338');
    bg.addColorStop(0.18, '#0D334D');
    bg.addColorStop(0.55, '#071F33');
    bg.addColorStop(1, '#040D1A');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, PACK_W, PACK_H);

    // Shimmering water surface waves
    ctx.fillStyle = 'rgba(45, 212, 191, 0.14)';
    ctx.beginPath();
    ctx.moveTo(0, 78);
    for (let x = 0; x <= PACK_W; x += 28) {
      ctx.lineTo(x, 78 + Math.sin(s.elapsed * 2.5 + x * 0.03) * 4);
    }
    ctx.lineTo(PACK_W, 92);
    ctx.lineTo(0, 92);
    ctx.closePath();
    ctx.fill();

    // Swaying abyssal kelp silhouettes at seabed
    for (let i = 0; i < 8; i++) {
      const kx = 32 + i * 72;
      const kh = 54 + (i % 3) * 22;
      const sway = Math.sin(s.elapsed * 1.8 + i) * 10;
      ctx.strokeStyle = 'rgba(20, 83, 75, 0.55)';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(kx, PACK_H);
      ctx.quadraticCurveTo(kx + sway, PACK_H - kh * 0.5, kx + sway * 1.4, PACK_H - kh);
      ctx.stroke();
    }

    // Rising ambient bubbles
    const bubbleSpan = PACK_W - 20;
    for (let i = 0; i < 12; i++) {
      const bx = ((((i * 53 + Math.sin(s.elapsed + i) * 14) % bubbleSpan) + bubbleSpan) % bubbleSpan) + 10;
      const by = PACK_H - ((s.elapsed * (22 + (i % 4) * 8) + i * 38) % (PACK_H - 95));
      ctx.strokeStyle = 'rgba(165, 243, 252, 0.28)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(bx, by, 2 + (i % 3), 0, Math.PI * 2);
      ctx.stroke();
    }

    // Wooden lantern fishing boat bobbing at surface
    const bob = Math.sin(s.elapsed * 3) * 2.5;
    ctx.save();
    ctx.translate(BOAT_X, BOAT_Y + bob);
    drawGlowCircle(ctx, 22, -16, 28, 'rgba(251, 191, 36, 0.35)', 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = '#92400E';
    ctx.beginPath();
    ctx.moveTo(-36, -4);
    ctx.lineTo(36, -4);
    ctx.lineTo(24, 12);
    ctx.lineTo(-24, 12);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    // Bow lantern
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(22, -14, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Render all swimming sea creatures
    const drawCreature = (c: SeaCreature, x: number, y: number) => {
      const dir = c.vx >= 0 ? 1 : -1;
      ctx.save();
      ctx.translate(x, y);
      if (c.kind === 'mine') {
        drawGlowCircle(ctx, 0, 0, 22, 'rgba(239, 68, 68, 0.28)', 'rgba(239, 68, 68, 0)');
        ctx.strokeStyle = '#94A3B8';
        ctx.lineWidth = 2.5;
        for (let a = 0; a < 8; a++) {
          const ang = (a * Math.PI) / 4 + s.elapsed * 0.5;
          ctx.beginPath();
          ctx.moveTo(Math.cos(ang) * 10, Math.sin(ang) * 10);
          ctx.lineTo(Math.cos(ang) * 18, Math.sin(ang) * 18);
          ctx.stroke();
        }
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.arc(0, 0, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = Math.sin(s.elapsed * 8 + c.id) > 0 ? '#EF4444' : '#7F1D1D';
        ctx.beginPath();
        ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (c.kind === 'jelly') {
        const pulse = Math.sin(s.elapsed * 5 + c.id) * 2.5;
        drawGlowCircle(ctx, 0, 0, 24, 'rgba(192, 132, 252, 0.34)', 'rgba(0,0,0,0)');
        ctx.strokeStyle = 'rgba(233, 213, 255, 0.65)';
        ctx.lineWidth = 1.6;
        for (const tx of [-7, 0, 7]) {
          ctx.beginPath();
          ctx.moveTo(tx, 2);
          ctx.quadraticCurveTo(tx + pulse, 12, tx - pulse, 20);
          ctx.stroke();
        }
        ctx.fillStyle = '#C084FC';
        ctx.beginPath();
        ctx.arc(0, 2, 13, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#F5D0FE';
        ctx.beginPath();
        ctx.arc(-4, -3, 4, 0, Math.PI * 2);
        ctx.fill();
      } else if (c.kind === 'dragon') {
        ctx.scale(dir, 1);
        drawGlowCircle(ctx, 0, 0, 30, 'rgba(250, 204, 21, 0.38)', 'rgba(0,0,0,0)');
        const wag = Math.sin(s.elapsed * 9 + c.id) * 5;
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 9;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(14, 0);
        ctx.quadraticCurveTo(0, wag, -18, -wag * 0.8);
        ctx.stroke();
        ctx.fillStyle = '#FEF08A';
        ctx.beginPath();
        ctx.ellipse(12, 0, 10, 7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#991B1B';
        ctx.beginPath();
        ctx.arc(16, -2, 2.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Bioluminescent Lanternfish
        ctx.scale(dir, 1);
        drawGlowCircle(ctx, 16, -6, 15, 'rgba(94, 234, 212, 0.45)', 'rgba(0,0,0,0)');
        ctx.fillStyle = '#0F766E';
        ctx.beginPath();
        ctx.moveTo(-16, 0);
        ctx.lineTo(-24, -7);
        ctx.lineTo(-24, 7);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#14B8A6';
        ctx.beginPath();
        ctx.ellipse(0, 0, 14, 9, 0, 0, Math.PI * 2);
        ctx.fill();
        // Glowing lure
        ctx.strokeStyle = '#99F6E4';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(8, -6);
        ctx.quadraticCurveTo(14, -14, 16, -6);
        ctx.stroke();
        ctx.fillStyle = '#FEF08A';
        ctx.beginPath();
        ctx.arc(16, -6, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(7, -2, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    for (const c of s.creatures) drawCreature(c, c.x, c.y);

    // Fishing line & glowing hook
    const hx = BOAT_X + Math.sin(s.angle) * s.hookLen;
    const hy = BOAT_Y + Math.cos(s.angle) * s.hookLen;
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.72)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(BOAT_X, BOAT_Y + 8);
    ctx.lineTo(hx, hy);
    ctx.stroke();

    if (s.hookState === 'swing') {
      // Faint aim guide ray
      ctx.strokeStyle = 'rgba(45, 212, 191, 0.25)';
      ctx.setLineDash([5, 6]);
      ctx.beginPath();
      ctx.moveTo(hx, hy);
      ctx.lineTo(BOAT_X + Math.sin(s.angle) * 260, BOAT_Y + Math.cos(s.angle) * 260);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (s.caughtCreature) {
      drawCreature(s.caughtCreature, hx, hy);
    }
    drawGlowCircle(ctx, hx, hy, 18, 'rgba(45, 212, 191, 0.45)', 'rgba(0,0,0,0)');
    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(hx, hy, 6, 0, Math.PI * 1.35);
    ctx.stroke();

    // Top Oxygen bar
    drawGaugeBar(ctx, 130, 18, 300, 12, s.oxygen / 100, s.oxygen < 28 ? '#EF4444' : '#2DD4BF', '#0F2536');
    ctx.fillStyle = '#CCFBF1';
    ctx.font = '800 10.5px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`BÌNH DƯỠNG KHÍ ${Math.round(s.oxygen)}%`, PACK_W / 2, 44);

    drawVignette(ctx, PACK_W, PACK_H, 0.3);
  },
  getHud(s) {
    return {
      score: s.score,
      combo: s.combo,
      lives: s.lives,
      maxLives: s.maxLives,
      metricLabel: 'Khí · Đã câu',
      metricValue: `${Math.round(s.oxygen)}% · ${s.catches}`,
      dangerText: s.oxygen < 25 ? 'SẮP CẠN KHÍ!' : undefined,
    };
  },
};

/* ============================================================================
 * #33. GIẢI MÃ MA TRẬN RUNE (rune-alchemy) — Puzzle
 * ========================================================================== */
type RuneKind = 0 | 1 | 2 | 3 | 4; // 0:Fire, 1:Water, 2:Wind, 3:Earth, 4:Philosopher Star

interface RuneAlchemyState extends Pack30BaseState {
  grid: RuneKind[][];
  sel: { r: number; c: number } | null;
  sandTimer: number;
  maxSandTimer: number;
  transmutes: number;
}

const RA_N = 5;
const RA_CELL = 62;
const RA_OX = (PACK_W - RA_N * RA_CELL) / 2;
const RA_OY = 76;
const RUNE_COLORS = ['#EF4444', '#0284C7', '#10B981', '#D97706', '#9333EA'] as const;
const RUNE_LABELS = ['HỎA', 'THỦY', 'PHONG', 'THỔ', 'SAO'] as const;

export function findRuneMatches(grid: RuneKind[][]): Set<string> {
  const n = grid.length;
  const matched = new Set<string>();
  // Horizontal runs
  for (let r = 0; r < n; r++) {
    let run = 1;
    for (let c = 1; c <= n; c++) {
      if (c < n && grid[r][c] === grid[r][c - 1]) {
        run += 1;
      } else {
        if (run >= 3) {
          for (let k = c - run; k < c; k++) matched.add(`${r},${k}`);
        }
        run = 1;
      }
    }
  }
  // Vertical runs
  for (let c = 0; c < n; c++) {
    let run = 1;
    for (let r = 1; r <= n; r++) {
      if (r < n && grid[r][c] === grid[r - 1][c]) {
        run += 1;
      } else {
        if (run >= 3) {
          for (let k = r - run; k < r; k++) matched.add(`${k},${c}`);
        }
        run = 1;
      }
    }
  }
  return matched;
}

function buildRuneGrid(rng: () => number): RuneKind[][] {
  const g: RuneKind[][] = Array.from({ length: RA_N }, () => Array<RuneKind>(RA_N).fill(0));
  for (let r = 0; r < RA_N; r++) {
    for (let c = 0; c < RA_N; c++) {
      let pick = Math.floor(rng() * 4) as RuneKind;
      let guard = 0;
      while (
        guard < 12 &&
        ((c >= 2 && g[r][c - 1] === pick && g[r][c - 2] === pick) ||
          (r >= 2 && g[r - 1][c] === pick && g[r - 2][c] === pick))
      ) {
        pick = ((pick + 1) % 4) as RuneKind;
        guard++;
      }
      g[r][c] = pick;
    }
  }
  return g;
}

export const runeAlchemyGame: Pack30GameDef<RuneAlchemyState> = {
  id: 'rune-alchemy',
  number: 33,
  title: 'Giải Mã Ma Trận Rune',
  category: 'puzzle',
  categoryLabel: 'Giải đố',
  difficulty: 'Thử thách',
  rule5s: 'Chọn 2 viên đá Rune liền kề để đổi chỗ — nối 3+ viên cùng hệ để luyện Vàng và hồi Đồng Hồ Cát!',
  twist: 'Nối 4+ viên tạo Đá Triết Gia Tím — đổi chỗ Đá Triết Gia quét sạch cả hàng & cột; đổi sai trừ 2.5s cát!',
  controlsPc: 'Click chọn 2 viên đá liền kề để hoán đổi',
  controlsMobile: 'Chạm lần lượt 2 viên đá cạnh nhau để ghép 3',
  theme: 'light',
  bgHex: '#F3ECE0',
  surfaceHex: '#FAF5EC',
  borderHex: '#D6C7AE',
  accentHex: '#7C3AED',
  textHex: '#231C14',
  mutedHex: '#6F6150',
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
      grid: buildRuneGrid(rng),
      sel: null,
      sandTimer: 26,
      maxSandTimer: 26,
      transmutes: 0,
    };
  },
  step(s, dt, input, juice, audio) {
    s.elapsed += dt;
    s.sandTimer -= dt * (1 + Math.min(0.8, s.elapsed * 0.01));
    if (s.sandTimer <= 0) {
      s.lives -= 1;
      s.combo = 0;
      s.sandTimer = s.maxSandTimer * 0.72;
      juice.addShake(8);
      juice.addFlash('#EF4444', 0.22);
      juice.popup(PACK_W / 2, 54, 'CẠN ĐỒNG HỒ CÁT! -1 HP', '#DC2626');
      audio.playHurt();
      if (s.lives <= 0) {
        s.over = true;
        s.overReason = `Lò Giả Kim nguội lạnh sau ${s.transmutes} lần luyện đá Rune.`;
        return;
      }
    }

    if (!input.justClicked) return;
    if (!Number.isFinite(input.pointerX) || !Number.isFinite(input.pointerY)) {
      s.sel = null;
      return;
    }
    const c = Math.floor((input.pointerX - RA_OX) / RA_CELL);
    const r = Math.floor((input.pointerY - RA_OY) / RA_CELL);
    if (!Number.isInteger(r) || !Number.isInteger(c) || r < 0 || r >= RA_N || c < 0 || c >= RA_N) {
      s.sel = null;
      return;
    }

    if (!s.sel) {
      s.sel = { r, c };
      audio.playTap(440);
      return;
    }
    if (s.sel.r === r && s.sel.c === c) {
      s.sel = null;
      return;
    }

    const dist = Math.abs(s.sel.r - r) + Math.abs(s.sel.c - c);
    if (dist !== 1) {
      s.sel = { r, c };
      audio.playTap(440);
      return;
    }

    const r1 = s.sel.r;
    const c1 = s.sel.c;
    s.sel = null;

    // Philosopher Star swap detonates entire cross row & col!
    const isStarSwap = s.grid[r1][c1] === 4 || s.grid[r][c] === 4;
    const tmp = s.grid[r1][c1];
    s.grid[r1][c1] = s.grid[r][c];
    s.grid[r][c] = tmp;

    let cleared = new Set<string>();
    if (isStarSwap) {
      for (let k = 0; k < RA_N; k++) {
        cleared.add(`${r},${k}`);
        cleared.add(`${k},${c}`);
      }
    } else {
      cleared = findRuneMatches(s.grid);
    }

    if (cleared.size === 0) {
      // Revert invalid swap and penalize sand timer slightly
      const back = s.grid[r1][c1];
      s.grid[r1][c1] = s.grid[r][c];
      s.grid[r][c] = back;
      s.sandTimer = Math.max(0.5, s.sandTimer - 2.5);
      s.combo = 0;
      juice.addShake(5);
      juice.popup(RA_OX + c * RA_CELL + RA_CELL / 2, RA_OY + r * RA_CELL, 'KHÔNG KHỚP -2.5s', '#DC2626');
      audio.playHurt();
      return;
    }

    // Resolve cascade matches!
    let cascade = 0;
    let currentMatches = cleared;
    let totalCleared = 0;
    let forgedStar = false;

    while (currentMatches.size > 0 && cascade < 6) {
      cascade += 1;
      totalCleared += currentMatches.size;
      const makeStar = !isStarSwap && cascade === 1 && currentMatches.size >= 4;

      for (const key of currentMatches) {
        const [mr, mc] = key.split(',').map(Number);
        const cx = RA_OX + mc * RA_CELL + RA_CELL / 2;
        const cy = RA_OY + mr * RA_CELL + RA_CELL / 2;
        juice.sparkBurst(cx, cy, RUNE_COLORS[s.grid[mr][mc]], 6, 150, 80);
        s.grid[mr][mc] = -1 as unknown as RuneKind;
      }

      if (makeStar) {
        s.grid[r][c] = 4;
        forgedStar = true;
      }

      // Gravity drop & refill from top
      for (let col = 0; col < RA_N; col++) {
        let writeR = RA_N - 1;
        for (let row = RA_N - 1; row >= 0; row--) {
          if ((s.grid[row][col] as number) >= 0) {
            s.grid[writeR][col] = s.grid[row][col];
            writeR--;
          }
        }
        while (writeR >= 0) {
          s.grid[writeR][col] = Math.floor(s.rng() * 4) as RuneKind;
          writeR--;
        }
      }

      currentMatches = findRuneMatches(s.grid);
    }

    s.transmutes += 1;
    s.combo += cascade;
    const pts = totalCleared * 35 + s.combo * 22 + (isStarSwap ? 150 : 0);
    s.score += pts;
    s.sandTimer = Math.min(s.maxSandTimer, s.sandTimer + Math.min(8, totalCleared * 1.35));

    const fx = RA_OX + c * RA_CELL + RA_CELL / 2;
    const fy = RA_OY + r * RA_CELL + RA_CELL / 2;
    if (isStarSwap) {
      juice.ring(fx, fy, '#9333EA', 110);
      juice.popup(fx, fy - 12, `ĐÁ TRIẾT GIA! +${pts}`, '#7C3AED');
      audio.playFanfare();
    } else if (forgedStar) {
      juice.ring(fx, fy, '#F59E0B', 64);
      juice.popup(fx, fy - 12, `TẠO ĐÁ TRIẾT GIA! +${pts}`, '#7C3AED');
      audio.playFanfare();
    } else {
      juice.popup(fx, fy - 12, cascade > 1 ? `CHUỖI ×${cascade}! +${pts}` : `+${pts}`, '#B45309');
      audio.playParry();
    }
  },
  render(ctx, s) {
    // Warm sunlit alchemist parchment backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, PACK_H);
    bg.addColorStop(0, '#F7F1E5');
    bg.addColorStop(1, '#E8DCC6');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, PACK_W, PACK_H);
    drawPaperGrain(ctx, PACK_W, PACK_H, false);

    // Subtle engraved alchemy circle behind board
    ctx.save();
    ctx.strokeStyle = 'rgba(180, 145, 92, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(PACK_W / 2, RA_OY + (RA_N * RA_CELL) / 2, 196, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Top hourglass sand bar
    const ratio = clamp(s.sandTimer / s.maxSandTimer, 0, 1);
    drawGaugeBar(ctx, RA_OX, 22, RA_N * RA_CELL, 13, ratio, ratio < 0.3 ? '#DC2626' : '#D97706', '#DFD3BD');
    ctx.fillStyle = '#4A3B2A';
    ctx.font = '800 11.5px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`ĐỒNG HỒ CÁT: ${s.sandTimer.toFixed(1)}s`, RA_OX, 54);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#7C3AED';
    ctx.fillText('NỐI 4+ = ĐÁ TRIẾT GIA', RA_OX + RA_N * RA_CELL, 54);

    // Slate recessed tray
    drawBeveledTile(
      ctx,
      RA_OX - 10,
      RA_OY - 10,
      RA_N * RA_CELL + 20,
      RA_N * RA_CELL + 20,
      14,
      '#DDD0B8',
      '#C9B89B',
      '#A89474',
    );

    // Rune stones
    for (let r = 0; r < RA_N; r++) {
      for (let c = 0; c < RA_N; c++) {
        const k = s.grid[r][c];
        const tx = RA_OX + c * RA_CELL;
        const ty = RA_OY + r * RA_CELL;
        const cx = tx + RA_CELL / 2;
        const cy = ty + RA_CELL / 2;
        const isSel = s.sel?.r === r && s.sel?.c === c;
        const col = RUNE_COLORS[k];

        drawBeveledTile(
          ctx,
          tx + 4,
          ty + 4,
          RA_CELL - 8,
          RA_CELL - 8,
          10,
          isSel ? '#FFFBEB' : '#FFFDF8',
          isSel ? '#FEF3C7' : '#EFE5D4',
          isSel ? '#7C3AED' : 'rgba(130, 108, 82, 0.35)',
        );
        if (isSel) {
          ctx.strokeStyle = '#7C3AED';
          ctx.lineWidth = 2.6;
          roundRect(ctx, tx + 3, ty + 3, RA_CELL - 6, RA_CELL - 6, 10);
          ctx.stroke();
        }

        // Crafted elemental vector symbol inside each stone
        if (k === 0) {
          // Flame (Fire)
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.moveTo(cx, cy - 16);
          ctx.quadraticCurveTo(cx + 13, cy - 2, cx + 10, cy + 9);
          ctx.quadraticCurveTo(cx, cy + 16, cx - 10, cy + 9);
          ctx.quadraticCurveTo(cx - 13, cy - 2, cx, cy - 16);
          ctx.fill();
          ctx.fillStyle = '#FDE047';
          ctx.beginPath();
          ctx.arc(cx, cy + 4, 4.5, 0, Math.PI * 2);
          ctx.fill();
        } else if (k === 1) {
          // Droplet (Water)
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.moveTo(cx, cy - 16);
          ctx.quadraticCurveTo(cx + 14, cy + 2, cx, cy + 14);
          ctx.quadraticCurveTo(cx - 14, cy + 2, cx, cy - 16);
          ctx.fill();
          ctx.fillStyle = '#BAE6FD';
          ctx.beginPath();
          ctx.arc(cx - 3, cy + 2, 3, 0, Math.PI * 2);
          ctx.fill();
        } else if (k === 2) {
          // Emerald Leaf / Wind Gem
          drawFacetedGem(ctx, cx, cy, 15, '#10B981', '#A7F3D0', '#047857');
        } else if (k === 3) {
          // Amber Mountain / Earth
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.moveTo(cx, cy - 14);
          ctx.lineTo(cx + 15, cy + 12);
          ctx.lineTo(cx - 15, cy + 12);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#FDE68A';
          ctx.beginPath();
          ctx.moveTo(cx, cy - 14);
          ctx.lineTo(cx + 6, cy - 2);
          ctx.lineTo(cx - 6, cy - 2);
          ctx.closePath();
          ctx.fill();
        } else {
          // Philosopher Star Rune!
          const pulse = 1 + 0.1 * Math.sin(s.elapsed * 7);
          drawGlowCircle(ctx, cx, cy, 22, 'rgba(147, 51, 234, 0.4)', 'rgba(0,0,0,0)');
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(s.elapsed * 1.4);
          ctx.scale(pulse, pulse);
          ctx.fillStyle = '#9333EA';
          ctx.beginPath();
          for (let i = 0; i < 8; i++) {
            const a = (i * Math.PI) / 4;
            const rad = i % 2 === 0 ? 16 : 7;
            if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
            else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
          }
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#FEF08A';
          ctx.beginPath();
          ctx.arc(0, 0, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // Tiny crisp system label for accessibility / non-hue clarity
        ctx.fillStyle = 'rgba(35, 28, 20, 0.52)';
        ctx.font = '800 7.5px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(RUNE_LABELS[k], cx, ty + RA_CELL - 7);
      }
    }

    drawVignette(ctx, PACK_W, PACK_H, 0.12);
  },
  getHud(s) {
    return {
      score: s.score,
      combo: s.combo,
      lives: s.lives,
      maxLives: s.maxLives,
      metricLabel: 'Cát · Luyện',
      metricValue: `${s.sandTimer.toFixed(0)}s · ${s.transmutes}`,
      dangerText: s.sandTimer < 5 ? 'SẮP CẠN CÁT!' : undefined,
    };
  },
};

/* ============================================================================
 * #34. PHÁO ĐÀI TUYẾN ĐƯỜNG SẮT (rail-bastion) — Strategy
 * ========================================================================== */
interface RailRaider {
  id: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  speed: number;
  armored: boolean;
}

interface RailShot {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  life: number;
  col: string;
}

interface RailBastionState extends Pack30BaseState {
  theta: number;
  dir: 1 | -1;
  cars: number; // 1..4
  scrap: number;
  boostTimer: number;
  fireCd: number;
  raiders: RailRaider[];
  shots: RailShot[];
  spawnTimer: number;
  kills: number;
  nextId: number;
}

const RAIL_CX = PACK_W / 2;
const RAIL_CY = PACK_H / 2 + 6;
const RAIL_RX = 178;
const RAIL_RY = 128;

function railPos(theta: number): [number, number] {
  return [RAIL_CX + Math.cos(theta) * RAIL_RX, RAIL_CY + Math.sin(theta) * RAIL_RY];
}

export const railBastionGame: Pack30GameDef<RailBastionState> = {
  id: 'rail-bastion',
  number: 34,
  title: 'Pháo Đài Tuyến Đường Sắt',
  category: 'strategy',
  categoryLabel: 'Chiến thuật',
  difficulty: 'Cao thủ',
  rule5s: 'Tàu Hỏa Vũ Trang chạy quanh đường ray tự bắn Cướp Cơ Khí lao vào làng trung tâm!',
  twist: 'Nhấn Space đảo chiều tàu đón đầu đợt địch; tích 35 Bánh Răng nhấp vào Ga Trung Tâm ghép thêm Toa Pháo (tối đa 4)!',
  controlsPc: 'Space / A / D đảo chiều tàu · Click Ga Trung Tâm (35 Răng) gắn thêm Toa Pháo',
  controlsMobile: 'Bấm nút Đảo Chiều hoặc chạm Ga Trung Tâm để nâng cấp toa tàu',
  theme: 'dark',
  bgHex: '#131922',
  surfaceHex: '#1C2432',
  borderHex: '#334157',
  accentHex: '#F97316',
  textHex: '#F8FAFC',
  mutedHex: '#94A3B8',
  mobilePad: 'action2',
  actionLabel: 'Đảo Chiều',
  secondaryLabel: '+Toa (35 Răng)',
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
      theta: -Math.PI / 2,
      dir: 1,
      cars: 1,
      scrap: 20,
      boostTimer: 0,
      fireCd: 0.2,
      raiders: [],
      shots: [],
      spawnTimer: 0.9,
      kills: 0,
      nextId: 1,
    };
  },
  step(s, dt, input, juice, audio) {
    s.elapsed += dt;
    if (s.boostTimer > 0) s.boostTimer = Math.max(0, s.boostTimer - dt);

    // Reverse train direction + short steam surge
    if (
      input.justPressed.has('Space') ||
      input.justPressed.has('ArrowLeft') ||
      input.justPressed.has('KeyA') ||
      input.justPressed.has('KeyD')
    ) {
      s.dir = (s.dir * -1) as 1 | -1;
      s.boostTimer = 0.7;
      audio.playTap(380);
    }

    // Buy extra artillery car (35 scrap) via clicking depot or pressing E/ShiftLeft/ArrowRight/Digit2
    const clickedDepot =
      input.justClicked && Math.hypot(input.pointerX - RAIL_CX, input.pointerY - RAIL_CY) <= 58;
    const buyPressed =
      clickedDepot ||
      input.justPressed.has('KeyE') ||
      input.justPressed.has('ShiftLeft') ||
      input.justPressed.has('ArrowRight') ||
      input.justPressed.has('Digit2');
    if (buyPressed && s.cars < 4 && s.scrap >= 35) {
      s.scrap -= 35;
      s.cars += 1;
      juice.ring(RAIL_CX, RAIL_CY, '#F97316', 70);
      juice.sparkBurst(RAIL_CX, RAIL_CY, '#FDE047', 16, 180, 0);
      juice.popup(RAIL_CX, RAIL_CY - 32, `GẮN TOA PHÁO #${s.cars}!`, '#FDE047');
      audio.playFanfare();
    } else if (input.justClicked && !clickedDepot) {
      s.dir = (s.dir * -1) as 1 | -1;
      s.boostTimer = 0.6;
      audio.playTap(380);
    }

    // Advance train along oval track
    const angularSpeed = (s.boostTimer > 0 ? 1.85 : 1.15) * s.dir;
    s.theta += angularSpeed * dt;

    // Spawn clockwork raiders from map edges heading toward central village depot
    s.spawnTimer -= dt;
    if (s.spawnTimer <= 0) {
      s.spawnTimer = Math.max(0.52, 1.52 - s.elapsed * 0.018);
      const ang = s.rng() * Math.PI * 2;
      const dist = 295;
      const armored = s.kills >= 4 && s.rng() < 0.25;
      const baseHp = 2.0 + Math.floor(s.elapsed / 12) * 0.9;
      s.raiders.push({
        id: s.nextId++,
        x: RAIL_CX + Math.cos(ang) * dist,
        y: RAIL_CY + Math.sin(ang) * (dist * 0.8),
        hp: armored ? baseHp * 2.2 : baseHp,
        maxHp: armored ? baseHp * 2.2 : baseHp,
        speed: (armored ? 30 : 46) + Math.min(28, s.elapsed * 0.45),
        armored,
      });
    }

    // Train cars fire at nearest raiders in range (138px)
    s.fireCd -= dt;
    if (s.fireCd <= 0 && s.raiders.length > 0) {
      s.fireCd = 0.38;
      for (let i = 0; i < s.cars; i++) {
        const carTheta = s.theta - s.dir * i * 0.23;
        const [tx, ty] = railPos(carTheta);
        let best: RailRaider | null = null;
        let bestDist = 148;
        for (const r of s.raiders) {
          const d = Math.hypot(r.x - tx, r.y - ty);
          if (d < bestDist && r.hp > 0) {
            bestDist = d;
            best = r;
          }
        }
        if (best) {
          best.hp -= i === 0 ? 1.35 : 1.05;
          s.shots.push({
            x1: tx,
            y1: ty,
            x2: best.x,
            y2: best.y,
            life: 0.14,
            col: i === 0 ? '#F97316' : '#38BDF8',
          });
          juice.sparkBurst(best.x, best.y, '#FDE047', 5, 130, 0);
          audio.playTap(560 + i * 70);
        }
      }
    }

    // Move raiders & check kills / village breach
    const alive: RailRaider[] = [];
    for (const r of s.raiders) {
      if (r.hp <= 0) {
        s.kills += 1;
        s.combo += 1;
        const gainScrap = r.armored ? 14 : 8;
        s.scrap += gainScrap;
        const pts = (r.armored ? 110 : 55) + s.combo * 8;
        s.score += pts;
        juice.sparkBurst(r.x, r.y, '#F97316', 14, 180, 0);
        juice.popup(r.x, r.y - 12, `+${pts} · +${gainScrap} Răng`, '#FDBA74');
        audio.playScore(3);
        continue;
      }
      const dx = RAIL_CX - r.x;
      const dy = RAIL_CY - r.y;
      const d = Math.hypot(dx, dy);
      if (d <= 34) {
        s.lives -= r.armored ? 2 : 1;
        s.combo = 0;
        juice.addShake(10);
        juice.addFlash('#EF4444', 0.25);
        juice.popup(RAIL_CX, RAIL_CY - 22, 'GA BỊ PHÁ! -HP', '#FCA5A5');
        audio.playHurt();
        if (s.lives <= 0) {
          s.lives = 0;
          s.over = true;
          s.overReason = `Ga Trung Tâm thất thủ sau khi tiêu diệt ${s.kills} tên cướp cơ khí.`;
          return;
        }
        continue;
      }
      r.x += (dx / d) * r.speed * dt;
      r.y += (dy / d) * r.speed * dt;
      alive.push(r);
    }
    s.raiders = alive;

    for (let i = s.shots.length - 1; i >= 0; i--) {
      s.shots[i].life -= dt;
      if (s.shots[i].life <= 0) s.shots.splice(i, 1);
    }
  },
  render(ctx, s) {
    // Alpine dusk canyon terrain
    const bg = ctx.createRadialGradient(RAIL_CX, RAIL_CY, 30, RAIL_CX, RAIL_CY, 340);
    bg.addColorStop(0, '#222C3B');
    bg.addColorStop(1, '#10151E');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, PACK_W, PACK_H);

    // Canyon pine trees framing the corners
    const pines: Array<[number, number, number]> = [
      [42, 46, 22], [96, 36, 18], [516, 48, 22], [468, 38, 17],
      [44, 392, 24], [514, 394, 22], [116, 404, 17], [446, 404, 18],
    ];
    for (let i = 0; i < pines.length; i++) {
      drawPineCanopy(ctx, pines[i][0], pines[i][1], pines[i][2], s.elapsed, i + 3);
    }

    // Wooden railway sleepers around oval loop
    for (let i = 0; i < 42; i++) {
      const a = (i * Math.PI * 2) / 42;
      const [sx, sy] = railPos(a);
      const tx = -Math.sin(a) * RAIL_RX;
      const ty = Math.cos(a) * RAIL_RY;
      const ang = Math.atan2(ty, tx);
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(ang);
      ctx.fillStyle = '#5C3A21';
      ctx.fillRect(-3, -10, 6, 20);
      ctx.restore();
    }

    // Gleaming twin iron rails
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(RAIL_CX, RAIL_CY, RAIL_RX - 6, RAIL_RY - 6, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(RAIL_CX, RAIL_CY, RAIL_RX + 6, RAIL_RY + 6, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Central Village Bastion Depot
    const canBuyCar = s.cars < 4 && s.scrap >= 35;
    if (canBuyCar) {
      drawGlowCircle(ctx, RAIL_CX, RAIL_CY, 56, 'rgba(249, 115, 22, 0.38)', 'rgba(0,0,0,0)');
    }
    drawBeveledTile(ctx, RAIL_CX - 34, RAIL_CY - 30, 68, 60, 14, '#334155', '#1E293B', canBuyCar ? '#FDE047' : '#64748B');
    ctx.fillStyle = '#F97316';
    ctx.beginPath();
    ctx.arc(RAIL_CX, RAIL_CY - 6, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(canBuyCar ? '+TOA (35 Răng)' : `GA · ${s.cars}/4`, RAIL_CX, RAIL_CY + 20);

    // Artillery shell tracers
    for (const sh of s.shots) {
      drawEnergyBeam(ctx, sh.x1, sh.y1, sh.x2, sh.y2, sh.col, '#FFFFFF', 3);
    }

    // Articulated Multi-Car Steam War-Train
    for (let i = s.cars - 1; i >= 0; i--) {
      const ct = s.theta - s.dir * i * 0.23;
      const [cx, cy] = railPos(ct);
      const tx = -Math.sin(ct) * RAIL_RX * s.dir;
      const ty = Math.cos(ct) * RAIL_RY * s.dir;
      const ang = Math.atan2(ty, tx);

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(ang);
      if (i === 0) {
        // Locomotive front headlight glow
        drawGlowCircle(ctx, 20, 0, 22, 'rgba(254, 240, 138, 0.4)', 'rgba(0,0,0,0)');
        drawBeveledTile(ctx, -18, -11, 36, 22, 6, '#EA580C', '#9A3412', '#FDE68A');
        ctx.fillStyle = '#1E293B';
        ctx.beginPath();
        ctx.arc(8, 0, 5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        drawBeveledTile(ctx, -15, -10, 30, 20, 5, '#0284C7', '#1E3A8A', '#BAE6FD');
        ctx.fillStyle = '#F8FAFC';
        ctx.beginPath();
        ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Clockwork Raiders & Armored Walkers
    for (const r of s.raiders) {
      if (r.armored) {
        drawBeveledTile(ctx, r.x - 13, r.y - 13, 26, 26, 6, '#991B1B', '#450A0A', '#FCA5A5');
      } else {
        ctx.fillStyle = '#EF4444';
        ctx.beginPath();
        ctx.arc(r.x, r.y, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FECACA';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      ctx.fillStyle = '#FEF08A';
      ctx.fillRect(r.x - 4, r.y - 2, 3, 3);
      ctx.fillRect(r.x + 1, r.y - 2, 3, 3);
      // Mini HP bar
      drawGaugeBar(ctx, r.x - 12, r.y - 18, 24, 3.5, r.hp / r.maxHp, '#22C55E', '#0F172A');
    }

    // Top-left status hint
    ctx.fillStyle = '#E2E8F0';
    ctx.font = '800 11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`BÁNH RĂNG: ${s.scrap} Răng · TOA PHÁO: ${s.cars}/4`, 16, 24);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#FDBA74';
    ctx.fillText('[SPACE] ĐẢO CHIỀU TÀU', PACK_W - 16, 24);

    drawVignette(ctx, PACK_W, PACK_H, 0.34);
  },
  getHud(s) {
    return {
      score: s.score,
      combo: s.combo,
      lives: s.lives,
      maxLives: s.maxLives,
      metricLabel: 'Răng · Toa',
      metricValue: `${s.scrap} Răng · ${s.cars}/4`,
      dangerText: s.lives <= 1 ? 'GA SẮP VỠ!' : undefined,
    };
  },
};

/* ============================================================================
 * #35. ĐIỆU NHẢY ĐOM ĐÓM HOA SEN (lotus-hop) — Rhythm
 * ========================================================================== */
interface LotusPad {
  id: number;
  lane: 0 | 1 | 2;
  y: number;
  kind: 'pad' | 'blossom' | 'catfish';
  hit: boolean;
}

interface LotusHopState extends Pack30BaseState {
  lane: 0 | 1 | 2;
  vx: number;
  hopAnim: number;
  pads: LotusPad[];
  spawnTimer: number;
  nextId: number;
  perfects: number;
}

const LH_LANES = [150, 280, 410] as const;
const LH_BEAT_Y = 342;

export const lotusHopGame: Pack30GameDef<LotusHopState> = {
  id: 'lotus-hop',
  number: 35,
  title: 'Điệu Nhảy Đom Đóm Hoa Sen',
  category: 'rhythm',
  categoryLabel: 'Nhịp điệu',
  difficulty: 'Vừa',
  rule5s: 'Nhấn A / W / D (hoặc mũi tên) nhảy đúng làn khi Lá Sen & Hoa Sen trôi qua vạch sáng!',
  twist: 'Hoa Sen Hồng nhân đôi điểm & đom đóm; né Cá Trê Đêm lao vọt ở làn cảnh báo đỏ!',
  controlsPc: 'A / W / D hoặc Trái / Lên / Phải (hoặc Click trực tiếp 3 làn)',
  controlsMobile: 'Chạm trực tiếp vào 3 làn lá sen theo nhịp',
  theme: 'dark',
  bgHex: '#0A1C1B',
  surfaceHex: '#132C2A',
  borderHex: '#255450',
  accentHex: '#F472B6',
  textHex: '#ECFDF5',
  mutedHex: '#8FBDB7',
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
      lane: 1,
      vx: LH_LANES[1],
      hopAnim: 0,
      pads: [
        { id: 1, lane: 1, y: 120, kind: 'pad', hit: false },
        { id: 2, lane: 2, y: 20, kind: 'blossom', hit: false },
      ],
      spawnTimer: 0.65,
      nextId: 3,
      perfects: 0,
    };
  },
  step(s, dt, input, juice, audio) {
    s.elapsed += dt;
    if (s.hopAnim > 0) s.hopAnim = Math.max(0, s.hopAnim - dt * 4.2);

    // Smooth visual glide to active lane
    s.vx += (LH_LANES[s.lane] - s.vx) * (1 - Math.exp(-18 * dt));

    // Read lane jump input
    let pressedLane: (0 | 1 | 2) | null = null;
    if (input.justPressed.has('KeyA') || input.justPressed.has('ArrowLeft') || input.justPressed.has('Digit1')) pressedLane = 0;
    else if (input.justPressed.has('KeyW') || input.justPressed.has('ArrowUp') || input.justPressed.has('Space') || input.justPressed.has('Digit2')) pressedLane = 1;
    else if (input.justPressed.has('KeyD') || input.justPressed.has('ArrowRight') || input.justPressed.has('Digit3')) pressedLane = 2;
    else if (input.justClicked) {
      if (input.pointerX < 215) pressedLane = 0;
      else if (input.pointerX < 345) pressedLane = 1;
      else pressedLane = 2;
    }

    // Spawn rhythmic pads flowing downstream
    const speed = 155 + Math.min(135, s.elapsed * 2.4);
    s.spawnTimer -= dt;
    if (s.spawnTimer <= 0) {
      s.spawnTimer = Math.max(0.36, 0.72 - s.elapsed * 0.005);
      const lane = Math.floor(s.rng() * 3) as 0 | 1 | 2;
      const roll = s.rng();
      const kind: LotusPad['kind'] = roll < 0.2 ? 'catfish' : roll < 0.48 ? 'blossom' : 'pad';
      s.pads.push({ id: s.nextId++, lane, y: -26, kind, hit: false });
    }

    if (pressedLane !== null) {
      s.lane = pressedLane;
      s.hopAnim = 1;
      const lx = LH_LANES[pressedLane];
      // Find closest pad in that lane near beat line
      let best: LotusPad | null = null;
      let bestErr = 54;
      for (const p of s.pads) {
        if (!p.hit && p.lane === pressedLane) {
          const err = Math.abs(p.y - LH_BEAT_Y);
          if (err < bestErr) {
            bestErr = err;
            best = p;
          }
        }
      }

      if (best) {
        best.hit = true;
        if (best.kind === 'catfish') {
          s.lives -= 1;
          s.combo = 0;
          juice.addShake(9);
          juice.addFlash('#EF4444', 0.24);
          juice.popup(lx, LH_BEAT_Y - 26, 'CÁ TRÊ CẮN! -1 HP', '#FCA5A5');
          audio.playHurt();
          if (s.lives <= 0) {
            s.over = true;
            s.overReason = `Ếch Ngọc nhảy trúng Cá Trê Đêm ở điểm ${s.score}.`;
            return;
          }
        } else {
          const isPerfect = bestErr <= 22;
          const isBlossom = best.kind === 'blossom';
          s.combo += 1;
          if (isPerfect) s.perfects += 1;
          const pts = (isBlossom ? 110 : 65) + (isPerfect ? 35 : 0) + s.combo * 10;
          s.score += pts;
          juice.ring(lx, LH_BEAT_Y, isBlossom ? '#F472B6' : '#34D399', isPerfect ? 52 : 36);
          juice.burst(lx, LH_BEAT_Y, isBlossom ? '#F9A8D4' : '#6EE7B7', 12, 160, 60);
          juice.popup(lx, LH_BEAT_Y - 28, isPerfect ? `CHUẨN NHỊP! +${pts}` : `+${pts}`, isBlossom ? '#FBCFE8' : '#A7F3D0');
          audio.playScore(pressedLane + 2);
        }
      } else {
        // Jumped into empty water — subtle rhythm splash!
        audio.playTap(250);
      }
    }

    // Advance pads and penalize missed lotus pads
    const nextPads: LotusPad[] = [];
    for (const p of s.pads) {
      p.y += speed * dt;
      if (!p.hit && p.y > LH_BEAT_Y + 48) {
        p.hit = true;
        if (p.kind !== 'catfish') {
          s.lives -= 1;
          s.combo = 0;
          juice.addShake(7);
          juice.addFlash('#EF4444', 0.18);
          juice.popup(LH_LANES[p.lane], LH_BEAT_Y + 14, 'LỠ NHỊP! -1 HP', '#FCA5A5');
          audio.playHurt();
          if (s.lives <= 0) {
            s.over = true;
            s.overReason = `Bỏ lỡ quá nhiều nhịp Lá Sen sau ${s.perfects} pha chuẩn nhịp.`;
            return;
          }
        }
      }
      if (p.y < PACK_H + 40) nextPads.push(p);
    }
    s.pads = nextPads;
  },
  render(ctx, s) {
    // Nocturnal moonlit lotus pond backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, PACK_H);
    bg.addColorStop(0, '#071717');
    bg.addColorStop(1, '#0F2E2B');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, PACK_W, PACK_H);

    drawAtmosphericMist(ctx, PACK_W, PACK_H, s.elapsed, 'rgba(94, 234, 212, 0.055)', 3);

    // 3 flowing river lane channels
    const laneKeys = ['A', 'W', 'D'];
    for (let i = 0; i < 3; i++) {
      const lx = LH_LANES[i];
      ctx.fillStyle = i === s.lane ? 'rgba(45, 212, 191, 0.09)' : 'rgba(255, 255, 255, 0.03)';
      roundRect(ctx, lx - 52, 14, 104, PACK_H - 28, 16);
      ctx.fill();

      // Beat target water ripple ring
      ctx.strokeStyle = i === s.lane ? '#F472B6' : 'rgba(148, 210, 200, 0.35)';
      ctx.lineWidth = i === s.lane ? 3 : 2;
      ctx.beginPath();
      ctx.ellipse(lx, LH_BEAT_Y, 34, 16, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = 'rgba(204, 251, 241, 0.65)';
      ctx.font = '800 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(laneKeys[i], lx, LH_BEAT_Y + 42);
    }

    // Golden beat horizon line
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(86, LH_BEAT_Y);
    ctx.lineTo(PACK_W - 86, LH_BEAT_Y);
    ctx.stroke();

    // Flowing lotus pads, pink blossoms, and night catfish
    for (const p of s.pads) {
      if (p.hit) continue;
      const lx = LH_LANES[p.lane];
      if (p.kind === 'catfish') {
        drawGlowCircle(ctx, lx, p.y, 26, 'rgba(239, 68, 68, 0.3)', 'rgba(0,0,0,0)');
        ctx.fillStyle = '#7F1D1D';
        ctx.beginPath();
        ctx.ellipse(lx, p.y, 16, 22, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#F87171';
        ctx.lineWidth = 2;
        ctx.stroke();
        // Whiskers + eyes
        ctx.fillStyle = '#FEF08A';
        ctx.fillRect(lx - 7, p.y + 4, 4, 4);
        ctx.fillRect(lx + 3, p.y + 4, 4, 4);
      } else {
        // Lush green lotus lily pad with notch
        ctx.fillStyle = '#15803D';
        ctx.beginPath();
        ctx.moveTo(lx, p.y);
        ctx.arc(lx, p.y, 24, 0.25, Math.PI * 2 - 0.25);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#4ADE80';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        if (p.kind === 'blossom') {
          drawGlowCircle(ctx, lx, p.y, 26, 'rgba(244, 114, 182, 0.42)', 'rgba(0,0,0,0)');
          for (let k = 0; k < 6; k++) {
            const a = (k * Math.PI) / 3 + s.elapsed;
            ctx.fillStyle = '#F472B6';
            ctx.beginPath();
            ctx.ellipse(lx + Math.cos(a) * 8, p.y + Math.sin(a) * 8, 7, 4, a, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = '#FEF08A';
          ctx.beginPath();
          ctx.arc(lx, p.y, 5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Animated Jade Tree-Frog with squash-and-stretch hop arc
    const hopLift = Math.sin(s.hopAnim * Math.PI) * 24;
    const fx = s.vx;
    const fy = LH_BEAT_Y - hopLift;
    drawGlowCircle(ctx, fx, fy, 26, 'rgba(52, 211, 153, 0.35)', 'rgba(0,0,0,0)');
    ctx.fillStyle = '#34D399';
    ctx.beginPath();
    ctx.ellipse(fx, fy, 15 + s.hopAnim * 3, 13 - s.hopAnim * 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ECFDF5';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Cute golden frog eyes
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(fx - 7, fy - 9, 4.5, 0, Math.PI * 2);
    ctx.arc(fx + 7, fy - 9, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(fx - 7, fy - 9, 2, 0, Math.PI * 2);
    ctx.arc(fx + 7, fy - 9, 2, 0, Math.PI * 2);
    ctx.fill();

    drawVignette(ctx, PACK_W, PACK_H, 0.3);
  },
  getHud(s) {
    return {
      score: s.score,
      combo: s.combo,
      lives: s.lives,
      maxLives: s.maxLives,
      metricLabel: 'Chuẩn nhịp',
      metricValue: `${s.perfects}`,
      dangerText: s.lives === 1 ? 'CẨN THẬN!' : undefined,
    };
  },
};

export const EXPANSION_PACK_A: Pack30GameDef<any>[] = [
  lightningHarvesterGame,
  abyssalAnglerGame,
  runeAlchemyGame,
  railBastionGame,
  lotusHopGame,
];
