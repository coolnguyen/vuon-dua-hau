import {
  BOX_BOTTOM,
  BOX_LEFT,
  BOX_RIGHT,
  BOX_TOP,
  DANGER_LIMIT_SECONDS,
  DANGER_LINE_Y,
  DROP_Y,
  FLOOR_THICKNESS,
  FRUITS,
  WALL_THICKNESS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './constants';
import { prefersReducedMotion } from '../../core/juice';
import {
  type FruitBody,
  type MergeEvent,
  type MergingPair,
  predictDropCenterY,
  type SuikaWorld,
} from './physics';

interface Particle {
  active: boolean;
  kind: 'drop' | 'sparkle' | 'dust' | 'leaf';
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

interface ShockRing {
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

interface AmbientMote {
  x: number;
  y: number;
  r: number;
  speedY: number;
  driftPhase: number;
  alpha: number;
}

interface FruitExpression {
  isBlinking: boolean;
  inDanger: boolean;
  isJoyful: boolean;
  isFallingFast: boolean;
  isWincing: boolean;
  flashTimer: number;
  gazeX: number;
  gazeY: number;
}

const PARTICLE_POOL_SIZE = 320;
const RING_POOL_SIZE = 24;
const POPUP_POOL_SIZE = 24;
const LEAF_COLORS = ['#43A047', '#66BB6A', '#2E7D32', '#81C784'];

export class SuikaRenderer {
  private particles: Particle[] = [];
  private particleCursor = 0;
  private rings: ShockRing[] = [];
  private ringCursor = 0;
  private popups: ScorePopup[] = [];
  private popupCursor = 0;
  private motes: AmbientMote[] = [];
  private elapsed = 0;
  private backCache: HTMLCanvasElement | null = null;
  private frameCache: HTMLCanvasElement | null = null;

  constructor() {
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      this.particles.push({
        active: false,
        kind: 'drop',
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 3,
        color: '#ffffff',
        life: 0,
        maxLife: 0.4,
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
        maxRadius: 40,
        color: '#ffffff',
        life: 0,
        maxLife: 0.3,
      });
    }
    for (let i = 0; i < POPUP_POOL_SIZE; i++) {
      this.popups.push({
        active: false,
        x: 0,
        y: 0,
        text: '',
        subText: '',
        color: '#2c1e14',
        life: 0,
        maxLife: 0.85,
        scale: 1,
      });
    }
    for (let i = 0; i < 14; i++) {
      this.motes.push({
        x: BOX_LEFT + 18 + Math.random() * (BOX_RIGHT - BOX_LEFT - 36),
        y: BOX_TOP + 20 + Math.random() * (BOX_BOTTOM - BOX_TOP - 40),
        r: 1.4 + Math.random() * 2.1,
        speedY: 4 + Math.random() * 8,
        driftPhase: Math.random() * Math.PI * 2,
        alpha: 0.14 + Math.random() * 0.2,
      });
    }
  }

  resetEffects(): void {
    for (const p of this.particles) p.active = false;
    for (const r of this.rings) r.active = false;
    for (const pop of this.popups) pop.active = false;
  }

  spawnDropPuff(x: number, y: number, tier: number): void {
    const spec = FRUITS[tier];
    for (let i = 0; i < 7; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % PARTICLE_POOL_SIZE;
      const angle = (Math.PI * 2 * i) / 7 + (Math.random() - 0.5) * 0.38;
      p.active = true;
      p.kind = 'dust';
      p.x = x + Math.cos(angle) * (spec.radius * 0.45);
      p.y = y + Math.sin(angle) * (spec.radius * 0.22);
      p.vx = Math.cos(angle) * (36 + Math.random() * 38);
      p.vy = Math.sin(angle) * 18 - 26;
      p.size = 2.4 + Math.random() * 2;
      p.color = '#E8D5B7';
      p.maxLife = 0.26 + Math.random() * 0.12;
      p.life = p.maxLife;
      p.rot = 0;
      p.vrot = 0;
    }
  }

  spawnShakeFX(): void {
    for (let i = 0; i < 20; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % PARTICLE_POOL_SIZE;
      const fromLeft = i % 2 === 0;
      p.active = true;
      p.kind = i % 5 === 0 ? 'leaf' : 'dust';
      p.x = fromLeft ? BOX_LEFT + 6 : BOX_RIGHT - 6;
      p.y = BOX_TOP + 60 + Math.random() * (BOX_BOTTOM - BOX_TOP - 80);
      p.vx = (fromLeft ? 1 : -1) * (48 + Math.random() * 78);
      p.vy = -35 - Math.random() * 65;
      p.size = p.kind === 'leaf' ? 4.2 + Math.random() * 2 : 2.5 + Math.random() * 2.5;
      p.color = p.kind === 'leaf' ? LEAF_COLORS[i % LEAF_COLORS.length] : '#DFC49A';
      p.maxLife = p.kind === 'leaf' ? 0.72 + Math.random() * 0.25 : 0.35 + Math.random() * 0.2;
      p.life = p.maxLife;
      p.rot = Math.random() * Math.PI * 2;
      p.vrot = (Math.random() - 0.5) * 9;
    }
  }

  spawnMergeFX(event: MergeEvent): void {
    const spec = FRUITS[event.newTier];
    const dropCount = event.isDoubleWatermelon ? 40 : Math.min(30, 12 + event.newTier * 2);
    const speedBase = event.isDoubleWatermelon ? 300 : 140 + event.newTier * 15;

    for (let i = 0; i < dropCount; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % PARTICLE_POOL_SIZE;
      const angle = (Math.PI * 2 * i) / dropCount + (Math.random() - 0.5) * 0.32;
      const spd = speedBase * (0.45 + Math.random() * 0.82);
      p.active = true;
      p.kind = i % 4 === 0 ? 'sparkle' : 'drop';
      p.x = event.x + Math.cos(angle) * (spec.radius * 0.25);
      p.y = event.y + Math.sin(angle) * (spec.radius * 0.25);
      p.vx = Math.cos(angle) * spd;
      p.vy = Math.sin(angle) * spd - 56;
      p.size = 3.2 + Math.random() * (event.isDoubleWatermelon ? 5.5 : 4.0);
      p.color = i % 4 === 0 ? '#FFF6D6' : i % 3 === 0 ? spec.fillLight : spec.juiceColor;
      p.maxLife = 0.42 + Math.random() * 0.3;
      p.life = p.maxLife;
      p.rot = Math.random() * Math.PI * 2;
      p.vrot = (Math.random() - 0.5) * 8;
    }

    if (event.newTier >= 3 || event.isDoubleWatermelon) {
      const leafCount = event.isDoubleWatermelon ? 12 : Math.min(8, 3 + Math.floor(event.newTier * 0.6));
      for (let i = 0; i < leafCount; i++) {
        const p = this.particles[this.particleCursor];
        this.particleCursor = (this.particleCursor + 1) % PARTICLE_POOL_SIZE;
        const angle = -Math.PI * 0.88 + (Math.PI * 0.76 * i) / Math.max(1, leafCount - 1) + (Math.random() - 0.5) * 0.25;
        const spd = 95 + Math.random() * 115;
        p.active = true;
        p.kind = 'leaf';
        p.x = event.x + Math.cos(angle) * (spec.radius * 0.35);
        p.y = event.y + Math.sin(angle) * (spec.radius * 0.35);
        p.vx = Math.cos(angle) * spd;
        p.vy = Math.sin(angle) * spd - 45;
        p.size = 4.2 + Math.random() * 2.6;
        p.color = LEAF_COLORS[i % LEAF_COLORS.length];
        p.maxLife = 0.72 + Math.random() * 0.38;
        p.life = p.maxLife;
        p.rot = Math.random() * Math.PI * 2;
        p.vrot = (Math.random() > 0.5 ? 1 : -1) * (4.5 + Math.random() * 5.5);
      }
    }

    const ring = this.rings[this.ringCursor];
    this.ringCursor = (this.ringCursor + 1) % RING_POOL_SIZE;
    ring.active = true;
    ring.x = event.x;
    ring.y = event.y;
    ring.radius = spec.radius * 0.52;
    ring.maxRadius = event.isDoubleWatermelon ? 205 : spec.radius * 1.78;
    ring.color = event.isDoubleWatermelon ? '#E64747' : spec.fillLight;
    ring.maxLife = event.isDoubleWatermelon ? 0.55 : 0.34;
    ring.life = ring.maxLife;

    if (event.newTier >= 4 || event.combo >= 2 || event.isDoubleWatermelon) {
      const ring2 = this.rings[this.ringCursor];
      this.ringCursor = (this.ringCursor + 1) % RING_POOL_SIZE;
      ring2.active = true;
      ring2.x = event.x;
      ring2.y = event.y;
      ring2.radius = spec.radius * 0.32;
      ring2.maxRadius = event.isDoubleWatermelon ? 150 : spec.radius * 1.36;
      ring2.color = '#FFFDF7';
      ring2.maxLife = 0.28;
      ring2.life = ring2.maxLife;
    }

    const pop = this.popups[this.popupCursor];
    this.popupCursor = (this.popupCursor + 1) % POPUP_POOL_SIZE;
    pop.active = true;
    pop.x = Math.max(BOX_LEFT + 48, Math.min(BOX_RIGHT - 48, event.x));
    pop.y = Math.max(BOX_TOP + 26, event.y - spec.radius * 0.38);
    pop.text = `+${event.pointsAwarded}`;
    pop.subText = event.isDoubleWatermelon
      ? 'Siêu Dưa Hấu!'
      : event.combo >= 2
        ? `Combo ×${event.combo}`
        : event.newTier >= 7
          ? spec.name
          : '';
    pop.color = event.isDoubleWatermelon || event.combo >= 3 ? '#C8352B' : '#2C1E14';
    pop.maxLife = event.isDoubleWatermelon ? 1.3 : 0.92;
    pop.life = pop.maxLife;
    pop.scale = event.isDoubleWatermelon ? 1.38 : event.combo >= 2 ? 1.15 : 1.02;
  }

  spawnBumpDust(x: number, y: number, impactSpeed: number): void {
    const count = impactSpeed > 260 ? 6 : 3;
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % PARTICLE_POOL_SIZE;
      const angle = -Math.PI * Math.random();
      const spd = 28 + Math.random() * 68;
      p.active = true;
      p.kind = 'dust';
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * spd;
      p.vy = Math.sin(angle) * spd;
      p.size = 2 + Math.random() * 2.2;
      p.color = '#D9C3A3';
      p.maxLife = 0.24 + Math.random() * 0.14;
      p.life = p.maxLife;
      p.rot = 0;
      p.vrot = 0;
    }
  }

  updateEffects(dt: number): void {
    if (!Number.isFinite(dt) || dt <= 0) return;
    const safeDt = Math.min(dt, 0.05);
    this.elapsed += safeDt;
    const reduced = prefersReducedMotion();
    const drag96 = Math.pow(0.96, safeDt * 60);
    const drag94 = Math.pow(0.94, safeDt * 60);
    const drag95 = Math.pow(0.95, safeDt * 60);

    for (let i = 0; i < this.motes.length; i++) {
      const m = this.motes[i];
      if (!reduced) {
        m.y -= m.speedY * safeDt;
        if (m.y < BOX_TOP + 12) {
          m.y = BOX_BOTTOM - 16;
          m.x = BOX_LEFT + 18 + Math.random() * (BOX_RIGHT - BOX_LEFT - 36);
        }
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
      if (p.kind === 'drop') {
        p.vy += 470 * safeDt;
        p.vx *= drag96;
      } else if (p.kind === 'sparkle') {
        p.vy += 120 * safeDt;
        p.rot += p.vrot * safeDt;
        p.vx *= drag96;
      } else if (p.kind === 'leaf') {
        p.vy += 185 * safeDt;
        p.vy = Math.min(p.vy, 115);
        p.vx = p.vx * drag94 + Math.sin(this.elapsed * 8.5 + p.rot) * 18 * safeDt;
        p.rot += p.vrot * safeDt;
      } else {
        p.vy += 90 * safeDt;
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
      const progress = 1 - pop.life / pop.maxLife;
      pop.y -= 52 * (1 - progress * 0.55) * safeDt;
    }
  }

  render(ctx: CanvasRenderingContext2D, world: SuikaWorld, showDropper: boolean): void {
    ctx.save();
    ctx.clearRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    if (!prefersReducedMotion()) {
      if (world.crateRattleTimer > 0) {
        const decay = world.crateRattleTimer / 0.44;
        const swayX = Math.sin(this.elapsed * 52) * decay * 6.8;
        const swayRot = Math.sin(this.elapsed * 46) * decay * 0.019;
        ctx.translate(WORLD_WIDTH / 2 + swayX, WORLD_HEIGHT / 2);
        ctx.rotate(swayRot);
        ctx.translate(-WORLD_WIDTH / 2, -WORLD_HEIGHT / 2);
      } else if (world.shakeTrauma > 0.005) {
        const mag = world.shakeTrauma * world.shakeTrauma * 6.4;
        ctx.translate(Math.sin(this.elapsed * 63) * mag, Math.cos(this.elapsed * 51) * mag);
      }
    }

    this.drawCrateBack(ctx, world);

    if (showDropper && !world.isGameOver) {
      this.drawAimGuideAndGhost(ctx, world);
    }

    let gazeTargetX: number | null = showDropper && !world.isGameOver ? world.aimX : null;
    let gazeTargetY: number | null = showDropper && !world.isGameOver ? DROP_Y : null;
    for (let i = world.bodies.length - 1; i >= 0; i--) {
      const b = world.bodies[i];
      if (!b.hasSettled && b.vy > 130) {
        gazeTargetX = b.x;
        gazeTargetY = b.y;
        break;
      }
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(BOX_LEFT - 1, 0, BOX_RIGHT - BOX_LEFT + 2, BOX_BOTTOM + 1);
    ctx.clip();

    this.drawFloorShadows(ctx, world.bodies);
    this.drawFallingTrails(ctx, world.bodies);

    for (let i = 0; i < world.bodies.length; i++) {
      this.drawFruitBody(ctx, world.bodies[i], gazeTargetX, gazeTargetY);
    }

    if (world.mergingPairs.length > 0) {
      this.drawMergingPairs(ctx, world.mergingPairs);
    }

    this.drawShockRings(ctx);
    this.drawParticles(ctx);
    ctx.restore();

    this.drawCrateFrame(ctx, world);

    if (showDropper && !world.isGameOver) {
      this.drawDropperCradle(ctx, world);
    }

    if (world.dangerTimer > 0.12 && !world.isGameOver) {
      this.drawDangerCountdown(ctx, world.dangerTimer);
    }

    this.drawPopups(ctx);
    ctx.restore();
  }

  private ensureCrateCaches(): void {
    if (this.backCache && this.frameCache) return;
    if (typeof document === 'undefined') return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const back = document.createElement('canvas');
    back.width = WORLD_WIDTH * dpr;
    back.height = WORLD_HEIGHT * dpr;
    const bctx = back.getContext('2d');
    if (bctx) {
      bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const bgGrad = bctx.createLinearGradient(0, BOX_TOP, 0, BOX_BOTTOM);
      bgGrad.addColorStop(0, '#FEFBF4');
      bgGrad.addColorStop(0.65, '#F9F0E1');
      bgGrad.addColorStop(1, '#EFE0C7');
      bctx.fillStyle = bgGrad;
      bctx.beginPath();
      bctx.roundRect(BOX_LEFT, BOX_TOP, BOX_RIGHT - BOX_LEFT, BOX_BOTTOM - BOX_TOP, [0, 0, 12, 12]);
      bctx.fill();

      bctx.strokeStyle = 'rgba(139, 94, 52, 0.065)';
      bctx.lineWidth = 1;
      const slatW = (BOX_RIGHT - BOX_LEFT) / 5;
      for (let i = 1; i < 5; i++) {
        const sx = BOX_LEFT + slatW * i;
        bctx.beginPath();
        bctx.moveTo(sx, BOX_TOP);
        bctx.lineTo(sx, BOX_BOTTOM);
        bctx.stroke();
      }

      bctx.save();
      bctx.beginPath();
      bctx.rect(BOX_LEFT, BOX_TOP, BOX_RIGHT - BOX_LEFT, BOX_BOTTOM - BOX_TOP);
      bctx.clip();

      const beamGrad = bctx.createLinearGradient(BOX_LEFT, BOX_TOP, BOX_RIGHT, BOX_BOTTOM * 0.72);
      beamGrad.addColorStop(0, 'rgba(255, 250, 232, 0.42)');
      beamGrad.addColorStop(0.5, 'rgba(255, 250, 232, 0.08)');
      beamGrad.addColorStop(1, 'rgba(255, 250, 232, 0)');
      bctx.fillStyle = beamGrad;
      bctx.beginPath();
      bctx.moveTo(BOX_LEFT, BOX_TOP);
      bctx.lineTo(BOX_LEFT + 175, BOX_TOP);
      bctx.lineTo(BOX_RIGHT, BOX_BOTTOM * 0.62);
      bctx.lineTo(BOX_LEFT + 40, BOX_BOTTOM * 0.78);
      bctx.closePath();
      bctx.fill();

      const leftShadow = bctx.createLinearGradient(BOX_LEFT, 0, BOX_LEFT + 14, 0);
      leftShadow.addColorStop(0, 'rgba(107, 68, 35, 0.14)');
      leftShadow.addColorStop(1, 'rgba(107, 68, 35, 0)');
      bctx.fillStyle = leftShadow;
      bctx.fillRect(BOX_LEFT, BOX_TOP, 14, BOX_BOTTOM - BOX_TOP);

      const rightShadow = bctx.createLinearGradient(BOX_RIGHT, 0, BOX_RIGHT - 14, 0);
      rightShadow.addColorStop(0, 'rgba(107, 68, 35, 0.14)');
      rightShadow.addColorStop(1, 'rgba(107, 68, 35, 0)');
      bctx.fillStyle = rightShadow;
      bctx.fillRect(BOX_RIGHT - 14, BOX_TOP, 14, BOX_BOTTOM - BOX_TOP);

      const floorShadow = bctx.createLinearGradient(0, BOX_BOTTOM - 16, 0, BOX_BOTTOM);
      floorShadow.addColorStop(0, 'rgba(107, 68, 35, 0)');
      floorShadow.addColorStop(1, 'rgba(107, 68, 35, 0.16)');
      bctx.fillStyle = floorShadow;
      bctx.fillRect(BOX_LEFT, BOX_BOTTOM - 16, BOX_RIGHT - BOX_LEFT, 16);
      bctx.restore();
    }
    this.backCache = back;

    const frame = document.createElement('canvas');
    frame.width = WORLD_WIDTH * dpr;
    frame.height = WORLD_HEIGHT * dpr;
    const fctx = frame.getContext('2d');
    if (fctx) {
      fctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      fctx.fillStyle = 'rgba(255, 255, 255, 0.11)';
      fctx.beginPath();
      fctx.moveTo(BOX_LEFT + 14, BOX_TOP);
      fctx.lineTo(BOX_LEFT + 34, BOX_TOP);
      fctx.lineTo(BOX_LEFT + 8, BOX_TOP + 140);
      fctx.lineTo(BOX_LEFT, BOX_TOP + 120);
      fctx.closePath();
      fctx.fill();

      const leftGrad = fctx.createLinearGradient(0, 0, WALL_THICKNESS, 0);
      leftGrad.addColorStop(0, '#966335');
      leftGrad.addColorStop(0.42, '#D5A76E');
      leftGrad.addColorStop(0.75, '#C49054');
      leftGrad.addColorStop(1, '#845429');
      fctx.fillStyle = leftGrad;
      fctx.beginPath();
      fctx.roundRect(0, BOX_TOP - 4, WALL_THICKNESS, WORLD_HEIGHT - BOX_TOP + 4, [6, 4, 0, 12]);
      fctx.fill();

      const rightGrad = fctx.createLinearGradient(BOX_RIGHT, 0, WORLD_WIDTH, 0);
      rightGrad.addColorStop(0, '#845429');
      rightGrad.addColorStop(0.28, '#C49054');
      rightGrad.addColorStop(0.6, '#D5A76E');
      rightGrad.addColorStop(1, '#966335');
      fctx.fillStyle = rightGrad;
      fctx.beginPath();
      fctx.roundRect(BOX_RIGHT, BOX_TOP - 4, WALL_THICKNESS, WORLD_HEIGHT - BOX_TOP + 4, [4, 6, 12, 0]);
      fctx.fill();

      const floorGrad = fctx.createLinearGradient(0, BOX_BOTTOM, 0, WORLD_HEIGHT);
      floorGrad.addColorStop(0, '#DBAE76');
      floorGrad.addColorStop(0.45, '#BA834B');
      floorGrad.addColorStop(1, '#784A22');
      fctx.fillStyle = floorGrad;
      fctx.beginPath();
      fctx.roundRect(0, BOX_BOTTOM, WORLD_WIDTH, FLOOR_THICKNESS, [0, 0, 12, 12]);
      fctx.fill();

      fctx.strokeStyle = '#663E1E';
      fctx.lineWidth = 2.1;
      fctx.beginPath();
      fctx.moveTo(1, BOX_TOP - 2);
      fctx.lineTo(1, WORLD_HEIGHT - 12);
      fctx.quadraticCurveTo(1, WORLD_HEIGHT - 1, 12, WORLD_HEIGHT - 1);
      fctx.lineTo(WORLD_WIDTH - 12, WORLD_HEIGHT - 1);
      fctx.quadraticCurveTo(WORLD_WIDTH - 1, WORLD_HEIGHT - 1, WORLD_WIDTH - 1, WORLD_HEIGHT - 12);
      fctx.lineTo(WORLD_WIDTH - 1, BOX_TOP - 2);
      fctx.stroke();

      fctx.strokeStyle = 'rgba(102, 62, 30, 0.45)';
      fctx.lineWidth = 1.4;
      fctx.beginPath();
      fctx.moveTo(BOX_LEFT, BOX_TOP);
      fctx.lineTo(BOX_LEFT, BOX_BOTTOM);
      fctx.lineTo(BOX_RIGHT, BOX_BOTTOM);
      fctx.lineTo(BOX_RIGHT, BOX_TOP);
      fctx.stroke();

      for (const [nx, ny] of [
        [7, WORLD_HEIGHT - 8],
        [WORLD_WIDTH - 7, WORLD_HEIGHT - 8],
        [7, BOX_TOP + 10],
        [WORLD_WIDTH - 7, BOX_TOP + 10],
      ]) {
        fctx.fillStyle = '#E8C67D';
        fctx.strokeStyle = '#6B4423';
        fctx.lineWidth = 1;
        fctx.beginPath();
        fctx.arc(nx, ny, 2.7, 0, Math.PI * 2);
        fctx.fill();
        fctx.stroke();
      }
    }
    this.frameCache = frame;
  }

  private drawCrateBack(ctx: CanvasRenderingContext2D, world: SuikaWorld): void {
    this.ensureCrateCaches();
    if (this.backCache) ctx.drawImage(this.backCache, 0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    for (let i = 0; i < this.motes.length; i++) {
      const m = this.motes[i];
      const mx = m.x + Math.sin(this.elapsed * 0.9 + m.driftPhase) * 6;
      ctx.fillStyle = `rgba(222, 185, 118, ${m.alpha})`;
      ctx.beginPath();
      ctx.arc(mx, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }

    if (world.combo >= 3 && world.comboTimer > 0) {
      const pulse = 0.06 + 0.04 * Math.sin(this.elapsed * 8);
      ctx.fillStyle = `rgba(235, 152, 46, ${pulse})`;
      ctx.fillRect(BOX_LEFT, BOX_TOP, BOX_RIGHT - BOX_LEFT, BOX_BOTTOM - BOX_TOP);
    }

    if (world.dangerTimer > 0.05) {
      const dangerRatio = Math.min(1, world.dangerTimer / DANGER_LIMIT_SECONDS);
      const pulse = 0.55 + 0.45 * Math.sin(this.elapsed * 11);
      ctx.fillStyle = `rgba(217, 68, 54, ${(0.06 + dangerRatio * 0.15) * pulse})`;
      ctx.fillRect(BOX_LEFT, BOX_TOP, BOX_RIGHT - BOX_LEFT, DANGER_LINE_Y - BOX_TOP);
    }

    const dangerRatio = Math.min(1, world.dangerTimer / DANGER_LIMIT_SECONDS);
    ctx.save();
    ctx.setLineDash([7, 6]);
    ctx.lineWidth = dangerRatio > 0.05 ? 2.4 : 1.5;
    ctx.strokeStyle =
      dangerRatio > 0.05
        ? `rgba(217, 68, 54, ${0.58 + 0.42 * Math.sin(this.elapsed * 10)})`
        : 'rgba(181, 93, 66, 0.34)';
    ctx.beginPath();
    ctx.moveTo(BOX_LEFT + 6, DANGER_LINE_Y);
    ctx.lineTo(BOX_RIGHT - 6, DANGER_LINE_Y);
    ctx.stroke();
    ctx.restore();
  }

  private drawFloorShadows(ctx: CanvasRenderingContext2D, bodies: FruitBody[]): void {
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      const distFromFloor = BOX_BOTTOM - (b.y + b.radius);
      if (distFromFloor > 30) continue;
      const proximity = Math.max(0, 1 - distFromFloor / 30);
      const squashFactor = 1 + Math.max(-0.12, Math.min(0.24, b.squash * 0.75));
      ctx.fillStyle = `rgba(74, 43, 18, ${0.19 * proximity})`;
      ctx.beginPath();
      ctx.ellipse(
        b.x,
        BOX_BOTTOM - 1.5,
        b.radius * (0.72 + proximity * 0.24) * squashFactor,
        Math.max(2.5, b.radius * 0.12),
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  }

  private drawFallingTrails(ctx: CanvasRenderingContext2D, bodies: FruitBody[]): void {
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      if (b.hasSettled || b.vy < 210) continue;
      const spec = FRUITS[b.tier];
      const speedRatio = Math.min(1, (b.vy - 210) / 480);

      for (let step = 2; step >= 1; step--) {
        const dtBack = step * 0.022;
        ctx.save();
        ctx.globalAlpha = (step === 1 ? 0.16 : 0.08) * (0.45 + 0.55 * speedRatio);
        ctx.fillStyle = spec.fillLight;
        ctx.beginPath();
        ctx.arc(b.x - b.vx * dtBack, b.y - b.vy * dtBack, b.radius * (step === 1 ? 0.94 : 0.84), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      const wispLen = 14 + speedRatio * 24;
      ctx.save();
      ctx.strokeStyle = `rgba(255, 252, 244, ${0.32 + speedRatio * 0.3})`;
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      for (const side of [-1, 1]) {
        const wx = b.x + side * (b.radius * 0.88);
        const wy = b.y - b.radius * 0.15;
        ctx.beginPath();
        ctx.moveTo(wx, wy);
        ctx.lineTo(wx - b.vx * 0.02, wy - wispLen);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawMergingPairs(ctx: CanvasRenderingContext2D, pairs: MergingPair[]): void {
    for (let i = 0; i < pairs.length; i++) {
      const pair = pairs[i];
      const spec = FRUITS[pair.tier];
      const r = spec.radius;
      const p = Math.max(0, Math.min(1, pair.progress));
      const pull = p * p * (1.25 - 0.25 * p);
      const ax = pair.ax + (pair.midX - pair.ax) * pull;
      const ay = pair.ay + (pair.midY - pair.ay) * pull;
      const bx = pair.bx + (pair.midX - pair.bx) * pull;
      const by = pair.by + (pair.midY - pair.by) * pull;
      const joinAngle = Math.atan2(pair.by - pair.ay, pair.bx - pair.ax);
      const stretch = 1 + p * 0.28;
      const pinch = 1 / Math.sqrt(stretch);
      const shrinkPop = 1 - p * 0.1;

      ctx.save();
      const glowRadius = r * (1.55 + p * 0.55);
      const glow = ctx.createRadialGradient(pair.midX, pair.midY, r * 0.15, pair.midX, pair.midY, glowRadius);
      glow.addColorStop(0, `rgba(255, 248, 214, ${0.38 + p * 0.45})`);
      glow.addColorStop(0.55, `rgba(255, 224, 150, ${0.18 + p * 0.24})`);
      glow.addColorStop(1, 'rgba(255, 224, 150, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(pair.midX, pair.midY, glowRadius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = `rgba(255, 253, 242, ${0.35 + p * 0.55})`;
      ctx.lineWidth = 1.6 + p * 1.8;
      ctx.beginPath();
      ctx.arc(pair.midX, pair.midY, r * (1.42 - p * 0.82), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      const expr: FruitExpression = {
        isBlinking: false,
        inDanger: false,
        isJoyful: true,
        isFallingFast: false,
        isWincing: false,
        flashTimer: p * 0.13,
        gazeX: 0,
        gazeY: 0,
      };

      for (const [fx, fy, fAngle] of [
        [ax, ay, pair.aAngle],
        [bx, by, pair.bAngle],
      ]) {
        ctx.save();
        ctx.translate(fx, fy);
        ctx.rotate(joinAngle);
        ctx.scale(stretch * shrinkPop, pinch * shrinkPop);
        ctx.rotate(-joinAngle);
        ctx.rotate(fAngle);
        this.drawFruitArt(ctx, pair.tier, r, expr);
        ctx.restore();
      }
    }
  }

  private drawCrateFrame(ctx: CanvasRenderingContext2D, world: SuikaWorld): void {
    this.ensureCrateCaches();
    if (this.frameCache) ctx.drawImage(this.frameCache, 0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    if (world.dangerTimer > 0.2) {
      ctx.strokeStyle = '#9C2D22';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(1, BOX_TOP - 2);
      ctx.lineTo(1, WORLD_HEIGHT - 12);
      ctx.quadraticCurveTo(1, WORLD_HEIGHT - 1, 12, WORLD_HEIGHT - 1);
      ctx.lineTo(WORLD_WIDTH - 12, WORLD_HEIGHT - 1);
      ctx.quadraticCurveTo(WORLD_WIDTH - 1, WORLD_HEIGHT - 1, WORLD_WIDTH - 1, WORLD_HEIGHT - 12);
      ctx.lineTo(WORLD_WIDTH - 1, BOX_TOP - 2);
      ctx.stroke();
    }
  }

  private drawAimGuideAndGhost(ctx: CanvasRenderingContext2D, world: SuikaWorld): void {
    const spec = FRUITS[world.currentTier];
    const aimX = world.aimX;
    const landingCenterY = predictDropCenterY(world, aimX, world.currentTier);

    ctx.save();
    ctx.setLineDash([4, 5]);
    ctx.strokeStyle = 'rgba(107, 68, 35, 0.34)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(aimX, DROP_Y + spec.radius * 0.72);
    ctx.lineTo(aimX, Math.max(DROP_Y + spec.radius, landingCenterY - spec.radius));
    ctx.stroke();

    if (world.dropCooldown <= 0.14 && landingCenterY > DROP_Y + spec.radius * 0.6) {
      ctx.fillStyle = 'rgba(139, 94, 52, 0.06)';
      ctx.strokeStyle = 'rgba(107, 68, 35, 0.25)';
      ctx.lineWidth = 1.3;
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.arc(aimX, landingCenterY, spec.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(107, 68, 35, 0.32)';
      ctx.beginPath();
      ctx.arc(aimX, landingCenterY, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawDropperCradle(ctx: CanvasRenderingContext2D, world: SuikaWorld): void {
    const spec = FRUITS[world.currentTier];
    const x = world.aimX;
    const recoilPulse = world.dropperRecoil > 0 ? Math.sin(world.dropperRecoil * Math.PI) : 0;

    ctx.save();
    ctx.translate(x, 12 - recoilPulse * 7.2);
    ctx.rotate(world.aimTilt * 0.6);
    ctx.scale(1 + recoilPulse * 0.12, 1 - recoilPulse * 0.1);
    ctx.fillStyle = '#FFFDF9';
    ctx.strokeStyle = '#B89265';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(-8, 2, 6, Math.PI * 0.5, Math.PI * 1.5);
    ctx.arc(0, -1, 7.5, Math.PI, Math.PI * 2);
    ctx.arc(8, 2, 6, Math.PI * 1.5, Math.PI * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#B89265';
    ctx.beginPath();
    ctx.moveTo(-3.5, 9);
    ctx.lineTo(3.5, 9);
    ctx.lineTo(0, 13.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    if (world.dropCooldown <= 0.14) {
      let readyScale = 1;
      if (world.dropCooldown > 0) {
        const t = 1 - world.dropCooldown / 0.14;
        const c1 = 1.7;
        readyScale = Math.max(0.28, 1 + (c1 + 1) * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2));
      }

      let swapOffsetX = 0;
      let swapOffsetY = 0;
      let swapRot = 0;
      let swapScale = 1;
      if (world.swapAnimTimer > 0) {
        const st = 1 - world.swapAnimTimer / 0.22;
        const inv = 1 - st;
        swapOffsetX = -Math.sin(inv * Math.PI) * 18;
        swapOffsetY = -Math.sin(inv * Math.PI) * 9;
        swapRot = -inv * 0.42;
        swapScale = 0.72 + 0.28 * (1 + Math.sin(st * Math.PI * 1.35) * Math.exp(-st * 2.8) * 0.55);
        ctx.save();
        ctx.strokeStyle = `rgba(217, 130, 43, ${inv * 0.55})`;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(x + swapOffsetX, DROP_Y + swapOffsetY, spec.radius * (0.95 + st * 0.55), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      const bobY = Math.sin(this.elapsed * 3.8) * 1.6;
      const totalScale = readyScale * swapScale;
      ctx.save();
      ctx.translate(x + swapOffsetX, DROP_Y + bobY + swapOffsetY);
      ctx.rotate(world.aimTilt + swapRot);
      ctx.scale(totalScale, totalScale);
      this.drawFruitArt(ctx, world.currentTier, spec.radius, {
        isBlinking: false,
        inDanger: false,
        isJoyful: world.swapAnimTimer > 0.04,
        isFallingFast: false,
        isWincing: false,
        flashTimer: world.swapAnimTimer > 0.14 ? (world.swapAnimTimer - 0.14) * 1.1 : 0,
        gazeX: 0,
        gazeY: 0.25,
      });
      ctx.restore();
    }
  }

  private drawFruitBody(
    ctx: CanvasRenderingContext2D,
    body: FruitBody,
    gazeTargetX: number | null,
    gazeTargetY: number | null,
  ): void {
    const s = Math.max(-0.26, Math.min(0.26, body.squash));
    const calmFactor = Math.max(0, 1 - Math.abs(s) * 28);
    const breath = 1 + Math.sin(this.elapsed * 2.4 + body.breathPhase) * 0.008 * calmFactor;
    const scaleAlong = Math.max(0.74, 1 - s);
    const scalePerp = 1 / scaleAlong;

    let gazeX = 0;
    let gazeY = 0;
    if (body.hasSettled && gazeTargetX !== null && gazeTargetY !== null) {
      const dx = gazeTargetX - body.x;
      const dy = gazeTargetY - body.y;
      const dist = Math.hypot(dx, dy);
      if (dist > body.radius * 0.8) {
        const strength = Math.min(1, dist / 150);
        const ux = (dx / dist) * strength;
        const uy = (dy / dist) * strength;
        const cosA = Math.cos(-body.angle);
        const sinA = Math.sin(-body.angle);
        gazeX = ux * cosA - uy * sinA;
        gazeY = ux * sinA + uy * cosA;
      }
    }

    ctx.save();
    ctx.translate(body.x, body.y);
    ctx.rotate(body.squashAngle);
    ctx.scale(scaleAlong * breath, scalePerp * (2 - breath));
    ctx.rotate(-body.squashAngle);
    ctx.rotate(body.angle);
    this.drawFruitArt(ctx, body.tier, body.radius, {
      isBlinking: body.isBlinking,
      inDanger: body.inDanger,
      isJoyful: body.joyTimer > 0,
      isFallingFast: !body.hasSettled && body.vy > 210,
      isWincing: body.impactTimer > 0,
      flashTimer: body.flashTimer,
      gazeX,
      gazeY,
    });
    ctx.restore();
  }

  private drawFruitArt(ctx: CanvasRenderingContext2D, tier: number, r: number, expr: FruitExpression): void {
    const spec = FRUITS[tier];
    const grad = ctx.createRadialGradient(-r * 0.34, -r * 0.36, r * 0.08, 0, 0, r * 1.06);
    grad.addColorStop(0, spec.fillLight);
    grad.addColorStop(0.58, spec.fill);
    grad.addColorStop(1, spec.fillDark);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r - 0.8, 0, Math.PI * 2);
    ctx.clip();

    ctx.strokeStyle = spec.rimLight;
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = Math.max(2, r * 0.1);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.88, Math.PI * 0.2, Math.PI * 0.8);
    ctx.stroke();
    ctx.globalAlpha = 1;

    if (tier === 1) {
      for (const [sx, sy] of [
        [-0.48, -0.2],
        [0.48, -0.2],
        [-0.56, 0.26],
        [0.56, 0.26],
        [0, 0.58],
        [-0.26, -0.54],
        [0.26, -0.54],
      ]) {
        ctx.fillStyle = 'rgba(255, 236, 168, 0.85)';
        ctx.beginPath();
        ctx.ellipse(sx * r, sy * r, 1.3, 2.2, sx * 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (tier === 2) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      for (const [gx, gy, gr] of [
        [-0.36, -0.26, 0.34],
        [0.34, -0.28, 0.32],
        [-0.35, 0.34, 0.3],
        [0.35, 0.32, 0.31],
      ]) {
        ctx.beginPath();
        ctx.arc(gx * r, gy * r, gr * r, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (tier === 3) {
      ctx.fillStyle = 'rgba(186, 101, 9, 0.24)';
      for (const [px, py] of [
        [-0.52, 0.18],
        [0.54, 0.16],
        [-0.32, 0.6],
        [0.34, 0.58],
      ]) {
        ctx.beginPath();
        ctx.arc(px * r, py * r, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (tier === 8) {
      ctx.strokeStyle = 'rgba(138, 90, 10, 0.28)';
      ctx.lineWidth = 1.9;
      const step = r * 0.34;
      for (let d = -r * 2; d <= r * 2; d += step) {
        ctx.beginPath();
        ctx.moveTo(d, -r);
        ctx.lineTo(d + r * 1.4, r);
        ctx.moveTo(d + r * 1.4, -r);
        ctx.lineTo(d, r);
        ctx.stroke();
      }
    } else if (tier === 9) {
      ctx.strokeStyle = 'rgba(248, 244, 222, 0.45)';
      ctx.lineWidth = 1.6;
      const step = r * 0.31;
      for (let d = -r * 2; d <= r * 2; d += step) {
        ctx.beginPath();
        ctx.moveTo(d, -r);
        ctx.quadraticCurveTo(d + r * 0.4, 0, d + r * 1.1, r);
        ctx.moveTo(d + r * 1.1, -r);
        ctx.quadraticCurveTo(d + r * 0.6, 0, d, r);
        ctx.stroke();
      }
    } else if (tier === 10) {
      ctx.strokeStyle = 'rgba(14, 62, 29, 0.66)';
      ctx.lineWidth = r * 0.115;
      ctx.lineCap = 'round';
      for (const offset of [-0.64, -0.32, 0, 0.32, 0.64]) {
        const bx = offset * r;
        ctx.beginPath();
        ctx.moveTo(bx * 0.54, -r * 1.05);
        ctx.bezierCurveTo(bx * 1.2, -r * 0.36, bx * 1.2, r * 0.36, bx * 0.54, r * 1.05);
        ctx.stroke();
      }
    }

    ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.35, -r * 0.4, r * 0.26, r * 0.14, -0.58, 0, Math.PI * 2);
    ctx.fill();

    if (expr.flashTimer > 0) {
      ctx.fillStyle = `rgba(255, 253, 240, ${Math.min(0.75, expr.flashTimer * 7.2)})`;
      ctx.fillRect(-r, -r, r * 2, r * 2);
    }
    ctx.restore();

    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.strokeStyle = spec.stroke;
    ctx.lineWidth = r > 45 ? 2.4 : 1.9;
    ctx.stroke();

    this.drawFruitTopper(ctx, tier, r, spec.leafColor ?? '#3A8B4F');
    this.drawFruitFace(ctx, r, expr);
  }

  private drawFruitTopper(ctx: CanvasRenderingContext2D, tier: number, r: number, leafColor: string): void {
    if (tier === 0 || tier === 5 || tier === 6 || tier === 7) {
      ctx.strokeStyle = '#6B4423';
      ctx.lineWidth = Math.max(1.7, r * 0.062);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.88);
      ctx.quadraticCurveTo(r * 0.08, -r * 1.13, r * 0.22, -r * 1.17);
      ctx.stroke();
      ctx.fillStyle = leafColor;
      ctx.beginPath();
      ctx.ellipse(-r * 0.17, -r * 0.99, r * 0.24, r * 0.115, -0.35, 0, Math.PI * 2);
      ctx.fill();
    } else if (tier === 1) {
      ctx.fillStyle = leafColor;
      ctx.beginPath();
      ctx.moveTo(-r * 0.44, -r * 0.78);
      ctx.lineTo(-r * 0.22, -r * 1.06);
      ctx.lineTo(0, -r * 0.92);
      ctx.lineTo(r * 0.22, -r * 1.06);
      ctx.lineTo(r * 0.44, -r * 0.78);
      ctx.closePath();
      ctx.fill();
    } else if (tier === 3) {
      ctx.fillStyle = '#F29824';
      ctx.strokeStyle = '#804205';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, -r * 0.96, r * 0.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (tier === 4) {
      ctx.fillStyle = leafColor;
      ctx.beginPath();
      ctx.moveTo(-r * 0.38, -r * 0.84);
      ctx.quadraticCurveTo(0, -r * 1.08, r * 0.38, -r * 0.84);
      ctx.quadraticCurveTo(0, -r * 0.68, -r * 0.38, -r * 0.84);
      ctx.fill();
    } else if (tier === 8) {
      ctx.fillStyle = leafColor;
      for (const [tilt, h] of [
        [-0.55, 0.26],
        [-0.25, 0.34],
        [0, 0.4],
        [0.25, 0.34],
        [0.55, 0.26],
      ]) {
        ctx.save();
        ctx.translate(0, -r * 0.88);
        ctx.rotate(tilt);
        ctx.beginPath();
        ctx.moveTo(-r * 0.09, 0);
        ctx.lineTo(0, -r * h);
        ctx.lineTo(r * 0.09, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    } else if (tier === 9) {
      ctx.strokeStyle = '#4A6E32';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.94);
      ctx.lineTo(0, -r * 1.13);
      ctx.moveTo(-r * 0.16, -r * 1.13);
      ctx.lineTo(r * 0.16, -r * 1.13);
      ctx.stroke();
    }
  }

  private drawFruitFace(ctx: CanvasRenderingContext2D, r: number, expr: FruitExpression): void {
    const eyeX = r * 0.26;
    const eyeY = r * 0.02;
    const eyeR = Math.max(1.9, Math.min(5.3, r * 0.088));

    ctx.fillStyle = 'rgba(255, 118, 134, 0.42)';
    ctx.beginPath();
    ctx.ellipse(-eyeX * 1.46, eyeY + eyeR * 1.38, eyeR * 1.25, eyeR * 0.74, 0, 0, Math.PI * 2);
    ctx.ellipse(eyeX * 1.46, eyeY + eyeR * 1.38, eyeR * 1.25, eyeR * 0.74, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#2A1911';
    ctx.strokeStyle = '#2A1911';
    ctx.lineWidth = Math.max(1.45, eyeR * 0.42);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (expr.isJoyful && !expr.inDanger) {
      ctx.beginPath();
      ctx.moveTo(-eyeX - eyeR, eyeY + eyeR * 0.25);
      ctx.quadraticCurveTo(-eyeX, eyeY - eyeR * 0.9, -eyeX + eyeR, eyeY + eyeR * 0.25);
      ctx.moveTo(eyeX - eyeR, eyeY + eyeR * 0.25);
      ctx.quadraticCurveTo(eyeX, eyeY - eyeR * 0.9, eyeX + eyeR, eyeY + eyeR * 0.25);
      ctx.stroke();
    } else if (expr.isWincing && !expr.inDanger) {
      ctx.beginPath();
      ctx.moveTo(-eyeX - eyeR * 0.85, eyeY - eyeR * 0.65);
      ctx.lineTo(-eyeX + eyeR * 0.65, eyeY);
      ctx.lineTo(-eyeX - eyeR * 0.85, eyeY + eyeR * 0.65);
      ctx.moveTo(eyeX + eyeR * 0.85, eyeY - eyeR * 0.65);
      ctx.lineTo(eyeX - eyeR * 0.65, eyeY);
      ctx.lineTo(eyeX + eyeR * 0.85, eyeY + eyeR * 0.65);
      ctx.stroke();
    } else if (expr.isBlinking && !expr.inDanger && !expr.isFallingFast) {
      ctx.beginPath();
      ctx.moveTo(-eyeX - eyeR, eyeY);
      ctx.quadraticCurveTo(-eyeX, eyeY + eyeR * 0.7, -eyeX + eyeR, eyeY);
      ctx.moveTo(eyeX - eyeR, eyeY);
      ctx.quadraticCurveTo(eyeX, eyeY + eyeR * 0.7, eyeX + eyeR, eyeY);
      ctx.stroke();
    } else {
      const openR = expr.isFallingFast ? eyeR * 1.12 : eyeR;
      const gazeShift = Math.min(1.5, eyeR * 0.34);
      const gx = expr.gazeX * gazeShift;
      const gy = expr.gazeY * gazeShift;
      ctx.beginPath();
      ctx.arc(-eyeX + gx * 0.55, eyeY + gy * 0.55, openR, 0, Math.PI * 2);
      ctx.arc(eyeX + gx * 0.55, eyeY + gy * 0.55, openR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(-eyeX - openR * 0.25 + gx, eyeY - openR * 0.28 + gy, openR * 0.37, 0, Math.PI * 2);
      ctx.arc(eyeX - openR * 0.25 + gx, eyeY - openR * 0.28 + gy, openR * 0.37, 0, Math.PI * 2);
      ctx.fill();
    }

    const mouthY = eyeY + eyeR * 1.52;
    if (expr.inDanger) {
      ctx.beginPath();
      ctx.arc(0, mouthY + eyeR * 0.22, eyeR * 0.8, 0, Math.PI * 2);
      ctx.stroke();
    } else if (expr.isWincing && !expr.isJoyful) {
      ctx.beginPath();
      ctx.moveTo(-eyeR * 0.85, mouthY + eyeR * 0.15);
      ctx.quadraticCurveTo(-eyeR * 0.35, mouthY - eyeR * 0.45, 0, mouthY + eyeR * 0.15);
      ctx.quadraticCurveTo(eyeR * 0.35, mouthY + eyeR * 0.65, eyeR * 0.85, mouthY + eyeR * 0.15);
      ctx.stroke();
    } else if (expr.isJoyful || expr.isFallingFast) {
      ctx.fillStyle = '#7A2020';
      ctx.beginPath();
      ctx.arc(0, mouthY - eyeR * 0.22, eyeR * 1.08, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(0, mouthY - eyeR * 0.28, eyeR * 1.05, 0.2, Math.PI - 0.2);
      ctx.stroke();
    }
  }

  private drawShockRings(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < RING_POOL_SIZE; i++) {
      const r = this.rings[i];
      if (!r.active) continue;
      const t = 1 - r.life / r.maxLife;
      const easeOut = 1 - (1 - t) * (1 - t);
      ctx.save();
      ctx.globalAlpha = Math.max(0, (1 - t) * 0.82);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = Math.max(1.4, 5.4 * (1 - t));
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius + (r.maxRadius - r.radius) * easeOut, 0, Math.PI * 2);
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

      if (p.kind === 'drop') {
        const angle = Math.atan2(p.vy, p.vx);
        const stretch = Math.min(2.1, 1 + Math.hypot(p.vx, p.vy) / 250);
        const sz = p.size * (0.4 + 0.6 * alpha);
        ctx.translate(p.x, p.y);
        ctx.rotate(angle);
        ctx.beginPath();
        ctx.ellipse(0, 0, sz * stretch, sz * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'sparkle') {
        const sz = p.size * (0.45 + 0.55 * alpha);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.beginPath();
        ctx.moveTo(0, -sz * 1.25);
        ctx.quadraticCurveTo(sz * 0.25, -sz * 0.25, sz * 1.25, 0);
        ctx.quadraticCurveTo(sz * 0.25, sz * 0.25, 0, sz * 1.25);
        ctx.quadraticCurveTo(-sz * 0.25, sz * 0.25, -sz * 1.25, 0);
        ctx.quadraticCurveTo(-sz * 0.25, -sz * 0.25, 0, -sz * 1.25);
        ctx.closePath();
        ctx.fill();
      } else if (p.kind === 'leaf') {
        const sz = p.size * (0.6 + 0.4 * alpha);
        const flip = 0.32 + 0.68 * Math.abs(Math.cos(p.rot * 1.4));
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.scale(1, flip);
        ctx.beginPath();
        ctx.moveTo(-sz * 1.2, 0);
        ctx.quadraticCurveTo(0, -sz * 0.9, sz * 1.2, 0);
        ctx.quadraticCurveTo(0, sz * 0.9, -sz * 1.2, 0);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.45 + 0.55 * alpha), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawPopups(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < POPUP_POOL_SIZE; i++) {
      const pop = this.popups[i];
      if (!pop.active) continue;
      const progress = 1 - pop.life / pop.maxLife;
      const alpha = Math.min(1, (pop.life / pop.maxLife) * 1.55);
      let animScale = 1;
      if (progress < 0.24) {
        const t = progress / 0.24;
        const c1 = 2.2;
        animScale = 0.45 + 0.55 * (1 + (c1 + 1) * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2));
      }
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(pop.x, pop.y);
      ctx.scale(animScale, animScale);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 ${Math.round(18 * pop.scale)}px "Fraunces", Georgia, serif`;
      ctx.lineWidth = 4.2;
      ctx.strokeStyle = '#FDF9F2';
      ctx.strokeText(pop.text, 0, 0);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, 0, 0);
      if (pop.subText) {
        ctx.font = `700 12px "Plus Jakarta Sans", sans-serif`;
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = '#FDF9F2';
        ctx.strokeText(pop.subText, 0, -17);
        ctx.fillStyle = '#C8352B';
        ctx.fillText(pop.subText, 0, -17);
      }
      ctx.restore();
    }
  }

  private drawDangerCountdown(ctx: CanvasRenderingContext2D, dangerTimer: number): void {
    const remaining = Math.max(0, DANGER_LIMIT_SECONDS - dangerTimer);
    const ratio = Math.min(1, dangerTimer / DANGER_LIMIT_SECONDS);
    const boxW = 148;
    const boxH = 30;
    const bx = WORLD_WIDTH / 2 - boxW / 2;
    const by = DANGER_LINE_Y - 36;

    ctx.save();
    ctx.fillStyle = 'rgba(184, 42, 30, 0.94)';
    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, boxH, 9);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.fillRect(bx + 8, by + boxH - 5, boxW - 16, 2.5);
    ctx.fillStyle = '#FFE484';
    ctx.fillRect(bx + 8, by + boxH - 5, (boxW - 16) * ratio, 2.5);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`Sắp tràn! ${remaining.toFixed(1)}s`, WORLD_WIDTH / 2, by + 13);
    ctx.restore();
  }
}
