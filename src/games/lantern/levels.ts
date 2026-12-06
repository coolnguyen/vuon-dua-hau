import {
  BAMBOO_PEG_RADIUS,
  BUMPER_PEG_RADIUS,
  LOTUS_PEG_RADIUS,
  WORLD_WIDTH,
} from './constants';

export type PegKind = 'bamboo' | 'lotus' | 'bumper';

export interface PegSpec {
  x: number;
  y: number;
  kind: PegKind;
  radius: number;
  moveAmpX?: number;
  moveSpeed?: number;
  movePhase?: number;
}

const CX = WORLD_WIDTH / 2;

function peg(
  x: number,
  y: number,
  kind: PegKind,
  motion?: { ampX: number; speed: number; phase?: number },
): PegSpec {
  const radius =
    kind === 'lotus'
      ? LOTUS_PEG_RADIUS
      : kind === 'bumper'
        ? BUMPER_PEG_RADIUS
        : BAMBOO_PEG_RADIUS;
  return {
    x,
    y,
    kind,
    radius,
    moveAmpX: motion?.ampX ?? 0,
    moveSpeed: motion?.speed ?? 0,
    movePhase: motion?.phase ?? 0,
  };
}

export function generateStagePegs(stageIndex: number): PegSpec[] {
  const idx = ((stageIndex % 5) + 5) % 5;
  const specs: PegSpec[] = [];

  if (idx === 0) {
    // Stage 1 — Vườn Trăng Non: Gentle double lotus arch + 2 mossy bounce pads (10 lotus)
    for (let i = -3; i <= 3; i++) {
      const angle = i * 0.27;
      const x = CX + Math.sin(angle) * 168;
      const y = 185 + Math.cos(angle) * 42;
      specs.push(peg(x, y, Math.abs(i) % 2 === 1 ? 'lotus' : 'bamboo'));
    }

    // Inner lotus crescent
    for (let i = -2; i <= 2; i++) {
      const x = CX + i * 68;
      const y = 290 + Math.abs(i) * 18;
      specs.push(peg(x, y, i === 0 ? 'bumper' : 'lotus'));
    }

    // Mid-low bamboo lattice with flanking lotus lanterns
    for (let i = -3; i <= 3; i++) {
      const x = CX + i * 58;
      const y = 392 - Math.abs(i) * 14;
      const kind: PegKind = Math.abs(i) === 2 ? 'lotus' : 'bamboo';
      specs.push(peg(x, y, kind));
    }

    // Bottom flanking bounce mushrooms + 2 corner bamboo deflectors
    specs.push(peg(CX - 118, 466, 'bumper'));
    specs.push(peg(CX + 118, 466, 'bumper'));
    specs.push(peg(CX - 48, 474, 'lotus'));
    specs.push(peg(CX + 48, 474, 'lotus'));
    specs.push(peg(CX - 176, 336, 'bamboo'));
    specs.push(peg(CX + 176, 336, 'bamboo'));
  } else if (idx === 1) {
    // Stage 2 — Cầu Tre Đêm: Twin bamboo chevron funnels + gentle swaying center row (12 lotus)
    for (let i = 0; i < 4; i++) {
      const y = 165 + i * 44;
      const offset = 62 + i * 38;
      specs.push(peg(CX - offset, y, i === 1 || i === 3 ? 'lotus' : 'bamboo'));
      specs.push(peg(CX + offset, y, i === 1 || i === 3 ? 'lotus' : 'bamboo'));
    }

    // Center swaying lantern bridge
    specs.push(peg(CX - 66, 266, 'lotus', { ampX: 28, speed: 1.35, phase: 0 }));
    specs.push(peg(CX + 66, 266, 'lotus', { ampX: 28, speed: 1.35, phase: Math.PI }));
    specs.push(peg(CX, 206, 'bumper'));

    // Lower inverted V funnel leading into the pond
    for (let i = -3; i <= 3; i++) {
      const x = CX + i * 56;
      const y = 364 + Math.abs(i) * 20;
      specs.push(peg(x, y, Math.abs(i) === 1 || Math.abs(i) === 3 ? 'lotus' : 'bamboo'));
    }

    // Lower lotus & moss rebounders
    specs.push(peg(CX - 94, 466, 'bumper'));
    specs.push(peg(CX + 94, 466, 'bumper'));
    specs.push(peg(CX, 452, 'lotus'));
    specs.push(peg(CX, 326, 'lotus'));
  } else if (idx === 2) {
    // Stage 3 — Đầm Sen Nảy Sương: Circular lotus mandala + 3 central moss bumpers (14 lotus)
    const outerR = 148;
    const outerCount = 12;
    for (let i = 0; i < outerCount; i++) {
      const a = (Math.PI * 2 * i) / outerCount - Math.PI / 2;
      const x = CX + Math.cos(a) * outerR;
      const y = 324 + Math.sin(a) * outerR * 0.96;
      specs.push(peg(x, y, i % 2 === 0 ? 'lotus' : 'bamboo'));
    }

    // Inner ring of 6 alternating lotus + moss bumpers
    const innerR = 72;
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI * 2 * i) / 6 + Math.PI / 6;
      const x = CX + Math.cos(a) * innerR;
      const y = 324 + Math.sin(a) * innerR;
      specs.push(peg(x, y, i % 2 === 0 ? 'bumper' : 'lotus'));
    }

    // Center golden lotus core
    specs.push(peg(CX, 324, 'lotus'));

    // Top-side & bottom-side lotus guardians
    specs.push(peg(CX - 172, 204, 'lotus'));
    specs.push(peg(CX + 172, 204, 'lotus'));
    specs.push(peg(CX - 166, 444, 'lotus'));
    specs.push(peg(CX + 166, 444, 'lotus'));
    specs.push(peg(CX - 84, 166, 'bamboo'));
    specs.push(peg(CX + 84, 166, 'bamboo'));
  } else if (idx === 3) {
    // Stage 4 — Tháp Chuông Gió: Cascading pagoda rows with drifting lantern tiers (16 lotus)
    // Tier 1 (top pagoda roof)
    for (let i = -2; i <= 2; i++) {
      specs.push(peg(CX + i * 56, 168 + Math.abs(i) * 14, i % 2 === 0 ? 'lotus' : 'bamboo'));
    }

    // Tier 2 (swaying wind-chime row)
    for (let i = -2; i <= 2; i++) {
      specs.push(
        peg(CX + i * 74, 246, Math.abs(i) === 1 ? 'lotus' : 'bamboo', {
          ampX: 26,
          speed: 1.5,
          phase: 0,
        }),
      );
    }

    // Tier 3 (wide pagoda eaves with dual bumpers)
    specs.push(peg(CX - 166, 316, 'lotus'));
    specs.push(peg(CX - 94, 316, 'bumper'));
    specs.push(peg(CX, 316, 'lotus'));
    specs.push(peg(CX + 94, 316, 'bumper'));
    specs.push(peg(CX + 166, 316, 'lotus'));

    // Tier 4 (counter-swaying lotus lantern bar)
    for (let i = -2; i <= 2; i++) {
      specs.push(
        peg(CX + i * 68, 392, i !== 0 ? 'lotus' : 'bamboo', {
          ampX: 30,
          speed: 1.65,
          phase: Math.PI,
        }),
      );
    }

    // Tier 5 (lower foundation lanterns + rebound bumpers)
    for (let i = -3; i <= 3; i++) {
      const kind: PegKind = Math.abs(i) === 0 || Math.abs(i) === 2 ? 'lotus' : 'bamboo';
      specs.push(peg(CX + i * 58, 466, kind));
    }
    specs.push(peg(CX - 146, 206, 'lotus'));
    specs.push(peg(CX + 146, 206, 'lotus'));
  } else {
    // Stage 5 — Đêm Hội Hoa Đăng: Grand Diamond Constellation + 4 moss bumpers (18 lotus)
    const diamondRows: Array<{ y: number; cols: number; spacing: number; lotusIdx: number[] }> = [
      { y: 158, cols: 3, spacing: 68, lotusIdx: [0, 1, 2] },
      { y: 222, cols: 5, spacing: 68, lotusIdx: [0, 2, 4] },
      { y: 292, cols: 7, spacing: 56, lotusIdx: [0, 1, 3, 5, 6] },
      { y: 362, cols: 5, spacing: 68, lotusIdx: [0, 2, 4] },
      { y: 428, cols: 5, spacing: 62, lotusIdx: [1, 3] },
    ];

    for (let r = 0; r < diamondRows.length; r++) {
      const row = diamondRows[r];
      const startX = CX - ((row.cols - 1) * row.spacing) / 2;
      const sway = r === 1 || r === 3 ? { ampX: 20, speed: 1.45, phase: r * Math.PI } : undefined;
      for (let c = 0; c < row.cols; c++) {
        const isLotus = row.lotusIdx.includes(c);
        specs.push(peg(startX + c * row.spacing, row.y, isLotus ? 'lotus' : 'bamboo', sway));
      }
    }

    // 4 Corner moss bumpers keeping orbs bouncing back into the constellation
    specs.push(peg(CX - 156, 256, 'bumper'));
    specs.push(peg(CX + 156, 256, 'bumper'));
    specs.push(peg(CX - 140, 468, 'bumper'));
    specs.push(peg(CX + 140, 468, 'bumper'));
    specs.push(peg(CX, 480, 'lotus'));
    specs.push(peg(CX - 70, 480, 'lotus'));
    specs.push(peg(CX + 70, 480, 'lotus'));
  }

  return specs;
}
