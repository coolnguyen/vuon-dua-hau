export type GamePhase = 'playing' | 'paused' | 'gameover';

export interface StonePalette {
  id: string;
  name: string;
  fillTop: string;
  fillMid: string;
  fillBottom: string;
  stroke: string;
  speckle: string;
  moss?: string;
}

export const WORLD_WIDTH = 440;
export const WORLD_HEIGHT = 600;

export const GROUND_Y = 532;
export const PEDESTAL_WIDTH = 176;
export const PEDESTAL_HEIGHT = 28;
export const PEDESTAL_TOP_Y = GROUND_Y - PEDESTAL_HEIGHT;

export const PIVOT_OFFSET_ABOVE_TOP = 265;
export const ROPE_LENGTH = 112;
export const BASE_SWING_AMPLITUDE = 0.68; // radians (~39 deg)
export const BASE_SWING_SPEED = 2.05; // rad/s
export const GRAVITY = 1640;
export const MAX_DT = 0.05;

export const BASE_STONE_WIDTH = 112;
export const MIN_STONE_WIDTH = 66;
export const WIDE_SLATE_WIDTH = 144;
export const STONE_HEIGHT = 32;
export const WIDE_SLATE_HEIGHT = 26;

export const PERFECT_TOLERANCE_PX = 7.5;
export const STABILITY_OVERHANG_RATIO = 0.78;
export const MAX_LIVES = 3;

export const INITIAL_CALM_CHARGES = 2;
export const MAX_CALM_CHARGES = 3;
export const CALM_DURATION = 4.2;

export const INITIAL_SLATE_CHARGES = 2;
export const MAX_SLATE_CHARGES = 3;

export const BASE_DROP_POINTS = 25;
export const PERFECT_BONUS_POINTS = 35;

export const STONE_PALETTES: readonly StonePalette[] = [
  {
    id: 'granite',
    name: 'Đá Hoa Cương',
    fillTop: '#9AA8AC',
    fillMid: '#79888D',
    fillBottom: '#57656A',
    stroke: '#334045',
    speckle: 'rgba(255,255,255,0.22)',
  },
  {
    id: 'river',
    name: 'Đá Cuội Suối',
    fillTop: '#B7AA98',
    fillMid: '#948673',
    fillBottom: '#6D6050',
    stroke: '#43392E',
    speckle: 'rgba(255,248,235,0.2)',
  },
  {
    id: 'jade',
    name: 'Ngọc Bích Mờ',
    fillTop: '#8FB5A3',
    fillMid: '#68937F',
    fillBottom: '#486E5C',
    stroke: '#274336',
    speckle: 'rgba(225,255,242,0.2)',
    moss: '#5C9D67',
  },
  {
    id: 'slate',
    name: 'Đá Phiến Xám',
    fillTop: '#7B8A96',
    fillMid: '#5B6A77',
    fillBottom: '#3E4C58',
    stroke: '#222C34',
    speckle: 'rgba(220,235,245,0.18)',
  },
  {
    id: 'terracotta',
    name: 'Đá Đỏ Bình Minh',
    fillTop: '#C98A74',
    fillMid: '#A66752',
    fillBottom: '#7B4635',
    stroke: '#4C281C',
    speckle: 'rgba(255,232,218,0.2)',
  },
];

export const WIDE_SLATE_PALETTE: StonePalette = {
  id: 'wide_slate',
  name: 'Phiến Đá Nền',
  fillTop: '#C6B79B',
  fillMid: '#A59373',
  fillBottom: '#7A6B4F',
  stroke: '#4A3F2B',
  speckle: 'rgba(255,250,234,0.26)',
  moss: '#679E68',
};
