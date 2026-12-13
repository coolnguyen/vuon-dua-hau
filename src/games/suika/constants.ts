export type GamePhase = 'playing' | 'paused' | 'gameover';

export interface FruitSpec {
  tier: number;
  name: string;
  radius: number;
  mass: number;
  score: number;
  fill: string;
  fillLight: string;
  fillDark: string;
  rimLight: string;
  stroke: string;
  juiceColor: string;
  leafColor?: string;
}

export const WORLD_WIDTH = 400;
export const WORLD_HEIGHT = 560;
export const WALL_THICKNESS = 14;
export const FLOOR_THICKNESS = 16;

export const BOX_LEFT = WALL_THICKNESS;
export const BOX_RIGHT = WORLD_WIDTH - WALL_THICKNESS;
export const BOX_TOP = 84;
export const BOX_BOTTOM = WORLD_HEIGHT - FLOOR_THICKNESS;

export const DANGER_LINE_Y = 128;
export const DROP_Y = 50;

export const GRAVITY = 1510;
export const RESTITUTION = 0.24;
export const WALL_RESTITUTION = 0.28;
export const FRICTION = 0.34;
export const WALL_FRICTION = 0.22;
export const AIR_DAMPING = 0.9975;
export const ANGULAR_DAMPING = 0.996;
export const ROLLING_DAMPING = 0.982;
export const SUBSTEPS = 6;
export const POSITION_ITERATIONS = 3;
export const PENETRATION_SLOP = 0.22;
export const RESTITUTION_SPEED_THRESHOLD = 48;
export const MAX_DT = 0.05;
export const SLEEP_SPEED_THRESHOLD = 8;

// 2nd-order harmonic jelly squash-and-stretch spring tuning
export const JELLY_STIFFNESS = 318;
export const JELLY_DAMPING = 10.1;
export const JELLY_MAX_DEFORM = 0.26;

// Magnetic "Suck & Pop" merge fusion transition
export const MERGE_FUSION_DURATION = 0.112;

export const DROP_COOLDOWN = 0.42;
export const AIM_KEY_SPEED = 360;
export const DANGER_LIMIT_SECONDS = 2.6;
export const DANGER_DECAY_RATE = 1.65;
export const SETTLE_GRACE_TIME = 1.15;
export const COMBO_WINDOW = 1.55;
export const WATERMELON_DOUBLE_BONUS = 200;

export const INITIAL_SHAKE_CHARGES = 2;
export const MAX_SHAKE_CHARGES = 3;
export const SHAKE_CHARGE_SCORE_STEP = 500;
export const SHAKE_COOLDOWN = 0.9;

export const MAX_SPAWN_TIER = 4;
export const MAX_TIER = 10;

export const FRUITS: readonly FruitSpec[] = [
  {
    tier: 0,
    name: 'Anh Đào',
    radius: 15,
    mass: 1.0,
    score: 1,
    fill: '#D93848',
    fillLight: '#FF7A85',
    fillDark: '#921A28',
    rimLight: '#FFB6BD',
    stroke: '#6D111C',
    juiceColor: '#FF5C6C',
    leafColor: '#3A8B4F',
  },
  {
    tier: 1,
    name: 'Dâu Tây',
    radius: 21,
    mass: 1.9,
    score: 3,
    fill: '#E84A52',
    fillLight: '#FF908F',
    fillDark: '#A8222B',
    rimLight: '#FFC2B8',
    stroke: '#7A161D',
    juiceColor: '#FF6B70',
    leafColor: '#379247',
  },
  {
    tier: 2,
    name: 'Nho Tím',
    radius: 28,
    mass: 3.2,
    score: 6,
    fill: '#7F4EC9',
    fillLight: '#B68EF5',
    fillDark: '#4D268A',
    rimLight: '#D8C2FF',
    stroke: '#351763',
    juiceColor: '#9E6FF0',
    leafColor: '#4B8E4D',
  },
  {
    tier: 3,
    name: 'Quýt Ngọt',
    radius: 34,
    mass: 4.8,
    score: 10,
    fill: '#F29824',
    fillLight: '#FFD26A',
    fillDark: '#BE6209',
    rimLight: '#FFE7A3',
    stroke: '#804205',
    juiceColor: '#FFB838',
    leafColor: '#3B8A49',
  },
  {
    tier: 4,
    name: 'Hồng Giòn',
    radius: 42,
    mass: 7.1,
    score: 15,
    fill: '#EC682F',
    fillLight: '#FFA86E',
    fillDark: '#B33B10',
    rimLight: '#FFD0AD',
    stroke: '#7B2508',
    juiceColor: '#FF8647',
    leafColor: '#4B7D2E',
  },
  {
    tier: 5,
    name: 'Táo Đỏ',
    radius: 50,
    mass: 10.2,
    score: 21,
    fill: '#D62D2D',
    fillLight: '#FF7769',
    fillDark: '#8F1313',
    rimLight: '#FFB6A8',
    stroke: '#610C0C',
    juiceColor: '#F54B4B',
    leafColor: '#3C8E47',
  },
  {
    tier: 6,
    name: 'Lê Vàng',
    radius: 58,
    mass: 13.8,
    score: 28,
    fill: '#D2C944',
    fillLight: '#F6F28A',
    fillDark: '#968E1A',
    rimLight: '#FFFCD1',
    stroke: '#625D0F',
    juiceColor: '#E8E05A',
    leafColor: '#478F42',
  },
  {
    tier: 7,
    name: 'Đào Tiên',
    radius: 67,
    mass: 18.4,
    score: 36,
    fill: '#F294A0',
    fillLight: '#FFD2D8',
    fillDark: '#C4596A',
    rimLight: '#FFEBEE',
    stroke: '#8A3846',
    juiceColor: '#FFAEB8',
    leafColor: '#4A9652',
  },
  {
    tier: 8,
    name: 'Dứa Thơm',
    radius: 76,
    mass: 24.0,
    score: 45,
    fill: '#EAB92C',
    fillLight: '#FFE678',
    fillDark: '#AD7B0D',
    rimLight: '#FFF3B8',
    stroke: '#735006',
    juiceColor: '#FFD347',
    leafColor: '#2E7D44',
  },
  {
    tier: 9,
    name: 'Dưa Lưới',
    radius: 85,
    mass: 30.5,
    score: 55,
    fill: '#89BE57',
    fillLight: '#C8EC98',
    fillDark: '#517E2B',
    rimLight: '#E7F9CB',
    stroke: '#35541B',
    juiceColor: '#A9DC72',
    leafColor: '#447A32',
  },
  {
    tier: 10,
    name: 'Dưa Hấu',
    radius: 95,
    mass: 39.0,
    score: 66,
    fill: '#2D8A4E',
    fillLight: '#68C47F',
    fillDark: '#16522B',
    rimLight: '#A8E6B8',
    stroke: '#0E381D',
    juiceColor: '#F04A4A',
    leafColor: '#1E6134',
  },
];
