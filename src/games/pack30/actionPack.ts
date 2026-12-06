import {
  drawAtmosphericMist,
  drawCornerLantern,
  drawEnergyBeam,
  drawFacetedGem,
  drawFlame,
  drawFloatingEmbers,
  drawGaugeBar,
  drawGlowCircle,
  drawLightningArc,
  drawMagicCircle,
  drawStarfield,
  drawVignette,
} from '../../core/gfx';
import { PACK_H, PACK_W, type Pack30BaseState, type Pack30GameDef } from './types';

/* ============================================================================
 * #1. NHỊP KIẾM PHẢN ĐÒN (Parry Blade)
 * ========================================================================== */
interface Dart {
  id: number;
  dir: 0 | 1 | 2 | 3; // 0:Up, 1:Right, 2:Down, 3:Left
  dist: number;
  speed: number;
  gold: boolean;
  kind: 'kunai' | 'gold' | 'shuriken';
  hitsLeft: number;
  reflected: boolean;
  spin: number;
}

interface ParryState extends Pack30BaseState {
  darts: Dart[];
  spawnTimer: number;
  nextId: number;
  facing: 0 | 1 | 2 | 3;
  slashTimer: number;
  recoilTimer: number;
  bufferDir: (0 | 1 | 2 | 3) | null;
  bufferTimer: number;
  deflected: number;
  focus: number; // 0..100 for Moonlight Iaido Burst ([Space])
  iaidoTimer: number;
}

const DIR_VECS = [
  { dx: 0, dy: -1 },
  { dx: 1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: -1, dy: 0 },
] as const;

export const parryBladeGame: Pack30GameDef<ParryState> = {
  id: 'parry-blade',
  number: 1,
  title: 'Nhịp Kiếm Phản Đòn',
  category: 'action',
  categoryLabel: 'Hành động',
  difficulty: 'Thử thách',
  rule5s: 'Phi tiêu lao tới từ 4 hướng — nhấn đúng hướng khi tiêu vào vòng sáng; đầy Kiếm Khí bấm Space tung Nhất Kiếm Trảm!',
  twist: 'Thiên Luân Shuriken tím cần đỡ 2 nhịp liên tiếp; chém hụt bị khựng kiếm 0.28s dễ ăn đòn!',
  controlsPc: 'WASD / Mũi tên phản đòn · Space tung Nhất Kiếm Trảm',
  controlsMobile: 'Chạm 4 nút hướng hoặc chạm thẳng phía phi tiêu',
  theme: 'dark',
  bgHex: '#130D14',
  surfaceHex: '#211623',
  borderHex: '#462C4A',
  accentHex: '#F45D48',
  textHex: '#FDF4F0',
  mutedHex: '#BCA5BE',
  mobilePad: 'dpad',
  init: (rng) => ({
    score: 0,
    combo: 0,
    lives: 3,
    maxLives: 3,
    over: false,
    overReason: '',
    rng,
    elapsed: 0,
    darts: [{ id: 1, dir: 1, dist: 245, speed: 112, gold: false, kind: 'kunai', hitsLeft: 1, reflected: false, spin: 0 }],
    spawnTimer: 1.15,
    nextId: 2,
    facing: 1,
    slashTimer: 0,
    recoilTimer: 0,
    bufferDir: null,
    bufferTimer: 0,
    deflected: 0,
    focus: 0,
    iaidoTimer: 0,
  }),
  step: (s, dt, input, juice, audio) => {
    s.elapsed += dt;
    if (s.slashTimer > 0) s.slashTimer = Math.max(0, s.slashTimer - dt);
    if (s.recoilTimer > 0) s.recoilTimer = Math.max(0, s.recoilTimer - dt);
    if (s.iaidoTimer > 0) s.iaidoTimer = Math.max(0, s.iaidoTimer - dt);
    if (s.bufferTimer > 0) {
      s.bufferTimer = Math.max(0, s.bufferTimer - dt);
      if (s.bufferTimer <= 0) s.bufferDir = null;
    }

    const cx = PACK_W / 2;
    const cy = PACK_H / 2;

    // Ultimate Skill: Moonlight Iaido Burst ([Space] when Focus == 100%)
    if (input.justPressed.has('Space') && s.focus >= 100) {
      s.focus = 0;
      s.iaidoTimer = 0.42;
      s.recoilTimer = 0;
      let cleared = 0;
      for (const d of s.darts) {
        if (!d.reflected) {
          d.reflected = true;
          d.hitsLeft = 0;
          d.speed = 520;
          cleared += 1;
          s.deflected += 1;
          s.combo += 1;
        }
      }
      const bonus = 140 + cleared * 75;
      s.score += bonus;
      juice.ring(cx, cy, '#38BDF8', 190);
      juice.sparkBurst(cx, cy, '#FDE047', 24, 300, 40);
      juice.addFlash('#38BDF8', 0.24);
      juice.addHitstop(0.06);
      juice.addShake(9);
      juice.popup(cx, cy - 34, `NHẤT KIẾM TRẢM! +${bonus}`, '#7DD3FC');
      audio.playFanfare();
    }

    let reqDir: (0 | 1 | 2 | 3) | null = null;
    if (input.justPressed.has('ArrowUp') || input.justPressed.has('KeyW')) reqDir = 0;
    else if (input.justPressed.has('ArrowRight') || input.justPressed.has('KeyD')) reqDir = 1;
    else if (input.justPressed.has('ArrowDown') || input.justPressed.has('KeyS')) reqDir = 2;
    else if (input.justPressed.has('ArrowLeft') || input.justPressed.has('KeyA')) reqDir = 3;
    else if (input.justClicked) {
      const dx = input.pointerX - cx;
      const dy = input.pointerY - cy;
      if (Math.abs(dx) > Math.abs(dy)) reqDir = dx > 0 ? 1 : 3;
      else reqDir = dy > 0 ? 2 : 0;
    }

    if (reqDir !== null && s.recoilTimer > 0) {
      s.bufferDir = reqDir;
      s.bufferTimer = 0.1;
    }

    const activeDir = s.recoilTimer <= 0 ? (reqDir ?? s.bufferDir) : null;
    if (activeDir !== null) {
      s.bufferDir = null;
      s.bufferTimer = 0;
      s.facing = activeDir;
      s.slashTimer = 0.18;
      let hitTarget: Dart | null = null;
      for (const d of s.darts) {
        if (!d.reflected && d.dir === activeDir && d.dist >= 22 && d.dist <= 94) {
          if (!hitTarget || d.dist < hitTarget.dist) hitTarget = d;
        }
      }
      if (hitTarget) {
        const perfect = hitTarget.dist <= 58;
        const v = DIR_VECS[activeDir];
        const px = cx + v.dx * hitTarget.dist;
        const py = cy + v.dy * hitTarget.dist;

        if (hitTarget.kind === 'shuriken' && hitTarget.hitsLeft > 1) {
          // Dramatic 2-hit clash: knocks shuriken back briefly before a faster counter-rush!
          hitTarget.hitsLeft -= 1;
          hitTarget.dist = 158;
          hitTarget.speed = 215 + Math.min(85, s.elapsed * 1.5);
          s.combo += 1;
          s.focus = Math.min(100, s.focus + 18);
          const pts = 70 + Math.min(60, s.combo * 8);
          s.score += pts;
          juice.sparkBurst(px, py, '#C084FC', 18, 280, 60);
          juice.ring(px, py, '#E879F9', 50);
          juice.popup(px, py - 14, `DỘI NHỊP 1! +${pts}`, '#F0ABFC');
          juice.addHitstop(0.035);
          juice.addShake(5);
          audio.playParry();
        } else {
          hitTarget.reflected = true;
          hitTarget.speed = 480;
          s.combo += 1;
          s.deflected += 1;
          const isShurikenFinisher = hitTarget.kind === 'shuriken';
          s.focus = Math.min(100, s.focus + (isShurikenFinisher ? 30 : perfect ? 24 : 14));
          const basePts = isShurikenFinisher ? 130 : hitTarget.gold ? 90 : 45;
          const pts = basePts * (perfect ? 2 : 1) + Math.min(90, s.combo * 10);
          s.score += pts;
          juice.sparkBurst(px, py, perfect ? '#FDE047' : isShurikenFinisher ? '#E879F9' : '#FF785A', perfect ? 20 : 12, 260, 70);
          juice.ring(px, py, perfect ? '#FFD166' : '#FFFFFF', perfect ? 52 : 42);
          juice.popup(
            px,
            py - 12,
            isShurikenFinisher ? `PHÁ LUÂN +${pts}` : perfect ? `HOÀN HẢO +${pts}` : `+${pts}`,
            isShurikenFinisher ? '#F0ABFC' : perfect ? '#FFD166' : '#FFFFFF',
          );
          if (perfect || isShurikenFinisher) {
            juice.addHitstop(0.044);
            juice.addShake(6);
          }
          audio.playParry();
        }
      } else {
        s.recoilTimer = 0.28;
        s.combo = 0;
        audio.playTap(160);
      }
    }

    s.spawnTimer -= dt;
    if (s.spawnTimer <= 0) {
      const pace = Math.max(0.42, 1.15 - s.elapsed * 0.013);
      s.spawnTimer = pace;
      const dir = Math.floor(s.rng() * 4) as 0 | 1 | 2 | 3;
      const roll = s.rng();
      const isShuriken = s.deflected >= 5 && roll < 0.16;
      const gold = !isShuriken && roll < 0.36;
      s.darts.push({
        id: s.nextId++,
        dir,
        dist: 248,
        speed: (isShuriken ? 124 : gold ? 174 : 130) + Math.min(125, s.elapsed * 2.3),
        gold,
        kind: isShuriken ? 'shuriken' : gold ? 'gold' : 'kunai',
        hitsLeft: isShuriken ? 2 : 1,
        reflected: false,
        spin: 0,
      });
    }

    const next: Dart[] = [];
    for (const d of s.darts) {
      d.spin += dt * (d.kind === 'shuriken' ? 14 : 0);
      if (d.reflected) {
        d.dist += d.speed * dt;
        if (d.dist < 285) next.push(d);
      } else {
        d.dist -= d.speed * dt;
        if (!s.over && d.dist <= 22) {
          s.lives = Math.max(0, s.lives - 1);
          s.combo = 0;
          juice.addShake(11);
          juice.addFlash('#F45D48', 0.32);
          juice.sparkBurst(cx, cy, '#F45D48', 18, 220, 90);
          audio.playHurt();
          if (s.lives <= 0) {
            s.over = true;
            s.overReason = 'Kiếm sĩ đã trúng đủ 3 đòn phi tiêu!';
          }
          continue;
        }
        next.push(d);
      }
    }
    s.darts = next;
  },
  render: (ctx, s) => {
    const cx = PACK_W / 2;
    const cy = PACK_H / 2;
    const bg = ctx.createRadialGradient(cx, cy, 24, cx, cy, 345);
    bg.addColorStop(0, '#321D38');
    bg.addColorStop(0.52, '#1A1021');
    bg.addColorStop(1, '#0C0710');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, PACK_W, PACK_H);

    // Handcrafted wooden dojo courtyard floor planks + concentric tatami rings
    ctx.strokeStyle = 'rgba(255, 226, 198, 0.04)';
    ctx.lineWidth = 1;
    for (let y = 26; y < PACK_H; y += 28) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(PACK_W, y);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255, 220, 185, 0.065)';
    for (const r of [126, 174, 222]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Subtle moonlight mist + 4 swaying warm corner temple lanterns
    drawAtmosphericMist(ctx, PACK_W, PACK_H, s.elapsed, 'rgba(244, 184, 214, 0.045)', 3);
    drawCornerLantern(ctx, 38, 42, s.elapsed, 0.2, '#EA580C');
    drawCornerLantern(ctx, PACK_W - 38, 42, s.elapsed, 1.8, '#EA580C');
    drawCornerLantern(ctx, 38, PACK_H - 36, s.elapsed, 3.1, '#D97706');
    drawCornerLantern(ctx, PACK_W - 38, PACK_H - 36, s.elapsed, 4.7, '#D97706');

    // Drifting 3D-tumbling sakura petals
    for (let i = 0; i < 16; i++) {
      const px = ((i * 67 + s.elapsed * (18 + (i % 4) * 6)) % (PACK_W + 40)) - 20;
      const py = ((i * 53 + s.elapsed * (11 + (i % 3) * 5) + Math.sin(s.elapsed * 2 + i) * 14) % (PACK_H + 30)) - 15;
      const flip = 0.35 + 0.65 * Math.abs(Math.sin(s.elapsed * 2.4 + i));
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(s.elapsed * 1.15 + i);
      ctx.fillStyle = i % 3 === 0 ? 'rgba(253, 224, 238, 0.34)' : 'rgba(244, 143, 177, 0.26)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 5, 2.4 * flip, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Cardinal approach rails with subtle directional chevrons
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx, 16);
    ctx.lineTo(cx, PACK_H - 16);
    ctx.moveTo(16, cy);
    ctx.lineTo(PACK_W - 16, cy);
    ctx.stroke();

    for (let dir = 0; dir < 4; dir++) {
      const v = DIR_VECS[dir];
      const chX = cx + v.dx * 144;
      const chY = cy + v.dy * 144;
      const ang = Math.atan2(-v.dy, -v.dx);
      ctx.save();
      ctx.translate(chX, chY);
      ctx.rotate(ang);
      ctx.strokeStyle = 'rgba(255, 214, 153, 0.16)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-6, -6);
      ctx.lineTo(2, 0);
      ctx.lineTo(-6, 6);
      ctx.stroke();
      ctx.restore();
    }

    // Kiếm Khí (Focus) circular aura gauge around the outer dojo ring (radius 108)
    const focusFrac = Math.min(1, s.focus / 100);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.12)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 108, 0, Math.PI * 2);
    ctx.stroke();
    if (focusFrac > 0.01) {
      const ready = focusFrac >= 1;
      ctx.strokeStyle = ready ? '#7DD3FC' : '#38BDF8';
      ctx.lineWidth = ready ? 4.2 : 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx, cy, 108, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * focusFrac);
      ctx.stroke();
    }

    // Parry outer danger ring + rotating gold perfect-parry ring
    drawGlowCircle(ctx, cx, cy, 94, 'rgba(244, 93, 72, 0.11)', 'rgba(244, 93, 72, 0)');
    ctx.strokeStyle = 'rgba(244, 93, 72, 0.36)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 90, 0, Math.PI * 2);
    ctx.stroke();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(s.elapsed * 0.45);
    ctx.strokeStyle = 'rgba(255, 209, 102, 0.68)';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, 56, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Active directional parry-window telegraph arcs whenever a dart enters [22..94]
    for (const d of s.darts) {
      if (d.reflected || d.dist > 94 || d.dist < 22) continue;
      const perfectZone = d.dist <= 58;
      const baseAngle = [-Math.PI / 2, 0, Math.PI / 2, Math.PI][d.dir];
      const arcR = perfectZone ? 56 : 90;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = d.kind === 'shuriken' ? '#E879F9' : perfectZone ? '#FDE047' : 'rgba(251, 146, 60, 0.94)';
      ctx.lineWidth = perfectZone ? 5.8 : 4.2;
      ctx.beginPath();
      ctx.arc(cx, cy, arcR, baseAngle - 0.56, baseAngle + 0.56);
      ctx.stroke();
      ctx.restore();
    }

    // Moonlight Iaido full-arena expanding wave
    if (s.iaidoTimer > 0) {
      const prog = 1 - s.iaidoTimer / 0.42;
      const waveR = 30 + prog * 230;
      ctx.save();
      ctx.strokeStyle = `rgba(125, 211, 252, ${1 - prog})`;
      ctx.lineWidth = 14 * (1 - prog);
      ctx.beginPath();
      ctx.arc(cx, cy, waveR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Multi-layered glowing crescent katana slash arc
    if (s.slashTimer > 0) {
      const t = s.slashTimer / 0.18;
      const baseAngle = [-Math.PI / 2, 0, Math.PI / 2, Math.PI][s.facing];
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(255, 160, 64, ${0.44 * t})`;
      ctx.lineWidth = 20 * t;
      ctx.beginPath();
      ctx.arc(cx, cy, 64, baseAngle - 0.82, baseAngle + 0.82);
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 224, 118, ${0.92 * t})`;
      ctx.lineWidth = 9 * t;
      ctx.beginPath();
      ctx.arc(cx, cy, 64, baseAngle - 0.7, baseAngle + 0.7);
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 255, 255, ${t})`;
      ctx.lineWidth = 3.2 * t;
      ctx.beginPath();
      ctx.arc(cx, cy, 64, baseAngle - 0.58, baseAngle + 0.58);
      ctx.stroke();
      ctx.restore();
    }

    // Center Samurai Warrior: breathing stance, gleaming katana blade, scarf & kasa hat
    const breath = 1 + Math.sin(s.elapsed * 4.5) * 0.035;
    drawGlowCircle(
      ctx,
      cx,
      cy,
      36,
      s.recoilTimer > 0 ? 'rgba(239,68,68,0.32)' : s.focus >= 100 ? 'rgba(56,189,248,0.35)' : 'rgba(255,209,102,0.22)',
      'rgba(0,0,0,0)',
    );

    const fv = DIR_VECS[s.facing];
    const facingAng = Math.atan2(fv.dy, fv.dx);

    // Drawn katana blade extending toward facing direction
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(facingAng + (s.slashTimer > 0 ? 0.55 : -0.25));
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(14, 10);
    ctx.lineTo(40, 2);
    ctx.stroke();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(18, 8.5);
    ctx.lineTo(39, 1.8);
    ctx.stroke();
    // Brass tsuba guard
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(12, 7, 4, 7);
    ctx.restore();

    // Flowing two-tone scarf ribbon opposite facing
    ctx.strokeStyle = '#DC2626';
    ctx.lineWidth = 5.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - fv.dx * 10, cy - fv.dy * 10);
    ctx.quadraticCurveTo(
      cx - fv.dx * 25 + Math.sin(s.elapsed * 10) * 6,
      cy - fv.dy * 25 + Math.cos(s.elapsed * 10) * 6,
      cx - fv.dx * 38,
      cy - fv.dy * 38,
    );
    ctx.stroke();
    ctx.strokeStyle = '#FCA5A5';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Samurai shoulders + woven straw kasa hat with radial shading
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(breath, breath);
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(2, 6, 22, 18, 0, 0, Math.PI * 2);
    ctx.fill();

    const hatG = ctx.createRadialGradient(-5, -5, 2, 0, 0, 22);
    hatG.addColorStop(0, s.recoilTimer > 0 ? '#9B7D9F' : '#FFF6E0');
    hatG.addColorStop(0.65, s.recoilTimer > 0 ? '#5D4363' : '#D9B166');
    hatG.addColorStop(1, s.recoilTimer > 0 ? '#3E2A42' : '#855A1E');
    ctx.fillStyle = hatG;
    ctx.beginPath();
    ctx.arc(0, 0, 21, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = s.recoilTimer > 0 ? '#EF4444' : s.focus >= 100 ? '#7DD3FC' : '#FDE68A';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(70, 42, 16, 0.36)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * 20, Math.sin(a) * 20);
      ctx.stroke();
    }
    ctx.fillStyle = '#F45D48';
    ctx.beginPath();
    ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Visible whiff-recoil stun gauge ring around the samurai
    if (s.recoilTimer > 0) {
      const frac = Math.min(1, s.recoilTimer / 0.28);
      ctx.save();
      ctx.strokeStyle = '#F87171';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx, cy, 29, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
      ctx.stroke();
      ctx.restore();
    }

    // Incoming & reflected kunai darts and Giant Boss Shurikens
    for (const d of s.darts) {
      const v = DIR_VECS[d.dir];
      const x = cx + v.dx * d.dist;
      const y = cy + v.dy * d.dist;
      const angle = Math.atan2(-v.dy, -v.dx) + (d.reflected ? Math.PI : 0);
      const col = d.reflected ? '#5EEAD4' : d.kind === 'shuriken' ? '#E879F9' : d.gold ? '#FFD166' : '#F45D48';

      const tailX = x - Math.cos(angle) * (d.kind === 'shuriken' ? 42 : 36);
      const tailY = y - Math.sin(angle) * (d.kind === 'shuriken' ? 42 : 36);
      const tg = ctx.createLinearGradient(x, y, tailX, tailY);
      tg.addColorStop(0, col);
      tg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.strokeStyle = tg;
      ctx.lineWidth = d.kind === 'shuriken' ? 7 : d.gold ? 5 : 3.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(tailX, tailY);
      ctx.stroke();

      ctx.save();
      ctx.translate(x, y);
      if (d.kind === 'shuriken') {
        drawGlowCircle(ctx, 0, 0, 22, 'rgba(232, 121, 249, 0.36)', 'rgba(232, 121, 249, 0)');
        ctx.rotate(d.spin);
        ctx.fillStyle = col;
        for (let b = 0; b < 4; b++) {
          ctx.rotate(Math.PI / 2);
          ctx.beginPath();
          ctx.moveTo(0, -4);
          ctx.lineTo(17, 0);
          ctx.lineTo(4, 5);
          ctx.closePath();
          ctx.fill();
        }
        ctx.fillStyle = '#1E1B4B';
        ctx.beginPath();
        ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#F5D0FE';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      } else {
        ctx.rotate(angle);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(17, 0);
        ctx.lineTo(-4, -8);
        ctx.lineTo(-11, 0);
        ctx.lineTo(-4, 8);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.moveTo(15, 0);
        ctx.lineTo(-2, -3.2);
        ctx.lineTo(-5, 0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = col;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(-14, 0, 3.2, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Bottom subtle Focus prompt when Iaido Burst is charged
    if (s.focus >= 100) {
      ctx.fillStyle = '#7DD3FC';
      ctx.font = '900 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('KIẾM KHÍ ĐẦY 100% · BẤM [SPACE] TUNG NHẤT KIẾM TRẢM!', cx, PACK_H - 16);
    }
    drawVignette(ctx, PACK_W, PACK_H, 0.34);
  },
  getHud: (s) => ({
    score: s.score,
    combo: s.combo,
    lives: s.lives,
    maxLives: s.maxLives,
    metricLabel: 'Kiếm Khí · Đỡ',
    metricValue: `${Math.round(s.focus)}% · ${s.deflected}`,
    dangerText: s.recoilTimer > 0 ? 'Khựng kiếm!' : s.focus >= 100 ? 'Sẵn sàng [Space]!' : undefined,
  }),
};

/* ============================================================================
 * #2. SĂN BÓNG ĐÊM LỒNG ĐÈN (Shadow Lantern)
 * ========================================================================== */
interface ShadowWolf {
  id: number;
  x: number;
  y: number;
  speed: number;
  kind: 'wolf' | 'stalker' | 'wisp';
  dashState: 'chase' | 'charge' | 'dash';
  dashTimer: number;
  dashDx: number;
  dashDy: number;
}

interface FireflyOrb {
  id: number;
  x: number;
  y: number;
}

interface OilFlask {
  x: number;
  y: number;
  life: number;
}

interface ShadowLanternState extends Pack30BaseState {
  px: number;
  py: number;
  oil: number; // 0..100
  flareTimer: number;
  invuln: number;
  wolves: ShadowWolf[];
  flies: FireflyOrb[];
  flask: OilFlask | null;
  flaskTimer: number;
  spawnTimer: number;
  nextId: number;
  purged: number;
}

export const shadowLanternGame: Pack30GameDef<ShadowLanternState> = {
  id: 'shadow-lantern',
  number: 2,
  title: 'Săn Bóng Đêm Lồng Đèn',
  category: 'action',
  categoryLabel: 'Sinh tồn',
  difficulty: 'Thử thách',
  rule5s: 'Di chuyển ăn đom đóm & Bình Dầu Cổ nạp sáng, né Sói Lướt và Ma Trơi Hút Dầu.',
  twist: 'Nhấn Space bùng lửa tốn 22% dầu — xua 2+ bóng ma cùng lúc kích hoạt Thanh Tẩy hoàn dầu & nhân đôi điểm!',
  controlsPc: 'WASD / Chuột di chuyển · Space / Click bùng lửa',
  controlsMobile: 'Chạm kéo dẫn đèn · Nút Bùng Lửa',
  theme: 'dark',
  bgHex: '#0A0D12',
  surfaceHex: '#151B24',
  borderHex: '#2C384A',
  accentHex: '#F5A623',
  textHex: '#F4F1EA',
  mutedHex: '#94A3B8',
  mobilePad: 'dpad',
  actionLabel: 'Bùng Lửa',
  init: (rng) => ({
    score: 0,
    combo: 0,
    lives: 3,
    maxLives: 3,
    over: false,
    overReason: '',
    rng,
    elapsed: 0,
    px: PACK_W / 2,
    py: PACK_H / 2,
    oil: 88,
    flareTimer: 0,
    invuln: 0,
    wolves: [
      { id: 1, x: 40, y: 40, speed: 68, kind: 'wolf', dashState: 'chase', dashTimer: 0, dashDx: 0, dashDy: 0 },
      { id: 2, x: PACK_W - 40, y: PACK_H - 40, speed: 72, kind: 'wolf', dashState: 'chase', dashTimer: 0, dashDx: 0, dashDy: 0 },
    ],
    flies: [
      { id: 10, x: 160, y: 150 },
      { id: 11, x: 410, y: 270 },
      { id: 12, x: 290, y: 90 },
    ],
    flask: null,
    flaskTimer: 7.5,
    spawnTimer: 2.2,
    nextId: 20,
    purged: 0,
  }),
  step: (s, dt, input, juice, audio) => {
    s.elapsed += dt;
    if (s.flareTimer > 0) s.flareTimer = Math.max(0, s.flareTimer - dt);
    if (s.invuln > 0) s.invuln = Math.max(0, s.invuln - dt);

    // Extra drain if an Oil Leech Wisp is close
    let wispDrain = 0;
    for (const w of s.wolves) {
      if (w.kind === 'wisp' && Math.hypot(w.x - s.px, w.y - s.py) < 125) {
        wispDrain += 2.6;
      }
    }

    s.oil -= (5.2 + s.elapsed * 0.075 + wispDrain) * dt;
    if (s.oil <= 0) {
      s.oil = 0;
      s.over = true;
      s.overReason = 'Lồng đèn đã cạn sạch dầu giữa rừng đêm!';
      audio.playHurt();
      return;
    }

    // Player movement (keyboard or drag towards pointer)
    let vx = (input.keys.has('ArrowRight') || input.keys.has('KeyD') ? 1 : 0) -
      (input.keys.has('ArrowLeft') || input.keys.has('KeyA') ? 1 : 0);
    let vy = (input.keys.has('ArrowDown') || input.keys.has('KeyS') ? 1 : 0) -
      (input.keys.has('ArrowUp') || input.keys.has('KeyW') ? 1 : 0);
    if (vx === 0 && vy === 0 && input.pointerDown) {
      const dx = input.pointerX - s.px;
      const dy = input.pointerY - s.py;
      const d = Math.hypot(dx, dy);
      if (d > 8) {
        vx = dx / d;
        vy = dy / d;
      }
    }
    const len = Math.hypot(vx, vy);
    if (len > 0) {
      s.px = Math.max(24, Math.min(PACK_W - 24, s.px + (vx / len) * 222 * dt));
      s.py = Math.max(24, Math.min(PACK_H - 24, s.py + (vy / len) * 222 * dt));
    }

    // Flare burst ability (Space or click)
    if ((input.justPressed.has('Space') || input.justClicked) && s.oil >= 24 && s.flareTimer <= 0) {
      s.oil -= 22;
      s.flareTimer = 0.45;
      juice.ring(s.px, s.py, '#FFD166', 132);
      juice.sparkBurst(s.px, s.py, '#FF9F43', 24, 240, 0);
      juice.addShake(6.5);
      audio.playParry();

      let killed = 0;
      s.wolves = s.wolves.filter((w) => {
        if (Math.hypot(w.x - s.px, w.y - s.py) <= 136) {
          killed += 1;
          s.purged += 1;
          s.combo += 1;
          const base = w.kind === 'stalker' ? 120 : w.kind === 'wisp' ? 105 : 85;
          s.score += base + s.combo * 12;
          juice.sparkBurst(w.x, w.y, w.kind === 'wisp' ? '#38BDF8' : '#C084FC', 14, 190, 0);
          return false;
        }
        return true;
      });
      if (killed >= 2) {
        s.oil = Math.min(100, s.oil + 12);
        s.score += killed * 65;
        juice.popup(s.px, s.py - 24, `THANH TẨY ×${killed}! +12% DẦU`, '#FDE047');
        juice.addHitstop(0.05);
      } else if (killed === 1) {
        juice.popup(s.px, s.py - 20, `Xua bóng đêm!`, '#FFD166');
        juice.addHitstop(0.035);
      }
    }

    // Ancient Golden Oil Flask high-risk collectible
    if (!s.flask) {
      s.flaskTimer -= dt;
      if (s.flaskTimer <= 0) {
        s.flaskTimer = 11;
        const fx = s.px < PACK_W / 2 ? PACK_W - 64 - s.rng() * 80 : 64 + s.rng() * 80;
        const fy = 58 + s.rng() * (PACK_H - 116);
        s.flask = { x: fx, y: fy, life: 9 };
      }
    } else {
      s.flask.life -= dt;
      if (Math.hypot(s.flask.x - s.px, s.flask.y - s.py) < 28) {
        s.oil = Math.min(100, s.oil + 38);
        s.combo += 2;
        s.score += 150;
        juice.sparkBurst(s.flask.x, s.flask.y, '#FDE047', 18, 210, 40);
        juice.ring(s.flask.x, s.flask.y, '#F59E0B', 48);
        juice.popup(s.flask.x, s.flask.y - 16, 'BÌNH DẦU CỔ +38%', '#FEF08A');
        audio.playScore(s.combo);
        s.flask = null;
      } else if (s.flask.life <= 0) {
        s.flask = null;
      }
    }

    // Collect fireflies
    for (const f of s.flies) {
      if (Math.hypot(f.x - s.px, f.y - s.py) < 26) {
        s.oil = Math.min(100, s.oil + 20);
        s.combo += 1;
        const pts = 35 + Math.min(60, s.combo * 6);
        s.score += pts;
        juice.burst(f.x, f.y, '#9EF01A', 10, 120, 0);
        juice.popup(f.x, f.y - 10, `+${pts}`, '#D9F99D');
        audio.playScore(s.combo);
        f.x = 46 + s.rng() * (PACK_W - 92);
        f.y = 46 + s.rng() * (PACK_H - 92);
      }
    }

    // Spawn varied shadow creatures at forest edges
    s.spawnTimer -= dt;
    if (s.spawnTimer <= 0 && s.wolves.length < 7) {
      s.spawnTimer = Math.max(1.25, 2.7 - s.elapsed * 0.028);
      const edge = Math.floor(s.rng() * 4);
      const x = edge === 0 ? 12 : edge === 1 ? PACK_W - 12 : s.rng() * PACK_W;
      const y = edge === 2 ? 12 : edge === 3 ? PACK_H - 12 : s.rng() * PACK_H;
      const r = s.rng();
      const kind: ShadowWolf['kind'] =
        s.elapsed > 7 && r < 0.28 ? 'stalker' : s.elapsed > 11 && r < 0.48 ? 'wisp' : 'wolf';
      s.wolves.push({
        id: s.nextId++,
        x,
        y,
        speed: (kind === 'wisp' ? 58 : kind === 'stalker' ? 64 : 68) + Math.min(62, s.elapsed * 1.3),
        kind,
        dashState: 'chase',
        dashTimer: 0,
        dashDx: 0,
        dashDy: 0,
      });
    }

    // Move shadows with distinct AI behaviors
    for (const w of s.wolves) {
      const dx = s.px - w.x;
      const dy = s.py - w.y;
      const d = Math.max(1, Math.hypot(dx, dy));

      if (w.kind === 'stalker') {
        if (w.dashState === 'chase') {
          w.x += (dx / d) * w.speed * dt;
          w.y += (dy / d) * w.speed * dt;
          if (d < 168 && d > 52) {
            w.dashState = 'charge';
            w.dashTimer = 0.62;
            w.dashDx = dx / d;
            w.dashDy = dy / d;
          }
        } else if (w.dashState === 'charge') {
          w.dashTimer -= dt;
          if (w.dashTimer <= 0) {
            w.dashState = 'dash';
            w.dashTimer = 0.36;
          }
        } else {
          w.x = Math.max(12, Math.min(PACK_W - 12, w.x + w.dashDx * 295 * dt));
          w.y = Math.max(12, Math.min(PACK_H - 12, w.y + w.dashDy * 295 * dt));
          w.dashTimer -= dt;
          if (w.dashTimer <= 0) w.dashState = 'chase';
        }
      } else if (w.kind === 'wisp') {
        // Orbits player at ~85px siphoning lantern oil
        const tangX = -dy / d;
        const tangY = dx / d;
        const radial = d > 90 ? 0.85 : d < 62 ? -0.4 : 0;
        w.x += ((dx / d) * radial + tangX * 0.72) * w.speed * dt;
        w.y += ((dy / d) * radial + tangY * 0.72) * w.speed * dt;
      } else {
        w.x += (dx / d) * w.speed * dt;
        w.y += (dy / d) * w.speed * dt;
      }

      if (Math.hypot(s.px - w.x, s.py - w.y) < 22 && s.invuln <= 0) {
        s.lives -= 1;
        s.invuln = 1.1;
        s.combo = 0;
        w.x = w.x < PACK_W / 2 ? 16 : PACK_W - 16;
        w.y = w.y < PACK_H / 2 ? 16 : PACK_H - 16;
        w.dashState = 'chase';
        juice.addShake(10);
        juice.addFlash('#EF4444', 0.3);
        audio.playHurt();
        if (s.lives <= 0) {
          s.over = true;
          s.overReason = 'Bầy sói bóng đêm đã dập tắt lồng đèn!';
        }
      }
    }
  },
  render: (ctx, s) => {
    ctx.fillStyle = '#060A10';
    ctx.fillRect(0, 0, PACK_W, PACK_H);

    const lightR = Math.max(58, 66 + s.oil * 1.48 + (s.flareTimer > 0 ? 95 : 0) + Math.sin(s.elapsed * 11) * 3);

    // Living Midnight Bamboo Grove & forest stones revealed dynamically inside lantern halo
    for (let i = 0; i < 16; i++) {
      const tx = 34 + ((i * 83) % (PACK_W - 68));
      const ty = 38 + ((i * 59) % (PACK_H - 76));
      const d = Math.hypot(tx - s.px, ty - s.py);
      if (d < lightR + 36) {
        const vis = Math.max(0.06, 0.34 * (1 - d / (lightR + 36)));
        const sway = Math.sin(s.elapsed * 1.8 + i) * 2.4;
        ctx.save();
        ctx.fillStyle = `rgba(22, 52, 42, ${vis})`;
        ctx.beginPath();
        ctx.arc(tx, ty, 17 + (i % 3) * 5, 0, Math.PI * 2);
        ctx.fill();
        // Bamboo culm highlight + leaf frond
        ctx.strokeStyle = `rgba(74, 148, 110, ${vis * 1.4})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(tx, ty + 14);
        ctx.lineTo(tx + sway, ty - 16);
        ctx.stroke();
        ctx.fillStyle = `rgba(110, 231, 183, ${vis * 0.9})`;
        ctx.beginPath();
        ctx.ellipse(tx + sway + 7, ty - 10, 7, 2.5, -0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    drawAtmosphericMist(ctx, PACK_W, PACK_H, s.elapsed, 'rgba(148, 163, 184, 0.045)', 3);

    // Warm flickering paper-lantern illumination
    const glow = ctx.createRadialGradient(s.px, s.py, 8, s.px, s.py, lightR);
    glow.addColorStop(0, 'rgba(255, 228, 145, 0.48)');
    glow.addColorStop(0.42, 'rgba(245, 158, 11, 0.20)');
    glow.addColorStop(0.78, 'rgba(180, 83, 9, 0.07)');
    glow.addColorStop(1, 'rgba(6, 10, 16, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(s.px, s.py, lightR, 0, Math.PI * 2);
    ctx.fill();

    // Golden Ancient Oil Flask
    if (s.flask) {
      const bob = Math.sin(s.elapsed * 5.5) * 3;
      drawGlowCircle(ctx, s.flask.x, s.flask.y + bob, 26, 'rgba(251, 191, 36, 0.45)', 'rgba(251, 191, 36, 0)');
      ctx.save();
      ctx.translate(s.flask.x, s.flask.y + bob);
      ctx.fillStyle = '#F59E0B';
      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 3, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#B45309';
      ctx.fillRect(-3.5, -10, 7, 6);
      ctx.fillStyle = '#FEF9C3';
      ctx.fillRect(-4.5, -12, 9, 3);
      ctx.restore();
    }

    // Glowing fireflies with fluttering translucent wings
    for (const f of s.flies) {
      const pulse = 1 + Math.sin(s.elapsed * 9 + f.id) * 0.2;
      drawGlowCircle(ctx, f.x, f.y, 19 * pulse, 'rgba(190, 242, 100, 0.4)', 'rgba(190, 242, 100, 0)');
      ctx.fillStyle = 'rgba(236, 252, 203, 0.72)';
      const wingY = Math.sin(s.elapsed * 28 + f.id) * 3;
      ctx.beginPath();
      ctx.ellipse(f.x - 5, f.y - 3 + wingY, 5, 2.2, -0.4, 0, Math.PI * 2);
      ctx.ellipse(f.x + 5, f.y - 3 - wingY, 5, 2.2, 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ECFCCB';
      ctx.beginPath();
      ctx.arc(f.x, f.y, 4.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Distinct shadow creatures (Wolf / Phantom Stalker with dash laser / Oil Leech Wisp)
    for (const w of s.wolves) {
      const dist = Math.hypot(w.x - s.px, w.y - s.py);
      const ang = Math.atan2(s.py - w.y, s.px - w.x);

      // Stalker lunge telegraph line!
      if (w.kind === 'stalker' && w.dashState === 'charge') {
        ctx.save();
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.78)';
        ctx.lineWidth = 2.4;
        ctx.setLineDash([6, 5]);
        ctx.beginPath();
        ctx.moveTo(w.x, w.y);
        ctx.lineTo(w.x + w.dashDx * 145, w.y + w.dashDy * 145);
        ctx.stroke();
        ctx.restore();
      }

      // Wisp oil siphon beam!
      if (w.kind === 'wisp' && dist < 125) {
        drawLightningArc(ctx, w.x, w.y, s.px, s.py, '#38BDF8', '#E0F2FE', 1.8, Math.floor(s.elapsed * 14) + w.id);
      }

      if (w.kind === 'wisp') {
        drawGlowCircle(ctx, w.x, w.y, 18, 'rgba(56, 189, 248, 0.42)', 'rgba(56, 189, 248, 0)');
        drawFlame(ctx, w.x, w.y, 11, s.elapsed + w.id);
        ctx.fillStyle = '#BAE6FD';
        ctx.beginPath();
        ctx.arc(w.x, w.y, 5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        if (dist < lightR + 24 || w.dashState !== 'chase') {
          ctx.save();
          ctx.translate(w.x, w.y);
          ctx.rotate(ang);
          const stride = Math.sin(s.elapsed * 18 + w.id) * 3;
          ctx.fillStyle = w.kind === 'stalker' ? '#2A1124' : '#1E162B';
          ctx.strokeStyle = w.kind === 'stalker' ? '#FB7185' : '#A855F7';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.ellipse(-2, 0, 15, 10, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          // Animated bounding paws
          ctx.fillStyle = w.kind === 'stalker' ? '#F43F5E' : '#7E22CE';
          ctx.beginPath();
          ctx.arc(6 + stride, -9, 3, 0, Math.PI * 2);
          ctx.arc(6 - stride, 9, 3, 0, Math.PI * 2);
          ctx.fill();
          // Pointed wolf ears
          ctx.fillStyle = w.kind === 'stalker' ? '#2A1124' : '#1E162B';
          ctx.beginPath();
          ctx.moveTo(2, -7);
          ctx.lineTo(-5, -16);
          ctx.lineTo(-8, -6);
          ctx.moveTo(2, 7);
          ctx.lineTo(-5, 16);
          ctx.lineTo(-8, 6);
          ctx.fill();
          ctx.restore();
        }
        drawGlowCircle(ctx, w.x, w.y - 2, 11, 'rgba(255, 77, 109, 0.3)', 'rgba(0,0,0,0)');
        ctx.fillStyle = w.kind === 'stalker' ? '#FDE047' : '#FF4D6D';
        ctx.beginPath();
        ctx.arc(w.x - 4, w.y - 2, 2.6, 0, Math.PI * 2);
        ctx.arc(w.x + 4, w.y - 2, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Crafted Ornate Brass-and-Paper Golden Lantern avatar with swaying tassel
    const hurtFlash = s.invuln > 0 && Math.sin(s.elapsed * Math.PI * 5) > 0;
    const tasselSway = Math.sin(s.elapsed * 8) * 3;
    ctx.strokeStyle = '#DC2626';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(s.px, s.py + 14);
    ctx.quadraticCurveTo(s.px + tasselSway * 0.5, s.py + 21, s.px + tasselSway, s.py + 26);
    ctx.stroke();

    const lg = ctx.createRadialGradient(s.px - 3, s.py - 3, 2, s.px, s.py, 15);
    lg.addColorStop(0, '#FFFBEB');
    lg.addColorStop(0.55, hurtFlash ? '#FCA5A5' : '#FBBF24');
    lg.addColorStop(1, hurtFlash ? '#DC2626' : '#D97706');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.ellipse(s.px, s.py, 11.5, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    // Brass ribs
    ctx.strokeStyle = 'rgba(120, 53, 15, 0.45)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(s.px, s.py, 5.5, 13.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#451A03';
    ctx.fillRect(s.px - 6.5, s.py - 15.5, 13, 3.2);
    ctx.fillRect(s.px - 5.5, s.py + 12.5, 11, 3.2);

    // Oil gauge bar
    drawGaugeBar(ctx, 130, PACK_H - 22, 300, 10, s.oil / 100, s.oil < 25 ? '#EF4444' : '#F59E0B');
    ctx.fillStyle = 'rgba(255,250,235,0.8)';
    ctx.font = '700 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`DẦU ĐÈN ${Math.round(s.oil)}% · [SPACE] BÙNG LỬA (-22%)`, PACK_W / 2, PACK_H - 27);
  },
  getHud: (s) => ({
    score: s.score,
    combo: s.combo,
    lives: s.lives,
    maxLives: s.maxLives,
    metricLabel: 'Dầu · Đã xua',
    metricValue: `${Math.round(s.oil)}% · ${s.purged}`,
    dangerText: s.oil < 25 ? 'Sắp cạn dầu!' : undefined,
  }),
};

/* ============================================================================
 * #3. VÒNG XOAY TRỌNG LỰC SAO (Orbit Pulse)
 * ========================================================================== */
interface OrbitEntity {
  id: number;
  ring: 0 | 1; // 0 inner, 1 outer
  angle: number;
  omega: number;
  kind: 'shard' | 'meteor';
  spin: number;
  grazed?: boolean;
}

interface OrbitState extends Pack30BaseState {
  playerRing: 0 | 1;
  playerAngle: number;
  visualR: number;
  radialVel: number;
  heat: number; // 0..100 when on inner ring
  entities: OrbitEntity[];
  trail: Array<{ x: number; y: number }>;
  spawnTimer: number;
  nextId: number;
  invuln: number;
}

const RING_R = [82, 152] as const;

/**
 * 2nd-order critically/under-damped radial spring step for smooth orbital lane switching.
 * Substepped at h <= 1/120s so it remains unconditionally stable even at 5fps (dt = 0.2s).
 */
export function stepOrbitSpring(
  currentR: number,
  radialVel: number,
  targetR: number,
  dt: number,
): { r: number; vel: number } {
  const safeR = Number.isFinite(currentR) ? currentR : targetR;
  const safeVel = Number.isFinite(radialVel) ? radialVel : 0;
  const safeTarget = Number.isFinite(targetR) ? targetR : RING_R[1];
  if (!Number.isFinite(dt) || dt <= 0) {
    return { r: safeR, vel: safeVel };
  }
  const clampedDt = Math.min(dt, 0.25);
  const steps = Math.max(1, Math.ceil(clampedDt * 120));
  const h = clampedDt / steps;
  const stiffness = 290;
  const damping = 18.5;
  let r = safeR;
  let vel = safeVel;
  for (let i = 0; i < steps; i++) {
    const acc = (safeTarget - r) * stiffness - vel * damping;
    vel += acc * h;
    r += vel * h;
  }
  return { r, vel };
}

export const orbitPulseGame: Pack30GameDef<OrbitState> = {
  id: 'orbit-pulse',
  number: 3,
  title: 'Vòng Xoay Trọng Lực Sao',
  category: 'action',
  categoryLabel: 'Hành động',
  difficulty: 'Thử thách',
  rule5s: 'Nhấn Space / Chạm để nhảy qua lại giữa 2 quỹ đạo, gom mảnh sao & né thiên thạch.',
  twist: 'Ở vòng trong quá lâu nhiệt mặt trời tăng tới 100% sẽ cháy tàu — lướt sát thiên thạch để ăn điểm Sát Nút!',
  controlsPc: 'Space / Click / Mũi tên lên-xuống để đổi vòng',
  controlsMobile: 'Chạm bất kỳ đâu trên màn hình để đổi quỹ đạo',
  theme: 'dark',
  bgHex: '#0B1020',
  surfaceHex: '#151E36',
  borderHex: '#2E406B',
  accentHex: '#38BDF8',
  textHex: '#F0F7FF',
  mutedHex: '#94A9CC',
  mobilePad: 'tap-only',
  actionLabel: 'Đổi Quỹ Đạo',
  init: (rng) => ({
    score: 0,
    combo: 0,
    lives: 3,
    maxLives: 3,
    over: false,
    overReason: '',
    rng,
    elapsed: 0,
    playerRing: 1,
    playerAngle: -Math.PI / 2,
    visualR: RING_R[1],
    radialVel: 0,
    heat: 0,
    entities: [
      { id: 1, ring: 1, angle: 0.6, omega: -0.6, kind: 'shard', spin: 0 },
      { id: 2, ring: 0, angle: 2.1, omega: -0.9, kind: 'meteor', spin: 0.4 },
      { id: 3, ring: 1, angle: 3.4, omega: -0.75, kind: 'meteor', spin: 1.7 },
    ],
    trail: [],
    spawnTimer: 1.0,
    nextId: 4,
    invuln: 0,
  }),
  step: (s, dt, input, juice, audio) => {
    s.elapsed += dt;
    if (s.invuln > 0) s.invuln = Math.max(0, s.invuln - dt);

    if (
      input.justPressed.has('Space') ||
      input.justPressed.has('ArrowUp') ||
      input.justPressed.has('ArrowDown') ||
      input.justClicked
    ) {
      s.playerRing = s.playerRing === 0 ? 1 : 0;
      audio.playTap(s.playerRing === 0 ? 480 : 310);
      const px = PACK_W / 2 + Math.cos(s.playerAngle) * s.visualR;
      const py = PACK_H / 2 + Math.sin(s.playerAngle) * s.visualR;
      juice.sparkBurst(px, py, '#38BDF8', 10, 145, 0);
      juice.ring(px, py, '#7DD3FC', 26);
    }

    const TWO_PI = Math.PI * 2;
    const pSpeed = (s.playerRing === 0 ? 2.55 : 1.75) + Math.min(0.9, s.elapsed * 0.015);
    s.playerAngle = (s.playerAngle + pSpeed * dt) % TWO_PI;
    const spring = stepOrbitSpring(s.visualR, s.radialVel, RING_R[s.playerRing], dt);
    s.visualR = spring.r;
    s.radialVel = spring.vel;

    const px = PACK_W / 2 + Math.cos(s.playerAngle) * s.visualR;
    const py = PACK_H / 2 + Math.sin(s.playerAngle) * s.visualR;
    s.trail.push({ x: px, y: py });
    if (s.trail.length > 16) s.trail.shift();

    // Solar heat mechanic on inner ring
    if (s.playerRing === 0) {
      s.heat += 26 * dt;
      if (s.heat >= 100) {
        s.heat = 100;
        s.over = true;
        s.overReason = 'Tàu đã quá nhiệt do bám sát lõi mặt trời quá lâu!';
        juice.addShake(12);
        juice.sparkBurst(px, py, '#FB923C', 22, 220, 0);
        audio.playHurt();
        return;
      }
    } else {
      s.heat = Math.max(0, s.heat - 20 * dt);
    }

    s.spawnTimer -= dt;
    if (s.spawnTimer <= 0 && s.entities.length < 9) {
      s.spawnTimer = Math.max(0.55, 1.15 - s.elapsed * 0.014);
      const ring = (s.rng() < 0.5 ? 0 : 1) as 0 | 1;
      const kind = s.rng() < 0.48 ? 'shard' : 'meteor';
      s.entities.push({
        id: s.nextId++,
        ring,
        angle: (s.playerAngle + Math.PI + (s.rng() - 0.5) * 1.1) % TWO_PI,
        omega: (kind === 'meteor' ? -1 : -0.45) * (0.7 + s.rng() * 0.7),
        kind,
        spin: s.rng() * TWO_PI,
      });
    }

    s.entities = s.entities.filter((e) => {
      if (s.over) return true;
      e.angle = (e.angle + e.omega * dt) % TWO_PI;
      e.spin = (e.spin + (e.kind === 'meteor' ? 2.4 : 1.6) * dt) % TWO_PI;
      const ex = PACK_W / 2 + Math.cos(e.angle) * RING_R[e.ring];
      const ey = PACK_H / 2 + Math.sin(e.angle) * RING_R[e.ring];
      const dist = Math.hypot(ex - px, ey - py);

      if (dist < (e.kind === 'shard' ? 23 : 20)) {
        if (e.kind === 'shard') {
          s.combo += 1;
          const pts = 40 + Math.min(80, s.combo * 10);
          s.score += pts;
          juice.sparkBurst(ex, ey, '#38BDF8', 14, 175, 0);
          juice.ring(ex, ey, '#BAE6FD', 32);
          juice.popup(ex, ey - 10, `+${pts}`, '#7DD3FC');
          audio.playScore(s.combo);
          return false;
        }
        if (s.invuln <= 0) {
          s.lives = Math.max(0, s.lives - 1);
          s.combo = 0;
          s.invuln = 1.05;
          juice.addShake(11);
          juice.addHitstop(0.05);
          juice.addFlash('#F43F5E', 0.28);
          juice.sparkBurst(ex, ey, '#FB7185', 20, 210, 0);
          audio.playHurt();
          if (s.lives <= 0) {
            s.over = true;
            s.overReason = 'Tàu đã vỡ nát sau 3 cú va chạm thiên thạch!';
          }
          return false;
        }
      } else if (e.kind === 'meteor' && !e.grazed && dist < 44 && Math.abs(s.radialVel) > 65) {
        // Near-miss orbital graze reward during a bold jump!
        e.grazed = true;
        s.score += 25;
        s.combo += 1;
        juice.sparkBurst((ex + px) / 2, (ey + py) / 2, '#FDE047', 8, 120, 0);
        juice.popup(px, py - 18, 'SÁT NÚT +25!', '#FDE047');
        audio.playParry();
      }
      return true;
    });
  },
  render: (ctx, s) => {
    const cx = PACK_W / 2;
    const cy = PACK_H / 2;

    // Deep cosmos nebula radial backdrop
    const sky = ctx.createRadialGradient(cx, cy, 18, cx, cy, 345);
    sky.addColorStop(0, '#2A1B47');
    sky.addColorStop(0.38, '#141936');
    sky.addColorStop(0.72, '#0B1022');
    sky.addColorStop(1, '#050710');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, PACK_W, PACK_H);

    // Subtle swirling galactic dust cloud behind orbits
    drawGlowCircle(ctx, cx - 125, cy - 85, 130, 'rgba(56, 189, 248, 0.08)', 'rgba(56, 189, 248, 0)');
    drawGlowCircle(ctx, cx + 135, cy + 75, 140, 'rgba(244, 63, 94, 0.07)', 'rgba(244, 63, 94, 0)');
    drawStarfield(ctx, PACK_W, PACK_H, s.elapsed, 64, 3);

    // Animated solar corona rays + magnetic prominence loops
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(s.elapsed * 0.32);
    for (let i = 0; i < 14; i++) {
      const a = (i * Math.PI * 2) / 14;
      const len = 42 + Math.sin(s.elapsed * 5.2 + i * 1.9) * 8;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(251, 191, 36, 0.28)' : 'rgba(249, 115, 22, 0.22)';
      ctx.lineWidth = i % 2 === 0 ? 4.2 : 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 22, Math.sin(a) * 22);
      ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
      ctx.stroke();
    }
    // 3 arcing solar plasma prominence loops
    for (let i = 0; i < 3; i++) {
      const baseA = i * ((Math.PI * 2) / 3) - s.elapsed * 0.55;
      const flare = 42 + Math.sin(s.elapsed * 3.8 + i * 2.1) * 9 + (s.heat / 100) * 10;
      const a1 = baseA - 0.28;
      const a2 = baseA + 0.28;
      ctx.strokeStyle = s.heat > 60 ? 'rgba(251, 113, 133, 0.55)' : 'rgba(253, 186, 116, 0.45)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a1) * 26, Math.sin(a1) * 26);
      ctx.quadraticCurveTo(Math.cos(baseA) * flare, Math.sin(baseA) * flare, Math.cos(a2) * 26, Math.sin(a2) * 26);
      ctx.stroke();
    }
    ctx.restore();

    // Living solar photosphere
    const sunGrad = ctx.createRadialGradient(cx - 4, cy - 4, 4, cx, cy, 58);
    sunGrad.addColorStop(0, '#FFFFFF');
    sunGrad.addColorStop(0.28, '#FEF08A');
    sunGrad.addColorStop(0.54, '#F59E0B');
    sunGrad.addColorStop(0.76, 'rgba(234, 88, 12, 0.45)');
    sunGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, 58, 0, Math.PI * 2);
    ctx.fill();

    // Heat danger halo pulsing toward inner ring
    if (s.heat > 30) {
      const hAlpha = ((s.heat - 30) / 70) * (0.2 + 0.1 * Math.sin(s.elapsed * 12));
      drawGlowCircle(ctx, cx, cy, RING_R[0] + 18, `rgba(244, 63, 94, ${hAlpha})`, 'rgba(244, 63, 94, 0)');
    }

    // Two luminous orbital tracks + tick dashes
    for (let i = 0; i < 2; i++) {
      const active = i === s.playerRing;
      ctx.save();
      ctx.strokeStyle =
        i === 0 && s.heat > 55
          ? 'rgba(244, 63, 94, 0.78)'
          : active
            ? 'rgba(56, 189, 248, 0.62)'
            : 'rgba(148, 163, 184, 0.22)';
      ctx.lineWidth = active ? 2.6 : 1.3;
      ctx.beginPath();
      ctx.arc(cx, cy, RING_R[i], 0, Math.PI * 2);
      ctx.stroke();

      // Subtle rotating orbital telemetry ticks
      ctx.strokeStyle = active ? 'rgba(186, 230, 253, 0.35)' : 'rgba(148, 163, 184, 0.14)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 14]);
      ctx.lineDashOffset = (i === 0 ? -1 : 1) * s.elapsed * 26;
      ctx.beginPath();
      ctx.arc(cx, cy, RING_R[i] + (i === 0 ? -5 : 5), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Faceted star shards & jagged flaming rotating meteors
    for (const e of s.entities) {
      const ex = cx + Math.cos(e.angle) * RING_R[e.ring];
      const ey = cy + Math.sin(e.angle) * RING_R[e.ring];
      if (e.kind === 'shard') {
        const pulse = 1 + Math.sin(s.elapsed * 7 + e.id) * 0.1;
        drawGlowCircle(ctx, ex, ey, 19 * pulse, 'rgba(56, 189, 248, 0.4)', 'rgba(56, 189, 248, 0)');
        ctx.save();
        ctx.translate(ex, ey);
        ctx.rotate(Math.sin(s.elapsed * 3 + e.id) * 0.22);
        drawFacetedGem(ctx, 0, 0, 10.5 * pulse, '#38BDF8', '#E0F2FE', '#0284C7');
        ctx.restore();
      } else {
        // Curved atmospheric entry flame tail along orbital tangent
        const ta1 = e.angle - Math.sign(e.omega) * 0.1;
        const ta2 = e.angle - Math.sign(e.omega) * 0.2;
        const tx1 = cx + Math.cos(ta1) * RING_R[e.ring];
        const ty1 = cy + Math.sin(ta1) * RING_R[e.ring];
        const tx2 = cx + Math.cos(ta2) * RING_R[e.ring];
        const ty2 = cy + Math.sin(ta2) * RING_R[e.ring];
        drawEnergyBeam(ctx, ex, ey, tx1, ty1, '#F97316', '#FEF08A', 6);
        drawEnergyBeam(ctx, tx1, ty1, tx2, ty2, 'rgba(244, 63, 94, 0.65)', '#FDBA74', 3);

        // Craggy rotating volcanic asteroid polygon
        ctx.save();
        ctx.translate(ex, ey);
        ctx.rotate(e.spin);
        ctx.fillStyle = '#4C0519';
        ctx.strokeStyle = '#FB923C';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        const verts = 8;
        for (let k = 0; k < verts; k++) {
          const va = (k * Math.PI * 2) / verts;
          const vr = 9.5 + ((e.id * 7 + k * 5) % 4) * 1.15;
          const vx = Math.cos(va) * vr;
          const vy = Math.sin(va) * vr;
          if (k === 0) ctx.moveTo(vx, vy);
          else ctx.lineTo(vx, vy);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Glowing magma fissure & craters
        ctx.strokeStyle = '#FDE047';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(-4, -3);
        ctx.lineTo(1, 1);
        ctx.lineTo(5, -2);
        ctx.stroke();
        ctx.fillStyle = '#881337';
        ctx.beginPath();
        ctx.arc(-3, 3.5, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Tapered glowing plasma exhaust ribbon behind player starfighter
    if (s.trail.length > 2) {
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 1; i < s.trail.length; i++) {
        const ratio = i / s.trail.length;
        ctx.strokeStyle =
          s.heat > 65
            ? `rgba(251, 113, 133, ${ratio * 0.65})`
            : `rgba(56, 189, 248, ${ratio * 0.65})`;
        ctx.lineWidth = 1.5 + ratio * 5.2;
        ctx.beginPath();
        ctx.moveTo(s.trail[i - 1].x, s.trail[i - 1].y);
        ctx.lineTo(s.trail[i].x, s.trail[i].y);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Twin-wing Starfighter craft with spring-bank tilt & thruster plume
    const px = cx + Math.cos(s.playerAngle) * s.visualR;
    const py = cy + Math.sin(s.playerAngle) * s.visualR;
    const bankTilt = Math.max(-0.55, Math.min(0.55, -s.radialVel * 0.0018));
    const hurtBlink = s.invuln > 0 && Math.sin(s.elapsed * Math.PI * 5) > 0;

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(s.playerAngle + Math.PI / 2 + bankTilt);

    // Thruster flame jet
    const jetLen = 8 + Math.sin(s.elapsed * 42) * 3.5;
    ctx.fillStyle = s.playerRing === 0 ? '#FDBA74' : '#7DD3FC';
    ctx.beginPath();
    ctx.moveTo(-6, -3.5);
    ctx.lineTo(-9 - jetLen, 0);
    ctx.lineTo(-6, 3.5);
    ctx.closePath();
    ctx.fill();

    // Swept cobalt side wings
    ctx.fillStyle = hurtBlink ? '#FCA5A5' : '#0284C7';
    ctx.beginPath();
    ctx.moveTo(4, 0);
    ctx.lineTo(-10, -12);
    ctx.lineTo(-12, -8);
    ctx.lineTo(-5, 0);
    ctx.lineTo(-12, 8);
    ctx.lineTo(-10, 12);
    ctx.closePath();
    ctx.fill();

    // Main pearl-titanium hull
    const hullGrad = ctx.createLinearGradient(-8, -7, 16, 7);
    hullGrad.addColorStop(0, hurtBlink ? '#FECDD3' : '#CBD5E1');
    hullGrad.addColorStop(0.5, '#FFFFFF');
    hullGrad.addColorStop(1, hurtBlink ? '#F43F5E' : '#94A3B8');
    ctx.fillStyle = hullGrad;
    ctx.beginPath();
    ctx.moveTo(17, 0);
    ctx.lineTo(-6, -7.5);
    ctx.lineTo(-3, 0);
    ctx.lineTo(-6, 7.5);
    ctx.closePath();
    ctx.fill();

    // Cyan glass canopy
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.ellipse(4.5, 0, 5.2, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#E0F2FE';
    ctx.beginPath();
    ctx.ellipse(5.5, -0.7, 2.4, 0.9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Solar heat-shield glow arc when on inner ring
    if (s.playerRing === 0 && s.heat > 25) {
      ctx.strokeStyle = `rgba(251, 146, 60, ${Math.min(0.9, s.heat / 100)})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(3, 0, 16, -0.8, 0.8);
      ctx.stroke();
    }
    ctx.restore();

    drawVignette(ctx, PACK_W, PACK_H, 0.34);

    // Solar Heat Gauge
    drawGaugeBar(ctx, 130, PACK_H - 22, 300, 9.5, s.heat / 100, s.heat > 70 ? '#F43F5E' : '#F59E0B');
    ctx.fillStyle = 'rgba(240, 247, 255, 0.82)';
    ctx.font = '700 10.5px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`NHIỆT MẶT TRỜI: ${Math.round(s.heat)}% · NHẢY VÒNG ĐỂ TẢN NHIỆT & LƯỚT SÁT NÚT`, PACK_W / 2, PACK_H - 27);
  },
  getHud: (s) => ({
    score: s.score,
    combo: s.combo,
    lives: s.lives,
    maxLives: s.maxLives,
    metricLabel: 'Nhiệt mặt trời',
    metricValue: `${Math.round(s.heat)}%`,
    dangerText: s.heat > 70 ? 'Quá nhiệt!' : undefined,
  }),
};

/* ============================================================================
 * #4. LƯỚI SÉT ĐỔI PHA (Phase Grid)
 * ========================================================================== */
interface PhaseBeam {
  id: number;
  axis: 'x' | 'y';
  pos: number;
  vel: number;
  phase: 0 | 1; // 0 cyan, 1 crimson
}

interface PhaseState extends Pack30BaseState {
  px: number;
  py: number;
  phase: 0 | 1;
  beams: PhaseBeam[];
  gem: { x: number; y: number; phase: 0 | 1 };
  spawnTimer: number;
  invuln: number;
  nextId: number;
  trail: Array<{ x: number; y: number; phase: 0 | 1 }>;
  phasePulse: number;
  gemSpawnAnim: number;
}

export const phaseGridGame: Pack30GameDef<PhaseState> = {
  id: 'phase-grid',
  number: 4,
  title: 'Lưới Sét Đổi Pha',
  category: 'action',
  categoryLabel: 'Sinh tồn',
  difficulty: 'Cao thủ',
  rule5s: 'Di chuyển ăn ngọc cùng màu và xuyên qua tia sét CÙNG PHA mà không mất máu.',
  twist: 'Nhấn Space / Click để đảo pha Lam ↔ Đỏ ngay lập tức — chạm tia khác màu sẽ bị giật mất 1 tim!',
  controlsPc: 'WASD / Chuột di chuyển · Space / Click đảo pha',
  controlsMobile: 'Chạm kéo di chuyển · Nút Đảo Pha',
  theme: 'dark',
  bgHex: '#0D111A',
  surfaceHex: '#171E2E',
  borderHex: '#2F3D5C',
  accentHex: '#22D3EE',
  textHex: '#F3F7FF',
  mutedHex: '#93A6C7',
  mobilePad: 'dpad',
  actionLabel: 'Đảo Pha',
  init: (rng) => ({
    score: 0,
    combo: 0,
    lives: 3,
    maxLives: 3,
    over: false,
    overReason: '',
    rng,
    elapsed: 0,
    px: PACK_W / 2,
    py: PACK_H / 2,
    phase: 0,
    beams: [{ id: 1, axis: 'x', pos: 24, vel: 115, phase: 1 }],
    gem: { x: 400, y: 150, phase: 0 },
    spawnTimer: 1.5,
    invuln: 0,
    nextId: 2,
    trail: [],
    phasePulse: 0,
    gemSpawnAnim: 0,
  }),
  step: (s, dt, input, juice, audio) => {
    s.elapsed += dt;
    if (s.invuln > 0) s.invuln = Math.max(0, s.invuln - dt);
    if (s.phasePulse > 0) s.phasePulse = Math.max(0, s.phasePulse - dt * 3.8);
    if (s.gemSpawnAnim > 0) s.gemSpawnAnim = Math.max(0, s.gemSpawnAnim - dt * 3.2);

    if (input.justPressed.has('Space') || input.justClicked) {
      s.phase = s.phase === 0 ? 1 : 0;
      s.phasePulse = 1;
      const pCol = s.phase === 0 ? '#22D3EE' : '#FB7185';
      juice.ring(s.px, s.py, pCol, 52);
      juice.sparkBurst(s.px, s.py, pCol, 10, 185, 0);
      juice.addZoom(0.012);
      audio.playTap(s.phase === 0 ? 520 : 340);
    }

    let vx = (input.keys.has('ArrowRight') || input.keys.has('KeyD') ? 1 : 0) -
      (input.keys.has('ArrowLeft') || input.keys.has('KeyA') ? 1 : 0);
    let vy = (input.keys.has('ArrowDown') || input.keys.has('KeyS') ? 1 : 0) -
      (input.keys.has('ArrowUp') || input.keys.has('KeyW') ? 1 : 0);
    if (vx === 0 && vy === 0 && input.pointerDown) {
      const dx = input.pointerX - s.px;
      const dy = input.pointerY - s.py;
      const d = Math.hypot(dx, dy);
      if (d > 8) {
        vx = dx / d;
        vy = dy / d;
      }
    }
    const len = Math.hypot(vx, vy);
    if (len > 0) {
      s.px = Math.max(20, Math.min(PACK_W - 20, s.px + (vx / len) * 235 * dt));
      s.py = Math.max(20, Math.min(PACK_H - 20, s.py + (vy / len) * 235 * dt));
    }

    s.trail.push({ x: s.px, y: s.py, phase: s.phase });
    if (s.trail.length > 14) s.trail.shift();

    // Collect matching phase crystal
    if (Math.hypot(s.gem.x - s.px, s.gem.y - s.py) < 25 && s.gem.phase === s.phase) {
      s.combo += 1;
      const pts = 55 + Math.min(90, s.combo * 12);
      s.score += pts;
      const col = s.phase === 0 ? '#22D3EE' : '#FB7185';
      juice.starBurst(s.gem.x, s.gem.y, col, 14, 210);
      juice.ring(s.gem.x, s.gem.y, col, 54);
      juice.addZoom(0.016);
      juice.popup(s.gem.x, s.gem.y - 12, `+${pts}`, '#FFF');
      audio.playScore(s.combo);
      s.gem = {
        x: 56 + s.rng() * (PACK_W - 112),
        y: 56 + s.rng() * (PACK_H - 112),
        phase: (s.rng() < 0.5 ? 0 : 1) as 0 | 1,
      };
      s.gemSpawnAnim = 1;
    }

    // Spawn sweeping phase lasers
    s.spawnTimer -= dt;
    if (s.spawnTimer <= 0 && s.beams.length < 5) {
      s.spawnTimer = Math.max(0.85, 1.85 - s.elapsed * 0.02);
      const axis = s.rng() < 0.5 ? 'x' : 'y';
      const fromStart = s.rng() < 0.5;
      const spd = 115 + Math.min(130, s.elapsed * 2.5);
      s.beams.push({
        id: s.nextId++,
        axis,
        pos: fromStart ? -10 : (axis === 'x' ? PACK_W : PACK_H) + 10,
        vel: fromStart ? spd : -spd,
        phase: (s.rng() < 0.5 ? 0 : 1) as 0 | 1,
      });
    }

    s.beams = s.beams.filter((b) => {
      b.pos += b.vel * dt;
      const limit = b.axis === 'x' ? PACK_W : PACK_H;
      if (b.pos < -24 || b.pos > limit + 24) return false;
      const hitDist = b.axis === 'x' ? Math.abs(b.pos - s.px) : Math.abs(b.pos - s.py);
      if (hitDist < 14 && b.phase !== s.phase && s.invuln <= 0) {
        s.lives -= 1;
        s.combo = 0;
        s.invuln = 1.05;
        juice.addShake(12);
        juice.addHitstop(0.045);
        juice.sparkBurst(s.px, s.py, '#FB7185', 18, 250, 0);
        juice.addFlash('#FB7185', 0.3);
        audio.playHurt();
        if (s.lives <= 0) {
          s.over = true;
          s.overReason = 'Lõi năng lượng bị đoản mạch bởi tia sét trái pha!';
        }
      }
      return true;
    });
  },
  render: (ctx, s) => {
    const isCyan = s.phase === 0;
    const pCol = isCyan ? '#22D3EE' : '#FB7185';
    const bg = ctx.createRadialGradient(s.px, s.py, 26, PACK_W / 2, PACK_H / 2, 360);
    bg.addColorStop(0, isCyan ? '#10253A' : '#2C1225');
    bg.addColorStop(0.55, isCyan ? '#0B1626' : '#180B18');
    bg.addColorStop(1, '#060911');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, PACK_W, PACK_H);

    // Subtle breathing circuit matrix with glowing intersection nodes
    ctx.strokeStyle = isCyan ? 'rgba(56, 189, 248, 0.08)' : 'rgba(251, 113, 133, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 40; x < PACK_W; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, PACK_H);
      ctx.stroke();
    }
    for (let y = 40; y < PACK_H; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(PACK_W, y);
      ctx.stroke();
    }
    for (let x = 40; x < PACK_W; x += 80) {
      for (let y = 40; y < PACK_H; y += 80) {
        const pulse = 0.14 + 0.16 * Math.sin(s.elapsed * 2.8 + x * 0.02 + y * 0.03);
        ctx.fillStyle = isCyan ? `rgba(56, 189, 248, ${pulse})` : `rgba(251, 113, 133, ${pulse})`;
        ctx.beginPath();
        ctx.arc(x, y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Ambient rising phase motes
    drawFloatingEmbers(ctx, PACK_W, PACK_H, s.elapsed, 16, pCol, 4);

    // Sweeping luminous phase lasers with mounted edge rail emitters & crackling arcs
    for (const b of s.beams) {
      const col = b.phase === 0 ? '#22D3EE' : '#FB7185';
      const safe = b.phase === s.phase;

      // Edge emitter pylons
      ctx.save();
      ctx.fillStyle = safe ? 'rgba(148, 163, 184, 0.35)' : col;
      if (b.axis === 'x') {
        ctx.fillRect(b.pos - 6, 0, 12, 7);
        ctx.fillRect(b.pos - 6, PACK_H - 7, 12, 7);
      } else {
        ctx.fillRect(0, b.pos - 6, 7, 12);
        ctx.fillRect(PACK_W - 7, b.pos - 6, 7, 12);
      }
      ctx.restore();

      if (safe) {
        // Safe same-phase harmonic guide beam (ghostly dashed phase-pass)
        ctx.save();
        ctx.strokeStyle = col;
        ctx.globalAlpha = 0.24 + 0.08 * Math.sin(s.elapsed * 8 + b.id);
        ctx.lineWidth = 2.6;
        ctx.setLineDash([10, 8]);
        ctx.lineDashOffset = -s.elapsed * 42;
        ctx.beginPath();
        if (b.axis === 'x') { ctx.moveTo(b.pos, 0); ctx.lineTo(b.pos, PACK_H); }
        else { ctx.moveTo(0, b.pos); ctx.lineTo(PACK_W, b.pos); }
        ctx.stroke();
        ctx.restore();
      } else {
        // Lethal opposite-phase plasma & jagged electric discharge
        if (b.axis === 'x') {
          drawEnergyBeam(ctx, b.pos, 0, b.pos, PACK_H, col, '#FFFFFF', 5.5);
          drawLightningArc(ctx, b.pos, 0, b.pos, PACK_H, col, '#FFFFFF', 2.2, s.elapsed * 14 + b.id);
          drawGlowCircle(ctx, b.pos, 4, 18, col + '99', 'rgba(0,0,0,0)');
          drawGlowCircle(ctx, b.pos, PACK_H - 4, 18, col + '99', 'rgba(0,0,0,0)');
        } else {
          drawEnergyBeam(ctx, 0, b.pos, PACK_W, b.pos, col, '#FFFFFF', 5.5);
          drawLightningArc(ctx, 0, b.pos, PACK_W, b.pos, col, '#FFFFFF', 2.2, s.elapsed * 14 + b.id);
          drawGlowCircle(ctx, 4, b.pos, 18, col + '99', 'rgba(0,0,0,0)');
          drawGlowCircle(ctx, PACK_W - 4, b.pos, 18, col + '99', 'rgba(0,0,0,0)');
        }
      }
    }

    // Faceted target phase crystal with rotating arcane seal & spring spawn scale
    const gCol = s.gem.phase === 0 ? '#22D3EE' : '#FB7185';
    const gLight = s.gem.phase === 0 ? '#CFFAFE' : '#FFE4E6';
    const gDark = s.gem.phase === 0 ? '#0E7490' : '#BE123C';
    const gemBob = Math.sin(s.elapsed * 4.5) * 3.5;
    const gemScale = 1 + Math.sin(s.gemSpawnAnim * Math.PI) * 0.42;
    drawMagicCircle(ctx, s.gem.x, s.gem.y, 24, s.elapsed * 1.4, gCol, s.gem.phase === s.phase ? 0.65 : 0.28);
    drawGlowCircle(ctx, s.gem.x, s.gem.y + gemBob, 28 + Math.sin(s.elapsed * 6) * 4, gCol + '55', 'rgba(0,0,0,0)');
    ctx.save();
    ctx.translate(s.gem.x, s.gem.y + gemBob);
    ctx.scale(gemScale, gemScale);
    drawFacetedGem(ctx, 0, 0, 14, gCol, gLight, gDark);
    ctx.restore();

    // Luminous tapered motion trail behind player core
    if (s.trail.length > 2) {
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 1; i < s.trail.length; i++) {
        const ratio = i / s.trail.length;
        const tCol = s.trail[i].phase === 0 ? `rgba(34, 211, 238, ${ratio * 0.45})` : `rgba(251, 113, 133, ${ratio * 0.45})`;
        ctx.strokeStyle = tCol;
        ctx.lineWidth = 2 + ratio * 10;
        ctx.beginPath();
        ctx.moveTo(s.trail[i - 1].x, s.trail[i - 1].y);
        ctx.lineTo(s.trail[i].x, s.trail[i].y);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Player phase core with double counter-rotating orbital shields & phase-shift squash pulse
    const hurtBlink = s.invuln > 0 && Math.sin(s.elapsed * Math.PI * 5) > 0;
    const coreScale = 1 + s.phasePulse * 0.28;
    drawGlowCircle(ctx, s.px, s.py, 36 + s.phasePulse * 14, pCol + '55', 'rgba(0,0,0,0)');
    ctx.save();
    ctx.translate(s.px, s.py);
    ctx.scale(coreScale, coreScale);

    // Outer orbital arcs
    ctx.save();
    ctx.rotate(s.elapsed * 3.8);
    ctx.strokeStyle = hurtBlink ? '#FFFFFF' : pCol;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, 19, 0, Math.PI * 0.65);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 19, Math.PI, Math.PI * 1.65);
    ctx.stroke();
    ctx.restore();

    // Inner counter-rotating hexagonal lock ring
    ctx.save();
    ctx.rotate(-s.elapsed * 2.6);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const rx = Math.cos(a) * 14;
      const ry = Math.sin(a) * 14;
      if (i === 0) ctx.moveTo(rx, ry);
      else ctx.lineTo(rx, ry);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    // Glossy core orb
    const cg = ctx.createRadialGradient(-4, -4, 2, 0, 0, 12);
    cg.addColorStop(0, '#FFFFFF');
    cg.addColorStop(0.45, hurtBlink ? '#FCA5A5' : pCol);
    cg.addColorStop(1, isCyan ? '#0E7490' : '#9F1239');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(0, 0, 11.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    drawVignette(ctx, PACK_W, PACK_H, 0.32);
  },
  getHud: (s) => ({
    score: s.score,
    combo: s.combo,
    lives: s.lives,
    maxLives: s.maxLives,
    metricLabel: 'Pha hiện tại',
    metricValue: s.phase === 0 ? 'LAM (Cyan)' : 'ĐỎ (Crimson)',
  }),
};

/* ============================================================================
 * #5. KHIÊN GƯƠNG HẤP THỤ (Mirror Shield)
 * ========================================================================== */
interface EnergyBolt {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  heavy: boolean;
}

interface MirrorShieldState extends Pack30BaseState {
  shieldAngle: number;
  charge: number; // 0..100
  bolts: EnergyBolt[];
  spawnTimer: number;
  nextId: number;
  blocked: number;
  lastPointerX: number;
  lastPointerY: number;
}

export const mirrorShieldGame: Pack30GameDef<MirrorShieldState> = {
  id: 'mirror-shield',
  number: 5,
  title: 'Khiên Gương Hấp Thụ',
  category: 'action',
  categoryLabel: 'Hành động',
  difficulty: 'Thử thách',
  rule5s: 'Xoay khiên gương quanh lõi ngọc trung tâm để chặn mọi tia năng lượng lao vào.',
  twist: 'Đỡ đạn nạp đầy 100% tụ năng — bấm Space phóng Xung Phản Xạ quét sạch toàn bộ đạn trên màn hình!',
  controlsPc: 'Di chuột hoặc A/D xoay khiên · Space / Click phóng xung',
  controlsMobile: 'Chạm xoay hướng khiên · Nút Phóng Xung',
  theme: 'dark',
  bgHex: '#0F191E',
  surfaceHex: '#182830',
  borderHex: '#2E4C59',
  accentHex: '#34D399',
  textHex: '#ECFDF5',
  mutedHex: '#8FB5B8',
  mobilePad: 'lr-action',
  actionLabel: 'Phóng Xung',
  init: (rng) => ({
    score: 0,
    combo: 0,
    lives: 4,
    maxLives: 4,
    over: false,
    overReason: '',
    rng,
    elapsed: 0,
    shieldAngle: -Math.PI / 2,
    charge: 35,
    bolts: [],
    spawnTimer: 0.7,
    nextId: 1,
    blocked: 0,
    lastPointerX: PACK_W / 2,
    lastPointerY: PACK_H / 2,
  }),
  step: (s, dt, input, juice, audio) => {
    s.elapsed += dt;
    const cx = PACK_W / 2;
    const cy = PACK_H / 2;

    const kDir = (input.keys.has('ArrowRight') || input.keys.has('KeyD') ? 1 : 0) -
      (input.keys.has('ArrowLeft') || input.keys.has('KeyA') ? 1 : 0);
    const pointerMoved =
      Math.hypot(input.pointerX - s.lastPointerX, input.pointerY - s.lastPointerY) > 1.5;
    if (kDir !== 0) {
      s.shieldAngle = (s.shieldAngle + kDir * 4.4 * dt) % (Math.PI * 2);
    } else if (
      (pointerMoved || input.pointerDown || input.justClicked) &&
      Math.hypot(input.pointerX - cx, input.pointerY - cy) > 4
    ) {
      s.shieldAngle = Math.atan2(input.pointerY - cy, input.pointerX - cx);
    }
    s.lastPointerX = input.pointerX;
    s.lastPointerY = input.pointerY;

    // Nova pulse when charge >= 100
    if ((input.justPressed.has('Space') || input.justClicked) && s.charge >= 100) {
      s.charge = 0;
      const cleared = s.bolts.length;
      s.bolts = [];
      s.score += 120 + cleared * 35;
      juice.ring(cx, cy, '#34D399', 230);
      juice.addShake(8);
      juice.addHitstop(0.045);
      juice.popup(cx, cy - 36, `QUÉT SẠCH +${120 + cleared * 35}`, '#6EE7B7');
      audio.playFanfare();
    }

    // Spawn incoming bolts from all angles
    s.spawnTimer -= dt;
    if (s.spawnTimer <= 0) {
      s.spawnTimer = Math.max(0.36, 0.96 - s.elapsed * 0.013);
      const a = s.rng() * Math.PI * 2;
      const heavy = s.rng() < 0.25;
      const spd = (heavy ? 128 : 158) + Math.min(125, s.elapsed * 2.1);
      const r = 275;
      s.bolts.push({
        id: s.nextId++,
        x: cx + Math.cos(a) * r,
        y: cy + Math.sin(a) * r,
        vx: -Math.cos(a) * spd,
        vy: -Math.sin(a) * spd,
        heavy,
      });
    }

    s.bolts = s.bolts.filter((b) => {
      if (s.over) return true;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      const dx = b.x - cx;
      const dy = b.y - cy;
      const dist = Math.hypot(dx, dy);

      // Shield interception band at radius ~54
      if (dist <= 62 && dist >= 40) {
        const boltAngle = Math.atan2(dy, dx);
        const diff = ((((boltAngle - s.shieldAngle + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;
        if (Math.abs(diff) <= 0.68) {
          s.blocked += 1;
          s.combo += 1;
          s.charge = Math.min(100, s.charge + (b.heavy ? 24 : 15));
          const pts = (b.heavy ? 50 : 30) + Math.min(50, s.combo * 5);
          s.score += pts;
          juice.burst(b.x, b.y, '#34D399', 10, 150, 0);
          audio.playScore(s.combo);
          return false;
        }
      }

      // Core impact
      if (dist <= 24) {
        s.lives = Math.max(0, s.lives - 1);
        s.combo = 0;
        juice.addShake(11);
        juice.addFlash('#F43F5E', 0.3);
        juice.burst(b.x, b.y, '#F43F5E', 16, 170, 0);
        audio.playHurt();
        if (s.lives <= 0) {
          s.over = true;
          s.overReason = 'Lõi Ngọc trung tâm đã bị phá vỡ!';
        }
        return false;
      }
      return true;
    });
  },
  render: (ctx, s) => {
    const cx = PACK_W / 2;
    const cy = PACK_H / 2;
    const bg = ctx.createRadialGradient(cx, cy, 24, cx, cy, 340);
    bg.addColorStop(0, '#12292E');
    bg.addColorStop(0.6, '#0C181E');
    bg.addColorStop(1, '#070E12');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, PACK_W, PACK_H);

    // Runic sanctuary rings
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.14)';
    ctx.lineWidth = 1.5;
    for (const r of [54, 118, 186]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Central faceted Jade Crystal Core
    drawGlowCircle(ctx, cx, cy, s.charge >= 100 ? 64 : 44, s.charge >= 100 ? 'rgba(253, 224, 71, 0.32)' : 'rgba(16, 185, 129, 0.34)', 'rgba(0,0,0,0)');
    drawFacetedGem(
      ctx,
      cx,
      cy,
      24,
      s.charge >= 100 ? '#FACC15' : '#10B981',
      s.charge >= 100 ? '#FEF9C3' : '#A7F3D0',
      s.charge >= 100 ? '#B45309' : '#047857',
    );

    // Specular Mirror Shield Arc (outer aura + metallic rim + bright glass highlight)
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = s.charge >= 100 ? 'rgba(253, 224, 71, 0.32)' : 'rgba(52, 211, 153, 0.28)';
    ctx.lineWidth = 17;
    ctx.beginPath();
    ctx.arc(cx, cy, 54, s.shieldAngle - 0.68, s.shieldAngle + 0.68);
    ctx.stroke();

    ctx.strokeStyle = s.charge >= 100 ? '#FDE047' : '#34D399';
    ctx.lineWidth = 8.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 54, s.shieldAngle - 0.65, s.shieldAngle + 0.65);
    ctx.stroke();

    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(cx, cy, 56, s.shieldAngle - 0.52, s.shieldAngle + 0.52);
    ctx.stroke();
    ctx.restore();

    // Incoming energy bolts with glowing comet tails
    for (const b of s.bolts) {
      const col = b.heavy ? '#F59E0B' : '#FB7185';
      const spd = Math.max(1, Math.hypot(b.vx, b.vy));
      const tx = b.x - (b.vx / spd) * (b.heavy ? 28 : 20);
      const ty = b.y - (b.vy / spd) * (b.heavy ? 28 : 20);
      drawEnergyBeam(ctx, b.x, b.y, tx, ty, col, '#FFFBEB', b.heavy ? 5.5 : 3.5);
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.heavy ? 5.5 : 3.8, 0, Math.PI * 2);
      ctx.fill();
    }

    drawGaugeBar(ctx, 140, PACK_H - 22, 280, 9, s.charge / 100, s.charge >= 100 ? '#FDE047' : '#34D399');
    ctx.fillStyle = s.charge >= 100 ? '#FDE047' : 'rgba(236, 253, 245, 0.72)';
    ctx.font = '800 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      s.charge >= 100 ? 'TỤ NĂNG ĐẦY 100% — NHẤN [SPACE] QUÉT SẠCH!' : `TỤ NĂNG XUNG: ${Math.round(s.charge)}%`,
      PACK_W / 2,
      PACK_H - 27,
    );
  },
  getHud: (s) => ({
    score: s.score,
    combo: s.combo,
    lives: s.lives,
    maxLives: s.maxLives,
    metricLabel: 'Tụ năng xung',
    metricValue: s.charge >= 100 ? 'ĐẦY [Space]' : `${Math.round(s.charge)}%`,
  }),
};

export const ACTION_PACK: Pack30GameDef[] = [
  parryBladeGame as unknown as Pack30GameDef,
  shadowLanternGame as unknown as Pack30GameDef,
  orbitPulseGame as unknown as Pack30GameDef,
  phaseGridGame as unknown as Pack30GameDef,
  mirrorShieldGame as unknown as Pack30GameDef,
];
