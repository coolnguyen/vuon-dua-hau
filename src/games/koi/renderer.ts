import {
  BANK_MARGIN,
  POND_HEIGHT,
  POND_WIDTH,
  predictKoiShot,
  type KoiWorld,
  type PondBall,
} from './physics';

interface Ripple {
  active: boolean;
  x: number;
  y: number;
  r: number;
  maxR: number;
  color: string;
  life: number;
  maxLife: number;
}

export class KoiRenderer {
  private ripples: Ripple[] = Array.from({ length: 28 }, () => ({
    active: false,
    x: 0,
    y: 0,
    r: 8,
    maxR: 50,
    color: '#A5F3E8',
    life: 0,
    maxLife: 0.5,
  }));
  private cursor = 0;
  private elapsed = 0;

  spawnRipple(x: number, y: number, maxR: number, color = '#9CEEE2'): void {
    const r = this.ripples[this.cursor];
    this.cursor = (this.cursor + 1) % this.ripples.length;
    r.active = true;
    r.x = x;
    r.y = y;
    r.r = 8;
    r.maxR = maxR;
    r.color = color;
    r.maxLife = 0.55;
    r.life = r.maxLife;
  }

  reset(): void {
    for (const r of this.ripples) r.active = false;
  }

  update(dt: number): void {
    this.elapsed += dt;
    for (const r of this.ripples) {
      if (!r.active) continue;
      r.life -= dt;
      if (r.life <= 0) r.active = false;
    }
  }

  render(ctx: CanvasRenderingContext2D, world: KoiWorld, dragAim?: { angle: number; power: number } | null): void {
    ctx.save();
    ctx.clearRect(0, 0, POND_WIDTH, POND_HEIGHT);

    // Emerald Koi Pond water gradient
    const bg = ctx.createRadialGradient(POND_WIDTH * 0.5, POND_HEIGHT * 0.45, 30, POND_WIDTH * 0.5, POND_HEIGHT * 0.5, 380);
    bg.addColorStop(0, '#16595A');
    bg.addColorStop(0.65, '#0F4043');
    bg.addColorStop(1, '#0A2B2E');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, POND_WIDTH, POND_HEIGHT);

    // Subtle underwater caustics rings
    ctx.strokeStyle = 'rgba(134, 224, 215, 0.06)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const rx = 120 + i * 120 + Math.sin(this.elapsed * 0.7 + i) * 14;
      const ry = 180 + i * 110 + Math.cos(this.elapsed * 0.6 + i) * 12;
      ctx.beginPath();
      ctx.arc(rx, ry, 54 + i * 12, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Carved Wooden Pond Rim
    ctx.strokeStyle = '#5E4632';
    ctx.lineWidth = BANK_MARGIN;
    ctx.strokeRect(BANK_MARGIN * 0.5, BANK_MARGIN * 0.5, POND_WIDTH - BANK_MARGIN, POND_HEIGHT - BANK_MARGIN);
    ctx.strokeStyle = '#8C6B4E';
    ctx.lineWidth = 2;
    ctx.strokeRect(BANK_MARGIN, BANK_MARGIN, POND_WIDTH - BANK_MARGIN * 2, POND_HEIGHT - BANK_MARGIN * 2);

    // 4 Corner Lily Basin Pockets
    for (const p of world.pockets) {
      ctx.fillStyle = '#071D20';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#47A67D';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius + 2, 0.2, Math.PI * 2 - 0.2);
      ctx.stroke();
    }

    // Active water ripples
    for (const r of this.ripples) {
      if (!r.active) continue;
      const t = 1 - r.life / r.maxLife;
      ctx.save();
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = (1 - t) * 0.7;
      ctx.lineWidth = 2.2 * (1 - t * 0.4);
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r + (r.maxR - r.r) * t, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Analytical swept-circle ghost-ball + deflection trajectory guide when aiming
    const koi = world.balls[0];
    if (world.phase === 'aiming' && !world.isGameOver) {
      const a = dragAim ? dragAim.angle : world.aimAngle;
      const pwr = dragAim ? dragAim.power : world.aimPower;
      const preview = predictKoiShot(world, a, pwr);

      ctx.save();
      // Cue trajectory path up to exact first impact
      ctx.strokeStyle = 'rgba(255, 244, 212, 0.82)';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(koi.x, koi.y);
      ctx.lineTo(preview.contactX, preview.contactY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Ghost Koi impact circle
      if (preview.hitKind !== 'none') {
        ctx.strokeStyle = 'rgba(255, 232, 168, 0.72)';
        ctx.fillStyle = 'rgba(255, 232, 168, 0.12)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(preview.contactX, preview.contactY, koi.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Target orb predicted post-impact path (or bank rebound guide)
        const defLen = 48 + pwr * 56;
        const startX =
          preview.hitKind === 'ball' && preview.hitTargetKind !== 'stone' && preview.targetX !== undefined
            ? preview.targetX
            : preview.contactX;
        const startY =
          preview.hitKind === 'ball' && preview.hitTargetKind !== 'stone' && preview.targetY !== undefined
            ? preview.targetY
            : preview.contactY;
        const endX = startX + preview.targetDirX * defLen;
        const endY = startY + preview.targetDirY * defLen;

        ctx.strokeStyle = preview.hitKind === 'bank' ? 'rgba(130, 238, 224, 0.82)' : 'rgba(255, 209, 102, 0.92)';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.lineTo(endX, endY);
        ctx.stroke();

        ctx.fillStyle = preview.hitKind === 'bank' ? '#82EEE0' : '#FFD166';
        ctx.beginPath();
        ctx.arc(endX, endY, 4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#FFD166';
        ctx.beginPath();
        ctx.arc(preview.contactX, preview.contactY, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Render balls
    for (const b of world.balls) {
      if (b.pocketed) continue;
      this.drawBall(ctx, b);
    }

    ctx.restore();
  }

  private drawBall(ctx: CanvasRenderingContext2D, b: PondBall): void {
    ctx.save();
    ctx.translate(b.x, b.y);

    // Underwater drop shadow
    ctx.fillStyle = 'rgba(3, 18, 20, 0.38)';
    ctx.beginPath();
    ctx.arc(3, 5, b.radius, 0, Math.PI * 2);
    ctx.fill();

    if (b.kind === 'koi') {
      ctx.rotate(b.facingAngle);
      const wag = Math.sin(this.elapsed * 9) * 0.25;
      // Flowing tail fin
      ctx.save();
      ctx.rotate(wag);
      ctx.fillStyle = '#FFF4E4';
      ctx.beginPath();
      ctx.moveTo(-b.radius + 3, 0);
      ctx.lineTo(-b.radius - 13, -9);
      ctx.lineTo(-b.radius - 9, 0);
      ctx.lineTo(-b.radius - 13, 9);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Side fins
      ctx.fillStyle = 'rgba(255, 244, 228, 0.85)';
      ctx.beginPath();
      ctx.ellipse(-2, -b.radius + 1, 7, 4, -0.5, 0, Math.PI * 2);
      ctx.ellipse(-2, b.radius - 1, 7, 4, 0.5, 0, Math.PI * 2);
      ctx.fill();

      // Koi round body (white + vermilion kohaku markings)
      ctx.fillStyle = '#FFF9F0';
      ctx.strokeStyle = '#73311A';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#EE5A30';
      ctx.beginPath();
      ctx.arc(4, -3, b.radius * 0.52, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-7, 5, b.radius * 0.34, 0, Math.PI * 2);
      ctx.fill();

      // Cute eyes
      ctx.fillStyle = '#1B2528';
      ctx.beginPath();
      ctx.arc(10, -6, 2.2, 0, Math.PI * 2);
      ctx.arc(10, 6, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (b.kind === 'stone') {
      const sg = ctx.createRadialGradient(-5, -5, 2, 0, 0, b.radius);
      sg.addColorStop(0, '#809193');
      sg.addColorStop(1, '#3D4C4E');
      ctx.fillStyle = sg;
      ctx.strokeStyle = '#1F2A2C';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      const isGold = b.kind === 'gold';
      const g = ctx.createRadialGradient(-4, -4, 2, 0, 0, b.radius);
      g.addColorStop(0, isGold ? '#FFF7C4' : '#FFD3E4');
      g.addColorStop(0.55, isGold ? '#F2B538' : '#E86B97');
      g.addColorStop(1, isGold ? '#B87612' : '#A6335C');
      ctx.fillStyle = g;
      ctx.strokeStyle = isGold ? '#FFF4C2' : '#FFE4EF';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner blossom core
      ctx.fillStyle = isGold ? '#FFFDF0' : '#FFE27A';
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}
