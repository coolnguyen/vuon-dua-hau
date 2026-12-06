export interface JuiceParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
  rot: number;
  vRot: number;
  kind: 'dot' | 'ring' | 'square' | 'spark' | 'star' | 'smoke' | 'petal';
}

export interface ScorePopup {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export const MAX_JUICE_PARTICLES = 320;
export const MAX_JUICE_POPUPS = 48;
const MAX_SHAKE_PX = 18;
const MAX_ZOOM_OFFSET = 0.048;
const MAX_FLASH_ALPHA = 0.22;
const FLASH_COOLDOWN_SEC = 0.35; // WCAG 2.3.1: strictly < 3 flashes per second

let cachedReducedMotion: boolean | null = null;
let reducedMotionListenerAttached = false;

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  if (!reducedMotionListenerAttached) {
    reducedMotionListenerAttached = true;
    try {
      const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
      cachedReducedMotion = mql.matches;
      const onChange = (e: MediaQueryListEvent) => {
        cachedReducedMotion = e.matches;
      };
      if (typeof mql.addEventListener === 'function') {
        mql.addEventListener('change', onChange);
      } else if (typeof mql.addListener === 'function') {
        mql.addListener(onChange);
      }
    } catch {
      cachedReducedMotion = false;
    }
  }
  return cachedReducedMotion ?? false;
}

function createEmptyParticle(): JuiceParticle {
  return {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    size: 0,
    color: '#FFFFFF',
    life: 0,
    maxLife: 1,
    gravity: 0,
    rot: 0,
    vRot: 0,
    kind: 'dot',
  };
}

function createEmptyPopup(): ScorePopup {
  return {
    x: 0,
    y: 0,
    vy: 0,
    text: '',
    color: '#FFE082',
    life: 0,
    maxLife: 1,
  };
}

export class JuiceSystem {
  private readonly particlePool: JuiceParticle[];
  private readonly popupPool: ScorePopup[];
  private readonly manualReducedMotion: boolean | undefined;
  private _reducedMotionOverride: boolean | undefined;
  particleCount = 0;
  popupCount = 0;

  trauma = 0;
  shakeMag = 0;
  shakeX = 0;
  shakeY = 0;
  zoomOffset = 0;
  hitstop = 0;
  flashAlpha = 0;
  flashColor = '#FFFFFF';
  private flashCooldown = 0;
  private time = 0;

  constructor(reducedMotion?: boolean) {
    this.manualReducedMotion = reducedMotion;
    this._reducedMotionOverride = reducedMotion;
    this.particlePool = Array.from({ length: MAX_JUICE_PARTICLES }, createEmptyParticle);
    this.popupPool = Array.from({ length: MAX_JUICE_POPUPS }, createEmptyPopup);
  }

  get reducedMotion(): boolean {
    if (this._reducedMotionOverride !== undefined) return this._reducedMotionOverride;
    return prefersReducedMotion();
  }

  set reducedMotion(value: boolean) {
    this._reducedMotionOverride = Boolean(value);
  }

  /** Read-only snapshot of currently active particles (for debugging/tests). */
  get particles(): readonly JuiceParticle[] {
    return this.particlePool.slice(0, this.particleCount);
  }

  /** Read-only snapshot of currently active popups (for debugging/tests). */
  get popups(): readonly ScorePopup[] {
    return this.popupPool.slice(0, this.popupCount);
  }

  reset(): void {
    this.particleCount = 0;
    this.popupCount = 0;
    this.trauma = 0;
    this.shakeMag = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.zoomOffset = 0;
    this.hitstop = 0;
    this.flashAlpha = 0;
    this.flashCooldown = 0;
    this.time = 0;
    if (this.manualReducedMotion === undefined) {
      this._reducedMotionOverride = undefined;
    }
  }

  addShake(amount: number): void {
    if (!Number.isFinite(amount) || amount <= 0) return;
    if (this.reducedMotion) {
      this.trauma = 0;
      this.shakeMag = 0;
      this.shakeX = 0;
      this.shakeY = 0;
      return;
    }
    const clampedPx = Math.min(MAX_SHAKE_PX, amount);
    const incomingTrauma = Math.sqrt(clampedPx / MAX_SHAKE_PX);
    this.trauma = Math.min(1, Math.max(this.trauma, incomingTrauma));
    this.shakeMag = this.trauma * this.trauma * MAX_SHAKE_PX;
  }

  /** Brief elastic camera punch-zoom (clamped, disabled under reducedMotion). */
  addZoom(amount: number): void {
    if (!Number.isFinite(amount) || amount <= 0) return;
    if (this.reducedMotion) {
      this.zoomOffset = 0;
      return;
    }
    this.zoomOffset = Math.min(MAX_ZOOM_OFFSET, Math.max(this.zoomOffset, amount));
  }

  addHitstop(seconds: number): void {
    if (!Number.isFinite(seconds) || seconds <= 0) return;
    const scale = this.reducedMotion ? 0.5 : 1;
    this.hitstop = Math.min(0.08, Math.max(this.hitstop, seconds * scale));
  }

  /** WCAG 2.3.1 compliant flash (<= 2.85 Hz rate limit, capped alpha, disabled under reducedMotion). */
  addFlash(color: string, alpha = 0.2): void {
    if (!Number.isFinite(alpha) || alpha <= 0) return;
    if (this.reducedMotion || this.flashCooldown > 0) return;
    this.flashColor = color;
    const clamped = Math.min(MAX_FLASH_ALPHA, alpha);
    this.flashAlpha = Math.max(this.flashAlpha, clamped);
    this.flashCooldown = FLASH_COOLDOWN_SEC;
  }

  private allocParticle(): JuiceParticle {
    if (this.particleCount < MAX_JUICE_PARTICLES) {
      return this.particlePool[this.particleCount++];
    }
    // Evict particle closest to expiration (swap-remove breaks FIFO ordering at index 0)
    let evictIdx = 0;
    let minLife = this.particlePool[0].life;
    for (let i = 1; i < MAX_JUICE_PARTICLES; i++) {
      const l = this.particlePool[i].life;
      if (l < minLife) {
        minLife = l;
        evictIdx = i;
      }
    }
    return this.particlePool[evictIdx];
  }

  burst(x: number, y: number, color: string, count = 12, speed = 150, gravity = 140): void {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(count) || count <= 0) return;
    const safeSpeed = Number.isFinite(speed) ? speed : 150;
    const safeGravity = Number.isFinite(gravity) ? gravity : 140;
    const actualCount = this.reducedMotion ? Math.max(1, Math.round(count * 0.4)) : Math.floor(count);
    for (let i = 0; i < actualCount; i++) {
      if (this.particleCount >= MAX_JUICE_PARTICLES) break;
      const a = (Math.PI * 2 * i) / actualCount + ((i * 19) % 10) * 0.04;
      const sp = safeSpeed * (0.45 + ((i * 37) % 100) / 140);
      const p = this.allocParticle();
      const life = 0.36 + (i % 4) * 0.08;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(a) * sp;
      p.vy = Math.sin(a) * sp;
      p.size = 2.5 + (i % 3) * 1.2;
      p.color = color;
      p.life = life;
      p.maxLife = life;
      p.gravity = safeGravity;
      p.rot = a;
      p.vRot = (i % 2 === 0 ? 1 : -1) * (3 + (i % 4));
      p.kind = i % 3 === 0 ? 'square' : 'dot';
    }
  }

  sparkBurst(x: number, y: number, color: string, count = 14, speed = 260, gravity = 180): void {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(count) || count <= 0) return;
    const safeSpeed = Number.isFinite(speed) ? speed : 260;
    const safeGravity = Number.isFinite(gravity) ? gravity : 180;
    const actualCount = this.reducedMotion ? Math.max(1, Math.round(count * 0.4)) : Math.floor(count);
    for (let i = 0; i < actualCount; i++) {
      if (this.particleCount >= MAX_JUICE_PARTICLES) break;
      const a = (Math.PI * 2 * i) / actualCount + ((i * 29) % 13) * 0.035;
      const sp = safeSpeed * (0.55 + ((i * 41) % 100) / 115);
      const p = this.allocParticle();
      const life = 0.24 + (i % 4) * 0.06;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(a) * sp;
      p.vy = Math.sin(a) * sp;
      p.size = 2.2 + (i % 3) * 0.9;
      p.color = color;
      p.life = life;
      p.maxLife = life;
      p.gravity = safeGravity;
      p.rot = a;
      p.vRot = 0;
      p.kind = 'spark';
    }
  }

  /** Twinkling 4-point celestial sparkle stars with additive glow. */
  starBurst(x: number, y: number, color = '#FEF08A', count = 10, speed = 175): void {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(count) || count <= 0) return;
    const safeSpeed = Number.isFinite(speed) ? speed : 175;
    const actualCount = this.reducedMotion ? Math.max(1, Math.round(count * 0.4)) : Math.floor(count);
    for (let i = 0; i < actualCount; i++) {
      if (this.particleCount >= MAX_JUICE_PARTICLES) break;
      const a = (Math.PI * 2 * i) / actualCount + ((i * 23) % 11) * 0.05;
      const sp = safeSpeed * (0.42 + ((i * 31) % 100) / 120);
      const p = this.allocParticle();
      const life = 0.42 + (i % 4) * 0.09;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(a) * sp;
      p.vy = Math.sin(a) * sp - 24;
      p.size = 4.2 + (i % 4) * 1.6;
      p.color = color;
      p.life = life;
      p.maxLife = life;
      p.gravity = 55;
      p.rot = (i * 0.7) % (Math.PI * 2);
      p.vRot = (i % 2 === 0 ? 1 : -1) * (4.2 + (i % 3) * 1.4);
      p.kind = 'star';
    }
  }

  /** Soft expanding billowing smoke or steam puffs. */
  smokePuff(x: number, y: number, color = '#CBD5E1', count = 6, speed = 52): void {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(count) || count <= 0) return;
    const safeSpeed = Number.isFinite(speed) ? speed : 52;
    const actualCount = this.reducedMotion ? Math.max(1, Math.round(count * 0.4)) : Math.floor(count);
    for (let i = 0; i < actualCount; i++) {
      if (this.particleCount >= MAX_JUICE_PARTICLES) break;
      const a = -Math.PI * 0.5 + (((i / Math.max(1, actualCount - 1)) - 0.5) * 1.9);
      const sp = safeSpeed * (0.55 + ((i * 29) % 100) / 130);
      const p = this.allocParticle();
      const life = 0.45 + (i % 3) * 0.12;
      p.x = x + (i - actualCount * 0.5) * 3;
      p.y = y;
      p.vx = Math.cos(a) * sp;
      p.vy = Math.sin(a) * sp - 18;
      p.size = 6 + (i % 3) * 2.5;
      p.color = color;
      p.life = life;
      p.maxLife = life;
      p.gravity = -32;
      p.rot = i * 1.1;
      p.vRot = (i % 2 === 0 ? 1 : -1) * 1.2;
      p.kind = 'smoke';
    }
  }

  /** Fluttering cherry/festival petals with gentle breeze drift. */
  petalBurst(x: number, y: number, color = '#FDA4AF', count = 10, speed = 115): void {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(count) || count <= 0) return;
    const safeSpeed = Number.isFinite(speed) ? speed : 115;
    const actualCount = this.reducedMotion ? Math.max(1, Math.round(count * 0.4)) : Math.floor(count);
    for (let i = 0; i < actualCount; i++) {
      if (this.particleCount >= MAX_JUICE_PARTICLES) break;
      const a = (Math.PI * 2 * i) / actualCount + ((i * 17) % 10) * 0.06;
      const sp = safeSpeed * (0.4 + ((i * 43) % 100) / 120);
      const p = this.allocParticle();
      const life = 0.65 + (i % 4) * 0.14;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(a) * sp;
      p.vy = Math.sin(a) * sp - 30;
      p.size = 3.8 + (i % 3) * 1.3;
      p.color = color;
      p.life = life;
      p.maxLife = life;
      p.gravity = 72;
      p.rot = a;
      p.vRot = (i % 2 === 0 ? 1 : -1) * (5.2 + (i % 3) * 1.8);
      p.kind = 'petal';
    }
  }

  ring(x: number, y: number, color: string, maxRadius = 42): void {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const safeMaxR = Number.isFinite(maxRadius) ? Math.max(6, maxRadius) : 42;
    const p = this.allocParticle();
    p.x = x;
    p.y = y;
    p.vx = safeMaxR;
    p.vy = 0;
    p.size = 6;
    p.color = color;
    p.life = 0.34;
    p.maxLife = 0.34;
    p.gravity = 0;
    p.rot = 0;
    p.vRot = 0;
    p.kind = 'ring';
  }

  popup(x: number, y: number, text: string, color = '#FFE082'): void {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    let pop: ScorePopup;
    if (this.popupCount < MAX_JUICE_POPUPS) {
      pop = this.popupPool[this.popupCount++];
    } else {
      let evictIdx = 0;
      let minLife = this.popupPool[0].life;
      for (let i = 1; i < MAX_JUICE_POPUPS; i++) {
        if (this.popupPool[i].life < minLife) {
          minLife = this.popupPool[i].life;
          evictIdx = i;
        }
      }
      pop = this.popupPool[evictIdx];
    }
    pop.x = x;
    pop.y = y;
    pop.vy = -48;
    pop.text = text;
    pop.color = color;
    pop.life = 0.78;
    pop.maxLife = 0.78;
  }

  /** Returns effective simulation dt (0 while in brief hitstop freeze, carrying exact remainder on expiry). */
  tick(rawDt: number): number {
    if (!Number.isFinite(rawDt) || rawDt <= 0) return 0;
    const dt = Math.min(rawDt, 0.25);
    this.time += dt;
    if (this.flashCooldown > 0) {
      this.flashCooldown = Math.max(0, this.flashCooldown - dt);
    }

    // Quadratic trauma camera shake (compute current frame offset BEFORE decaying trauma)
    if (!this.reducedMotion && this.trauma > 0.008) {
      this.shakeMag = this.trauma * this.trauma * MAX_SHAKE_PX;
      this.shakeX =
        (Math.sin(this.time * 88) * 0.68 + Math.sin(this.time * 147 + 1.3) * 0.32) *
        this.shakeMag;
      this.shakeY =
        (Math.cos(this.time * 104 + 0.7) * 0.68 + Math.cos(this.time * 163) * 0.32) *
        this.shakeMag;
      this.trauma = Math.max(0, this.trauma - dt * 2.9);
      if (this.trauma <= 0.008) {
        this.trauma = 0;
        this.shakeMag = 0;
      }
    } else {
      this.trauma = 0;
      this.shakeMag = 0;
      this.shakeX = 0;
      this.shakeY = 0;
    }

    // Smooth spring-damped camera punch zoom decay
    if (!this.reducedMotion && this.zoomOffset > 0.0005) {
      this.zoomOffset *= Math.exp(-10.5 * dt);
      if (this.zoomOffset < 0.0005) this.zoomOffset = 0;
    } else {
      this.zoomOffset = 0;
    }

    if (!this.reducedMotion && this.flashAlpha > 0.005) {
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.5);
    } else {
      this.flashAlpha = 0;
    }

    // In-place O(1) swap-remove compaction for particles (zero GC)
    const drag = Math.exp(-2.2 * dt);
    const smokeDrag = Math.exp(-3.4 * dt);
    let i = 0;
    while (i < this.particleCount) {
      const p = this.particlePool[i];
      p.life -= dt;
      if (p.life <= 0 || !Number.isFinite(p.life)) {
        this.particleCount--;
        if (i < this.particleCount) {
          const last = this.particlePool[this.particleCount];
          this.particlePool[this.particleCount] = p;
          this.particlePool[i] = last;
        }
        continue;
      }
      if (p.kind === 'ring') {
        const prog = Math.max(0, Math.min(1, 1 - p.life / Math.max(1e-4, p.maxLife)));
        p.size = 6 + Math.max(0, p.vx - 6) * (1 - (1 - prog) * (1 - prog));
      } else if (p.kind === 'smoke') {
        p.vy += p.gravity * dt;
        p.vx *= smokeDrag;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.size += dt * 14;
        p.rot += p.vRot * dt;
      } else if (p.kind === 'petal') {
        p.vy += p.gravity * dt;
        p.vx *= drag;
        p.x += (p.vx + Math.sin(this.time * 6 + p.rot) * 28) * dt;
        p.y += p.vy * dt;
        p.rot += p.vRot * dt;
      } else {
        p.vy += p.gravity * dt;
        p.vx *= drag;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vRot * dt;
      }
      i++;
    }

    // In-place swap-remove compaction for popups (zero GC)
    const popDrag = Math.exp(-3.2 * dt);
    let j = 0;
    while (j < this.popupCount) {
      const pop = this.popupPool[j];
      pop.life -= dt;
      if (pop.life <= 0 || !Number.isFinite(pop.life)) {
        this.popupCount--;
        if (j < this.popupCount) {
          const last = this.popupPool[this.popupCount];
          this.popupPool[this.popupCount] = pop;
          this.popupPool[j] = last;
        }
        continue;
      }
      pop.y += pop.vy * dt;
      pop.vy *= popDrag;
      j++;
    }

    if (this.hitstop > 0) {
      if (dt <= this.hitstop) {
        this.hitstop = Math.max(0, this.hitstop - dt);
        return 0;
      }
      const rem = dt - this.hitstop;
      this.hitstop = 0;
      return rem;
    }
    return dt;
  }

  render(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    let hasAdditive = false;

    // Pass 1: standard source-over particles
    for (let i = 0; i < this.particleCount; i++) {
      const p = this.particlePool[i];
      if (p.kind === 'spark' || p.kind === 'star') {
        hasAdditive = true;
        continue;
      }
      const alpha = Math.min(1, Math.max(0, p.life / Math.max(1e-4, p.maxLife)));
      ctx.globalAlpha = alpha;
      if (p.kind === 'ring') {
        const radius = Math.max(0.5, p.size);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1.2, 3.6 * alpha);
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
        ctx.stroke();

        ctx.globalAlpha = alpha * 0.35;
        ctx.lineWidth = Math.max(2, 7.5 * alpha);
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius * 0.96, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === 'square') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        const sz = Math.max(0.5, p.size * (0.45 + 0.55 * alpha));
        ctx.fillRect(-sz * 0.5, -sz * 0.5, sz, sz);
        ctx.restore();
      } else if (p.kind === 'smoke') {
        ctx.globalAlpha = alpha * 0.34;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.5, p.size), 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'petal') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.scale(1, 0.55 + 0.45 * Math.abs(Math.cos(p.rot * 1.5)));
        ctx.globalAlpha = Math.min(1, alpha * 1.25);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 1.15, p.size * 0.58, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.beginPath();
        ctx.ellipse(-p.size * 0.25, -p.size * 0.12, p.size * 0.45, p.size * 0.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else {
        ctx.fillStyle = p.color;
        ctx.globalAlpha = alpha * 0.32;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.5, p.size * 1.9), 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.5, p.size * (0.45 + 0.55 * alpha)), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Pass 2: batched additive ('lighter') particles (spark & star)
    if (hasAdditive) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (let i = 0; i < this.particleCount; i++) {
        const p = this.particlePool[i];
        if (p.kind !== 'spark' && p.kind !== 'star') continue;
        const alpha = Math.min(1, Math.max(0, p.life / Math.max(1e-4, p.maxLife)));
        if (p.kind === 'spark') {
          const tailScale = 0.048 * (0.4 + 0.6 * alpha);
          const tx = p.x - p.vx * tailScale;
          const ty = p.y - p.vy * tailScale;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = p.size * 1.6;
          ctx.globalAlpha = alpha * 0.85;
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();

          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = Math.max(1, p.size * 0.55);
          ctx.globalAlpha = alpha;
          ctx.beginPath();
          ctx.moveTo((tx + p.x) * 0.5, (ty + p.y) * 0.5);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
        } else {
          const sz = Math.max(0.5, p.size * (0.45 + 0.65 * Math.sin(alpha * Math.PI * 0.75)));
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.globalAlpha = alpha * 0.45;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(0, 0, sz * 1.4, 0, Math.PI * 2);
          ctx.fill();

          ctx.globalAlpha = alpha;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.moveTo(0, -sz * 1.35);
          ctx.lineTo(sz * 0.34, -sz * 0.34);
          ctx.lineTo(sz * 1.35, 0);
          ctx.lineTo(sz * 0.34, sz * 0.34);
          ctx.lineTo(0, sz * 1.35);
          ctx.lineTo(-sz * 0.34, sz * 0.34);
          ctx.lineTo(-sz * 1.35, 0);
          ctx.lineTo(-sz * 0.34, -sz * 0.34);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(0, 0, Math.max(1.2, sz * 0.28), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
      ctx.restore();
    }

    ctx.globalAlpha = 1;

    if (this.popupCount > 0) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.font = '800 14px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(10, 14, 22, 0.75)';
      for (let i = 0; i < this.popupCount; i++) {
        const pop = this.popupPool[i];
        const maxL = Math.max(1e-4, pop.maxLife);
        const prog = Math.max(0, Math.min(1, 1 - pop.life / maxL));
        const alpha = Math.min(1, Math.max(0, (pop.life / maxL) * 1.55));
        const scale =
          prog < 0.16
            ? 0.72 + (prog / 0.16) * 0.38
            : 1.1 - Math.min(0.1, (prog - 0.16) * 0.35);
        ctx.save();
        ctx.translate(pop.x, pop.y);
        ctx.scale(scale, scale);
        ctx.globalAlpha = alpha;
        ctx.strokeText(pop.text, 0, 0);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, 0, 0);
        ctx.restore();
      }
      ctx.restore();
    }

    if (this.flashAlpha > 0.005 && !this.reducedMotion) {
      ctx.fillStyle = this.flashColor;
      ctx.globalAlpha = Math.min(MAX_FLASH_ALPHA, this.flashAlpha);
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
    }
  }
}
