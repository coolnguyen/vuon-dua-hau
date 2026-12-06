import {
  computeTrajectoryPreview,
  COURT_HEIGHT,
  COURT_WIDTH,
  GROUND_Y,
  SLING_X,
  SLING_Y,
  type SlingshotWorld,
} from './physics';

export class SlingshotRenderer {
  private time = 0;

  update(dt: number): void {
    this.time += dt;
  }

  render(
    ctx: CanvasRenderingContext2D,
    world: SlingshotWorld,
    dragPull: { x: number; y: number } | null,
    previewAngle: number,
    previewPower: number,
  ): void {
    ctx.save();
    // Sunset terracotta sky
    const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    sky.addColorStop(0, '#E99B6B');
    sky.addColorStop(0.55, '#F5CCA2');
    sky.addColorStop(1, '#FCE7C8');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, COURT_WIDTH, COURT_HEIGHT);

    // Warm sun disc
    ctx.fillStyle = 'rgba(255, 248, 224, 0.72)';
    ctx.beginPath();
    ctx.arc(468, 86, 36, 0, Math.PI * 2);
    ctx.fill();

    // Distant pottery kiln & curved village roof silhouettes
    ctx.fillStyle = 'rgba(181, 108, 72, 0.25)';
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    ctx.lineTo(0, 290);
    ctx.quadraticCurveTo(110, 255, 215, 286);
    ctx.quadraticCurveTo(340, 240, 470, 278);
    ctx.lineTo(COURT_WIDTH, 260);
    ctx.lineTo(COURT_WIDTH, GROUND_Y);
    ctx.closePath();
    ctx.fill();

    // Courtyard clay floor
    const floor = ctx.createLinearGradient(0, GROUND_Y, 0, COURT_HEIGHT);
    floor.addColorStop(0, '#B9623D');
    floor.addColorStop(1, '#8A4227');
    ctx.fillStyle = floor;
    ctx.fillRect(0, GROUND_Y, COURT_WIDTH, COURT_HEIGHT - GROUND_Y);
    ctx.fillStyle = '#D58458';
    ctx.fillRect(0, GROUND_Y, COURT_WIDTH, 4);

    // Slingshot back prong
    ctx.strokeStyle = '#5E3622';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(SLING_X, GROUND_Y);
    ctx.lineTo(SLING_X, SLING_Y + 26);
    ctx.lineTo(SLING_X - 11, SLING_Y - 4);
    ctx.stroke();

    // Trajectory dotted preview when aiming
    if (world.phase === 'aiming') {
      const pts = computeTrajectoryPreview(previewAngle, previewPower, 13);
      for (let i = 0; i < pts.length; i++) {
        ctx.fillStyle = `rgba(94, 54, 34, ${Math.max(0.16, 0.72 - i * 0.045)})`;
        ctx.beginPath();
        ctx.arc(pts[i].x, pts[i].y, Math.max(2, 4.2 - i * 0.16), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Pouch position
    const pouchX = dragPull ? dragPull.x : SLING_X - Math.cos(previewAngle) * 18;
    const pouchY = dragPull ? dragPull.y : SLING_Y - Math.sin(previewAngle) * 18;

    // Back rubber band
    if (world.phase === 'aiming') {
      ctx.strokeStyle = '#3B2316';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(SLING_X - 11, SLING_Y - 3);
      ctx.lineTo(pouchX, pouchY);
      ctx.stroke();

      // Loaded stone in pouch
      const r = world.heavySelected ? 14 : 11;
      ctx.fillStyle = world.heavySelected ? '#363E47' : '#7D746D';
      ctx.beginPath();
      ctx.arc(pouchX, pouchY, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.beginPath();
      ctx.arc(pouchX - r * 0.3, pouchY - r * 0.3, r * 0.32, 0, Math.PI * 2);
      ctx.fill();
    }

    // Front prong + front rubber band
    ctx.strokeStyle = '#75442A';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(SLING_X, SLING_Y + 26);
    ctx.lineTo(SLING_X + 11, SLING_Y - 2);
    ctx.stroke();

    if (world.phase === 'aiming') {
      ctx.strokeStyle = '#4A2C1C';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(SLING_X + 11, SLING_Y - 1);
      ctx.lineTo(pouchX, pouchY);
      ctx.stroke();
    }

    // Fort blocks & golden spirit jars
    for (const b of world.blocks) {
      if (b.destroyed) continue;
      if (b.kind === 'jar') {
        const cx = b.x + b.w / 2;
        const cy = b.y + b.h / 2;
        const pulse = Math.sin(this.time * 4 + b.id) * 1.2;
        // Soft aura
        ctx.fillStyle = 'rgba(255, 209, 71, 0.25)';
        ctx.beginPath();
        ctx.arc(cx, cy, 19 + pulse, 0, Math.PI * 2);
        ctx.fill();

        // Glazed ceramic jar silhouette
        ctx.fillStyle = '#E8A528';
        ctx.strokeStyle = '#7A4311';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(cx, cy + 2, b.w * 0.46, b.h * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Jar neck & lip
        ctx.fillStyle = '#F7C948';
        ctx.fillRect(cx - 7, b.y + 1, 14, 6);
        ctx.strokeRect(cx - 7, b.y + 1, 14, 6);
        // Gloss highlight
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.beginPath();
        ctx.ellipse(cx - 4, cy, 2.5, 5.5, -0.25, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const damaged = b.hp < b.maxHp;
        ctx.fillStyle = b.kind === 'ceramic' ? (damaged ? '#A94932' : '#C65B3E') : (damaged ? '#9A6336' : '#BA7B45');
        ctx.strokeStyle = b.kind === 'ceramic' ? '#6D2C1D' : '#653D1E';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.roundRect(b.x, b.y, b.w, b.h, 3);
        ctx.fill();
        ctx.stroke();
        // Crack lines if damaged
        if (damaged) {
          ctx.strokeStyle = 'rgba(42, 20, 12, 0.65)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(b.x + b.w * 0.3, b.y + 2);
          ctx.lineTo(b.x + b.w * 0.55, b.y + b.h * 0.5);
          ctx.lineTo(b.x + b.w * 0.4, b.y + b.h - 2);
          ctx.stroke();
        }
      }
    }

    // Flying projectile & trail
    const proj = world.projectile;
    if (proj && proj.active) {
      for (let i = 0; i < proj.trail.length; i++) {
        const pt = proj.trail[i];
        ctx.fillStyle = `rgba(255, 250, 236, ${(i / proj.trail.length) * 0.55})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = proj.heavy ? '#2F3640' : '#736A63';
      ctx.strokeStyle = '#2A1B14';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(proj.x, proj.y, proj.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.34)';
      ctx.beginPath();
      ctx.arc(proj.x - proj.radius * 0.3, proj.y - proj.radius * 0.3, proj.radius * 0.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Shard particles
    for (const p of world.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.restore();
  }
}
