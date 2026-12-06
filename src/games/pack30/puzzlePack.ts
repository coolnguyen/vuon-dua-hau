import {
  drawBeveledTile,
  drawEnergyBeam,
  drawFacetedGem,
  drawGaugeBar,
  drawGlowCircle,
  drawPaperGrain,
  drawVignette,
} from '../../core/gfx';
import { PACK_H, PACK_W, type Pack30BaseState, type Pack30GameDef } from './types';

/* ============================================================================
 * #6. GƯƠNG KHÚC XẠ NHẬT QUANG (Sun Mirrors)
 * ========================================================================== */
type MirrorTile = 0 | 1 | 2 | 3; // 0 empty, 1 '/', 2 '\', 3 obsidian block

interface SunMirrorsState extends Pack30BaseState {
  stage: number;
  grid: MirrorTile[][]; // 5x5
  animAngles: number[][]; // smooth swivel angle in radians
  entryRow: number;
  exitRow: number;
  timeLeft: number;
  beamPath: Array<{ x: number; y: number }>;
  solved: boolean;
}

const SM_COLS = 5;
const SM_ROWS = 5;
const SM_CELL = 66;
const SM_OX = (PACK_W - SM_COLS * SM_CELL) / 2;
const SM_OY = (PACK_H - SM_ROWS * SM_CELL) / 2;

function mirrorTargetAngle(tile: MirrorTile): number {
  return tile === 1 ? -Math.PI / 4 : Math.PI / 4;
}

function makeAnimAngles(grid: MirrorTile[][]): number[][] {
  return grid.map((row) => row.map((tile) => mirrorTargetAngle(tile)));
}

export function traceSunBeam(grid: MirrorTile[][], entryRow: number, exitRow: number) {
  const path: Array<{ x: number; y: number }> = [];
  if (
    !Array.isArray(grid) ||
    grid.length < SM_ROWS ||
    !Number.isFinite(entryRow) ||
    entryRow < 0 ||
    entryRow >= SM_ROWS
  ) {
    return { path, solved: false, looped: false };
  }
  for (let rowIdx = 0; rowIdx < SM_ROWS; rowIdx++) {
    if (!Array.isArray(grid[rowIdx]) || grid[rowIdx].length < SM_COLS) {
      return { path, solved: false, looped: false };
    }
  }
  let r = Math.floor(entryRow);
  let c = 0;
  let dr = 0;
  let dc = 1;
  path.push({ x: SM_OX - 26, y: SM_OY + r * SM_CELL + SM_CELL / 2 });
  const visited = new Set<string>();
  let solved = false;
  let looped = false;
  for (let step = 0; step < 36; step++) {
    if (c < 0 || c >= SM_COLS || r < 0 || r >= SM_ROWS) {
      if (c >= SM_COLS && r === exitRow) {
        path.push({ x: SM_OX + SM_COLS * SM_CELL + 26, y: SM_OY + exitRow * SM_CELL + SM_CELL / 2 });
        solved = true;
      }
      break;
    }
    const stateKey = `${r},${c},${dr},${dc}`;
    if (visited.has(stateKey)) {
      looped = true;
      break;
    }
    visited.add(stateKey);

    const cx = SM_OX + c * SM_CELL + SM_CELL / 2;
    const cy = SM_OY + r * SM_CELL + SM_CELL / 2;
    path.push({ x: cx, y: cy });
    const tile = grid[r][c];
    if (tile === 3) break;
    if (tile === 1) {
      // '/' mirror: (dr, dc) -> (-dc, -dr)
      const ndr = -dc;
      const ndc = -dr;
      dr = ndr;
      dc = ndc;
    } else if (tile === 2) {
      // '\' mirror: (dr, dc) -> (dc, dr)
      const ndr = dc;
      const ndc = dr;
      dr = ndr;
      dc = ndc;
    }
    r += dr;
    c += dc;
  }
  return { path, solved, looped };
}

function makeMirrorStage(rng: () => number, stage: number): Pick<SunMirrorsState, 'grid' | 'animAngles' | 'entryRow' | 'exitRow' | 'beamPath' | 'solved'> {
  const entryRow = Math.floor(rng() * SM_ROWS);
  let exitRow = Math.floor(rng() * SM_ROWS);
  if (exitRow === entryRow) exitRow = (exitRow + 2) % SM_ROWS;

  const grid: MirrorTile[][] = Array.from({ length: SM_ROWS }, () =>
    Array.from({ length: SM_COLS }, () => (rng() < 0.35 ? 1 : 2) as MirrorTile),
  );
  const protectedCells = new Set<string>();
  const markPath = (r: number, c: number) => protectedCells.add(`${r},${c}`);

  if (stage >= 3) {
    // Multi-bounce 4-mirror S-curve solvable layout: entry -> (entry, c1) -> (mid, c1) -> (mid, c2) -> (exit, c2) -> exit
    const c1 = 1;
    const c2 = 3;
    let midRow = (entryRow + 2) % SM_ROWS;
    if (midRow === exitRow) midRow = (midRow + 1) % SM_ROWS;
    if (midRow === entryRow) midRow = (midRow + 1) % SM_ROWS;

    // Clear horizontal and vertical corridor cells
    for (let c = 0; c < c1; c++) {
      grid[entryRow][c] = 0;
      markPath(entryRow, c);
    }
    for (let r = Math.min(entryRow, midRow); r <= Math.max(entryRow, midRow); r++) {
      grid[r][c1] = 0;
      markPath(r, c1);
    }
    for (let c = c1 + 1; c < c2; c++) {
      grid[midRow][c] = 0;
      markPath(midRow, c);
    }
    for (let r = Math.min(midRow, exitRow); r <= Math.max(midRow, exitRow); r++) {
      grid[r][c2] = 0;
      markPath(r, c2);
    }
    for (let c = c2 + 1; c < SM_COLS; c++) {
      grid[exitRow][c] = 0;
      markPath(exitRow, c);
    }

    const m1: MirrorTile = midRow > entryRow ? 2 : 1; // right -> down(\) or up(/)
    const m2: MirrorTile = midRow > entryRow ? 2 : 1; // down -> right(\) or up -> right(/)
    const m3: MirrorTile = exitRow > midRow ? 2 : 1;  // right -> down(\) or up(/)
    const m4: MirrorTile = exitRow > midRow ? 2 : 1;  // down -> right(\) or up -> right(/)

    // Scramble 3 of the 4 solution mirrors so the puzzle is immediately challenging yet guaranteed solvable
    grid[entryRow][c1] = m1 === 1 ? 2 : 1;
    grid[midRow][c1] = m2;
    grid[midRow][c2] = m3 === 1 ? 2 : 1;
    grid[exitRow][c2] = m4 === 1 ? 2 : 1;
  } else {
    // Stage 1-2: Clean 2-mirror L-corridor
    const pivotCol = 1 + Math.floor(rng() * 3);
    const goingDown = exitRow > entryRow;
    const need: MirrorTile = goingDown ? 2 : 1;
    for (let c = 0; c < pivotCol; c++) {
      grid[entryRow][c] = 0;
      markPath(entryRow, c);
    }
    for (let c = pivotCol + 1; c < SM_COLS; c++) {
      grid[exitRow][c] = 0;
      markPath(exitRow, c);
    }
    const rMin = Math.min(entryRow, exitRow);
    const rMax = Math.max(entryRow, exitRow);
    for (let r = rMin; r <= rMax; r++) {
      grid[r][pivotCol] = 0;
      markPath(r, pivotCol);
    }
    grid[entryRow][pivotCol] = need === 1 ? 2 : 1;
    grid[exitRow][pivotCol] = need === 1 ? 2 : 1;
  }

  // Place obsidian blockers strictly away from solution corridor
  let blocks = Math.min(4, 1 + Math.floor(stage / 2));
  for (let tries = 0; tries < 30 && blocks > 0; tries++) {
    const rr = Math.floor(rng() * SM_ROWS);
    const cc = Math.floor(rng() * SM_COLS);
    if (!protectedCells.has(`${rr},${cc}`) && grid[rr][cc] !== 3) {
      grid[rr][cc] = 3;
      blocks--;
    }
  }
  const res = traceSunBeam(grid, entryRow, exitRow);
  return {
    grid,
    animAngles: makeAnimAngles(grid),
    entryRow,
    exitRow,
    beamPath: res.path,
    solved: res.solved,
  };
}

export const sunMirrorsGame: Pack30GameDef<SunMirrorsState> = {
  id: 'sun-mirrors',
  number: 6,
  title: 'Gương Khúc Xạ Nhật Quang',
  category: 'puzzle',
  categoryLabel: 'Giải đố',
  difficulty: 'Thử thách',
  rule5s: 'Nhấp ô gương để xoay góc / và \\ dẫn tia nắng từ cổng trái sang lăng kính phải.',
  twist: 'Nhật thực đếm ngược 22 giây mỗi màn — giải chậm sẽ tối trời và thua ngay lập tức!',
  controlsPc: 'Nhấp chuột vào các ô gương để xoay góc',
  controlsMobile: 'Chạm trực tiếp vào ô gương trên lưới',
  theme: 'light',
  bgHex: '#F3E9D7',
  surfaceHex: '#FBF5E9',
  borderHex: '#D8C4A0',
  accentHex: '#D97706',
  textHex: '#2C2218',
  mutedHex: '#7A654C',
  mobilePad: 'tap-only',
  init: (rng) => {
    const st = makeMirrorStage(rng, 1);
    return {
      score: 0,
      combo: 0,
      lives: 1,
      maxLives: 1,
      over: false,
      overReason: '',
      rng,
      elapsed: 0,
      stage: 1,
      timeLeft: 22,
      ...st,
    };
  },
  step: (s, dt, input, juice, audio) => {
    s.elapsed += dt;
    s.timeLeft -= dt;

    // Smoothly swivel every mirror toward its target angle
    const swivelK = 1 - Math.exp(-20 * dt);
    for (let r = 0; r < SM_ROWS; r++) {
      for (let c = 0; c < SM_COLS; c++) {
        const tile = s.grid[r][c];
        if (tile === 1 || tile === 2) {
          const targetA = mirrorTargetAngle(tile);
          s.animAngles[r][c] += (targetA - s.animAngles[r][c]) * swivelK;
        }
      }
    }

    if (s.timeLeft <= 0) {
      s.timeLeft = 0;
      s.lives = 0;
      s.over = true;
      s.overReason = 'Nhật thực đã che kín mặt trời trước khi tia sáng tới đích!';
      audio.playHurt();
      return;
    }

    if (input.justClicked) {
      const c = Math.floor((input.pointerX - SM_OX) / SM_CELL);
      const r = Math.floor((input.pointerY - SM_OY) / SM_CELL);
      if (r >= 0 && r < SM_ROWS && c >= 0 && c < SM_COLS) {
        const cur = s.grid[r][c];
        if (cur !== 3) {
          s.grid[r][c] = cur === 0 ? 1 : cur === 1 ? 2 : 0;
          const cx = SM_OX + c * SM_CELL + SM_CELL / 2;
          const cy = SM_OY + r * SM_CELL + SM_CELL / 2;
          juice.sparkBurst(cx, cy, '#FBBF24', 8, 120, 40);
          audio.playTap(440);
          const res = traceSunBeam(s.grid, s.entryRow, s.exitRow);
          s.beamPath = res.path;
          if (res.solved) {
            const bonus = 160 + Math.round(s.timeLeft * 12);
            s.score += bonus;
            s.combo += 1;
            s.stage += 1;
            const outX = SM_OX + SM_COLS * SM_CELL + 22;
            const outY = SM_OY + s.exitRow * SM_CELL + SM_CELL / 2;
            juice.sparkBurst(outX, outY, '#34D399', 22, 210, 0);
            juice.ring(outX, outY, '#F59E0B', 64);
            juice.popup(PACK_W / 2, 72, `THÔNG MẠCH +${bonus}`, '#D97706');
            audio.playFanfare();
            const next = makeMirrorStage(s.rng, s.stage);
            s.grid = next.grid;
            s.animAngles = next.animAngles;
            s.entryRow = next.entryRow;
            s.exitRow = next.exitRow;
            s.beamPath = next.beamPath;
            s.timeLeft = Math.max(13, 22 - s.stage * 0.8);
          }
        }
      }
    }
  },
  render: (ctx, s) => {
    const eclipseProgress = Math.max(0, Math.min(1, 1 - s.timeLeft / 22));
    const bg = ctx.createRadialGradient(PACK_W / 2, PACK_H / 2, 40, PACK_W / 2, PACK_H / 2, 340);
    bg.addColorStop(0, '#FBF3E2');
    bg.addColorStop(1, '#DFCCA8');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, PACK_W, PACK_H);
    drawPaperGrain(ctx, PACK_W, PACK_H, false);

    // Carved temple sandstone corner pillars & subtle inlaid compass ring
    ctx.strokeStyle = 'rgba(146, 114, 72, 0.16)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(PACK_W / 2, PACK_H / 2, 208, 0, Math.PI * 2);
    ctx.stroke();

    // Recessed sandstone temple frame with carved brass corner rivets
    ctx.fillStyle = '#CEB58A';
    ctx.beginPath();
    ctx.roundRect(SM_OX - 10, SM_OY - 10, SM_COLS * SM_CELL + 20, SM_ROWS * SM_CELL + 20, 16);
    ctx.fill();
    ctx.strokeStyle = '#9C7F52';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    for (const [rx, ry] of [
      [SM_OX - 3, SM_OY - 3],
      [SM_OX + SM_COLS * SM_CELL + 3, SM_OY - 3],
      [SM_OX - 3, SM_OY + SM_ROWS * SM_CELL + 3],
      [SM_OX + SM_COLS * SM_CELL + 3, SM_OY + SM_ROWS * SM_CELL + 3],
    ]) {
      ctx.fillStyle = '#B45309';
      ctx.beginPath();
      ctx.arc(rx, ry, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Track cells actively lit by the sunbeam for warm brass shimmer
    const litCells = new Set<string>();
    for (let i = 1; i < s.beamPath.length; i++) {
      const bc = Math.floor((s.beamPath[i].x - SM_OX) / SM_CELL);
      const br = Math.floor((s.beamPath[i].y - SM_OY) / SM_CELL);
      if (br >= 0 && br < SM_ROWS && bc >= 0 && bc < SM_COLS) {
        litCells.add(`${br},${bc}`);
      }
    }

    // Temple board cells
    for (let r = 0; r < SM_ROWS; r++) {
      for (let c = 0; c < SM_COLS; c++) {
        const x = SM_OX + c * SM_CELL;
        const y = SM_OY + r * SM_CELL;
        const cx = x + SM_CELL / 2;
        const cy = y + SM_CELL / 2;
        const tile = s.grid[r][c];
        const isLit = litCells.has(`${r},${c}`);

        if (tile === 3) {
          // Carved obsidian monolith with gold sun-seal glyph
          drawBeveledTile(ctx, x + 3, y + 3, SM_CELL - 6, SM_CELL - 6, 9, '#44372D', '#1E1712', '#140E0A');
          ctx.strokeStyle = 'rgba(217, 119, 6, 0.35)';
          ctx.lineWidth = 1.4;
          ctx.strokeRect(x + 12, y + 12, SM_CELL - 24, SM_CELL - 24);
          ctx.beginPath();
          ctx.moveTo(cx - 8, cy);
          ctx.lineTo(cx, cy - 8);
          ctx.lineTo(cx + 8, cy);
          ctx.lineTo(cx, cy + 8);
          ctx.closePath();
          ctx.stroke();
        } else {
          drawBeveledTile(
            ctx,
            x + 3,
            y + 3,
            SM_CELL - 6,
            SM_CELL - 6,
            9,
            isLit ? '#FFFDF5' : '#FCF7EA',
            isLit ? '#F5E4BE' : '#ECDEC2',
            isLit ? '#D97706' : '#C9B18A',
          );
          // Subtle recessed brass socket dot in center of tile
          ctx.fillStyle = 'rgba(180, 140, 86, 0.25)';
          ctx.beginPath();
          ctx.arc(cx, cy, 4, 0, Math.PI * 2);
          ctx.fill();
        }

        if (tile === 1 || tile === 2) {
          const ang = s.animAngles[r]?.[c] ?? mirrorTargetAngle(tile);
          const halfLen = 22;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(ang);

          // Mirror drop shadow
          ctx.strokeStyle = 'rgba(44, 34, 24, 0.26)';
          ctx.lineWidth = 9;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(-halfLen + 2, 3);
          ctx.lineTo(halfLen + 2, 3);
          ctx.stroke();

          // Ornate teal-bronze mirror backing frame
          ctx.strokeStyle = isLit ? '#0D9488' : '#0F766E';
          ctx.lineWidth = 8.5;
          ctx.beginPath();
          ctx.moveTo(-halfLen, 0);
          ctx.lineTo(halfLen, 0);
          ctx.stroke();

          // Gleaming optical silver glass core
          ctx.strokeStyle = isLit ? '#FFFFFF' : '#CCFBF1';
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.moveTo(-halfLen + 2, -0.8);
          ctx.lineTo(halfLen - 2, -0.8);
          ctx.stroke();

          // Brass mounting end-caps & central pivot stud
          ctx.fillStyle = '#D97706';
          for (const px of [-halfLen, 0, halfLen]) {
            ctx.beginPath();
            ctx.arc(px, 0, px === 0 ? 4.4 : 2.8, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = '#FEF3C7';
          ctx.beginPath();
          ctx.arc(-0.8, -0.8, 1.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    }

    // Multi-layered glowing golden sunbeam + traveling photon pulses + bounce vertex flares
    if (s.beamPath.length > 1) {
      for (let i = 1; i < s.beamPath.length; i++) {
        const a = s.beamPath[i - 1];
        const b = s.beamPath[i];
        drawEnergyBeam(ctx, a.x, a.y, b.x, b.y, '#F59E0B', '#FFFBEB', 5);

        // Animated golden photon pulse streaming along each ray segment
        const pulseT = (s.elapsed * 2.4 + i * 0.31) % 1;
        const px = a.x + (b.x - a.x) * pulseT;
        const py = a.y + (b.y - a.y) * pulseT;
        drawGlowCircle(ctx, px, py, 10, 'rgba(255, 251, 235, 0.92)', 'rgba(245, 158, 11, 0)');
      }
      // Specular star flare at every mirror reflection vertex
      for (let i = 1; i < s.beamPath.length - 1; i++) {
        const v = s.beamPath[i];
        const flareR = 11 + Math.sin(s.elapsed * 12 + i * 1.5) * 2.5;
        drawGlowCircle(ctx, v.x, v.y, flareR, 'rgba(255, 251, 235, 0.85)', 'rgba(245, 158, 11, 0)');
      }
    }

    // Floating sunlit sandstone dust motes
    const dustSpanX = PACK_W - 72;
    const dustSpanY = PACK_H - 72;
    for (let i = 0; i < 14; i++) {
      const mx = 36 + ((((i * 89 + s.elapsed * (10 + (i % 3) * 4)) % dustSpanX) + dustSpanX) % dustSpanX);
      const my = 32 + ((((i * 57 + Math.sin(s.elapsed * 1.4 + i) * 16) % dustSpanY) + dustSpanY) % dustSpanY);
      const ma = Math.max(0.04, 0.22 + 0.2 * Math.sin(s.elapsed * 3 + i * 2));
      ctx.fillStyle = `rgba(251, 191, 36, ${ma})`;
      ctx.beginPath();
      ctx.arc(mx, my, i % 3 === 0 ? 2 : 1.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Radiant Gilded Sunburst Emitter (left) with subtle creeping lunar eclipse disc
    const inX = SM_OX - 30;
    const inY = SM_OY + s.entryRow * SM_CELL + SM_CELL / 2;
    drawGlowCircle(ctx, inX, inY, 32, 'rgba(245, 158, 11, 0.55)', 'rgba(245, 158, 11, 0)');
    ctx.save();
    ctx.translate(inX, inY);
    ctx.rotate(s.elapsed * 0.9);
    ctx.fillStyle = '#D97706';
    for (let k = 0; k < 8; k++) {
      ctx.rotate(Math.PI / 4);
      ctx.beginPath();
      ctx.moveTo(11, -3);
      ctx.lineTo(19, 0);
      ctx.lineTo(11, 3);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.arc(inX, inY, 13.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FEF3C7';
    ctx.beginPath();
    ctx.arc(inX, inY, 7, 0, Math.PI * 2);
    ctx.fill();
    // Creeping eclipse shadow across the solar emitter as timer drains
    if (eclipseProgress > 0.25) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(inX, inY, 13.5, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = 'rgba(28, 20, 15, 0.72)';
      ctx.beginPath();
      ctx.arc(inX - 24 + eclipseProgress * 22, inY, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Faceted Emerald Prism Receiver (right) with rainbow dispersion rays
    const outX = SM_OX + SM_COLS * SM_CELL + 30;
    const outY = SM_OY + s.exitRow * SM_CELL + SM_CELL / 2;
    const prismColors = ['#F43F5E', '#F59E0B', '#10B981', '#38BDF8', '#8B5CF6'];
    ctx.save();
    ctx.globalAlpha = 0.28 + 0.14 * Math.sin(s.elapsed * 5);
    for (let i = 0; i < prismColors.length; i++) {
      const ang = -0.5 + i * 0.25;
      ctx.strokeStyle = prismColors[i];
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(outX + 8, outY);
      ctx.lineTo(outX + 34, outY + Math.sin(ang) * 28);
      ctx.stroke();
    }
    ctx.restore();
    drawGlowCircle(ctx, outX, outY, 30, 'rgba(16, 185, 129, 0.48)', 'rgba(16, 185, 129, 0)');
    drawFacetedGem(ctx, outX, outY, 17, '#10B981', '#A7F3D0', '#047857');

    // Subtle eclipse vignette darkening as time runs low
    if (eclipseProgress > 0.55) {
      drawVignette(ctx, PACK_W, PACK_H, (eclipseProgress - 0.55) * 0.78);
    }

    // Eclipse countdown bar
    drawGaugeBar(ctx, SM_OX, PACK_H - 22, SM_COLS * SM_CELL, 9.5, s.timeLeft / 22, s.timeLeft < 6 ? '#DC2626' : '#D97706', 'rgba(44,34,24,0.18)');
  },
  getHud: (s) => ({
    score: s.score,
    combo: s.combo,
    lives: s.lives,
    maxLives: s.maxLives,
    metricLabel: 'Màn · Thời gian',
    metricValue: `Màn ${s.stage} · ${Math.ceil(s.timeLeft)}s`,
    dangerText: s.timeLeft < 6 ? 'Nhật thực sắp tới!' : undefined,
  }),
};

/* ============================================================================
 * #7. MÃ NHẢY SỤP GẠCH (Knight Collapse)
 * ========================================================================== */
interface KnightState extends Pack30BaseState {
  board: number[][]; // 6x6: 1 intact, 0 collapsed, 2 gem
  kr: number;
  kc: number;
  wave: number;
  stepTimer: number;
}

const KN_N = 6;
const KN_CELL = 56;
const KN_OX = (PACK_W - KN_N * KN_CELL) / 2;
const KN_OY = (PACK_H - KN_N * KN_CELL) / 2;
const KN_MOVES = [
  [-2, -1], [-2, 1], [-1, -2], [-1, 2],
  [1, -2], [1, 2], [2, -1], [2, 1],
] as const;

function makeKnightBoard(rng: () => number, kr: number, kc: number): number[][] {
  const b = Array.from({ length: KN_N }, () => Array.from({ length: KN_N }, () => 1));
  let gems = 5;
  for (let tries = 0; tries < 40 && gems > 0; tries++) {
    const r = Math.floor(rng() * KN_N);
    const c = Math.floor(rng() * KN_N);
    if ((r !== kr || c !== kc) && b[r][c] === 1) {
      b[r][c] = 2;
      gems--;
    }
  }
  return b;
}

function getValidKnightMoves(board: number[][], r: number, c: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (const [dr, dc] of KN_MOVES) {
    const nr = r + dr;
    const nc = c + dc;
    if (nr >= 0 && nr < KN_N && nc >= 0 && nc < KN_N && board[nr][nc] !== 0) {
      out.push([nr, nc]);
    }
  }
  return out;
}

export const knightCollapseGame: Pack30GameDef<KnightState> = {
  id: 'knight-collapse',
  number: 7,
  title: 'Mã Nhảy Sụp Gạch',
  category: 'puzzle',
  categoryLabel: 'Giải đố',
  difficulty: 'Cao thủ',
  rule5s: 'Di chuyển quân Mã theo chữ L vào các ô sáng để ăn hết ngọc đỏ trên bàn cờ.',
  twist: 'Mỗi ô vừa rời khỏi sẽ sụp xuống vực! Bị kẹt hết nước đi hoặc chậm quá 6s sẽ thua ngay.',
  controlsPc: 'Nhấp vào ô chữ L sáng để nhảy quân Mã',
  controlsMobile: 'Chạm trực tiếp vào ô đích sáng trên bàn cờ',
  theme: 'dark',
  bgHex: '#151822',
  surfaceHex: '#1E2433',
  borderHex: '#35405B',
  accentHex: '#F43F5E',
  textHex: '#F8FAFC',
  mutedHex: '#94A3B8',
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
    kr: 2,
    kc: 2,
    wave: 1,
    stepTimer: 8,
    board: makeKnightBoard(rng, 2, 2),
  }),
  step: (s, dt, input, juice, audio) => {
    s.elapsed += dt;
    s.stepTimer -= dt;
    if (s.stepTimer <= 0) {
      s.lives = 0;
      s.over = true;
      s.overReason = 'Hết thời gian suy nghĩ nước nhảy tiếp theo!';
      audio.playHurt();
      return;
    }

    if (input.justClicked) {
      const c = Math.floor((input.pointerX - KN_OX) / KN_CELL);
      const r = Math.floor((input.pointerY - KN_OY) / KN_CELL);
      const valid = getValidKnightMoves(s.board, s.kr, s.kc);
      if (valid.some(([vr, vc]) => vr === r && vc === c)) {
        s.board[s.kr][s.kc] = 0; // collapse tile left behind!
        s.kr = r;
        s.kc = c;
        s.stepTimer = Math.max(4.5, 8 - s.wave * 0.4);
        const px = KN_OX + c * KN_CELL + KN_CELL / 2;
        const py = KN_OY + r * KN_CELL + KN_CELL / 2;

        if (s.board[r][c] === 2) {
          s.board[r][c] = 1;
          s.combo += 1;
          const pts = 90 + s.combo * 15;
          s.score += pts;
          juice.burst(px, py, '#F43F5E', 16, 150, 0);
          juice.popup(px, py - 10, `+${pts}`, '#FDA4AF');
          audio.playScore(s.combo);
        } else {
          s.score += 15;
          audio.playTap(380);
        }

        // Check if all gems collected -> repair fresh board!
        const gemsLeft = s.board.flat().filter((v) => v === 2).length;
        if (gemsLeft === 0) {
          s.wave += 1;
          s.score += 220;
          s.board = makeKnightBoard(s.rng, s.kr, s.kc);
          juice.popup(PACK_W / 2, 48, `ĐỢT ${s.wave} +220`, '#FDE047');
          audio.playFanfare();
        } else if (getValidKnightMoves(s.board, s.kr, s.kc).length === 0) {
          s.lives = 0;
          s.over = true;
          s.overReason = 'Quân Mã đã bị cô lập không còn nước đi hợp lệ!';
          juice.addShake(10);
          audio.playHurt();
        }
      }
    }
  },
  render: (ctx, s) => {
    const bg = ctx.createRadialGradient(PACK_W / 2, PACK_H / 2, 40, PACK_W / 2, PACK_H / 2, 340);
    bg.addColorStop(0, '#1A2033');
    bg.addColorStop(1, '#0A0D16');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, PACK_W, PACK_H);

    // Recessed chess plinth border
    ctx.fillStyle = '#07090F';
    ctx.beginPath();
    ctx.roundRect(KN_OX - 8, KN_OY - 8, KN_N * KN_CELL + 16, KN_N * KN_CELL + 16, 12);
    ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.stroke();

    const valid = getValidKnightMoves(s.board, s.kr, s.kc);
    for (let r = 0; r < KN_N; r++) {
      for (let c = 0; c < KN_N; c++) {
        const x = KN_OX + c * KN_CELL;
        const y = KN_OY + r * KN_CELL;
        const v = s.board[r][c];
        if (v === 0) {
          // Fallen abyss tile with subtle dark rim
          ctx.fillStyle = '#05070B';
          ctx.beginPath();
          ctx.roundRect(x + 4, y + 4, KN_CELL - 8, KN_CELL - 8, 6);
          ctx.fill();
          ctx.strokeStyle = 'rgba(51, 65, 85, 0.25)';
          ctx.lineWidth = 1;
          ctx.stroke();
          continue;
        }
        const isMove = valid.some(([vr, vc]) => vr === r && vc === c);
        if (isMove) {
          drawBeveledTile(ctx, x + 2, y + 2, KN_CELL - 4, KN_CELL - 4, 7, '#1E5470', '#14394D', '#38BDF8');
          // Subtle pulse dot
          ctx.fillStyle = `rgba(125, 211, 252, ${0.4 + 0.3 * Math.sin(s.elapsed * 6)})`;
          ctx.beginPath();
          ctx.arc(x + KN_CELL / 2, y + KN_CELL / 2, 5, 0, Math.PI * 2);
          ctx.fill();
        } else if ((r + c) % 2 === 0) {
          drawBeveledTile(ctx, x + 2, y + 2, KN_CELL - 4, KN_CELL - 4, 7, '#34415C', '#242E42', '#475569');
        } else {
          drawBeveledTile(ctx, x + 2, y + 2, KN_CELL - 4, KN_CELL - 4, 7, '#252F45', '#1A2133', '#334155');
        }

        if (v === 2) {
          drawGlowCircle(ctx, x + KN_CELL / 2, y + KN_CELL / 2, 18, 'rgba(244, 63, 94, 0.35)', 'rgba(0,0,0,0)');
          drawFacetedGem(ctx, x + KN_CELL / 2, y + KN_CELL / 2, 12, '#F43F5E', '#FFE4E6', '#9F1239');
        }
      }
    }

    // Sculpted Ivory & Gold Knight Medallion
    const kx = KN_OX + s.kc * KN_CELL + KN_CELL / 2;
    const ky = KN_OY + s.kr * KN_CELL + KN_CELL / 2;
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(kx, ky + 15, 16, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    const kg = ctx.createRadialGradient(kx - 5, ky - 5, 2, kx, ky, 19);
    kg.addColorStop(0, '#FFFFFF');
    kg.addColorStop(0.7, '#E2E8F0');
    kg.addColorStop(1, '#94A3B8');
    ctx.fillStyle = kg;
    ctx.beginPath();
    ctx.arc(kx, ky, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.moveTo(kx - 7, ky + 9);
    ctx.lineTo(kx + 8, ky + 9);
    ctx.lineTo(kx + 6, ky + 4);
    ctx.lineTo(kx + 2, ky + 1);
    ctx.lineTo(kx + 6, ky - 5);
    ctx.lineTo(kx + 1, ky - 10);
    ctx.lineTo(kx - 5, ky - 8);
    ctx.lineTo(kx - 8, ky - 2);
    ctx.lineTo(kx - 3, ky - 1);
    ctx.lineTo(kx - 6, ky + 5);
    ctx.closePath();
    ctx.fill();

    drawGaugeBar(ctx, KN_OX, PACK_H - 22, KN_N * KN_CELL, 8, s.stepTimer / 8, s.stepTimer < 2.5 ? '#F43F5E' : '#38BDF8');
    drawVignette(ctx, PACK_W, PACK_H, 0.25);
  },
  getHud: (s) => ({
    score: s.score,
    combo: s.combo,
    lives: s.lives,
    maxLives: s.maxLives,
    metricLabel: 'Đợt · Đồng hồ',
    metricValue: `Đợt ${s.wave} · ${s.stepTimer.toFixed(1)}s`,
    dangerText: s.stepTimer < 2.5 ? 'Nhảy nhanh!' : undefined,
  }),
};

/* ============================================================================
 * #8. MẢNH GHÉP HẤP THU MÀU (Chroma Flood)
 * ========================================================================== */
const CF_COLORS = ['#EF4444', '#F59E0B', '#10B981', '#3B82F6'] as const;
const CF_N = 6;
const CF_CELL = 48;
const CF_OX = (PACK_W - CF_N * CF_CELL) / 2;
const CF_OY = 44;

interface ChromaState extends Pack30BaseState {
  stage: number;
  board: number[][];
  movesLeft: number;
}

function makeChromaBoard(rng: () => number): number[][] {
  return Array.from({ length: CF_N }, () =>
    Array.from({ length: CF_N }, () => Math.floor(rng() * 4)),
  );
}

function floodFillBoard(board: number[][], newColor: number): number {
  const orig = board[0][0];
  if (orig === newColor) return 0;
  const stack: Array<[number, number]> = [[0, 0]];
  const visited = new Set<string>();
  let changed = 0;
  while (stack.length > 0) {
    const [r, c] = stack.pop()!;
    const key = `${r},${c}`;
    if (visited.has(key)) continue;
    visited.add(key);
    if (board[r][c] !== orig) continue;
    board[r][c] = newColor;
    changed++;
    if (r > 0) stack.push([r - 1, c]);
    if (r < CF_N - 1) stack.push([r + 1, c]);
    if (c > 0) stack.push([r, c - 1]);
    if (c < CF_N - 1) stack.push([r, c + 1]);
  }
  return changed;
}

export const chromaFloodGame: Pack30GameDef<ChromaState> = {
  id: 'chroma-flood',
  number: 8,
  title: 'Mảnh Ghép Hấp Thu Màu',
  category: 'puzzle',
  categoryLabel: 'Giải đố',
  difficulty: 'Thử thách',
  rule5s: 'Chọn 1 trong 4 màu bên dưới để loang màu từ góc trên-trái phủ kín cả bảng 6×6.',
  twist: 'Số lượt cực khít giảm dần theo từng màn — loang sai chuỗi sẽ hết lượt và thua ngay!',
  controlsPc: 'Nhấp 4 nút màu dưới bảng hoặc nhấn phím 1–4',
  controlsMobile: 'Chạm trực tiếp vào 4 ô màu ở đáy màn hình',
  theme: 'light',
  bgHex: '#F5F2EB',
  surfaceHex: '#FFFFFF',
  borderHex: '#DED6C6',
  accentHex: '#3B82F6',
  textHex: '#1F2937',
  mutedHex: '#525866',
  mobilePad: 'lanes4',
  init: (rng) => ({
    score: 0,
    combo: 0,
    lives: 1,
    maxLives: 1,
    over: false,
    overReason: '',
    rng,
    elapsed: 0,
    stage: 1,
    board: makeChromaBoard(rng),
    movesLeft: 11,
  }),
  step: (s, dt, input, juice, audio) => {
    s.elapsed += dt;
    let pick: number | null = null;
    if (input.justPressed.has('Digit1')) pick = 0;
    else if (input.justPressed.has('Digit2')) pick = 1;
    else if (input.justPressed.has('Digit3')) pick = 2;
    else if (input.justPressed.has('Digit4')) pick = 3;
    else if (input.justClicked && input.pointerY >= 352 && input.pointerY <= 416) {
      const idx = Math.floor((input.pointerX - 116) / 86);
      if (idx >= 0 && idx < 4) pick = idx;
    }

    if (pick !== null && pick !== s.board[0][0]) {
      const changed = floodFillBoard(s.board, pick);
      s.movesLeft -= 1;
      s.score += changed * 6;
      audio.playTap(320 + pick * 90);
      juice.burst(CF_OX + 24, CF_OY + 24, CF_COLORS[pick], 10, 120, 0);

      const first = s.board[0][0];
      const unified = s.board.every((row) => row.every((cell) => cell === first));
      if (unified) {
        const bonus = 180 + s.movesLeft * 45;
        s.score += bonus;
        s.combo += 1;
        s.stage += 1;
        s.board = makeChromaBoard(s.rng);
        s.movesLeft = Math.max(8, 12 - Math.floor(s.stage / 2));
        juice.popup(PACK_W / 2, 180, `ĐỒNG NHẤT +${bonus}`, '#059669');
        audio.playFanfare();
      } else if (s.movesLeft <= 0) {
        s.lives = 0;
        s.over = true;
        s.overReason = 'Đã hết lượt loang màu trước khi hợp nhất toàn bảng!';
        juice.addShake(9);
        audio.playHurt();
      }
    }
  },
  render: (ctx, s) => {
    const bg = ctx.createLinearGradient(0, 0, 0, PACK_H);
    bg.addColorStop(0, '#FAF7F0');
    bg.addColorStop(1, '#E8E0D1');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, PACK_W, PACK_H);
    drawPaperGrain(ctx, PACK_W, PACK_H, false);

    // Wooden ceramic mosaic frame
    ctx.fillStyle = '#C9BBA3';
    ctx.beginPath();
    ctx.roundRect(CF_OX - 10, CF_OY - 10, CF_N * CF_CELL + 20, CF_N * CF_CELL + 20, 14);
    ctx.fill();
    ctx.strokeStyle = '#A8967A';
    ctx.lineWidth = 2;
    ctx.stroke();

    const tileShades: Array<[string, string]> = [
      ['#F87171', '#DC2626'],
      ['#FBBF24', '#D97706'],
      ['#34D399', '#059669'],
      ['#60A5FA', '#2563EB'],
    ];

    for (let r = 0; r < CF_N; r++) {
      for (let c = 0; c < CF_N; c++) {
        const x = CF_OX + c * CF_CELL;
        const y = CF_OY + r * CF_CELL;
        const [topC, botC] = tileShades[s.board[r][c]];
        drawBeveledTile(ctx, x + 2, y + 2, CF_CELL - 4, CF_CELL - 4, 8, topC, botC);
      }
    }

    // Crisp origin anchor crown at (0, 0)
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(CF_OX + 5, CF_OY + 5, CF_CELL - 10, CF_CELL - 10, 5);
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(CF_OX + CF_CELL / 2, CF_OY + CF_CELL / 2, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // 4 Tactile glazed ceramic palette buttons
    for (let i = 0; i < 4; i++) {
      const bx = 116 + i * 86;
      const by = 356;
      const isCur = s.board[0][0] === i;
      const [topC, botC] = tileShades[i];
      ctx.fillStyle = 'rgba(30, 24, 18, 0.22)';
      ctx.beginPath();
      ctx.roundRect(bx, by + 4, 72, 50, 11);
      ctx.fill();
      drawBeveledTile(ctx, bx, by, 72, 50, 11, topC, botC, isCur ? '#111827' : 'rgba(255,255,255,0.85)');
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(isCur ? 'ĐANG' : `[${i + 1}]`, bx + 36, by + 31);
    }
  },
  getHud: (s) => ({
    score: s.score,
    combo: s.combo,
    lives: s.lives,
    maxLives: s.maxLives,
    metricLabel: 'Màn · Lượt còn',
    metricValue: `Màn ${s.stage} · ${s.movesLeft} lượt`,
    dangerText: s.movesLeft <= 2 ? 'Sắp hết lượt!' : undefined,
  }),
};

/* ============================================================================
 * #9. ĐƯỜNG ỐNG ÁP SUẤT NỔ (Pressure Pipes)
 * ========================================================================== */
// Connections bitmask: 1:Top, 2:Right, 4:Bottom, 8:Left
interface PipeCell {
  kind: 'straight' | 'elbow';
  rot: number; // 0..3
}

interface PipesState extends Pack30BaseState {
  stage: number;
  grid: PipeCell[][]; // 4x5
  pressure: number; // 0..100
  inRow: number;
  outRow: number;
}

const PP_ROWS = 4;
const PP_COLS = 5;
const PP_CELL = 72;
const PP_OX = (PACK_W - PP_COLS * PP_CELL) / 2;
const PP_OY = (PACK_H - PP_ROWS * PP_CELL) / 2 - 6;

function pipeMask(cell: PipeCell): number {
  if (cell.kind === 'straight') return cell.rot % 2 === 0 ? 10 : 5; // 8+2 horiz, 1+4 vert
  const elbows = [3, 6, 12, 9]; // TR, RB, BL, LT
  return elbows[cell.rot % 4];
}

function isPipeConnected(grid: PipeCell[][], inRow: number, outRow: number): Set<string> {
  const visited = new Set<string>();
  const q: Array<[number, number]> = [];
  if (pipeMask(grid[inRow][0]) & 8) {
    q.push([inRow, 0]);
    visited.add(`${inRow},0`);
  }
  const dirs: Array<[number, number, number, number]> = [
    [-1, 0, 1, 4],
    [0, 1, 2, 8],
    [1, 0, 4, 1],
    [0, -1, 8, 2],
  ];
  while (q.length > 0) {
    const [r, c] = q.shift()!;
    const mask = pipeMask(grid[r][c]);
    for (const [dr, dc, bit, opp] of dirs) {
      if (!(mask & bit)) continue;
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= PP_ROWS || nc < 0 || nc >= PP_COLS) continue;
      const key = `${nr},${nc}`;
      if (visited.has(key)) continue;
      if (pipeMask(grid[nr][nc]) & opp) {
        visited.add(key);
        q.push([nr, nc]);
      }
    }
  }
  if (visited.has(`${outRow},${PP_COLS - 1}`) && (pipeMask(grid[outRow][PP_COLS - 1]) & 2)) {
    visited.add('SOLVED');
  }
  return visited;
}

function makePipeStage(rng: () => number): { grid: PipeCell[][]; inRow: number; outRow: number } {
  const inRow = Math.floor(rng() * PP_ROWS);
  let outRow = Math.floor(rng() * PP_ROWS);
  if (outRow === inRow) outRow = (outRow + 1) % PP_ROWS;
  const turnCol = 1 + Math.floor(rng() * 3);
  const grid: PipeCell[][] = Array.from({ length: PP_ROWS }, () =>
    Array.from({ length: PP_COLS }, () => ({
      kind: rng() < 0.5 ? 'straight' : 'elbow',
      rot: Math.floor(rng() * 4),
    })),
  );
  // Carve guaranteed solvable path & scramble rotations
  for (let c = 0; c < turnCol; c++) grid[inRow][c] = { kind: 'straight', rot: 1 };
  for (let c = turnCol + 1; c < PP_COLS; c++) grid[outRow][c] = { kind: 'straight', rot: 1 };
  const rMin = Math.min(inRow, outRow);
  const rMax = Math.max(inRow, outRow);
  for (let r = rMin + 1; r < rMax; r++) grid[r][turnCol] = { kind: 'straight', rot: 0 };
  grid[inRow][turnCol] = { kind: 'elbow', rot: Math.floor(rng() * 4) };
  grid[outRow][turnCol] = { kind: 'elbow', rot: Math.floor(rng() * 4) };
  return { grid, inRow, outRow };
}

export const pressurePipesGame: Pack30GameDef<PipesState> = {
  id: 'pressure-pipes',
  number: 9,
  title: 'Đường Ống Áp Suất Nổ',
  category: 'puzzle',
  categoryLabel: 'Giải đố',
  difficulty: 'Thử thách',
  rule5s: 'Nhấp xoay các đoạn ống để nối liền hơi nước từ nồi hơi trái sang van xả phải.',
  twist: 'Áp suất nồi hơi tăng liên tục lên 100% — nối chưa xong là nổ đường ống mất 1 tim!',
  controlsPc: 'Nhấp chuột trái vào ô ống để xoay 90°',
  controlsMobile: 'Chạm trực tiếp vào từng đoạn ống để xoay',
  theme: 'dark',
  bgHex: '#181E24',
  surfaceHex: '#232C35',
  borderHex: '#3D4D5C',
  accentHex: '#38BDF8',
  textHex: '#F1F5F9',
  mutedHex: '#94A3B8',
  mobilePad: 'tap-only',
  init: (rng) => {
    const st = makePipeStage(rng);
    return {
      score: 0,
      combo: 0,
      lives: 3,
      maxLives: 3,
      over: false,
      overReason: '',
      rng,
      elapsed: 0,
      stage: 1,
      pressure: 0,
      ...st,
    };
  },
  step: (s, dt, input, juice, audio) => {
    s.elapsed += dt;
    s.pressure += (5.2 + s.stage * 0.65) * dt;

    if (input.justClicked) {
      const c = Math.floor((input.pointerX - PP_OX) / PP_CELL);
      const r = Math.floor((input.pointerY - PP_OY) / PP_CELL);
      if (r >= 0 && r < PP_ROWS && c >= 0 && c < PP_COLS) {
        s.grid[r][c].rot = (s.grid[r][c].rot + 1) % 4;
        audio.playTap(390);
        const conn = isPipeConnected(s.grid, s.inRow, s.outRow);
        if (conn.has('SOLVED')) {
          const bonus = 150 + Math.round((100 - s.pressure) * 2);
          s.score += bonus;
          s.combo += 1;
          s.stage += 1;
          s.pressure = 0;
          const next = makePipeStage(s.rng);
          s.grid = next.grid;
          s.inRow = next.inRow;
          s.outRow = next.outRow;
          juice.popup(PACK_W / 2, 60, `XẢ ÁP AN TOÀN +${bonus}`, '#38BDF8');
          audio.playFanfare();
        }
      }
    }

    if (s.pressure >= 100) {
      s.lives -= 1;
      s.combo = 0;
      s.pressure = 0;
      juice.addShake(12);
      juice.addFlash('#EF4444', 0.34);
      audio.playHurt();
      if (s.lives <= 0) {
        s.over = true;
        s.overReason = 'Nồi hơi đã quá áp và phát nổ!';
      } else {
        const next = makePipeStage(s.rng);
        s.grid = next.grid;
        s.inRow = next.inRow;
        s.outRow = next.outRow;
      }
    }
  },
  render: (ctx, s) => {
    const bg = ctx.createRadialGradient(PACK_W / 2, PACK_H / 2, 30, PACK_W / 2, PACK_H / 2, 340);
    bg.addColorStop(0, '#1E2832');
    bg.addColorStop(1, '#0F1419');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, PACK_W, PACK_H);

    // Recessed riveted boiler chamber plate
    ctx.fillStyle = '#111820';
    ctx.beginPath();
    ctx.roundRect(PP_OX - 8, PP_OY - 8, PP_COLS * PP_CELL + 16, PP_ROWS * PP_CELL + 16, 12);
    ctx.fill();
    ctx.strokeStyle = '#334556';
    ctx.lineWidth = 2;
    ctx.stroke();

    const conn = isPipeConnected(s.grid, s.inRow, s.outRow);
    for (let r = 0; r < PP_ROWS; r++) {
      for (let c = 0; c < PP_COLS; c++) {
        const x = PP_OX + c * PP_CELL;
        const y = PP_OY + r * PP_CELL;
        const active = conn.has(`${r},${c}`);
        drawBeveledTile(
          ctx,
          x + 3,
          y + 3,
          PP_CELL - 6,
          PP_CELL - 6,
          8,
          active ? '#1E3446' : '#26313D',
          active ? '#142430' : '#1B232C',
          active ? '#38BDF8' : '#3B4C5E',
        );

        const mask = pipeMask(s.grid[r][c]);
        const cx = x + PP_CELL / 2;
        const cy = y + PP_CELL / 2;

        const strokePipes = (color: string, width: number) => {
          ctx.strokeStyle = color;
          ctx.lineWidth = width;
          ctx.lineCap = 'round';
          ctx.beginPath();
          if (mask & 1) { ctx.moveTo(cx, cy); ctx.lineTo(cx, y + 6); }
          if (mask & 2) { ctx.moveTo(cx, cy); ctx.lineTo(x + PP_CELL - 6, cy); }
          if (mask & 4) { ctx.moveTo(cx, cy); ctx.lineTo(cx, y + PP_CELL - 6); }
          if (mask & 8) { ctx.moveTo(cx, cy); ctx.lineTo(x + 6, cy); }
          ctx.stroke();
        };

        // 3D cylindrical pipe layering (outer rim -> body -> bright specular highlight)
        strokePipes('#0F172A', 17);
        strokePipes(active ? '#0284C7' : '#64748B', 13);
        strokePipes(active ? '#7DD3FC' : '#CBD5E1', 4.5);

        // Center bolt hub
        ctx.fillStyle = active ? '#E0F2FE' : '#94A3B8';
        ctx.beginPath();
        ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Inlet pressurized boiler (left) & Emerald relief valve (right)
    const inY = PP_OY + s.inRow * PP_CELL + PP_CELL / 2;
    const outY = PP_OY + s.outRow * PP_CELL + PP_CELL / 2;
    drawGlowCircle(ctx, PP_OX - 18, inY, 26, 'rgba(239, 68, 68, 0.42)', 'rgba(0,0,0,0)');
    drawBeveledTile(ctx, PP_OX - 36, inY - 18, 30, 36, 7, '#F87171', '#B91C1C', '#FCA5A5');
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('HƠI', PP_OX - 21, inY + 4);

    drawGlowCircle(ctx, PP_OX + PP_COLS * PP_CELL + 21, outY, 24, 'rgba(16, 185, 129, 0.35)', 'rgba(0,0,0,0)');
    drawBeveledTile(ctx, PP_OX + PP_COLS * PP_CELL + 6, outY - 18, 30, 36, 7, '#34D399', '#047857', '#A7F3D0');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('VAN', PP_OX + PP_COLS * PP_CELL + 21, outY + 4);

    drawGaugeBar(ctx, PP_OX, PACK_H - 24, PP_COLS * PP_CELL, 11, s.pressure / 100, s.pressure > 75 ? '#EF4444' : '#38BDF8');
    drawVignette(ctx, PACK_W, PACK_H, 0.28);
  },
  getHud: (s) => ({
    score: s.score,
    combo: s.combo,
    lives: s.lives,
    maxLives: s.maxLives,
    metricLabel: 'Áp suất hơi',
    metricValue: `${Math.round(s.pressure)}%`,
    dangerText: s.pressure > 75 ? 'Sắp nổ nồi hơi!' : undefined,
  }),
};

/* ============================================================================
 * #10. KHÓA VÒNG CỔ XOAY NGƯỢC (Reverse Lock)
 * ========================================================================== */
interface ReverseLockState extends Pack30BaseState {
  needle: number;
  dir: 1 | -1;
  speed: number;
  targetAngle: number;
  targetSpan: number;
  unlocked: number;
}

export const reverseLockGame: Pack30GameDef<ReverseLockState> = {
  id: 'reverse-lock',
  number: 10,
  title: 'Khóa Vòng Cổ Xoay Ngược',
  category: 'puzzle',
  categoryLabel: 'Giải đố',
  difficulty: 'Thử thách',
  rule5s: 'Bấm Space / Chạm đúng lúc kim vàng quét ngang vùng khóa ngọc xanh để mở chốt.',
  twist: 'Mỗi chốt mở thành công làm kim ĐẢO CHIỀU quay và thu hẹp vùng khóa — gãy 3 chốt sẽ khóa chết!',
  controlsPc: 'Space / Enter / Click đúng nhịp',
  controlsMobile: 'Chạm bất kỳ đâu trên màn hình để mở chốt',
  theme: 'dark',
  bgHex: '#18141E',
  surfaceHex: '#251E2E',
  borderHex: '#473A59',
  accentHex: '#F59E0B',
  textHex: '#FAF5FF',
  mutedHex: '#B8A9C9',
  mobilePad: 'tap-only',
  actionLabel: 'Mở Chốt',
  init: (rng) => ({
    score: 0,
    combo: 0,
    lives: 3,
    maxLives: 3,
    over: false,
    overReason: '',
    rng,
    elapsed: 0,
    needle: 0,
    dir: 1,
    speed: 2.35,
    targetAngle: 1.5,
    targetSpan: 0.44,
    unlocked: 0,
  }),
  step: (s, dt, input, juice, audio) => {
    s.elapsed += dt;
    const TWO_PI = Math.PI * 2;
    s.needle = (((s.needle + s.dir * s.speed * dt) % TWO_PI) + TWO_PI) % TWO_PI;

    if (input.justPressed.has('Space') || input.justPressed.has('Enter') || input.justClicked) {
      const diff = ((((s.needle - s.targetAngle + Math.PI) % TWO_PI) + TWO_PI) % TWO_PI) - Math.PI;
      const cx = PACK_W / 2;
      const cy = PACK_H / 2;
      if (Math.abs(diff) <= s.targetSpan) {
        const bullseye = Math.abs(diff) <= s.targetSpan * 0.35;
        s.unlocked += 1;
        s.combo += 1;
        const pts = (bullseye ? 95 : 50) + Math.min(75, s.combo * 10);
        s.score += pts;
        s.dir = s.dir === 1 ? -1 : 1;
        s.speed = Math.min(5.2, 2.35 + s.unlocked * 0.16);
        s.targetSpan = Math.max(0.2, 0.44 - s.unlocked * 0.014);
        s.targetAngle = (s.needle + Math.PI * (0.65 + s.rng() * 0.7)) % (Math.PI * 2);
        const px = cx + Math.cos(s.needle) * 124;
        const py = cy + Math.sin(s.needle) * 124;
        juice.burst(px, py, bullseye ? '#FDE047' : '#34D399', 15, 160, 0);
        juice.ring(cx, cy, '#34D399', 140);
        juice.popup(cx, cy - 10, bullseye ? `CHUẨN TÂM +${pts}` : `+${pts}`, '#FDE047');
        if (bullseye) juice.addHitstop(0.035);
        audio.playScore(s.combo);
      } else {
        s.lives -= 1;
        s.combo = 0;
        juice.addShake(11);
        juice.addFlash('#EF4444', 0.3);
        audio.playHurt();
        if (s.lives <= 0) {
          s.over = true;
          s.overReason = 'Cả 3 chìa khóa đồng đều đã gãy trong ổ khóa cổ!';
        }
      }
    }
  },
  render: (ctx, s) => {
    const cx = PACK_W / 2;
    const cy = PACK_H / 2;
    const bg = ctx.createRadialGradient(cx, cy, 30, cx, cy, 330);
    bg.addColorStop(0, '#2B2138');
    bg.addColorStop(0.6, '#181220');
    bg.addColorStop(1, '#0D0A12');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, PACK_W, PACK_H);

    // Engraved outer brass bezel & 36 precision vault ticks
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 152, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 36; i++) {
      const a = (i * Math.PI * 2) / 36;
      const major = i % 3 === 0;
      ctx.strokeStyle = major ? 'rgba(253, 224, 71, 0.42)' : 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = major ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (major ? 140 : 144), cy + Math.sin(a) * (major ? 140 : 144));
      ctx.lineTo(cx + Math.cos(a) * 150, cy + Math.sin(a) * 150);
      ctx.stroke();
    }

    // Recessed lock ring track
    ctx.strokeStyle = '#362A47';
    ctx.lineWidth = 26;
    ctx.beginPath();
    ctx.arc(cx, cy, 122, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#1E1729';
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.arc(cx, cy, 122, 0, Math.PI * 2);
    ctx.stroke();

    // Glowing emerald target tumbler arc + golden bullseye marker
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.35)';
    ctx.lineWidth = 30;
    ctx.beginPath();
    ctx.arc(cx, cy, 122, s.targetAngle - s.targetSpan, s.targetAngle + s.targetSpan);
    ctx.stroke();

    ctx.strokeStyle = '#10B981';
    ctx.lineWidth = 20;
    ctx.beginPath();
    ctx.arc(cx, cy, 122, s.targetAngle - s.targetSpan, s.targetAngle + s.targetSpan);
    ctx.stroke();

    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 20;
    ctx.beginPath();
    ctx.arc(cx, cy, 122, s.targetAngle - 0.06, s.targetAngle + 0.06);
    ctx.stroke();

    // Rotating antique clockwork gear teeth inside center
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(s.needle * -0.5);
    ctx.fillStyle = '#3B2D4E';
    for (let i = 0; i < 12; i++) {
      ctx.rotate(Math.PI / 6);
      ctx.fillRect(-5, -56, 10, 14);
    }
    ctx.restore();

    // Metallic golden needle with glowing tip
    const nx = cx + Math.cos(s.needle) * 122;
    const ny = cy + Math.sin(s.needle) * 122;
    drawEnergyBeam(ctx, cx, cy, nx, ny, '#F59E0B', '#FFFBEB', 5);
    drawGlowCircle(ctx, nx, ny, 16, 'rgba(253, 224, 71, 0.5)', 'rgba(0,0,0,0)');
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(nx, ny, 7, 0, Math.PI * 2);
    ctx.fill();

    // Center brass dial hub
    const hg = ctx.createRadialGradient(cx - 8, cy - 8, 4, cx, cy, 42);
    hg.addColorStop(0, '#4C3B63');
    hg.addColorStop(1, '#1E1629');
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.arc(cx, cy, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 3.5;
    ctx.stroke();

    ctx.fillStyle = '#FEF3C7';
    ctx.font = '900 26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(s.dir === 1 ? '↻' : '↺', cx, cy + 1);
    ctx.textBaseline = 'alphabetic';
    drawVignette(ctx, PACK_W, PACK_H, 0.3);
  },
  getHud: (s) => ({
    score: s.score,
    combo: s.combo,
    lives: s.lives,
    maxLives: s.maxLives,
    metricLabel: 'Chốt đã mở',
    metricValue: `${s.unlocked} chốt`,
  }),
};

export const PUZZLE_PACK: Pack30GameDef[] = [
  sunMirrorsGame as unknown as Pack30GameDef,
  knightCollapseGame as unknown as Pack30GameDef,
  chromaFloodGame as unknown as Pack30GameDef,
  pressurePipesGame as unknown as Pack30GameDef,
  reverseLockGame as unknown as Pack30GameDef,
];
