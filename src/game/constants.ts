export type PieceKind = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L';
export type GamePhase = 'TITLE' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

export interface PieceTheme {
  core: string;
  highlight: string;
  shadow: string;
  glow: string;
}

export const BOARD_COLS = 10;
export const BOARD_ROWS = 20;
export const HIDDEN_ROWS = 2;
export const TOTAL_ROWS = BOARD_ROWS + HIDDEN_ROWS;

export const LINES_PER_LEVEL = 10;
export const SOFT_DROP_POINTS = 1;
export const HARD_DROP_POINTS = 2;

export const LINE_CLEAR_SCORES: Record<number, number> = {
  1: 100,
  2: 300,
  3: 500,
  4: 800,
};

export const LINE_CLEAR_NAMES: Record<number, string> = {
  1: 'SINGLE',
  2: 'DOUBLE',
  3: 'TRIPLE',
  4: 'TETRIS!',
};

export const DAS_DELAY = 0.135;
export const ARR_RATE = 0.038;
export const SOFT_DROP_RATE = 0.036;
export const LOCK_DELAY = 0.5;
export const MAX_LOCK_RESETS = 15;
export const LINE_CLEAR_DURATION = 0.34;

export const PIECE_TYPES: readonly PieceKind[] = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];

export const PIECE_THEMES: Record<PieceKind, PieceTheme> = {
  I: { core: '#00E5FF', highlight: '#9CF9FF', shadow: '#007C91', glow: 'rgba(0, 229, 255, 0.55)' },
  O: { core: '#FFD600', highlight: '#FFF394', shadow: '#9E8200', glow: 'rgba(255, 214, 0, 0.50)' },
  T: { core: '#C04BFF', highlight: '#E8A8FF', shadow: '#6E1EA6', glow: 'rgba(192, 75, 255, 0.55)' },
  S: { core: '#00E676', highlight: '#92FFC8', shadow: '#008543', glow: 'rgba(0, 230, 118, 0.50)' },
  Z: { core: '#FF2E5B', highlight: '#FF9AB0', shadow: '#991130', glow: 'rgba(255, 46, 91, 0.55)' },
  J: { core: '#2979FF', highlight: '#94C0FF', shadow: '#1444A8', glow: 'rgba(41, 121, 255, 0.55)' },
  L: { core: '#FF7A00', highlight: '#FFC485', shadow: '#A64A00', glow: 'rgba(255, 122, 0, 0.52)' },
};

// Standard SRS canonical shapes: 4 rotation states each as [col, row] pairs
export const SHAPES: Record<PieceKind, ReadonlyArray<ReadonlyArray<readonly [number, number]>>> = {
  I: [
    [[0, 1], [1, 1], [2, 1], [3, 1]],
    [[2, 0], [2, 1], [2, 2], [2, 3]],
    [[0, 2], [1, 2], [2, 2], [3, 2]],
    [[1, 0], [1, 1], [1, 2], [1, 3]],
  ],
  O: [
    [[1, 0], [2, 0], [1, 1], [2, 1]],
    [[1, 0], [2, 0], [1, 1], [2, 1]],
    [[1, 0], [2, 0], [1, 1], [2, 1]],
    [[1, 0], [2, 0], [1, 1], [2, 1]],
  ],
  T: [
    [[1, 0], [0, 1], [1, 1], [2, 1]],
    [[1, 0], [1, 1], [2, 1], [1, 2]],
    [[0, 1], [1, 1], [2, 1], [1, 2]],
    [[1, 0], [0, 1], [1, 1], [1, 2]],
  ],
  S: [
    [[1, 0], [2, 0], [0, 1], [1, 1]],
    [[1, 0], [1, 1], [2, 1], [2, 2]],
    [[1, 1], [2, 1], [0, 2], [1, 2]],
    [[0, 0], [0, 1], [1, 1], [1, 2]],
  ],
  Z: [
    [[0, 0], [1, 0], [1, 1], [2, 1]],
    [[2, 0], [1, 1], [2, 1], [1, 2]],
    [[0, 1], [1, 1], [1, 2], [2, 2]],
    [[1, 0], [0, 1], [1, 1], [0, 2]],
  ],
  J: [
    [[0, 0], [0, 1], [1, 1], [2, 1]],
    [[1, 0], [2, 0], [1, 1], [1, 2]],
    [[0, 1], [1, 1], [2, 1], [2, 2]],
    [[1, 0], [1, 1], [0, 2], [1, 2]],
  ],
  L: [
    [[2, 0], [0, 1], [1, 1], [2, 1]],
    [[1, 0], [1, 1], [1, 2], [2, 2]],
    [[0, 1], [1, 1], [2, 1], [0, 2]],
    [[0, 0], [1, 0], [1, 1], [1, 2]],
  ],
};

// SRS wall-kick offsets (dx, dy in screen coordinates where +y is down)
export const JLSTZ_KICKS: Record<string, ReadonlyArray<readonly [number, number]>> = {
  '0>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '1>0': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  '1>2': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  '2>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '2>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  '3>2': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '3>0': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '0>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
};

export const I_KICKS: Record<string, ReadonlyArray<readonly [number, number]>> = {
  '0>1': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
  '1>0': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
  '1>2': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
  '2>1': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
  '2>3': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
  '3>2': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
  '3>0': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
  '0>3': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
};

export function getGravityInterval(level: number): number {
  return Math.max(0.05, 0.8 * Math.pow(0.83, level - 1));
}
