import {
  BOARD_COLS,
  BOARD_ROWS,
  HIDDEN_ROWS,
  LINE_CLEAR_DURATION,
  PIECE_THEMES,
  PieceKind,
  SHAPES,
} from './constants';
import { TetrisEngine } from './engine';

export interface RenderOptions {
  showGhost: boolean;
  showGrid: boolean;
}

function crispRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export function drawBlock(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  kind: PieceKind,
  alpha = 1,
): void {
  const theme = PIECE_THEMES[kind];
  const pad = Math.max(1, Math.round(size * 0.04));
  const bx = x + pad;
  const by = y + pad;
  const bs = size - pad * 2;
  // Crisp minimal 2px corner radius for a tactile, physical tile look
  const radius = Math.min(2.5, Math.max(1.5, size * 0.08));

  ctx.save();
  ctx.globalAlpha = alpha;

  // Solid vibrant tile face
  crispRectPath(ctx, bx, by, bs, bs, radius);
  ctx.fillStyle = theme.core;
  ctx.fill();

  // Subtle physical tile shading (top highlight band + inner crisp face)
  const bevel = Math.max(2, Math.round(size * 0.11));
  if (bs - bevel * 2 > 4) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.fillRect(bx + 1, by + 1, bs - 2, bevel);
    ctx.fillRect(bx + 1, by + 1, bevel, bs - 2);

    ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
    ctx.fillRect(bx + 1, by + bs - bevel - 1, bs - 2, bevel);
    ctx.fillRect(bx + bs - bevel - 1, by + 1, bevel, bs - 2);
  }

  // Crisp subtle edge definition
  crispRectPath(ctx, bx + 0.5, by + 0.5, bs - 1, bs - 1, radius);
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.restore();
}

function drawGhostBlock(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  kind: PieceKind,
): void {
  const theme = PIECE_THEMES[kind];
  const pad = Math.max(2, Math.round(size * 0.07));
  const bx = x + pad;
  const by = y + pad;
  const bs = size - pad * 2;

  ctx.save();
  crispRectPath(ctx, bx, by, bs, bs, 2);
  ctx.fillStyle = theme.core;
  ctx.globalAlpha = 0.08;
  ctx.fill();

  ctx.globalAlpha = 0.55;
  ctx.strokeStyle = theme.core;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();
}

export function renderBoardCanvas(
  ctx: CanvasRenderingContext2D,
  engine: TetrisEngine,
  width: number,
  height: number,
  options: RenderOptions = { showGhost: true, showGrid: true },
): void {
  const cellSize = width / BOARD_COLS;

  ctx.save();
  ctx.clearRect(0, 0, width, height);

  // Decaying micro camera shake on heavy impacts
  if (engine.shakeTime > 0 && engine.shakeIntensity > 0) {
    const decay = engine.shakeTime / Math.max(0.01, engine.shakeDuration);
    const mag = engine.shakeIntensity * decay;
    const ox = (Math.random() * 2 - 1) * mag;
    const oy = (Math.random() * 2 - 1) * mag;
    ctx.translate(ox, oy);
  }

  // Pure matte black playfield
  ctx.fillStyle = '#050505';
  ctx.fillRect(0, 0, width, height);

  // Subtle architectural grid lines
  if (options.showGrid) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let c = 1; c < BOARD_COLS; c++) {
      const gx = Math.round(c * cellSize) + 0.5;
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, height);
    }
    for (let r = 1; r < BOARD_ROWS; r++) {
      const gy = Math.round(r * cellSize) + 0.5;
      ctx.moveTo(0, gy);
      ctx.lineTo(width, gy);
    }
    ctx.stroke();
  }

  // Hard-drop subtle vertical trace
  for (const trail of engine.dropTrails) {
    const ratio = trail.life / trail.maxLife;
    ctx.save();
    for (const seg of trail.cells) {
      const yTop = seg.startRow * cellSize;
      const yBot = (seg.endRow + 1) * cellSize;
      const grad = ctx.createLinearGradient(0, yTop, 0, yBot);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(1, trail.color);
      ctx.globalAlpha = ratio * 0.22;
      ctx.fillStyle = grad;
      ctx.fillRect(seg.col * cellSize + 2, yTop, cellSize - 4, Math.max(0, yBot - yTop));
    }
    ctx.restore();
  }

  // Locked blocks & clean line-clear flash sweep
  const clearingSet = new Set(engine.clearingRows);
  const clearProgress =
    engine.clearingRows.length > 0 ? 1 - engine.clearTimer / LINE_CLEAR_DURATION : 0;

  for (let r = HIDDEN_ROWS; r < engine.grid.length; r++) {
    const visRow = r - HIDDEN_ROWS;
    if (clearingSet.has(r)) {
      const y = visRow * cellSize;
      const flashAlpha = Math.max(0, 1 - clearProgress);
      const shrink = clearProgress * (cellSize * 0.45);
      ctx.save();
      ctx.fillStyle = `rgba(255, 255, 255, ${flashAlpha})`;
      ctx.fillRect(0, y + shrink, width, Math.max(2, cellSize - shrink * 2));
      ctx.restore();
      continue;
    }

    for (let c = 0; c < BOARD_COLS; c++) {
      const kind = engine.grid[r][c];
      if (!kind) continue;
      drawBlock(ctx, c * cellSize, visRow * cellSize, cellSize, kind, 1);
    }
  }

  // Brief impact flash on freshly locked cells
  for (const fl of engine.lockFlashes) {
    const alpha = (fl.life / fl.maxLife) * 0.4;
    ctx.save();
    ctx.fillStyle = '#FFFFFF';
    ctx.globalAlpha = alpha;
    for (const cell of fl.cells) {
      ctx.fillRect(cell.col * cellSize + 1, cell.row * cellSize + 1, cellSize - 2, cellSize - 2);
    }
    ctx.restore();
  }

  // Ghost piece & active falling tetromino
  if (engine.activePiece && engine.clearingRows.length === 0) {
    const piece = engine.activePiece;
    const ghostY = engine.getGhostY(piece);
    const dy = ghostY - piece.y;

    if (options.showGhost && dy > 0 && engine.phase === 'PLAYING') {
      for (const [col, row] of engine.getPieceCells(piece, 0, dy)) {
        const visRow = row - HIDDEN_ROWS;
        if (visRow >= 0 && visRow < BOARD_ROWS) {
          drawGhostBlock(ctx, col * cellSize, visRow * cellSize, cellSize, piece.kind);
        }
      }
    }

    for (const [col, row] of engine.getPieceCells(piece)) {
      const visRow = row - HIDDEN_ROWS;
      if (visRow >= 0 && visRow < BOARD_ROWS) {
        drawBlock(ctx, col * cellSize, visRow * cellSize, cellSize, piece.kind, 1);
      }
    }
  }

  // Crisp square tile-shatter particles on line clears
  for (const p of engine.particles) {
    const ratio = Math.max(0, p.life / p.maxLife);
    const px = p.x * cellSize;
    const py = p.y * cellSize;
    const sz = Math.max(2, p.size * cellSize * 1.4 * ratio);
    ctx.save();
    ctx.globalAlpha = ratio;
    ctx.fillStyle = p.color;
    ctx.fillRect(px - sz / 2, py - sz / 2, sz, sz);
    ctx.restore();
  }

  // Clean high-contrast white callouts
  for (const c of engine.callouts) {
    const ratio = Math.max(0, c.life / c.maxLife);
    const alpha = Math.min(1, ratio * 1.5);
    const cy = c.y * cellSize;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 ${Math.round(cellSize * 0.78)}px "Barlow Condensed", sans-serif`;
    ctx.fillText(c.text, width / 2, cy);

    if (c.subtext) {
      ctx.fillStyle = '#D4D4D4';
      ctx.font = `600 ${Math.round(cellSize * 0.38)}px "JetBrains Mono", monospace`;
      ctx.fillText(c.subtext, width / 2, cy + cellSize * 0.65);
    }
    ctx.restore();
  }

  ctx.restore();
}

export function renderMiniPiece(
  ctx: CanvasRenderingContext2D,
  kind: PieceKind | null,
  width: number,
  height: number,
  dimmed = false,
): void {
  ctx.clearRect(0, 0, width, height);
  if (!kind) return;

  const coords = SHAPES[kind][0];
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [cx, cy] of coords) {
    if (cx < minX) minX = cx;
    if (cx > maxX) maxX = cx;
    if (cy < minY) minY = cy;
    if (cy > maxY) maxY = cy;
  }

  const spanX = maxX - minX + 1;
  const spanY = maxY - minY + 1;
  const cell = Math.min((width - 20) / 4, (height - 16) / 2.2, 26);
  const startX = (width - spanX * cell) / 2;
  const startY = (height - spanY * cell) / 2;

  for (const [cx, cy] of coords) {
    drawBlock(
      ctx,
      startX + (cx - minX) * cell,
      startY + (cy - minY) * cell,
      cell,
      kind,
      dimmed ? 0.32 : 1,
    );
  }
}
