import { ACTION_PACK } from './actionPack';
import { EXPANSION_PACK_A } from './expansionPackA';
import { EXPANSION_PACK_B } from './expansionPackB';
import { EXPANSION_PACK_C } from './expansionPackC';
import { EXPANSION_PACK_D } from './expansionPackD';
import { EXPANSION_PACK_E } from './expansionPackE';
import { EXPANSION_PACK_F } from './expansionPackF';
import { PUZZLE_PACK } from './puzzlePack';
import { RHYTHM_PACK } from './rhythmPack';
import { ROGUELIKE_PACK } from './roguelikePack';
import { SIM_PACK } from './simPack';
import { STRATEGY_PACK } from './strategyPack';
import { PACK_H, PACK_W, type Pack30BaseState, type Pack30Category, type Pack30GameDef, type Pack30Input } from './types';

const EMPTY_KEYS: ReadonlySet<string> = new Set<string>();

function sanitizePack30Input(input: Pack30Input): Pack30Input {
  const px = Number.isFinite(input.pointerX)
    ? Math.max(0, Math.min(PACK_W, input.pointerX))
    : PACK_W * 0.5;
  const py = Number.isFinite(input.pointerY)
    ? Math.max(0, Math.min(PACK_H, input.pointerY))
    : PACK_H * 0.5;
  if (px === input.pointerX && py === input.pointerY) return input;
  return {
    ...input,
    pointerX: px,
    pointerY: py,
  };
}

function hardenGameDef<S extends Pack30BaseState>(game: Pack30GameDef<S>): Pack30GameDef<S> {
  const rawStep = game.step;
  const rawRender = game.render;
  return {
    ...game,
    step(state, dt, input, juice, audio) {
      if (!state || state.over || !Number.isFinite(dt) || dt <= 0) return;
      const clampedDt = Math.min(dt, 0.2);
      const safeInput = sanitizePack30Input(input);
      if (clampedDt <= 0.05 + 1e-9) {
        rawStep(state, clampedDt, safeInput, juice, audio);
      } else {
        const substeps = Math.ceil(clampedDt / 0.05);
        const sdt = clampedDt / substeps;
        const followInput: Pack30Input = {
          keys: safeInput.keys,
          justPressed: EMPTY_KEYS,
          pointerX: safeInput.pointerX,
          pointerY: safeInput.pointerY,
          pointerDown: safeInput.pointerDown,
          justClicked: false,
        };
        for (let i = 0; i < substeps; i++) {
          if (state.over) break;
          rawStep(state, sdt, i === 0 ? safeInput : followInput, juice, audio);
        }
      }
      if (!Number.isFinite(state.lives) || state.lives < 0) state.lives = 0;
      if (!Number.isFinite(state.score) || state.score < 0) state.score = 0;
      if (!Number.isFinite(state.combo) || state.combo < 0) state.combo = 0;
    },
    render(ctx, state, juice) {
      ctx.save();
      try {
        rawRender(ctx, state, juice);
      } finally {
        ctx.restore();
      }
    },
  };
}

export const PACK30_GAMES: Pack30GameDef<any>[] = [
  ...ACTION_PACK,
  ...PUZZLE_PACK,
  ...STRATEGY_PACK,
  ...RHYTHM_PACK,
  ...ROGUELIKE_PACK,
  ...SIM_PACK,
  ...EXPANSION_PACK_A,
  ...EXPANSION_PACK_B,
  ...EXPANSION_PACK_C,
  ...EXPANSION_PACK_D,
  ...EXPANSION_PACK_E,
  ...EXPANSION_PACK_F,
]
  .map((g) => hardenGameDef(g))
  .sort((a, b) => a.number - b.number);

const pack30Dict: Record<string, Pack30GameDef<any>> = Object.create(null);
for (const g of PACK30_GAMES) {
  pack30Dict[g.id] = g;
}

export const PACK30_BY_ID: Record<string, Pack30GameDef<any>> = pack30Dict;

export function hasPack30Game(id: string): boolean {
  return typeof id === 'string' && Object.prototype.hasOwnProperty.call(PACK30_BY_ID, id);
}

export function getPack30Game(id: string): Pack30GameDef<any> | undefined {
  return hasPack30Game(id) ? PACK30_BY_ID[id] : undefined;
}

const countCat = (cat: Pack30Category) => PACK30_GAMES.filter((g) => g.category === cat).length;

export const PACK30_CATEGORY_META: { id: Pack30Category; label: string; count: number }[] = [
  { id: 'action', label: 'Hành động', count: countCat('action') },
  { id: 'puzzle', label: 'Giải đố', count: countCat('puzzle') },
  { id: 'strategy', label: 'Chiến thuật', count: countCat('strategy') },
  { id: 'rhythm', label: 'Nhịp điệu', count: countCat('rhythm') },
  { id: 'roguelike', label: 'Roguelike', count: countCat('roguelike') },
  { id: 'sim', label: 'Mô phỏng', count: countCat('sim') },
];
