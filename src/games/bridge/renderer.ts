import {
  BRIDGE_WIDTH,
  BRIDGE_Y,
  type BridgeWorld,
  GROVE_HEIGHT,
  GROVE_WIDTH,
} from './physics';

export class BridgeRenderer {
  private time = 0;

  update(dt: number): void {
    this.time += dt;
  }

  render(ctx: CanvasRenderingContext2D, world: BridgeWorld): void {
    ctx.save();
    // Golden autumn bamboo grove backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, GROVE_HEIGHT);
    bg.addColorStop(0, '#F6ECD8');
    bg.addColorStop(0.65, '#E9D9B8');
    bg.addColorStop(1, '#D6C098');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, GROVE_WIDTH, GROVE_HEIGHT);

    // Subtle background bamboo stalks
    const stalkX = [42, 92, 178, 268, 354, 434, 484];
    for (let i = 0; i < stalkX.length; i++) {
      const sx = stalkX[i];
      ctx.fillStyle = i % 2 === 0 ? 'rgba(131, 152, 95, 0.16)' : 'rgba(155, 168, 108, 0.12)';
      ctx.fillRect(sx - 5, 0, 10, GROVE_HEIGHT);
      for (let ny = 48; ny < GROVE_HEIGHT; ny += 64) {
        ctx.fillStyle = 'rgba(104, 124, 72, 0.22)';
        ctx.fillRect(sx - 6, ny, 12, 3);
      }
    }

    // Side bamboo guide rails
    ctx.fillStyle = '#8FA160';
    ctx.fillRect(0, 0, 10, GROVE_HEIGHT);
    ctx.fillRect(GROVE_WIDTH - 10, 0, 10, GROVE_HEIGHT);

    // Upper hanging woven baskets
    for (const b of world.baskets) {
      // Hanging ropes
      ctx.strokeStyle = '#9D7B4D';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(b.x - b.width * 0.36, 0);
      ctx.lineTo(b.x - b.width * 0.36, b.y - 8);
      ctx.moveTo(b.x + b.width * 0.36, 0);
      ctx.lineTo(b.x + b.width * 0.36, b.y - 8);
      ctx.stroke();

      // Glow when goldBonus or flashed
      if (b.goldBonus || b.flash > 0) {
        ctx.fillStyle = b.flash > 0 ? 'rgba(255, 224, 110, 0.42)' : 'rgba(235, 178, 52, 0.18)';
        ctx.beginPath();
        ctx.ellipse(b.x, b.y + 4, b.width * 0.62, 26, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Basket rim & woven body
      ctx.fillStyle = b.goldBonus ? '#D8962A' : '#B67B42';
      ctx.strokeStyle = '#6C441D';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(b.x - b.width / 2, b.y - 8);
      ctx.lineTo(b.x + b.width / 2, b.y - 8);
      ctx.lineTo(b.x + b.width * 0.38, b.y + 18);
      ctx.lineTo(b.x - b.width * 0.38, b.y + 18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Label ×1.5 for golden basket
      if (b.goldBonus) {
        ctx.fillStyle = '#FFFDF5';
        ctx.font = '700 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('×1.5', b.x, b.y + 9);
      }
    }

    // Flexible bamboo spring bridge
    const leftX = world.bridgeX - BRIDGE_WIDTH / 2;
    const rightX = world.bridgeX + BRIDGE_WIDTH / 2;
    const ctrlY = BRIDGE_Y + world.bridgeSag * 1.65 - (world.snapTimer > 0 ? 12 : 0);

    // Bridge shadow
    ctx.strokeStyle = 'rgba(72, 54, 28, 0.18)';
    ctx.lineWidth = 12;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(leftX, BRIDGE_Y + 8);
    ctx.quadraticCurveTo(world.bridgeX, ctrlY + 8, rightX, BRIDGE_Y + 8);
    ctx.stroke();

    // Main bamboo body
    ctx.strokeStyle = world.snapTimer > 0 ? '#E8A829' : '#6A8E44';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(leftX, BRIDGE_Y);
    ctx.quadraticCurveTo(world.bridgeX, ctrlY, rightX, BRIDGE_Y);
    ctx.stroke();

    // Inner bamboo highlight
    ctx.strokeStyle = world.snapTimer > 0 ? '#FFE699' : '#A9C878';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(leftX + 4, BRIDGE_Y - 2);
    ctx.quadraticCurveTo(world.bridgeX, ctrlY - 2, rightX - 4, BRIDGE_Y - 2);
    ctx.stroke();

    // End knots
    for (const ex of [leftX, rightX]) {
      ctx.fillStyle = '#536D34';
      ctx.beginPath();
      ctx.arc(ex, BRIDGE_Y, 6.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Jade pearls, golden seeds & cursed dark hazard stones
    for (const p of world.pearls) {
      const grad = ctx.createRadialGradient(p.x - 4, p.y - 4, 2, p.x, p.y, p.radius);
      if (p.kind === 'cursed') {
        grad.addColorStop(0, '#6A5B5E');
        grad.addColorStop(0.55, '#2E2326');
        grad.addColorStop(1, '#120C0E');
      } else if (p.kind === 'gold') {
        grad.addColorStop(0, '#FFF4B8');
        grad.addColorStop(0.55, '#F0AF2A');
        grad.addColorStop(1, '#A66612');
      } else {
        grad.addColorStop(0, '#CCF7E3');
        grad.addColorStop(0.55, '#2EA67A');
        grad.addColorStop(1, '#166348');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = p.kind === 'cursed' ? '#E0483E' : p.kind === 'gold' ? '#8A520B' : '#0E4834';
      ctx.lineWidth = p.kind === 'cursed' ? 2.4 : 1.6;
      ctx.stroke();

      if (p.kind === 'cursed') {
        ctx.strokeStyle = '#FF9C94';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(p.x - 4, p.y - 4);
        ctx.lineTo(p.x + 4, p.y + 4);
        ctx.moveTo(p.x + 4, p.y - 4);
        ctx.lineTo(p.x - 4, p.y + 4);
        ctx.stroke();
      } else if (p.bounces > 0) {
        ctx.strokeStyle = p.kind === 'gold' ? 'rgba(240, 175, 42, 0.55)' : 'rgba(46, 166, 122, 0.5)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius + 4 + Math.sin(this.time * 8 + p.id) * 1.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}
