import {
  GROUND_Y,
  PEDESTAL_HEIGHT,
  PEDESTAL_TOP_Y,
  PEDESTAL_WIDTH,
  STONE_PALETTES,
  WIDE_SLATE_PALETTE,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './constants';
import { prefersReducedMotion } from '../../core/juice';
import {
  getHangingStonePosition,
  getSupportTarget,
  type LandEvent,
  type StoneWorld,
} from './physics';

interface Particle {
  active: boolean;
  kind: 'dust' | 'petal' | 'spark';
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

interface ZenRing {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
}

interface FloatingText {
  active: boolean;
  x: number;
  y: number;
  text: string;
  subText: string;
  color: string;
  life: number;
  maxLife: number;
}

interface AmbientPetal {
  x: number;
  y: number;
  size: number;
  phase: number;
  speedY: number;
  rot: number;
}

const PARTICLE_POOL = 180;
const RING_POOL = 16;
const POPUP_POOL = 14;

export class StoneRenderer {
  private particles: Particle[] = [];
  private particleCursor = 0;
  private rings: ZenRing[] = [];
  private ringCursor = 0;
  private popups: FloatingText[] = [];
  private popupCursor = 0;
  private ambientPetals: AmbientPetal[] = [];
  private elapsed = 0;

  constructor() {
    for (let i = 0; i < PARTICLE_POOL; i++) {
      this.particles.push({
        active: false,
        kind: 'dust',
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 3,
        color: '#D8D4C8',
        life: 0,
        maxLife: 0.4,
        rot: 0,
        vrot: 0,
      });
    }
    for (let i = 0; i < RING_POOL; i++) {
      this.rings.push({
        active: false,
        x: 0,
        y: 0,
        radius: 10,
        maxRadius: 60,
        color: '#D99B38',
        life: 0,
        maxLife: 0.45,
      });
    }
    for (let i = 0; i < POPUP_POOL; i++) {
      this.popups.push({
        active: false,
        x: 0,
        y: 0,
        text: '',
        subText: '',
        color: '#223137',
        life: 0,
        maxLife: 0.95,
      });
    }
    for (let i = 0; i < 16; i++) {
      this.ambientPetals.push({
        x: Math.random() * WORLD_WIDTH,
        y: Math.random() * WORLD_HEIGHT,
        size: 2.8 + Math.random() * 2.5,
        phase: Math.random() * Math.PI * 2,
        speedY: 16 + Math.random() * 18,
        rot: Math.random() * Math.PI * 2,
      });
    }
  }

  resetEffects(): void {
    for (const p of this.particles) p.active = false;
    for (const r of this.rings) r.active = false;
    for (const pop of this.popups) pop.active = false;
  }

  spawnLandFX(ev: LandEvent): void {
    // Stone dust puffs out to left & right along contact seam
    const count = ev.isPerfect ? 18 : 10;
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % PARTICLE_POOL;
      const side = i % 2 === 0 ? 1 : -1;
      p.active = true;
      p.kind = ev.isPerfect && i % 3 === 0 ? 'spark' : 'dust';
      p.x = ev.x + side * (Math.random() * ev.width * 0.44);
      p.y = ev.y - 1;
      p.vx = side * (35 + Math.random() * 88);
      p.vy = -18 - Math.random() * (ev.isPerfect ? 65 : 32);
      p.size = p.kind === 'spark' ? 2.6 + Math.random() * 2 : 3 + Math.random() * 2.8;
      p.color = p.kind === 'spark' ? '#F2B84B' : '#E7E2D5';
      p.maxLife = p.kind === 'spark' ? 0.55 + Math.random() * 0.25 : 0.36 + Math.random() * 0.18;
      p.life = p.maxLife;
      p.rot = Math.random() * Math.PI * 2;
      p.vrot = (Math.random() - 0.5) * 7;
    }

    if (ev.isPerfect) {
      const r = this.rings[this.ringCursor];
      this.ringCursor = (this.ringCursor + 1) % RING_POOL;
      r.active = true;
      r.x = ev.x;
      r.y = ev.y - 10;
      r.radius = ev.width * 0.36;
      r.maxRadius = ev.width * 0.92;
      r.color = '#DF9E34';
      r.maxLife = 0.48;
      r.life = r.maxLife;
    }

    const pop = this.popups[this.popupCursor];
    this.popupCursor = (this.popupCursor + 1) % POPUP_POOL;
    pop.active = true;
    pop.x = Math.max(58, Math.min(WORLD_WIDTH - 58, ev.x));
    pop.y = ev.y - 34;
    pop.text = `+${ev.pointsAwarded}`;
    pop.subText = ev.isPerfect
      ? ev.streak >= 2
        ? `Tĩnh Tâm ×${ev.streak}`
        : 'Hoàn Hảo!'
      : '';
    pop.color = ev.isPerfect ? '#B86914' : '#24343B';
    pop.maxLife = ev.isPerfect ? 1.05 : 0.78;
    pop.life = pop.maxLife;
  }

  spawnToppleFX(x: number, y: number): void {
    for (let i = 0; i < 14; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % PARTICLE_POOL;
      const angle = -Math.PI * Math.random();
      const spd = 40 + Math.random() * 90;
      p.active = true;
      p.kind = 'dust';
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * spd;
      p.vy = Math.sin(angle) * spd - 20;
      p.size = 3 + Math.random() * 3;
      p.color = '#C94A38';
      p.maxLife = 0.42 + Math.random() * 0.2;
      p.life = p.maxLife;
      p.rot = 0;
      p.vrot = 0;
    }
  }

  spawnAbilityFX(x: number, y: number, color: string): void {
    const r = this.rings[this.ringCursor];
    this.ringCursor = (this.ringCursor + 1) % RING_POOL;
    r.active = true;
    r.x = x;
    r.y = y;
    r.radius = 18;
    r.maxRadius = 110;
    r.color = color;
    r.maxLife = 0.45;
    r.life = r.maxLife;
  }

  updateEffects(dt: number, windForce: number): void {
    if (!Number.isFinite(dt) || dt <= 0) return;
    const safeDt = Math.min(dt, 0.05);
    this.elapsed += safeDt;
    const reduced = prefersReducedMotion();
    const drag96 = Math.pow(0.96, safeDt * 60);

    // Update drifting blossom petals (visually encodes live wind direction & speed)
    if (!reduced) {
      const windSpeedX = windForce * 0.42;
      for (let i = 0; i < this.ambientPetals.length; i++) {
        const pet = this.ambientPetals[i];
        pet.x += (windSpeedX + Math.sin(this.elapsed * 1.6 + pet.phase) * 14) * safeDt;
        pet.y += pet.speedY * safeDt;
        pet.rot += (1.2 + windForce * 0.01) * safeDt;
        if (pet.y > WORLD_HEIGHT + 12) {
          pet.y = -12;
          pet.x = Math.random() * WORLD_WIDTH;
        }
        if (pet.x < -16) pet.x = WORLD_WIDTH + 14;
        if (pet.x > WORLD_WIDTH + 16) pet.x = -14;
      }
    }

    for (let i = 0; i < PARTICLE_POOL; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= safeDt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.vy += (p.kind === 'spark' ? 140 : 280) * safeDt;
      p.vx *= drag96;
      p.x += p.vx * safeDt;
      p.y += p.vy * safeDt;
      p.rot += p.vrot * safeDt;
    }

    for (let i = 0; i < RING_POOL; i++) {
      const r = this.rings[i];
      if (!r.active) continue;
      r.life -= safeDt;
      if (r.life <= 0) r.active = false;
    }

    for (let i = 0; i < POPUP_POOL; i++) {
      const pop = this.popups[i];
      if (!pop.active) continue;
      pop.life -= safeDt;
      if (pop.life <= 0) {
        pop.active = false;
        continue;
      }
      pop.y -= 42 * safeDt;
    }
  }

  render(ctx: CanvasRenderingContext2D, world: StoneWorld): void {
    ctx.save();
    ctx.clearRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // 1. Dawn Mist Zen Sky (subtly shifts altitude tint as tower rises)
    const altitudeT = Math.min(1, world.stack.length / 22);
    const skyGrad = ctx.createLinearGradient(0, 0, 0, WORLD_HEIGHT);
    skyGrad.addColorStop(0, altitudeT > 0.5 ? '#C4D5D9' : '#DCE7E2');
    skyGrad.addColorStop(0.58, '#E9EFEA');
    skyGrad.addColorStop(1, '#D6DED6');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // Soft Dawn Sun / Mist Disc behind mountains
    const sunY = 122 + world.cameraY * 0.08;
    const sunGrad = ctx.createRadialGradient(WORLD_WIDTH * 0.74, sunY, 8, WORLD_WIDTH * 0.74, sunY, 84);
    sunGrad.addColorStop(0, 'rgba(255, 245, 224, 0.92)');
    sunGrad.addColorStop(0.45, 'rgba(246, 224, 192, 0.32)');
    sunGrad.addColorStop(1, 'rgba(246, 224, 192, 0)');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(WORLD_WIDTH * 0.74, sunY, 84, 0, Math.PI * 2);
    ctx.fill();

    // 2. Parallax Sumi-e Ink Mountains
    this.drawParallaxMountains(ctx, world.cameraY);

    // 3. Wind Streak Ribbons & Drifting Blossom Petals (screen space)
    if (Math.abs(world.windForce) > 18 && world.calmTimer <= 0) {
      this.drawWindStreaks(ctx, world.windForce);
    }
    this.drawAmbientPetals(ctx);

    // Calm Breeze soft sage veil tint when active
    if (world.calmTimer > 0) {
      ctx.fillStyle = 'rgba(130, 195, 168, 0.11)';
      ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    }

    // 4. World-Space Camera Transform + Subtle Trauma Shake
    ctx.save();
    let shakeX = 0;
    let shakeY = 0;
    if (world.shakeTrauma > 0.005 && !prefersReducedMotion()) {
      const mag = world.shakeTrauma * world.shakeTrauma * 5.2;
      shakeX = Math.sin(this.elapsed * 58) * mag;
      shakeY = Math.cos(this.elapsed * 47) * mag;
    }
    ctx.translate(shakeX, world.cameraY + shakeY);

    // Raked Zen gravel base & carved stone pedestal
    this.drawZenGroundAndPedestal(ctx);

    // Stacked tower stones with organic height-weighted sway
    const total = world.stack.length;
    for (let i = 0; i < total; i++) {
      const s = world.stack[i];
      const heightFactor = total > 1 ? i / Math.max(1, total - 1) : 0;
      const swayX = world.towerSwayOffset * heightFactor * heightFactor;
      const scaleY = Math.max(0.76, 1 - s.squash);
      const scaleX = 1 / Math.sqrt(scaleY);

      this.drawSculptedStone(
        ctx,
        s.x + swayX,
        s.y,
        s.width * scaleX,
        s.height * scaleY,
        s.tilt + swayX * 0.003,
        s.paletteIndex,
        s.isWideSlate,
        s.isPerfect,
        s.seed,
      );
    }

    // Tumbled stones falling away
    for (let i = 0; i < world.tumbled.length; i++) {
      const t = world.tumbled[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, t.life / 0.8));
      this.drawSculptedStone(
        ctx,
        t.x,
        t.y,
        t.width,
        t.height,
        t.angle,
        t.paletteIndex,
        t.isWideSlate,
        false,
        t.seed,
      );
      ctx.restore();
    }

    // Active falling stone
    if (world.falling !== null) {
      const f = world.falling;
      this.drawSculptedStone(
        ctx,
        f.x,
        f.y,
        f.width,
        f.height,
        f.angle,
        f.paletteIndex,
        f.isWideSlate,
        false,
        f.seed,
      );
    }

    // Overhead cedar beam, rope pendulum & hanging stone
    if (!world.isGameOver) {
      this.drawPendulumCrane(ctx, world);
    }

    // Pooled Zen ripple rings, dust particles, and floating score popups (world space)
    this.drawRings(ctx);
    this.drawParticles(ctx);
    this.drawPopups(ctx);

    ctx.restore();

    // 5. Crisp Altitude / Wind Micro-Cue on Canvas Top-Right (Only when wind is blowing)
    if (Math.abs(world.windForce) > 15 && !world.isGameOver) {
      this.drawCanvasWindFlag(ctx, world.windForce, world.calmTimer > 0);
    }

    ctx.restore();
  }

  private drawParallaxMountains(ctx: CanvasRenderingContext2D, cameraY: number): void {
    const farY = 355 + cameraY * 0.16;
    ctx.fillStyle = 'rgba(138, 160, 158, 0.42)';
    ctx.beginPath();
    ctx.moveTo(0, WORLD_HEIGHT);
    ctx.lineTo(0, farY);
    ctx.quadraticCurveTo(95, farY - 68, 195, farY - 14);
    ctx.quadraticCurveTo(310, farY - 82, WORLD_WIDTH, farY - 22);
    ctx.lineTo(WORLD_WIDTH, WORLD_HEIGHT);
    ctx.closePath();
    ctx.fill();

    const nearY = 435 + cameraY * 0.34;
    ctx.fillStyle = 'rgba(98, 122, 121, 0.34)';
    ctx.beginPath();
    ctx.moveTo(0, WORLD_HEIGHT);
    ctx.lineTo(0, nearY + 12);
    ctx.quadraticCurveTo(118, nearY - 46, 240, nearY + 4);
    ctx.quadraticCurveTo(355, nearY - 38, WORLD_WIDTH, nearY + 18);
    ctx.lineTo(WORLD_WIDTH, WORLD_HEIGHT);
    ctx.closePath();
    ctx.fill();
  }

  private drawZenGroundAndPedestal(ctx: CanvasRenderingContext2D): void {
    // Raked gravel garden floor
    const gravelGrad = ctx.createLinearGradient(0, GROUND_Y, 0, GROUND_Y + 90);
    gravelGrad.addColorStop(0, '#DCD6C8');
    gravelGrad.addColorStop(1, '#C7BFAE');
    ctx.fillStyle = gravelGrad;
    ctx.fillRect(0, GROUND_Y, WORLD_WIDTH, 140);

    // Raked zen sand lines
    ctx.strokeStyle = 'rgba(122, 113, 97, 0.25)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 4; i++) {
      const ly = GROUND_Y + 14 + i * 12;
      ctx.beginPath();
      ctx.moveTo(0, ly);
      ctx.quadraticCurveTo(WORLD_WIDTH * 0.5, ly + (i % 2 === 0 ? 4 : -4), WORLD_WIDTH, ly);
      ctx.stroke();
    }

    // Subtle ground contact shadow beneath pedestal
    ctx.fillStyle = 'rgba(42, 54, 58, 0.22)';
    ctx.beginPath();
    ctx.ellipse(WORLD_WIDTH * 0.5, GROUND_Y + 2, PEDESTAL_WIDTH * 0.54, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Carved Granite Pedestal
    const px = WORLD_WIDTH * 0.5 - PEDESTAL_WIDTH * 0.5;
    const pedGrad = ctx.createLinearGradient(0, PEDESTAL_TOP_Y, 0, GROUND_Y);
    pedGrad.addColorStop(0, '#6F7F84');
    pedGrad.addColorStop(0.5, '#536268');
    pedGrad.addColorStop(1, '#3B484D');
    ctx.fillStyle = pedGrad;
    ctx.strokeStyle = '#253136';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(px, PEDESTAL_TOP_Y, PEDESTAL_WIDTH, PEDESTAL_HEIGHT, [8, 8, 3, 3]);
    ctx.fill();
    ctx.stroke();

    // Center vermilion alignment dot on pedestal top
    ctx.fillStyle = '#C94A38';
    ctx.beginPath();
    ctx.arc(WORLD_WIDTH * 0.5, PEDESTAL_TOP_Y + 7, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawSculptedStone(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
    angle: number,
    paletteIndex: number,
    isWideSlate: boolean,
    isPerfect: boolean,
    seed: number,
  ): void {
    const pal = isWideSlate
      ? WIDE_SLATE_PALETTE
      : STONE_PALETTES[paletteIndex % STONE_PALETTES.length];
    const hw = width * 0.5;
    const hh = height * 0.5;
    const cornerR = Math.min(hh * 0.85, isWideSlate ? 9 : 14);

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    // Subtle soft drop shadow onto stone below
    ctx.fillStyle = 'rgba(26, 36, 40, 0.16)';
    ctx.beginPath();
    ctx.roundRect(-hw + 3, hh - 3, width - 6, 5, 3);
    ctx.fill();

    // Sculpted river stone body gradient
    const grad = ctx.createLinearGradient(0, -hh, 0, hh);
    grad.addColorStop(0, pal.fillTop);
    grad.addColorStop(0.52, pal.fillMid);
    grad.addColorStop(1, pal.fillBottom);

    ctx.fillStyle = grad;
    ctx.strokeStyle = isPerfect ? '#D6992E' : pal.stroke;
    ctx.lineWidth = isPerfect ? 2.2 : 1.8;

    ctx.beginPath();
    ctx.roundRect(-hw, -hh, width, height, cornerR);
    ctx.fill();
    ctx.stroke();

    // Top specular ridge
    ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.beginPath();
    ctx.roundRect(-hw + cornerR * 0.65, -hh + 3, Math.max(8, width - cornerR * 1.3), 4.5, 2.5);
    ctx.fill();

    // Natural mineral speckles (deterministic from seed)
    ctx.fillStyle = pal.speckle;
    for (let i = 0; i < 4; i++) {
      const sx = (((seed * (i + 1.7) * 13.37) % 1) - 0.5) * (width * 0.68);
      const sy = (((seed * (i + 2.3) * 7.19) % 1) - 0.5) * (height * 0.45);
      ctx.beginPath();
      ctx.arc(sx, sy, 1.5 + (i % 2) * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }

    // Optional soft moss accent on Jade & Wide Slate stones
    if (pal.moss) {
      ctx.fillStyle = pal.moss;
      ctx.beginPath();
      ctx.ellipse(-hw + cornerR + 8, -hh + 2.5, 9, 3, -0.1, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawPendulumCrane(ctx: CanvasRenderingContext2D, world: StoneWorld): void {
    const pos = getHangingStonePosition(world);
    const support = getSupportTarget(world);

    // Overhead lacquered cedar crossbeam
    const beamY = world.pivotY - 12;
    ctx.fillStyle = '#5D4031';
    ctx.fillRect(0, beamY - 6, WORLD_WIDTH, 12);
    ctx.fillStyle = '#3D271C';
    ctx.fillRect(0, beamY + 4, WORLD_WIDTH, 3);

    // Brass pivot collar
    ctx.fillStyle = '#C99742';
    ctx.strokeStyle = '#533B14';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(world.pivotX, world.pivotY, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Hemp rope
    ctx.strokeStyle = world.calmTimer > 0 ? '#4B9A78' : '#7A6347';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(world.pivotX, world.pivotY);
    ctx.lineTo(pos.x, pos.y - world.hanging.height * 0.45);
    ctx.stroke();

    // Only draw hanging stone & plumb sight when not currently dropping
    if (world.falling === null) {
      // Short tasteful ink drop plumb-line so player reads vertical alignment cleanly
      const guideBottomY = Math.min(support.topY - 6, pos.y + 110);
      if (guideBottomY > pos.y + world.hanging.height * 0.5) {
        ctx.save();
        ctx.strokeStyle = world.calmTimer > 0 ? 'rgba(56, 152, 114, 0.55)' : 'rgba(52, 68, 74, 0.34)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 6]);
        ctx.beginPath();
        ctx.moveTo(pos.x, pos.y + world.hanging.height * 0.52);
        ctx.lineTo(pos.x, guideBottomY);
        ctx.stroke();
        ctx.restore();
      }

      // Hanging stone itself (negative angle matches y-down Canvas2D CCW tilt)
      this.drawSculptedStone(
        ctx,
        pos.x,
        pos.y,
        world.hanging.width,
        world.hanging.height,
        -world.swingAngle * 0.25,
        world.hanging.paletteIndex,
        world.hanging.isWideSlate,
        false,
        world.hanging.seed,
      );

      // Wooden clamp cap on top of stone
      ctx.save();
      ctx.translate(pos.x, pos.y - world.hanging.height * 0.5);
      ctx.rotate(-world.swingAngle * 0.25);
      ctx.fillStyle = '#5D4031';
      ctx.beginPath();
      ctx.roundRect(-12, -5, 24, 7, 3);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawWindStreaks(ctx: CanvasRenderingContext2D, windForce: number): void {
    const dir = windForce >= 0 ? 1 : -1;
    const strength = Math.min(1, Math.abs(windForce) / 220);
    ctx.save();
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.22 + strength * 0.28})`;
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const baseY = 95 + i * 88;
      const travel = ((this.elapsed * (110 + i * 24) * dir + i * 117) % (WORLD_WIDTH + 120) + WORLD_WIDTH + 120) % (WORLD_WIDTH + 120) - 60;
      const len = 34 + strength * 42;
      ctx.beginPath();
      ctx.moveTo(travel, baseY);
      ctx.quadraticCurveTo(travel + len * 0.5 * dir, baseY - 5, travel + len * dir, baseY);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawAmbientPetals(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.fillStyle = 'rgba(232, 165, 174, 0.72)';
    for (let i = 0; i < this.ambientPetals.length; i++) {
      const pet = this.ambientPetals[i];
      ctx.save();
      ctx.translate(pet.x, pet.y);
      ctx.rotate(pet.rot);
      ctx.beginPath();
      ctx.ellipse(0, 0, pet.size, pet.size * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  private drawRings(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < RING_POOL; i++) {
      const r = this.rings[i];
      if (!r.active) continue;
      const t = 1 - r.life / r.maxLife;
      const rad = r.radius + (r.maxRadius - r.radius) * (1 - Math.pow(1 - t, 3));
      ctx.save();
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = Math.max(0, (1 - t) * 0.85);
      ctx.lineWidth = 2.6 * (1 - t * 0.5);
      ctx.beginPath();
      ctx.ellipse(r.x, r.y, rad, rad * 0.34, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < PARTICLE_POOL; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.5 + 0.5 * alpha), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawPopups(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.textAlign = 'center';
    for (let i = 0; i < POPUP_POOL; i++) {
      const pop = this.popups[i];
      if (!pop.active) continue;
      const alpha = Math.min(1, (pop.life / pop.maxLife) * 1.4);
      ctx.globalAlpha = alpha;
      ctx.font = '800 18px "Bricolage Grotesque", sans-serif';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 3.5;
      ctx.strokeText(pop.text, pop.x, pop.y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);

      if (pop.subText) {
        ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
        ctx.strokeText(pop.subText, pop.x, pop.y + 16);
        ctx.fillStyle = '#B86914';
        ctx.fillText(pop.subText, pop.x, pop.y + 16);
      }
    }
    ctx.restore();
  }

  private drawCanvasWindFlag(ctx: CanvasRenderingContext2D, windForce: number, isCalm: boolean): void {
    const dir = windForce >= 0 ? '→' : '←';
    const label = isCalm ? 'Gió êm' : `Gió ${dir} ${Math.round(Math.abs(windForce) / 18)}`;
    ctx.save();
    ctx.fillStyle = 'rgba(245, 248, 246, 0.86)';
    ctx.strokeStyle = 'rgba(65, 92, 97, 0.32)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(WORLD_WIDTH - 96, 14, 82, 26, 8);
    ctx.fill();
    ctx.stroke();

    ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = isCalm ? '#2E7D5A' : '#354D54';
    ctx.textAlign = 'center';
    ctx.fillText(label, WORLD_WIDTH - 55, 31);
    ctx.restore();
  }
}
