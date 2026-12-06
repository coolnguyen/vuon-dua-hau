import {
  CANNON_X,
  CANNON_Y,
  type FireworksWorld,
  NIGHT_HEIGHT,
  NIGHT_WIDTH,
} from './physics';

export class FireworksRenderer {
  private time = 0;

  update(dt: number): void {
    this.time += dt;
  }

  render(ctx: CanvasRenderingContext2D, world: FireworksWorld, aim: { x: number; y: number }): void {
    ctx.save();
    // Deep festival indigo night sky
    const sky = ctx.createLinearGradient(0, 0, 0, NIGHT_HEIGHT);
    sky.addColorStop(0, '#070B1E');
    sky.addColorStop(0.62, '#131B3D');
    sky.addColorStop(1, '#1E2752');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, NIGHT_WIDTH, NIGHT_HEIGHT);

    // Subtle twinkling stars
    for (let i = 0; i < 24; i++) {
      const sx = (i * 73 + 29) % NIGHT_WIDTH;
      const sy = (i * 41 + 19) % 240;
      const alpha = Math.max(0.05, 0.3 + 0.25 * Math.sin(this.time * 2 + i));
      ctx.fillStyle = `rgba(255, 248, 220, ${alpha})`;
      ctx.fillRect(sx, sy, 2, 2);
    }

    // Harvest full moon glow
    ctx.fillStyle = 'rgba(255, 236, 173, 0.14)';
    ctx.beginPath();
    ctx.arc(478, 72, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFF3C4';
    ctx.beginPath();
    ctx.arc(478, 72, 22, 0, Math.PI * 2);
    ctx.fill();

    // Distant pagoda rooftops & festival river horizon
    ctx.fillStyle = '#0D132B';
    ctx.beginPath();
    ctx.moveTo(0, 386);
    ctx.lineTo(70, 366);
    ctx.lineTo(130, 386);
    ctx.lineTo(410, 386);
    ctx.lineTo(465, 356);
    ctx.lineTo(525, 386);
    ctx.lineTo(NIGHT_WIDTH, 386);
    ctx.lineTo(NIGHT_WIDTH, NIGHT_HEIGHT);
    ctx.lineTo(0, NIGHT_HEIGHT);
    ctx.closePath();
    ctx.fill();

    // Dark indigo river shimmer
    ctx.fillStyle = '#090E23';
    ctx.fillRect(0, 386, NIGHT_WIDTH, NIGHT_HEIGHT - 386);
    ctx.fillStyle = 'rgba(255, 225, 138, 0.14)';
    ctx.fillRect(452, 396, 54, 3);
    ctx.fillRect(462, 408, 36, 2);

    // Drifting lantern-spark pods
    for (const pod of world.pods) {
      if (pod.ignited) continue;
      const pulse = 1 + Math.sin(this.time * 4.5 + pod.id) * 0.12;
      ctx.fillStyle = pod.color + '33';
      ctx.beginPath();
      ctx.arc(pod.x, pod.y, pod.radius * 1.75 * pulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = pod.color;
      ctx.beginPath();
      ctx.arc(pod.x, pod.y, pod.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(pod.x - 3, pod.y - 3, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Expanding shockwave blooms
    for (const b of world.bursts) {
      const alpha = Math.max(0, b.life / b.maxLife);
      ctx.fillStyle = b.color + Math.round(alpha * 58).toString(16).padStart(2, '0');
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = b.color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Starburst firework sparks
    for (const sp of world.sparks) {
      ctx.globalAlpha = Math.max(0, sp.life / sp.maxLife);
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Ascending mortar shells
    for (const s of world.shells) {
      ctx.strokeStyle = s.grand ? '#FFE680' : '#FFBA5A';
      ctx.lineWidth = s.grand ? 3.2 : 2.2;
      ctx.beginPath();
      for (let i = 0; i < s.trail.length; i++) {
        if (i === 0) ctx.moveTo(s.trail[i].x, s.trail[i].y);
        else ctx.lineTo(s.trail[i].x, s.trail[i].y);
      }
      ctx.stroke();
      ctx.fillStyle = '#FFFDF0';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.grand ? 5.5 : 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crosshair aiming reticle when shells remain
    if (world.shellsLeft > 0 && !world.isGameOver) {
      const r = world.grandSelected ? 18 : 13;
      ctx.strokeStyle = world.grandSelected ? 'rgba(255, 215, 102, 0.85)' : 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(aim.x, aim.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(aim.x - r - 5, aim.y);
      ctx.lineTo(aim.x - r + 4, aim.y);
      ctx.moveTo(aim.x + r - 4, aim.y);
      ctx.lineTo(aim.x + r + 5, aim.y);
      ctx.moveTo(aim.x, aim.y - r - 5);
      ctx.lineTo(aim.x, aim.y - r + 4);
      ctx.moveTo(aim.x, aim.y + r - 4);
      ctx.lineTo(aim.x, aim.y + r + 5);
      ctx.stroke();
    }

    // Riverboat mortar cannon
    const ang = Math.atan2(aim.y - CANNON_Y, aim.x - CANNON_X);
    ctx.save();
    ctx.translate(CANNON_X, CANNON_Y);
    ctx.rotate(ang + Math.PI / 2);
    ctx.fillStyle = '#C99640';
    ctx.fillRect(-6, -24, 12, 24);
    ctx.fillStyle = '#F2CA6B';
    ctx.fillRect(-8, -26, 16, 5);
    ctx.restore();

    ctx.fillStyle = '#5E3824';
    ctx.beginPath();
    ctx.moveTo(CANNON_X - 36, CANNON_Y + 4);
    ctx.lineTo(CANNON_X + 36, CANNON_Y + 4);
    ctx.lineTo(CANNON_X + 26, CANNON_Y + 18);
    ctx.lineTo(CANNON_X - 26, CANNON_Y + 18);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
