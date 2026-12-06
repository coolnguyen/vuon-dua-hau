import { prefersReducedMotion } from '../../core/juice';
import { GROUND_Y, KITE_X, SKY_HEIGHT, SKY_WIDTH, type KiteWorld } from './physics';

const HILL_WAVE_PERIOD = (Math.PI * 2) / 0.015;

export class KiteRenderer {
  private elapsed = 0;

  update(dt: number): void {
    if (!Number.isFinite(dt) || dt <= 0) return;
    this.elapsed += Math.min(dt, 0.05);
  }

  render(ctx: CanvasRenderingContext2D, world: KiteWorld): void {
    ctx.save();
    ctx.clearRect(0, 0, SKY_WIDTH, SKY_HEIGHT);
    const reduced = prefersReducedMotion();

    // Bright sunlit azure sky
    const sky = ctx.createLinearGradient(0, 0, 0, SKY_HEIGHT);
    sky.addColorStop(0, '#8CC8EB');
    sky.addColorStop(0.58, '#D7EEF9');
    sky.addColorStop(1, '#F6F3DF');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, SKY_WIDTH, SKY_HEIGHT);

    // Warm sun
    ctx.fillStyle = 'rgba(255, 245, 200, 0.85)';
    ctx.beginPath();
    ctx.arc(465, 74, 34, 0, Math.PI * 2);
    ctx.fill();

    // Parallax rolling green rice-field hills (modulo exact sine period prevents seam jump!)
    const hillShift = (((world.distance * 2.2) % HILL_WAVE_PERIOD) + HILL_WAVE_PERIOD) % HILL_WAVE_PERIOD;
    ctx.fillStyle = '#9BC892';
    ctx.beginPath();
    ctx.moveTo(0, SKY_HEIGHT);
    for (let x = 0; x <= SKY_WIDTH + 60; x += 40) {
      const y = GROUND_Y - 24 + Math.sin((x + hillShift) * 0.015) * 16;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(SKY_WIDTH, SKY_HEIGHT);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#6FA662';
    ctx.fillRect(0, GROUND_Y, SKY_WIDTH, SKY_HEIGHT - GROUND_Y);

    // Draw thermal updraft columns first
    for (const it of world.items) {
      if (it.kind !== 'thermal') continue;
      const w = it.width ?? 68;
      const g = ctx.createLinearGradient(0, GROUND_Y, 0, 70);
      g.addColorStop(0, 'rgba(255, 255, 255, 0.36)');
      g.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(it.x - w * 0.5, 70, w, GROUND_Y - 70);

      // Rising upward wind chevron lines
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.lineWidth = 2;
      const animT = reduced ? 0 : this.elapsed * 130;
      for (let k = 0; k < 3; k++) {
        const cy = GROUND_Y - ((animT + k * 95) % 280);
        ctx.beginPath();
        ctx.moveTo(it.x - 14, cy + 8);
        ctx.lineTo(it.x, cy);
        ctx.lineTo(it.x + 14, cy + 8);
        ctx.stroke();
      }
    }

    // Draw Wind Bells & Storm Clouds
    for (const it of world.items) {
      if (it.kind === 'bell') {
        ctx.save();
        ctx.translate(it.x, it.y);
        ctx.fillStyle = '#F7B93B';
        ctx.strokeStyle = '#8C580B';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, it.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FFF9DF';
        ctx.beginPath();
        ctx.arc(-4, -4, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (it.kind === 'cloud') {
        ctx.save();
        ctx.translate(it.x, it.y);
        ctx.fillStyle = '#4A5B6B';
        ctx.strokeStyle = '#2B3742';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, it.radius * 0.78, 0, Math.PI * 2);
        ctx.arc(-it.radius * 0.52, 6, it.radius * 0.56, 0, Math.PI * 2);
        ctx.arc(it.radius * 0.52, 6, it.radius * 0.56, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Tiny amber lightning flash
        ctx.fillStyle = '#FFD166';
        ctx.beginPath();
        ctx.moveTo(2, 4);
        ctx.lineTo(-5, 16);
        ctx.lineTo(1, 16);
        ctx.lineTo(-3, 26);
        ctx.lineTo(7, 13);
        ctx.lineTo(1, 13);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    // Taut kite string down to bottom-left corner
    ctx.strokeStyle = 'rgba(72, 60, 48, 0.42)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(14, SKY_HEIGHT);
    ctx.quadraticCurveTo(KITE_X * 0.55, world.kiteY + 48, KITE_X, world.kiteY);
    ctx.stroke();

    // Flowing ribbon tail
    ctx.strokeStyle = '#E05A47';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    world.tailPoints.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    ctx.stroke();

    // Diamond Paper Kite (smooth 2.5Hz invulnerability opacity pulse instead of 7Hz binary flash)
    ctx.save();
    if (world.invulnTimer > 0) {
      ctx.globalAlpha = reduced ? 0.68 : 0.62 + 0.3 * Math.sin(this.elapsed * Math.PI * 5);
    }
    ctx.translate(KITE_X, world.kiteY);
    ctx.rotate(world.kiteAngle);
    ctx.fillStyle = '#E05A47';
    ctx.strokeStyle = '#6E1E14';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(22, 0);
    ctx.lineTo(0, -15);
    ctx.lineTo(-16, 0);
    ctx.lineTo(0, 15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Bamboo cross ribs
    ctx.strokeStyle = '#F7E2B8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.lineTo(20, 0);
    ctx.moveTo(0, -13);
    ctx.lineTo(0, 13);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }
}
