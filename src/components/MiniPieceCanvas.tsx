import { useEffect, useRef } from 'react';
import { PieceKind } from '../game/constants';
import { renderMiniPiece } from '../game/renderer';

interface MiniPieceCanvasProps {
  kind: PieceKind | null;
  width?: number;
  height?: number;
  dimmed?: boolean;
}

export function MiniPieceCanvas({
  kind,
  width = 120,
  height = 68,
  dimmed = false,
}: MiniPieceCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    renderMiniPiece(ctx, kind, width, height, dimmed);
  }, [kind, width, height, dimmed]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width, height }}
      className="block mx-auto"
      aria-label={kind ? `${kind} tetromino preview` : 'Empty piece slot'}
    />
  );
}
