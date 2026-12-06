export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export const WORLD_WIDTH = 480;
export const WORLD_HEIGHT = 620;

export const WALL_PADDING = 18;
export const ARENA_LEFT = WALL_PADDING;
export const ARENA_RIGHT = WORLD_WIDTH - WALL_PADDING;
export const ARENA_TOP = 18;
export const POND_Y = WORLD_HEIGHT - 24;

// Dew-Orb Launcher geometry
export const LAUNCHER_X = WORLD_WIDTH / 2;
export const LAUNCHER_Y = 48;
export const LAUNCH_SPEED = 595;
export const MIN_AIM_ANGLE = 0.24; // radians from +x (down-right)
export const MAX_AIM_ANGLE = Math.PI - 0.24; // radians from +x (down-left)
export const AIM_KEY_SPEED = 1.65; // rad/s

// Ballistics & Ricochet Physics
export const GRAVITY = 560;
export const ORB_RADIUS = 8.5;
export const MAX_ORB_SPEED = 860;
export const WALL_RESTITUTION = 0.84;
export const PEG_RESTITUTION = 0.82;
export const BUMPER_RESTITUTION = 1.24;
export const BUMPER_MIN_LAUNCH_SPEED = 360;
export const SUBSTEPS = 6;
export const MAX_DT = 0.05;

// Peg sizes & Jelly Spring constants
export const BAMBOO_PEG_RADIUS = 11.5;
export const LOTUS_PEG_RADIUS = 13.5;
export const BUMPER_PEG_RADIUS = 17.5;
export const JELLY_STIFFNESS = 340;
export const JELLY_DAMPING = 14.5;

// Paper Boat (Moving Free-Ball Catcher)
export const BOAT_Y = WORLD_HEIGHT - 22;
export const BOAT_WIDTH = 92;
export const BOAT_HEIGHT = 18;
export const BOAT_SPEED_BASE = 92;

// Tactical Abilities
export const INITIAL_ORBS = 10;
export const STAGE_BONUS_ORBS = 2;
export const INITIAL_SPLIT_CHARGES = 1;
export const MAX_SPLIT_CHARGES = 3;
export const SPLIT_COMBO_THRESHOLD = 5;
export const CHIME_PULSE_RADIUS = 88;
export const CHIME_PULSE_LIFT = 175;

// Anti-stall & Dramatic Last-Lantern Slow-Mo
export const STALL_SPEED_THRESHOLD = 36;
export const STALL_TIME_LIMIT = 0.62;
export const DRAMATIC_SLOWMO_RADIUS = 96;
export const DRAMATIC_TIME_SCALE = 0.34;

// Scoring
export const SCORE_BAMBOO_PEG = 15;
export const SCORE_LOTUS_LANTERN = 60;
export const SCORE_MOSS_BUMPER = 25;
export const SCORE_FREE_BOAT_BONUS = 150;
export const SCORE_STAGE_CLEAR_PER_ORB = 120;

export const TOTAL_STAGES = 5;

export interface StageMetadata {
  index: number;
  name: string;
  subtitle: string;
  boatSpeed: number;
}

export const STAGES: readonly StageMetadata[] = [
  {
    index: 0,
    name: 'Vườn Trăng Non',
    subtitle: 'Vòm sen dịu nhẹ và hai nấm rêu bật cao',
    boatSpeed: 88,
  },
  {
    index: 1,
    name: 'Cầu Tre Đêm',
    subtitle: 'Phễu chuông tre dẫn lối qua hai tầng gió',
    boatSpeed: 102,
  },
  {
    index: 2,
    name: 'Đầm Sen Nảy Sương',
    subtitle: 'Vòng hoa sen và bộ ba nấm rêu đẩy ngược',
    boatSpeed: 112,
  },
  {
    index: 3,
    name: 'Tháp Chuông Gió',
    subtitle: 'Các dãy đèn lồng đung đưa giữa tầng mây',
    boatSpeed: 122,
  },
  {
    index: 4,
    name: 'Đêm Hội Hoa Đăng',
    subtitle: 'Chòm đèn hoa sen lớn nhất rừng tre',
    boatSpeed: 132,
  },
];
