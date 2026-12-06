import {
  drawBeveledTile,
  drawCornerLantern,
  drawFacetedGem,
  drawFloatingEmbers,
  drawGaugeBar,
  drawGlowCircle,
  drawMagicCircle,
  drawPaperGrain,
  drawSunShafts,
  drawVignette,
  drawWaterCaustics,
} from '../../core/gfx';
import { PACK_H, PACK_W, type Pack30BaseState, type Pack30GameDef } from './types';

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/* ============================================================================
 * #46. ẾCH NHẢY LÁ SEN (lotus-pond-dash)
 * Leap across floating lily pads catching golden dragonflies before pads sink!
 * ========================================================================== */
interface LilyPad {
  id: number;
  x: number;
  y: number;
  r: number;
  sink: number; // 0..1 (sinks when frog stands on it)
  hasFly: boolean;
}

interface LotusPondState extends Pack30BaseState {
  pads: LilyPad[];
  currentPadId: number;
  fx: number;
  fy: number;
  hopAnim: number;
  nextId: number;
  caught: number;
}

function makePad(id: number, rng: () => number, x: number, y: number, hasFly: boolean): LilyPad {
  return { id, x, y, r: 28 + rng() * 6, sink: 0, hasFly };
}

export const lotusPondDashGame: Pack30GameDef<LotusPondState> = {
  id: 'lotus-pond-dash',
  number: 46,
  title: 'Ếch Nhảy Lá Sen',
  category: 'action',
  categoryLabel: 'Hành động',
  difficulty: 'Vừa',
  rule5s: 'Nhảy qua các lá sen bắt chuồn chuồn vàng trước khi chiếc lá dưới chân bạn chìm xuống hồ!',
  twist: 'Đứng quá lâu trên một lá sen sẽ khiến lá chìm — rơi xuống nước hoặc nhảy hụt sẽ mất tim!',
  controlsPc: 'Click lá sen đích hoặc dùng WASD / Phím mũi tên nhảy sang lá gần nhất',
  controlsMobile: 'Chạm trực tiếp vào lá sen muốn nhảy tới',
  theme: 'dark',
  bgHex: '#0F4D4A',
  surfaceHex: '#15605B',
  borderHex: '#2C8A82',
  accentHex: '#A3E635',
  textHex: '#F0FDF4',
  mutedHex: '#A7DFD7',
  mobilePad: 'dpad',
  init(rng) {
    const pads: LilyPad[] = [
      makePad(1, rng, PACK_W * 0.5, PACK_H * 0.5, false),
      makePad(2, rng, 150, 140, true),
      makePad(3, rng, 410, 145, false),
      makePad(4, rng, 165, 315, false),
      makePad(5, rng, 405, 310, true),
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
      pads,
      currentPadId: 1,
      fx: pads[0].x,
      fy: pads[0].y,
      hopAnim: 0,
      nextId: 6,
      caught: 0,
    };
  },
  step(s, dt, input, juice, audio) {
    s.elapsed += dt;
    s.hopAnim = Math.max(0, s.hopAnim - dt * 4.5);

    const cur = s.pads.find((p) => p.id === s.currentPadId);
    if (cur) {
      cur.sink += dt * (0.34 + Math.min(0.42, s.elapsed * 0.008));
      const frogLerp = 1 - Math.exp(-15 * dt);
      s.fx += (cur.x - s.fx) * frogLerp;
      s.fy += (cur.y - s.fy) * frogLerp;
      if (cur.sink >= 1) {
        s.lives -= 1;
        s.combo = 0;
        juice.ring(cur.x, cur.y, '#BAE6FD', 54);
        juice.addShake(9);
        juice.popup(cur.x, cur.y - 16, 'CHÌM LÁ SEN! -1', '#FCA5A5');
        audio.playHurt();
        if (s.lives <= 0) {
          s.over = true;
          s.overReason = 'Chú ếch rơi xuống hồ sâu vì lá sen chìm hết!';
          return;
        }
        cur.sink = 0;
      }
    }

    // Recover other pads
    for (const p of s.pads) {
      if (p.id !== s.currentPadId) p.sink = Math.max(0, p.sink - dt * 0.65);
    }

    // Pick target pad via click or directional key
    let targetPad: LilyPad | null = null;
    if (input.justClicked) {
      for (const p of s.pads) {
        if (p.id !== s.currentPadId && Math.hypot(input.pointerX - p.x, input.pointerY - p.y) <= p.r + 22) {
          targetPad = p;
          break;
        }
      }
    } else {
      let dx = 0;
      let dy = 0;
      if (input.justPressed.has('ArrowLeft') || input.justPressed.has('KeyA')) dx = -1;
      if (input.justPressed.has('ArrowRight') || input.justPressed.has('KeyD')) dx = 1;
      if (input.justPressed.has('ArrowUp') || input.justPressed.has('KeyW')) dy = -1;
      if (input.justPressed.has('ArrowDown') || input.justPressed.has('KeyS')) dy = 1;
      if (dx !== 0 || dy !== 0) {
        let bestScore = -Infinity;
        for (const p of s.pads) {
          if (p.id === s.currentPadId) continue;
          const vx = p.x - s.fx;
          const vy = p.y - s.fy;
          const dist = Math.hypot(vx, vy);
          if (dist < 1) continue;
          const align = (vx / dist) * dx + (vy / dist) * dy;
          if (align > 0.25) {
            const sc = align * 200 - dist * 0.4;
            if (sc > bestScore) { bestScore = sc; targetPad = p; }
          }
        }
      }
    }

    if (targetPad) {
      // Respawn old pad elsewhere so board stays dynamic
      if (cur) {
        cur.x = clamp(90 + s.rng() * (PACK_W - 180), 80, PACK_W - 80);
        cur.y = clamp(85 + s.rng() * (PACK_H - 170), 80, PACK_H - 80);
        cur.sink = 0;
        cur.hasFly = s.rng() < 0.55;
      }
      s.currentPadId = targetPad.id;
      s.hopAnim = 1;
      juice.ring(targetPad.x, targetPad.y, '#BAE6FD', 42);
      if (targetPad.hasFly) {
        targetPad.hasFly = false;
        s.caught += 1;
        s.combo += 1;
        const pts = 75 + s.combo * 16;
        s.score += pts;
        juice.starBurst(targetPad.x, targetPad.y, '#FDE047', 12, 185);
        juice.addZoom(0.014);
        juice.popup(targetPad.x, targetPad.y - 20, `BẮT CHUỒN CHUỒN +${pts}`, '#BEF264');
        audio.playScore(s.combo);
      } else {
        s.score += 15;
        audio.playTap(460);
      }
      // Guarantee at least 2 dragonflies exist
      if (s.pads.filter((p) => p.hasFly).length < 2) {
        const candidates = s.pads.filter((p) => p.id !== s.currentPadId && !p.hasFly);
        if (candidates.length > 0) candidates[Math.floor(s.rng() * candidates.length)].hasFly = true;
      }
    }
  },
  render(ctx, s) {
    const pond = ctx.createRadialGradient(PACK_W / 2, PACK_H / 2, 24, PACK_W / 2, PACK_H / 2, 340);
    pond.addColorStop(0, '#146C65');
    pond.addColorStop(1, '#093433');
    ctx.fillStyle = pond;
    ctx.fillRect(0, 0, PACK_W, PACK_H);
    drawWaterCaustics(ctx, 0, 0, PACK_W, PACK_H, s.elapsed, 'rgba(167, 243, 208, 0.13)');

    // Lily pads
    for (const p of s.pads) {
      const scale = 1 - p.sink * 0.34;
      const isCur = p.id === s.currentPadId;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(scale, scale);
      if (isCur && p.sink > 0.55) {
        ctx.strokeStyle = `rgba(252, 165, 165, ${p.sink})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, p.r + 7, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = isCur ? '#4ADE80' : '#16A34A';
      ctx.strokeStyle = '#BBF7D0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, p.r, 0.25, Math.PI * 2 - 0.25);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      if (p.hasFly) {
        const hover = Math.sin(s.elapsed * 9 + p.id) * 4;
        drawGlowCircle(ctx, p.x, p.y - 10 + hover, 20, 'rgba(253, 224, 71, 0.4)', 'rgba(0,0,0,0)');
        // Golden dragonfly
        ctx.strokeStyle = '#E0F2FE';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(p.x - 8, p.y - 12 + hover, 7, 3, -0.3, 0, Math.PI * 2);
        ctx.ellipse(p.x + 8, p.y - 12 + hover, 7, 3, 0.3, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#FACC15';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y - 10 + hover, 3.5, 9, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Little jade tree frog with hop squash-and-stretch
    const hopScale = 1 + Math.sin(s.hopAnim * Math.PI) * 0.34;
    ctx.save();
    ctx.translate(s.fx, s.fy - Math.sin(s.hopAnim * Math.PI) * 18);
    ctx.scale(hopScale, hopScale);
    ctx.fillStyle = '#84CC16';
    ctx.strokeStyle = '#ECFCCB';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 14, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(-5, -8, 4.2, 0, Math.PI * 2);
    ctx.arc(5, -8, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#14532D';
    ctx.beginPath();
    ctx.arc(-5, -8, 2, 0, Math.PI * 2);
    ctx.arc(5, -8, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    drawVignette(ctx, PACK_W, PACK_H, 0.25);
  },
  getHud: (s) => ({
    score: s.score,
    combo: s.combo,
    lives: s.lives,
    maxLives: s.maxLives,
    metricLabel: 'Chuồn chuồn',
    metricValue: `${s.caught} con`,
  }),
};

/* ============================================================================
 * #47. ĐỒNG HỒ BÁNH RĂNG CỔ (clockwork-dial)
 * 3 concentric brass clock rings: lock each notch at 12-o'clock ruby pointer!
 * ========================================================================== */
interface ClockRing {
  angle: number;
  omega: number;
  locked: boolean;
}

interface ClockworkState extends Pack30BaseState {
  rings: ClockRing[];
  activeIdx: number;
  tension: number; // 0..100 countdown
  clocksFixed: number;
}

export function isNotchAligned(angleRad: number, toleranceRad = 0.28): boolean {
  const target = -Math.PI / 2;
  const diff = Math.atan2(Math.sin(angleRad - target), Math.cos(angleRad - target));
  return Math.abs(diff) <= toleranceRad;
}

function makeClockRings(rng: () => number, level: number): ClockRing[] {
  const spd = 1.6 + Math.min(2.2, level * 0.22);
  return [
    { angle: rng() * Math.PI * 2, omega: spd, locked: false },
    { angle: rng() * Math.PI * 2, omega: -spd * 1.25, locked: false },
    { angle: rng() * Math.PI * 2, omega: spd * 1.5, locked: false },
  ];
}

export const clockworkDialGame: Pack30GameDef<ClockworkState> = {
  id: 'clockwork-dial',
  number: 47,
  title: 'Đồng Hồ Bánh Răng Cổ',
  category: 'puzzle',
  categoryLabel: 'Giải đố',
  difficulty: 'Thử thách',
  rule5s: 'Bấm Space / Click đúng lúc rãnh vàng của vòng bánh răng đang quay đi qua kim đỏ 12 giờ!',
  twist: 'Khóa trọn cả 3 vòng đồng tâm để hoàn thiện chiếc đồng hồ — bấm trượt sẽ tuột dây cót và mất 1 tim!',
  controlsPc: 'Space / Enter / Click để chốt vòng bánh răng',
  controlsMobile: 'Chạm vào mặt đồng hồ đúng nhịp 12 giờ',
  theme: 'dark',
  bgHex: '#1C1610',
  surfaceHex: '#2B2118',
  borderHex: '#5C442E',
  accentHex: '#F59E0B',
  textHex: '#FEF3C7',
  mutedHex: '#C7AE8E',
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
      rings: makeClockRings(rng, 0),
      activeIdx: 0,
      tension: 100,
      clocksFixed: 0,
    };
  },
  step(s, dt, input, juice, audio) {
    s.elapsed += dt;
    s.tension -= dt * (6.5 + Math.min(6, s.clocksFixed * 0.8));
    if (s.tension <= 0) {
      s.tension = 0;
      s.lives = 0;
      s.over = true;
      s.overReason = 'Dây cót đồng hồ cổ đã bung hết năng lượng!';
      audio.playHurt();
      return;
    }

    for (const r of s.rings) {
      if (!r.locked) r.angle += r.omega * dt;
    }

    if (input.justPressed.has('Space') || input.justPressed.has('Enter') || input.justClicked) {
      const cur = s.rings[s.activeIdx];
      if (isNotchAligned(cur.angle, 0.34)) {
        cur.locked = true;
        cur.angle = -Math.PI / 2;
        s.combo += 1;
        s.activeIdx += 1;
        const pts = 85 + s.combo * 18;
        s.score += pts;
        juice.starBurst(PACK_W / 2, PACK_H / 2 - (132 - (s.activeIdx - 1) * 34), '#FDE047', 12, 180);
        juice.addZoom(0.014);
        audio.playScore(s.combo);

        if (s.activeIdx >= 3) {
          s.clocksFixed += 1;
          s.score += 180;
          s.tension = Math.min(100, s.tension + 48);
          juice.ring(PACK_W / 2, PACK_H / 2, '#F59E0B', 155);
          juice.popup(PACK_W / 2, 74, `HOÀN THIỆN ĐỒNG HỒ #${s.clocksFixed}! +180`, '#FEF08A');
          s.rings = makeClockRings(s.rng, s.clocksFixed);
          s.activeIdx = 0;
        } else {
          juice.popup(PACK_W / 2, 78, `CHỐT VÒNG ${s.activeIdx}/3 +${pts}`, '#FDE047');
        }
      } else {
        s.lives -= 1;
        s.combo = 0;
        juice.addShake(10);
        juice.addFlash('#EF4444', 0.25);
        juice.popup(PACK_W / 2, 82, 'TRƯỢT RÃNH! -1 TIM', '#FCA5A5');
        audio.playHurt();
        if (s.lives <= 0) {
          s.over = true;
          s.overReason = `Gãy bánh răng đồng hồ sau khi sửa được ${s.clocksFixed} cỗ máy.`;
        }
      }
    }
  },
  render(ctx, s) {
    const bg = ctx.createRadialGradient(PACK_W / 2, PACK_H / 2, 24, PACK_W / 2, PACK_H / 2, 330);
    bg.addColorStop(0, '#36271A');
    bg.addColorStop(1, '#120C08');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, PACK_W, PACK_H);

    const cx = PACK_W / 2;
    const cy = PACK_H / 2 + 12;
    drawMagicCircle(ctx, cx, cy, 164, s.elapsed * 0.25, '#D97706', 0.22);

    // 3 concentric brass clockwork rings
    const radii = [132, 98, 64];
    for (let i = 0; i < 3; i++) {
      const r = radii[i];
      const ring = s.rings[i];
      const active = i === s.activeIdx;
      ctx.strokeStyle = ring.locked ? '#34D399' : active ? '#F59E0B' : 'rgba(217, 119, 6, 0.35)';
      ctx.lineWidth = active ? 18 : 14;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();

      // Golden alignment notch on ring
      const nx = cx + Math.cos(ring.angle) * r;
      const ny = cy + Math.sin(ring.angle) * r;
      drawGlowCircle(ctx, nx, ny, 16, ring.locked ? 'rgba(52,211,153,0.6)' : 'rgba(253,224,71,0.6)', 'rgba(0,0,0,0)');
      ctx.fillStyle = ring.locked ? '#A7F3D0' : '#FEF08A';
      ctx.beginPath();
      ctx.arc(nx, ny, 7.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Top 12-o'clock ruby target alignment beam
    ctx.strokeStyle = '#EF4444';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 156);
    ctx.lineTo(cx, cy - 42);
    ctx.stroke();
    drawFacetedGem(ctx, cx, cy - 160, 10, '#EF4444', '#FECACA', '#7F1D1D');

    // Center brass hub
    ctx.fillStyle = '#D97706';
    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    drawGaugeBar(ctx, 130, 16, 300, 12, s.tension / 100, s.tension < 28 ? '#EF4444' : '#F59E0B');
    drawVignette(ctx, PACK_W, PACK_H, 0.34);
  },
  getHud: (s) => ({
    score: s.score,
    combo: s.combo,
    lives: s.lives,
    maxLives: s.maxLives,
    metricLabel: 'Đồng hồ · Cót',
    metricValue: `${s.clocksFixed} · ${Math.ceil(s.tension)}%`,
    dangerText: s.tension < 25 ? 'SẮP HẾT CÓT!' : undefined,
  }),
};

/* ============================================================================
 * #48. THÀNH CÁT CHẮN SÓNG (sand-bastion)
 * Reinforce 4 beachfront sandcastle walls against rolling ocean tides & crabs!
 * ========================================================================== */
interface TideWave {
  id: number;
  lane: number; // 0..3
  y: number;
  vy: number;
  power: number;
  pearl: boolean;
}

interface SandBastionState extends Pack30BaseState {
  walls: number[]; // 4 wall heights 0..100
  waves: TideWave[];
  spawnTimer: number;
  nextId: number;
  blocked: number;
}

const WALL_X = [104, 222, 340, 458] as const;

export const sandBastionGame: Pack30GameDef<SandBastionState> = {
  id: 'sand-bastion',
  number: 48,
  title: 'Thành Cát Chắn Sóng',
  category: 'strategy',
  categoryLabel: 'Chiến thuật',
  difficulty: 'Vừa',
  rule5s: 'Bấm phím 1–4 (hoặc Click vào 4 tháp cát) để đắp cao tường cát chặn sóng triều cường đang ập tới!',
  twist: 'Tường cát tự xói mòn theo thời gian — để sóng lớn đánh sập 3 lượt tường là lâu đài cát sẽ tan rã!',
  controlsPc: 'Phím 1–4 hoặc Click trực tiếp vào 4 tháp cát để đắp tường',
  controlsMobile: 'Chạm trực tiếp vào tháp cát đang yếu để đắp nhanh',
  theme: 'light',
  bgHex: '#F7E7C4',
  surfaceHex: '#FFF6E3',
  borderHex: '#D8B982',
  accentHex: '#0284C7',
  textHex: '#2B2113',
  mutedHex: '#735C3E',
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
      walls: [72, 72, 72, 72],
      waves: [{ id: 1, lane: 1, y: 20, vy: 82, power: 34, pearl: false }],
      spawnTimer: 1.0,
      nextId: 2,
      blocked: 0,
    };
  },
  step(s, dt, input, juice, audio) {
    s.elapsed += dt;
    // Gentle beach wind erosion
    for (let i = 0; i < 4; i++) {
      s.walls[i] = Math.max(0, s.walls[i] - dt * (5.2 + Math.min(5, s.elapsed * 0.08)));
    }

    const builds: number[] = [];
    if (input.justPressed.has('Digit1')) builds.push(0);
    if (input.justPressed.has('Digit2')) builds.push(1);
    if (input.justPressed.has('Digit3')) builds.push(2);
    if (input.justPressed.has('Digit4')) builds.push(3);
    if (input.justClicked) {
      let best = 0;
      let bd = 999;
      for (let i = 0; i < 4; i++) {
        const d = Math.abs(input.pointerX - WALL_X[i]);
        if (d < bd) { bd = d; best = i; }
      }
      builds.push(best);
    }

    for (const lane of builds) {
      s.walls[lane] = Math.min(100, s.walls[lane] + 34);
      juice.burst(WALL_X[lane], 324, '#FDE68A', 8, 120, 140);
      audio.playTap(400 + lane * 45);
    }

    s.spawnTimer -= dt;
    if (s.spawnTimer <= 0) {
      s.spawnTimer = Math.max(0.48, 1.18 - s.elapsed * 0.012);
      s.waves.push({
        id: s.nextId++,
        lane: Math.floor(s.rng() * 4),
        y: -12,
        vy: 82 + Math.min(115, s.elapsed * 2.1),
        power: 32 + Math.floor(s.rng() * 18),
        pearl: s.rng() < 0.22,
      });
    }

    s.waves = s.waves.filter((w) => {
      if (s.over) return true;
      w.y += w.vy * dt;
      if (w.y >= 306) {
        const wx = WALL_X[w.lane];
        if (s.walls[w.lane] >= w.power) {
          s.walls[w.lane] -= w.power * 0.72;
          s.blocked += 1;
          s.combo += 1;
          const pts = (w.pearl ? 120 : 55) + s.combo * 10;
          s.score += pts;
          juice.starBurst(wx, 306, w.pearl ? '#FACC15' : '#38BDF8', 11, 175);
          juice.popup(wx, 286, w.pearl ? `NGỌC TRAI +${pts}` : `CHẮN SÓNG +${pts}`, '#0369A1');
          audio.playScore(s.combo);
        } else {
          s.walls[w.lane] = 0;
          s.lives = Math.max(0, s.lives - 1);
          s.combo = 0;
          juice.addShake(11);
          juice.addFlash('#0284C7', 0.28);
          juice.popup(wx, 286, 'VỠ THÀNH CÁT! -1', '#DC2626');
          audio.playHurt();
          if (s.lives <= 0) {
            s.over = true;
            s.overReason = `Triều cường đánh sập lâu đài cát sau ${s.blocked} đợt sóng!`;
          }
        }
        return false;
      }
      return true;
    });
  },
  render(ctx, s) {
    // Ocean top half + warm golden sand bottom half
    const sea = ctx.createLinearGradient(0, 0, 0, 290);
    sea.addColorStop(0, '#0284C7');
    sea.addColorStop(0.7, '#38BDF8');
    sea.addColorStop(1, '#BAE6FD');
    ctx.fillStyle = sea;
    ctx.fillRect(0, 0, PACK_W, 292);
    drawWaterCaustics(ctx, 0, 0, PACK_W, 286, s.elapsed, 'rgba(255, 255, 255, 0.18)');

    const sand = ctx.createLinearGradient(0, 285, 0, PACK_H);
    sand.addColorStop(0, '#FDE68A');
    sand.addColorStop(1, '#D9A760');
    ctx.fillStyle = sand;
    ctx.fillRect(0, 285, PACK_W, PACK_H - 285);
    drawPaperGrain(ctx, PACK_W, PACK_H, false);

    // Incoming foam waves
    for (const w of s.waves) {
      const wx = WALL_X[w.lane];
      ctx.fillStyle = w.pearl ? '#FDE047' : '#E0F2FE';
      ctx.beginPath();
      ctx.roundRect(wx - 42, w.y - 12, 84, 20, 10);
      ctx.fill();
      ctx.strokeStyle = '#0369A1';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#0C4A6E';
      ctx.font = '800 10.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(w.pearl ? '[NGỌC] SÓNG' : `SÓNG ${w.power}`, wx, w.y + 2);
    }

    // 4 sculpted sandcastle wall bastions
    for (let i = 0; i < 4; i++) {
      const wx = WALL_X[i];
      const h = 18 + (s.walls[i] / 100) * 68;
      const topY = 382 - h;
      drawBeveledTile(ctx, wx - 42, topY, 84, h, 8, '#F5C97B', '#B8833D', '#FEF3C7');
      // Castle merlons on top
      for (let m = -34; m <= 22; m += 24) {
        ctx.fillStyle = '#E5B05A';
        ctx.fillRect(wx + m, topY - 9, 14, 10);
      }
      ctx.fillStyle = '#451A03';
      ctx.font = '900 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`[${i + 1}] ${Math.round(s.walls[i])}%`, wx, 404);
    }
    drawVignette(ctx, PACK_W, PACK_H, 0.14);
  },
  getHud: (s) => ({
    score: s.score,
    combo: s.combo,
    lives: s.lives,
    maxLives: s.maxLives,
    metricLabel: 'Đợt sóng chặn',
    metricValue: `${s.blocked} đợt`,
  }),
};

/* ============================================================================
 * #49. HỢP XƯỚNG ĐOM ĐÓM ĐÊM (firefly-choir)
 * Catch glowing fireflies drifting into 3 moonlit lotus blossoms on beat!
 * ========================================================================== */
interface FireflyNote {
  id: number;
  lane: number; // 0..2
  x: number;
  vx: number;
  golden: boolean;
}

interface FireflyChoirState extends Pack30BaseState {
  flies: FireflyNote[];
  glow: number[];
  radiance: number; // 0..100
  spawnTimer: number;
  nextId: number;
}

const CHOIR_Y = [116, 224, 332] as const;
const CHOIR_COLS = ['#4ADE80', '#FACC15', '#38BDF8'] as const;

export const fireflyChoirGame: Pack30GameDef<FireflyChoirState> = {
  id: 'firefly-choir',
  number: 49,
  title: 'Hợp Xướng Đom Đóm Đêm',
  category: 'rhythm',
  categoryLabel: 'Nhịp điệu',
  difficulty: 'Vừa',
  rule5s: 'Bấm 1–3 (hoặc A/S/D / Click bông sen) đúng lúc đom đóm bay chạm vào đài sen phát sáng bên trái!',
  twist: 'Bắt chuẩn tâm bông sen khuếch đại ánh sáng bình minh — lỡ quá nhiều đom đóm màn đêm sẽ tắt lịm!',
  controlsPc: 'Phím 1–3 hoặc A / S / D hoặc Click trực tiếp 3 bông hoa',
  controlsMobile: 'Chạm trực tiếp vào 3 bông hoa phát sáng bên trái',
  theme: 'dark',
  bgHex: '#0A191E',
  surfaceHex: '#132830',
  borderHex: '#274F5E',
  accentHex: '#4ADE80',
  textHex: '#ECFDF5',
  mutedHex: '#93C5B9',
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
      flies: [{ id: 1, lane: 1, x: 460, vx: -185, golden: false }],
      glow: [0, 0, 0],
      radiance: 68,
      spawnTimer: 0.58,
      nextId: 2,
    };
  },
  step(s, dt, input, juice, audio) {
    s.elapsed += dt;
    for (let i = 0; i < 3; i++) s.glow[i] = Math.max(0, s.glow[i] - dt * 4.5);

    s.spawnTimer -= dt;
    if (s.spawnTimer <= 0) {
      s.spawnTimer = Math.max(0.32, 0.68 - s.elapsed * 0.006);
      s.flies.push({
        id: s.nextId++,
        lane: Math.floor(s.rng() * 3),
        x: PACK_W + 18,
        vx: -(185 + Math.min(150, s.elapsed * 2.4)),
        golden: s.rng() < 0.22,
      });
    }

    const taps: number[] = [];
    if (input.justPressed.has('Digit1') || input.justPressed.has('KeyA') || input.justPressed.has('ArrowUp')) taps.push(0);
    if (input.justPressed.has('Digit2') || input.justPressed.has('KeyS') || input.justPressed.has('Space')) taps.push(1);
    if (input.justPressed.has('Digit3') || input.justPressed.has('KeyD') || input.justPressed.has('ArrowDown')) taps.push(2);
    if (input.justClicked) {
      taps.push(input.pointerY < 170 ? 0 : input.pointerY < 278 ? 1 : 2);
    }

    const hitX = 112;
    for (const lane of taps) {
      s.glow[lane] = 1;
      const idx = s.flies.findIndex((f) => f.lane === lane && Math.abs(f.x - hitX) <= 44);
      if (idx >= 0) {
        const f = s.flies[idx];
        const perf = Math.abs(f.x - hitX) <= 18;
        s.flies.splice(idx, 1);
        s.combo += 1;
        s.radiance = Math.min(100, s.radiance + (perf ? 9 : 5));
        const pts = (f.golden ? 90 : 45) * (perf ? 2 : 1) + s.combo * 8;
        s.score += pts;
        juice.starBurst(hitX, CHOIR_Y[lane], f.golden ? '#FEF08A' : CHOIR_COLS[lane], perf ? 14 : 8, 190);
        juice.petalBurst(hitX, CHOIR_Y[lane], '#F9A8D4', 6, 120);
        if (perf) juice.addZoom(0.013);
        juice.popup(hitX + 26, CHOIR_Y[lane] - 16, perf ? `HÒA ÂM +${pts}` : `+${pts}`, '#FEF08A');
        audio.playScore(s.combo);
      } else {
        s.combo = 0;
        s.radiance -= 10;
        audio.playTap(180);
      }
    }

    s.flies = s.flies.filter((f) => {
      f.x += f.vx * dt;
      if (f.x < 36) {
        s.combo = 0;
        s.radiance -= 15;
        juice.addShake(6);
        audio.playHurt();
        return false;
      }
      return true;
    });

    s.lives = s.radiance > 66 ? 3 : s.radiance > 33 ? 2 : s.radiance > 0 ? 1 : 0;
    if (s.radiance <= 0) {
      s.radiance = 0;
      s.lives = 0;
      s.over = true;
      s.overReason = 'Ánh sáng hợp xướng đom đóm đã tắt trong màn sương!';
    }
  },
  render(ctx, s) {
    const bg = ctx.createRadialGradient(112, PACK_H / 2, 20, PACK_W / 2, PACK_H / 2, 360);
    bg.addColorStop(0, '#133A3E');
    bg.addColorStop(1, '#061116');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, PACK_W, PACK_H);
    drawFloatingEmbers(ctx, PACK_W, PACK_H, s.elapsed, 18, '#BEF264', 49);

    const hitX = 112;
    for (let i = 0; i < 3; i++) {
      const y = CHOIR_Y[i];
      // Curved glowing musical staff line
      ctx.strokeStyle = 'rgba(167, 243, 208, 0.16)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(hitX, y);
      ctx.lineTo(PACK_W - 18, y);
      ctx.stroke();

      // Moonlit lotus blossom catcher
      const g = s.glow[i];
      drawGlowCircle(ctx, hitX, y, 34 + g * 16, CHOIR_COLS[i] + '55', 'rgba(0,0,0,0)');
      ctx.fillStyle = '#132830';
      ctx.strokeStyle = g > 0.1 ? '#FEF08A' : CHOIR_COLS[i];
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(hitX, y, 22 + g * 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ECFDF5';
      ctx.font = '900 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(['A / 1', 'S / 2', 'D / 3'][i], hitX, y + 4.5);
    }

    // Glowing drifting fireflies
    for (const f of s.flies) {
      const y = CHOIR_Y[f.lane] + Math.sin(s.elapsed * 9 + f.id) * 6;
      const col = f.golden ? '#FACC15' : CHOIR_COLS[f.lane];
      drawGlowCircle(ctx, f.x, y, 22, col + '77', 'rgba(0,0,0,0)');
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(f.x, y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }

    drawGaugeBar(ctx, 130, 18, 300, 12, s.radiance / 100, s.radiance < 28 ? '#F43F5E' : '#4ADE80');
    drawVignette(ctx, PACK_W, PACK_H, 0.3);
  },
  getHud: (s) => ({
    score: s.score,
    combo: s.combo,
    lives: s.lives,
    maxLives: s.maxLives,
    metricLabel: 'Ánh sáng đêm',
    metricValue: `${Math.round(s.radiance)}%`,
  }),
};

/* ============================================================================
 * #50. HẦM NGỤC XÚC XẮC MA THUẬT (dungeon-dice)
 * Fast tactical dice combat roguelike: assign rolled arcane dice before monster strikes!
 * ========================================================================== */
interface DungeonDiceState extends Pack30BaseState {
  hp: number;
  maxHp: number;
  shield: number;
  dice: number;
  floor: number;
  enemyHp: number;
  enemyMaxHp: number;
  enemyAtk: number;
  enemyTimer: number;
  enemyMaxTimer: number;
  rollCooldown: number;
  enemyStrikes: number;
}

export const dungeonDiceGame: Pack30GameDef<DungeonDiceState> = {
  id: 'dungeon-dice',
  number: 50,
  title: 'Hầm Ngục Xúc Xắc Ma Thuật',
  category: 'roguelike',
  categoryLabel: 'Roguelike',
  difficulty: 'Thử thách',
  rule5s: 'Phân bổ viên xúc xắc phép đang hiện vào [1] Tấn công, [2] Tạo khiên, hoặc [3] Hồi máu trước khi quái vung đòn!',
  twist: 'Ra mặt 6 sẽ kích hoạt Chí Mạng ×2 sát thương/khiên — phản ứng chậm để thanh công kích quái đầy sẽ ăn đòn đau!',
  controlsPc: '[1] Đánh · [2] Khiên · [3] Hồi máu (hoặc Click 3 nút hành động)',
  controlsMobile: 'Chạm trực tiếp vào 3 khung hành động phía dưới',
  theme: 'dark',
  bgHex: '#13111C',
  surfaceHex: '#1E1A2E',
  borderHex: '#3F3561',
  accentHex: '#A855F7',
  textHex: '#F5F3FF',
  mutedHex: '#B6A8D9',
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
      hp: 24,
      maxHp: 24,
      shield: 4,
      dice: 1 + Math.floor(rng() * 6),
      floor: 1,
      enemyHp: 14,
      enemyMaxHp: 14,
      enemyAtk: 6,
      enemyTimer: 2.6,
      enemyMaxTimer: 2.6,
      rollCooldown: 0,
      enemyStrikes: 0,
    };
  },
  step(s, dt, input, juice, audio) {
    s.elapsed += dt;
    s.rollCooldown = Math.max(0, s.rollCooldown - dt);
    s.enemyTimer -= dt;
    if (s.enemyTimer <= 0) {
      s.enemyTimer = s.enemyMaxTimer;
      s.enemyStrikes += 1;
      if (s.enemyStrikes % 2 === 0) s.enemyAtk += 1;
      const blocked = Math.min(s.shield, s.enemyAtk);
      s.shield -= blocked;
      const dmg = s.enemyAtk - blocked;
      if (dmg > 0) {
        s.hp = Math.max(0, s.hp - dmg);
        s.combo = 0;
        juice.addShake(11);
        juice.addFlash('#EF4444', 0.28);
        juice.popup(160, 170, `-${dmg} HP`, '#FCA5A5');
        audio.playHurt();
      } else {
        juice.ring(160, 190, '#38BDF8', 48);
        juice.popup(160, 170, 'CHẶN TRỌN!', '#7DD3FC');
        audio.playParry();
      }
      if (s.hp <= 0) {
        s.lives = 0;
        s.over = true;
        s.overReason = `Gục ngã trước Quái Tầng ${s.floor} trong Hầm Ngục Xúc Xắc!`;
        return;
      }
    }

    let action = 0; // 1 atk, 2 shield, 3 heal
    if (input.justPressed.has('Digit1') || input.justPressed.has('ArrowLeft')) action = 1;
    else if (input.justPressed.has('Digit2') || input.justPressed.has('Space')) action = 2;
    else if (input.justPressed.has('Digit3') || input.justPressed.has('ArrowRight')) action = 3;
    else if (input.justClicked && input.pointerY > 290) {
      action = input.pointerX < PACK_W / 3 ? 1 : input.pointerX < (PACK_W * 2) / 3 ? 2 : 3;
    }

    if (action > 0 && s.rollCooldown <= 0) {
      s.rollCooldown = 0.72;
      const crit = s.dice === 6 ? 2 : 1;
      const val = s.dice * crit;
      if (action === 1) {
        s.enemyHp -= val;
        s.combo += 1;
        s.score += val * 14;
        juice.starBurst(400, 165, crit > 1 ? '#FACC15' : '#F43F5E', crit > 1 ? 15 : 9, 195);
        juice.addZoom(crit > 1 ? 0.02 : 0.01);
        juice.popup(400, 130, crit > 1 ? `CHÍ MẠNG -${val}!` : `-${val} ST`, '#FDE047');
        audio.playScore(s.combo);
        if (s.enemyHp <= 0) {
          s.floor += 1;
          s.score += 180 + s.floor * 30;
          s.enemyMaxHp = 12 + s.floor * 5;
          s.enemyHp = s.enemyMaxHp;
          s.enemyAtk = 5 + Math.floor(s.floor * 1.6);
          s.enemyMaxTimer = Math.max(1.6, 2.6 - s.floor * 0.12);
          s.enemyTimer = s.enemyMaxTimer;
          s.enemyStrikes = 0;
          juice.ring(400, 165, '#A855F7', 95);
          juice.popup(PACK_W / 2, 74, `DIỆT QUÁI! TẦNG ${s.floor}`, '#C084FC');
        }
      } else if (action === 2) {
        s.shield = Math.min(14, s.shield + val);
        s.score += 20;
        juice.ring(160, 190, '#38BDF8', 48);
        juice.popup(160, 145, `+${val} KHIÊN`, '#7DD3FC');
        audio.playParry();
      } else {
        const heal = Math.ceil(val * 0.6);
        s.hp = Math.min(s.maxHp, s.hp + heal);
        s.score += 15;
        juice.starBurst(160, 190, '#34D399', 8, 150);
        juice.popup(160, 145, `+${heal} HP`, '#6EE7B7');
        audio.playTap(540);
      }
      s.dice = 1 + Math.floor(s.rng() * 6);
    }
    s.lives = Math.max(1, Math.ceil((s.hp / s.maxHp) * 3));
  },
  render(ctx, s) {
    const bg = ctx.createRadialGradient(PACK_W / 2, 160, 20, PACK_W / 2, 200, 350);
    bg.addColorStop(0, '#271E45');
    bg.addColorStop(1, '#0C0A14');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, PACK_W, PACK_H);
    drawCornerLantern(ctx, 32, 60, s.elapsed, 0.2, '#A855F7');
    drawCornerLantern(ctx, PACK_W - 32, 60, s.elapsed, 1.6, '#A855F7');

    // Hero side (left)
    drawBeveledTile(ctx, 84, 118, 152, 128, 14, '#1E293B', '#0F172A', '#38BDF8');
    ctx.fillStyle = '#38BDF8';
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('HIỆP SĨ XÚC XẮC', 160, 142);
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '900 18px system-ui, sans-serif';
    ctx.fillText(`HP ${s.hp}/${s.maxHp}`, 160, 174);
    ctx.fillStyle = '#7DD3FC';
    ctx.font = '800 14px system-ui, sans-serif';
    ctx.fillText(`KHIÊN: ${s.shield}`, 160, 202);
    drawGaugeBar(ctx, 102, 218, 116, 10, s.hp / s.maxHp, '#22C55E');

    // Enemy side (right)
    const shakeX = s.enemyTimer < 0.7 ? Math.sin(s.elapsed * 42) * 3 : 0;
    drawBeveledTile(ctx, 324 + shakeX, 118, 152, 128, 14, '#3F1426', '#1E0812', '#FB7185');
    ctx.fillStyle = '#FDA4AF';
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.fillText(`QUÁI TẦNG ${s.floor} (Sức ${s.enemyAtk})`, 400 + shakeX, 142);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 18px system-ui, sans-serif';
    ctx.fillText(`HP ${Math.max(0, s.enemyHp)}/${s.enemyMaxHp}`, 400 + shakeX, 174);
    drawGaugeBar(ctx, 342 + shakeX, 194, 116, 10, Math.max(0, s.enemyHp) / s.enemyMaxHp, '#EF4444');
    drawGaugeBar(ctx, 342 + shakeX, 218, 116, 8, 1 - s.enemyTimer / s.enemyMaxTimer, '#F59E0B');

    // Floating center arcane die
    const dieY = 176 + Math.sin(s.elapsed * 4.5) * 4;
    drawGlowCircle(ctx, PACK_W / 2, dieY, 34, s.dice === 6 ? 'rgba(250,204,21,0.5)' : 'rgba(168,85,247,0.45)', 'rgba(0,0,0,0)');
    drawBeveledTile(ctx, PACK_W / 2 - 26, dieY - 26, 52, 52, 11, s.dice === 6 ? '#F59E0B' : '#7C3AED', s.dice === 6 ? '#B45309' : '#4C1D95', '#FEF08A');
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 26px system-ui, sans-serif';
    ctx.fillText(`${s.dice}`, PACK_W / 2, dieY + 9);

    // 3 action buttons
    const btns = [
      { x: 34, label: '[1] Tấn Công', sub: `Gây ${s.dice * (s.dice === 6 ? 2 : 1)} ST`, top: '#E11D48', bot: '#9F1239', rim: '#FDA4AF' },
      { x: 204, label: '[2] Tạo Khiên', sub: `+${s.dice * (s.dice === 6 ? 2 : 1)} Khiên`, top: '#0284C7', bot: '#075985', rim: '#BAE6FD' },
      { x: 374, label: '[3] Hồi Máu', sub: `+${Math.ceil(s.dice * (s.dice === 6 ? 2 : 1) * 0.6)} HP`, top: '#059669', bot: '#065F46', rim: '#A7F3D0' },
    ];
    for (const b of btns) {
      drawBeveledTile(ctx, b.x, 304, 152, 86, 14, b.top, b.bot, b.rim);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 14px system-ui, sans-serif';
      ctx.fillText(b.label, b.x + 76, 340);
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.fillText(b.sub, b.x + 76, 366);
    }
    drawVignette(ctx, PACK_W, PACK_H, 0.34);
  },
  getHud: (s) => ({
    score: s.score,
    combo: s.combo,
    lives: s.lives,
    maxLives: s.maxLives,
    metricLabel: 'Tầng · Máu',
    metricValue: `T${s.floor} · ${s.hp} HP`,
    dangerText: s.hp <= 7 ? 'NGUY HIỂM!' : undefined,
  }),
};

export const EXPANSION_PACK_D: Pack30GameDef<any>[] = [
  lotusPondDashGame,
  clockworkDialGame,
  sandBastionGame,
  fireflyChoirGame,
  dungeonDiceGame,
];
