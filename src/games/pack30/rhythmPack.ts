import {
  drawAtmosphericMist,
  drawBeveledTile,
  drawCornerLantern,
  drawEnergyBeam,
  drawFloatingEmbers,
  drawGlowCircle,
  drawLightningArc,
  drawPaperGrain,
  drawPineCanopy,
  drawStarfield,
  drawSunShafts,
  drawVignette,
} from '../../core/gfx';
import { PACK_H, PACK_W, type Pack30BaseState, type Pack30GameDef } from './types';

/* ============================================================================
 * #16. TRỐNG HỘI BỐN PHƯƠNG (Festival Drums)
 * ========================================================================== */
interface DrumNote {
  id: number;
  lane: number; // 0..3
  y: number;
  gold: boolean;
}

interface DrumsState extends Pack30BaseState {
  notes: DrumNote[];
  hype: number; // 0..100
  beatTimer: number;
  laneFlash: number[];
  drumRecoil: number[];
  stagePulse: number;
  nextId: number;
  hits: number;
}

const DRUM_X = [148, 224, 300, 376] as const;
const DRUM_HIT_Y = 364;
const DRUM_COLORS = ['#EF4444', '#F59E0B', '#10B981', '#38BDF8'] as const;

export const festivalDrumsGame: Pack30GameDef<DrumsState> = {
  id: 'festival-drums',
  number: 16,
  title: 'Trống Hội Bốn Phương',
  category: 'rhythm',
  categoryLabel: 'Nhịp điệu',
  difficulty: 'Thử thách',
  rule5s: 'Gõ phím 1–4 (hoặc D/F/J/K) đúng lúc nốt trống rơi trúng vạch vàng ở đáy!',
  twist: 'Gõ trượt hoặc để lỡ nốt làm tụt Nhiệt Lễ Hội — tụt về 0% đêm hội sẽ dừng ngay lập tức!',
  controlsPc: 'Phím D / F / J / K hoặc 1–4 hoặc nhấp 4 làn trống',
  controlsMobile: 'Chạm trực tiếp vào 4 nút 1–4 bên dưới',
  theme: 'dark',
  bgHex: '#180E18',
  surfaceHex: '#261526',
  borderHex: '#4F2A4F',
  accentHex: '#F59E0B',
  textHex: '#FFF7ED',
  mutedHex: '#C4A5C4',
  mobilePad: 'lanes4',
  init: (rng) => ({
    score: 0,
    combo: 0,
    lives: 3,
    maxLives: 3,
    over: false,
    overReason: '',
    rng,
    elapsed: 0,
    notes: [
      { id: 1, lane: 1, y: 120, gold: false },
      { id: 2, lane: 2, y: 40, gold: true },
    ],
    hype: 65,
    beatTimer: 0.52,
    laneFlash: [0, 0, 0, 0],
    drumRecoil: [0, 0, 0, 0],
    stagePulse: 0,
    nextId: 3,
    hits: 0,
  }),
  step: (s, dt, input, juice, audio) => {
    s.elapsed += dt;
    for (let i = 0; i < 4; i++) {
      s.laneFlash[i] = Math.max(0, s.laneFlash[i] - dt * 4.2);
      s.drumRecoil[i] = Math.max(0, s.drumRecoil[i] - dt * 6.5);
    }
    s.stagePulse = Math.max(0, s.stagePulse - dt * 3.2);

    // Beat spawner
    s.beatTimer -= dt;
    if (s.beatTimer <= 0) {
      s.beatTimer = Math.max(0.28, 0.56 - s.elapsed * 0.0045);
      s.notes.push({
        id: s.nextId++,
        lane: Math.floor(s.rng() * 4),
        y: -16,
        gold: s.rng() < 0.2,
      });
    }

    // Lane hits via keyboard or click
    const hitLanes: number[] = [];
    if (input.justPressed.has('Digit1') || input.justPressed.has('KeyD')) hitLanes.push(0);
    if (input.justPressed.has('Digit2') || input.justPressed.has('KeyF')) hitLanes.push(1);
    if (input.justPressed.has('Digit3') || input.justPressed.has('KeyJ')) hitLanes.push(2);
    if (input.justPressed.has('Digit4') || input.justPressed.has('KeyK')) hitLanes.push(3);
    if (input.justClicked) {
      let best = 0;
      let bd = 999;
      for (let i = 0; i < 4; i++) {
        const d = Math.abs(input.pointerX - DRUM_X[i]);
        if (d < bd) { bd = d; best = i; }
      }
      if (bd < 46) hitLanes.push(best);
    }

    for (const lane of hitLanes) {
      s.laneFlash[lane] = 1;
      s.drumRecoil[lane] = 1;
      const idx = s.notes.findIndex((n) => n.lane === lane && Math.abs(n.y - DRUM_HIT_Y) <= 44);
      if (idx >= 0) {
        const note = s.notes[idx];
        const perf = Math.abs(note.y - DRUM_HIT_Y) <= 18;
        s.notes.splice(idx, 1);
        s.hits += 1;
        s.combo += 1;
        s.stagePulse = perf ? 1 : 0.55;
        s.hype = Math.min(100, s.hype + (perf ? 9 : 5));
        const pts = (note.gold ? 80 : 40) * (perf ? 2 : 1) + Math.min(80, s.combo * 6);
        s.score += pts;
        const col = note.gold ? '#FDE047' : DRUM_COLORS[lane];
        juice.ring(DRUM_X[lane], DRUM_HIT_Y, col, perf ? 54 : 36);
        if (perf) {
          juice.starBurst(DRUM_X[lane], DRUM_HIT_Y, col, 12, 195);
          juice.petalBurst(DRUM_X[lane], DRUM_HIT_Y - 8, '#FDA4AF', 7, 130);
          juice.addZoom(0.015);
        } else {
          juice.sparkBurst(DRUM_X[lane], DRUM_HIT_Y, col, 8, 170, 80);
        }
        juice.popup(DRUM_X[lane], DRUM_HIT_Y - 22, perf ? `CHUẨN +${pts}` : `+${pts}`, '#FDE047');
        audio.playScore(s.combo);
      } else {
        s.combo = 0;
        s.hype -= 12;
        juice.smokePuff(DRUM_X[lane], DRUM_HIT_Y, '#94A3B8', 3, 40);
        audio.playTap(140);
      }
    }

    const speed = 220 + Math.min(165, s.elapsed * 2.5);
    s.notes = s.notes.filter((n) => {
      n.y += speed * dt;
      if (n.y > PACK_H + 10) {
        s.combo = 0;
        s.hype -= 16;
        juice.addShake(6);
        audio.playHurt();
        return false;
      }
      return true;
    });

    s.lives = s.hype > 66 ? 3 : s.hype > 33 ? 2 : s.hype > 0 ? 1 : 0;
    if (s.hype <= 0) {
      s.hype = 0;
      s.lives = 0;
      s.over = true;
      s.overReason = 'Trật quá nhiều nhịp — khán đài đã tan hội!';
    }
  },
  render: (ctx, s) => {
    // Festive plum-crimson night temple pavilion backdrop
    const bg = ctx.createRadialGradient(262, 160, 24, 262, 210, 355);
    bg.addColorStop(0, s.stagePulse > 0.2 ? '#4D193D' : '#361430');
    bg.addColorStop(0.65, '#1D0A1E');
    bg.addColorStop(1, '#0E0510');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, PACK_W, PACK_H);

    // Warm sweeping festival spotlight shafts when hype is high
    drawSunShafts(
      ctx,
      PACK_W,
      PACK_H,
      s.elapsed * 1.4,
      s.hype > 55 ? 'rgba(251, 191, 36, 0.085)' : 'rgba(244, 114, 182, 0.045)',
      3,
    );

    // Rising golden lantern embers
    drawFloatingEmbers(ctx, PACK_W, PACK_H, s.elapsed, 18, '#FBBF24', 16);

    // Overhead festive pennant garland curving cleanly across top above the drum lanes
    ctx.save();
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.45)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, 10);
    ctx.quadraticCurveTo(PACK_W * 0.46, 28, PACK_W, 10);
    ctx.stroke();
    const flagColors = ['#EF4444', '#F59E0B', '#10B981', '#38BDF8', '#F43F5E'];
    for (let f = 1; f <= 8; f++) {
      const t = f / 10.5;
      const omt = 1 - t;
      const fx = 2 * omt * t * (PACK_W * 0.46) + t * t * PACK_W;
      const fy = 10 + 2 * omt * t * 18;
      const sway = Math.sin(s.elapsed * 3.4 + f * 0.9) * 3.2;
      ctx.fillStyle = flagColors[f % flagColors.length];
      ctx.beginPath();
      ctx.moveTo(fx - 6.5, fy);
      ctx.lineTo(fx + 6.5, fy);
      ctx.lineTo(fx + sway, fy + 14);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Decorative swaying Vietnamese festival lanterns along both wings
    drawCornerLantern(ctx, 46, 92, s.elapsed, 0.2, '#DC2626');
    drawCornerLantern(ctx, 46, 212, s.elapsed, 1.8, '#EA580C');
    drawCornerLantern(ctx, 520, 96, s.elapsed, 0.9, '#DC2626');
    drawCornerLantern(ctx, 520, 218, s.elapsed, 2.5, '#EA580C');

    // 4 illuminated taiko drum lanes
    for (let i = 0; i < 4; i++) {
      const x = DRUM_X[i];
      const flash = s.laneFlash[i];
      const recoil = s.drumRecoil[i];
      const lg = ctx.createLinearGradient(x, 0, x, PACK_H);
      lg.addColorStop(0, 'rgba(255,255,255,0.015)');
      lg.addColorStop(0.75, flash > 0 ? `${DRUM_COLORS[i]}38` : 'rgba(255,255,255,0.05)');
      lg.addColorStop(1, flash > 0 ? 'rgba(253, 224, 71, 0.28)' : 'rgba(255,255,255,0.08)');
      ctx.fillStyle = lg;
      ctx.fillRect(x - 32, 0, 64, PACK_H);

      // Subtle gilded vertical lane rails
      ctx.strokeStyle = flash > 0 ? 'rgba(253, 224, 71, 0.32)' : 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x - 32, 0);
      ctx.lineTo(x - 32, PACK_H);
      ctx.moveTo(x + 32, 0);
      ctx.lineTo(x + 32, PACK_H);
      ctx.stroke();

      // Sculpted lacquered Trống Hội (Festival Drum) with hit-recoil squash & brass rivets
      if (flash > 0) {
        drawGlowCircle(
          ctx,
          x,
          DRUM_HIT_Y,
          40 * (1 + (1 - flash) * 0.25),
          'rgba(253, 224, 71, 0.48)',
          'rgba(253, 224, 71, 0)',
        );
      }
      ctx.save();
      ctx.translate(x, DRUM_HIT_Y + recoil * 3);
      const sx = 1 + recoil * 0.14;
      const sy = 1 - recoil * 0.1;
      ctx.scale(sx, sy);

      // Lacquered wood rim body shadow
      ctx.fillStyle = '#450A0A';
      ctx.beginPath();
      ctx.ellipse(0, 5, 27, 25, 0, 0, Math.PI * 2);
      ctx.fill();

      // Outer crimson-lacquer drum shell
      ctx.fillStyle = DRUM_COLORS[i];
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.fill();

      // Taut parchment drumhead
      const headG = ctx.createRadialGradient(-4, -5, 3, 0, 0, 21);
      headG.addColorStop(0, flash > 0.2 ? '#FEF08A' : '#FFFBEB');
      headG.addColorStop(0.75, '#E7D3B0');
      headG.addColorStop(1, '#B48E5B');
      ctx.fillStyle = headG;
      ctx.beginPath();
      ctx.arc(0, 0, 20.5, 0, Math.PI * 2);
      ctx.fill();

      // Traditional concentric Đông Sơn sun motif
      ctx.strokeStyle = 'rgba(146, 64, 14, 0.35)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.stroke();

      // 8 golden brass studs around the drum rim
      ctx.fillStyle = '#FEF08A';
      for (let r = 0; r < 8; r++) {
        const ra = (r * Math.PI) / 4;
        ctx.beginPath();
        ctx.arc(Math.cos(ra) * 23, Math.sin(ra) * 23, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      ctx.fillStyle = flash > 0.2 ? '#FDE047' : '#F5E6F5';
      ctx.font = '800 11.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(['D / 1', 'F / 2', 'J / 3', 'K / 4'][i], x, DRUM_HIT_Y + 42);
    }

    // Golden beat horizon line
    drawEnergyBeam(ctx, 108, DRUM_HIT_Y, 416, DRUM_HIT_Y, '#F59E0B', '#FEF9C3', 2.4);

    // Falling gleaming taiko beat medallions with motion trails
    for (const n of s.notes) {
      const nx = DRUM_X[n.lane];
      const base = n.gold ? '#FACC15' : DRUM_COLORS[n.lane];
      // Vertical comet streak above falling beat
      const trailG = ctx.createLinearGradient(nx, n.y - 34, nx, n.y);
      trailG.addColorStop(0, 'rgba(0,0,0,0)');
      trailG.addColorStop(1, base + '88');
      ctx.fillStyle = trailG;
      ctx.beginPath();
      ctx.moveTo(nx - 11, n.y);
      ctx.lineTo(nx, n.y - 34);
      ctx.lineTo(nx + 11, n.y);
      ctx.closePath();
      ctx.fill();

      // Proximity pulse ring when near hit zone
      const prox = Math.max(0, 1 - Math.abs(n.y - DRUM_HIT_Y) / 90);
      if (prox > 0.1) {
        ctx.strokeStyle = '#FEF08A';
        ctx.globalAlpha = prox * 0.65;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(nx, n.y, 19 + (1 - prox) * 10, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      drawGlowCircle(ctx, nx, n.y, 26, n.gold ? 'rgba(250,204,21,0.52)' : 'rgba(255,255,255,0.22)', 'rgba(0,0,0,0)');
      const ng = ctx.createRadialGradient(nx - 5, n.y - 5, 2, nx, n.y, 18);
      ng.addColorStop(0, '#FFFFFF');
      ng.addColorStop(0.32, base);
      ng.addColorStop(1, n.gold ? '#B45309' : '#1E1B4B');
      ctx.fillStyle = ng;
      ctx.beginPath();
      ctx.arc(nx, n.y, 17.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.2;
      ctx.stroke();

      if (n.gold) {
        ctx.save();
        ctx.translate(nx, n.y);
        ctx.rotate(s.elapsed * 3.5);
        ctx.fillStyle = '#78350F';
        ctx.font = '900 13px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('x2', 0, 4);
        ctx.restore();
      }
    }

    // Gilded crowd hype vertical gauge on right
    drawBeveledTile(ctx, 456, 54, 24, 312, 10, '#2C182C', '#180B18', '#6B3B6B');
    const fillH = Math.max(0, 300 * (s.hype / 100));
    if (fillH > 2) {
      const hg = ctx.createLinearGradient(0, 360 - fillH, 0, 360);
      hg.addColorStop(0, s.hype < 30 ? '#F87171' : '#FDE047');
      hg.addColorStop(1, s.hype < 30 ? '#B91C1C' : '#EA580C');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.roundRect(460, 360 - fillH, 16, fillH, 7);
      ctx.fill();
    }
    ctx.fillStyle = '#FDE68A';
    ctx.font = '800 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('NHIỆT', 468, 44);
    drawVignette(ctx, PACK_W, PACK_H, 0.34);
  },
  getHud: (s) => ({
    score: s.score,
    combo: s.combo,
    lives: s.lives,
    maxLives: s.maxLives,
    metricLabel: 'Nhiệt lễ hội',
    metricValue: `${Math.round(s.hype)}%`,
    dangerText: s.hype < 30 ? 'Sắp tan hội!' : undefined,
  }),
};

/* ============================================================================
 * #17. CẮT LỤA ĐÚNG NHỊP (Silk Slicer)
 * ========================================================================== */
interface SilkMark {
  id: number;
  x: number;
  kind: 'stitch' | 'pin';
  done: boolean;
}

interface SilkState extends Pack30BaseState {
  marks: SilkMark[];
  speed: number;
  spawnTimer: number;
  snipFlash: number;
  nextId: number;
  cuts: number;
}

const SHEAR_X = 164;

export const silkSlicerGame: Pack30GameDef<SilkState> = {
  id: 'silk-slicer',
  number: 17,
  title: 'Cắt Lụa Đúng Nhịp',
  category: 'rhythm',
  categoryLabel: 'Arcade tốc độ',
  difficulty: 'Thử thách',
  rule5s: 'Bấm Space / Chạm đúng lúc đường chỉ vàng trượt qua lưỡi kéo cắt lụa.',
  twist: 'Tuyệt đối né đinh ghim đỏ (cắt trúng mẻ kéo mất 1 tim) và không bỏ sót chỉ vàng!',
  controlsPc: 'Space / Enter / Click để cắt',
  controlsMobile: 'Chạm bất kỳ đâu trên màn hình để cắt đúng vạch',
  theme: 'light',
  bgHex: '#F9EFE6',
  surfaceHex: '#FFFBF7',
  borderHex: '#E5C6B3',
  accentHex: '#C2410C',
  textHex: '#2E1A12',
  mutedHex: '#7D5A4C',
  mobilePad: 'tap-only',
  actionLabel: 'Cắt Lụa',
  init: (rng) => ({
    score: 0,
    combo: 0,
    lives: 3,
    maxLives: 3,
    over: false,
    overReason: '',
    rng,
    elapsed: 0,
    marks: [{ id: 1, x: 460, kind: 'stitch', done: false }],
    speed: 190,
    spawnTimer: 1.0,
    snipFlash: 0,
    nextId: 2,
    cuts: 0,
  }),
  step: (s, dt, input, juice, audio) => {
    s.elapsed += dt;
    if (s.snipFlash > 0) s.snipFlash = Math.max(0, s.snipFlash - dt);
    s.speed = 190 + Math.min(180, s.elapsed * 3.2);

    s.spawnTimer -= dt;
    if (s.spawnTimer <= 0) {
      s.spawnTimer = Math.max(0.55, 1.15 - s.elapsed * 0.012);
      s.marks.push({
        id: s.nextId++,
        x: PACK_W + 30,
        kind: s.rng() < 0.28 ? 'pin' : 'stitch',
        done: false,
      });
    }

    if (input.justPressed.has('Space') || input.justPressed.has('Enter') || input.justClicked) {
      s.snipFlash = 0.16;
      const pinHit = s.marks.find((m) => !m.done && m.kind === 'pin' && Math.abs(m.x - SHEAR_X) <= 28);
      if (pinHit) {
        pinHit.done = true;
        s.lives -= 1;
        s.combo = 0;
        juice.addShake(11);
        juice.addFlash('#EF4444', 0.3);
        audio.playHurt();
        if (s.lives <= 0) {
          s.over = true;
          s.overReason = 'Kéo cắt lụa đã mẻ hoàn toàn vì cắt trúng ghim sắt!';
        }
      } else {
        const stitchHit = s.marks.find((m) => !m.done && m.kind === 'stitch' && Math.abs(m.x - SHEAR_X) <= 34);
        if (stitchHit) {
          stitchHit.done = true;
          const perf = Math.abs(stitchHit.x - SHEAR_X) <= 13;
          s.cuts += 1;
          s.combo += 1;
          const pts = (perf ? 90 : 45) + Math.min(70, s.combo * 8);
          s.score += pts;
          juice.burst(SHEAR_X, PACK_H / 2, '#F59E0B', 14, 150, 40);
          juice.popup(SHEAR_X, PACK_H / 2 - 48, perf ? `SẮC NGỌT +${pts}` : `+${pts}`, '#C2410C');
          if (perf) juice.addHitstop(0.032);
          audio.playScore(s.combo);
        } else {
          s.combo = 0;
          audio.playTap(180);
        }
      }
    }

    s.marks = s.marks.filter((m) => {
      if (s.over) return true;
      m.x -= s.speed * dt;
      if (m.x < SHEAR_X - 42 && !m.done && m.kind === 'stitch') {
        m.done = true;
        s.lives = Math.max(0, s.lives - 1);
        s.combo = 0;
        juice.addShake(8);
        audio.playHurt();
        if (s.lives <= 0) {
          s.over = true;
          s.overReason = 'Bỏ lỡ quá nhiều đường chỉ vàng làm hỏng cuộn lụa!';
        }
      }
      return m.x > -30;
    });
  },
  render: (ctx, s) => {
    // Warm artisan tailor workbench
    const bg = ctx.createLinearGradient(0, 0, 0, PACK_H);
    bg.addColorStop(0, '#FBF2E8');
    bg.addColorStop(1, '#EAD6C3');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, PACK_W, PACK_H);
    drawPaperGrain(ctx, PACK_W, PACK_H, false);

    // Subtle tailor measuring ruler markings along top & bottom edges
    ctx.fillStyle = 'rgba(125, 90, 76, 0.25)';
    for (let x = 20; x < PACK_W; x += 20) {
      const h = x % 60 === 0 ? 12 : 6;
      ctx.fillRect(x, 12, 1.5, h);
      ctx.fillRect(x, PACK_H - 12 - h, 1.5, h);
    }

    // Drop shadow beneath scrolling silk bolt
    ctx.fillStyle = 'rgba(60, 24, 18, 0.22)';
    ctx.fillRect(0, 150, PACK_W, 154);

    // Royal crimson silk ribbon with gradient fold sheen & gold brocade selvedge
    const sg = ctx.createLinearGradient(0, 142, 0, 298);
    sg.addColorStop(0, '#881337');
    sg.addColorStop(0.25, '#BE123C');
    sg.addColorStop(0.5, '#E11D48');
    sg.addColorStop(0.75, '#BE123C');
    sg.addColorStop(1, '#881337');
    ctx.fillStyle = sg;
    ctx.fillRect(0, 142, PACK_W, 156);

    // Scrolling woven diamond brocade shimmer
    const shift = (s.elapsed * s.speed) % 44;
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.14)';
    ctx.lineWidth = 1.2;
    for (let x = -shift; x < PACK_W + 44; x += 44) {
      ctx.beginPath();
      ctx.moveTo(x, 220);
      ctx.lineTo(x + 22, 198);
      ctx.lineTo(x + 44, 220);
      ctx.lineTo(x + 22, 242);
      ctx.closePath();
      ctx.stroke();
    }

    // Gold embroidered borders
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(0, 142, PACK_W, 5);
    ctx.fillRect(0, 293, PACK_W, 5);

    // Marks on silk (gold stitch lines & glossy sewing pins)
    for (const m of s.marks) {
      if (m.kind === 'stitch') {
        if (!m.done) {
          drawEnergyBeam(ctx, m.x, 148, m.x, 292, 'rgba(250, 204, 21, 0.4)', '#FEF08A', 2.4);
        }
        ctx.strokeStyle = m.done ? 'rgba(255,255,255,0.28)' : '#FEF08A';
        ctx.lineWidth = 4;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(m.x, 148);
        ctx.lineTo(m.x, 292);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        // Metallic sewing pin needle + glossy crimson pearl head
        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(m.x, 162);
        ctx.lineTo(m.x, 278);
        ctx.stroke();

        ctx.fillStyle = 'rgba(0,0,0,0.32)';
        ctx.beginPath();
        ctx.arc(m.x + 2, PACK_H / 2 + 3, 16, 0, Math.PI * 2);
        ctx.fill();

        const pg = ctx.createRadialGradient(m.x - 5, PACK_H / 2 - 5, 2, m.x, PACK_H / 2, 17);
        pg.addColorStop(0, '#F87171');
        pg.addColorStop(0.6, '#991B1B');
        pg.addColorStop(1, '#1F2937');
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.arc(m.x, PACK_H / 2, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FECACA';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '900 13px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('X', m.x, PACK_H / 2 + 5);
      }
    }

    // Animated metallic tailor shears at SHEAR_X
    const snap = s.snipFlash > 0 ? 1 : 0;
    const bladeSpread = snap ? 0.04 : 0.24;
    ctx.strokeStyle = snap ? '#FEF08A' : 'rgba(30, 41, 59, 0.45)';
    ctx.lineWidth = snap ? 5 : 2;
    ctx.setLineDash(snap ? [] : [5, 5]);
    ctx.beginPath();
    ctx.moveTo(SHEAR_X, 96);
    ctx.lineTo(SHEAR_X, 344);
    ctx.stroke();
    ctx.setLineDash([]);

    // Top & bottom gleaming scissor blades
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.translate(SHEAR_X, dir === -1 ? 104 : 336);
      ctx.rotate(dir * bladeSpread);
      ctx.fillStyle = '#CBD5E1';
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-6, 0);
      ctx.lineTo(6, 0);
      ctx.lineTo(2, dir * -44);
      ctx.lineTo(-4, dir * -36);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Gold pivot screw
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  },
  getHud: (s) => ({
    score: s.score,
    combo: s.combo,
    lives: s.lives,
    maxLives: s.maxLives,
    metricLabel: 'Tấm lụa cắt',
    metricValue: `${s.cuts} tấm`,
  }),
};

/* ============================================================================
 * #18. ĐUA THUYỀN RỒNG CHUYỂN LÀN (Dragon Boat)
 * ========================================================================== */
interface RiverObj {
  id: number;
  lane: number; // 0..3
  y: number;
  kind: 'log' | 'boost';
}

interface DragonBoatState extends Pack30BaseState {
  lane: number;
  boatX: number;
  boatVx: number;
  boatTilt: number;
  boostTimer: number;
  wake: Array<{ x: number; y: number }>;
  objs: RiverObj[];
  spawnTimer: number;
  invuln: number;
  distance: number;
  lastDistScore?: number;
  nextId: number;
}

const RIVER_X = [130, 216, 304, 390] as const;

export const dragonBoatGame: Pack30GameDef<DragonBoatState> = {
  id: 'dragon-boat',
  number: 18,
  title: 'Đua Thuyền Rồng Chuyển Làn',
  category: 'rhythm',
  categoryLabel: 'Arcade tốc độ',
  difficulty: 'Thử thách',
  rule5s: 'Lách thuyền rồng qua 4 làn sông né khúc gỗ trôi và lướt qua vòng tăng tốc xanh.',
  twist: 'Dòng nước siết tăng tốc liên tục — lướt xoáy xanh để bứt tốc, đụng 3 khúc gỗ nổi là chìm thuyền!',
  controlsPc: 'A/D hoặc Mũi tên Trái/Phải hoặc phím 1–4',
  controlsMobile: 'Chạm 4 làn hoặc nút Trái / Phải bên dưới',
  theme: 'dark',
  bgHex: '#0A2530',
  surfaceHex: '#103645',
  borderHex: '#235E73',
  accentHex: '#F97316',
  textHex: '#ECFEFF',
  mutedHex: '#8CC4D4',
  mobilePad: 'lanes4',
  init: (rng) => ({
    score: 0,
    combo: 0,
    lives: 3,
    maxLives: 3,
    over: false,
    overReason: '',
    rng,
    elapsed: 0,
    lane: 1,
    boatX: RIVER_X[1],
    boatVx: 0,
    boatTilt: 0,
    boostTimer: 0,
    wake: [],
    objs: [
      { id: 1, lane: 1, y: 78, kind: 'log' },
      { id: 2, lane: 2, y: 175, kind: 'boost' },
    ],
    spawnTimer: 0.7,
    invuln: 0,
    distance: 0,
    lastDistScore: 0,
    nextId: 3,
  }),
  step: (s, dt, input, juice, audio) => {
    s.elapsed += dt;
    if (s.invuln > 0) s.invuln = Math.max(0, s.invuln - dt);
    if (s.boostTimer > 0) s.boostTimer = Math.max(0, s.boostTimer - dt);

    const prevLane = s.lane;
    if (input.justPressed.has('ArrowLeft') || input.justPressed.has('KeyA')) {
      s.lane = Math.max(0, s.lane - 1);
      audio.playTap(340);
    } else if (input.justPressed.has('ArrowRight') || input.justPressed.has('KeyD')) {
      s.lane = Math.min(3, s.lane + 1);
      audio.playTap(380);
    } else if (input.justPressed.has('Digit1')) s.lane = 0;
    else if (input.justPressed.has('Digit2')) s.lane = 1;
    else if (input.justPressed.has('Digit3')) s.lane = 2;
    else if (input.justPressed.has('Digit4')) s.lane = 3;
    else if (input.justClicked) {
      let best = 0;
      let bd = 999;
      for (let i = 0; i < 4; i++) {
        const d = Math.abs(input.pointerX - RIVER_X[i]);
        if (d < bd) { bd = d; best = i; }
      }
      s.lane = best;
    }

    if (s.lane !== prevLane) {
      juice.sparkBurst(s.boatX, 366, '#BAE6FD', 7, 115, 40);
    }

    // 2nd-order damped spring steering physics (substepped for FPS invariance & stability)
    const targetX = RIVER_X[s.lane];
    const stiffness = 260;
    const damping = 18;
    const springSteps = Math.max(1, Math.ceil(dt * 120));
    const h = dt / springSteps;
    for (let i = 0; i < springSteps; i++) {
      const ax = (targetX - s.boatX) * stiffness - s.boatVx * damping;
      s.boatVx += ax * h;
      s.boatX += s.boatVx * h;
    }
    const desiredTilt = Math.max(-0.34, Math.min(0.34, s.boatVx * 0.00058));
    s.boatTilt += (desiredTilt - s.boatTilt) * (1 - Math.exp(-16 * dt));

    const baseSpeed = 235 + Math.min(240, s.elapsed * 4.5);
    const speed = baseSpeed * (s.boostTimer > 0 ? 1.38 : 1);
    s.distance += speed * dt * 0.08;
    const newDistScore = Math.floor(s.distance * 2);
    const prevDistScore = s.lastDistScore ?? 0;
    if (newDistScore > prevDistScore) {
      s.score += newDistScore - prevDistScore;
      s.lastDistScore = newDistScore;
    }

    // Update scrolling stern wake trail
    s.wake.push({ x: s.boatX, y: 386 });
    for (const pt of s.wake) pt.y += speed * dt * 0.65;
    s.wake = s.wake.filter((pt) => pt.y < PACK_H + 35);
    if (s.wake.length > 18) s.wake.shift();

    s.spawnTimer -= dt;
    if (s.spawnTimer <= 0) {
      s.spawnTimer = Math.max(0.32, 0.72 - s.elapsed * 0.009);
      const lane = Math.floor(s.rng() * 4);
      s.objs.push({
        id: s.nextId++,
        lane,
        y: -26,
        kind: s.rng() < 0.3 ? 'boost' : 'log',
      });
    }

    const boatY = 356;
    s.objs = s.objs.filter((o) => {
      if (s.over) return true;
      o.y += speed * dt;
      if (o.y > PACK_H + 30) return false;
      if (Math.abs(o.y - boatY) < 28 && Math.abs(RIVER_X[o.lane] - s.boatX) < 30) {
        if (o.kind === 'boost') {
          s.combo += 1;
          s.boostTimer = 2.1;
          const pts = 65 + s.combo * 12;
          s.score += pts;
          juice.sparkBurst(s.boatX, boatY, '#38BDF8', 16, 195, 0);
          juice.ring(s.boatX, boatY, '#7DD3FC', 46);
          juice.popup(s.boatX, boatY - 26, `XOÁY TĂNG TỐC +${pts}`, '#7DD3FC');
          audio.playScore(s.combo);
          return false;
        }
        if (s.invuln <= 0) {
          s.lives = Math.max(0, s.lives - 1);
          s.combo = 0;
          s.boostTimer = 0;
          s.invuln = 0.95;
          juice.addShake(11);
          juice.addHitstop(0.05);
          juice.addFlash('#EF4444', 0.3);
          juice.sparkBurst(s.boatX, boatY - 12, '#F59E0B', 16, 180, 90);
          audio.playHurt();
          if (s.lives <= 0) {
            s.over = true;
            s.overReason = 'Thuyền rồng đã va vỡ mũi vào khúc gỗ trôi!';
          }
          return false;
        }
      }
      return true;
    });
  },
  render: (ctx, s) => {
    const isBoost = s.boostTimer > 0;
    const flowMult = isBoost ? 1.45 : 1;

    // Deep sunlit jade-turquoise river gradient
    const rg = ctx.createLinearGradient(72, 0, PACK_W - 72, 0);
    rg.addColorStop(0, '#093444');
    rg.addColorStop(0.22, '#0E4E63');
    rg.addColorStop(0.5, isBoost ? '#156A84' : '#125B70');
    rg.addColorStop(0.78, '#0E4E63');
    rg.addColorStop(1, '#093444');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, PACK_W, PACK_H);

    // Animated rushing current streaks & speed lines during Hydro-Boost
    const flowOff = (s.elapsed * 225 * flowMult) % 70;
    ctx.strokeStyle = isBoost ? 'rgba(125, 211, 252, 0.34)' : 'rgba(186, 230, 253, 0.16)';
    ctx.lineWidth = isBoost ? 2.4 : 1.8;
    ctx.lineCap = 'round';
    for (let i = 0; i < (isBoost ? 22 : 14); i++) {
      const fx = 86 + ((i * 59) % (PACK_W - 172));
      const fy = ((i * 63 + flowOff * 3.2) % (PACK_H + 50)) - 25;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx, fy + (isBoost ? 36 : 22));
      ctx.stroke();
    }

    // Lush emerald riverbanks with mossy stone embankments
    const bankL = ctx.createLinearGradient(0, 0, 76, 0);
    bankL.addColorStop(0, '#102F1E');
    bankL.addColorStop(0.76, '#1E4F33');
    bankL.addColorStop(0.92, '#786242');
    bankL.addColorStop(1, '#D6C3A5');
    ctx.fillStyle = bankL;
    ctx.fillRect(0, 0, 76, PACK_H);

    const bankR = ctx.createLinearGradient(PACK_W - 76, 0, PACK_W, 0);
    bankR.addColorStop(0, '#D6C3A5');
    bankR.addColorStop(0.08, '#786242');
    bankR.addColorStop(0.24, '#1E4F33');
    bankR.addColorStop(1, '#102F1E');
    ctx.fillStyle = bankR;
    ctx.fillRect(PACK_W - 76, 0, 76, PACK_H);

    // Shoreline whitewater surf along banks
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.25)';
    ctx.lineWidth = 2;
    for (let y = -40 + ((s.elapsed * 180) % 48); y < PACK_H + 40; y += 48) {
      ctx.beginPath();
      ctx.moveTo(78, y);
      ctx.quadraticCurveTo(83, y + 12, 78, y + 24);
      ctx.moveTo(PACK_W - 78, y + 16);
      ctx.quadraticCurveTo(PACK_W - 83, y + 28, PACK_W - 78, y + 40);
      ctx.stroke();
    }

    // Scrolling multi-tiered pine canopies & warm festival lanterns on riverbanks
    const treeScroll = (s.elapsed * 145 * flowMult) % 96;
    let idx = 0;
    for (let y = -96 + treeScroll; y < PACK_H + 96; y += 96) {
      drawPineCanopy(ctx, 28, y, 22, s.elapsed, idx + 1);
      drawPineCanopy(ctx, PACK_W - 28, y + 48, 22, s.elapsed, idx + 7);
      if (idx % 2 === 0) {
        drawCornerLantern(ctx, 62, y + 24, s.elapsed, idx * 1.1, '#F97316');
        drawCornerLantern(ctx, PACK_W - 62, y + 72, s.elapsed, idx * 1.4 + 2, '#F59E0B');
      }
      idx++;
    }

    // Animated lane dividers
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.2)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([12, 18]);
    ctx.lineDashOffset = -s.elapsed * 185 * flowMult;
    for (let i = 0; i < 3; i++) {
      const lx = (RIVER_X[i] + RIVER_X[i + 1]) / 2;
      ctx.beginPath();
      ctx.moveTo(lx, 0);
      ctx.lineTo(lx, PACK_H);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Floating mossy timber logs & swirling cyan hydro-boost rings
    for (const o of s.objs) {
      const x = RIVER_X[o.lane];
      if (o.kind === 'log') {
        // Bow water ripple around log
        ctx.strokeStyle = 'rgba(224, 242, 254, 0.38)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, o.y + 8, 24, Math.PI * 0.1, Math.PI * 0.9);
        ctx.stroke();

        // Cylindrical wood log with end grain rings & moss
        drawBeveledTile(ctx, x - 31, o.y - 11, 62, 22, 9, '#9A5B32', '#5C341A', '#3D2110');
        ctx.fillStyle = '#D6A476';
        ctx.beginPath();
        ctx.ellipse(x + 28, o.y, 3.5, 8.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(61, 33, 16, 0.52)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(x - 18, o.y - 3);
        ctx.lineTo(x + 12, o.y - 3);
        ctx.moveTo(x - 10, o.y + 4);
        ctx.lineTo(x + 16, o.y + 4);
        ctx.stroke();
        ctx.fillStyle = '#4ADE80';
        ctx.beginPath();
        ctx.ellipse(x - 12, o.y - 7, 8, 3.2, -0.1, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Glowing cyan hydro-whirlpool boost ring
        drawGlowCircle(ctx, x, o.y, 28, 'rgba(56, 189, 248, 0.45)', 'rgba(56, 189, 248, 0)');
        ctx.strokeStyle = '#7DD3FC';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(x, o.y, 17, 0, Math.PI * 2);
        ctx.stroke();
        ctx.save();
        ctx.translate(x, o.y);
        ctx.rotate(s.elapsed * 6);
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, 10, 0, Math.PI * 1.25);
        ctx.stroke();
        ctx.strokeStyle = '#38BDF8';
        ctx.beginPath();
        ctx.arc(0, 0, 5.5, Math.PI, Math.PI * 2.15);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Dynamic curved hydrodynamic V-wake trailing behind Dragon Boat
    if (s.wake.length > 2) {
      for (let side = -1; side <= 1; side += 2) {
        ctx.beginPath();
        for (let i = 0; i < s.wake.length; i++) {
          const pt = s.wake[i];
          const age = 1 - i / s.wake.length;
          const spread = 8 + age * 26;
          const wx = pt.x + side * spread;
          if (i === 0) ctx.moveTo(wx, pt.y);
          else ctx.lineTo(wx, pt.y);
        }
        ctx.strokeStyle = isBoost ? 'rgba(125, 211, 252, 0.65)' : 'rgba(224, 242, 254, 0.42)';
        ctx.lineWidth = isBoost ? 3.2 : 2.2;
        ctx.stroke();
      }
    }

    // Ornate Carved Festival Dragon Boat rotated by spring-bank tilt
    const bx = s.boatX;
    const by = 354;
    const blink = s.invuln > 0 && Math.sin(s.elapsed * Math.PI * 5) > 0;
    const oarTempo = isBoost ? 22 : 14;
    const strokeSin = Math.sin(s.elapsed * oarTempo);
    const strokeCos = Math.cos(s.elapsed * oarTempo);

    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(s.boatTilt);

    // Hydro-Boost cyan speed aura around hull
    if (isBoost) {
      drawGlowCircle(ctx, 0, 0, 44, 'rgba(56, 189, 248, 0.34)', 'rgba(56, 189, 248, 0)');
    }

    // Animated twin pairs of bamboo oars with rhythmic whitewater splash droplets
    ctx.lineCap = 'round';
    for (const oy of [-8, 10]) {
      const tipY = oy + 7 + strokeSin * 13;
      ctx.strokeStyle = '#FDE68A';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(-11, oy);
      ctx.lineTo(-28, tipY);
      ctx.moveTo(11, oy);
      ctx.lineTo(28, tipY);
      ctx.stroke();

      // Oar blade paddles
      ctx.fillStyle = '#DC2626';
      ctx.beginPath();
      ctx.ellipse(-28, tipY, 3.6, 2.2, 0.4, 0, Math.PI * 2);
      ctx.ellipse(28, tipY, 3.6, 2.2, -0.4, 0, Math.PI * 2);
      ctx.fill();

      // White foam ripple when oars dip backward through water
      if (strokeCos > 0.2) {
        ctx.strokeStyle = `rgba(224, 242, 254, ${strokeCos * 0.55})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(-28, tipY + 2, 5.5, 0, Math.PI);
        ctx.arc(28, tipY + 2, 5.5, 0, Math.PI);
        ctx.stroke();
      }
    }

    // Hull cast shadow on river
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.beginPath();
    ctx.ellipse(3, 5, 16, 36, 0, 0, Math.PI * 2);
    ctx.fill();

    // Sculpted lacquered vermilion & gold dragon hull
    const hg = ctx.createLinearGradient(-16, -34, 16, 34);
    hg.addColorStop(0, blink ? '#FCA5A5' : '#FB923C');
    hg.addColorStop(0.5, blink ? '#EF4444' : '#EA580C');
    hg.addColorStop(1, blink ? '#B91C1C' : '#9A3412');
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.moveTo(0, -38);
    ctx.quadraticCurveTo(18, -8, 14, 18);
    ctx.lineTo(0, 36);
    ctx.lineTo(-14, 18);
    ctx.quadraticCurveTo(-18, -8, 0, -38);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Rowers' wooden bench thwarts & golden drummer crest
    ctx.fillStyle = '#7C2D12';
    ctx.fillRect(-7, -10, 14, 4);
    ctx.fillRect(-8, 4, 16, 4);
    ctx.fillRect(-6, 17, 12, 4);
    // Festival drum at front
    ctx.fillStyle = '#B91C1C';
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, -17, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Carved Golden Dragon Head Prow with horns & flowing whiskers
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.moveTo(0, -45);
    ctx.lineTo(7, -33);
    ctx.lineTo(0, -27);
    ctx.lineTo(-7, -33);
    ctx.closePath();
    ctx.fill();
    // Dragon horns & whiskers
    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-4, -36);
    ctx.lineTo(-11, -43);
    ctx.moveTo(4, -36);
    ctx.lineTo(11, -43);
    ctx.stroke();
    // Emerald dragon eyes
    ctx.fillStyle = '#10B981';
    ctx.beginPath();
    ctx.arc(-2.5, -35, 1.5, 0, Math.PI * 2);
    ctx.arc(2.5, -35, 1.5, 0, Math.PI * 2);
    ctx.fill();

    // Fluttering red-gold stern tail banner
    const flagWave = Math.sin(s.elapsed * 16) * 4;
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.moveTo(-3, 34);
    ctx.lineTo(3, 34);
    ctx.lineTo(flagWave, 49);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    drawAtmosphericMist(ctx, PACK_W, PACK_H, s.elapsed, 'rgba(186, 230, 253, 0.04)', 2);
    drawVignette(ctx, PACK_W, PACK_H, 0.28);
  },
  getHud: (s) => ({
    score: s.score,
    combo: s.combo,
    lives: s.lives,
    maxLives: s.maxLives,
    metricLabel: 'Cự ly chèo',
    metricValue: `${Math.floor(s.distance)}m${s.boostTimer > 0 ? ' · TĂNG TỐC' : ''}`,
  }),
};

/* ============================================================================
 * #19. HỨNG SAO BĂNG ĐẢO CỰC (Magnet Meteor)
 * ========================================================================== */
interface PolarStar {
  id: number;
  x: number;
  y: number;
  vy: number;
  pole: 0 | 1; // 0 blue North, 1 red South
}

interface MagnetState extends Pack30BaseState {
  mx: number;
  vx: number;
  pole: 0 | 1;
  flipAnim: number;
  catchRecoil: number;
  stars: PolarStar[];
  spawnTimer: number;
  nextId: number;
}

export const magnetMeteorGame: Pack30GameDef<MagnetState> = {
  id: 'magnet-meteor',
  number: 19,
  title: 'Hứng Sao Băng Đảo Cực',
  category: 'rhythm',
  categoryLabel: 'Arcade tốc độ',
  difficulty: 'Thử thách',
  rule5s: 'Di chuyển thanh nam châm hứng sao băng CÙNG MÀU CỰC và né hoặc đảo cực kịp thời!',
  twist: 'Hứng nhầm sao khác cực sẽ bị sốc từ trường (-1 tim), để rơi sao cùng cực cũng mất nhịp!',
  controlsPc: 'Di chuột / A-D di chuyển · Space / Click đảo cực',
  controlsMobile: 'Chạm kéo nam châm · Nút Đảo Cực',
  theme: 'dark',
  bgHex: '#0D1120',
  surfaceHex: '#171E36',
  borderHex: '#313F6B',
  accentHex: '#60A5FA',
  textHex: '#F1F5F9',
  mutedHex: '#94A3B8',
  mobilePad: 'lr-action',
  actionLabel: 'Đảo Cực',
  init: (rng) => ({
    score: 0,
    combo: 0,
    lives: 3,
    maxLives: 3,
    over: false,
    overReason: '',
    rng,
    elapsed: 0,
    mx: PACK_W / 2,
    vx: 0,
    pole: 0,
    flipAnim: 0,
    catchRecoil: 0,
    stars: [
      { id: 1, x: PACK_W / 2 - 60, y: 65, vy: 150, pole: 0 },
      { id: 2, x: PACK_W / 2 + 85, y: 15, vy: 150, pole: 1 },
    ],
    spawnTimer: 0.9,
    nextId: 3,
  }),
  step: (s, dt, input, juice, audio) => {
    s.elapsed += dt;
    s.flipAnim = Math.max(0, s.flipAnim - dt * 4.5);
    s.catchRecoil = Math.max(0, s.catchRecoil - dt * 6.5);

    if (input.justPressed.has('Space') || input.justClicked) {
      s.pole = s.pole === 0 ? 1 : 0;
      s.flipAnim = 1;
      audio.playTap(s.pole === 0 ? 500 : 320);
      const col = s.pole === 0 ? '#60A5FA' : '#FB7185';
      juice.ring(s.mx, 384, col, 48);
      juice.sparkBurst(s.mx, 380, col, 8, 175, 0);
    }

    const prevMx = s.mx;
    const kd = (input.keys.has('ArrowRight') || input.keys.has('KeyD') ? 1 : 0) -
      (input.keys.has('ArrowLeft') || input.keys.has('KeyA') ? 1 : 0);
    if (kd !== 0) s.mx += kd * 360 * dt;
    else if (input.pointerDown) s.mx += (input.pointerX - s.mx) * (1 - Math.exp(-18 * dt));
    s.mx = Math.max(48, Math.min(PACK_W - 48, s.mx));
    s.vx = (s.mx - prevMx) / Math.max(0.001, dt);

    s.spawnTimer -= dt;
    if (s.spawnTimer <= 0) {
      s.spawnTimer = Math.max(0.42, 0.96 - s.elapsed * 0.012);
      s.stars.push({
        id: s.nextId++,
        x: 54 + s.rng() * (PACK_W - 108),
        y: -14,
        vy: 155 + Math.min(185, s.elapsed * 2.8),
        pole: (s.rng() < 0.5 ? 0 : 1) as 0 | 1,
      });
    }

    s.stars = s.stars.filter((st) => {
      if (s.over) return true;
      st.y += st.vy * dt;
      if (st.y >= 364 && st.y <= 406 && Math.abs(st.x - s.mx) <= 46) {
        if (st.pole === s.pole) {
          s.combo += 1;
          s.catchRecoil = 1;
          const pts = 40 + Math.min(80, s.combo * 8);
          s.score += pts;
          const col = st.pole === 0 ? '#60A5FA' : '#FB7185';
          juice.starBurst(st.x, 376, col, 12, 195);
          juice.ring(st.x, 376, col, 42);
          juice.addZoom(0.014);
          juice.popup(st.x, 356, `+${pts}`, '#FFF');
          audio.playScore(s.combo);
        } else {
          s.lives = Math.max(0, s.lives - 1);
          s.combo = 0;
          juice.addShake(12);
          juice.addHitstop(0.045);
          juice.sparkBurst(st.x, 378, '#EF4444', 18, 260, 40);
          juice.addFlash('#EF4444', 0.32);
          audio.playHurt();
          if (s.lives <= 0) {
            s.over = true;
            s.overReason = 'Hứng sai cực 3 lần làm cháy cuộn nam châm!';
          }
        }
        return false;
      }
      if (st.y > PACK_H + 14) {
        s.combo = 0;
        return false;
      }
      return true;
    });
  },
  render: (ctx, s) => {
    const isN = s.pole === 0;
    const poleCol = isN ? '#60A5FA' : '#FB7185';

    // Deep starry cosmos with animated aurora borealis curtains
    const bg = ctx.createRadialGradient(PACK_W * 0.5, 110, 20, PACK_W * 0.5, 220, 380);
    bg.addColorStop(0, isN ? '#16274E' : '#32142B');
    bg.addColorStop(0.6, '#0C1124');
    bg.addColorStop(1, '#050712');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, PACK_W, PACK_H);
    drawStarfield(ctx, PACK_W, PACK_H, s.elapsed, 60, 19);

    // Undulating aurora light ribbon across upper night sky
    ctx.save();
    for (let band = 0; band < 2; band++) {
      const ag = ctx.createLinearGradient(0, 40 + band * 32, 0, 165 + band * 30);
      ag.addColorStop(0, 'rgba(0,0,0,0)');
      ag.addColorStop(0.5, isN ? 'rgba(56, 189, 248, 0.14)' : 'rgba(244, 63, 94, 0.13)');
      ag.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = ag;
      ctx.beginPath();
      ctx.moveTo(0, 160 + band * 24);
      for (let x = 0; x <= PACK_W; x += 28) {
        const y = 74 + band * 26 + Math.sin(x * 0.015 + s.elapsed * (0.9 + band * 0.3) + band) * 22;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(PACK_W, 180 + band * 24);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Curved planetary atmosphere horizon at bottom
    const horizG = ctx.createRadialGradient(PACK_W / 2, PACK_H + 220, 180, PACK_W / 2, PACK_H + 220, 310);
    horizG.addColorStop(0, isN ? 'rgba(59, 130, 246, 0.25)' : 'rgba(239, 68, 68, 0.25)');
    horizG.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = horizG;
    ctx.fillRect(0, PACK_H - 90, PACK_W, 90);

    // Curved dipole magnetic field flux loops radiating from the magnet
    ctx.save();
    const recoilY = s.catchRecoil * 6;
    const magnetY = 384 + recoilY;
    for (let loop = 1; loop <= 3; loop++) {
      const pulse = (s.elapsed * 1.6 + loop * 0.33) % 1;
      const rx = 38 + loop * 22 + pulse * 12;
      const ry = 22 + loop * 18 + pulse * 10;
      ctx.strokeStyle = isN
        ? `rgba(96, 165, 250, ${(1 - pulse) * 0.28})`
        : `rgba(251, 113, 133, ${(1 - pulse) * 0.28})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(s.mx, magnetY - 4, rx, ry, 0, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
    }
    ctx.restore();

    // Falling magnetic meteors with layered plasma tails & live magnetic lightning tether
    for (const st of s.stars) {
      const isNorth = st.pole === 0;
      const mCol = isNorth ? '#60A5FA' : '#FB7185';
      const dist = Math.hypot(st.x - s.mx, st.y - magnetY);

      // Live crackling magnetic attraction arc when matching meteor enters field
      if (st.pole === s.pole && dist < 135 && st.y < magnetY) {
        drawLightningArc(ctx, s.mx, magnetY - 14, st.x, st.y + 8, mCol, '#FFFFFF', 2.0, s.elapsed * 18 + st.id);
      }

      // Layered fiery plasma comet tail
      const tailLen = 54 + Math.sin(s.elapsed * 22 + st.id) * 6;
      const tailG = ctx.createLinearGradient(st.x, st.y - tailLen, st.x, st.y);
      tailG.addColorStop(0, 'rgba(0,0,0,0)');
      tailG.addColorStop(0.6, isNorth ? 'rgba(56, 189, 248, 0.35)' : 'rgba(248, 113, 113, 0.35)');
      tailG.addColorStop(1, isNorth ? 'rgba(186, 230, 253, 0.92)' : 'rgba(254, 202, 202, 0.92)');
      ctx.fillStyle = tailG;
      ctx.beginPath();
      ctx.moveTo(st.x - 11, st.y);
      ctx.lineTo(st.x + Math.sin(s.elapsed * 18 + st.id) * 3, st.y - tailLen);
      ctx.lineTo(st.x + 11, st.y);
      ctx.closePath();
      ctx.fill();

      drawGlowCircle(
        ctx,
        st.x,
        st.y,
        28,
        isNorth ? 'rgba(96, 165, 250, 0.5)' : 'rgba(248, 113, 113, 0.5)',
        'rgba(0,0,0,0)',
      );

      // Outer atmospheric shock crescent under meteor
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(st.x, st.y + 2, 16, 0.2 * Math.PI, 0.8 * Math.PI);
      ctx.stroke();

      const mg = ctx.createRadialGradient(st.x - 4, st.y - 4, 2, st.x, st.y, 13.5);
      mg.addColorStop(0, '#FFFFFF');
      mg.addColorStop(0.35, isNorth ? '#60A5FA' : '#FB7185');
      mg.addColorStop(1, isNorth ? '#1D4ED8' : '#991B1B');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.arc(st.x, st.y, 13.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(isNorth ? 'N' : 'S', st.x, st.y + 4.5);
    }

    // Sculpted metallic magnetic catcher paddle with velocity banking & polarity flip bounce
    const tilt = Math.max(-0.18, Math.min(0.18, s.vx * 0.00045));
    const flipScale = 1 + Math.sin(s.flipAnim * Math.PI) * 0.14;
    ctx.save();
    ctx.translate(s.mx, magnetY);
    ctx.rotate(tilt);
    ctx.scale(flipScale, 1 - s.catchRecoil * 0.12);

    drawGlowCircle(
      ctx,
      0,
      0,
      64,
      isN ? 'rgba(59, 130, 246, 0.42)' : 'rgba(239, 68, 68, 0.42)',
      'rgba(0,0,0,0)',
    );
    // Prong-to-prong crackling electromagnetic arc across top gap
    drawLightningArc(ctx, -37, -14, 37, -14, poleCol, '#FFFFFF', 1.8, s.elapsed * 20);

    drawBeveledTile(
      ctx,
      -44,
      -10,
      88,
      24,
      9,
      isN ? '#3B82F6' : '#EF4444',
      isN ? '#1D4ED8' : '#B91C1C',
      '#E2E8F0',
    );
    // Silver magnetic prongs on left & right shoulders with glowing tips
    drawBeveledTile(ctx, -44, -20, 14, 15, 4, '#F8FAFC', '#94A3B8', '#FFFFFF');
    drawBeveledTile(ctx, 30, -20, 14, 15, 4, '#F8FAFC', '#94A3B8', '#FFFFFF');
    drawGlowCircle(ctx, -37, -19, 10, poleCol + 'AA', 'rgba(0,0,0,0)');
    drawGlowCircle(ctx, 37, -19, 10, poleCol + 'AA', 'rgba(0,0,0,0)');

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(isN ? 'CỰC BẮC · N' : 'CỰC NAM · S', 0, 6);
    ctx.restore();

    drawVignette(ctx, PACK_W, PACK_H, 0.34);
  },
  getHud: (s) => ({
    score: s.score,
    combo: s.combo,
    lives: s.lives,
    maxLives: s.maxLives,
    metricLabel: 'Cực nam châm',
    metricValue: s.pole === 0 ? 'BẮC (Xanh)' : 'NAM (Đỏ)',
  }),
};

/* ============================================================================
 * #20. CHẠY SÂN THƯỢNG ĐỔI TRỌNG LỰC (Gravity Rooftops)
 * ========================================================================== */
interface RoofObs {
  id: number;
  x: number;
  top: boolean;
  w: number;
  h: number;
  passed?: boolean;
  kind?: 'spike' | 'orb';
  baseY?: number;
}

interface RoofGem {
  id: number;
  x: number;
  y: number;
  shield?: boolean;
}

interface GravityRunState extends Pack30BaseState {
  py: number;
  vy: number;
  gravDir: 1 | -1; // +1 floor, -1 ceiling
  canFlip: boolean;
  coyoteTimer: number;
  flipBufferTimer: number;
  shield: boolean;
  squash: number;
  trail: Array<{ x: number; y: number; alpha: number }>;
  obs: RoofObs[];
  gems: RoofGem[];
  spawnTimer: number;
  gemTimer: number;
  dist: number;
  lastDistScore: number;
  nextId: number;
}

const FLOOR_Y = 368;
const CEIL_Y = 72;

export const gravityRooftopsGame: Pack30GameDef<GravityRunState> = {
  id: 'gravity-rooftops',
  number: 20,
  title: 'Chạy Sân Thượng Đổi Trọng Lực',
  category: 'rhythm',
  categoryLabel: 'Arcade tốc độ',
  difficulty: 'Cao thủ',
  rule5s: 'Bấm Space / Chạm ĐẢO TRỌNG LỰC né gai đỏ & cầu sét bay, gom Sao Năng Lượng và Khiên Ngọc!',
  twist: 'Chỉ đổi trọng lực khi chạm mái/sàn — ăn Khiên Ngọc xanh tạo 1 lớp Linh Giáp chống vỡ nhịp!',
  controlsPc: 'Space / ArrowUp / ArrowDown / Click để đảo trọng lực',
  controlsMobile: 'Chạm bất kỳ đâu trên màn hình để đảo trọng lực',
  theme: 'dark',
  bgHex: '#131628',
  surfaceHex: '#1D223D',
  borderHex: '#374173',
  accentHex: '#F472B6',
  textHex: '#FDF2F8',
  mutedHex: '#A7B1D6',
  mobilePad: 'tap-only',
  actionLabel: 'Đảo Trọng Lực',
  init: (rng) => ({
    score: 0,
    combo: 0,
    lives: 3,
    maxLives: 3,
    over: false,
    overReason: '',
    rng,
    elapsed: 0,
    py: FLOOR_Y - 14,
    vy: 0,
    gravDir: 1,
    canFlip: true,
    coyoteTimer: 0.09,
    flipBufferTimer: 0,
    shield: false,
    squash: 0,
    trail: [],
    obs: [{ id: 1, x: 460, top: false, w: 28, h: 42, passed: false, kind: 'spike' }],
    gems: [{ id: 2, x: 350, y: FLOOR_Y - 26 }],
    spawnTimer: 1.0,
    gemTimer: 0.72,
    dist: 0,
    lastDistScore: 0,
    nextId: 3,
  }),
  step: (s, dt, input, juice, audio) => {
    s.elapsed += dt;
    const speed = 225 + Math.min(205, s.elapsed * 3.8);
    s.dist += speed * dt * 0.1;
    const distScore = Math.floor(s.dist * 2);
    if (distScore > s.lastDistScore) {
      s.score += distScore - s.lastDistScore;
      s.lastDistScore = distScore;
    }

    if (s.coyoteTimer > 0) s.coyoteTimer = Math.max(0, s.coyoteTimer - dt);
    if (s.flipBufferTimer > 0) s.flipBufferTimer = Math.max(0, s.flipBufferTimer - dt);
    if (s.squash > 0) s.squash = Math.max(0, s.squash - dt * 5.5);

    // Decay neon afterimage trail
    s.trail = s.trail
      .map((t) => ({ x: t.x - speed * dt * 0.65, y: t.y, alpha: t.alpha - dt * 3.8 }))
      .filter((t) => t.alpha > 0.04);

    const pressedFlip =
      input.justPressed.has('Space') ||
      input.justPressed.has('ArrowUp') ||
      input.justPressed.has('ArrowDown') ||
      input.justClicked;

    if (pressedFlip) {
      s.flipBufferTimer = 0.12;
    }

    if (s.flipBufferTimer > 0 && (s.canFlip || s.coyoteTimer > 0)) {
      s.gravDir = s.gravDir === 1 ? -1 : 1;
      s.canFlip = false;
      s.coyoteTimer = 0;
      s.flipBufferTimer = 0;
      s.vy = s.gravDir * 245;
      s.squash = 0.7;
      juice.sparkBurst(116, s.py, '#F472B6', 9, 175, 0);
      audio.playTap(s.gravDir === -1 ? 540 : 320);
    }

    const wasAirborne = !s.canFlip;
    s.vy += s.gravDir * 1450 * dt;
    s.py += s.vy * dt;
    if (wasAirborne) {
      s.trail.push({ x: 116, y: s.py, alpha: 0.65 });
      if (s.trail.length > 7) s.trail.shift();
    }

    if (s.py >= FLOOR_Y - 14) {
      s.py = FLOOR_Y - 14;
      s.vy = 0;
      if (s.gravDir === 1) {
        if (wasAirborne) {
          s.squash = 1;
          juice.burst(116, FLOOR_Y - 2, '#FBCFE8', 5, 85, -40);
        }
        s.canFlip = true;
        s.coyoteTimer = 0.09;
      }
    } else if (s.py <= CEIL_Y + 14) {
      s.py = CEIL_Y + 14;
      s.vy = 0;
      if (s.gravDir === -1) {
        if (wasAirborne) {
          s.squash = 1;
          juice.burst(116, CEIL_Y + 2, '#FBCFE8', 5, 85, 40);
        }
        s.canFlip = true;
        s.coyoteTimer = 0.09;
      }
    }

    s.spawnTimer -= dt;
    if (s.spawnTimer <= 0) {
      s.spawnTimer = Math.max(0.46, 1.02 - s.elapsed * 0.012);
      const isOrb = s.elapsed > 6 && s.rng() < 0.24;
      s.obs.push({
        id: s.nextId++,
        x: PACK_W + 32,
        top: s.rng() < 0.5,
        w: isOrb ? 26 : 24 + s.rng() * 18,
        h: isOrb ? 26 : 36 + s.rng() * 26,
        passed: false,
        kind: isOrb ? 'orb' : 'spike',
        baseY: (FLOOR_Y + CEIL_Y) * 0.5 + (s.rng() - 0.5) * 95,
      });
    }

    // Spawn risk-reward Neon Star Gems & rare Jade Shield Orbs
    s.gemTimer -= dt;
    if (s.gemTimer <= 0) {
      s.gemTimer = Math.max(0.55, 0.96 - s.elapsed * 0.008);
      const lanePick = s.rng();
      const gy =
        lanePick < 0.36
          ? FLOOR_Y - 26
          : lanePick < 0.72
            ? CEIL_Y + 26
            : (FLOOR_Y + CEIL_Y) * 0.5 + (s.rng() - 0.5) * 60;
      const isShield = !s.shield && s.elapsed > 8 && s.rng() < 0.11;
      s.gems.push({ id: s.nextId++, x: PACK_W + 24, y: gy, shield: isShield });
    }

    s.gems = s.gems.filter((g) => {
      g.x -= speed * dt;
      if (g.x < -20) return false;
      if (Math.hypot(116 - g.x, s.py - g.y) <= 27) {
        s.combo += 1;
        if (g.shield) {
          s.shield = true;
          s.score += 80;
          juice.ring(116, s.py, '#34D399', 46);
          juice.sparkBurst(g.x, g.y, '#6EE7B7', 16, 200, 0);
          juice.popup(g.x, g.y - 16, 'LINH GIÁP!', '#6EE7B7');
          audio.playParry();
        } else {
          const pts = 45 + Math.min(90, s.combo * 12);
          s.score += pts;
          juice.sparkBurst(g.x, g.y, '#FDE047', 12, 180, 0);
          juice.popup(g.x, g.y - 14, `+${pts}`, '#FDE047');
          audio.playScore(s.combo);
        }
        return false;
      }
      return true;
    });

    s.obs = s.obs.filter((o) => {
      if (s.over) return true;
      o.x -= speed * dt;
      if (o.x + o.w < -24) return false;

      let hit = false;
      if (o.kind === 'orb') {
        const oy = (o.baseY ?? 220) + Math.sin(s.elapsed * 4.2 + o.id) * 34;
        hit = Math.hypot(116 - (o.x + 13), s.py - oy) < 23;
      } else {
        const oy = o.top ? CEIL_Y : FLOOR_Y - o.h;
        hit = 116 + 11 > o.x && 116 - 11 < o.x + o.w && s.py + 11 > oy && s.py - 11 < oy + o.h;
      }

      if (hit) {
        if (s.shield) {
          s.shield = false;
          juice.ring(116, s.py, '#34D399', 58);
          juice.sparkBurst(116, s.py, '#6EE7B7', 18, 240, 0);
          juice.addShake(6);
          juice.popup(116, s.py - 18, 'CHẶN ĐÒN!', '#6EE7B7');
          audio.playParry();
          return false;
        }
        s.lives = Math.max(0, s.lives - 1);
        s.combo = 0;
        juice.addShake(11);
        juice.addFlash('#EF4444', 0.3);
        juice.sparkBurst(116, s.py, '#FB7185', 16, 220, 40);
        audio.playHurt();
        if (s.lives <= 0) {
          s.over = true;
          s.overReason = 'Ninja sân thượng đã va trúng 3 chướng ngại đỏ!';
        }
        return false;
      }
      if (!o.passed && o.x + o.w < 102) {
        o.passed = true;
        s.combo += 1;
        const dodgePts = 25 + Math.min(50, s.combo * 5);
        s.score += dodgePts;
        juice.burst(116, s.py, '#38BDF8', 6, 95, 0);
      }
      return true;
    });
  },
  render: (ctx, s) => {
    // Moonlit indigo night sky gradient
    const sky = ctx.createLinearGradient(0, CEIL_Y, 0, FLOOR_Y);
    sky.addColorStop(0, '#171C3C');
    sky.addColorStop(0.5, '#10142D');
    sky.addColorStop(1, '#221840');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, PACK_W, PACK_H);
    drawStarfield(ctx, PACK_W, PACK_H, s.elapsed, 48, 20);

    // Radiant full moon + drifting silver clouds
    drawGlowCircle(ctx, 456, 134, 58, 'rgba(249, 168, 212, 0.28)', 'rgba(249, 168, 212, 0)');
    ctx.fillStyle = '#FCE7F3';
    ctx.beginPath();
    ctx.arc(456, 134, 23, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(244, 114, 182, 0.14)';
    ctx.beginPath();
    ctx.arc(462, 128, 7, 0, Math.PI * 2);
    ctx.arc(447, 140, 5, 0, Math.PI * 2);
    ctx.fill();

    // Far parallax misty mountain ridge
    const mtnOff = (s.dist * 0.9) % 240;
    ctx.fillStyle = 'rgba(23, 27, 58, 0.85)';
    ctx.beginPath();
    ctx.moveTo(0, FLOOR_Y);
    for (let x = -mtnOff; x < PACK_W + 260; x += 240) {
      ctx.lineTo(x + 70, 226);
      ctx.lineTo(x + 150, 268);
      ctx.lineTo(x + 240, 214);
    }
    ctx.lineTo(PACK_W, FLOOR_Y);
    ctx.closePath();
    ctx.fill();

    // Mid-layer parallax Asian pagoda skyline with warm glowing lantern windows!
    const para = (s.dist * 2.4) % 160;
    for (let x = -para; x < PACK_W + 160; x += 160) {
      ctx.fillStyle = 'rgba(30, 36, 74, 0.88)';
      ctx.fillRect(x + 28, 276, 56, 92);
      // Two-tiered curved pagoda roofs
      ctx.beginPath();
      ctx.moveTo(x + 12, 282);
      ctx.lineTo(x + 56, 254);
      ctx.lineTo(x + 100, 282);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x + 20, 254);
      ctx.lineTo(x + 56, 234);
      ctx.lineTo(x + 92, 254);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(x + 104, 304, 42, 64);

      // Warm lit pagoda paper windows
      ctx.fillStyle = 'rgba(253, 224, 71, 0.45)';
      ctx.fillRect(x + 41, 294, 8, 12);
      ctx.fillRect(x + 61, 294, 8, 12);
      ctx.fillRect(x + 51, 318, 9, 14);
      ctx.fillRect(x + 118, 320, 12, 10);
    }

    drawAtmosphericMist(ctx, PACK_W, PACK_H, s.elapsed, 'rgba(244, 114, 182, 0.05)', 2);

    // Subtle speed streaks at high combo
    if (s.combo >= 4) {
      ctx.strokeStyle = 'rgba(249, 168, 212, 0.16)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 6; i++) {
        const sx = PACK_W - ((s.elapsed * 520 + i * 113) % (PACK_W + 120));
        const sy = CEIL_Y + 26 + ((i * 49) % (FLOOR_Y - CEIL_Y - 52));
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + 48, sy);
        ctx.stroke();
      }
    }

    // Upper & lower tiled pagoda rooftop beams
    drawBeveledTile(ctx, -4, -4, PACK_W + 8, CEIL_Y + 4, 0, '#1C2242', '#2B3360');
    drawBeveledTile(ctx, -4, FLOOR_Y, PACK_W + 8, PACK_H - FLOOR_Y + 4, 0, '#2B3360', '#161B36');

    const tileOff = (s.dist * 10) % 36;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
    ctx.lineWidth = 2;
    for (let x = -tileOff; x < PACK_W + 36; x += 36) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x - 10, CEIL_Y);
      ctx.moveTo(x, FLOOR_Y);
      ctx.lineTo(x - 10, PACK_H);
      ctx.stroke();
    }

    // Neon-pink kinetic gravity trim rails
    drawEnergyBeam(ctx, 0, CEIL_Y - 1, PACK_W, CEIL_Y - 1, '#EC4899', '#FBCFE8', 2.8);
    drawEnergyBeam(ctx, 0, FLOOR_Y + 1, PACK_W, FLOOR_Y + 1, '#EC4899', '#FBCFE8', 2.8);

    // Gleaming Neon Star Gems & Jade Shield Pickups
    for (const g of s.gems) {
      const bob = Math.sin(s.elapsed * 8 + g.id) * 3.5;
      const gy = g.y + bob;
      if (g.shield) {
        drawGlowCircle(ctx, g.x, gy, 24, 'rgba(52, 211, 153, 0.48)', 'rgba(52, 211, 153, 0)');
        ctx.strokeStyle = '#6EE7B7';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(g.x, gy, 11, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#10B981';
        ctx.beginPath();
        ctx.arc(g.x, gy, 6, 0, Math.PI * 2);
        ctx.fill();
      } else {
        drawGlowCircle(ctx, g.x, gy, 20, 'rgba(253, 224, 71, 0.45)', 'rgba(253, 224, 71, 0)');
        ctx.save();
        ctx.translate(g.x, gy);
        ctx.rotate(s.elapsed * 2.8 + g.id);
        ctx.fillStyle = '#FACC15';
        ctx.strokeStyle = '#FEF9C3';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(0, -10);
        ctx.lineTo(7, 0);
        ctx.lineTo(0, 10);
        ctx.lineTo(-7, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    // Metallic crimson spike traps & hovering Thunder Orbs
    for (const o of s.obs) {
      if (o.kind === 'orb') {
        const ox = o.x + 13;
        const oy = (o.baseY ?? 220) + Math.sin(s.elapsed * 4.2 + o.id) * 34;
        drawGlowCircle(ctx, ox, oy, 24, 'rgba(244, 63, 94, 0.44)', 'rgba(244, 63, 94, 0)');
        ctx.fillStyle = '#BE123C';
        ctx.beginPath();
        ctx.arc(ox, oy, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FDE047';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ox, oy, 14, s.elapsed * 5, s.elapsed * 5 + Math.PI * 1.2);
        ctx.stroke();
        ctx.fillStyle = '#FFE4E6';
        ctx.beginPath();
        ctx.arc(ox, oy, 4.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const oy = o.top ? CEIL_Y : FLOOR_Y - o.h;
        const spikes = Math.max(2, Math.round(o.w / 11));
        const sw = o.w / spikes;
        for (let i = 0; i < spikes; i++) {
          const sx = o.x + i * sw;
          const sg = ctx.createLinearGradient(sx, oy, sx + sw, oy + o.h);
          sg.addColorStop(0, '#FB7185');
          sg.addColorStop(1, '#991B1B');
          ctx.fillStyle = sg;
          ctx.beginPath();
          if (o.top) {
            ctx.moveTo(sx, oy);
            ctx.lineTo(sx + sw, oy);
            ctx.lineTo(sx + sw * 0.5, oy + o.h);
          } else {
            ctx.moveTo(sx, oy + o.h);
            ctx.lineTo(sx + sw, oy + o.h);
            ctx.lineTo(sx + sw * 0.5, oy);
          }
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#FECDD3';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
      }
    }

    // Neon afterimage ghost trail during gravity flips!
    for (const tr of s.trail) {
      ctx.save();
      ctx.globalAlpha = tr.alpha * 0.45;
      ctx.fillStyle = '#F472B6';
      ctx.beginPath();
      ctx.roundRect(tr.x - 10, tr.y - 12, 20, 24, 6);
      ctx.fill();
      ctx.restore();
    }

    // Agile rooftop ninja with animated running legs, squash-and-stretch, scarf & Jade Shield aura
    const nx = 116;
    const ny = s.py;
    const sxScale = 1 + s.squash * 0.22;
    const syScale = 1 - s.squash * 0.18;
    const wave = Math.sin(s.elapsed * 22) * 4.5;

    ctx.strokeStyle = '#F472B6';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(nx - 6, ny - s.gravDir * 2);
    ctx.quadraticCurveTo(nx - 24, ny - s.gravDir * 9 + wave, nx - 42, ny - s.gravDir * 4 - wave);
    ctx.stroke();

    ctx.save();
    ctx.translate(nx, ny);
    ctx.scale(sxScale, syScale);
    drawGlowCircle(ctx, 0, 0, 25, 'rgba(244, 114, 182, 0.32)', 'rgba(244, 114, 182, 0)');

    // Animated running legs when grounded
    if (s.canFlip) {
      const legStride = Math.sin(s.elapsed * 28) * 6;
      const footY = s.gravDir === 1 ? 13 : -13;
      ctx.strokeStyle = '#C7D2FE';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-4, footY * 0.4);
      ctx.lineTo(-4 + legStride, footY);
      ctx.moveTo(4, footY * 0.4);
      ctx.lineTo(4 - legStride, footY);
      ctx.stroke();
    }

    drawBeveledTile(ctx, -12, -14, 24, 28, 7, '#312E81', '#1E1B4B', '#F9A8D4');
    ctx.fillStyle = '#F472B6';
    ctx.fillRect(-11, -(s.gravDir === 1 ? 8 : -2), 22, 5);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(1, -(s.gravDir === 1 ? 2 : 4), 7, 3);
    ctx.restore();

    // Active Jade Shield bubble
    if (s.shield) {
      ctx.save();
      ctx.strokeStyle = '#6EE7B7';
      ctx.fillStyle = 'rgba(52, 211, 153, 0.14)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(nx, ny, 22 + Math.sin(s.elapsed * 7) * 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    drawVignette(ctx, PACK_W, PACK_H, 0.3);
  },
  getHud: (s) => ({
    score: s.score,
    combo: s.combo,
    lives: s.lives,
    maxLives: s.maxLives,
    metricLabel: 'Đường · Giáp',
    metricValue: `${Math.floor(s.dist)}m${s.shield ? ' · Khiên' : ''}`,
  }),
};

export const RHYTHM_PACK: Pack30GameDef[] = [
  festivalDrumsGame as unknown as Pack30GameDef,
  silkSlicerGame as unknown as Pack30GameDef,
  dragonBoatGame as unknown as Pack30GameDef,
  magnetMeteorGame as unknown as Pack30GameDef,
  gravityRooftopsGame as unknown as Pack30GameDef,
];
