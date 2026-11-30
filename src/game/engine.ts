import { ArcadeAudio } from './audio';
import {
  ARR_RATE,
  BOARD_COLS,
  BOARD_ROWS,
  DAS_DELAY,
  GamePhase,
  getGravityInterval,
  HARD_DROP_POINTS,
  HIDDEN_ROWS,
  I_KICKS,
  JLSTZ_KICKS,
  LINE_CLEAR_DURATION,
  LINE_CLEAR_NAMES,
  LINE_CLEAR_SCORES,
  LINES_PER_LEVEL,
  LOCK_DELAY,
  MAX_LOCK_RESETS,
  PIECE_THEMES,
  PIECE_TYPES,
  PieceKind,
  SHAPES,
  SOFT_DROP_POINTS,
  SOFT_DROP_RATE,
  TOTAL_ROWS,
} from './constants';

export interface ActivePiece {
  kind: PieceKind;
  x: number;
  y: number;
  rotation: number;
}

export interface Particle {
  x: number; // in grid cell units
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  life: number;
  maxLife: number;
}

export interface DropTrail {
  cells: Array<{ col: number; startRow: number; endRow: number }>;
  color: string;
  life: number;
  maxLife: number;
}

export interface LockFlash {
  cells: Array<{ col: number; row: number }>;
  color: string;
  life: number;
  maxLife: number;
}

export interface FloatingCallout {
  text: string;
  subtext?: string;
  y: number; // visible grid row
  color: string;
  life: number;
  maxLife: number;
}

export interface HighScoreEntry {
  score: number;
  level: number;
  lines: number;
  date: string;
}

export interface HighScoreRecord {
  high_score: number;
  best_level: number;
  best_lines: number;
  history: HighScoreEntry[];
}

export interface HudSnapshot {
  phase: GamePhase;
  score: number;
  highScore: number;
  isNewBest: boolean;
  level: number;
  lines: number;
  tetrises: number;
  holdKind: PieceKind | null;
  holdLocked: boolean;
  nextQueue: PieceKind[];
  leaderboard: HighScoreEntry[];
}

const STORAGE_KEY = 'tetris_arcade_highscores_v1';

function loadHighScoreRecord(): HighScoreRecord {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { high_score: 0, best_level: 1, best_lines: 0, history: [] };
    const parsed = JSON.parse(raw) as Partial<HighScoreRecord>;
    const history = Array.isArray(parsed.history) ? parsed.history.slice(0, 5) : [];
    return {
      high_score: Number(parsed.high_score) || 0,
      best_level: Number(parsed.best_level) || 1,
      best_lines: Number(parsed.best_lines) || 0,
      history,
    };
  } catch {
    return { high_score: 0, best_level: 1, best_lines: 0, history: [] };
  }
}

function saveHighScoreRecord(record: HighScoreRecord): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
  } catch {
    // Ignore quota or storage restriction errors
  }
}

export class TetrisEngine {
  public grid: Array<Array<PieceKind | null>> = [];
  public phase: GamePhase = 'TITLE';
  public activePiece: ActivePiece | null = null;
  public holdKind: PieceKind | null = null;
  public holdLocked = false;

  public score = 0;
  public highScore = 0;
  public isNewBest = false;
  public level = 1;
  public lines = 0;
  public tetrises = 0;
  public combo = -1;
  public leaderboard: HighScoreEntry[] = [];

  // Visual FX state consumed by Canvas renderer
  public clearingRows: number[] = [];
  public clearTimer = 0;
  public particles: Particle[] = [];
  public dropTrails: DropTrail[] = [];
  public lockFlashes: LockFlash[] = [];
  public callouts: FloatingCallout[] = [];
  public shakeTime = 0;
  public shakeDuration = 0.16;
  public shakeIntensity = 0;
  public hitstopTimer = 0;

  private bagQueue: PieceKind[] = [];
  private gravityTimer = 0;
  private lockTimer = 0;
  private lockResets = 0;

  // Held input tracking (separated from edge-triggered actions)
  private heldLeft = false;
  private heldRight = false;
  private heldDown = false;
  private moveDir: -1 | 0 | 1 = 0;
  private dasTimer = 0;
  private arrTimer = 0;
  private softDropTimer = 0;

  // Attract-mode AI timer for live Title Screen backdrop
  private attractStepTimer = 0;
  private attractTarget: { x: number; rotation: number } | null = null;

  private readonly audio: ArcadeAudio;
  private readonly onHudChange: (snapshot: HudSnapshot) => void;

  constructor(audio: ArcadeAudio, onHudChange: (snapshot: HudSnapshot) => void) {
    this.audio = audio;
    this.onHudChange = onHudChange;
    const saved = loadHighScoreRecord();
    this.highScore = saved.high_score;
    this.leaderboard = saved.history;
    this.initAttractMode();
  }

  private createEmptyGrid(): Array<Array<PieceKind | null>> {
    return Array.from({ length: TOTAL_ROWS }, () => Array<PieceKind | null>(BOARD_COLS).fill(null));
  }

  private refillBag(): void {
    const bag: PieceKind[] = [...PIECE_TYPES];
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
    this.bagQueue.push(...bag);
  }

  private ensureQueue(): void {
    while (this.bagQueue.length < 10) {
      this.refillBag();
    }
  }

  private nextFromBag(): PieceKind {
    this.ensureQueue();
    const next = this.bagQueue.shift()!;
    this.ensureQueue();
    return next;
  }

  public getSnapshot(): HudSnapshot {
    this.ensureQueue();
    return {
      phase: this.phase,
      score: this.score,
      highScore: this.highScore,
      isNewBest: this.isNewBest,
      level: this.level,
      lines: this.lines,
      tetrises: this.tetrises,
      holdKind: this.holdKind,
      holdLocked: this.holdLocked,
      nextQueue: this.bagQueue.slice(0, 3),
      leaderboard: [...this.leaderboard],
    };
  }

  public clearLeaderboard(): void {
    this.leaderboard = [];
    this.highScore = this.score;
    saveHighScoreRecord({
      high_score: this.highScore,
      best_level: this.level,
      best_lines: this.lines,
      history: [],
    });
    this.emitHud();
  }

  private emitHud(): void {
    this.onHudChange(this.getSnapshot());
  }

  public initAttractMode(): void {
    this.phase = 'TITLE';
    this.grid = this.createEmptyGrid();
    this.bagQueue = [];
    this.ensureQueue();
    this.holdKind = null;
    this.holdLocked = false;
    this.clearingRows = [];
    this.clearTimer = 0;
    this.particles = [];
    this.dropTrails = [];
    this.lockFlashes = [];
    this.callouts = [];
    this.attractTarget = null;
    this.attractStepTimer = 0;
    this.clearHeldKeys();
    this.audio.stopMusic();

    // Seed a neat low base of neon blocks so the Title Screen immediately looks iconic
    const seedKinds: PieceKind[] = ['I', 'T', 'J', 'L', 'S', 'Z', 'O'];
    for (let r = TOTAL_ROWS - 3; r < TOTAL_ROWS; r++) {
      const gap = (r * 3 + 2) % BOARD_COLS;
      for (let c = 0; c < BOARD_COLS; c++) {
        if (c !== gap && c !== (gap + 1) % BOARD_COLS) {
          this.grid[r][c] = seedKinds[(r + c) % seedKinds.length];
        }
      }
    }

    this.activePiece = { kind: this.nextFromBag(), x: 3, y: 0, rotation: 0 };
    this.emitHud();
  }

  public startNewGame(): void {
    this.audio.unlock();
    this.grid = this.createEmptyGrid();
    this.bagQueue = [];
    this.ensureQueue();

    this.score = 0;
    this.isNewBest = false;
    this.level = 1;
    this.lines = 0;
    this.tetrises = 0;
    this.combo = -1;
    this.holdKind = null;
    this.holdLocked = false;

    this.clearingRows = [];
    this.clearTimer = 0;
    this.particles = [];
    this.dropTrails = [];
    this.lockFlashes = [];
    this.callouts = [];
    this.shakeTime = 0;
    this.shakeIntensity = 0;
    this.hitstopTimer = 0;

    this.gravityTimer = 0;
    this.lockTimer = 0;
    this.lockResets = 0;
    this.clearHeldKeys();

    this.phase = 'PLAYING';
    this.spawnPiece();
    this.audio.startMusic();
    this.emitHud();
  }

  public togglePause(): void {
    if (this.phase === 'PLAYING') {
      this.phase = 'PAUSED';
      this.clearHeldKeys();
      this.audio.pauseMusic();
      this.emitHud();
    } else if (this.phase === 'PAUSED') {
      this.phase = 'PLAYING';
      this.audio.startMusic();
      this.emitHud();
    }
  }

  public pauseIfPlaying(): void {
    if (this.phase === 'PLAYING') {
      this.togglePause();
    }
  }

  public returnToTitle(): void {
    this.initAttractMode();
  }

  public clearHeldKeys(): void {
    this.heldLeft = false;
    this.heldRight = false;
    this.heldDown = false;
    this.moveDir = 0;
    this.dasTimer = 0;
    this.arrTimer = 0;
    this.softDropTimer = 0;
  }

  public getPieceCells(
    piece: ActivePiece,
    dx = 0,
    dy = 0,
    rotation = piece.rotation,
  ): Array<[number, number]> {
    const rot = ((rotation % 4) + 4) % 4;
    return SHAPES[piece.kind][rot].map(([cx, cy]) => [piece.x + dx + cx, piece.y + dy + cy]);
  }

  public isValidPosition(
    piece: ActivePiece,
    dx = 0,
    dy = 0,
    rotation = piece.rotation,
  ): boolean {
    const cells = this.getPieceCells(piece, dx, dy, rotation);
    for (const [col, row] of cells) {
      if (col < 0 || col >= BOARD_COLS || row >= TOTAL_ROWS) return false;
      if (row >= 0 && this.grid[row][col] !== null) return false;
    }
    return true;
  }

  public getGhostY(piece: ActivePiece): number {
    let dy = 0;
    while (this.isValidPosition(piece, 0, dy + 1)) {
      dy++;
    }
    return piece.y + dy;
  }

  private spawnPiece(forcedKind?: PieceKind): void {
    const kind = forcedKind ?? this.nextFromBag();
    const piece: ActivePiece = { kind, x: 3, y: 0, rotation: 0 };
    if (!this.isValidPosition(piece)) {
      this.triggerGameOver();
      return;
    }
    this.activePiece = piece;
    this.gravityTimer = 0;
    this.lockTimer = 0;
    this.lockResets = 0;
    this.emitHud();
  }

  private triggerGameOver(): void {
    this.phase = 'GAME_OVER';
    this.activePiece = null;
    this.clearHeldKeys();
    this.audio.stopMusic();
    this.audio.play('gameOver');
    if (this.score > 0) {
      const entry: HighScoreEntry = {
        score: this.score,
        level: this.level,
        lines: this.lines,
        date: new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      };
      this.leaderboard = [...this.leaderboard, entry]
        .sort((a, b) => b.score - a.score)
        .slice(0, 5);
    }
    this.highScore = Math.max(this.highScore, this.score);
    saveHighScoreRecord({
      high_score: this.highScore,
      best_level: this.level,
      best_lines: this.lines,
      history: this.leaderboard,
    });
    this.emitHud();
  }

  private persistBestIfNeeded(): void {
    if (this.score > this.highScore || this.isNewBest) {
      this.highScore = Math.max(this.highScore, this.score);
      saveHighScoreRecord({
        high_score: this.highScore,
        best_level: this.level,
        best_lines: this.lines,
        history: this.leaderboard,
      });
    }
  }

  private addScore(points: number): void {
    if (points <= 0) return;
    this.score += points;
    if (this.score > this.highScore) {
      this.highScore = this.score;
      this.isNewBest = true;
    }
    this.emitHud();
  }

  private resetLockIfGrounded(): void {
    if (
      this.activePiece &&
      !this.isValidPosition(this.activePiece, 0, 1) &&
      this.lockResets < MAX_LOCK_RESETS
    ) {
      this.lockTimer = 0;
      this.lockResets++;
    }
  }

  // --- Player Input API ---

  public setLeftHeld(held: boolean): void {
    this.heldLeft = held;
    if (held) {
      this.moveDir = -1;
      this.dasTimer = 0;
      this.arrTimer = 0;
      this.moveHorizontal(-1);
    } else if (this.moveDir === -1) {
      this.moveDir = this.heldRight ? 1 : 0;
      this.dasTimer = 0;
      this.arrTimer = 0;
    }
  }

  public setRightHeld(held: boolean): void {
    this.heldRight = held;
    if (held) {
      this.moveDir = 1;
      this.dasTimer = 0;
      this.arrTimer = 0;
      this.moveHorizontal(1);
    } else if (this.moveDir === 1) {
      this.moveDir = this.heldLeft ? -1 : 0;
      this.dasTimer = 0;
      this.arrTimer = 0;
    }
  }

  public setDownHeld(held: boolean): void {
    this.heldDown = held;
    if (held) {
      this.softDropTimer = 0;
      this.softDrop();
    }
  }

  public moveHorizontal(dx: -1 | 1): boolean {
    if (this.phase !== 'PLAYING' || !this.activePiece || this.clearingRows.length > 0) return false;
    if (this.isValidPosition(this.activePiece, dx, 0)) {
      this.activePiece.x += dx;
      this.resetLockIfGrounded();
      this.audio.play('move');
      return true;
    }
    return false;
  }

  public rotate(dir: 1 | -1): boolean {
    if (this.phase !== 'PLAYING' || !this.activePiece || this.clearingRows.length > 0) return false;
    const targetRot = (this.activePiece.rotation + dir + 4) % 4;
    const key = `${this.activePiece.rotation}>${targetRot}`;
    const kicks =
      this.activePiece.kind === 'O'
        ? ([[0, 0]] as const)
        : this.activePiece.kind === 'I'
          ? (I_KICKS[key] ?? [[0, 0]])
          : (JLSTZ_KICKS[key] ?? [[0, 0]]);

    for (const [dx, dy] of kicks) {
      if (this.isValidPosition(this.activePiece, dx, dy, targetRot)) {
        this.activePiece.x += dx;
        this.activePiece.y += dy;
        this.activePiece.rotation = targetRot;
        this.resetLockIfGrounded();
        this.audio.play('rotate');
        return true;
      }
    }
    return false;
  }

  public softDrop(): boolean {
    if (this.phase !== 'PLAYING' || !this.activePiece || this.clearingRows.length > 0) return false;
    if (this.isValidPosition(this.activePiece, 0, 1)) {
      this.activePiece.y += 1;
      this.gravityTimer = 0;
      this.addScore(SOFT_DROP_POINTS);
      this.audio.play('softDrop');
      return true;
    }
    return false;
  }

  public hardDrop(): void {
    if (this.phase !== 'PLAYING' || !this.activePiece || this.clearingRows.length > 0) return;
    const startY = this.activePiece.y;
    const ghostY = this.getGhostY(this.activePiece);
    const dist = ghostY - startY;

    if (dist > 0) {
      this.activePiece.y = ghostY;
      this.addScore(dist * HARD_DROP_POINTS);
      const trailCells = this.getPieceCells(this.activePiece).map(([col, row]) => ({
        col,
        startRow: Math.max(0, row - dist - HIDDEN_ROWS),
        endRow: row - HIDDEN_ROWS,
      }));
      this.dropTrails.push({
        cells: trailCells,
        color: PIECE_THEMES[this.activePiece.kind].core,
        life: 0.19,
        maxLife: 0.19,
      });
    }

    this.triggerShake(4.2, 0.11);
    this.audio.play('hardDrop');
    this.lockActivePiece();
  }

  public holdPiece(): void {
    if (
      this.phase !== 'PLAYING' ||
      !this.activePiece ||
      this.holdLocked ||
      this.clearingRows.length > 0
    ) {
      return;
    }
    const currentKind = this.activePiece.kind;
    if (this.holdKind === null) {
      this.holdKind = currentKind;
      this.spawnPiece();
    } else {
      const swap = this.holdKind;
      this.holdKind = currentKind;
      this.spawnPiece(swap);
    }
    this.holdLocked = true;
    this.audio.play('hold');
    this.emitHud();
  }

  private triggerShake(intensity: number, duration: number): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTime = Math.max(this.shakeTime, duration);
    this.shakeDuration = Math.max(this.shakeDuration, duration);
  }

  private spawnLineParticles(rows: number[]): void {
    for (const row of rows) {
      const visRow = row - HIDDEN_ROWS;
      if (visRow < 0) continue;
      for (let col = 0; col < BOARD_COLS; col++) {
        const kind = this.grid[row][col];
        const color = kind ? PIECE_THEMES[kind].core : '#00E5FF';
        const count = rows.length === 4 ? 7 : 5;
        for (let i = 0; i < count; i++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = 2.5 + Math.random() * 8.5;
          const life = 0.34 + Math.random() * 0.38;
          this.particles.push({
            x: col + 0.5,
            y: visRow + 0.5,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 2.4,
            color,
            size: 0.1 + Math.random() * 0.16,
            life,
            maxLife: life,
          });
        }
      }
    }
    if (this.particles.length > 320) {
      this.particles.splice(0, this.particles.length - 320);
    }
  }

  private lockActivePiece(): void {
    if (!this.activePiece) return;
    const piece = this.activePiece;
    const cells = this.getPieceCells(piece);
    let toppedOut = true;

    const visCells: Array<{ col: number; row: number }> = [];
    for (const [col, row] of cells) {
      if (row >= 0 && row < TOTAL_ROWS && col >= 0 && col < BOARD_COLS) {
        this.grid[row][col] = piece.kind;
        if (row >= HIDDEN_ROWS) {
          toppedOut = false;
          visCells.push({ col, row: row - HIDDEN_ROWS });
        }
      }
    }

    if (visCells.length > 0) {
      this.lockFlashes.push({
        cells: visCells,
        color: PIECE_THEMES[piece.kind].highlight,
        life: 0.16,
        maxLife: 0.16,
      });
    }

    this.activePiece = null;
    this.holdLocked = false;

    if (toppedOut) {
      this.triggerGameOver();
      return;
    }

    const fullRows: number[] = [];
    for (let r = 0; r < TOTAL_ROWS; r++) {
      if (this.grid[r].every((c) => c !== null)) {
        fullRows.push(r);
      }
    }

    if (fullRows.length > 0) {
      this.combo++;
      this.clearingRows = fullRows;
      this.clearTimer = LINE_CLEAR_DURATION;
      this.spawnLineParticles(fullRows);

      const count = fullRows.length;
      const basePoints = (LINE_CLEAR_SCORES[count] ?? 100) * this.level;
      this.addScore(basePoints);

      const avgVisRow =
        fullRows.reduce((sum, r) => sum + (r - HIDDEN_ROWS), 0) / fullRows.length;

      if (count === 4) {
        this.tetrises++;
        this.hitstopTimer = 0.05;
        this.triggerShake(9.5, 0.24);
        this.audio.play('tetris');
      } else {
        this.triggerShake(3.8 + count, 0.14);
        this.audio.play('lineClear');
      }

      const name = LINE_CLEAR_NAMES[count] ?? 'CLEAR';
      this.callouts.push({
        text: name,
        subtext: `+${basePoints.toLocaleString()}${this.combo > 0 ? ` · COMBO ×${this.combo + 1}` : ''}`,
        y: Math.max(3, Math.min(BOARD_ROWS - 3, avgVisRow)),
        color: count === 4 ? '#FFD600' : '#00E5FF',
        life: 1.05,
        maxLife: 1.05,
      });
      this.emitHud();
    } else {
      this.combo = -1;
      this.audio.play('lock');
      this.spawnPiece();
    }
  }

  private finishLineClear(): void {
    const rowSet = new Set(this.clearingRows);
    const count = rowSet.size;
    const remaining = this.grid.filter((_, idx) => !rowSet.has(idx));
    const fresh = Array.from({ length: count }, () =>
      Array<PieceKind | null>(BOARD_COLS).fill(null),
    );
    this.grid = [...fresh, ...remaining];
    this.clearingRows = [];

    if (this.phase === 'PLAYING') {
      this.lines += count;
      const nextLevel = Math.floor(this.lines / LINES_PER_LEVEL) + 1;
      if (nextLevel > this.level) {
        this.level = nextLevel;
        this.audio.play('levelUp');
        this.callouts.push({
          text: `LEVEL ${this.level}`,
          y: 5,
          color: '#FFD600',
          life: 1.15,
          maxLife: 1.15,
        });
      }
      this.persistBestIfNeeded();
      this.spawnPiece();
      this.emitHud();
    } else {
      this.activePiece = { kind: this.nextFromBag(), x: 3, y: 0, rotation: 0 };
      this.attractTarget = null;
    }
  }

  // --- Lightweight Heuristic AI for Live Title Screen Attract Backdrop ---

  private pickAttractPlacement(piece: ActivePiece): { x: number; rotation: number } {
    let bestScore = -Infinity;
    let best = { x: piece.x, rotation: 0 };

    for (let rot = 0; rot < 4; rot++) {
      for (let x = -2; x < BOARD_COLS; x++) {
        const test: ActivePiece = { kind: piece.kind, x, y: 0, rotation: rot };
        if (!this.isValidPosition(test)) continue;
        test.y = this.getGhostY(test);

        // Score placement heuristically: favor low aggregate height, full lines, few holes
        const occupied = new Set<string>();
        let maxHeight = 0;
        for (const [c, r] of this.getPieceCells(test)) {
          occupied.add(`${c},${r}`);
          const h = TOTAL_ROWS - r;
          if (h > maxHeight) maxHeight = h;
        }

        let completeLines = 0;
        for (let r = 0; r < TOTAL_ROWS; r++) {
          let full = true;
          for (let c = 0; c < BOARD_COLS; c++) {
            if (this.grid[r][c] === null && !occupied.has(`${c},${r}`)) {
              full = false;
              break;
            }
          }
          if (full) completeLines++;
        }

        let holes = 0;
        for (let c = 0; c < BOARD_COLS; c++) {
          let seenBlock = false;
          for (let r = 0; r < TOTAL_ROWS; r++) {
            const filled = this.grid[r][c] !== null || occupied.has(`${c},${r}`);
            if (filled) seenBlock = true;
            else if (seenBlock) holes++;
          }
        }

        const evalScore = completeLines * 14 - maxHeight * 1.15 - holes * 5.2 + Math.random() * 0.25;
        if (evalScore > bestScore) {
          bestScore = evalScore;
          best = { x, rotation: rot };
        }
      }
    }
    return best;
  }

  private updateAttractMode(dt: number): void {
    if (this.clearingRows.length > 0) {
      this.clearTimer -= dt;
      if (this.clearTimer <= 0) {
        this.finishLineClear();
      }
      return;
    }

    if (!this.activePiece) {
      this.activePiece = { kind: this.nextFromBag(), x: 3, y: 0, rotation: 0 };
      if (!this.isValidPosition(this.activePiece)) {
        this.initAttractMode();
        return;
      }
      this.attractTarget = null;
    }

    if (!this.attractTarget) {
      this.attractTarget = this.pickAttractPlacement(this.activePiece);
    }

    this.attractStepTimer += dt;
    if (this.attractStepTimer < 0.085) return;
    this.attractStepTimer = 0;

    if (this.activePiece.rotation !== this.attractTarget.rotation) {
      const nextRot = (this.activePiece.rotation + 1) % 4;
      if (this.isValidPosition(this.activePiece, 0, 0, nextRot)) {
        this.activePiece.rotation = nextRot;
      } else {
        this.attractTarget.rotation = this.activePiece.rotation;
      }
      return;
    }

    if (this.activePiece.x < this.attractTarget.x && this.isValidPosition(this.activePiece, 1, 0)) {
      this.activePiece.x++;
      return;
    }
    if (this.activePiece.x > this.attractTarget.x && this.isValidPosition(this.activePiece, -1, 0)) {
      this.activePiece.x--;
      return;
    }

    if (this.isValidPosition(this.activePiece, 0, 1)) {
      this.activePiece.y++;
    } else {
      // Lock silently in attract mode
      for (const [col, row] of this.getPieceCells(this.activePiece)) {
        if (row >= 0 && row < TOTAL_ROWS && col >= 0 && col < BOARD_COLS) {
          this.grid[row][col] = this.activePiece.kind;
        }
      }
      const fullRows: number[] = [];
      for (let r = 0; r < TOTAL_ROWS; r++) {
        if (this.grid[r].every((c) => c !== null)) fullRows.push(r);
      }
      this.activePiece = null;
      this.attractTarget = null;

      if (fullRows.length > 0) {
        this.clearingRows = fullRows;
        this.clearTimer = LINE_CLEAR_DURATION;
        this.spawnLineParticles(fullRows);
      } else {
        // Keep attract board tidy if stack gets tall
        const topOccupied = this.grid.slice(0, 7).some((row) => row.some((c) => c !== null));
        if (topOccupied) {
          this.initAttractMode();
        }
      }
    }
  }

  private updateEffects(dt: number): void {
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      if (this.shakeTime === 0) this.shakeIntensity = 0;
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 15.5 * dt;
      }
    }

    for (let i = this.dropTrails.length - 1; i >= 0; i--) {
      const tr = this.dropTrails[i];
      tr.life -= dt;
      if (tr.life <= 0) this.dropTrails.splice(i, 1);
    }

    for (let i = this.lockFlashes.length - 1; i >= 0; i--) {
      const fl = this.lockFlashes[i];
      fl.life -= dt;
      if (fl.life <= 0) this.lockFlashes.splice(i, 1);
    }

    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i];
      c.life -= dt;
      c.y -= 1.35 * dt;
      if (c.life <= 0) this.callouts.splice(i, 1);
    }
  }

  public update(rawDt: number): void {
    const dt = Math.min(rawDt, 0.05);

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    this.updateEffects(dt);

    if (this.phase === 'TITLE') {
      this.updateAttractMode(dt);
      return;
    }

    if (this.phase !== 'PLAYING') return;

    if (this.clearingRows.length > 0) {
      this.clearTimer -= dt;
      if (this.clearTimer <= 0) {
        this.finishLineClear();
      }
      return;
    }

    if (!this.activePiece) return;

    // Continuous DAS / ARR movement
    if (this.moveDir !== 0) {
      this.dasTimer += dt;
      if (this.dasTimer >= DAS_DELAY) {
        this.arrTimer += dt;
        while (this.arrTimer >= ARR_RATE) {
          this.arrTimer -= ARR_RATE;
          if (!this.moveHorizontal(this.moveDir)) break;
        }
      }
    }

    // Continuous soft drop
    if (this.heldDown) {
      this.softDropTimer += dt;
      while (this.softDropTimer >= SOFT_DROP_RATE) {
        this.softDropTimer -= SOFT_DROP_RATE;
        if (!this.softDrop()) break;
      }
    }

    // Gravity & lock delay
    if (this.isValidPosition(this.activePiece, 0, 1)) {
      this.lockTimer = 0;
      this.gravityTimer += dt;
      const interval = getGravityInterval(this.level);
      while (this.gravityTimer >= interval) {
        this.gravityTimer -= interval;
        if (this.isValidPosition(this.activePiece, 0, 1)) {
          this.activePiece.y += 1;
        } else {
          break;
        }
      }
    } else {
      this.lockTimer += dt;
      if (this.lockTimer >= LOCK_DELAY) {
        this.lockActivePiece();
      }
    }
  }
}
