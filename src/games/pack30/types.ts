import type { JuiceSystem } from '../../core/juice';
import type { RngFn } from '../../core/rng';
import type { arcadeAudio } from '../../core/audio';

export const PACK_W = 560;
export const PACK_H = 440;

export type Pack30Category =
  | 'action'
  | 'puzzle'
  | 'strategy'
  | 'rhythm'
  | 'roguelike'
  | 'sim';

export interface Pack30Input {
  keys: ReadonlySet<string>;
  justPressed: ReadonlySet<string>;
  pointerX: number;
  pointerY: number;
  pointerDown: boolean;
  justClicked: boolean;
}

export interface Pack30HudStats {
  score: number;
  combo: number;
  lives: number;
  maxLives: number;
  metricLabel: string;
  metricValue: string;
  dangerText?: string;
}

export interface Pack30BaseState {
  score: number;
  combo: number;
  lives: number;
  maxLives: number;
  over: boolean;
  overReason: string;
  rng: RngFn;
  elapsed: number;
}

export interface Pack30GameDef<S extends Pack30BaseState = Pack30BaseState> {
  id: string;
  number: number; // 1..30
  title: string;
  category: Pack30Category;
  categoryLabel: string;
  difficulty: 'Vừa' | 'Thử thách' | 'Cao thủ';
  rule5s: string;
  twist: string;
  controlsPc: string;
  controlsMobile: string;
  theme: 'dark' | 'light';
  bgHex: string;
  surfaceHex: string;
  borderHex: string;
  accentHex: string;
  textHex: string;
  mutedHex: string;
  /** Which mobile helper buttons to render below canvas on touch screens */
  mobilePad: 'dpad' | 'lr-action' | 'lanes4' | 'lanes5' | 'tap-only' | 'action2';
  actionLabel?: string;
  secondaryLabel?: string;
  init: (rng: RngFn) => S;
  step: (state: S, dt: number, input: Pack30Input, juice: JuiceSystem, audio: typeof arcadeAudio) => void;
  render: (ctx: CanvasRenderingContext2D, state: S, juice: JuiceSystem) => void;
  getHud: (state: S) => Pack30HudStats;
}
