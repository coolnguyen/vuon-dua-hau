import {
  drawAtmosphericMist,
  drawBeveledTile,
  drawCornerLantern,
  drawFacetedGem,
  drawFlame,
  drawFloatingEmbers,
  drawGaugeBar,
  drawGlowCircle,
  drawPineCanopy,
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
 * #21 Hầm Ngục 1 Bước (one-step-dungeon)
 * Every step moves ALL monsters simultaneously AND toggles tactical spike traps!
 * Lure stronger Boss Knights onto active spikes to impale them!
 * ========================================================================== */
interface DungeonMonster {
  x: number;
  y: number;
  vx: number;
  vy: number;
  atk: number;
  kind: 'slime' | 'goblin' | 'knight';
}

interface DungeonItem {
  x: number;
  y: number;
  kind: 'sword' | 'key' | 'gem' | 'potion';
}

interface DungeonTrap {
  x: number;
  y: number;
}

interface OneStepDungeonState extends Pack30BaseState {
  floor: number;
  px: number;
  py: number;
  vpx: number;
  vpy: number;
  atk: number;
  hasKey: boolean;
  stairsX: number;
  stairsY: number;
  monsters: DungeonMonster[];
  items: DungeonItem[];
  traps: DungeonTrap[];
  turnCount: number;
  turnTimer: number;
  maxTurnTimer: number;
}

const DG_SIZE = 5;
const DG_CELL = 66;
const DG_OX = (PACK_W - DG_SIZE * DG_CELL) / 2;
const DG_OY = 80;

/**
 * BFS shortest-path 1-step monster pursuit on a gridSize×gridSize dungeon,
 * routing cleanly around tiles occupied by other monsters.
 */
export function computeMonsterStep(
  mx: number,
  my: number,
  px: number,
  py: number,
  occupied: ReadonlySet<string>,
  gridSize = DG_SIZE,
): [number, number] {
  if (mx === px && my === py) return [mx, my];
  const dirs: Array<[number, number]> = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  const visited = new Set<string>([`${mx},${my}`]);
  const queue: Array<{ x: number; y: number; firstX: number; firstY: number }> = [];

  for (const [dx, dy] of dirs) {
    const nx = mx + dx;
    const ny = my + dy;
    if (nx < 0 || nx >= gridSize || ny < 0 || ny >= gridSize) continue;
    if (nx === px && ny === py) return [nx, ny];
    const key = `${nx},${ny}`;
    if (occupied.has(key)) continue;
    visited.add(key);
    queue.push({ x: nx, y: ny, firstX: nx, firstY: ny });
  }

  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    for (const [dx, dy] of dirs) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx < 0 || nx >= gridSize || ny < 0 || ny >= gridSize) continue;
      if (nx === px && ny === py) return [cur.firstX, cur.firstY];
      const key = `${nx},${ny}`;
      if (visited.has(key) || occupied.has(key)) continue;
      visited.add(key);
      queue.push({ x: nx, y: ny, firstX: cur.firstX, firstY: cur.firstY });
    }
  }

  return [mx, my];
}

function spawnDungeonFloor(s: OneStepDungeonState): void {
  s.px = 2;
  s.py = 4;
  s.vpx = 2;
  s.vpy = 4;
  s.hasKey = false;
  s.turnCount = 0;
  s.stairsX = Math.floor(s.rng() * DG_SIZE);
  s.stairsY = 0;
  s.monsters = [];
  s.items = [];
  s.traps = [];
  s.maxTurnTimer = Math.max(15, 25 - s.floor * 1.1);
  s.turnTimer = s.maxTurnTimer;

  const used = new Set<string>([`${s.px},${s.py}`, `${s.stairsX},${s.stairsY}`]);
  const pickFree = (): [number, number] => {
    for (let tries = 0; tries < 50; tries++) {
      const x = Math.floor(s.rng() * DG_SIZE);
      const y = Math.floor(s.rng() * DG_SIZE);
      const k = `${x},${y}`;
      if (!used.has(k)) {
        used.add(k);
        return [x, y];
      }
    }
    return [0, 2];
  };

  // Key + Sword + Gem (+ Healing Potion on Floor 2+ when injured)
  const [kx, ky] = pickFree();
  s.items.push({ x: kx, y: ky, kind: 'key' });
  const [sx, sy] = pickFree();
  s.items.push({ x: sx, y: sy, kind: 'sword' });
  const [gx, gy] = pickFree();
  s.items.push({ x: gx, y: gy, kind: 'gem' });
  if (s.floor >= 2 && s.lives < s.maxLives) {
    const [hx, hy] = pickFree();
    s.items.push({ x: hx, y: hy, kind: 'potion' });
  }

  // Tactical alternating spike traps (2 on floor 1, 3 on floor 2+)
  const trapCount = s.floor >= 2 ? 3 : 2;
  for (let i = 0; i < trapCount; i++) {
    const [tx, ty] = pickFree();
    s.traps.push({ x: tx, y: ty });
  }

  // Monsters scaled to player ATK so at least 1 is killable and Boss Knight can be outsmarted via Sword or Spike Traps
  const count = Math.min(5, 2 + Math.floor(s.floor * 0.6));
  for (let i = 0; i < count; i++) {
    const [mx, my] = pickFree();
    const isBoss = i === 0 && s.floor >= 2;
    const atk = isBoss ? s.atk + 1 : Math.max(1, s.atk - (i % 2));
    s.monsters.push({
      x: mx,
      y: my,
      vx: mx,
      vy: my,
      atk,
      kind: isBoss ? 'knight' : i % 2 === 0 ? 'slime' : 'goblin',
    });
  }
}

export const oneStepDungeonGame: Pack30GameDef<OneStepDungeonState> = {
  id: 'one-step-dungeon',
  number: 21,
  title: 'Hầm Ngục 1 Bước',
  category: 'roguelike',
  categoryLabel: 'Roguelike',
  difficulty: 'Thử thách',
  rule5s: 'Nhặt Kiếm (+Lực), Chìa Khóa mở Cổng và dụ quái mạnh bước vào Bẫy Chông đang bật!',
  twist: 'Mỗi bước đi vừa khiến quái đuổi theo 1 ô vừa đảo trạng thái Bẫy Chông — dùng bẫy tiêu diệt cả Kỵ Sĩ Boss!',
  controlsPc: 'WASD / Phím mũi tên hoặc Click ô liền kề',
  controlsMobile: 'Bấm phím hướng D-Pad hoặc chạm ô bên cạnh',
  theme: 'dark',
  bgHex: '#13161E',
  surfaceHex: '#1B202C',
  borderHex: '#2D3548',
  accentHex: '#F59E0B',
  textHex: '#F8FAFC',
  mutedHex: '#94A3B8',
  mobilePad: 'dpad',
  init(rng) {
    const s: OneStepDungeonState = {
      score: 0,
      combo: 0,
      lives: 3,
      maxLives: 3,
      over: false,
      overReason: '',
      rng,
      elapsed: 0,
      floor: 1,
      px: 2,
      py: 4,
      vpx: 2,
      vpy: 4,
      atk: 2,
      hasKey: false,
      stairsX: 2,
      stairsY: 0,
      monsters: [],
      items: [],
      traps: [],
      turnCount: 0,
      turnTimer: 24,
      maxTurnTimer: 24,
    };
    spawnDungeonFloor(s);
    return s;
  },
  step(s, dt, input, juice, audio) {
    s.elapsed += dt;

    // Smooth visual glide for hero and monsters
    const lerp = 1 - Math.exp(-16 * dt);
    s.vpx += (s.px - s.vpx) * lerp;
    s.vpy += (s.py - s.vpy) * lerp;
    for (const m of s.monsters) {
      m.vx += (m.x - m.vx) * lerp;
      m.vy += (m.y - m.vy) * lerp;
    }

    s.turnTimer -= dt;
    if (s.turnTimer <= 0) {
      s.lives -= 1;
      s.combo = 0;
      s.turnTimer = s.maxTurnTimer * 0.65;
      audio.playHurt();
      juice.addShake(9);
      juice.addFlash('#EF4444', 0.25);
      juice.popup(PACK_W / 2, 70, 'SẬP ĐÁ! -1 HP', '#FCA5A5');
      if (s.lives <= 0) {
        s.over = true;
        s.overReason = `Trần hầm sập ở Tầng ${s.floor}.`;
      }
      return;
    }

    let dx = 0;
    let dy = 0;
    if (input.justPressed.has('ArrowLeft') || input.justPressed.has('KeyA')) dx = -1;
    else if (input.justPressed.has('ArrowRight') || input.justPressed.has('KeyD')) dx = 1;
    else if (input.justPressed.has('ArrowUp') || input.justPressed.has('KeyW')) dy = -1;
    else if (input.justPressed.has('ArrowDown') || input.justPressed.has('KeyS')) dy = 1;
    else if (input.justClicked) {
      const gx = Math.floor((input.pointerX - DG_OX) / DG_CELL);
      const gy = Math.floor((input.pointerY - DG_OY) / DG_CELL);
      if (gx >= 0 && gx < DG_SIZE && gy >= 0 && gy < DG_SIZE) {
        const diffX = gx - s.px;
        const diffY = gy - s.py;
        if (Math.abs(diffX) + Math.abs(diffY) === 1) {
          dx = diffX;
          dy = diffY;
        }
      }
    }

    if (dx === 0 && dy === 0) return;

    const nx = clamp(s.px + dx, 0, DG_SIZE - 1);
    const ny = clamp(s.py + dy, 0, DG_SIZE - 1);
    if (nx === s.px && ny === s.py) return;
    const cx = DG_OX + nx * DG_CELL + DG_CELL / 2;
    const cy = DG_OY + ny * DG_CELL + DG_CELL / 2;

    // Check monster on target tile
    const hitIdx = s.monsters.findIndex((m) => m.x === nx && m.y === ny);
    if (hitIdx >= 0) {
      const m = s.monsters[hitIdx];
      if (s.atk >= m.atk) {
        s.monsters.splice(hitIdx, 1);
        s.px = nx;
        s.py = ny;
        s.combo += 1;
        const pts = 110 + s.combo * 25;
        s.score += pts;
        audio.playParry();
        juice.sparkBurst(cx, cy, '#FBBF24', 14, 190, 90);
        juice.burst(cx, cy, '#F97316', 10, 140, 90);
        juice.addHitstop(0.045);
        juice.popup(cx, cy - 12, `+${pts}`, '#FDE68A');
      } else {
        s.lives -= 1;
        s.combo = 0;
        audio.playHurt();
        juice.addShake(9);
        juice.addFlash('#EF4444', 0.25);
        juice.popup(cx, cy - 12, `QUÁ MẠNH (${m.atk})! -1 HP`, '#FCA5A5');
        if (s.lives <= 0) {
          s.over = true;
          s.overReason = `Bị quái vật cấp ${m.atk} hạ gục ở Tầng ${s.floor}.`;
        }
        return;
      }
    } else {
      s.px = nx;
      s.py = ny;
      audio.playTap(340);
    }

    // Advance turn & toggle tactical spike traps
    s.turnCount += 1;
    const trapsActive = s.turnCount % 2 === 1;

    // Check if hero stepped onto a raised spike trap
    if (trapsActive && s.traps.some((t) => t.x === s.px && t.y === s.py)) {
      s.lives -= 1;
      s.combo = 0;
      audio.playHurt();
      juice.addShake(8);
      juice.addFlash('#EF4444', 0.22);
      juice.sparkBurst(cx, cy, '#EF4444', 14, 180, 100);
      juice.popup(cx, cy - 14, 'BẪY CHÔNG! -1 HP', '#FCA5A5');
      if (s.lives <= 0) {
        s.over = true;
        s.overReason = `Giẫm phải Bẫy Chông ở Tầng ${s.floor}.`;
        return;
      }
    }

    // Collect items
    for (let i = s.items.length - 1; i >= 0; i--) {
      const it = s.items[i];
      if (it.x === s.px && it.y === s.py) {
        s.items.splice(i, 1);
        if (it.kind === 'sword') {
          s.atk += 1;
          s.score += 75;
          audio.playScore(3);
          juice.sparkBurst(cx, cy, '#38BDF8', 14, 160, 60);
          juice.popup(cx, cy - 14, '+1 LỰC KIẾM', '#7DD3FC');
        } else if (it.kind === 'key') {
          s.hasKey = true;
          s.score += 95;
          audio.playScore(5);
          juice.ring(cx, cy, '#FBBF24', 46);
          juice.popup(cx, cy - 14, 'MỞ CẦU THANG!', '#FDE047');
        } else if (it.kind === 'potion') {
          s.lives = Math.min(s.maxLives, s.lives + 1);
          s.score += 65;
          audio.playScore(4);
          juice.burst(cx, cy, '#FB7185', 14, 140, 60);
          juice.ring(cx, cy, '#FDA4AF', 38);
          juice.popup(cx, cy - 14, '+1 HP HỒI MÁU!', '#FDA4AF');
        } else {
          s.score += 135;
          audio.playScore(4);
          juice.burst(cx, cy, '#34D399', 14, 140, 80);
          juice.popup(cx, cy - 14, '+135 NGỌC', '#6EE7B7');
        }
      }
    }

    // Check stairs
    if (s.hasKey && s.px === s.stairsX && s.py === s.stairsY) {
      s.floor += 1;
      s.score += 240;
      audio.playFanfare();
      juice.addFlash('#F59E0B', 0.2);
      juice.popup(PACK_W / 2, DG_OY + 20, `TẦNG ${s.floor}! +240`, '#FDE68A');
      spawnDungeonFloor(s);
      return;
    }

    // Simultaneous monster turn with BFS pursuit + Spike Trap impalement!
    const occupied = new Set<string>(s.monsters.map((m) => `${m.x},${m.y}`));
    const surviving: DungeonMonster[] = [];
    for (const m of s.monsters) {
      occupied.delete(`${m.x},${m.y}`);
      const [tx, ty] = computeMonsterStep(m.x, m.y, s.px, s.py, occupied, DG_SIZE);
      if (tx === s.px && ty === s.py) {
        // Monster attacks player
        s.lives -= 1;
        s.combo = 0;
        audio.playHurt();
        juice.addShake(8);
        juice.addFlash('#EF4444', 0.22);
        const pxC = DG_OX + s.px * DG_CELL + DG_CELL / 2;
        const pyC = DG_OY + s.py * DG_CELL + DG_CELL / 2;
        juice.popup(pxC, pyC - 16, '-1 HP', '#FCA5A5');
        occupied.add(`${m.x},${m.y}`);
        surviving.push(m);
        if (s.lives <= 0) {
          s.over = true;
          s.overReason = `Bị phục kích trong Hầm Ngục Tầng ${s.floor}.`;
          s.monsters = surviving;
          return;
        }
      } else if (!occupied.has(`${tx},${ty}`)) {
        // Did this monster walk straight onto a raised spike trap?
        if (trapsActive && s.traps.some((t) => t.x === tx && t.y === ty)) {
          s.combo += 1;
          const pts = 145 + s.combo * 25;
          s.score += pts;
          const txC = DG_OX + tx * DG_CELL + DG_CELL / 2;
          const tyC = DG_OY + ty * DG_CELL + DG_CELL / 2;
          audio.playParry();
          juice.sparkBurst(txC, tyC, '#FBBF24', 18, 220, 120);
          juice.ring(txC, tyC, '#F97316', 44);
          juice.addHitstop(0.04);
          juice.popup(txC, tyC - 16, `BẪY DIỆT QUÁI! +${pts}`, '#FDE047');
          // Monster is eliminated and does NOT occupy the tile
        } else {
          m.x = tx;
          m.y = ty;
          occupied.add(`${m.x},${m.y}`);
          surviving.push(m);
        }
      } else {
        occupied.add(`${m.x},${m.y}`);
        surviving.push(m);
      }
    }
    s.monsters = surviving;
  },
  render(ctx, s) {
    // Torchlit dungeon crypt chamber backdrop
    const bg = ctx.createRadialGradient(PACK_W * 0.5, PACK_H * 0.52, 40, PACK_W * 0.5, PACK_H * 0.5, 340);
    bg.addColorStop(0, '#22283A');
    bg.addColorStop(0.65, '#131723');
    bg.addColorStop(1, '#090B11');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, PACK_W, PACK_H);

    // Subtle crypt stone brick lines on left/right walls
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.05)';
    ctx.lineWidth = 1;
    for (let y = 20; y < PACK_H; y += 34) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(PACK_W, y);
      ctx.stroke();
    }

    // Drifting dungeon mist
    drawAtmosphericMist(ctx, PACK_W, PACK_H, s.elapsed, 'rgba(148, 163, 184, 0.05)', 3);

    // 4 flickering wall lanterns lighting the crypt corners
    drawCornerLantern(ctx, 42, 74, s.elapsed, 0.2, '#F59E0B');
    drawCornerLantern(ctx, PACK_W - 42, 74, s.elapsed, 1.8, '#F59E0B');
    drawCornerLantern(ctx, 42, PACK_H - 96, s.elapsed, 3.1, '#FB923C');
    drawCornerLantern(ctx, PACK_W - 42, PACK_H - 96, s.elapsed, 4.6, '#FB923C');

    // Top ceiling collapse bar
    const ratio = clamp(s.turnTimer / s.maxTurnTimer, 0, 1);
    drawGaugeBar(ctx, DG_OX, 22, DG_SIZE * DG_CELL, 13, ratio, ratio < 0.32 ? '#EF4444' : '#F59E0B', '#1B2231');

    const trapsActive = s.turnCount % 2 === 1;
    ctx.font = '800 11.5px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#E2E8F0';
    ctx.fillText(`TẦNG ${s.floor} · CÔNG ${s.atk}`, DG_OX, 54);

    ctx.textAlign = 'center';
    ctx.fillStyle = trapsActive ? '#F87171' : '#94A3B8';
    ctx.fillText(trapsActive ? 'BẪY CHÔNG: BẬT' : 'BẪY CHÔNG: ẨN', PACK_W / 2, 54);

    ctx.textAlign = 'right';
    ctx.fillStyle = s.hasKey ? '#FDE047' : '#94A3B8';
    ctx.fillText(s.hasKey ? 'CỔNG: ĐÃ MỞ' : 'TÌM CHÌA KHÓA', DG_OX + DG_SIZE * DG_CELL, 54);

    // Carved stone board recess
    drawBeveledTile(
      ctx,
      DG_OX - 8,
      DG_OY - 8,
      DG_SIZE * DG_CELL + 16,
      DG_SIZE * DG_CELL + 16,
      14,
      '#131824',
      '#0B0E16',
      '#2B354B',
    );

    // Beveled stone dungeon tiles with subtle stone fracture seams
    for (let y = 0; y < DG_SIZE; y++) {
      for (let x = 0; x < DG_SIZE; x++) {
        const tx = DG_OX + x * DG_CELL;
        const ty = DG_OY + y * DG_CELL;
        const isAdj = Math.abs(x - s.px) + Math.abs(y - s.py) === 1;
        const even = (x + y) % 2 === 0;
        drawBeveledTile(
          ctx,
          tx + 3,
          ty + 3,
          DG_CELL - 6,
          DG_CELL - 6,
          9,
          even ? '#252E42' : '#2C364D',
          even ? '#1B2232' : '#20283B',
          isAdj ? 'rgba(251, 191, 36, 0.58)' : 'rgba(255,255,255,0.06)',
        );
        // Subtle deterministic stone crack seam
        if ((x * 7 + y * 13) % 3 === 0) {
          ctx.strokeStyle = 'rgba(9, 12, 20, 0.38)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(tx + 12, ty + 14);
          ctx.lineTo(tx + 24, ty + 22);
          ctx.lineTo(tx + 19, ty + 32);
          ctx.stroke();
        }
      }
    }

    // Tactical Alternating Spike Traps
    for (const trap of s.traps) {
      const tx = DG_OX + trap.x * DG_CELL + DG_CELL / 2;
      const ty = DG_OY + trap.y * DG_CELL + DG_CELL / 2;
      if (trapsActive) {
        // Active raised gleaming steel spikes
        drawGlowCircle(ctx, tx, ty, 28, 'rgba(239, 68, 68, 0.3)', 'rgba(239, 68, 68, 0)');
        ctx.strokeStyle = 'rgba(248, 113, 113, 0.65)';
        ctx.lineWidth = 1.6;
        roundRect(ctx, tx - 24, ty - 24, 48, 48, 7);
        ctx.stroke();
        const pts: Array<[number, number]> = [
          [-13, -11],
          [13, -11],
          [0, 0],
          [-13, 12],
          [13, 12],
        ];
        for (const [ox, oy] of pts) {
          ctx.fillStyle = '#0F172A';
          ctx.beginPath();
          ctx.ellipse(tx + ox, ty + oy + 5, 6.5, 2.8, 0, 0, Math.PI * 2);
          ctx.fill();
          // Steel pyramid spike
          ctx.fillStyle = '#CBD5E1';
          ctx.beginPath();
          ctx.moveTo(tx + ox, ty + oy - 11);
          ctx.lineTo(tx + ox + 5.5, ty + oy + 5);
          ctx.lineTo(tx + ox - 5.5, ty + oy + 5);
          ctx.closePath();
          ctx.fill();
          // Shaded side
          ctx.fillStyle = '#64748B';
          ctx.beginPath();
          ctx.moveTo(tx + ox, ty + oy - 11);
          ctx.lineTo(tx + ox + 5.5, ty + oy + 5);
          ctx.lineTo(tx + ox, ty + oy + 5);
          ctx.closePath();
          ctx.fill();
          // Crimson lethal tip gleam
          ctx.fillStyle = '#F87171';
          ctx.beginPath();
          ctx.arc(tx + ox, ty + oy - 10, 1.7, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // Retracted iron spike holes (warning pulse: will pop up on NEXT step!)
        const pulse = 0.25 + 0.15 * Math.sin(s.elapsed * 5);
        ctx.strokeStyle = `rgba(251, 191, 36, ${pulse})`;
        ctx.lineWidth = 1.2;
        roundRect(ctx, tx - 22, ty - 22, 44, 44, 6);
        ctx.stroke();
        const holes: Array<[number, number]> = [
          [-12, -10],
          [12, -10],
          [0, 0],
          [-12, 11],
          [12, 11],
        ];
        for (const [ox, oy] of holes) {
          ctx.fillStyle = '#090D16';
          ctx.beginPath();
          ctx.arc(tx + ox, ty + oy, 4.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#475569';
          ctx.beginPath();
          ctx.arc(tx + ox, ty + oy, 1.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Ornate dungeon stairs / locked iron gate
    const stX = DG_OX + s.stairsX * DG_CELL + DG_CELL / 2;
    const stY = DG_OY + s.stairsY * DG_CELL + DG_CELL / 2;
    if (s.hasKey) {
      drawGlowCircle(ctx, stX, stY, 34, 'rgba(251, 191, 36, 0.45)', 'rgba(251, 191, 36, 0)');
      drawBeveledTile(ctx, stX - 22, stY - 22, 44, 44, 10, '#FBBF24', '#B45309', '#FEF08A');
      ctx.fillStyle = '#451A03';
      ctx.fillRect(stX - 13, stY - 12, 26, 5);
      ctx.fillRect(stX - 10, stY - 4, 20, 5);
      ctx.fillRect(stX - 7, stY + 4, 14, 5);
      ctx.fillStyle = '#FEF9C3';
      ctx.font = '900 9px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('CỔNG', stX, stY + 18);
    } else {
      drawBeveledTile(ctx, stX - 22, stY - 22, 44, 44, 10, '#334155', '#1E293B', '#64748B');
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 2.2;
      for (const bx of [-10, 0, 10]) {
        ctx.beginPath();
        ctx.moveTo(stX + bx, stY - 16);
        ctx.lineTo(stX + bx, stY + 8);
        ctx.stroke();
      }
      ctx.fillStyle = '#CBD5E1';
      ctx.font = '800 9px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('KHÓA', stX, stY + 18);
    }

    // Crafted vector dungeon items (Sword, Key, Faceted Gem, Ruby Healing Potion)
    for (const it of s.items) {
      const ix = DG_OX + it.x * DG_CELL + DG_CELL / 2;
      const iy = DG_OY + it.y * DG_CELL + DG_CELL / 2;
      const bob = Math.sin(s.elapsed * 4.5 + it.x + it.y) * 2.2;
      if (it.kind === 'sword') {
        drawGlowCircle(ctx, ix, iy, 25, 'rgba(56, 189, 248, 0.34)', 'rgba(56, 189, 248, 0)');
        ctx.save();
        ctx.translate(ix, iy + bob);
        ctx.rotate(-0.65);
        ctx.fillStyle = '#E0F2FE';
        ctx.beginPath();
        ctx.moveTo(0, -19);
        ctx.lineTo(5, 4);
        ctx.lineTo(-5, 4);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = '#F59E0B';
        ctx.fillRect(-10, 3, 20, 4);
        ctx.fillStyle = '#78350F';
        ctx.fillRect(-3, 7, 6, 9);
        ctx.restore();
      } else if (it.kind === 'key') {
        drawGlowCircle(ctx, ix, iy, 25, 'rgba(250, 204, 21, 0.38)', 'rgba(250, 204, 21, 0)');
        ctx.save();
        ctx.translate(ix, iy + bob);
        ctx.strokeStyle = '#FACC15';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(-7, 0, 7, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#FACC15';
        ctx.fillRect(0, -2, 16, 4);
        ctx.fillRect(8, 2, 3, 6);
        ctx.fillRect(13, 2, 3, 5);
        ctx.restore();
      } else if (it.kind === 'potion') {
        drawGlowCircle(ctx, ix, iy, 25, 'rgba(251, 113, 133, 0.36)', 'rgba(251, 113, 133, 0)');
        ctx.save();
        ctx.translate(ix, iy + bob);
        // Flask neck & cork
        ctx.fillStyle = '#D97706';
        ctx.fillRect(-3.5, -17, 7, 4);
        ctx.fillStyle = '#E2E8F0';
        ctx.fillRect(-4.5, -13, 9, 5);
        // Ruby potion belly
        const pg = ctx.createRadialGradient(-3, 2, 2, 0, 4, 12);
        pg.addColorStop(0, '#FDA4AF');
        pg.addColorStop(1, '#E11D48');
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.arc(0, 4, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.65)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        // Plus emblem
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(-4.5, 2.5, 9, 2.8);
        ctx.fillRect(-1.4, -0.5, 2.8, 9);
        ctx.restore();
      } else {
        drawGlowCircle(ctx, ix, iy, 22, 'rgba(52, 211, 153, 0.32)', 'rgba(52, 211, 153, 0)');
        drawFacetedGem(ctx, ix, iy + bob, 14, '#10B981', '#A7F3D0', '#047857');
      }
    }

    // Subtle next-step pursuit intent dots for monsters so player can plan Spike Trap lures
    const previewOcc = new Set<string>(s.monsters.map((m) => `${m.x},${m.y}`));
    for (const m of s.monsters) {
      previewOcc.delete(`${m.x},${m.y}`);
      const [nx, ny] = computeMonsterStep(m.x, m.y, s.px, s.py, previewOcc, DG_SIZE);
      previewOcc.add(`${m.x},${m.y}`);
      if (nx !== m.x || ny !== m.y) {
        const ix = DG_OX + nx * DG_CELL + DG_CELL / 2;
        const iy = DG_OY + ny * DG_CELL + DG_CELL / 2;
        const mxC = DG_OX + m.vx * DG_CELL + DG_CELL / 2;
        const myC = DG_OY + m.vy * DG_CELL + DG_CELL / 2;
        ctx.strokeStyle = 'rgba(248, 113, 113, 0.28)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(mxC, myC);
        ctx.lineTo(ix, iy);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // Distinct animated dungeon monsters (Slime / Goblin / Boss Knight)
    for (let i = 0; i < s.monsters.length; i++) {
      const m = s.monsters[i];
      const mx = DG_OX + m.vx * DG_CELL + DG_CELL / 2;
      const my = DG_OY + m.vy * DG_CELL + DG_CELL / 2;
      const killable = s.atk >= m.atk;
      const breath = Math.sin(s.elapsed * 4.5 + i * 1.7) * 1.6;

      // Ground shadow
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.beginPath();
      ctx.ellipse(mx, my + 19, 17, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      if (m.kind === 'slime') {
        const sg = ctx.createRadialGradient(mx - 5, my - 5 + breath, 3, mx, my, 21);
        sg.addColorStop(0, killable ? '#86EFAC' : '#FCA5A5');
        sg.addColorStop(1, killable ? '#15803D' : '#B91C1C');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(mx, my + 4 + breath * 0.5, 18, Math.PI, 0);
        ctx.lineTo(mx + 19, my + 16);
        ctx.quadraticCurveTo(mx, my + 21, mx - 19, my + 16);
        ctx.closePath();
        ctx.fill();
        // Glossy slime highlight
        ctx.fillStyle = 'rgba(255,255,255,0.42)';
        ctx.beginPath();
        ctx.ellipse(mx - 7, my - 4 + breath * 0.5, 5, 2.5, -0.4, 0, Math.PI * 2);
        ctx.fill();
      } else if (m.kind === 'goblin') {
        // Pointed goblin ears
        ctx.fillStyle = killable ? '#EA580C' : '#DC2626';
        ctx.beginPath();
        ctx.moveTo(mx - 14, my - 4 + breath);
        ctx.lineTo(mx - 25, my - 13 + breath);
        ctx.lineTo(mx - 12, my + 4 + breath);
        ctx.moveTo(mx + 14, my - 4 + breath);
        ctx.lineTo(mx + 25, my - 13 + breath);
        ctx.lineTo(mx + 12, my + 4 + breath);
        ctx.fill();
        drawBeveledTile(
          ctx,
          mx - 17,
          my - 17 + breath,
          34,
          34,
          11,
          killable ? '#F97316' : '#EF4444',
          killable ? '#9A3412' : '#991B1B',
          killable ? '#FDBA74' : '#FCA5A5',
        );
        // Tiny goblin dagger at side
        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(mx + 18, my + 10 + breath);
        ctx.lineTo(mx + 24, my - 2 + breath);
        ctx.stroke();
      } else {
        // Armored horned knight boss with gilded horns & crimson plume
        ctx.fillStyle = '#EF4444';
        ctx.beginPath();
        ctx.ellipse(mx, my - 21 + breath, 7, 4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FDE047';
        ctx.beginPath();
        ctx.moveTo(mx - 12, my - 14 + breath);
        ctx.lineTo(mx - 20, my - 26 + breath);
        ctx.lineTo(mx - 5, my - 16 + breath);
        ctx.moveTo(mx + 12, my - 14 + breath);
        ctx.lineTo(mx + 20, my - 26 + breath);
        ctx.lineTo(mx + 5, my - 16 + breath);
        ctx.fill();
        drawBeveledTile(ctx, mx - 20, my - 18 + breath, 40, 38, 9, '#991B1B', '#450A0A', '#FCA5A5');
      }

      // Fierce eyes
      ctx.fillStyle = '#FEF08A';
      ctx.fillRect(mx - 9, my - 8 + breath * 0.7, 5, 3.5);
      ctx.fillRect(mx + 4, my - 8 + breath * 0.7, 5, 3.5);

      // Threat-color-coded ATK power badge (Emerald = killable, Crimson = lethal)
      ctx.fillStyle = 'rgba(10, 14, 24, 0.85)';
      roundRect(ctx, mx - 15, my + 2, 30, 17, 6);
      ctx.fill();
      ctx.strokeStyle = killable ? '#34D399' : '#F87171';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = killable ? '#A7F3D0' : '#FECACA';
      ctx.font = '900 11.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`C${m.atk}`, mx, my + 14);
    }

    // Armored Azure Hero with gleaming blade & smooth tile glide
    const px = DG_OX + s.vpx * DG_CELL + DG_CELL / 2;
    const py = DG_OY + s.vpy * DG_CELL + DG_CELL / 2;
    const heroBob = Math.sin(s.elapsed * 4.2) * 1.3;
    drawGlowCircle(ctx, px, py, 30, 'rgba(59, 130, 246, 0.38)', 'rgba(59, 130, 246, 0)');

    // Hero's miniature steel sword held on right
    ctx.save();
    ctx.translate(px + 20, py + 2 + heroBob);
    ctx.rotate(0.28);
    ctx.fillStyle = '#E0F2FE';
    ctx.fillRect(-2, -16, 4, 18);
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(-6, 1, 12, 3);
    ctx.restore();

    const pg = ctx.createRadialGradient(px - 6, py - 6 + heroBob, 3, px, py + heroBob, 22);
    pg.addColorStop(0, '#60A5FA');
    pg.addColorStop(1, '#1D4ED8');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(px, py + heroBob, 21, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#E0F2FE';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    // Helmet plume
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.moveTo(px - 5, py - 19 + heroBob);
    ctx.quadraticCurveTo(px, py - 28 + heroBob, px + 7, py - 19 + heroBob);
    ctx.closePath();
    ctx.fill();
    // Visor slit
    ctx.fillStyle = '#0F172A';
    roundRect(ctx, px - 12, py - 10 + heroBob, 24, 6, 3);
    ctx.fill();
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(px - 7, py - 8 + heroBob, 4, 2.5);
    ctx.fillRect(px + 3, py - 8 + heroBob, 4, 2.5);
    // Player ATK readout
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`C${s.atk}`, px, py + 12 + heroBob);

    drawVignette(ctx, PACK_W, PACK_H, 0.36);
  },
  getHud(s) {
    return {
      score: s.score,
      combo: s.combo,
      lives: s.lives,
      maxLives: s.maxLives,
      metricLabel: 'Tầng · Lực',
      metricValue: `T${s.floor} · Công ${s.atk}`,
      dangerText: s.turnTimer < 3 ? 'SẮP SẬP!' : undefined,
    };
  },
};


/* ============================================================================
 * #22 Thợ Rèn Kiếm 3 Mệnh (blade-forge)
 * Forge blades to Target Power before Heat reaches 100° and shatters!
 * ========================================================================== */
interface BladeForgeState extends Pack30BaseState {
  forged: number;
  power: number;
  targetPower: number;
  heat: number;
  coolCooldown: number;
  hammerAnim: number;
  anvilRecoil: number;
  steamTimer: number;
  bladeName: string;
}

const BLADE_NAMES = ['Đoản Đao', 'Kiếm Tre', 'Thanh Long', 'Huyết Nguyệt', 'Thiên Lôi'];

/**
 * Pure thermal forging strike solver: striking inside the 55°–82° golden forging window yields bonus power!
 */
export function computeForgeStrike(
  heat: number,
  kind: 'light' | 'heavy',
): { powerGain: number; heatDelta: number; sweetSpot: boolean } {
  const sweetSpot = heat >= 55 && heat <= 82;
  if (kind === 'light') {
    return { powerGain: sweetSpot ? 15 : 11, heatDelta: 13, sweetSpot };
  }
  return { powerGain: sweetSpot ? 32 : 22, heatDelta: 27, sweetSpot };
}

function blackbodySteelStops(heat: number): [string, string, string] {
  if (heat < 32) return ['#475569', '#94A3B8', '#E2E8F0'];
  if (heat < 55) return ['#7F1D1D', '#DC2626', '#FCA5A5'];
  if (heat <= 82) return ['#C2410C', '#F97316', '#FEF08A'];
  return ['#EA580C', '#FDE047', '#FFFFFF'];
}

function nextForgeOrder(s: BladeForgeState): void {
  s.power = 0;
  s.heat = 24 + Math.min(24, s.forged * 3);
  s.targetPower = 52 + s.forged * 12 + Math.floor(s.rng() * 14);
  s.bladeName = BLADE_NAMES[s.forged % BLADE_NAMES.length];
}

export const bladeForgeGame: Pack30GameDef<BladeForgeState> = {
  id: 'blade-forge',
  number: 22,
  title: 'Thợ Rèn Kiếm 3 Mệnh',
  category: 'roguelike',
  categoryLabel: 'Roguelike',
  difficulty: 'Thử thách',
  rule5s: 'Đập búa rèn thanh kiếm đạt đủ Độ Cứng mục tiêu trước khi nhiệt độ vượt 100°C.',
  twist: 'Lò nung tự tăng nhiệt liên tục — canh khung Vàng 55°–82° để đập Chí Mạng +35% và tôi nước đúng nhịp!',
  controlsPc: '[1]/← Đập nhẹ · [2]/→ Đập mạnh · [Space]/↓ Tôi nước (hoặc Click nút)',
  controlsMobile: 'Chạm 3 vùng Đập Nhẹ / Tôi Nước / Đập Mạnh ngay trên màn hình',
  theme: 'dark',
  bgHex: '#1A1210',
  surfaceHex: '#271A16',
  borderHex: '#472E26',
  accentHex: '#FF6B35',
  textHex: '#FFF5EB',
  mutedHex: '#C7A99B',
  mobilePad: 'lr-action',
  actionLabel: 'Tôi nước',
  init(rng) {
    const s: BladeForgeState = {
      score: 0,
      combo: 0,
      lives: 3,
      maxLives: 3,
      over: false,
      overReason: '',
      rng,
      elapsed: 0,
      forged: 0,
      power: 0,
      targetPower: 56,
      heat: 25,
      coolCooldown: 0,
      hammerAnim: 0,
      anvilRecoil: 0,
      steamTimer: 0,
      bladeName: BLADE_NAMES[0],
    };
    nextForgeOrder(s);
    return s;
  },
  step(s, dt, input, juice, audio) {
    s.elapsed += dt;
    s.coolCooldown = Math.max(0, s.coolCooldown - dt);
    s.hammerAnim = Math.max(0, s.hammerAnim - dt * 5.2);
    s.anvilRecoil = Math.max(0, s.anvilRecoil - dt * 18);
    s.steamTimer = Math.max(0, s.steamTimer - dt);

    // Furnace passively heats blade!
    const passiveHeat = 8.2 + s.forged * 1.15;
    s.heat += passiveHeat * dt;

    let action: 'light' | 'heavy' | 'quench' | null = null;
    if (input.justPressed.has('Digit1') || input.justPressed.has('ArrowLeft') || input.justPressed.has('KeyA')) {
      action = 'light';
    } else if (
      input.justPressed.has('Digit2') ||
      input.justPressed.has('ArrowRight') ||
      input.justPressed.has('KeyD')
    ) {
      action = 'heavy';
    } else if (
      input.justPressed.has('Space') ||
      input.justPressed.has('Digit3') ||
      input.justPressed.has('ArrowDown') ||
      input.justPressed.has('KeyS')
    ) {
      action = 'quench';
    } else if (input.justClicked && input.pointerY > 300) {
      if (input.pointerX < PACK_W / 3) action = 'light';
      else if (input.pointerX < (PACK_W * 2) / 3) action = 'quench';
      else action = 'heavy';
    }

    if (action === 'light') {
      s.hammerAnim = 0.85;
      s.anvilRecoil = 2.2;
      const strike = computeForgeStrike(s.heat, 'light');
      s.power += strike.powerGain;
      s.heat += strike.heatDelta;
      audio.playTap(strike.sweetSpot ? 520 : 440);
      juice.sparkBurst(PACK_W / 2 + 12, 212, strike.sweetSpot ? '#FEF08A' : '#FDBA74', strike.sweetSpot ? 13 : 9, 175, 220);
      juice.popup(
        PACK_W / 2 - 42,
        175,
        strike.sweetSpot ? `ĐẸP +${strike.powerGain}!` : `+${strike.powerGain} Rèn`,
        strike.sweetSpot ? '#FDE047' : '#FDE68A',
      );
    } else if (action === 'heavy') {
      s.hammerAnim = 1;
      s.anvilRecoil = 5.2;
      const strike = computeForgeStrike(s.heat, 'heavy');
      s.power += strike.powerGain;
      s.heat += strike.heatDelta;
      audio.playParry();
      juice.addShake(strike.sweetSpot ? 8 : 5.5);
      juice.addHitstop(strike.sweetSpot ? 0.05 : 0.03);
      juice.sparkBurst(PACK_W / 2 + 14, 212, strike.sweetSpot ? '#FDE047' : '#FB923C', strike.sweetSpot ? 22 : 14, 240, 260);
      if (strike.sweetSpot) juice.ring(PACK_W / 2 + 14, 212, '#FDE047', 54);
      juice.popup(
        PACK_W / 2 + 40,
        166,
        strike.sweetSpot ? `CHÍ MẠNG +${strike.powerGain}!` : `+${strike.powerGain} Mạnh`,
        strike.sweetSpot ? '#FDE047' : '#FB923C',
      );
    } else if (action === 'quench') {
      if (s.coolCooldown <= 0) {
        s.heat = Math.max(12, s.heat - 36);
        s.coolCooldown = 0.55;
        s.steamTimer = 0.85;
        audio.playScore(2);
        juice.burst(PACK_W / 2, 212, '#BAE6FD', 16, 130, -90);
        juice.popup(PACK_W / 2, 165, '-36° TÔI NƯỚC', '#7DD3FC');
      }
    }

    if (s.heat >= 100) {
      s.lives -= 1;
      s.combo = 0;
      audio.playHurt();
      juice.addShake(12);
      juice.addFlash('#EF4444', 0.3);
      juice.sparkBurst(PACK_W / 2, 204, '#EF4444', 24, 240, 180);
      juice.popup(PACK_W / 2, 150, 'KIẾM NỨT VỠ! -1 MỆNH', '#FCA5A5');
      if (s.lives <= 0) {
        s.over = true;
        s.overReason = `Quá nhiệt làm vỡ cả 3 phôi kiếm sau khi rèn ${s.forged} thanh.`;
      } else {
        s.heat = 28;
        s.power = Math.max(0, Math.floor(s.power * 0.45));
      }
      return;
    }

    if (s.power >= s.targetPower) {
      s.forged += 1;
      s.combo += 1;
      const bonus = Math.round(160 + s.combo * 40 + (100 - s.heat) * 1.5);
      s.score += bonus;
      audio.playFanfare();
      juice.ring(PACK_W / 2, 200, '#FACC15', 82);
      juice.sparkBurst(PACK_W / 2, 200, '#FDE047', 24, 210, 140);
      juice.popup(PACK_W / 2, 145, `HOÀN THÀNH ${s.bladeName.toUpperCase()} +${bonus}`, '#FDE047');
      nextForgeOrder(s);
    }
  },
  render(ctx, s) {
    const heatIntensity = clamp(s.heat / 100, 0.15, 1);
    const inSweetSpot = s.heat >= 55 && s.heat <= 82;

    // Roaring blacksmith furnace glow backdrop
    const g = ctx.createRadialGradient(PACK_W / 2, 224, 18, PACK_W / 2, 224, 315);
    g.addColorStop(0, s.heat > 80 ? '#881337' : inSweetSpot ? '#7C2D12' : '#4A2012');
    g.addColorStop(0.55, '#261410');
    g.addColorStop(1, '#100A08');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, PACK_W, PACK_H);

    // Stone brick forge hearth arch + roaring coal bed behind anvil
    ctx.fillStyle = '#1B110E';
    ctx.strokeStyle = '#573B30';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(PACK_W / 2, 250, 128, Math.PI, 0);
    ctx.lineTo(PACK_W / 2 + 128, 306);
    ctx.lineTo(PACK_W / 2 - 128, 306);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing furnace flames inside hearth arch
    drawGlowCircle(ctx, PACK_W / 2, 258, 110, `rgba(249, 115, 22, ${0.18 + heatIntensity * 0.34})`, 'rgba(249, 115, 22, 0)');
    for (let i = -2; i <= 2; i++) {
      drawFlame(ctx, PACK_W / 2 + i * 38, 286, 15 + heatIntensity * 14 + (i % 2 === 0 ? 4 : 0), s.elapsed + i * 0.9);
    }

    // Wooden quenching water trough on left side of smithy
    drawBeveledTile(ctx, 28, 252, 84, 46, 8, '#78350F', '#451A03', '#92400E');
    ctx.fillStyle = '#0284C7';
    ctx.beginPath();
    ctx.ellipse(70, 256, 36, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(70, 256, 20 + Math.sin(s.elapsed * 4) * 4, 3.5, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Animated rising furnace embers
    const emberSpan = PACK_W - 160;
    for (let i = 0; i < 20; i++) {
      const ex = 80 + ((((i * 73 + Math.sin(s.elapsed * 2.4 + i) * 26) % emberSpan) + emberSpan) % emberSpan);
      const ey = 312 - ((s.elapsed * (46 + (i % 4) * 16) + i * 37) % 200);
      ctx.fillStyle = `rgba(253, 186, 116, ${0.28 + heatIntensity * 0.52})`;
      ctx.beginPath();
      ctx.arc(ex, ey, i % 3 === 0 ? 2.3 : 1.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Order header
    ctx.fillStyle = '#FDE68A';
    ctx.font = '800 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`ĐƠN #${s.forged + 1}: ${s.bladeName} (Mục tiêu ${s.targetPower})`, PACK_W / 2, 28);

    // Glossy Power progress gauge
    const pRatio = clamp(s.power / s.targetPower, 0, 1);
    drawGaugeBar(ctx, 70, 42, 420, 21, pRatio, '#38BDF8', '#291B17');
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.fillText(`ĐỘ CỨNG: ${s.power} / ${s.targetPower}`, PACK_W / 2, 57);

    // Heat danger gauge with pulsing golden sweet-spot window (55°-82°)
    const hRatio = clamp(s.heat / 100, 0, 1);
    drawGaugeBar(
      ctx,
      70,
      71,
      420,
      20,
      hRatio,
      s.heat > 82 ? '#EF4444' : inSweetSpot ? '#FACC15' : '#FB923C',
      '#291B17',
    );
    ctx.fillStyle = inSweetSpot ? 'rgba(253, 224, 71, 0.3)' : 'rgba(253, 224, 71, 0.14)';
    ctx.fillRect(70 + 420 * 0.55, 71, 420 * 0.27, 20);
    ctx.strokeStyle = inSweetSpot ? '#FEF08A' : '#FDE047';
    ctx.lineWidth = inSweetSpot ? 2.6 : 1.8;
    ctx.beginPath();
    ctx.roundRect(70 + 420 * 0.55, 71, 420 * 0.27, 20, 4);
    ctx.stroke();
    ctx.fillStyle = inSweetSpot ? '#FEF08A' : '#FDE68A';
    ctx.font = '800 11.5px system-ui, sans-serif';
    ctx.fillText(
      inSweetSpot
        ? `KHUNG VÀNG CHÍ MẠNG (${Math.round(s.heat)}°) — ĐẬP NGAY!`
        : `NHIỆT LÒ: ${Math.round(s.heat)}° / 100° · Khung vàng (55°–82°) = Chí mạng`,
      PACK_W / 2,
      107,
    );

    // Sculpted heavy blacksmith anvil + blade with physical impact recoil displacement
    const dy = s.anvilRecoil;
    ctx.save();
    ctx.translate(0, dy);

    // Heavy oak stump + cast iron anvil base
    ctx.fillStyle = '#451A03';
    ctx.fillRect(216, 286, 128, 22);
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.moveTo(205, 294);
    ctx.lineTo(232, 260);
    ctx.lineTo(328, 260);
    ctx.lineTo(355, 294);
    ctx.closePath();
    ctx.fill();

    const ag = ctx.createLinearGradient(0, 224, 0, 266);
    ag.addColorStop(0, '#94A3B8');
    ag.addColorStop(0.28, '#475569');
    ag.addColorStop(1, '#1E293B');
    ctx.fillStyle = ag;
    ctx.beginPath();
    ctx.moveTo(132, 232);
    ctx.quadraticCurveTo(156, 224, 180, 224);
    ctx.lineTo(382, 224);
    ctx.lineTo(394, 240);
    ctx.lineTo(372, 264);
    ctx.lineTo(188, 264);
    ctx.quadraticCurveTo(156, 250, 132, 232);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Blackbody-accurate glowing sword blade on anvil
    const [b0, b1, b2] = blackbodySteelStops(s.heat);
    drawGlowCircle(
      ctx,
      300,
      216,
      86,
      s.heat > 55 ? `rgba(253, 186, 116, ${0.22 + heatIntensity * 0.42})` : 'rgba(239, 68, 68, 0.14)',
      'rgba(251, 146, 60, 0)',
    );
    const bgBlade = ctx.createLinearGradient(184, 205, 434, 224);
    bgBlade.addColorStop(0, b0);
    bgBlade.addColorStop(0.62, b1);
    bgBlade.addColorStop(1, b2);
    ctx.fillStyle = bgBlade;
    ctx.beginPath();
    ctx.moveTo(184, 211);
    ctx.lineTo(398, 203);
    ctx.lineTo(436, 216);
    ctx.lineTo(398, 225);
    ctx.lineTo(184, 223);
    ctx.closePath();
    ctx.fill();
    // Glowing fuller & golden crossguard + wrapped leather hilt
    ctx.strokeStyle = s.heat > 55 ? 'rgba(255, 255, 255, 0.72)' : 'rgba(226, 232, 240, 0.45)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(192, 216);
    ctx.lineTo(418, 216);
    ctx.stroke();
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(175, 203, 9, 27);
    ctx.fillStyle = '#78350F';
    roundRect(ctx, 134, 211, 41, 11, 4);
    ctx.fill();
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.arc(133, 216.5, 6.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Rising billowing white-cyan quenching steam cloud when cooled
    if (s.steamTimer > 0) {
      ctx.save();
      for (let i = 0; i < 6; i++) {
        const sp = 1 - s.steamTimer / 0.85;
        const sx = 230 + i * 32 + Math.sin(s.elapsed * 9 + i) * 10;
        const sy = 210 - sp * 65 - (i % 2) * 12;
        ctx.fillStyle = `rgba(224, 242, 254, ${(1 - sp) * 0.42})`;
        ctx.beginPath();
        ctx.arc(sx, sy, 16 + sp * 14, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Animated oak-and-steel smithing hammer swinging cleanly down onto blade
    ctx.save();
    ctx.translate(324, 152);
    ctx.rotate(-0.68 + s.hammerAnim * 0.82);
    drawBeveledTile(ctx, -6, -8, 12, 74, 4, '#B45309', '#78350F', '#FDE68A');
    drawBeveledTile(ctx, -32, -30, 64, 30, 6, '#E2E8F0', '#475569', '#F8FAFC');
    ctx.restore();

    // 3 sculpted forge action buttons
    const btns = [
      {
        x: 30,
        label: '[1] Đập nhẹ',
        sub: inSweetSpot ? '+15 Rèn (Vàng) · +13°' : '+11 Rèn · +13°',
        top: '#D97706',
        bot: '#92400E',
        rim: '#FDE68A',
      },
      {
        x: 200,
        label: '[Space] Tôi nước',
        sub: '-36° Nhiệt',
        top: s.coolCooldown > 0 ? '#475569' : '#0EA5E9',
        bot: s.coolCooldown > 0 ? '#1E293B' : '#0369A1',
        rim: s.coolCooldown > 0 ? '#64748B' : '#BAE6FD',
      },
      {
        x: 370,
        label: '[2] Đập mạnh',
        sub: inSweetSpot ? '+32 CHÍ MẠNG! · +27°' : '+22 Rèn · +27°',
        top: inSweetSpot ? '#F59E0B' : '#EA580C',
        bot: inSweetSpot ? '#B45309' : '#9A3412',
        rim: inSweetSpot ? '#FEF08A' : '#FDBA74',
      },
    ];
    for (const b of btns) {
      drawBeveledTile(ctx, b.x, 326, 160, 74, 12, b.top, b.bot, b.rim);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(b.label, b.x + 80, 358);
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.font = '600 11px system-ui, sans-serif';
      ctx.fillText(b.sub, b.x + 80, 380);
    }

    drawVignette(ctx, PACK_W, PACK_H, 0.34);
  },
  getHud(s) {
    return {
      score: s.score,
      combo: s.combo,
      lives: s.lives,
      maxLives: s.maxLives,
      metricLabel: 'Kiếm · Nhiệt',
      metricValue: `${s.forged} · ${Math.round(s.heat)}°`,
      dangerText: s.heat > 82 ? 'QUÁ NHIỆT!' : undefined,
    };
  },
};

/* ============================================================================
 * #23 Đảo Sương Mù Hết Đuốc (fog-island)
 * Explore foggy island before torch oil runs out; collect chests & campfires!
 * ========================================================================== */
interface FogEntity {
  x: number;
  y: number;
  kind: 'fire' | 'chest' | 'curse';
  vx: number;
  vy: number;
}

interface FogIslandState extends Pack30BaseState {
  px: number;
  py: number;
  facingAngle: number;
  walkCycle: number;
  fuel: number;
  chestsFound: number;
  entities: FogEntity[];
  trail: Array<{ x: number; y: number }>;
  invuln: number;
}

function spawnFogEntity(rng: () => number, px: number, py: number, kind: FogEntity['kind']): FogEntity {
  for (let i = 0; i < 20; i++) {
    const x = 52 + rng() * (PACK_W - 104);
    const y = 52 + rng() * (PACK_H - 104);
    if (Math.hypot(x - px, y - py) > 105) {
      const a = rng() * Math.PI * 2;
      const spd = kind === 'curse' ? 38 + rng() * 32 : 0;
      return { x, y, kind, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd };
    }
  }
  return { x: 80, y: 80, kind, vx: 0, vy: 0 };
}

const fogIslandGame: Pack30GameDef<FogIslandState> = {
  id: 'fog-island',
  number: 23,
  title: 'Đảo Sương Mù Hết Đuốc',
  category: 'roguelike',
  categoryLabel: 'Roguelike',
  difficulty: 'Thử thách',
  rule5s: 'Di chuyển tìm Rương Ngọc (+điểm) và Lửa Trại (nạp dầu đuốc), né Tượng Nguyền đỏ.',
  twist: 'Sương mù dày đặc chỉ mở theo bán kính ngọn đuốc — dầu cạn càng nhanh tầm nhìn càng hẹp!',
  controlsPc: 'WASD / Phím mũi tên hoặc Giữ chuột để di chuyển',
  controlsMobile: 'Chạm giữ hướng muốn đi trên bản đồ hoặc dùng D-Pad',
  theme: 'dark',
  bgHex: '#0D191E',
  surfaceHex: '#15252C',
  borderHex: '#25414D',
  accentHex: '#FBBF24',
  textHex: '#F1F5F9',
  mutedHex: '#94B0BC',
  mobilePad: 'dpad',
  init(rng) {
    const px = PACK_W / 2;
    const py = PACK_H / 2;
    const entities: FogEntity[] = [];
    for (let i = 0; i < 2; i++) entities.push(spawnFogEntity(rng, px, py, 'fire'));
    for (let i = 0; i < 3; i++) entities.push(spawnFogEntity(rng, px, py, 'chest'));
    for (let i = 0; i < 4; i++) entities.push(spawnFogEntity(rng, px, py, 'curse'));
    return {
      score: 0,
      combo: 0,
      lives: 3,
      maxLives: 3,
      over: false,
      overReason: '',
      rng,
      elapsed: 0,
      px,
      py,
      facingAngle: -0.5,
      walkCycle: 0,
      fuel: 100,
      chestsFound: 0,
      entities,
      trail: [],
      invuln: 0,
    };
  },
  step(s, dt, input, juice, audio) {
    s.elapsed += dt;
    s.invuln = Math.max(0, s.invuln - dt);

    // Torch burns faster over time
    s.fuel -= (8.8 + Math.min(5, s.elapsed * 0.08)) * dt;
    if (s.fuel <= 0) {
      s.fuel = 0;
      s.lives = 0;
      s.over = true;
      s.overReason = 'Ngọn đuốc tắt lịm giữa màn sương mù!';
      audio.playHurt();
      return;
    }

    let vx = 0;
    let vy = 0;
    if (input.keys.has('ArrowLeft') || input.keys.has('KeyA')) vx -= 1;
    if (input.keys.has('ArrowRight') || input.keys.has('KeyD')) vx += 1;
    if (input.keys.has('ArrowUp') || input.keys.has('KeyW')) vy -= 1;
    if (input.keys.has('ArrowDown') || input.keys.has('KeyS')) vy += 1;
    if (vx === 0 && vy === 0 && input.pointerDown) {
      const dx = input.pointerX - s.px;
      const dy = input.pointerY - s.py;
      const dist = Math.hypot(dx, dy);
      if (dist > 8) {
        vx = dx / dist;
        vy = dy / dist;
      }
    } else if (vx !== 0 || vy !== 0) {
      const len = Math.hypot(vx, vy);
      vx /= len;
      vy /= len;
    }

    const speed = 185;
    if (vx !== 0 || vy !== 0) {
      const targetAngle = Math.atan2(vy, vx);
      const diff = Math.atan2(Math.sin(targetAngle - s.facingAngle), Math.cos(targetAngle - s.facingAngle));
      s.facingAngle += diff * (1 - Math.exp(-12 * dt));
      s.walkCycle += dt * 12;
    }

    s.px = clamp(s.px + vx * speed * dt, 26, PACK_W - 26);
    s.py = clamp(s.py + vy * speed * dt, 26, PACK_H - 26);

    s.trail.push({ x: s.px, y: s.py });
    if (s.trail.length > 12) s.trail.shift();

    for (let i = 0; i < s.entities.length; i++) {
      if (s.over) break;
      const e = s.entities[i];
      if (e.kind === 'curse') {
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        if (e.x < 32) {
          e.x = 32;
          if (e.vx < 0) e.vx = -e.vx;
        } else if (e.x > PACK_W - 32) {
          e.x = PACK_W - 32;
          if (e.vx > 0) e.vx = -e.vx;
        }
        if (e.y < 32) {
          e.y = 32;
          if (e.vy < 0) e.vy = -e.vy;
        } else if (e.y > PACK_H - 32) {
          e.y = PACK_H - 32;
          if (e.vy > 0) e.vy = -e.vy;
        }
      }

      const d = Math.hypot(e.x - s.px, e.y - s.py);
      if (d < 25) {
        if (e.kind === 'fire') {
          s.fuel = Math.min(100, s.fuel + 42);
          s.score += 65;
          audio.playScore(3);
          juice.ring(e.x, e.y, '#FBBF24', 56);
          juice.sparkBurst(e.x, e.y, '#FBBF24', 16, 180, -55);
          juice.addFlash('#FDE047', 0.14);
          juice.popup(e.x, e.y - 14, '+42% ĐUỐC', '#FDE047');
          s.entities[i] = spawnFogEntity(s.rng, s.px, s.py, 'fire');
        } else if (e.kind === 'chest') {
          s.chestsFound += 1;
          s.combo += 1;
          const pts = 140 + s.combo * 25;
          s.score += pts;
          audio.playParry();
          juice.starBurst(e.x, e.y, '#34D399', 15, 200);
          juice.ring(e.x, e.y, '#6EE7B7', 52);
          juice.addZoom(0.015);
          juice.popup(e.x, e.y - 14, `+${pts}`, '#6EE7B7');
          s.entities[i] = spawnFogEntity(s.rng, s.px, s.py, 'chest');
          if (s.chestsFound % 3 === 0 && s.entities.filter((x) => x.kind === 'curse').length < 8) {
            s.entities.push(spawnFogEntity(s.rng, s.px, s.py, 'curse'));
          }
        } else if (s.invuln <= 0) {
          s.lives = Math.max(0, s.lives - 1);
          s.combo = 0;
          s.invuln = 1.0;
          audio.playHurt();
          juice.addShake(11);
          juice.addHitstop(0.045);
          juice.sparkBurst(s.px, s.py, '#EF4444', 16, 220, 20);
          juice.addFlash('#EF4444', 0.28);
          juice.popup(s.px, s.py - 16, 'NGUYỀN RỦA! -1 HP', '#FCA5A5');
          s.entities[i] = spawnFogEntity(s.rng, s.px, s.py, 'curse');
          if (s.lives <= 0) {
            s.over = true;
            s.overReason = `Bị Tượng Nguyền hạ gục sau khi mở ${s.chestsFound} rương.`;
            break;
          }
        }
      }
    }
  },
  render(ctx, s) {
    // Mossy ancient sanctuary stone terrain
    const bg = ctx.createRadialGradient(s.px, s.py, 24, s.px, s.py, 280);
    bg.addColorStop(0, '#265047');
    bg.addColorStop(0.55, '#17322E');
    bg.addColorStop(1, '#0B191B');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, PACK_W, PACK_H);

    // Carved stone temple flagstone grid & weathered moss tufts
    ctx.strokeStyle = 'rgba(167, 243, 208, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 0; x < PACK_W; x += 44) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, PACK_H);
      ctx.stroke();
    }
    for (let y = 0; y < PACK_H; y += 44) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(PACK_W, y);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(110, 231, 183, 0.08)';
    for (let i = 0; i < 22; i++) {
      const mx = (i * 89 + 21) % PACK_W;
      const my = (i * 53 + 17) % PACK_H;
      ctx.beginPath();
      ctx.arc(mx, my, 4 + (i % 4) * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Swaying coastal pine canopies framing the four corners of the misty island
    drawPineCanopy(ctx, 22, 34, 28, s.elapsed, 1);
    drawPineCanopy(ctx, PACK_W - 22, 38, 30, s.elapsed, 2);
    drawPineCanopy(ctx, 26, PACK_H - 24, 32, s.elapsed, 3);
    drawPineCanopy(ctx, PACK_W - 26, PACK_H - 28, 29, s.elapsed, 4);

    // Drifting ethereal island mist ribbons
    drawAtmosphericMist(ctx, PACK_W, PACK_H, s.elapsed, 'rgba(186, 230, 253, 0.065)', 3);

    const flicker = Math.sin(s.elapsed * 14) * 4 + Math.cos(s.elapsed * 23) * 2;
    const lightR = 68 + (s.fuel / 100) * 122 + flicker;

    // Draw rich illustrated island entities (campfire, emerald chest, cursed wisp totem)
    for (const e of s.entities) {
      const dist = Math.hypot(e.x - s.px, e.y - s.py);
      const vis = dist < lightR ? 1 : dist < lightR + 82 ? 0.36 : 0.11;
      ctx.save();
      ctx.globalAlpha = vis;
      if (e.kind === 'fire') {
        drawGlowCircle(ctx, e.x, e.y, 38 + Math.sin(s.elapsed * 12 + e.x) * 4, 'rgba(251, 146, 60, 0.48)', 'rgba(251, 146, 60, 0)');
        // Stone hearth ring
        ctx.fillStyle = '#475569';
        for (let r = 0; r < 6; r++) {
          const ra = (r * Math.PI) / 3;
          ctx.beginPath();
          ctx.arc(e.x + Math.cos(ra) * 11, e.y + 6 + Math.sin(ra) * 5, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
        // Crossed firewood logs
        ctx.strokeStyle = '#78350F';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(e.x - 10, e.y + 8);
        ctx.lineTo(e.x + 10, e.y + 4);
        ctx.moveTo(e.x - 10, e.y + 4);
        ctx.lineTo(e.x + 10, e.y + 8);
        ctx.stroke();
        drawFlame(ctx, e.x, e.y, 16, s.elapsed * 1.15 + e.x);
      } else if (e.kind === 'chest') {
        const bob = Math.sin(s.elapsed * 3.8 + e.x) * 2;
        drawGlowCircle(ctx, e.x, e.y + bob, 28, 'rgba(52, 211, 153, 0.38)', 'rgba(52, 211, 153, 0)');
        drawBeveledTile(ctx, e.x - 14, e.y - 11 + bob, 28, 22, 5, '#10B981', '#065F46', '#FDE68A');
        // Golden brass chest trim & clasp
        ctx.fillStyle = '#FACC15';
        ctx.fillRect(e.x - 14, e.y - 2 + bob, 28, 3.5);
        ctx.fillRect(e.x - 3.5, e.y - 5 + bob, 7, 8);
        // Tiny orbiting sparkle glint
        const sx = e.x + Math.cos(s.elapsed * 4 + e.y) * 13;
        const sy = e.y - 10 + bob + Math.sin(s.elapsed * 4 + e.y) * 5;
        ctx.fillStyle = '#FEF9C3';
        ctx.beginPath();
        ctx.arc(sx, sy, 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const hover = Math.sin(s.elapsed * 5 + e.x) * 3;
        drawGlowCircle(ctx, e.x, e.y + hover, 30, 'rgba(239, 68, 68, 0.42)', 'rgba(239, 68, 68, 0)');
        // Floating dark obsidian cursed idol with glowing crimson runes
        ctx.fillStyle = '#450A0A';
        ctx.strokeStyle = '#FB7185';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(e.x, e.y - 17 + hover);
        ctx.lineTo(e.x + 14, e.y + 11 + hover);
        ctx.lineTo(e.x, e.y + 15 + hover);
        ctx.lineTo(e.x - 14, e.y + 11 + hover);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Glowing sinister eyes
        ctx.fillStyle = '#FEF08A';
        ctx.fillRect(e.x - 5.5, e.y - 2 + hover, 3.8, 3.8);
        ctx.fillRect(e.x + 1.8, e.y - 2 + hover, 3.8, 3.8);
      }
      ctx.restore();
    }

    // Subtle warm ember footprint trail behind explorer
    for (let i = 0; i < s.trail.length; i++) {
      const ratio = i / s.trail.length;
      ctx.fillStyle = `rgba(251, 191, 36, ${ratio * 0.25})`;
      ctx.beginPath();
      ctx.arc(s.trail[i].x, s.trail[i].y, 2 + ratio * 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Warm torchlight radial cutout through thick island fog
    const torchX = s.px + Math.cos(s.facingAngle) * 14;
    const torchY = s.py + Math.sin(s.facingAngle) * 14;
    const fog = ctx.createRadialGradient(torchX, torchY, lightR * 0.16, s.px, s.py, lightR);
    fog.addColorStop(0, 'rgba(251, 191, 36, 0.14)');
    fog.addColorStop(0.55, 'rgba(9, 17, 22, 0.34)');
    fog.addColorStop(1, 'rgba(5, 11, 16, 0.94)');
    ctx.fillStyle = fog;
    ctx.fillRect(0, 0, PACK_W, PACK_H);

    // Subtle glowing fireflies drifting across the misty darkness
    drawFloatingEmbers(ctx, PACK_W, PACK_H, s.elapsed, 12, '#6EE7B7', 23);

    // Explorer carrying a directional flickering torch with walking stride bob
    const blink = s.invuln > 0 && Math.sin(s.elapsed * Math.PI * 5) > 0;
    const stepBob = Math.sin(s.walkCycle) * 1.6;
    ctx.save();
    ctx.translate(s.px, s.py + stepBob);
    // Ground shadow
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.beginPath();
    ctx.ellipse(0, 8, 12, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    // Wooden torch stick pointing along movement facing angle
    ctx.strokeStyle = '#92400E';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(s.facingAngle) * 15, Math.sin(s.facingAngle) * 15);
    ctx.stroke();

    // Explorer cloak & adventurer hood
    const pg = ctx.createRadialGradient(-3, -4, 2, 0, 0, 12);
    pg.addColorStop(0, blink ? '#FECDD3' : '#38BDF8');
    pg.addColorStop(1, blink ? '#BE123C' : '#0369A1');
    ctx.fillStyle = pg;
    ctx.strokeStyle = '#E0F2FE';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 11.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Flickering torch flame at tip of held torch
    drawGlowCircle(ctx, torchX, torchY - 2, 24, 'rgba(251, 191, 36, 0.42)', 'rgba(251, 191, 36, 0)');
    drawFlame(ctx, torchX, torchY - 2, 10, s.elapsed * 1.45);

    // Sleek glossy torch oil bar at top
    drawGaugeBar(
      ctx,
      130,
      14,
      300,
      18,
      clamp(s.fuel / 100, 0, 1),
      s.fuel < 28 ? '#EF4444' : '#FBBF24',
      'rgba(15, 23, 42, 0.82)',
    );
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`DẦU ĐUỐC: ${Math.ceil(s.fuel)}%`, PACK_W / 2, 27);
    drawVignette(ctx, PACK_W, PACK_H, 0.34);
  },
  getHud(s) {
    return {
      score: s.score,
      combo: s.combo,
      lives: s.lives,
      maxLives: s.maxLives,
      metricLabel: 'Đuốc · Rương',
      metricValue: `${Math.ceil(s.fuel)}% · ${s.chestsFound}`,
      dangerText: s.fuel < 26 ? 'SẮP TẮT ĐUỐC!' : undefined,
    };
  },
};

/* ============================================================================
 * #24 Thang Máy Quái Vật (monster-lift)
 * Pick Left or Right door each floor before countdown drops!
 * ========================================================================== */
interface LiftDoor {
  kind: 'monster' | 'forge' | 'heal' | 'greed';
  value: number;
  label: string;
}

interface MonsterLiftState extends Pack30BaseState {
  floor: number;
  power: number;
  leftDoor: LiftDoor;
  rightDoor: LiftDoor;
  timer: number;
  maxTimer: number;
}

function rollDoor(rng: () => number, power: number, floor: number, forceSafe: boolean): LiftDoor {
  const r = rng();
  if (forceSafe) {
    if (r < 0.45) return { kind: 'forge', value: 2, label: 'RÈN +2 LỰC' };
    if (r < 0.72) return { kind: 'monster', value: Math.max(1, power - 1), label: `QUÁI CẤP ${Math.max(1, power - 1)}` };
    return { kind: 'heal', value: 1, label: 'HỒI +1 HP' };
  }
  if (r < 0.48) {
    const lvl = power + (rng() < 0.5 ? 2 : -1) + Math.floor(floor * 0.15);
    const val = Math.max(2, lvl);
    return { kind: 'monster', value: val, label: `QUÁI CẤP ${val}` };
  }
  if (r < 0.72) return { kind: 'forge', value: 2, label: 'RÈN +2 LỰC' };
  if (r < 0.88) return { kind: 'greed', value: 240, label: 'KHO BÁU (-1 LỰC)' };
  return { kind: 'heal', value: 1, label: 'HỒI +1 HP' };
}

function nextLiftFloor(s: MonsterLiftState): void {
  const safeLeft = s.rng() < 0.5;
  s.leftDoor = rollDoor(s.rng, s.power, s.floor, safeLeft);
  s.rightDoor = rollDoor(s.rng, s.power, s.floor, !safeLeft);
  s.maxTimer = Math.max(2.6, 5.6 - s.floor * 0.14);
  s.timer = s.maxTimer;
}

const monsterLiftGame: Pack30GameDef<MonsterLiftState> = {
  id: 'monster-lift',
  number: 24,
  title: 'Thang Máy Quái Vật',
  category: 'roguelike',
  categoryLabel: 'Roguelike',
  difficulty: 'Vừa',
  rule5s: 'Mỗi tầng chọn Cửa Trái hoặc Phải: hạ quái yếu hơn mình, rèn lực hoặc hồi máu.',
  twist: 'Cửa thang máy đóng cực nhanh — chọn nhầm quái mạnh hơn Lực hiện tại là mất ngay 1 tim!',
  controlsPc: 'A/←/[1] Cửa Trái · D/→/[2] Cửa Phải · hoặc Click thẳng vào cửa',
  controlsMobile: 'Chạm trực tiếp Cửa Trái hoặc Cửa Phải',
  theme: 'dark',
  bgHex: '#171923',
  surfaceHex: '#212536',
  borderHex: '#353C56',
  accentHex: '#A855F7',
  textHex: '#F8FAFC',
  mutedHex: '#A5B4CF',
  mobilePad: 'action2',
  actionLabel: 'Cửa Trái',
  secondaryLabel: 'Cửa Phải',
  init(rng) {
    const s: MonsterLiftState = {
      score: 0,
      combo: 0,
      lives: 3,
      maxLives: 3,
      over: false,
      overReason: '',
      rng,
      elapsed: 0,
      floor: 1,
      power: 5,
      leftDoor: { kind: 'forge', value: 2, label: 'RÈN +2 LỰC' },
      rightDoor: { kind: 'monster', value: 4, label: 'QUÁI CẤP 4' },
      timer: 5.5,
      maxTimer: 5.5,
    };
    nextLiftFloor(s);
    return s;
  },
  step(s, dt, input, juice, audio) {
    s.elapsed += dt;
    s.timer -= dt;
    if (s.timer <= 0) {
      s.lives -= 1;
      s.combo = 0;
      audio.playHurt();
      juice.addShake(9);
      juice.addFlash('#EF4444', 0.25);
      juice.popup(PACK_W / 2, 130, 'KẸT CỬA THANG MÁY! -1 HP', '#FCA5A5');
      if (s.lives <= 0) {
        s.over = true;
        s.overReason = `Hết giờ chọn cửa ở Tầng ${s.floor}.`;
      } else {
        nextLiftFloor(s);
      }
      return;
    }

    let pick: 'left' | 'right' | null = null;
    if (input.justPressed.has('ArrowLeft') || input.justPressed.has('KeyA') || input.justPressed.has('Digit1')) {
      pick = 'left';
    } else if (
      input.justPressed.has('ArrowRight') ||
      input.justPressed.has('KeyD') ||
      input.justPressed.has('Digit2')
    ) {
      pick = 'right';
    } else if (input.justClicked && input.pointerY > 110) {
      pick = input.pointerX < PACK_W / 2 ? 'left' : 'right';
    }

    if (!pick) return;
    const door = pick === 'left' ? s.leftDoor : s.rightDoor;
    const fx = pick === 'left' ? 155 : 405;

    if (door.kind === 'monster') {
      if (s.power >= door.value) {
        s.combo += 1;
        s.power += 1;
        const pts = 120 + s.combo * 25;
        s.score += pts;
        audio.playParry();
        juice.burst(fx, 240, '#A855F7', 16, 170, 100);
        juice.addHitstop(0.04);
        juice.popup(fx, 190, `HẠ QUÁI! +${pts}`, '#E9D5FF');
      } else {
        s.lives -= 1;
        s.combo = 0;
        audio.playHurt();
        juice.addShake(10);
        juice.addFlash('#EF4444', 0.28);
        juice.popup(fx, 190, `THUA LỰC! -1 HP`, '#FCA5A5');
        if (s.lives <= 0) {
          s.over = true;
          s.overReason = `Quái cấp ${door.value} vượt quá Lực ${s.power} ở Tầng ${s.floor}.`;
          return;
        }
      }
    } else if (door.kind === 'forge') {
      s.power += door.value;
      s.score += 75;
      s.combo += 1;
      audio.playScore(3);
      juice.burst(fx, 240, '#38BDF8', 12, 140, 60);
      juice.popup(fx, 190, `+${door.value} LỰC`, '#7DD3FC');
    } else if (door.kind === 'heal') {
      if (s.lives < s.maxLives) {
        s.lives += 1;
        juice.popup(fx, 190, '+1 TIM', '#86EFAC');
      } else {
        s.score += 110;
        juice.popup(fx, 190, '+110 ĐIỂM', '#86EFAC');
      }
      audio.playScore(4);
      juice.burst(fx, 240, '#22C55E', 12, 140, 40);
    } else {
      s.power = Math.max(1, s.power - 1);
      s.score += door.value;
      s.combo += 1;
      audio.playScore(5);
      juice.burst(fx, 240, '#FACC15', 16, 160, 80);
      juice.popup(fx, 190, `+${door.value} (-1 Lực)`, '#FDE047');
    }

    s.floor += 1;
    nextLiftFloor(s);
  },
  render(ctx, s) {
    // Riveted iron dungeon elevator shaft backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, PACK_H);
    bg.addColorStop(0, '#1D2030');
    bg.addColorStop(1, '#0F111A');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, PACK_W, PACK_H);

    // Animated descending steel elevator cables
    const cableOff = (s.elapsed * 90) % 28;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = 3;
    for (const cx of [28, PACK_W - 28, PACK_W / 2]) {
      ctx.beginPath();
      ctx.moveTo(cx, 0);
      ctx.lineTo(cx, PACK_H);
      ctx.stroke();
      ctx.fillStyle = 'rgba(203, 213, 225, 0.18)';
      for (let y = -cableOff; y < PACK_H; y += 28) {
        ctx.fillRect(cx - 2, y, 4, 8);
      }
    }

    // Brass floor dial plate + countdown bar
    drawBeveledTile(ctx, 118, 12, 324, 36, 10, '#2B2F45', '#191C2B', '#6D5C8F');
    ctx.fillStyle = '#F3E8FF';
    ctx.font = '900 16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`TẦNG ${s.floor}   ·   LỰC CHIẾN: ${s.power}`, PACK_W / 2, 36);

    const ratio = clamp(s.timer / s.maxTimer, 0, 1);
    drawGaugeBar(ctx, 80, 62, 400, 14, ratio, ratio < 0.3 ? '#EF4444' : '#A855F7', '#23283B');

    const drawDoor = (door: LiftDoor, x: number, keyHint: string) => {
      const dangerous = door.kind === 'monster' && door.value > s.power;
      const topCol =
        door.kind === 'monster'
          ? dangerous
            ? '#5E1826'
            : '#3D2052'
          : door.kind === 'forge'
            ? '#193C5C'
            : door.kind === 'heal'
              ? '#144533'
              : '#4E3916';
      const botCol =
        door.kind === 'monster'
          ? dangerous
            ? '#2B0B12'
            : '#1E0F2C'
          : door.kind === 'forge'
            ? '#0C1E30'
            : door.kind === 'heal'
              ? '#0A2118'
              : '#261B0A';
      const border =
        door.kind === 'monster'
          ? dangerous
            ? '#F87171'
            : '#C084FC'
          : door.kind === 'forge'
            ? '#38BDF8'
            : door.kind === 'heal'
              ? '#4ADE80'
              : '#FACC15';

      // Ornate arched dungeon lift door frame
      drawBeveledTile(ctx, x, 104, 210, 272, 18, topCol, botCol, border);
      // Inner recessed door arch
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 2;
      roundRect(ctx, x + 12, 118, 186, 244, 12);
      ctx.stroke();

      // Atmospheric radial glow behind emblem
      drawGlowCircle(ctx, x + 105, 214, 58, `${border}33`, 'rgba(0,0,0,0)');

      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.font = '800 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(keyHint, x + 105, 142);

      // Emblem medallion
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.beginPath();
      ctx.arc(x + 105, 214, 42, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = border;
      ctx.lineWidth = 2.4;
      ctx.stroke();

      ctx.fillStyle = border;
      ctx.font = '900 34px system-ui, sans-serif';
      const iconText =
        door.kind === 'monster'
          ? `ĐỊCH ${door.value}`
          : door.kind === 'forge'
            ? '+2'
            : door.kind === 'heal'
              ? '+1 TIM'
              : 'RÈN';
      ctx.fillText(iconText, x + 105, 227);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 15px system-ui, sans-serif';
      ctx.fillText(door.label, x + 105, 294);

      if (door.kind === 'monster') {
        ctx.fillStyle = dangerous ? '#FCA5A5' : '#86EFAC';
        ctx.font = '800 12px system-ui, sans-serif';
        ctx.fillText(dangerous ? 'NGUY HIỂM · QUÁ MẠNH' : 'ĐỦ LỰC ĐỂ HẠ', x + 105, 326);
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.68)';
        ctx.font = '700 11px system-ui, sans-serif';
        ctx.fillText(
          door.kind === 'forge' ? 'Tăng sức đánh vĩnh viễn' : door.kind === 'heal' ? 'Phục hồi sinh lực' : 'Điểm cao · Đổi 1 Lực',
          x + 105,
          326,
        );
      }
    };

    drawDoor(s.leftDoor, 50, '[1] / ← CỬA TRÁI');
    drawDoor(s.rightDoor, 300, '[2] / → CỬA PHẢI');
    drawVignette(ctx, PACK_W, PACK_H, 0.3);
  },
  getHud(s) {
    return {
      score: s.score,
      combo: s.combo,
      lives: s.lives,
      maxLives: s.maxLives,
      metricLabel: 'Tầng · Lực',
      metricValue: `T${s.floor} · Lực ${s.power}`,
      dangerText: s.timer < 1.4 ? 'SẮP ĐÓNG CỬA!' : undefined,
    };
  },
};

/* ============================================================================
 * #25 Phù Thủy Bài Nguyên Tố (element-cards)
 * Fast elemental rock-paper-scissors duel (Lửa > Mộc > Thủy > Lửa) vs Bosses!
 * ========================================================================== */
type ElemKind = 0 | 1 | 2; // 0: Lửa, 1: Thủy, 2: Mộc
const ELEM_NAMES = ['LỬA', 'THỦY', 'MỘC'];
const ELEM_COLORS = ['#EF4444', '#38BDF8', '#22C55E'];

interface ElementCardsState extends Pack30BaseState {
  wave: number;
  enemyElem: ElemKind;
  isMirage: boolean; // Twist: Mirage reverses required counter!
  castTimer: number;
  maxCastTimer: number;
  shieldCharge: number;
}

function nextElementTurn(s: ElementCardsState): void {
  s.enemyElem = Math.floor(s.rng() * 3) as ElemKind;
  s.isMirage = s.wave >= 4 && s.rng() < 0.3;
  s.maxCastTimer = Math.max(1.65, 3.8 - s.wave * 0.08);
  s.castTimer = s.maxCastTimer;
}

// Winning card against target: Lửa(0) beats Mộc(2), Thủy(1) beats Lửa(0), Mộc(2) beats Thủy(1)
function winningCardAgainst(enemy: ElemKind): ElemKind {
  return ((enemy + 1) % 3) as ElemKind;
}

const elementCardsGame: Pack30GameDef<ElementCardsState> = {
  id: 'element-cards',
  number: 25,
  title: 'Phù Thủy Bài Nguyên Tố',
  category: 'roguelike',
  categoryLabel: 'Roguelike',
  difficulty: 'Cao thủ',
  rule5s: 'Ra lá khắc hệ địch trước khi hết giờ: Lửa thắng Mộc · Thủy thắng Lửa · Mộc thắng Thủy.',
  twist: 'Từ đợt 4 xuất hiện Bùa Ảo Ảnh (tím): bạn phải đánh lá BỊ KHẮC thay vì lá khắc!',
  controlsPc: '[1] Lửa · [2] Thủy · [3] Mộc (hoặc ← / ↓ / → / Click lá bài)',
  controlsMobile: 'Chạm trực tiếp vào 1 trong 3 lá bài nguyên tố ở đáy màn hình',
  theme: 'dark',
  bgHex: '#13162A',
  surfaceHex: '#1C203D',
  borderHex: '#333A6B',
  accentHex: '#38BDF8',
  textHex: '#F8FAFC',
  mutedHex: '#9FAAD4',
  mobilePad: 'tap-only',
  init(rng) {
    const s: ElementCardsState = {
      score: 0,
      combo: 0,
      lives: 3,
      maxLives: 3,
      over: false,
      overReason: '',
      rng,
      elapsed: 0,
      wave: 1,
      enemyElem: 0,
      isMirage: false,
      castTimer: 3.8,
      maxCastTimer: 3.8,
      shieldCharge: 0,
    };
    nextElementTurn(s);
    return s;
  },
  step(s, dt, input, juice, audio) {
    s.elapsed += dt;
    s.castTimer -= dt;
    if (s.castTimer <= 0) {
      if (s.shieldCharge >= 3) {
        s.shieldCharge = 0;
        audio.playParry();
        juice.ring(PACK_W / 2, 220, '#38BDF8', 70);
        juice.popup(PACK_W / 2, 180, 'KHIÊN ĐỠ ĐÒN!', '#7DD3FC');
        nextElementTurn(s);
        return;
      }
      s.lives -= 1;
      s.combo = 0;
      audio.playHurt();
      juice.addShake(10);
      juice.addFlash('#EF4444', 0.28);
      juice.popup(PACK_W / 2, 175, 'HẾT GIỜ PHẢN PHÉP! -1 HP', '#FCA5A5');
      if (s.lives <= 0) {
        s.over = true;
        s.overReason = `Chậm tay trước đòn nguyên tố ở Đợt ${s.wave}.`;
      } else {
        nextElementTurn(s);
      }
      return;
    }

    let picked: ElemKind | null = null;
    if (input.justPressed.has('Digit1') || input.justPressed.has('ArrowLeft') || input.justPressed.has('KeyA')) {
      picked = 0;
    } else if (
      input.justPressed.has('Digit2') ||
      input.justPressed.has('ArrowDown') ||
      input.justPressed.has('KeyS')
    ) {
      picked = 1;
    } else if (
      input.justPressed.has('Digit3') ||
      input.justPressed.has('ArrowRight') ||
      input.justPressed.has('KeyD')
    ) {
      picked = 2;
    } else if (input.justClicked && input.pointerY > 250) {
      if (input.pointerX < PACK_W / 3) picked = 0;
      else if (input.pointerX < (PACK_W * 2) / 3) picked = 1;
      else picked = 2;
    }

    if (picked === null) return;

    const needed: ElemKind = s.isMirage ? (((s.enemyElem + 2) % 3) as ElemKind) : winningCardAgainst(s.enemyElem);
    const px = 110 + picked * 170;

    if (picked === needed) {
      s.wave += 1;
      s.combo += 1;
      s.shieldCharge = Math.min(3, s.shieldCharge + 1);
      const speedBonus = Math.round((s.castTimer / s.maxCastTimer) * 70);
      const pts = 100 + s.combo * 20 + speedBonus;
      s.score += pts;
      audio.playScore(Math.min(8, s.combo));
      juice.burst(px, 310, ELEM_COLORS[picked], 16, 170, 80);
      juice.addHitstop(0.035);
      juice.popup(PACK_W / 2, 195, `KHẮC CHẾ! +${pts}`, '#FDE047');
      nextElementTurn(s);
    } else {
      if (s.shieldCharge >= 3) {
        s.shieldCharge = 0;
        s.combo = 0;
        audio.playParry();
        juice.ring(PACK_W / 2, 220, '#38BDF8', 68);
        juice.popup(PACK_W / 2, 195, 'KHIÊN CHẶN SAI LẦM!', '#7DD3FC');
        nextElementTurn(s);
        return;
      }
      s.lives -= 1;
      s.combo = 0;
      audio.playHurt();
      juice.addShake(10);
      juice.addFlash('#EF4444', 0.28);
      juice.popup(px, 260, 'SAI NGUYÊN TỐ! -1 HP', '#FCA5A5');
      if (s.lives <= 0) {
        s.over = true;
        s.overReason = `Đánh sai lá khắc chế ở Đợt ${s.wave}.`;
      } else {
        nextElementTurn(s);
      }
    }
  },
  render(ctx, s) {
    // Arcane indigo sanctum backdrop with rotating runic magic circle
    const bg = ctx.createRadialGradient(PACK_W / 2, 130, 24, PACK_W / 2, 180, 360);
    bg.addColorStop(0, s.isMirage ? '#381554' : '#1E254D');
    bg.addColorStop(1, '#0D1021');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, PACK_W, PACK_H);

    // Slowly rotating arcane glyph circle behind enemy spellcaster
    ctx.save();
    ctx.translate(PACK_W / 2, 118);
    ctx.rotate(s.elapsed * 0.4);
    ctx.strokeStyle = s.isMirage ? 'rgba(232, 121, 249, 0.22)' : 'rgba(56, 189, 248, 0.16)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, 112, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, 96, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Helper for vector elemental emblems (Flame / Water Drop / Leaf)
    const drawElemIcon = (kind: ElemKind, cx: number, cy: number, size: number) => {
      if (kind === 0) {
        drawFlame(ctx, cx, cy + 4, size, s.elapsed);
      } else if (kind === 1) {
        const wg = ctx.createRadialGradient(cx - 4, cy - 4, 2, cx, cy + 2, size);
        wg.addColorStop(0, '#BAE6FD');
        wg.addColorStop(0.6, '#38BDF8');
        wg.addColorStop(1, '#0284C7');
        ctx.fillStyle = wg;
        ctx.beginPath();
        ctx.moveTo(cx, cy - size);
        ctx.quadraticCurveTo(cx + size * 0.9, cy + size * 0.2, cx, cy + size * 0.85);
        ctx.quadraticCurveTo(cx - size * 0.9, cy + size * 0.2, cx, cy - size);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.beginPath();
        ctx.ellipse(cx - size * 0.22, cy + size * 0.12, size * 0.15, size * 0.28, -0.3, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const lg = ctx.createLinearGradient(cx - size, cy - size, cx + size, cy + size);
        lg.addColorStop(0, '#86EFAC');
        lg.addColorStop(1, '#15803D');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.moveTo(cx, cy - size);
        ctx.quadraticCurveTo(cx + size, cy - size * 0.15, cx, cy + size * 0.85);
        ctx.quadraticCurveTo(cx - size, cy - size * 0.15, cx, cy - size);
        ctx.fill();
        ctx.strokeStyle = '#DCFCE7';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(cx, cy - size * 0.65);
        ctx.lineTo(cx, cy + size * 0.7);
        ctx.stroke();
      }
    };

    // Top rules reminder
    ctx.fillStyle = '#B8C4EC';
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('LỬA > MỘC   ·   THỦY > LỬA   ·   MỘC > THỦY', PACK_W / 2, 24);

    // Ornate Enemy Spell Tarot Card
    const ec = ELEM_COLORS[s.enemyElem];
    drawGlowCircle(ctx, PACK_W / 2, 114, 118, s.isMirage ? 'rgba(232,121,249,0.28)' : `${ec}2e`, 'rgba(0,0,0,0)');
    drawBeveledTile(
      ctx,
      PACK_W / 2 - 122,
      40,
      244,
      148,
      18,
      s.isMirage ? '#3F1659' : '#242B54',
      s.isMirage ? '#1E092C' : '#141936',
      s.isMirage ? '#E879F9' : ec,
    );

    ctx.fillStyle = s.isMirage ? '#F5D0FE' : '#CBD5E1';
    ctx.font = '800 11px system-ui, sans-serif';
    ctx.fillText(
      s.isMirage ? '↺ BÙA ẢO ẢNH: ĐÁNH LÁ NGƯỢC!' : `PHÁP SƯ ĐỢT ${s.wave} ĐANG NIỆM:`,
      PACK_W / 2,
      64,
    );

    drawElemIcon(s.enemyElem, PACK_W / 2 - 64, 108, 20);
    ctx.fillStyle = ec;
    ctx.font = '900 32px system-ui, sans-serif';
    ctx.fillText(ELEM_NAMES[s.enemyElem], PACK_W / 2 + 22, 120);

    // Cast timer gauge
    const ratio = clamp(s.castTimer / s.maxCastTimer, 0, 1);
    drawGaugeBar(
      ctx,
      PACK_W / 2 - 96,
      152,
      192,
      13,
      ratio,
      ratio < 0.3 ? '#EF4444' : s.isMirage ? '#E879F9' : ec,
      '#0E1226',
    );

    // Shield charge orb row
    ctx.fillStyle = s.shieldCharge >= 3 ? '#7DD3FC' : '#94A3B8';
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.fillText(
      s.shieldCharge >= 3 ? 'KHIÊN PHẢN ĐÒN: SẴN SÀNG' : `NẠP KHIÊN PHÉP (${s.shieldCharge}/3)`,
      PACK_W / 2 - 34,
      222,
    );
    for (let p = 0; p < 3; p++) {
      const px = PACK_W / 2 + 74 + p * 18;
      ctx.fillStyle = p < s.shieldCharge ? '#38BDF8' : 'rgba(148,163,184,0.22)';
      ctx.beginPath();
      ctx.arc(px, 218, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3 Ornate Player Tarot Cards
    const hints = ['[1] Thắng Mộc', '[2] Thắng Lửa', '[3] Thắng Thủy'];
    for (let i = 0; i < 3; i++) {
      const cx = 36 + i * 170;
      const col = ELEM_COLORS[i];
      drawBeveledTile(ctx, cx, 248, 148, 152, 16, '#262E57', '#161B38', col);
      // Inner gold tarot border
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1.2;
      roundRect(ctx, cx + 8, 256, 132, 136, 10);
      ctx.stroke();

      drawGlowCircle(ctx, cx + 74, 300, 32, `${col}38`, 'rgba(0,0,0,0)');
      drawElemIcon(i as ElemKind, cx + 74, 300, 22);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 18px system-ui, sans-serif';
      ctx.fillText(ELEM_NAMES[i], cx + 74, 355);

      ctx.fillStyle = '#CBD5E1';
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.fillText(hints[i], cx + 74, 382);
    }

    drawVignette(ctx, PACK_W, PACK_H, 0.3);
  },
  getHud(s) {
    return {
      score: s.score,
      combo: s.combo,
      lives: s.lives,
      maxLives: s.maxLives,
      metricLabel: 'Đợt · Khiên',
      metricValue: `#${s.wave} · ${s.shieldCharge}/3`,
      dangerText: s.isMirage ? 'ẢO ẢNH ĐẢO!' : undefined,
    };
  },
};

export const ROGUELIKE_PACK: Pack30GameDef<any>[] = [
  oneStepDungeonGame,
  bladeForgeGame,
  fogIslandGame,
  monsterLiftGame,
  elementCardsGame,
];
