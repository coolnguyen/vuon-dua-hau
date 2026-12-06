import { BALL_RADIUS, BOARD_SIZE, BORDER, type LabyrinthWorld } from './physics';

export class LabyrinthRenderer {
  private time = 0;

  update(dt: number): void {
    this.time += dt;
  }

  render(ctx: CanvasRenderingContext2D, world: LabyrinthWorld): void {
    ctx.save();
    // Rich walnut outer frame
    ctx.fillStyle = '#4A2F1F';
    ctx.fillRect(0, 0, BOARD_SIZE, BOARD_SIZE);

    // Subtle light shift reacting to board tilt!
    const grad = ctx.createLinearGradient(
      world.tiltX * 90,
      world.tiltY * 90,
      BOARD_SIZE - world.tiltX * 90,
      BOARD_SIZE - world.tiltY * 90,
    );
    grad.addColorStop(0, '#DFBE8E');
    grad.addColorStop(0.5, '#CFA674');
    grad.addColorStop(1, '#BC905B');
    ctx.fillStyle = grad;
    ctx.fillRect(BORDER, BORDER, BOARD_SIZE - BORDER * 2, BOARD_SIZE - BORDER * 2);

    // Soft wood-grain horizontal lines (batched in a single path)
    ctx.strokeStyle = 'rgba(110, 68, 32, 0.09)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let y = BORDER + 16; y < BOARD_SIZE - BORDER; y += 22) {
      ctx.moveTo(BORDER, y);
      ctx.lineTo(BOARD_SIZE - BORDER, y);
    }
    ctx.stroke();

    // Inner bevel outline
    ctx.strokeStyle = '#734B2D';
    ctx.lineWidth = 3;
    ctx.strokeRect(BORDER, BORDER, BOARD_SIZE - BORDER * 2, BOARD_SIZE - BORDER * 2);

    // Start marker ring
    ctx.strokeStyle = 'rgba(74, 47, 31, 0.35)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(world.start.x, world.start.y, 16, 0, Math.PI * 2);
    ctx.stroke();

    // Drilled dark pit holes
    for (const pit of world.pits) {
      ctx.fillStyle = '#25170F';
      ctx.beginPath();
      ctx.arc(pit.x, pit.y, pit.r, 0, Math.PI * 2);
      ctx.fill();
      // Chamfer rim
      ctx.strokeStyle = '#7B5233';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      // Inner bottom depth shadow
      ctx.fillStyle = '#120B07';
      ctx.beginPath();
      ctx.arc(pit.x + 2, pit.y + 2, pit.r * 0.72, 0, Math.PI * 2);
      ctx.fill();
    }

    // Glowing emerald goal socket
    const pulse = Math.sin(this.time * 4) * 2;
    ctx.fillStyle = 'rgba(34, 166, 114, 0.25)';
    ctx.beginPath();
    ctx.arc(world.goal.x, world.goal.y, world.goal.r + 5 + pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#157A54';
    ctx.beginPath();
    ctx.arc(world.goal.x, world.goal.y, world.goal.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#C9A24B';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#5FE0AF';
    ctx.beginPath();
    ctx.arc(world.goal.x, world.goal.y, 6, 0, Math.PI * 2);
    ctx.fill();

    // Amber gems
    for (const g of world.gems) {
      if (g.collected) continue;
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(Math.PI / 4 + Math.sin(this.time * 2.5 + g.id) * 0.12);
      ctx.fillStyle = '#F2A523';
      ctx.strokeStyle = '#8C4E0E';
      ctx.lineWidth = 1.8;
      ctx.fillRect(-7, -7, 14, 14);
      ctx.strokeRect(-7, -7, 14, 14);
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.fillRect(-4, -4, 4, 4);
      ctx.restore();
    }

    // Wooden maze partition walls with drop shadow
    for (const w of world.walls) {
      ctx.fillStyle = 'rgba(42, 23, 12, 0.24)';
      ctx.fillRect(w.x + 3, w.y + 4, w.w, w.h);

      ctx.fillStyle = '#6E4226';
      ctx.strokeStyle = '#3D2212';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(w.x, w.y, w.w, w.h, 4);
      ctx.fill();
      ctx.stroke();

      // Top highlight strip
      ctx.fillStyle = 'rgba(235, 198, 152, 0.28)';
      ctx.fillRect(w.x + 2, w.y + 2, Math.max(0, w.w - 4), 3);
    }

    // Steel-brass rolling marble + directional shadow
    ctx.fillStyle = 'rgba(30, 17, 9, 0.34)';
    ctx.beginPath();
    ctx.arc(world.ballX + 3 + world.tiltX * 3, world.ballY + 4 + world.tiltY * 3, BALL_RADIUS, 0, Math.PI * 2);
    ctx.fill();

    const mGrad = ctx.createRadialGradient(
      world.ballX - 4,
      world.ballY - 4,
      2,
      world.ballX,
      world.ballY,
      BALL_RADIUS,
    );
    mGrad.addColorStop(0, '#FFFFFF');
    mGrad.addColorStop(0.35, '#D9DFEA');
    mGrad.addColorStop(0.8, '#7A8699');
    mGrad.addColorStop(1, '#3D4552');
    ctx.fillStyle = mGrad;
    ctx.beginPath();
    ctx.arc(world.ballX, world.ballY, BALL_RADIUS, 0, Math.PI * 2);
    ctx.fill();

    // Brass tilt indicator bubble on top wooden bezel
    const cx = BOARD_SIZE / 2;
    const cy = BORDER / 2;
    ctx.fillStyle = '#2B1B11';
    ctx.beginPath();
    ctx.roundRect(cx - 46, cy - 6, 92, 12, 6);
    ctx.fill();
    ctx.fillStyle = '#EAB64D';
    ctx.beginPath();
    ctx.arc(cx + world.tiltX * 36, cy, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // 28s stage countdown bar embedded in bottom walnut bezel
    const remainRatio = Math.max(0, Math.min(1, (28 - world.stageElapsed) / 28));
    const barW = BOARD_SIZE - BORDER * 2 - 40;
    const barX = (BOARD_SIZE - barW) / 2;
    const barY = BOARD_SIZE - BORDER / 2 - 3;
    ctx.fillStyle = '#2B1B11';
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW, 6, 3);
    ctx.fill();
    if (remainRatio > 0) {
      ctx.fillStyle = remainRatio < 0.25 ? '#F05A47' : '#EAB64D';
      ctx.beginPath();
      ctx.roundRect(barX, barY, Math.max(4, barW * remainRatio), 6, 3);
      ctx.fill();
    }
    ctx.restore();
  }
}
