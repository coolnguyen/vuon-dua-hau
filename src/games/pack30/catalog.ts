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
import type { Pack30Category, Pack30GameDef } from './types';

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
].sort((a, b) => a.number - b.number);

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
