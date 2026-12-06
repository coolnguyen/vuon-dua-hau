import {
  ARENA_LEFT,
  ARENA_RIGHT,
  ARENA_TOP,
  BOAT_Y,
  LAUNCHER_X,
  LAUNCHER_Y,
  POND_Y,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './constants';
import { prefersReducedMotion } from '../../core/juice';
import {
  type DewOrb,
  getRemainingLotusCount,
  type LanternWorld,
  type Peg,
  type PegHitEvent,
  type PegPopEvent,
  predictTrajectory,
} from './engine';

interface Particle {
  active: boolean;
  kind: 'spark' | 'petal' | 'ripple_drop' | 'leaf';
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  rot: number;
  vrot: number;
}

interface RingBurst {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
}

interface ScorePopup {
  active: boolean;
  x: number;
  y: number;
  text: string;
  subText: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

interface Firefly {
  x: number;
  y: number;
  r: number;
  phase: number;
  speedX: number;
  speedY: number;
  hue: 'gold' | 'jade';
}

const PARTICLE_POOL_SIZE = 320;
const RING_POOL_SIZE = 32;
const POPUP_POOL_SIZE = 24;

export class LanternRenderer {
  private particles: Particle[] = [];
  private particleCursor = 0;
  private rings: RingBurst[] = [];
  private ringCursor = 0;
  private popups: ScorePopup[] = [];
  private popupCursor = 0;
  private fireflies: Firefly[] = [];
  private elapsed = 0;
  private backCache: HTMLCanvasElement | null = null;
  private frameCache: HTMLCanvasElement | null = null;
  private pegSpriteCache = new Map<string, { canvas: HTMLCanvasElement; halfSize: number }>();

  constructor() {
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      this.particles.push({
        active: false,
        kind: 'spark',
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 3,
        color: '#FFD166',
        life: 0,
        maxLife: 0.5,
        rot: 0,
        vrot: 0,
      });
    }
    for (let i = 0; i < RING_POOL_SIZE; i++) {
      this.rings.push({
        active: false,
        x: 0,
        y: 0,
        radius: 10,
        maxRadius: 42,
        color: '#FFD166',
        life: 0,
        maxLife: 0.32,
      });
    }
    for (let i = 0; i < POPUP_POOL_SIZE; i++) {
      this.popups.push({
        active: false,
        x: 0,
        y: 0,
        text: '',
        subText: '',
        color: '#FFF4D4',
        life: 0,
        maxLife: 0.85,
        scale: 1,
      });
    }

    // Drifting ambient twilight fireflies
    for (let i = 0; i < 18; i++) {
      this.fireflies.push({
        x: ARENA_LEFT + 20 + Math.random() * (ARENA_RIGHT - ARENA_LEFT - 40),
        y: ARENA_TOP + 40 + Math.random() * (POND_Y - ARENA_TOP - 80),
        r: 1.4 + Math.random() * 1.8,
        phase: Math.random() * Math.PI * 2,
        speedX: (Math.random() - 0.5) * 14,
        speedY: -5 - Math.random() * 10,
        hue: i % 3 === 0 ? 'jade' : 'gold',
      });
    }
  }

  resetEffects(): void {
    for (const p of this.particles) p.active = false;
    for (const r of this.rings) r.active = false;
    for (const pop of this.popups) pop.active = false;
  }

  spawnPegHitFX(ev: PegHitEvent): void {
    const isLotus = ev.kind === 'lotus';
    const isBumper = ev.kind === 'bumper';
    const count = isLotus ? 14 : isBumper ? 12 : 7;

    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % PARTICLE_POOL_SIZE;
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = (isLotus ? 90 : isBumper ? 120 : 65) * (0.45 + Math.random() * 0.75);
      p.active = true;
      p.kind = isLotus && i % 3 === 0 ? 'petal' : isBumper && i % 3 === 0 ? 'leaf' : 'spark';
      p.x = ev.x + Math.cos(a) * 6;
      p.y = ev.y + Math.sin(a) * 6;
      p.vx = Math.cos(a) * spd;
      p.vy = Math.sin(a) * spd - 24;
      p.size = isLotus ? 3.5 + Math.random() * 2.5 : 2.6 + Math.random() * 2;
      p.color = isLotus
        ? i % 2 === 0
          ? '#FFD166'
          : '#FF9E44'
        : isBumper
          ? '#52E5A0'
          : '#8CE7D4';
      p.maxLife = 0.42 + Math.random() * 0.28;
      p.life = p.maxLife;
      p.rot = Math.random() * Math.PI * 2;
      p.vrot = (Math.random() - 0.5) * 9;
    }

    const ring = this.rings[this.ringCursor];
    this.ringCursor = (this.ringCursor + 1) % RING_POOL_SIZE;
    ring.active = true;
    ring.x = ev.x;
    ring.y = ev.y;
    ring.radius = isBumper ? 16 : 12;
    ring.maxRadius = isLotus ? 46 : isBumper ? 52 : 34;
    ring.color = isLotus ? '#FFD166' : isBumper ? '#4CE39B' : '#7DD3C8';
    ring.maxLife = isLotus ? 0.38 : 0.28;
    ring.life = ring.maxLife;

    if (ev.points > 0 && (isLotus || isBumper || ev.combo % 2 === 0)) {
      this.spawnPopup(
        ev.x,
        ev.y - 14,
        `+${ev.points}`,
        ev.combo >= 4 && isLotus ? `Chuỗi ×${ev.combo}` : '',
        isLotus ? '#FFD166' : isBumper ? '#6BF1B0' : '#D9F4EE',
        isLotus ? 1.15 : 0.94,
      );
    }
  }

  spawnPegPopFX(ev: PegPopEvent): void {
    const isLotus = ev.kind === 'lotus';
    const count = isLotus ? 16 : 8;
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % PARTICLE_POOL_SIZE;
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
      const spd = 65 + Math.random() * 95;
      p.active = true;
      p.kind = isLotus ? 'petal' : 'spark';
      p.x = ev.x;
      p.y = ev.y;
      p.vx = Math.cos(a) * spd;
      p.vy = Math.sin(a) * spd - 45;
      p.size = isLotus ? 4 + Math.random() * 2.2 : 2.6 + Math.random() * 1.8;
      p.color = isLotus ? (i % 2 === 0 ? '#FFE184' : '#F59E2D') : '#9BEFE0';
      p.maxLife = 0.5 + Math.random() * 0.28;
      p.life = p.maxLife;
      p.rot = Math.random() * Math.PI * 2;
      p.vrot = (Math.random() - 0.5) * 8;
    }

    const ring = this.rings[this.ringCursor];
    this.ringCursor = (this.ringCursor + 1) % RING_POOL_SIZE;
    ring.active = true;
    ring.x = ev.x;
    ring.y = ev.y;
    ring.radius = 8;
    ring.maxRadius = isLotus ? 42 : 28;
    ring.color = isLotus ? '#FFE184' : '#9BEFE0';
    ring.maxLife = 0.26;
    ring.life = 0.26;
  }

  spawnSplitFX(x: number, y: number): void {
    for (let i = 0; i < 18; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % PARTICLE_POOL_SIZE;
      const a = (Math.PI * 2 * i) / 18;
      const spd = 95 + Math.random() * 110;
      p.active = true;
      p.kind = 'spark';
      p.x = x;
      p.y = y;
      p.vx = Math.cos(a) * spd;
      p.vy = Math.sin(a) * spd;
      p.size = 3.2 + Math.random() * 2;
      p.color = i % 2 === 0 ? '#6BF1B0' : '#EBF8FF';
      p.maxLife = 0.45 + Math.random() * 0.2;
      p.life = p.maxLife;
      p.rot = 0;
      p.vrot = 0;
    }
    this.spawnPopup(x, y - 18, 'Chẻ Đôi!', '', '#6BF1B0', 1.15);
  }

  spawnBoatCatchFX(x: number, y: number, bonusPoints: number): void {
    for (let i = 0; i < 20; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % PARTICLE_POOL_SIZE;
      const a = -Math.PI * 0.15 - Math.random() * Math.PI * 0.7;
      const spd = 110 + Math.random() * 140;
      p.active = true;
      p.kind = i % 3 === 0 ? 'spark' : 'ripple_drop';
      p.x = x + (Math.random() - 0.5) * 32;
      p.y = y;
      p.vx = Math.cos(a) * spd;
      p.vy = Math.sin(a) * spd;
      p.size = 3 + Math.random() * 2.4;
      p.color = i % 3 === 0 ? '#FFD166' : '#8CE7D4';
      p.maxLife = 0.55 + Math.random() * 0.25;
      p.life = p.maxLife;
      p.rot = 0;
      p.vrot = 0;
    }

    this.spawnPopup(x, y - 24, '+1 Bi Miễn Phí!', `+${bonusPoints} điểm`, '#6BF1B0', 1.24);
  }

  spawnWallDust(x: number, y: number): void {
    const dir = x < WORLD_WIDTH / 2 ? 1 : -1;
    for (let i = 0; i < 5; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % PARTICLE_POOL_SIZE;
      p.active = true;
      p.kind = 'spark';
      p.x = x;
      p.y = y;
      p.vx = dir * (35 + Math.random() * 65);
      p.vy = (Math.random() - 0.5) * 70;
      p.size = 2 + Math.random() * 1.5;
      p.color = '#DDF4FF';
      p.maxLife = 0.25 + Math.random() * 0.12;
      p.life = p.maxLife;
      p.rot = 0;
      p.vrot = 0;
    }
  }

  spawnPopup(
    x: number,
    y: number,
    text: string,
    subText: string,
    color: string,
    scale = 1,
  ): void {
    const pop = this.popups[this.popupCursor];
    this.popupCursor = (this.popupCursor + 1) % POPUP_POOL_SIZE;
    pop.active = true;
    pop.x = Math.max(ARENA_LEFT + 54, Math.min(ARENA_RIGHT - 54, x));
    pop.y = Math.max(ARENA_TOP + 34, y);
    pop.text = text;
    pop.subText = subText;
    pop.color = color;
    pop.maxLife = 0.92;
    pop.life = pop.maxLife;
    pop.scale = scale;
  }

  updateEffects(dt: number): void {
    if (!Number.isFinite(dt) || dt <= 0) return;
    const safeDt = Math.min(dt, 0.05);
    this.elapsed += safeDt;
    const reduced = prefersReducedMotion();
    const drag94 = Math.pow(0.94, safeDt * 60);
    const drag97 = Math.pow(0.97, safeDt * 60);
    const drag95 = Math.pow(0.95, safeDt * 60);

    if (!reduced) {
      for (let i = 0; i < this.fireflies.length; i++) {
        const f = this.fireflies[i];
        f.x += (f.speedX + Math.sin(this.elapsed * 1.2 + f.phase) * 8) * safeDt;
        f.y += f.speedY * safeDt;
        if (f.y < ARENA_TOP + 16) {
          f.y = POND_Y - 26;
          f.x = ARENA_LEFT + 22 + Math.random() * (ARENA_RIGHT - ARENA_LEFT - 44);
        }
        if (f.x < ARENA_LEFT + 14) f.x = ARENA_RIGHT - 16;
        if (f.x > ARENA_RIGHT - 14) f.x = ARENA_LEFT + 16;
      }
    }

    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= safeDt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      if (p.kind === 'petal' || p.kind === 'leaf') {
        p.vy += 120 * safeDt;
        p.vy = Math.min(p.vy, 95);
        p.vx = p.vx * drag94 + Math.sin(this.elapsed * 7 + p.rot) * 14 * safeDt;
        p.rot += p.vrot * safeDt;
      } else if (p.kind === 'ripple_drop') {
        p.vy += 380 * safeDt;
        p.vx *= drag97;
      } else {
        p.vy += 110 * safeDt;
        p.vx *= drag95;
      }
      p.x += p.vx * safeDt;
      p.y += p.vy * safeDt;
    }

    for (let i = 0; i < RING_POOL_SIZE; i++) {
      const r = this.rings[i];
      if (!r.active) continue;
      r.life -= safeDt;
      if (r.life <= 0) r.active = false;
    }

    for (let i = 0; i < POPUP_POOL_SIZE; i++) {
      const pop = this.popups[i];
      if (!pop.active) continue;
      pop.life -= safeDt;
      if (pop.life <= 0) {
        pop.active = false;
        continue;
      }
      const prog = 1 - pop.life / pop.maxLife;
      pop.y -= 44 * (1 - prog * 0.55) * safeDt;
    }
  }

  render(
    ctx: CanvasRenderingContext2D,
    world: LanternWorld,
    options: { showAim: boolean; isDemo: boolean },
  ): void {
    this.ensureCaches();

    ctx.save();
    ctx.clearRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // Subtle trauma camera shake on lotus strikes, splits & pulses
    if (world.shakeTrauma > 0.004 && !prefersReducedMotion()) {
      const mag = world.shakeTrauma * world.shakeTrauma * 5.8;
      ctx.translate(Math.sin(this.elapsed * 68) * mag, Math.cos(this.elapsed * 54) * mag);
    }

    if (this.backCache) {
      ctx.drawImage(this.backCache, 0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    }

    // Animated drifting fireflies
    this.drawFireflies(ctx);

    // Subtle dramatic twilight spotlight on the final lotus lantern!
    if (world.dramaticSlowMo) {
      this.drawDramaticSpotlight(ctx, world);
    }

    // 1-bounce predicted ballistic aim guide
    if (options.showAim && world.shotPhase === 'aiming' && !world.isGameOver) {
      this.drawAimTrajectory(ctx, world);
    }

    // Draw all active pegs (Bamboo chimes, Golden Lotus Lanterns, Moss Bumpers)
    for (let i = 0; i < world.pegs.length; i++) {
      const peg = world.pegs[i];
      if (!peg.cleared) {
        this.drawPeg(ctx, peg);
      }
    }

    // Expanding Chime Pulse waves
    this.drawChimeWaves(ctx, world);

    // Shockwave rings
    this.drawRings(ctx);

    // Dew Orbs + luminous 16-point trails
    for (let i = 0; i < world.orbs.length; i++) {
      this.drawOrb(ctx, world.orbs[i], world.pulseAvailableThisShot);
    }

    // Pond shimmering surface + gliding Origami Paper Boat
    this.drawPondAndBoat(ctx, world);

    // Pooled sparks, lotus petals & leaves
    this.drawParticles(ctx);

    // Articulated Bamboo Dew-Orb Launcher at top center
    this.drawLauncher(ctx, world, options.isDemo);

    // Handcrafted bamboo courtyard outer frame
    if (this.frameCache) {
      ctx.drawImage(this.frameCache, 0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    }

    // Elastic score & combo popups
    this.drawPopups(ctx);

    ctx.restore();
  }

  private ensureCaches(): void {
    if (this.backCache && this.frameCache) return;
    if (typeof document === 'undefined') return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    // 1. Static Moonlit Twilight Bamboo Courtyard Backdrop
    const back = document.createElement('canvas');
    back.width = WORLD_WIDTH * dpr;
    back.height = WORLD_HEIGHT * dpr;
    const bctx = back.getContext('2d');
    if (bctx) {
      bctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Deep serene twilight indigo-pine sky gradient
      const sky = bctx.createLinearGradient(0, 0, 0, WORLD_HEIGHT);
      sky.addColorStop(0, '#0B1722');
      sky.addColorStop(0.55, '#122534');
      sky.addColorStop(0.86, '#152F3E');
      sky.addColorStop(1, '#0C1E2B');
      bctx.fillStyle = sky;
      bctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

      // Soft ambient moonlight glow in upper-right sky
      const moonX = WORLD_WIDTH - 92;
      const moonY = 92;
      const moonHalo = bctx.createRadialGradient(moonX, moonY, 12, moonX, moonY, 150);
      moonHalo.addColorStop(0, 'rgba(246, 238, 212, 0.22)');
      moonHalo.addColorStop(0.45, 'rgba(176, 214, 224, 0.08)');
      moonHalo.addColorStop(1, 'rgba(176, 214, 224, 0)');
      bctx.fillStyle = moonHalo;
      bctx.fillRect(0, 0, WORLD_WIDTH, 280);

      // Crisp crescent moon
      bctx.save();
      bctx.fillStyle = '#F7EED6';
      bctx.beginPath();
      bctx.arc(moonX, moonY, 24, 0, Math.PI * 2);
      bctx.fill();
      bctx.fillStyle = '#0E1C29';
      bctx.beginPath();
      bctx.arc(moonX + 9, moonY - 6, 21, 0, Math.PI * 2);
      bctx.fill();
      bctx.restore();

      // Subtle misty mountain ridge near horizon
      bctx.fillStyle = 'rgba(18, 42, 56, 0.55)';
      bctx.beginPath();
      bctx.moveTo(0, POND_Y);
      bctx.lineTo(0, 445);
      bctx.quadraticCurveTo(115, 392, 230, 438);
      bctx.quadraticCurveTo(355, 384, WORLD_WIDTH, 430);
      bctx.lineTo(WORLD_WIDTH, POND_Y);
      bctx.closePath();
      bctx.fill();

      // Layered bamboo stalk silhouettes flanking left and right courtyard edges
      const stalks: Array<[number, number, number, string]> = [
        [36, 11, -0.025, 'rgba(22, 54, 62, 0.42)'],
        [62, 7, 0.02, 'rgba(18, 46, 54, 0.34)'],
        [WORLD_WIDTH - 40, 12, 0.022, 'rgba(22, 54, 62, 0.42)'],
        [WORLD_WIDTH - 68, 7.5, -0.018, 'rgba(18, 46, 54, 0.34)'],
        [108, 5, 0.012, 'rgba(24, 58, 66, 0.2)'],
        [WORLD_WIDTH - 112, 5, -0.015, 'rgba(24, 58, 66, 0.2)'],
      ];
      for (const [sx, w, tilt, col] of stalks) {
        bctx.save();
        bctx.translate(sx, WORLD_HEIGHT);
        bctx.rotate(tilt);
        bctx.fillStyle = col;
        bctx.fillRect(-w / 2, -WORLD_HEIGHT, w, WORLD_HEIGHT);
        // Bamboo node joints
        bctx.fillStyle = 'rgba(110, 178, 165, 0.14)';
        for (let ny = -90; ny > -WORLD_HEIGHT; ny -= 84) {
          bctx.fillRect(-w * 0.65, ny, w * 1.3, 2.2);
          // Delicate bamboo leaves sprouting from node
          const side = ny % 168 === 0 ? 1 : -1;
          bctx.save();
          bctx.translate(side * (w * 0.4), ny);
          bctx.rotate(side * 0.48);
          bctx.fillStyle = col;
          bctx.beginPath();
          bctx.ellipse(side * 16, 0, 16, 3.2, 0, 0, Math.PI * 2);
          bctx.fill();
          bctx.restore();
        }
        bctx.restore();
      }

      // Tranquil lotus pond water base
      const pondGrad = bctx.createLinearGradient(0, POND_Y - 12, 0, WORLD_HEIGHT);
      pondGrad.addColorStop(0, 'rgba(24, 64, 78, 0.65)');
      pondGrad.addColorStop(0.4, 'rgba(15, 42, 56, 0.92)');
      pondGrad.addColorStop(1, '#091822');
      bctx.fillStyle = pondGrad;
      bctx.fillRect(ARENA_LEFT, POND_Y - 10, ARENA_RIGHT - ARENA_LEFT, WORLD_HEIGHT - POND_Y + 10);
    }
    this.backCache = back;

    // 2. Static Lacquered Bamboo & Brass Frame
    const frame = document.createElement('canvas');
    frame.width = WORLD_WIDTH * dpr;
    frame.height = WORLD_HEIGHT * dpr;
    const fctx = frame.getContext('2d');
    if (fctx) {
      fctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Left bamboo rail
      const railL = fctx.createLinearGradient(0, 0, ARENA_LEFT, 0);
      railL.addColorStop(0, '#16282A');
      railL.addColorStop(0.45, '#2E5451');
      railL.addColorStop(0.8, '#234240');
      railL.addColorStop(1, '#122224');
      fctx.fillStyle = railL;
      fctx.fillRect(0, 0, ARENA_LEFT, WORLD_HEIGHT);

      // Right bamboo rail
      const railR = fctx.createLinearGradient(ARENA_RIGHT, 0, WORLD_WIDTH, 0);
      railR.addColorStop(0, '#122224');
      railR.addColorStop(0.25, '#234240');
      railR.addColorStop(0.6, '#2E5451');
      railR.addColorStop(1, '#16282A');
      fctx.fillStyle = railR;
      fctx.fillRect(ARENA_RIGHT, 0, WORLD_WIDTH - ARENA_RIGHT, WORLD_HEIGHT);

      // Top beam
      const topGrad = fctx.createLinearGradient(0, 0, 0, ARENA_TOP);
      topGrad.addColorStop(0, '#2B4D4B');
      topGrad.addColorStop(1, '#142628');
      fctx.fillStyle = topGrad;
      fctx.fillRect(0, 0, WORLD_WIDTH, ARENA_TOP);

      // Horizontal bamboo joints along side rails
      fctx.fillStyle = 'rgba(220, 186, 118, 0.25)';
      for (let y = 78; y < WORLD_HEIGHT - 30; y += 92) {
        fctx.fillRect(2, y, ARENA_LEFT - 4, 2);
        fctx.fillRect(ARENA_RIGHT + 2, y, WORLD_WIDTH - ARENA_RIGHT - 4, 2);
      }

      // Crisp inner bronze-jade border line
      fctx.strokeStyle = 'rgba(130, 190, 178, 0.28)';
      fctx.lineWidth = 1.4;
      fctx.strokeRect(ARENA_LEFT, ARENA_TOP, ARENA_RIGHT - ARENA_LEFT, WORLD_HEIGHT - ARENA_TOP - 2);

      // Warm brass corner pins
      for (const [cx, cy] of [
        [9, 9],
        [WORLD_WIDTH - 9, 9],
        [9, WORLD_HEIGHT - 9],
        [WORLD_WIDTH - 9, WORLD_HEIGHT - 9],
      ]) {
        fctx.fillStyle = '#E5B25D';
        fctx.strokeStyle = '#573D18';
        fctx.lineWidth = 1;
        fctx.beginPath();
        fctx.arc(cx, cy, 3.2, 0, Math.PI * 2);
        fctx.fill();
        fctx.stroke();
      }
    }
    this.frameCache = frame;
  }

  private drawFireflies(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < this.fireflies.length; i++) {
      const f = this.fireflies[i];
      const glow = 0.28 + 0.55 * (0.5 + 0.5 * Math.sin(this.elapsed * 2.8 + f.phase));
      ctx.fillStyle =
        f.hue === 'gold'
          ? `rgba(255, 214, 118, ${glow})`
          : `rgba(110, 232, 186, ${glow * 0.85})`;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawDramaticSpotlight(ctx: CanvasRenderingContext2D, world: LanternWorld): void {
    const finalLotus = world.pegs.find((p) => p.kind === 'lotus' && !p.cleared && !p.lit);
    if (!finalLotus) return;
    ctx.save();
    const grad = ctx.createRadialGradient(
      finalLotus.x,
      finalLotus.y,
      18,
      finalLotus.x,
      finalLotus.y,
      110,
    );
    grad.addColorStop(0, 'rgba(255, 214, 102, 0.24)');
    grad.addColorStop(0.6, 'rgba(245, 166, 35, 0.08)');
    grad.addColorStop(1, 'rgba(10, 20, 30, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(finalLotus.x, finalLotus.y, 110, 0, Math.PI * 2);
    ctx.fill();

    // Pulsing golden target ring
    const pulse = 1 + Math.sin(this.elapsed * 14) * 0.1;
    ctx.strokeStyle = 'rgba(255, 224, 132, 0.85)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.arc(finalLotus.x, finalLotus.y, (finalLotus.radius + 10) * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private drawAimTrajectory(ctx: CanvasRenderingContext2D, world: LanternWorld): void {
    const preview = predictTrajectory(world);
    const isSplit = world.splitSelected && world.splitCharges > 0;
    const dotColor = isSplit ? '107, 241, 176' : '235, 248, 255';

    ctx.save();
    for (let i = 1; i < preview.points.length; i++) {
      const pt = preview.points[i];
      const t = i / preview.points.length;
      const alpha = Math.max(0.12, (1 - t) * 0.78);
      const r = Math.max(1.5, 3.3 * (1 - t * 0.55));
      ctx.fillStyle = `rgba(${dotColor}, ${alpha})`;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    if (preview.hitPoint) {
      const hp = preview.hitPoint;
      ctx.strokeStyle =
        preview.hitKind === 'lotus'
          ? 'rgba(255, 209, 102, 0.82)'
          : preview.hitKind === 'bumper'
            ? 'rgba(107, 241, 176, 0.82)'
            : `rgba(${dotColor}, 0.6)`;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(hp.x, hp.y, 8.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private getPegSprite(
    kind: Peg['kind'],
    lit: boolean,
    r: number,
  ): { canvas: HTMLCanvasElement; halfSize: number } | null {
    if (typeof document === 'undefined') return null;
    const key = `${kind}:${lit ? 1 : 0}:${Math.round(r * 2)}`;
    const cached = this.pegSpriteCache.get(key);
    if (cached) return cached;

    const scale = 2;
    const halfSize = Math.ceil(r * 2.3 + 4);
    const dim = halfSize * 2;
    const canvas = document.createElement('canvas');
    canvas.width = dim * scale;
    canvas.height = dim * scale;
    const sctx = canvas.getContext('2d');
    if (!sctx) return null;

    sctx.scale(scale, scale);
    sctx.translate(halfSize, halfSize);

    if (kind === 'lotus') {
      if (lit) {
        const haloR = r * 2.15;
        const halo = sctx.createRadialGradient(0, 0, r * 0.25, 0, 0, haloR);
        halo.addColorStop(0, 'rgba(255, 224, 128, 0.65)');
        halo.addColorStop(1, 'rgba(245, 170, 51, 0)');
        sctx.fillStyle = halo;
        sctx.beginPath();
        sctx.arc(0, 0, haloR, 0, Math.PI * 2);
        sctx.fill();
      }

      const coreGrad = sctx.createRadialGradient(-r * 0.28, -r * 0.28, r * 0.1, 0, 0, r);
      if (lit) {
        coreGrad.addColorStop(0, '#FFFDF0');
        coreGrad.addColorStop(0.55, '#FFD166');
        coreGrad.addColorStop(1, '#E68A18');
      } else {
        coreGrad.addColorStop(0, '#FFE4A3');
        coreGrad.addColorStop(0.55, '#F09D2B');
        coreGrad.addColorStop(1, '#A65412');
      }
      sctx.fillStyle = coreGrad;
      sctx.beginPath();
      sctx.arc(0, 0, r * 0.88, 0, Math.PI * 2);
      sctx.fill();

      sctx.strokeStyle = lit ? '#FFF7D6' : '#6E350A';
      sctx.lineWidth = lit ? 2.1 : 1.7;
      sctx.stroke();

      sctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      sctx.beginPath();
      sctx.ellipse(-r * 0.28, -r * 0.32, r * 0.24, r * 0.13, -0.5, 0, Math.PI * 2);
      sctx.fill();
    } else if (kind === 'bumper') {
      const glow = sctx.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 1.65);
      glow.addColorStop(0, 'rgba(56, 201, 138, 0.24)');
      glow.addColorStop(1, 'rgba(56, 201, 138, 0)');
      sctx.fillStyle = glow;
      sctx.beginPath();
      sctx.arc(0, 0, r * 1.65, 0, Math.PI * 2);
      sctx.fill();

      const grad = sctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
      grad.addColorStop(0, '#85F2BD');
      grad.addColorStop(0.55, '#2DB47A');
      grad.addColorStop(1, '#146244');
      sctx.fillStyle = grad;
      sctx.beginPath();
      sctx.arc(0, 0, r, 0, Math.PI * 2);
      sctx.fill();

      sctx.strokeStyle = '#D1FDE6';
      sctx.lineWidth = 2.2;
      sctx.stroke();

      sctx.strokeStyle = 'rgba(220, 255, 238, 0.55)';
      sctx.lineWidth = 1.4;
      sctx.beginPath();
      sctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
      sctx.stroke();

      sctx.fillStyle = 'rgba(244, 255, 248, 0.72)';
      for (const [sx, sy] of [
        [-0.25, -0.22],
        [0.26, -0.14],
        [0, 0.28],
      ]) {
        sctx.beginPath();
        sctx.arc(sx * r, sy * r, 2.2, 0, Math.PI * 2);
        sctx.fill();
      }
    } else {
      if (lit) {
        const halo = sctx.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 1.8);
        halo.addColorStop(0, 'rgba(148, 245, 228, 0.5)');
        halo.addColorStop(1, 'rgba(148, 245, 228, 0)');
        sctx.fillStyle = halo;
        sctx.beginPath();
        sctx.arc(0, 0, r * 1.8, 0, Math.PI * 2);
        sctx.fill();
      }

      const grad = sctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
      if (lit) {
        grad.addColorStop(0, '#F0FFFD');
        grad.addColorStop(0.55, '#6DE0CE');
        grad.addColorStop(1, '#268E84');
      } else {
        grad.addColorStop(0, '#72B8A9');
        grad.addColorStop(0.6, '#3C7E76');
        grad.addColorStop(1, '#1F4B4B');
      }
      sctx.fillStyle = grad;
      sctx.beginPath();
      sctx.arc(0, 0, r, 0, Math.PI * 2);
      sctx.fill();

      sctx.strokeStyle = lit ? '#E5FFFA' : '#163536';
      sctx.lineWidth = lit ? 1.9 : 1.5;
      sctx.stroke();

      sctx.strokeStyle = lit ? 'rgba(255, 255, 255, 0.6)' : 'rgba(195, 238, 228, 0.3)';
      sctx.lineWidth = 1.2;
      sctx.beginPath();
      sctx.arc(0, 0, r * 0.54, 0, Math.PI * 2);
      sctx.stroke();
    }

    const entry = { canvas, halfSize };
    this.pegSpriteCache.set(key, entry);
    return entry;
  }

  private drawPeg(ctx: CanvasRenderingContext2D, peg: Peg): void {
    const s = Math.max(-0.26, Math.min(0.26, peg.squash));
    const scaleAlong = Math.max(0.76, 1 - s);
    const scalePerp = 1 / scaleAlong;
    const r = peg.radius;
    const sprite = this.getPegSprite(peg.kind, peg.lit, r);

    ctx.save();
    ctx.translate(peg.x, peg.y);
    ctx.rotate(peg.squashAngle);
    ctx.scale(scaleAlong, scalePerp);
    ctx.rotate(-peg.squashAngle);

    if (peg.kind === 'lotus') {
      // Unlit lotus gentle ambient glow pulse (simple alpha circle; core & lit halo are pre-baked)
      if (!peg.lit) {
        const glowPulse = 0.5 + 0.5 * Math.sin(this.elapsed * 3.4 + peg.id);
        ctx.fillStyle = `rgba(245, 170, 51, ${0.14 + glowPulse * 0.08})`;
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.48, 0, Math.PI * 2);
        ctx.fill();
      }

      // Blooming lotus petals around the lantern body
      const petalSpread = 0.55 + peg.bloomProgress * 0.48;
      const petalCount = 6;
      const baseAngle = this.elapsed * (peg.lit ? 0.45 : 0.12);
      ctx.fillStyle = peg.lit ? '#FFE184' : 'rgba(246, 176, 68, 0.72)';
      for (let i = 0; i < petalCount; i++) {
        const pa = (Math.PI * 2 * i) / petalCount + baseAngle;
        ctx.beginPath();
        ctx.ellipse(
          Math.cos(pa) * r * 0.62 * petalSpread,
          Math.sin(pa) * r * 0.62 * petalSpread,
          r * 0.46,
          r * 0.24,
          pa,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }

      if (sprite) {
        const size = sprite.halfSize * 2;
        ctx.drawImage(sprite.canvas, -sprite.halfSize, -sprite.halfSize, size, size);
      }
    } else if (peg.kind === 'bumper') {
      if (peg.flashTimer > 0) {
        ctx.fillStyle = 'rgba(130, 255, 198, 0.34)';
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.55, 0, Math.PI * 2);
        ctx.fill();
      }
      if (sprite) {
        const size = sprite.halfSize * 2;
        ctx.drawImage(sprite.canvas, -sprite.halfSize, -sprite.halfSize, size, size);
      }
    } else if (sprite) {
      const size = sprite.halfSize * 2;
      ctx.drawImage(sprite.canvas, -sprite.halfSize, -sprite.halfSize, size, size);
    }

    // Crisp hit flash
    if (peg.flashTimer > 0) {
      ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.75, peg.flashTimer * 5.2)})`;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawOrb(ctx: CanvasRenderingContext2D, orb: DewOrb, pulseReady: boolean): void {
    const isSplit = orb.isSplitArmed;
    const trailRgb = isSplit ? '94, 240, 174' : '226, 248, 255';

    // Luminous 16-point tapered moonlight ribbon trail
    if (orb.trail.length > 1) {
      for (let i = orb.trail.length - 1; i >= 1; i--) {
        const pt = orb.trail[i];
        const ratio = 1 - i / orb.trail.length;
        ctx.fillStyle = `rgba(${trailRgb}, ${ratio * 0.42})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, orb.radius * (0.25 + ratio * 0.62), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Subtle pulsing harmonic ready halo when player can press Space mid-flight
    if (pulseReady) {
      const pulse = 1 + Math.sin(this.elapsed * 10) * 0.14;
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 214, 102, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(orb.x, orb.y, (orb.radius + 5.5) * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const s = Math.max(-0.24, Math.min(0.24, orb.squash));
    const scaleAlong = Math.max(0.78, 1 - s);
    const scalePerp = 1 / scaleAlong;

    ctx.save();
    ctx.translate(orb.x, orb.y);
    ctx.rotate(orb.squashAngle);
    ctx.scale(scaleAlong, scalePerp);
    ctx.rotate(-orb.squashAngle);

    // Soft glowing orb halo
    const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, orb.radius * 2.1);
    halo.addColorStop(0, isSplit ? 'rgba(110, 245, 184, 0.55)' : 'rgba(220, 246, 255, 0.52)');
    halo.addColorStop(1, 'rgba(220, 246, 255, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, orb.radius * 2.1, 0, Math.PI * 2);
    ctx.fill();

    // Crystalline moon-dew orb body
    const grad = ctx.createRadialGradient(-2.5, -2.5, 1, 0, 0, orb.radius);
    if (isSplit) {
      grad.addColorStop(0, '#FFFFFF');
      grad.addColorStop(0.5, '#72F5B8');
      grad.addColorStop(1, '#1E9E68');
    } else {
      grad.addColorStop(0, '#FFFFFF');
      grad.addColorStop(0.55, '#CFEFFF');
      grad.addColorStop(1, '#6BB6D9');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, orb.radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = isSplit ? '#D6FFE9' : '#FFFFFF';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.restore();
  }

  private drawChimeWaves(ctx: CanvasRenderingContext2D, world: LanternWorld): void {
    for (let i = 0; i < world.waves.length; i++) {
      const w = world.waves[i];
      const alpha = Math.max(0, w.life / w.maxLife);
      ctx.save();
      ctx.strokeStyle = `rgba(255, 218, 114, ${alpha * 0.9})`;
      ctx.lineWidth = 3.2 * alpha + 1;
      ctx.beginPath();
      ctx.arc(w.x, w.y, w.radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 250, 224, ${alpha * 0.55})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(w.x, w.y, w.radius * 0.72, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawPondAndBoat(ctx: CanvasRenderingContext2D, world: LanternWorld): void {
    const boat = world.boat;
    const bobY = Math.sin(boat.bobPhase) * 2.2;
    const catchLift = boat.catchAnimTimer > 0 ? Math.sin((boat.catchAnimTimer / 0.55) * Math.PI) * 5.5 : 0;
    const bx = boat.x;
    const by = BOAT_Y + bobY + catchLift * 0.4;
    const halfW = boat.width / 2;

    // Gentle animated moonlight water ripples
    ctx.save();
    ctx.strokeStyle = 'rgba(148, 216, 224, 0.2)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 4; i++) {
      const ry = POND_Y + i * 5;
      const shift = Math.sin(this.elapsed * 1.8 + i * 1.4) * 16;
      ctx.beginPath();
      ctx.moveTo(ARENA_LEFT + 32 + shift, ry);
      ctx.lineTo(ARENA_LEFT + 115 + shift, ry);
      ctx.moveTo(ARENA_RIGHT - 135 - shift, ry);
      ctx.lineTo(ARENA_RIGHT - 36 - shift, ry);
      ctx.stroke();
    }

    // Water wake ring directly under Paper Boat
    ctx.strokeStyle =
      boat.catchAnimTimer > 0
        ? 'rgba(107, 241, 176, 0.65)'
        : 'rgba(182, 232, 238, 0.34)';
    ctx.lineWidth = boat.catchAnimTimer > 0 ? 2.2 : 1.4;
    ctx.beginPath();
    ctx.ellipse(bx, POND_Y + 4, halfW * 1.06, 4.5, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Hand-folded Origami Paper Boat (Thuyền Giấy)
    ctx.translate(bx, by);
    ctx.rotate(Math.cos(boat.bobPhase) * 0.035);

    // Center origami sail peak
    ctx.fillStyle = '#EFE6D2';
    ctx.strokeStyle = '#73654E';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-16, -2);
    ctx.lineTo(0, -18);
    ctx.lineTo(16, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Folded parchment hull
    const hullGrad = ctx.createLinearGradient(0, -4, 0, 12);
    hullGrad.addColorStop(0, '#FDF8EC');
    hullGrad.addColorStop(1, '#D7C8AA');
    ctx.fillStyle = hullGrad;
    ctx.beginPath();
    ctx.moveTo(-halfW, -3);
    ctx.lineTo(halfW, -3);
    ctx.lineTo(halfW - 14, 11);
    ctx.lineTo(-halfW + 14, 11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle interior rim shadow showing catch opening
    ctx.strokeStyle = boat.catchAnimTimer > 0 ? '#38C98A' : '#E5AA3E';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-halfW + 6, -3);
    ctx.lineTo(halfW - 6, -3);
    ctx.stroke();

    // Tiny warm glow lantern perched on sail tip
    ctx.fillStyle = '#FFD166';
    ctx.beginPath();
    ctx.arc(0, -18, 3.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawLauncher(ctx: CanvasRenderingContext2D, world: LanternWorld, isDemo: boolean): void {
    const angle = world.aimAngle;
    const recoil = Math.sin(world.launcherRecoil * Math.PI) * 6.5;
    const isSplit = !isDemo && world.splitSelected && world.splitCharges > 0;
    const remainingLotus = getRemainingLotusCount(world);

    ctx.save();
    ctx.translate(LAUNCHER_X, LAUNCHER_Y);

    // Mounting brass arch bracket attached to top bamboo beam
    ctx.fillStyle = '#244042';
    ctx.strokeStyle = '#D4A553';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, -24, 24, 0, Math.PI);
    ctx.fill();
    ctx.stroke();

    // Rotating lantern barrel
    ctx.save();
    ctx.rotate(angle);
    ctx.translate(-recoil, 0);

    // Bamboo-and-brass emitter sleeve
    const barrelGrad = ctx.createLinearGradient(0, -10, 0, 10);
    barrelGrad.addColorStop(0, '#447A74');
    barrelGrad.addColorStop(0.5, '#2A5250');
    barrelGrad.addColorStop(1, '#193535');
    ctx.fillStyle = barrelGrad;
    ctx.strokeStyle = '#DFB15E';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-4, -9.5, 29, 19, [4, 7, 7, 4]);
    ctx.fill();
    ctx.stroke();

    // Glowing brass nozzle ring
    ctx.fillStyle = isSplit ? '#5CF0AC' : '#FFD166';
    ctx.fillRect(20, -6.5, 3.5, 13);
    ctx.restore();

    // Central lantern hub housing showing loaded Dew Orb
    const hubGrad = ctx.createRadialGradient(-4, -4, 2, 0, 0, 16);
    hubGrad.addColorStop(0, '#3C6E69');
    hubGrad.addColorStop(1, '#183335');
    ctx.fillStyle = hubGrad;
    ctx.strokeStyle = remainingLotus === 1 ? '#FFD166' : '#C99E52';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 15.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Loaded orb gem visible inside hub when ready to fire
    if (world.shotPhase === 'aiming' && (world.orbsLeft > 0 || isDemo)) {
      const gemGrad = ctx.createRadialGradient(-2, -2, 1, 0, 0, 8.5);
      if (isSplit) {
        gemGrad.addColorStop(0, '#FFFFFF');
        gemGrad.addColorStop(0.55, '#6AF2B4');
        gemGrad.addColorStop(1, '#1C9963');
      } else {
        gemGrad.addColorStop(0, '#FFFFFF');
        gemGrad.addColorStop(0.55, '#D2F2FF');
        gemGrad.addColorStop(1, '#68B4DA');
      }
      ctx.fillStyle = gemGrad;
      ctx.beginPath();
      ctx.arc(0, 0, 7.6, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawRings(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < RING_POOL_SIZE; i++) {
      const r = this.rings[i];
      if (!r.active) continue;
      const t = 1 - r.life / r.maxLife;
      const easeOut = 1 - (1 - t) * (1 - t);
      const curr = r.radius + (r.maxRadius - r.radius) * easeOut;
      ctx.save();
      ctx.globalAlpha = Math.max(0, (1 - t) * 0.85);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = Math.max(1.2, 3.8 * (1 - t));
      ctx.beginPath();
      ctx.arc(r.x, r.y, curr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;

      if (p.kind === 'petal' || p.kind === 'leaf') {
        const sz = p.size * (0.55 + 0.45 * alpha);
        const flip = 0.35 + 0.65 * Math.abs(Math.cos(p.rot * 1.4));
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.scale(1, flip);
        ctx.beginPath();
        ctx.moveTo(-sz * 1.25, 0);
        ctx.quadraticCurveTo(0, -sz * 0.85, sz * 1.25, 0);
        ctx.quadraticCurveTo(0, sz * 0.85, -sz * 1.25, 0);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.4 + 0.6 * alpha), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawPopups(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < POPUP_POOL_SIZE; i++) {
      const pop = this.popups[i];
      if (!pop.active) continue;
      const prog = 1 - pop.life / pop.maxLife;
      const alpha = Math.min(1, (pop.life / pop.maxLife) * 1.55);

      let animScale = 1;
      if (prog < 0.24) {
        const t = prog / 0.24;
        const c1 = 2.1;
        const c3 = c1 + 1;
        animScale = 0.45 + 0.55 * (1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2));
      }

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(pop.x, pop.y);
      ctx.scale(animScale, animScale);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const mainSize = Math.round(17 * pop.scale);
      ctx.font = `800 ${mainSize}px "Bricolage Grotesque", sans-serif`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(11, 23, 34, 0.92)';
      ctx.strokeText(pop.text, 0, 0);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, 0, 0);

      if (pop.subText) {
        ctx.font = `700 11.5px "Plus Jakarta Sans", sans-serif`;
        ctx.lineWidth = 3.2;
        ctx.strokeStyle = 'rgba(11, 23, 34, 0.92)';
        ctx.strokeText(pop.subText, 0, -16);
        ctx.fillStyle = '#FFE49E';
        ctx.fillText(pop.subText, 0, -16);
      }
      ctx.restore();
    }
  }
}
