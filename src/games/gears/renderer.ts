import { CLOCK_HEIGHT, CLOCK_WIDTH, FUNNEL_Y, type GearsWorld } from './physics';

export class GearsRenderer {
  private time = 0;

  update(dt: number): void {
    this.time += dt;
  }

  render(ctx: CanvasRenderingContext2D, world: GearsWorld): void {
    ctx.save();
    // Dark antique horology clockplate
    const bg = ctx.createRadialGradient(CLOCK_WIDTH / 2, CLOCK_HEIGHT / 2, 40, CLOCK_WIDTH / 2, CLOCK_HEIGHT / 2, 340);
    bg.addColorStop(0, '#1D2736');
    bg.addColorStop(1, '#101620');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, CLOCK_WIDTH, CLOCK_HEIGHT);

    // Subtle brass blueprint measurement circles
    ctx.strokeStyle = 'rgba(218, 179, 102, 0.08)';
    ctx.lineWidth = 1;
    for (const r of [90, 165, 230]) {
      ctx.beginPath();
      ctx.arc(CLOCK_WIDTH / 2, CLOCK_HEIGHT / 2, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Outer brass frame rails
    ctx.fillStyle = '#334154';
    ctx.fillRect(0, 0, 12, CLOCK_HEIGHT);
    ctx.fillRect(CLOCK_WIDTH - 12, 0, 12, CLOCK_HEIGHT);

    // Top marble feed chutes
    for (const cx of [162, 260, 358]) {
      ctx.fillStyle = '#4B5B70';
      ctx.fillRect(cx - 18, 0, 36, 16);
      ctx.strokeStyle = '#C99E4E';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(cx - 18, 0, 36, 16);
    }

    // Bottom chutes: Left Gold Chime | Center Red Jam Trap | Right Gold Chime
    const drawChute = (x: number, w: number, fill: string, border: string, label: string) => {
      ctx.fillStyle = fill;
      ctx.fillRect(x, FUNNEL_Y - 12, w, CLOCK_HEIGHT - FUNNEL_Y + 12);
      ctx.strokeStyle = border;
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, FUNNEL_Y - 12, w - 2, CLOCK_HEIGHT - FUNNEL_Y + 11);
      ctx.fillStyle = '#FFF6DF';
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, x + w / 2, FUNNEL_Y + 18);
    };

    drawChute(12, 162, 'rgba(214, 158, 46, 0.28)', '#E6B24A', 'Ống Chuông +Điểm');
    drawChute(176, 168, 'rgba(212, 68, 68, 0.30)', '#E8635A', 'Lò Xo Kẹt (-1 Tim)');
    drawChute(346, 162, 'rgba(214, 158, 46, 0.28)', '#E6B24A', 'Ống Chuông +Điểm');

    // Brass cogwheels
    for (const g of world.gears) {
      ctx.save();
      ctx.translate(g.x, g.y);

      // Soft highlight ring on click/flip
      if (g.flash > 0) {
        ctx.fillStyle = `rgba(255, 224, 120, ${g.flash * 0.9})`;
        ctx.beginPath();
        ctx.arc(0, 0, g.radius + 12, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.save();
      ctx.rotate(g.angle);

      // Gear teeth
      const toothW = (Math.PI * 2 * g.radius) / (g.teeth * 2.1);
      ctx.fillStyle = g.dir === 1 ? '#C7963E' : '#5EA8A4';
      for (let i = 0; i < g.teeth; i++) {
        const a = (i / g.teeth) * Math.PI * 2;
        ctx.save();
        ctx.rotate(a);
        ctx.fillRect(g.radius - 4, -toothW / 2, 10, toothW);
        ctx.restore();
      }

      // Main wheel body
      const rimGrad = ctx.createRadialGradient(-8, -8, 6, 0, 0, g.radius);
      if (g.dir === 1) {
        rimGrad.addColorStop(0, '#F5D27B');
        rimGrad.addColorStop(0.65, '#C49035');
        rimGrad.addColorStop(1, '#845A1A');
      } else {
        rimGrad.addColorStop(0, '#A5E8E2');
        rimGrad.addColorStop(0.65, '#469490');
        rimGrad.addColorStop(1, '#265E5C');
      }
      ctx.fillStyle = rimGrad;
      ctx.beginPath();
      ctx.arc(0, 0, g.radius, 0, Math.PI * 2);
      ctx.fill();

      // Cutout clockwork spokes
      ctx.fillStyle = '#141B26';
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * g.radius * 0.52, Math.sin(a) * g.radius * 0.52, g.radius * 0.21, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();

      // Center hub badge with gear index + rotation arrow
      ctx.fillStyle = '#18202C';
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = g.dir === 1 ? '#F2C96B' : '#85DFD8';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#F7F1E1';
      ctx.font = '800 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${g.id}${g.dir === 1 ? '↻' : '↺'}`, 0, 0.5);
      ctx.textBaseline = 'alphabetic';

      ctx.restore();
    }

    // Silver & golden clock-marbles
    for (const m of world.marbles) {
      const mGrad = ctx.createRadialGradient(m.x - 3, m.y - 3, 2, m.x, m.y, m.radius);
      if (m.kind === 'gold') {
        mGrad.addColorStop(0, '#FFF8CC');
        mGrad.addColorStop(0.5, '#F5B82E');
        mGrad.addColorStop(1, '#9E630F');
      } else {
        mGrad.addColorStop(0, '#FFFFFF');
        mGrad.addColorStop(0.5, '#CBD6E6');
        mGrad.addColorStop(1, '#68778C');
      }
      ctx.fillStyle = mGrad;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // Subtle live pendulum glow at top center
    ctx.fillStyle = `rgba(242, 201, 107, ${0.22 + Math.sin(this.time * 3) * 0.08})`;
    ctx.beginPath();
    ctx.arc(CLOCK_WIDTH / 2, 16, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
