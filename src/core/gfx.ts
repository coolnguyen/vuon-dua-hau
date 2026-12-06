/**
 * Shared procedural 2D art primitives for handcrafted canvas rendering.
 * Keeps all 30 games visually lush, atmospheric, and 60fps-fast without external bitmaps.
 */

export function drawVignette(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  alpha = 0.42,
): void {
  const g = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.34, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(0,0,0,${alpha})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

export function drawStarfield(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  elapsed: number,
  count = 46,
  seedOffset = 1,
): void {
  for (let i = 0; i < count; i++) {
    const sx = ((i * 97 + seedOffset * 53) % w);
    const sy = ((i * 61 + seedOffset * 29) % h);
    const r = i % 5 === 0 ? 1.8 : i % 2 === 0 ? 1.2 : 0.8;
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(elapsed * (1.2 + (i % 4) * 0.5) + i * 1.7));
    ctx.fillStyle = i % 7 === 0 ? `rgba(186, 230, 253, ${tw})` : `rgba(255, 250, 235, ${tw * 0.85})`;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawPaperGrain(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  dark = false,
): void {
  ctx.strokeStyle = dark ? 'rgba(255,255,255,0.025)' : 'rgba(60, 42, 24, 0.035)';
  ctx.lineWidth = 1;
  for (let y = 14; y < h; y += 22) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
}

export function drawGlowCircle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  innerColor: string,
  outerRgba: string,
): void {
  const g = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
  g.addColorStop(0, innerColor);
  g.addColorStop(1, outerRgba);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

export function drawBeveledTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  topCol: string,
  botCol: string,
  borderCol?: string,
): void {
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, topCol);
  g.addColorStop(1, botCol);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();

  // Subtle top highlight rim
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.beginPath();
  ctx.roundRect(x + 2, y + 2, w - 4, Math.max(4, h * 0.24), Math.max(2, r - 2));
  ctx.fill();

  if (borderCol) {
    ctx.strokeStyle = borderCol;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.stroke();
  }
}

export function drawEnergyBeam(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  outerColor: string,
  coreColor: string,
  width = 6,
): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = outerColor;
  ctx.lineWidth = width * 2.1;
  ctx.globalAlpha = 0.26;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  ctx.strokeStyle = outerColor;
  ctx.lineWidth = width;
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  ctx.strokeStyle = coreColor;
  ctx.lineWidth = Math.max(1.5, width * 0.42);
  ctx.globalAlpha = 0.96;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

export function drawFlame(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  t: number,
): void {
  const sway = Math.sin(t * 14 + x * 0.1) * (size * 0.18);
  ctx.save();
  // Outer orange flame
  ctx.fillStyle = '#F97316';
  ctx.beginPath();
  ctx.moveTo(x, y + size * 0.65);
  ctx.quadraticCurveTo(x - size * 0.78, y + size * 0.1, x + sway, y - size * 0.85);
  ctx.quadraticCurveTo(x + size * 0.78, y + size * 0.1, x, y + size * 0.65);
  ctx.fill();
  // Inner gold core
  ctx.fillStyle = '#FEF08A';
  ctx.beginPath();
  ctx.moveTo(x, y + size * 0.45);
  ctx.quadraticCurveTo(x - size * 0.4, y + size * 0.08, x + sway * 0.5, y - size * 0.42);
  ctx.quadraticCurveTo(x + size * 0.4, y + size * 0.08, x, y + size * 0.45);
  ctx.fill();
  ctx.restore();
}

export function drawFacetedGem(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  mainCol: string,
  lightCol: string,
  darkCol: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(0, r * 0.85, r * 0.75, r * 0.25, 0, 0, Math.PI * 2);
  ctx.fill();
  // Base diamond
  ctx.fillStyle = mainCol;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(r * 0.85, 0);
  ctx.lineTo(0, r);
  ctx.lineTo(-r * 0.85, 0);
  ctx.closePath();
  ctx.fill();
  // Top-left bright facet
  ctx.fillStyle = lightCol;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(0, 0);
  ctx.lineTo(-r * 0.85, 0);
  ctx.closePath();
  ctx.fill();
  // Bottom-right dark facet
  ctx.fillStyle = darkCol;
  ctx.beginPath();
  ctx.moveTo(r * 0.85, 0);
  ctx.lineTo(0, r);
  ctx.lineTo(0, 0);
  ctx.closePath();
  ctx.fill();
  // Crisp highlight rim
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(r * 0.85, 0);
  ctx.lineTo(0, r);
  ctx.lineTo(-r * 0.85, 0);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

export function drawGaugeBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  ratio: number,
  fillCol: string,
  trackCol = 'rgba(255,255,255,0.14)',
): void {
  const clamped = Math.max(0, Math.min(1, ratio));
  const r = h / 2;
  ctx.fillStyle = trackCol;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
  if (clamped > 0.01) {
    ctx.fillStyle = fillCol;
    ctx.beginPath();
    ctx.roundRect(x, y, Math.max(h, w * clamped), h, r);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath();
    ctx.roundRect(x + 2, y + 1.5, Math.max(4, w * clamped - 4), Math.max(2, h * 0.32), r);
    ctx.fill();
  }
}

/**
 * Jagged deterministic electric lightning arc between two points with layered outer glow and white-hot core.
 */
export function drawLightningArc(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  outerColor: string,
  coreColor = '#FFFFFF',
  width = 3.2,
  seed = 1,
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  if (dist < 4) return;
  const segs = Math.max(4, Math.min(12, Math.floor(dist / 24)));
  const nx = -dy / dist;
  const ny = dx / dist;

  const pts: Array<[number, number]> = [[x1, y1]];
  for (let i = 1; i < segs; i++) {
    const t = i / segs;
    const wave = Math.sin(seed * 17.3 + i * 5.7) * Math.cos(seed * 9.1 + i * 3.1);
    const jitter = wave * Math.min(12, dist * 0.12);
    pts.push([x1 + dx * t + nx * jitter, y1 + dy * t + ny * jitter]);
  }
  pts.push([x2, y2]);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const trace = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();
  };

  ctx.strokeStyle = outerColor;
  ctx.lineWidth = width * 2.5;
  ctx.globalAlpha = 0.25;
  trace();

  ctx.lineWidth = width;
  ctx.globalAlpha = 0.9;
  trace();

  ctx.strokeStyle = coreColor;
  ctx.lineWidth = Math.max(1.2, width * 0.42);
  ctx.globalAlpha = 0.98;
  trace();
  ctx.restore();
}

/**
 * Gently drifting atmospheric mist ribbons that add living depth to night & forest stages.
 */
export function drawAtmosphericMist(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  elapsed: number,
  tintRgba = 'rgba(186, 230, 253, 0.055)',
  bands = 3,
): void {
  ctx.save();
  for (let i = 0; i < bands; i++) {
    const speed = 12 + i * 7;
    const bx = ((elapsed * speed + i * 190) % (w + 260)) - 130;
    const by = h * (0.22 + i * 0.27) + Math.sin(elapsed * 0.7 + i * 2) * 14;
    const grad = ctx.createRadialGradient(bx, by, 10, bx, by, 130 + i * 24);
    grad.addColorStop(0, tintRgba);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(bx, by, 150 + i * 22, 34 + i * 8, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Flickering wooden/stone temple lantern with warm radial light pool and subtle wind sway.
 */
export function drawCornerLantern(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  elapsed: number,
  phase = 0,
  color = '#F59E0B',
): void {
  const sway = Math.sin(elapsed * 1.9 + phase) * 2.2;
  const flick = 0.88 + 0.12 * Math.sin(elapsed * 13 + phase * 3);
  const lx = x + sway;
  const ly = y;

  drawGlowCircle(ctx, lx, ly, 46 * flick, 'rgba(251, 191, 36, 0.22)', 'rgba(251, 191, 36, 0)');
  ctx.save();
  // Stone cap & hanging cord
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.22)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x, y - 22);
  ctx.lineTo(lx, ly - 11);
  ctx.stroke();

  // Lantern body
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(lx - 7, ly - 9, 14, 18, 5);
  ctx.fill();

  // Glowing core window
  ctx.fillStyle = '#FEF9C3';
  ctx.globalAlpha = 0.85 * flick;
  ctx.beginPath();
  ctx.roundRect(lx - 4, ly - 6, 8, 12, 3);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Top & bottom dark timber rims
  ctx.fillStyle = '#291B12';
  ctx.fillRect(lx - 9, ly - 11, 18, 3);
  ctx.fillRect(lx - 7, ly + 8, 14, 3);
  ctx.restore();
}

/**
 * Swaying layered pine / bamboo canopy tuft for top-down valley & forest maps.
 */
export function drawPineCanopy(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  elapsed: number,
  seed = 1,
): void {
  const sx = Math.sin(elapsed * 1.6 + seed * 1.7) * 1.5;
  const sy = Math.cos(elapsed * 1.2 + seed * 2.3) * 1.0;
  ctx.save();
  // Soft ground cast shadow
  ctx.fillStyle = 'rgba(4, 10, 8, 0.45)';
  ctx.beginPath();
  ctx.ellipse(x + 4, y + 6, r * 0.94, r * 0.82, 0, 0, Math.PI * 2);
  ctx.fill();

  const drawStarTier = (cx: number, cy: number, tips: number, outerR: number, innerRatio: number, rot: number, fill: string) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    const total = tips * 2;
    for (let i = 0; i < total; i++) {
      const a = (i * Math.PI) / tips + rot;
      const jitter = 0.92 + 0.14 * Math.sin(seed * 5.3 + i * 2.1);
      const rad = (i % 2 === 0 ? outerR : outerR * innerRatio) * jitter;
      const px = cx + Math.cos(a) * rad;
      const py = cy + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  };

  // Tier 1: Outer deep spruce pine boughs (7 tips)
  drawStarTier(x + sx, y + sy, 7, r * 1.04, 0.56, seed * 0.7, '#0F2A20');
  // Tier 2: Mid jade foliage boughs (6 tips rotated)
  drawStarTier(x + sx * 1.15 - 0.8, y + sy * 1.15 - 0.8, 6, r * 0.76, 0.58, seed * 0.7 + 0.48, '#1B4B3B');
  // Tier 3: Upper moonlit evergreen crown (5 tips)
  drawStarTier(x + sx * 1.35 - 1.6, y + sy * 1.35 - 1.6, 5, r * 0.44, 0.62, seed * 0.7 + 1.0, '#2C6E56');

  // Subtle top moonlight highlight dot
  ctx.fillStyle = 'rgba(167, 243, 208, 0.28)';
  ctx.beginPath();
  ctx.arc(x + sx * 1.45 - r * 0.14, y + sy * 1.45 - r * 0.14, r * 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Shimmering water caustics light-web bands for rivers, seas, and coastal arenas.
 */
export function drawWaterCaustics(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  elapsed: number,
  tintRgba = 'rgba(125, 211, 252, 0.12)',
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.strokeStyle = tintRgba;
  ctx.lineWidth = 1.6;
  const rows = 5;
  for (let r = 0; r < rows; r++) {
    const baseY = y + (r + 0.5) * (h / rows);
    ctx.beginPath();
    for (let px = x - 12; px <= x + w + 12; px += 22) {
      const wave =
        Math.sin(px * 0.032 + elapsed * (1.8 + r * 0.25) + r * 1.7) * 7 +
        Math.cos(px * 0.018 - elapsed * 1.2 + r) * 4;
      if (px === x - 12) ctx.moveTo(px, baseY + wave);
      else ctx.lineTo(px, baseY + wave);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Counter-rotating arcane / celestial geometric seal for energy cores, portals, and boss indicators.
 */
export function drawMagicCircle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  elapsed: number,
  color = '#38BDF8',
  alpha = 0.45,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;

  // Outer dashed rotating ring
  ctx.save();
  ctx.rotate(elapsed * 0.55);
  ctx.lineWidth = 1.6;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  // 8 directional ticks
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * (r - 5), Math.sin(a) * (r - 5));
    ctx.lineTo(Math.cos(a) * (r + 4), Math.sin(a) * (r + 4));
    ctx.stroke();
  }
  ctx.restore();

  // Inner counter-rotating inscribed hexagram / square
  ctx.save();
  ctx.rotate(-elapsed * 0.8);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const px = Math.cos(a) * (r * 0.72);
    const py = Math.sin(a) * (r * 0.72);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

/**
 * Ambient rising sparks, glowing embers, or forest fireflies drifting gracefully across a scene.
 */
export function drawFloatingEmbers(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  elapsed: number,
  count = 20,
  color = '#FBBF24',
  seedOffset = 3,
): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < count; i++) {
    const speed = 18 + (i % 5) * 9;
    const baseX = ((i * 83 + seedOffset * 41) % w);
    const y = h - (((elapsed * speed + i * 57) % (h + 40)) - 20);
    const x = baseX + Math.sin(elapsed * (1.2 + (i % 3) * 0.4) + i * 2.1) * 16;
    const pulse = 0.35 + 0.65 * Math.abs(Math.sin(elapsed * 2.6 + i * 1.9));
    const r = 1.2 + (i % 3) * 0.85;
    ctx.globalAlpha = pulse * 0.55;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r * 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = pulse * 0.9;
    ctx.fillStyle = '#FFFBEB';
    ctx.beginPath();
    ctx.arc(x, y, r * 0.85, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Warm diagonal volumetric sunlight / lantern shafts breathing across interior and outdoor scenes.
 */
export function drawSunShafts(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  elapsed: number,
  colorRgba = 'rgba(254, 240, 138, 0.08)',
  count = 3,
): void {
  ctx.save();
  for (let i = 0; i < count; i++) {
    const sway = Math.sin(elapsed * 0.45 + i * 1.8) * 18;
    const startX = w * (0.14 + i * 0.28) + sway;
    const topW = 44 + i * 14;
    const botW = 92 + i * 22;
    const g = ctx.createLinearGradient(startX, 0, startX + 70, h * 0.92);
    g.addColorStop(0, colorRgba);
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(startX, 0);
    ctx.lineTo(startX + topW, 0);
    ctx.lineTo(startX + botW + 85, h);
    ctx.lineTo(startX + 40, h);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Organic rising steam / incense curl for hot tea cups, teapots, and craft kilns.
 */
export function drawSteamCurl(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  height: number,
  elapsed: number,
  phase = 0,
  alpha = 0.36,
  color = '#FFFDF7',
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  for (let strand = 0; strand < 2; strand++) {
    const offX = (strand - 0.5) * 6;
    const prog = (elapsed * 0.85 + phase + strand * 0.48) % 1;
    const riseY = y - prog * height;
    const fade = Math.sin(prog * Math.PI) * alpha;
    ctx.globalAlpha = Math.max(0, fade);
    ctx.lineWidth = 2.4 - prog * 1.1;
    ctx.beginPath();
    ctx.moveTo(x + offX, riseY + 12);
    ctx.bezierCurveTo(
      x + offX + Math.sin(elapsed * 3.2 + phase + strand) * 7,
      riseY + 4,
      x + offX - Math.sin(elapsed * 2.8 + phase + strand) * 7,
      riseY - 6,
      x + offX + Math.sin(elapsed * 2.1 + phase) * 5,
      riseY - 14,
    );
    ctx.stroke();
  }
  ctx.restore();
}


