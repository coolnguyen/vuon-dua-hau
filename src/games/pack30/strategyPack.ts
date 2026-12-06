import {
  drawAtmosphericMist,
  drawBeveledTile,
  drawEnergyBeam,
  drawFacetedGem,
  drawFlame,
  drawGaugeBar,
  drawGlowCircle,
  drawLightningArc,
  drawPaperGrain,
  drawPineCanopy,
  drawVignette,
} from '../../core/gfx';
import { PACK_H, PACK_W, type Pack30BaseState, type Pack30GameDef } from './types';

/* ============================================================================
 * #11. THÁP NGỌC CỘNG HƯỞNG (Resonance Towers)
 * ========================================================================== */
interface ResTower {
  id: number;
  x: number;
  y: number;
  cd: number;
  level: 1 | 2 | 3;
}

interface ResEnemy {
  id: number;
  pathIdx: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  speed: number;
  kind: 'imp' | 'beetle' | 'golem';
  bounty: number;
}

interface ResonanceState extends Pack30BaseState {
  gold: number;
  slots: Array<{ x: number; y: number; built: boolean }>;
  towers: ResTower[];
  enemies: ResEnemy[];
  zaps: Array<{ x1: number; y1: number; x2: number; y2: number; life: number; color: string; seed: number }>;
  spawnTimer: number;
  spawnedCount: number;
  stormCd: number;
  nextId: number;
  wave: number;
  hoverSlotIdx: number;
}

const TD_PATH: Array<[number, number]> = [
  [20, 96], [430, 96], [430, 220], [120, 220], [120, 344], [520, 344],
];

const TD_SLOTS: Array<[number, number]> = [
  [160, 158], [280, 158], [360, 158],
  [200, 282], [320, 282], [440, 282],
  [240, 46], [360, 392],
];

const VALLEY_PINES: Array<[number, number, number]> = [
  [36, 36, 22], [92, 34, 18], [496, 44, 24], [532, 92, 20],
  [520, 168, 22], [44, 188, 21], [38, 280, 24], [48, 396, 22],
  [158, 404, 18], [486, 406, 20],
];

/** Exact shortest Euclidean distance from point (px, py) to line segment (x1, y1)-(x2, y2). */
export function pointToSegmentDist(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const lenSq = vx * vx + vy * vy;
  if (lenSq <= 1e-6) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * vx + (py - y1) * vy) / lenSq));
  const projX = x1 + t * vx;
  const projY = y1 + t * vy;
  return Math.hypot(px - projX, py - projY);
}

function enemyProgressScore(e: ResEnemy): number {
  const wp = TD_PATH[Math.min(e.pathIdx, TD_PATH.length - 1)];
  const distToNext = Math.hypot(wp[0] - e.x, wp[1] - e.y);
  return e.pathIdx * 1000 - distToNext;
}

function getUpgradeCost(level: 1 | 2 | 3): number {
  return level === 1 ? 45 : level === 2 ? 70 : 0;
}

export const resonanceTowersGame: Pack30GameDef<ResonanceState> = {
  id: 'resonance-towers',
  number: 11,
  title: 'Tháp Ngọc Cộng Hưởng',
  category: 'strategy',
  categoryLabel: 'Chiến thuật',
  difficulty: 'Thử thách',
  rule5s: 'Nhấp bệ trống dựng Tháp (35g), nhấp tháp cũ để Nâng Cấp (45g/70g) và bấm Space gọi Sấm Ngọc!',
  twist: 'Hai tháp gần nhau (<145px) nối tia Laze Cộng Hưởng — nâng cấp tháp đổi tia sang Lam/Vàng đốt xuyên Giáp Đá!',
  controlsPc: 'Nhấp bệ xây/nâng cấp tháp · Space gọi Sấm Ngọc (hồi 14s)',
  controlsMobile: 'Chạm bệ đá để xây hoặc nâng cấp tháp',
  theme: 'dark',
  bgHex: '#101A17',
  surfaceHex: '#192924',
  borderHex: '#2F4F44',
  accentHex: '#34D399',
  textHex: '#ECFDF5',
  mutedHex: '#93B8AC',
  mobilePad: 'tap-only',
  init: (rng) => ({
    score: 0,
    combo: 0,
    lives: 5,
    maxLives: 5,
    over: false,
    overReason: '',
    rng,
    elapsed: 0,
    gold: 75,
    slots: TD_SLOTS.map(([x, y]) => ({ x, y, built: false })),
    towers: [],
    enemies: [],
    zaps: [],
    spawnTimer: 1.0,
    spawnedCount: 0,
    stormCd: 0,
    nextId: 1,
    wave: 1,
    hoverSlotIdx: -1,
  }),
  step: (s, dt, input, juice, audio) => {
    s.elapsed += dt;
    s.wave = 1 + Math.floor(s.elapsed / 16);
    if (s.stormCd > 0) s.stormCd = Math.max(0, s.stormCd - dt);

    // Track hovered slot (both empty slots & upgradeable towers!)
    s.hoverSlotIdx = -1;
    for (let i = 0; i < s.slots.length; i++) {
      const slot = s.slots[i];
      if (Math.hypot(input.pointerX - slot.x, input.pointerY - slot.y) < 30) {
        s.hoverSlotIdx = i;
        break;
      }
    }

    // Active Skill: Jade Chain Lightning ([Space] every 14s)
    if (input.justPressed.has('Space') && s.stormCd <= 0 && s.enemies.length > 0) {
      s.stormCd = 14;
      const sorted = [...s.enemies].sort((a, b) => enemyProgressScore(b) - enemyProgressScore(a));
      const targets = sorted.slice(0, 3);
      let prevX = 516;
      let prevY = 344;
      for (const e of targets) {
        e.hp -= 2.5 + s.wave * 0.25;
        s.zaps.push({
          x1: prevX,
          y1: prevY,
          x2: e.x,
          y2: e.y,
          life: 0.28,
          color: '#38BDF8',
          seed: s.nextId++,
        });
        juice.sparkBurst(e.x, e.y, '#7DD3FC', 12, 200, 0);
        prevX = e.x;
        prevY = e.y;
      }
      juice.addShake(7);
      juice.addFlash('#38BDF8', 0.16);
      juice.popup(targets[0].x, targets[0].y - 18, 'SẤM NGỌC!', '#7DD3FC');
      audio.playParry();
    }

    // Click slot to build Lv1 tower OR click existing tower to upgrade Lv2/Lv3!
    if (input.justClicked) {
      for (const slot of s.slots) {
        if (Math.hypot(input.pointerX - slot.x, input.pointerY - slot.y) < 28) {
          if (!slot.built && s.gold >= 35) {
            slot.built = true;
            s.gold -= 35;
            s.towers.push({ id: s.nextId++, x: slot.x, y: slot.y, cd: 0, level: 1 });
            juice.ring(slot.x, slot.y, '#34D399', 44);
            juice.sparkBurst(slot.x, slot.y, '#6EE7B7', 10, 140, 0);
            audio.playParry();
          } else if (slot.built) {
            const tower = s.towers.find((t) => t.x === slot.x && t.y === slot.y);
            if (tower && tower.level < 3) {
              const cost = getUpgradeCost(tower.level);
              if (s.gold >= cost) {
                s.gold -= cost;
                tower.level = (tower.level + 1) as 2 | 3;
                const col = tower.level === 3 ? '#FACC15' : '#38BDF8';
                juice.ring(slot.x, slot.y, col, 54);
                juice.sparkBurst(slot.x, slot.y, col, 16, 180, 0);
                juice.popup(slot.x, slot.y - 18, `THÁP CẤP ${tower.level}!`, col);
                audio.playFanfare();
              }
            }
          }
          break;
        }
      }
    }

    // Spawn 3 distinct enemy archetypes along valley path
    s.spawnTimer -= dt;
    if (s.spawnTimer <= 0) {
      s.spawnTimer = Math.max(0.52, 1.62 - s.elapsed * 0.02);
      s.spawnedCount += 1;
      const isGolem = s.spawnedCount % 5 === 0;
      const isBeetle = !isGolem && s.spawnedCount % 3 === 0;
      const baseHp = 2.4 + Math.floor(s.elapsed / 8) * 1.15;
      const hp = isGolem ? baseHp * 2.6 : isBeetle ? Math.max(1.6, baseHp * 0.78) : baseHp;
      const speed =
        (isGolem ? 48 : isBeetle ? 104 : 74) + Math.min(isGolem ? 36 : 68, s.elapsed * 0.95);
      s.enemies.push({
        id: s.nextId++,
        pathIdx: 1,
        x: TD_PATH[0][0],
        y: TD_PATH[0][1],
        hp,
        maxHp: hp,
        speed,
        kind: isGolem ? 'golem' : isBeetle ? 'beetle' : 'imp',
        bounty: isGolem ? 30 : isBeetle ? 15 : 13,
      });
    }

    // Move enemies
    const alive: ResEnemy[] = [];
    for (const e of s.enemies) {
      const target = TD_PATH[e.pathIdx];
      const dx = target[0] - e.x;
      const dy = target[1] - e.y;
      const d = Math.hypot(dx, dy);
      if (d <= e.speed * dt + 2) {
        e.x = target[0];
        e.y = target[1];
        e.pathIdx += 1;
        if (e.pathIdx >= TD_PATH.length) {
          s.lives = Math.max(0, s.lives - (e.kind === 'golem' ? 2 : 1));
          s.combo = 0;
          juice.addShake(10);
          juice.addFlash('#EF4444', 0.28);
          audio.playHurt();
          if (s.lives <= 0) {
            s.lives = 0;
            s.over = true;
            s.overReason = 'Quái vật đã chọc thủng cổng thành ngọc!';
            s.enemies = alive;
            return;
          }
          continue;
        }
      } else {
        e.x += (dx / d) * e.speed * dt;
        e.y += (dy / d) * e.speed * dt;
      }
      alive.push(e);
    }
    s.enemies = alive;

    // Towers target the furthest-along-path ("First") enemy within range (scaled by level)
    for (const t of s.towers) {
      t.cd -= dt;
      const range = t.level === 3 ? 162 : t.level === 2 ? 148 : 135;
      if (t.cd <= 0 && s.enemies.length > 0) {
        let target: ResEnemy | null = null;
        let bestProg = -Infinity;
        for (const e of s.enemies) {
          if (Math.hypot(e.x - t.x, e.y - t.y) <= range) {
            const prog = enemyProgressScore(e);
            if (prog > bestProg) {
              bestProg = prog;
              target = e;
            }
          }
        }
        if (target) {
          t.cd = t.level === 3 ? 0.44 : t.level === 2 ? 0.56 : 0.72;
          target.hp -= t.level === 3 ? 2.9 : t.level === 2 ? 2.0 : 1.35;
          s.zaps.push({
            x1: t.x,
            y1: t.y - 4,
            x2: target.x,
            y2: target.y,
            life: 0.16,
            color: t.level === 3 ? '#FACC15' : t.level === 2 ? '#38BDF8' : '#A7F3D0',
            seed: s.nextId++,
          });
          audio.playTap(t.level === 3 ? 680 : t.level === 2 ? 620 : 560);
        }
      }
    }

    // Exact point-to-segment resonance laser damage between paired towers (<145px), supercharged by tower levels!
    const sparkProb = 1 - Math.exp(-16 * dt);
    for (let i = 0; i < s.towers.length; i++) {
      for (let j = i + 1; j < s.towers.length; j++) {
        const a = s.towers[i];
        const b = s.towers[j];
        if (Math.hypot(a.x - b.x, a.y - b.y) <= 145) {
          const avgLvl = (a.level + b.level) * 0.5;
          const dps = avgLvl >= 2.5 ? 4.4 : avgLvl >= 1.5 ? 3.2 : 2.15;
          for (const e of s.enemies) {
            if (pointToSegmentDist(e.x, e.y, a.x, a.y, b.x, b.y) <= 22) {
              e.hp -= dps * dt;
              if (s.rng() < sparkProb) {
                juice.sparkBurst(e.x, e.y, avgLvl >= 2.5 ? '#FDE047' : '#6EE7B7', 2, 95, 0);
              }
            }
          }
        }
      }
    }

    s.enemies = s.enemies.filter((e) => {
      if (e.hp <= 0) {
        s.gold += e.bounty;
        s.combo += 1;
        const pts = (e.kind === 'golem' ? 95 : e.kind === 'beetle' ? 45 : 35) + Math.min(45, s.combo * 4);
        s.score += pts;
        juice.sparkBurst(e.x, e.y, e.kind === 'golem' ? '#FDE047' : '#34D399', e.kind === 'golem' ? 16 : 9, 160, 0);
        if (e.kind === 'golem') {
          juice.popup(e.x, e.y - 12, `+${e.bounty}g CỰ THẠCH!`, '#FDE047');
        }
        audio.playScore(s.combo);
        return false;
      }
      return true;
    });

    s.zaps = s.zaps.filter((z) => {
      z.life -= dt;
      return z.life > 0;
    });
  },
  render: (ctx, s) => {
    // Lush enchanted dark-moss valley gradient
    const bg = ctx.createRadialGradient(PACK_W * 0.5, PACK_H * 0.45, 30, PACK_W * 0.5, PACK_H * 0.5, 365);
    bg.addColorStop(0, '#1B342B');
    bg.addColorStop(1, '#0A1411');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, PACK_W, PACK_H);

    // Shimmering turquoise mountain brook winding vertically beneath the valley bridges
    ctx.save();
    ctx.strokeStyle = '#0F4C5C';
    ctx.lineWidth = 34;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(246, -10);
    ctx.bezierCurveTo(212, 130, 290, 260, 254, PACK_H + 10);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
    ctx.lineWidth = 18;
    ctx.stroke();

    // Animated water ripples flowing downstream
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.35)';
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 18]);
    ctx.lineDashOffset = -s.elapsed * 32;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Subtle organic meadow moss patches
    ctx.fillStyle = 'rgba(52, 211, 153, 0.05)';
    for (let i = 0; i < 16; i++) {
      const gx = (i * 83 + 29) % PACK_W;
      const gy = (i * 57 + 19) % PACK_H;
      ctx.beginPath();
      ctx.arc(gx, gy, 16 + (i % 3) * 8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Bordered cobblestone valley road
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#14221D';
    ctx.lineWidth = 44;
    ctx.beginPath();
    ctx.moveTo(TD_PATH[0][0], TD_PATH[0][1]);
    for (let i = 1; i < TD_PATH.length; i++) ctx.lineTo(TD_PATH[i][0], TD_PATH[i][1]);
    ctx.stroke();

    ctx.strokeStyle = '#2B423A';
    ctx.lineWidth = 34;
    ctx.stroke();

    // Wooden timber plank bridges where the road crosses the turquoise brook
    for (const by of [96, 220, 344]) {
      const bx = by === 96 ? 228 : by === 220 ? 250 : 254;
      drawBeveledTile(ctx, bx - 22, by - 19, 44, 38, 4, '#784A2A', '#4A2B16', '#A1693E');
      ctx.strokeStyle = 'rgba(30, 16, 8, 0.45)';
      ctx.lineWidth = 1.4;
      for (let px = bx - 14; px <= bx + 14; px += 7) {
        ctx.beginPath();
        ctx.moveTo(px, by - 17);
        ctx.lineTo(px, by + 17);
        ctx.stroke();
      }
    }

    // Inner road stepping stone dashes
    ctx.strokeStyle = 'rgba(167, 243, 208, 0.16)';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 14]);
    ctx.lineDashOffset = -s.elapsed * 22;
    ctx.beginPath();
    ctx.moveTo(TD_PATH[0][0], TD_PATH[0][1]);
    for (let i = 1; i < TD_PATH.length; i++) ctx.lineTo(TD_PATH[i][0], TD_PATH[i][1]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Swaying pine tree canopies framing the valley perimeter
    for (let i = 0; i < VALLEY_PINES.length; i++) {
      const [px, py, pr] = VALLEY_PINES[i];
      drawPineCanopy(ctx, px, py, pr, s.elapsed, i + 1);
    }

    // Resonance harmonic energy beams between paired towers (<145px), tier-colored!
    for (let i = 0; i < s.towers.length; i++) {
      for (let j = i + 1; j < s.towers.length; j++) {
        const a = s.towers[i];
        const b = s.towers[j];
        if (Math.hypot(a.x - b.x, a.y - b.y) <= 145) {
          const avgLvl = (a.level + b.level) * 0.5;
          const beamOut = avgLvl >= 2.5 ? '#F59E0B' : avgLvl >= 1.5 ? '#06B6D4' : '#10B981';
          const beamIn = avgLvl >= 2.5 ? '#FEF9C3' : avgLvl >= 1.5 ? '#CFFAFE' : '#D1FAE5';
          drawEnergyBeam(
            ctx,
            a.x,
            a.y,
            b.x,
            b.y,
            beamOut,
            beamIn,
            4.5 + avgLvl * 1.1 + Math.sin(s.elapsed * 10 + i) * 1.1,
          );
          const mx = (a.x + b.x) / 2;
          const my = (a.y + b.y) / 2;
          drawGlowCircle(ctx, mx, my, 20, 'rgba(110, 231, 183, 0.35)', 'rgba(16, 185, 129, 0)');
        }
      }
    }

    // Hover preview: show firing range & potential Resonance Laser links (for build OR upgrade!)
    if (s.hoverSlotIdx >= 0 && s.hoverSlotIdx < s.slots.length) {
      const hs = s.slots[s.hoverSlotIdx];
      const existing = s.towers.find((t) => t.x === hs.x && t.y === hs.y);
      const previewRange = existing ? (existing.level === 3 ? 162 : existing.level === 2 ? 148 : 135) : 135;
      const cost = existing ? getUpgradeCost(existing.level) : 35;
      const canAfford = cost > 0 && s.gold >= cost;

      ctx.save();
      ctx.strokeStyle = canAfford ? 'rgba(56, 189, 248, 0.4)' : 'rgba(248, 113, 113, 0.25)';
      ctx.fillStyle = canAfford ? 'rgba(56, 189, 248, 0.06)' : 'rgba(248, 113, 113, 0.04)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.arc(hs.x, hs.y, previewRange, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (!hs.built) {
        for (const t of s.towers) {
          if (Math.hypot(hs.x - t.x, hs.y - t.y) <= 145) {
            ctx.strokeStyle = canAfford ? 'rgba(110, 231, 183, 0.88)' : 'rgba(248, 113, 113, 0.45)';
            ctx.lineWidth = 3;
            ctx.setLineDash([7, 5]);
            ctx.beginPath();
            ctx.moveTo(hs.x, hs.y);
            ctx.lineTo(t.x, t.y);
            ctx.stroke();
          }
        }
      }
      ctx.restore();
    }

    // Build slots & multi-tier sculpted Crystal Towers with orbiting runes
    for (const slot of s.slots) {
      if (!slot.built) {
        const canAfford = s.gold >= 35;
        ctx.fillStyle = 'rgba(0,0,0,0.34)';
        ctx.beginPath();
        ctx.arc(slot.x, slot.y + 3, 18, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = canAfford ? '#213D34' : '#16241F';
        ctx.strokeStyle = canAfford ? '#34D399' : '#314A40';
        ctx.lineWidth = canAfford ? 2 : 1.5;
        ctx.beginPath();
        ctx.arc(slot.x, slot.y, 17, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        if (canAfford) {
          const pulse = 18 + Math.sin(s.elapsed * 5 + slot.x) * 2.5;
          ctx.strokeStyle = 'rgba(52, 211, 153, 0.34)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(slot.x, slot.y, pulse, 0, Math.PI * 2);
          ctx.stroke();
        }

        ctx.fillStyle = canAfford ? '#A7F3D0' : '#64857A';
        ctx.font = '800 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('35g', slot.x, slot.y + 4);
      } else {
        const tower = s.towers.find((t) => t.x === slot.x && t.y === slot.y);
        const lvl = tower?.level ?? 1;
        const upCost = getUpgradeCost(lvl);
        const canUp = upCost > 0 && s.gold >= upCost;
        const glowCol = lvl === 3 ? 'rgba(250, 204, 21, 0.34)' : lvl === 2 ? 'rgba(56, 189, 248, 0.32)' : 'rgba(52, 211, 153, 0.28)';
        drawGlowCircle(ctx, slot.x, slot.y, 30 + lvl * 3, glowCol, 'rgba(0,0,0,0)');

        // Carved octagonal stone plinth
        ctx.fillStyle = '#2B3E38';
        ctx.strokeStyle = lvl === 3 ? '#FDE047' : lvl === 2 ? '#7DD3FC' : '#6EE7B7';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(slot.x, slot.y + 2, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Orbiting rune crystals for Lv2 & Lv3 towers!
        if (lvl >= 2) {
          const orbitCount = lvl === 3 ? 3 : 2;
          for (let o = 0; o < orbitCount; o++) {
            const ang = s.elapsed * (2.6 + lvl * 0.5) + (o * Math.PI * 2) / orbitCount;
            const rx = slot.x + Math.cos(ang) * 21;
            const ry = slot.y + Math.sin(ang) * 14;
            ctx.fillStyle = lvl === 3 ? '#FDE047' : '#7DD3FC';
            ctx.beginPath();
            ctx.arc(rx, ry, 2.8, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        const bob = Math.sin(s.elapsed * 4.5 + slot.x * 0.1) * 2.5;
        const gemMain = lvl === 3 ? '#F59E0B' : lvl === 2 ? '#0EA5E9' : '#10B981';
        const gemLight = lvl === 3 ? '#FEF08A' : lvl === 2 ? '#BAE6FD' : '#A7F3D0';
        const gemDark = lvl === 3 ? '#B45309' : lvl === 2 ? '#0369A1' : '#047857';
        drawFacetedGem(ctx, slot.x, slot.y - 3 + bob, 11 + lvl * 1.5, gemMain, gemLight, gemDark);

        // Upgrade affordability chevron cue
        if (canUp) {
          ctx.fillStyle = '#FEF08A';
          ctx.font = '900 9px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(`▲${upCost}g`, slot.x, slot.y + 27);
        }
      }
    }

    // Ornate golden fortress gate at path end
    drawGlowCircle(ctx, 520, 344, 36, 'rgba(251, 191, 36, 0.3)', 'rgba(251, 191, 36, 0)');
    drawBeveledTile(ctx, 508, 316, 22, 56, 5, '#F59E0B', '#B45309', '#FDE68A');
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(519, 326, 3.5, 0, Math.PI * 2);
    ctx.arc(519, 362, 3.5, 0, Math.PI * 2);
    ctx.fill();

    // Jagged electric lightning arcs for tower zaps & Jade Storm skill
    for (const z of s.zaps) {
      drawLightningArc(ctx, z.x1, z.y1, z.x2, z.y2, z.color, '#FFFFFF', 2.8, z.seed);
    }

    // Distinct animated enemies (Horned Imp, Winged Silver Beetle, Armored Stone Golem)
    for (const e of s.enemies) {
      const hop = Math.abs(Math.sin(s.elapsed * (e.kind === 'beetle' ? 14 : 9) + e.id)) * (e.kind === 'golem' ? 1.5 : 3);
      const ey = e.y - hop;

      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      ctx.beginPath();
      ctx.ellipse(e.x, e.y + 9, e.kind === 'golem' ? 14 : 10, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();

      if (e.kind === 'golem') {
        drawBeveledTile(ctx, e.x - 14, ey - 13, 28, 25, 6, '#64748B', '#334155', '#CBD5E1');
        // Glowing magma core eyes
        ctx.fillStyle = '#FB923C';
        ctx.fillRect(e.x - 7, ey - 4, 4.5, 3.5);
        ctx.fillRect(e.x + 2.5, ey - 4, 4.5, 3.5);
      } else if (e.kind === 'beetle') {
        const wingFlap = Math.sin(s.elapsed * 32 + e.id) * 5;
        ctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
        ctx.beginPath();
        ctx.ellipse(e.x - 9, ey - 4 + wingFlap * 0.4, 7, 3.2, -0.5, 0, Math.PI * 2);
        ctx.ellipse(e.x + 9, ey - 4 - wingFlap * 0.4, 7, 3.2, 0.5, 0, Math.PI * 2);
        ctx.fill();
        const bg2 = ctx.createRadialGradient(e.x - 2, ey - 2, 1, e.x, ey, 9);
        bg2.addColorStop(0, '#E2E8F0');
        bg2.addColorStop(1, '#475569');
        ctx.fillStyle = bg2;
        ctx.beginPath();
        ctx.ellipse(e.x, ey, 9.5, 7.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(e.x - 3, ey - 2, 2.5, 2.5);
        ctx.fillRect(e.x + 1, ey - 2, 2.5, 2.5);
      } else {
        ctx.fillStyle = '#FDA4AF';
        ctx.beginPath();
        ctx.moveTo(e.x - 7, ey - 7);
        ctx.lineTo(e.x - 11, ey - 14);
        ctx.lineTo(e.x - 3, ey - 10);
        ctx.moveTo(e.x + 7, ey - 7);
        ctx.lineTo(e.x + 11, ey - 14);
        ctx.lineTo(e.x + 3, ey - 10);
        ctx.fill();
        const eg = ctx.createRadialGradient(e.x - 3, ey - 3, 2, e.x, ey, 12);
        eg.addColorStop(0, '#FB7185');
        eg.addColorStop(1, '#BE123C');
        ctx.fillStyle = eg;
        ctx.beginPath();
        ctx.arc(e.x, ey, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FECDD3';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = '#FEF08A';
        ctx.fillRect(e.x - 5, ey - 2, 3, 3);
        ctx.fillRect(e.x + 2, ey - 2, 3, 3);
      }

      drawGaugeBar(
        ctx,
        e.x - (e.kind === 'golem' ? 16 : 13),
        ey - (e.kind === 'golem' ? 21 : 19),
        e.kind === 'golem' ? 32 : 26,
        4.5,
        e.hp / e.maxHp,
        e.kind === 'golem' ? '#F59E0B' : '#34D399',
        'rgba(0,0,0,0.68)',
      );
    }

    // Drifting ambient valley fireflies & Jade Storm skill bar
    for (let i = 0; i < 8; i++) {
      const fx = (((i * 73 + s.elapsed * 14) % PACK_W) + PACK_W) % PACK_W;
      const fy = (((i * 59 + Math.sin(s.elapsed * 2 + i) * 22) % PACK_H) + PACK_H) % PACK_H;
      const alpha = Math.max(0.05, 0.28 + 0.25 * Math.sin(s.elapsed * 4 + i));
      ctx.fillStyle = `rgba(167, 243, 208, ${alpha})`;
      ctx.beginPath();
      ctx.arc(fx, fy, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    drawAtmosphericMist(ctx, PACK_W, PACK_H, s.elapsed, 'rgba(110, 231, 183, 0.04)', 2);

    ctx.fillStyle = s.stormCd <= 0 ? '#7DD3FC' : 'rgba(148, 163, 184, 0.72)';
    ctx.font = '800 10px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(
      s.stormCd <= 0 ? '[SPACE] SẤM NGỌC SẴN SÀNG' : `Sấm Ngọc hồi: ${Math.ceil(s.stormCd)}s`,
      16,
      PACK_H - 12,
    );

    drawVignette(ctx, PACK_W, PACK_H, 0.34);
  },
  getHud: (s) => ({
    score: s.score,
    combo: s.combo,
    lives: s.lives,
    maxLives: s.maxLives,
    metricLabel: 'Vàng · Đợt',
    metricValue: `${s.gold}g · Đợt ${s.wave}`,
  }),
};

/* ============================================================================
 * #12. ĐẤU TRƯỜNG QUÂN XÚC XẮC (Dice Arena)
 * ========================================================================== */
interface DiceUnit {
  id: number;
  lane: number; // 0..3
  x: number;
  pips: number;
  friendly: boolean;
}

interface DiceArenaState extends Pack30BaseState {
  units: DiceUnit[];
  handDie: number;
  nextDie: number;
  deployCd: number;
  spawnTimer: number;
  nextId: number;
}

const LANE_Y = [92, 178, 264, 350] as const;

export const diceArenaGame: Pack30GameDef<DiceArenaState> = {
  id: 'dice-arena',
  number: 12,
  title: 'Đấu Trường Quân Xúc Xắc',
  category: 'strategy',
  categoryLabel: 'Chiến thuật',
  difficulty: 'Thử thách',
  rule5s: 'Chọn làn 1–4 để thả Quân Xúc Xắc chặn quân đỏ đang hành quân sang thành bên trái.',
  twist: 'Hai xúc xắc chạm nhau sẽ TRỪ ĐIỂM NHAU (6 vs 4 → còn 2 tiến tiếp)! Để lọt 3 quân đỏ là thua.',
  controlsPc: 'Nhấn phím 1–4 hoặc nhấp trực tiếp vào làn đường',
  controlsMobile: 'Chạm nút 1–4 hoặc chạm thẳng làn muốn thả quân',
  theme: 'light',
  bgHex: '#F3EEE4',
  surfaceHex: '#FFFDF8',
  borderHex: '#D8CEB8',
  accentHex: '#2563EB',
  textHex: '#1E293B',
  mutedHex: '#546273',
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
    units: [{ id: 1, lane: 1, x: PACK_W - 36, pips: 3, friendly: false }],
    handDie: 2 + Math.floor(rng() * 5),
    nextDie: 2 + Math.floor(rng() * 5),
    deployCd: 0,
    spawnTimer: 2.0,
    nextId: 2,
  }),
  step: (s, dt, input, juice, audio) => {
    s.elapsed += dt;
    if (s.deployCd > 0) s.deployCd = Math.max(0, s.deployCd - dt);

    let lanePick: number | null = null;
    if (input.justPressed.has('Digit1')) lanePick = 0;
    else if (input.justPressed.has('Digit2')) lanePick = 1;
    else if (input.justPressed.has('Digit3')) lanePick = 2;
    else if (input.justPressed.has('Digit4')) lanePick = 3;
    else if (input.justClicked) {
      let best = 0;
      let bestD = 999;
      for (let i = 0; i < 4; i++) {
        const d = Math.abs(input.pointerY - LANE_Y[i]);
        if (d < bestD) { bestD = d; best = i; }
      }
      if (bestD < 44) lanePick = best;
    }

    if (lanePick !== null && s.deployCd <= 0) {
      s.units.push({ id: s.nextId++, lane: lanePick, x: 52, pips: s.handDie, friendly: true });
      s.handDie = s.nextDie;
      s.nextDie = 2 + Math.floor(s.rng() * 5);
      s.deployCd = 0.72;
      audio.playTap(420);
    }

    s.spawnTimer -= dt;
    if (s.spawnTimer <= 0) {
      s.spawnTimer = Math.max(1.0, 2.25 - s.elapsed * 0.02);
      s.units.push({
        id: s.nextId++,
        lane: Math.floor(s.rng() * 4),
        x: PACK_W - 32,
        pips: Math.min(6, 2 + Math.floor(s.rng() * (3.5 + s.elapsed * 0.04))),
        friendly: false,
      });
    }

    // Move units
    const spd = 74 + Math.min(45, s.elapsed * 0.7);
    for (const u of s.units) {
      u.x += (u.friendly ? 1 : -1) * spd * dt;
    }

    // Resolve lane clashes
    for (const f of s.units) {
      if (!f.friendly || f.pips <= 0) continue;
      for (const e of s.units) {
        if (e.friendly || e.pips <= 0 || e.lane !== f.lane) continue;
        if (Math.abs(f.x - e.x) < 28) {
          const clash = Math.min(f.pips, e.pips);
          f.pips -= clash;
          e.pips -= clash;
          const mx = (f.x + e.x) / 2;
          const my = LANE_Y[f.lane];
          juice.burst(mx, my, '#F59E0B', 12, 140, 0);
          if (e.pips <= 0) {
            s.combo += 1;
            const pts = 45 + s.combo * 8;
            s.score += pts;
            juice.popup(mx, my - 12, `+${pts}`, '#2563EB');
            audio.playScore(s.combo);
          } else {
            audio.playTap(240);
          }
          if (f.pips <= 0) break;
        }
      }
    }

    // Check fortress breaches & cleanup
    s.units = s.units.filter((u) => {
      if (u.pips <= 0) return false;
      if (s.over) return true;
      if (u.friendly && u.x > PACK_W - 22) {
        s.score += u.pips * 20;
        juice.popup(PACK_W - 50, LANE_Y[u.lane], `ĐỘT KÍCH +${u.pips * 20}`, '#059669');
        audio.playFanfare();
        return false;
      }
      if (!u.friendly && u.x < 34) {
        s.lives = Math.max(0, s.lives - 1);
        s.combo = 0;
        juice.addShake(11);
        juice.addFlash('#EF4444', 0.3);
        audio.playHurt();
        if (s.lives <= 0) {
          s.over = true;
          s.overReason = 'Quân xúc xắc đỏ đã đánh sập cổng thành!';
        }
        return false;
      }
      return true;
    });
  },
  render: (ctx, s) => {
    // Tactile parchment war-table background
    const bg = ctx.createLinearGradient(0, 0, 0, PACK_H);
    bg.addColorStop(0, '#F6F1E6');
    bg.addColorStop(1, '#E9E0CC');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, PACK_W, PACK_H);
    drawPaperGrain(ctx, PACK_W, PACK_H, false);

    // 4 bordered tactical lanes with subtle center-field line
    for (let i = 0; i < 4; i++) {
      const y = LANE_Y[i];
      drawBeveledTile(
        ctx,
        40,
        y - 31,
        PACK_W - 80,
        62,
        10,
        i % 2 === 0 ? '#EAE1CE' : '#F2EBDC',
        i % 2 === 0 ? '#DFD5BE' : '#E7DEC9',
        'rgba(120, 102, 74, 0.25)',
      );
      // Lane badge
      drawBeveledTile(ctx, 8, y - 13, 24, 26, 6, '#3B82F6', '#1D4ED8', '#93C5FD');
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(i + 1), 20, y + 4);
    }

    // Center clash meridian
    ctx.strokeStyle = 'rgba(120, 102, 74, 0.22)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(PACK_W / 2, 58);
    ctx.lineTo(PACK_W / 2, 384);
    ctx.stroke();
    ctx.setLineDash([]);

    // Fortified Blue & Crimson Castle Battlements
    drawBeveledTile(ctx, 35, 56, 12, 330, 4, '#3B82F6', '#1E3A8A', '#BFDBFE');
    drawBeveledTile(ctx, PACK_W - 47, 56, 12, 330, 4, '#EF4444', '#991B1B', '#FECACA');
    for (let y = 62; y < 376; y += 26) {
      ctx.fillStyle = '#DBEAFE';
      ctx.fillRect(37, y, 4, 12);
      ctx.fillStyle = '#FEE2E2';
      ctx.fillRect(PACK_W - 41, y, 4, 12);
    }

    // Helper to draw a sculpted 3D die
    const drawDie = (x: number, y: number, pips: number, friendly: boolean, size = 34) => {
      const half = size / 2;
      // Ground shadow
      ctx.fillStyle = 'rgba(30, 24, 16, 0.24)';
      ctx.beginPath();
      ctx.roundRect(x - half + 2, y - half + 4, size, size, 8);
      ctx.fill();

      // 3D beveled body
      drawBeveledTile(
        ctx,
        x - half,
        y - half,
        size,
        size,
        8,
        friendly ? '#3B82F6' : '#EF4444',
        friendly ? '#1D4ED8' : '#B91C1C',
        friendly ? '#BFDBFE' : '#FECACA',
      );
      // Inner recessed face
      ctx.fillStyle = friendly ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.12)';
      ctx.beginPath();
      ctx.roundRect(x - half + 4, y - half + 4, size - 8, size - 8, 5);
      ctx.fill();

      // Corner decorative dots
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.arc(x - half + 7, y - half + 7, 1.5, 0, Math.PI * 2);
      ctx.arc(x + half - 7, y + half - 7, 1.5, 0, Math.PI * 2);
      ctx.fill();

      // Bold pip number
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `900 ${Math.round(size * 0.5)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(pips), x, y + 1);
      ctx.textBaseline = 'alphabetic';
    };

    // Active dice units
    for (const u of s.units) {
      drawDie(u.x, LANE_Y[u.lane], u.pips, u.friendly, 34);
    }

    // Tactile hand-preview tray at bottom
    drawBeveledTile(ctx, 118, PACK_H - 44, 324, 36, 10, '#FFFDF8', '#E9DFCB', '#C8B99B');
    ctx.fillStyle = '#475569';
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('TRÊN TAY:', 230, PACK_H - 22);
    drawDie(252, PACK_H - 26, s.handDie, true, 26);

    ctx.fillStyle = '#64748B';
    ctx.textAlign = 'right';
    ctx.fillText('DỰ BỊ:', 356, PACK_H - 22);
    drawDie(378, PACK_H - 26, s.nextDie, true, 22);
  },
  getHud: (s) => ({
    score: s.score,
    combo: s.combo,
    lives: s.lives,
    maxLives: s.maxLives,
    metricLabel: 'Quân trên tay',
    metricValue: `Xúc xắc [${s.handDie}]`,
  }),
};

/* ============================================================================
 * #13. HẠM ĐỘI ĐẢO PHÁO (Island Cannon)
 * ========================================================================== */
interface PirateShip {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  hitFlash: number;
}

interface CannonShell {
  id: number;
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  windX: number;
  windY: number;
  t: number;
  dur: number;
}

interface SeaSplash {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  hit: boolean;
}

interface IslandState extends Pack30BaseState {
  ships: PirateShip[];
  shells: CannonShell[];
  splashes: SeaSplash[];
  ammo: number;
  reloadTimer: number;
  spawnTimer: number;
  nextId: number;
  sunk: number;
  barrelAngle: number;
  recoil: number;
  muzzleFlash: number;
  windAngle: number;
  windStrength: number;
}

/**
 * Pure 3D ballistic arc + sea crosswind drift solver for naval cannonballs.
 */
export function computeBallisticPos(
  sx: number,
  sy: number,
  tx: number,
  ty: number,
  t: number,
  dur: number,
  windX = 0,
  windY = 0,
): { x: number; y: number; groundX: number; groundY: number; height: number } {
  const p = Math.max(0, Math.min(1, dur > 0 ? t / dur : 1));
  const drift = p * p;
  const groundX = sx + (tx - sx) * p + windX * drift;
  const groundY = sy + (ty - sy) * p + windY * drift;
  const dist = Math.hypot(tx - sx, ty - sy);
  const apex = Math.max(36, Math.min(82, dist * 0.28));
  const height = 4 * apex * p * (1 - p);
  return { x: groundX, y: groundY - height, groundX, groundY, height };
}

export const islandCannonGame: Pack30GameDef<IslandState> = {
  id: 'island-cannon',
  number: 13,
  title: 'Hạm Đội Đảo Pháo',
  category: 'strategy',
  categoryLabel: 'Chiến thuật',
  difficulty: 'Thử thách',
  rule5s: 'Nhấp đón đầu hướng di chuyển của tàu hải tặc để bắn đại bác từ đảo trung tâm.',
  twist: 'Đạn bay theo vòng cung chịu gió biển & pháo chỉ chứa 3 viên nạp dần — căn gió và đón đầu chuẩn xác!',
  controlsPc: 'Nhấp chuột lên mặt biển để bắn đón đầu',
  controlsMobile: 'Chạm trực tiếp trước mũi tàu hải tặc để bắn',
  theme: 'dark',
  bgHex: '#0C2233',
  surfaceHex: '#13324A',
  borderHex: '#255678',
  accentHex: '#F59E0B',
  textHex: '#F0F9FF',
  mutedHex: '#8FB7D4',
  mobilePad: 'tap-only',
  init: (rng) => ({
    score: 0,
    combo: 0,
    lives: 4,
    maxLives: 4,
    over: false,
    overReason: '',
    rng,
    elapsed: 0,
    ships: [
      { id: 1, x: PACK_W - 35, y: 82, vx: -40, vy: 21, hp: 1, maxHp: 1, hitFlash: 0 },
      { id: 2, x: 42, y: PACK_H - 68, vx: 38, vy: -20, hp: 2, maxHp: 2, hitFlash: 0 },
    ],
    shells: [],
    splashes: [],
    ammo: 3,
    reloadTimer: 0,
    spawnTimer: 1.0,
    nextId: 3,
    sunk: 0,
    barrelAngle: -0.45,
    recoil: 0,
    muzzleFlash: 0,
    windAngle: rng() * Math.PI * 2,
    windStrength: 12,
  }),
  step: (s, dt, input, juice, audio) => {
    s.elapsed += dt;
    const cx = PACK_W / 2;
    const cy = PACK_H / 2;

    // Gentle rotating sea breeze affecting ballistic shells
    s.windAngle += 0.14 * dt;
    s.windStrength = 10 + Math.sin(s.elapsed * 0.45) * 6;
    const windX = Math.cos(s.windAngle) * s.windStrength;
    const windY = Math.sin(s.windAngle) * s.windStrength;

    // Decay cannon recoil & muzzle flash
    s.recoil = Math.max(0, s.recoil - dt * 28);
    s.muzzleFlash = Math.max(0, s.muzzleFlash - dt * 8);

    // Track pointer smoothly with swivel turret (O(1) shortest-arc wrap + exponential smoothing)
    if (input.pointerX > 0 || input.pointerY > 0) {
      const targetAng = Math.atan2(input.pointerY - cy, input.pointerX - cx);
      const diff = ((((targetAng - s.barrelAngle + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;
      s.barrelAngle += diff * (1 - Math.exp(-14 * dt));
    }

    if (s.ammo < 3) {
      s.reloadTimer += dt;
      if (s.reloadTimer >= 0.85) {
        s.reloadTimer = 0;
        s.ammo += 1;
      }
    }

    if (input.justClicked && s.ammo > 0) {
      s.ammo -= 1;
      s.barrelAngle = Math.atan2(input.pointerY - cy, input.pointerX - cx);
      s.recoil = 8.5;
      s.muzzleFlash = 1;
      const mx = cx + Math.cos(s.barrelAngle) * 24;
      const my = cy + Math.sin(s.barrelAngle) * 24;
      juice.sparkBurst(mx, my, '#FEF08A', 9, 130, 0);
      juice.burst(mx, my, 'rgba(226, 232, 240, 0.7)', 6, 65, -20);
      s.shells.push({
        id: s.nextId++,
        sx: mx,
        sy: my,
        tx: input.pointerX,
        ty: input.pointerY,
        windX,
        windY,
        t: 0,
        dur: 0.48,
      });
      audio.playTap(190);
    }

    // Spawn pirate galleons & 2-HP armored flagships from sea horizon
    s.spawnTimer -= dt;
    if (s.spawnTimer <= 0 && s.ships.length < 8) {
      s.spawnTimer = Math.max(0.85, 2.0 - s.elapsed * 0.02);
      const a = s.rng() * Math.PI * 2;
      const dist = 290;
      const spd = 40 + Math.min(46, s.elapsed * 0.78);
      const isFlagship = s.rng() < 0.28;
      s.ships.push({
        id: s.nextId++,
        x: cx + Math.cos(a) * dist,
        y: cy + Math.sin(a) * dist,
        vx: -Math.cos(a) * (isFlagship ? spd * 0.84 : spd),
        vy: -Math.sin(a) * (isFlagship ? spd * 0.84 : spd),
        hp: isFlagship ? 2 : 1,
        maxHp: isFlagship ? 2 : 1,
        hitFlash: 0,
      });
    }

    // Step expanding sea splashes
    s.splashes = s.splashes.filter((sp) => {
      sp.life -= dt;
      return sp.life > 0;
    });

    // Step ballistic cannonballs
    s.shells = s.shells.filter((sh) => {
      sh.t += dt;
      if (sh.t >= sh.dur) {
        const land = computeBallisticPos(sh.sx, sh.sy, sh.tx, sh.ty, sh.dur, sh.dur, sh.windX, sh.windY);
        let hitAny = false;
        for (const ship of s.ships) {
          if (Math.hypot(ship.x - land.groundX, ship.y - land.groundY) <= 46) {
            ship.hp -= 1;
            ship.hitFlash = 0.22;
            hitAny = true;
          }
        }
        s.splashes.push({ x: land.groundX, y: land.groundY, life: 0.52, maxLife: 0.52, hit: hitAny });
        juice.ring(land.groundX, land.groundY, hitAny ? '#F59E0B' : '#7DD3FC', hitAny ? 48 : 34);
        juice.sparkBurst(land.groundX, land.groundY, hitAny ? '#FB923C' : '#E0F2FE', hitAny ? 16 : 10, 150, 40);
        if (hitAny) {
          juice.addShake(6.5);
          audio.playParry();
        } else {
          s.combo = 0;
          audio.playTap(140);
        }
        return false;
      }
      return true;
    });

    // Move & evaluate pirate ships
    s.ships = s.ships.filter((ship) => {
      if (s.over) return true;
      if (ship.hitFlash > 0) ship.hitFlash = Math.max(0, ship.hitFlash - dt);
      if (ship.hp <= 0) {
        s.sunk += 1;
        s.combo += 1;
        const pts = (ship.maxHp > 1 ? 110 : 60) + Math.min(80, s.combo * 12);
        s.score += pts;
        juice.sparkBurst(ship.x, ship.y, '#F59E0B', 20, 195, 60);
        juice.popup(ship.x, ship.y - 14, ship.maxHp > 1 ? `SOÁI HẠM +${pts}` : `+${pts}`, '#FDE047');
        audio.playScore(s.combo);
        return false;
      }
      ship.x += ship.vx * dt;
      ship.y += ship.vy * dt;
      if (Math.hypot(ship.x - cx, ship.y - cy) < 35) {
        s.lives = Math.max(0, s.lives - 1);
        s.combo = 0;
        juice.addShake(12);
        juice.addFlash('#EF4444', 0.3);
        juice.sparkBurst(ship.x, ship.y, '#EF4444', 18, 175, 40);
        audio.playHurt();
        if (s.lives <= 0) {
          s.over = true;
          s.overReason = 'Hạm đội hải tặc đã đánh sập pháo đài đảo!';
        }
        return false;
      }
      return true;
    });
  },
  render: (ctx, s) => {
    const cx = PACK_W / 2;
    const cy = PACK_H / 2;

    // Deep sunlit tropical ocean radial gradient
    const sea = ctx.createRadialGradient(cx, cy, 34, cx, cy, 345);
    sea.addColorStop(0, '#166085');
    sea.addColorStop(0.45, '#0F3E5C');
    sea.addColorStop(1, '#061A29');
    ctx.fillStyle = sea;
    ctx.fillRect(0, 0, PACK_W, PACK_H);

    // Animated rolling wave crests & subtle sea-breeze drift streaks
    const windCos = Math.cos(s.windAngle);
    const windSin = Math.sin(s.windAngle);
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.14)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 18; i++) {
      const wx = ((i * 79 + s.elapsed * (16 + windCos * 12)) % (PACK_W + 40) + (PACK_W + 40)) % (PACK_W + 40) - 20;
      const wy = ((i * 53 + 22 + s.elapsed * windSin * 10) % (PACK_H + 40) + (PACK_H + 40)) % (PACK_H + 40) - 20;
      ctx.beginPath();
      ctx.arc(wx, wy, 10, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }

    // Translucent wind drift streaks showing wind direction
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.11)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 6; i++) {
      const bx = ((i * 113 + s.elapsed * windCos * 55) % PACK_W + PACK_W) % PACK_W;
      const by = ((i * 77 + s.elapsed * windSin * 55) % PACK_H + PACK_H) % PACK_H;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + windCos * 26, by + windSin * 26);
      ctx.stroke();
    }

    // Concentric naval range rings
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.13)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 6]);
    for (const r of [92, 168, 244]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Expanding sea splash water rings
    for (const sp of s.splashes) {
      const p = 1 - sp.life / sp.maxLife;
      ctx.strokeStyle = sp.hit
        ? `rgba(251, 146, 60, ${(1 - p) * 0.8})`
        : `rgba(186, 230, 253, ${(1 - p) * 0.72})`;
      ctx.lineWidth = 2.6 * (1 - p * 0.6);
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 8 + p * (sp.hit ? 38 : 28), 0, Math.PI * 2);
      ctx.stroke();
    }

    // Coral shoal halo + foaming surf + golden sandy island
    drawGlowCircle(ctx, cx, cy, 56, 'rgba(45, 212, 191, 0.24)', 'rgba(45, 212, 191, 0)');
    const foamR = 39 + Math.sin(s.elapsed * 3.6) * 2.5;
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.38)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, foamR, 0, Math.PI * 2);
    ctx.stroke();

    const sand = ctx.createRadialGradient(cx - 6, cy - 6, 4, cx, cy, 35);
    sand.addColorStop(0, '#F5D8A0');
    sand.addColorStop(0.75, '#D4A160');
    sand.addColorStop(1, '#9A6732');
    ctx.fillStyle = sand;
    ctx.beginPath();
    ctx.arc(cx, cy, 34, 0, Math.PI * 2);
    ctx.fill();

    // Lush island palm tufts on fort edge
    drawPineCanopy(ctx, cx - 22, cy - 16, 8.5, s.elapsed, 11);
    drawPineCanopy(ctx, cx + 21, cy + 15, 7.5, s.elapsed, 19);

    // Octagonal stone fort bastion with merlons
    ctx.fillStyle = '#57534E';
    ctx.strokeStyle = '#D6D3D1';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4 + Math.PI / 8;
      const fx = cx + Math.cos(a) * 22;
      const fy = cy + Math.sin(a) * 22;
      if (k === 0) ctx.moveTo(fx, fy);
      else ctx.lineTo(fx, fy);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Swiveling brass naval cannon with physical recoil & muzzle flash
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(s.barrelAngle);
    const rx = -s.recoil;
    // Wooden carriage base
    ctx.fillStyle = '#78350F';
    ctx.fillRect(rx - 9, -7, 16, 14);
    // Tapered brass barrel
    const bGrad = ctx.createLinearGradient(0, -5, 0, 5);
    bGrad.addColorStop(0, '#FEF08A');
    bGrad.addColorStop(0.5, '#D97706');
    bGrad.addColorStop(1, '#78350F');
    ctx.fillStyle = bGrad;
    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(rx - 3, -5.5);
    ctx.lineTo(rx + 23, -3.8);
    ctx.lineTo(rx + 25, -5.2);
    ctx.lineTo(rx + 25, 5.2);
    ctx.lineTo(rx + 23, 3.8);
    ctx.lineTo(rx - 3, 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Bright fiery muzzle flash burst
    if (s.muzzleFlash > 0.05) {
      drawGlowCircle(ctx, rx + 29, 0, 18 * s.muzzleFlash, 'rgba(254, 240, 138, 0.95)', 'rgba(249, 115, 22, 0)');
    }
    ctx.fillStyle = '#292524';
    ctx.beginPath();
    ctx.arc(0, 0, 7.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Ammo pips + live reload radial arc around lower island rim
    for (let i = 0; i < 3; i++) {
      const px = cx - 15 + i * 15;
      const py = cy + 46;
      ctx.fillStyle = i < s.ammo ? '#FACC15' : 'rgba(255,255,255,0.16)';
      ctx.beginPath();
      ctx.arc(px, py, 4.5, 0, Math.PI * 2);
      ctx.fill();
      if (i === s.ammo && s.reloadTimer > 0) {
        ctx.strokeStyle = '#FDE047';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(px, py, 6.2, -Math.PI / 2, -Math.PI / 2 + (s.reloadTimer / 0.85) * Math.PI * 2);
        ctx.stroke();
      }
    }

    // Detailed Pirate Galleons & Armored 2-HP Flagships with wave bobbing & billowing sails
    for (const ship of s.ships) {
      const ang = Math.atan2(ship.vy, ship.vx);
      const bob = Math.sin(s.elapsed * 5 + ship.id) * 0.07;
      const isFlagship = ship.maxHp > 1;
      const scale = isFlagship ? 1.18 : 1;

      ctx.save();
      ctx.translate(ship.x, ship.y);
      ctx.rotate(ang + bob);
      ctx.scale(scale, scale);

      // Hydrodynamic foam bow splash + V-wake trail
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.36)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-14, -4);
      ctx.lineTo(-32, -13);
      ctx.moveTo(-14, 4);
      ctx.lineTo(-32, 13);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(17, 0, 6, -0.9, 0.9);
      ctx.stroke();

      // Hull shadow & crafted oak deck
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.beginPath();
      ctx.ellipse(-1, 3.5, 18, 9.5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = ship.hitFlash > 0 ? '#FFFFFF' : isFlagship ? '#451A03' : '#991B1B';
      ctx.strokeStyle = isFlagship ? '#F59E0B' : '#FCA5A5';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(19, 0);
      ctx.quadraticCurveTo(6, -11.5, -14, -9.5);
      ctx.lineTo(-17, 0);
      ctx.lineTo(-14, 9.5);
      ctx.quadraticCurveTo(6, 11.5, 19, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Billowing main canvas sail (Flagships carry crimson battle stripes & trailing pennant)
      const billow = 8.5 + Math.sin(s.elapsed * 6 + ship.id) * 1.4;
      ctx.fillStyle = isFlagship ? '#FEF3C7' : '#FFFBEB';
      ctx.beginPath();
      ctx.moveTo(2, -12);
      ctx.quadraticCurveTo(billow, 0, 2, 12);
      ctx.lineTo(-4, 9.5);
      ctx.quadraticCurveTo(billow * 0.32, 0, -4, -9.5);
      ctx.closePath();
      ctx.fill();
      if (isFlagship) {
        ctx.strokeStyle = '#DC2626';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(0, -6);
        ctx.lineTo(4.5, 0);
        ctx.lineTo(0, 6);
        ctx.stroke();
        // Fluttering stern crimson pennant
        const flutter = Math.sin(s.elapsed * 14 + ship.id) * 3;
        ctx.fillStyle = '#EF4444';
        ctx.beginPath();
        ctx.moveTo(-14, 0);
        ctx.lineTo(-26, -3 + flutter);
        ctx.lineTo(-23, 2 + flutter);
        ctx.closePath();
        ctx.fill();
      }
      // Mast cap
      ctx.fillStyle = '#451A03';
      ctx.beginPath();
      ctx.arc(-1, 0, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Armored flagship HP indicator pips
      if (isFlagship) {
        for (let h = 0; h < ship.maxHp; h++) {
          ctx.fillStyle = h < ship.hp ? '#FACC15' : 'rgba(15, 23, 42, 0.65)';
          ctx.beginPath();
          ctx.arc(ship.x - 4.5 + h * 9, ship.y - 22, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Arcing ballistic flaming cannonballs with wind-drifted target splash reticle
    for (const sh of s.shells) {
      const p = sh.t / sh.dur;
      const cur = computeBallisticPos(sh.sx, sh.sy, sh.tx, sh.ty, sh.t, sh.dur, sh.windX, sh.windY);
      const prev = computeBallisticPos(sh.sx, sh.sy, sh.tx, sh.ty, Math.max(0, sh.t - 0.05), sh.dur, sh.windX, sh.windY);
      const finalLanding = computeBallisticPos(sh.sx, sh.sy, sh.tx, sh.ty, sh.dur, sh.dur, sh.windX, sh.windY);

      // Closing splash reticle at wind-adjusted landing point
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.62)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(finalLanding.groundX, finalLanding.groundY, 20 * (1 - p * 0.5), 0, Math.PI * 2);
      ctx.stroke();

      // Sea shadow under high-arcing cannonball
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath();
      ctx.arc(cur.groundX, cur.groundY, 4.5 * (1 - cur.height / 180), 0, Math.PI * 2);
      ctx.fill();

      // Fiery flight trail + incandescent cannonball
      drawEnergyBeam(ctx, prev.x, prev.y, cur.x, cur.y, '#F97316', '#FEF08A', 4);
      drawGlowCircle(ctx, cur.x, cur.y, 14, 'rgba(251, 191, 36, 0.55)', 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.arc(cur.x, cur.y, 4.8 + (cur.height / 75) * 3.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Compact brass Compass Wind Vane in top-right corner
    const wvx = PACK_W - 44;
    const wvy = 42;
    ctx.fillStyle = 'rgba(7, 26, 41, 0.72)';
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.45)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(wvx, wvy, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.save();
    ctx.translate(wvx, wvy);
    ctx.rotate(s.windAngle);
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-11, 0);
    ctx.lineTo(11, 0);
    ctx.stroke();
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(6, -4.5);
    ctx.lineTo(6, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(224, 242, 254, 0.85)';
    ctx.font = '700 9px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GIÓ BIỂN', wvx, wvy + 31);

    drawVignette(ctx, PACK_W, PACK_H, 0.35);
  },
  getHud: (s) => ({
    score: s.score,
    combo: s.combo,
    lives: s.lives,
    maxLives: s.maxLives,
    metricLabel: 'Đạn pháo · Đánh chìm',
    metricValue: `${s.ammo}/3 đạn · ${s.sunk} tàu`,
  }),
};

/* ============================================================================
 * #14. VÂY BẮT ĐOM ĐÓM BÓNG TỐI (Firefly Fence)
 * ========================================================================== */
interface DarkMoth {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

interface FenceState extends Pack30BaseState {
  stakes: Array<{ x: number; y: number }>;
  moths: DarkMoth[];
  timer: number;
  nextId: number;
  caught: number;
}

function pointInTriangle(
  px: number, py: number,
  ax: number, ay: number,
  bx: number, by: number,
  cx: number, cy: number,
): boolean {
  const area2 = Math.abs((bx - ax) * (cy - ay) - (cx - ax) * (by - ay));
  if (!Number.isFinite(area2) || area2 < 200) return false;
  const s1 = (px - bx) * (ay - by) - (ax - bx) * (py - by);
  const s2 = (px - cx) * (by - cy) - (bx - cx) * (py - cy);
  const s3 = (px - ax) * (cy - ay) - (cx - ax) * (py - ay);
  const hasNeg = s1 < 0 || s2 < 0 || s3 < 0;
  const hasPos = s1 > 0 || s2 > 0 || s3 > 0;
  return !(hasNeg && hasPos);
}

export const fireflyFenceGame: Pack30GameDef<FenceState> = {
  id: 'firefly-fence',
  number: 14,
  title: 'Vây Bắt Đom Đóm Bóng Tối',
  category: 'strategy',
  categoryLabel: 'Chiến thuật',
  difficulty: 'Thử thách',
  rule5s: 'Nhấp cắm 3 cọc tre phát sáng tạo tam giác vây bắt bầy bướm đêm bên trong!',
  twist: 'Đồng hồ đêm tụt liên tục (18s) — bắt nhiều bướm trong 1 tam giác nhân điểm & cộng thêm thời gian!',
  controlsPc: 'Nhấp chuột cắm 3 cọc vây tam giác năng lượng',
  controlsMobile: 'Chạm 3 điểm quanh bầy bướm đêm để khép lưới',
  theme: 'dark',
  bgHex: '#0F1521',
  surfaceHex: '#182133',
  borderHex: '#2F4061',
  accentHex: '#A78BFA',
  textHex: '#F5F3FF',
  mutedHex: '#A5B4CF',
  mobilePad: 'tap-only',
  init: (rng) => ({
    score: 0,
    combo: 0,
    lives: 1,
    maxLives: 1,
    over: false,
    overReason: '',
    rng,
    elapsed: 0,
    stakes: [],
    moths: Array.from({ length: 6 }, (_, i) => ({
      id: i + 1,
      x: 90 + rng() * (PACK_W - 180),
      y: 80 + rng() * (PACK_H - 160),
      vx: (rng() - 0.5) * 145,
      vy: (rng() - 0.5) * 145,
    })),
    timer: 20,
    nextId: 10,
    caught: 0,
  }),
  step: (s, dt, input, juice, audio) => {
    s.elapsed += dt;
    s.timer -= dt;
    if (s.timer <= 0) {
      s.timer = 0;
      s.lives = 0;
      s.over = true;
      s.overReason = 'Hết thời gian tuần tra khu vườn đêm!';
      audio.playHurt();
      return;
    }

    for (const m of s.moths) {
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (m.x < 26 || m.x > PACK_W - 26) m.vx *= -1;
      if (m.y < 26 || m.y > PACK_H - 26) m.vy *= -1;
      m.x = Math.max(26, Math.min(PACK_W - 26, m.x));
      m.y = Math.max(26, Math.min(PACK_H - 26, m.y));
    }

    if (input.justClicked) {
      s.stakes.push({ x: input.pointerX, y: input.pointerY });
      audio.playTap(440 + s.stakes.length * 80);
      juice.ring(input.pointerX, input.pointerY, '#A78BFA', 22);

      if (s.stakes.length === 3) {
        const [a, b, c] = s.stakes;
        let hitCount = 0;
        s.moths = s.moths.filter((m) => {
          if (pointInTriangle(m.x, m.y, a.x, a.y, b.x, b.y, c.x, c.y)) {
            hitCount++;
            juice.burst(m.x, m.y, '#C4B5FD', 14, 150, 0);
            return false;
          }
          return true;
        });

        const cx = (a.x + b.x + c.x) / 3;
        const cy = (a.y + b.y + c.y) / 3;
        if (hitCount > 0) {
          s.caught += hitCount;
          s.combo += 1;
          const pts = hitCount * hitCount * 55 + s.combo * 15;
          s.score += pts;
          s.timer = Math.min(24, s.timer + hitCount * 2.2);
          juice.popup(cx, cy, `VÂY ${hitCount} CON +${pts}`, '#DDD6FE');
          audio.playScore(s.combo);
        } else {
          s.combo = 0;
          s.timer = Math.max(0.5, s.timer - 2.2);
          juice.popup(cx, cy, 'Hụt (-2s)', '#FB7185');
          audio.playHurt();
        }
        s.stakes = [];

        while (s.moths.length < 6) {
          const sp = 75 + Math.min(115, s.elapsed * 1.8);
          const ang = s.rng() * Math.PI * 2;
          s.moths.push({
            id: s.nextId++,
            x: 60 + s.rng() * (PACK_W - 120),
            y: 60 + s.rng() * (PACK_H - 120),
            vx: Math.cos(ang) * sp,
            vy: Math.sin(ang) * sp,
          });
        }
      }
    }
  },
  render: (ctx, s) => {
    // Moonlit twilight garden depth
    const bg = ctx.createRadialGradient(PACK_W * 0.5, PACK_H * 0.4, 24, PACK_W * 0.5, PACK_H * 0.5, 360);
    bg.addColorStop(0, '#1B2540');
    bg.addColorStop(1, '#0A0F1D');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, PACK_W, PACK_H);

    // Subtle botanical moonlit fern fronds at edges
    ctx.fillStyle = 'rgba(139, 92, 246, 0.08)';
    for (let i = 0; i < 8; i++) {
      const fx = i < 4 ? 18 : PACK_W - 18;
      const fy = 55 + (i % 4) * 95;
      ctx.beginPath();
      ctx.ellipse(fx, fy, 32, 12, i < 4 ? 0.35 : -0.35, 0, Math.PI * 2);
      ctx.fill();
    }

    // Ambient floating firefly dust
    for (let i = 0; i < 16; i++) {
      const dx = ((i * 71 + Math.sin(s.elapsed + i) * 18) + PACK_W) % PACK_W;
      const dy = ((i * 49 + Math.cos(s.elapsed * 0.8 + i) * 14) + PACK_H) % PACK_H;
      const a = 0.15 + 0.25 * Math.abs(Math.sin(s.elapsed * 2 + i));
      ctx.fillStyle = `rgba(196, 181, 253, ${a})`;
      ctx.beginPath();
      ctx.arc(dx, dy, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Draw active glowing lantern stakes & violet energy fence
    if (s.stakes.length > 0) {
      if (s.stakes.length === 2) {
        drawEnergyBeam(ctx, s.stakes[0].x, s.stakes[0].y, s.stakes[1].x, s.stakes[1].y, '#8B5CF6', '#EDE9FE', 3.5);
      }
      for (let i = 0; i < s.stakes.length; i++) {
        const st = s.stakes[i];
        drawGlowCircle(ctx, st.x, st.y, 24, 'rgba(167, 139, 250, 0.45)', 'rgba(167, 139, 250, 0)');
        // Bamboo stake post + glowing orb
        ctx.fillStyle = '#5B21B6';
        ctx.fillRect(st.x - 2.5, st.y, 5, 14);
        ctx.fillStyle = '#F5F3FF';
        ctx.strokeStyle = '#A78BFA';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(st.x, st.y, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Bioluminescent dark moths with animated fluttering wings
    for (const m of s.moths) {
      const ang = Math.atan2(m.vy, m.vx);
      const flap = 0.55 + Math.abs(Math.sin(s.elapsed * 22 + m.id)) * 0.55;
      drawGlowCircle(ctx, m.x, m.y, 22, 'rgba(244, 114, 182, 0.34)', 'rgba(167, 139, 250, 0)');

      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(ang + Math.PI / 2);

      // Left & right wings
      ctx.fillStyle = '#F472B6';
      ctx.beginPath();
      ctx.ellipse(-8 * flap, -1, 8.5 * flap, 5.5, -0.3, 0, Math.PI * 2);
      ctx.ellipse(8 * flap, -1, 8.5 * flap, 5.5, 0.3, 0, Math.PI * 2);
      ctx.fill();

      // Wing highlights
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.arc(-7 * flap, -2, 2.2, 0, Math.PI * 2);
      ctx.arc(7 * flap, -2, 2.2, 0, Math.PI * 2);
      ctx.fill();

      // Moth body
      ctx.fillStyle = '#FFF1F2';
      ctx.beginPath();
      ctx.ellipse(0, 0, 2.8, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Polished night patrol timer bar
    drawGaugeBar(ctx, 100, PACK_H - 20, 360, 9, s.timer / 24, s.timer < 6 ? '#FB7185' : '#A78BFA', 'rgba(255,255,255,0.14)');
    drawVignette(ctx, PACK_W, PACK_H, 0.36);
  },
  getHud: (s) => ({
    score: s.score,
    combo: s.combo,
    lives: s.lives,
    maxLives: s.maxLives,
    metricLabel: 'Còn lại · Đã bắt',
    metricValue: `${s.timer.toFixed(1)}s · ${s.caught}`,
    dangerText: s.timer < 6 ? 'Sắp hết giờ!' : undefined,
  }),
};

/* ============================================================================
 * #15. CỨU HỎA RỪNG TRÚC (Bamboo Firewatch)
 * ========================================================================== */
// 0 = lush bamboo, 1 = burning, 2 = burned ash
interface FirewatchState extends Pack30BaseState {
  grid: number[][]; // 5x6
  spreadTimer: number;
  sparkTimer: number;
  doused: number;
  ashCount: number;
}

const FW_R = 5;
const FW_C = 6;
const FW_CELL = 62;
const FW_OX = (PACK_W - FW_C * FW_CELL) / 2;
const FW_OY = (PACK_H - FW_R * FW_CELL) / 2;

export const bambooFirewatchGame: Pack30GameDef<FirewatchState> = {
  id: 'bamboo-firewatch',
  number: 15,
  title: 'Cứu Hỏa Rừng Trúc',
  category: 'strategy',
  categoryLabel: 'Chiến thuật',
  difficulty: 'Thử thách',
  rule5s: 'Nhấp dập tắt các ô rừng trúc đang cháy trước khi lửa lan rộng thiêu rụi thành tro!',
  twist: 'Ô cháy quá lâu hóa thành tro đen vĩnh viễn — mất quá 10 ô rừng trúc sẽ thua ngay!',
  controlsPc: 'Nhấp chuột vào các ô lửa đỏ để dội nước cứu rừng',
  controlsMobile: 'Chạm trực tiếp vào ô lửa để dập nhanh',
  theme: 'light',
  bgHex: '#EBF2E4',
  surfaceHex: '#F9FCF5',
  borderHex: '#C2D6B2',
  accentHex: '#15803D',
  textHex: '#1D2E1B',
  mutedHex: '#566E52',
  mobilePad: 'tap-only',
  init: (rng) => {
    const grid = Array.from({ length: FW_R }, () => Array.from({ length: FW_C }, () => 0));
    grid[2][2] = 1;
    grid[1][4] = 1;
    return {
      score: 0,
      combo: 0,
      lives: 10,
      maxLives: 10,
      over: false,
      overReason: '',
      rng,
      elapsed: 0,
      grid,
      spreadTimer: 2.3,
      sparkTimer: 2.8,
      doused: 0,
      ashCount: 0,
    };
  },
  step: (s, dt, input, juice, audio) => {
    s.elapsed += dt;

    if (input.justClicked) {
      const c = Math.floor((input.pointerX - FW_OX) / FW_CELL);
      const r = Math.floor((input.pointerY - FW_OY) / FW_CELL);
      if (r >= 0 && r < FW_R && c >= 0 && c < FW_C && s.grid[r][c] === 1) {
        s.grid[r][c] = 0;
        s.doused += 1;
        s.combo += 1;
        const pts = 30 + Math.min(50, s.combo * 5);
        s.score += pts;
        const px = FW_OX + c * FW_CELL + FW_CELL / 2;
        const py = FW_OY + r * FW_CELL + FW_CELL / 2;
        juice.burst(px, py, '#38BDF8', 12, 130, 60);
        juice.popup(px, py - 10, `+${pts}`, '#0284C7');
        audio.playScore(s.combo);
      }
    }

    // New lightning sparks
    s.sparkTimer -= dt;
    if (s.sparkTimer <= 0) {
      s.sparkTimer = Math.max(0.85, 2.6 - s.elapsed * 0.03);
      for (let tries = 0; tries < 10; tries++) {
        const r = Math.floor(s.rng() * FW_R);
        const c = Math.floor(s.rng() * FW_C);
        if (s.grid[r][c] === 0) {
          s.grid[r][c] = 1;
          audio.playTap(210);
          break;
        }
      }
    }

    // Fire spreads & turns burning tiles to permanent ash
    s.spreadTimer -= dt;
    if (s.spreadTimer <= 0) {
      s.spreadTimer = Math.max(1.2, 2.5 - s.elapsed * 0.02);
      const burning: Array<[number, number]> = [];
      for (let r = 0; r < FW_R; r++) {
        for (let c = 0; c < FW_C; c++) {
          if (s.grid[r][c] === 1) burning.push([r, c]);
        }
      }
      for (const [r, c] of burning) {
        // Chance to turn to ash and spread
        if (s.rng() < 0.42) {
          s.grid[r][c] = 2;
          s.ashCount += 1;
          s.lives = Math.max(0, 10 - s.ashCount);
          s.combo = 0;
          juice.addShake(6);
          audio.playHurt();
        }
        const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
        const [dr, dc] = dirs[Math.floor(s.rng() * 4)];
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < FW_R && nc >= 0 && nc < FW_C && s.grid[nr][nc] === 0) {
          s.grid[nr][nc] = 1;
        }
      }

      if (s.ashCount >= 10) {
        s.lives = 0;
        s.over = true;
        s.overReason = 'Quá 10 khu rừng trúc đã bị thiêu rụi thành tro!';
      }
    }
  },
  render: (ctx, s) => {
    // Sunlit terraced bamboo valley background
    const bg = ctx.createLinearGradient(0, 0, 0, PACK_H);
    bg.addColorStop(0, '#EAF3E0');
    bg.addColorStop(1, '#D4E4C5');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, PACK_W, PACK_H);
    drawPaperGrain(ctx, PACK_W, PACK_H, false);

    // Recessed earthen forest plot frame
    drawBeveledTile(
      ctx,
      FW_OX - 12,
      FW_OY - 12,
      FW_C * FW_CELL + 24,
      FW_R * FW_CELL + 24,
      14,
      '#4A6B41',
      '#2E472A',
      '#22361F',
    );

    for (let r = 0; r < FW_R; r++) {
      for (let c = 0; c < FW_C; c++) {
        const x = FW_OX + c * FW_CELL;
        const y = FW_OY + r * FW_CELL;
        const v = s.grid[r][c];

        if (v === 0) {
          // Lush sunlit bamboo plot with vertical swaying bamboo stalks & nodes
          drawBeveledTile(ctx, x + 3, y + 3, FW_CELL - 6, FW_CELL - 6, 9, '#5BB365', '#3B8746', '#2B6133');
          const sway = Math.sin(s.elapsed * 2.4 + r * 0.9 + c * 1.1) * 1.8;
          ctx.strokeStyle = '#86EFAC';
          ctx.lineWidth = 3;
          ctx.lineCap = 'round';
          for (const bx of [17, 31, 45]) {
            ctx.beginPath();
            ctx.moveTo(x + bx, y + FW_CELL - 10);
            ctx.lineTo(x + bx + sway, y + 12);
            ctx.stroke();
            // Bamboo horizontal joint node
            ctx.strokeStyle = '#1E4D25';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(x + bx - 2.5 + sway * 0.5, y + 31);
            ctx.lineTo(x + bx + 2.5 + sway * 0.5, y + 31);
            ctx.stroke();
            ctx.strokeStyle = '#86EFAC';
            ctx.lineWidth = 3;
          }
        } else if (v === 1) {
          // Burning plot with warm glow + layered dancing flame
          drawBeveledTile(ctx, x + 3, y + 3, FW_CELL - 6, FW_CELL - 6, 9, '#EA580C', '#9A3412', '#FDE047');
          drawGlowCircle(ctx, x + FW_CELL / 2, y + FW_CELL / 2, 26, 'rgba(254, 240, 138, 0.38)', 'rgba(249, 115, 22, 0)');
          drawFlame(ctx, x + FW_CELL / 2, y + FW_CELL / 2 + 4, 18, s.elapsed + r + c);
        } else {
          // Charred cracked ash plot
          drawBeveledTile(ctx, x + 3, y + 3, FW_CELL - 6, FW_CELL - 6, 9, '#3F444E', '#1F242B', '#111827');
          ctx.strokeStyle = 'rgba(15, 23, 42, 0.7)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(x + 14, y + 16);
          ctx.lineTo(x + 28, y + 32);
          ctx.lineTo(x + 44, y + 26);
          ctx.moveTo(x + 28, y + 32);
          ctx.lineTo(x + 22, y + 48);
          ctx.stroke();
          // Faint ember dot
          ctx.fillStyle = 'rgba(249, 115, 22, 0.45)';
          ctx.beginPath();
          ctx.arc(x + 28, y + 32, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  },
  getHud: (s) => ({
    score: s.score,
    combo: s.combo,
    lives: s.lives,
    maxLives: s.maxLives,
    metricLabel: 'Đã dập · Tro đen',
    metricValue: `${s.doused} · ${s.ashCount}/10`,
    dangerText: s.ashCount >= 7 ? 'Rừng sắp cháy rụi!' : undefined,
  }),
};

export const STRATEGY_PACK: Pack30GameDef[] = [
  resonanceTowersGame as unknown as Pack30GameDef,
  diceArenaGame as unknown as Pack30GameDef,
  islandCannonGame as unknown as Pack30GameDef,
  fireflyFenceGame as unknown as Pack30GameDef,
  bambooFirewatchGame as unknown as Pack30GameDef,
];
