import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  Info,
  Pause,
  Play,
  Repeat2,
  RotateCcw,
  RotateCw,
  Settings,
  Trophy,
  X,
} from 'lucide-react';
import { MiniPieceCanvas } from './components/MiniPieceCanvas';
import { TetrisLogo } from './components/TetrisLogo';
import { ArcadeAudio } from './game/audio';
import { HudSnapshot, TetrisEngine } from './game/engine';
import { renderBoardCanvas, RenderOptions } from './game/renderer';

type ActiveDialog = 'HIGH_SCORES' | 'SETTINGS' | 'HOW_TO_PLAY' | null;

function useAnimatedScore(target: number): number {
  const [displayed, setDisplayed] = useState(target);
  const currentRef = useRef(target);

  useEffect(() => {
    if (target === 0) {
      currentRef.current = 0;
      setDisplayed(0);
      return;
    }

    let rafId = 0;
    const step = () => {
      const diff = target - currentRef.current;
      if (Math.abs(diff) < 1) {
        currentRef.current = target;
        setDisplayed(target);
        return;
      }
      currentRef.current += diff * 0.24;
      setDisplayed(Math.round(currentRef.current));
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [target]);

  return displayed;
}

function KeyCap({ children }: { children: string }) {
  return (
    <kbd className="inline-flex min-w-[26px] items-center justify-center rounded-[3px] border border-neutral-600 bg-[#0D0D0D] px-1.5 py-0.5 font-mono-tabular text-[11px] font-medium text-white">
      {children}
    </kbd>
  );
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const boardContainerRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<ArcadeAudio | null>(null);
  const engineRef = useRef<TetrisEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>({
    phase: 'TITLE',
    score: 0,
    highScore: 0,
    isNewBest: false,
    level: 1,
    lines: 0,
    tetrises: 0,
    holdKind: null,
    holdLocked: false,
    nextQueue: ['L', 'T', 'I'],
    leaderboard: [],
  });

  const [sfxOn, setSfxOn] = useState(true);
  const [musicOn, setMusicOn] = useState(true);
  const [showGhost, setShowGhost] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [activeDialog, setActiveDialog] = useState<ActiveDialog>(null);

  const renderOptionsRef = useRef<RenderOptions>({ showGhost: true, showGrid: true });
  renderOptionsRef.current = { showGhost, showGrid };

  const activeDialogRef = useRef<ActiveDialog>(null);
  activeDialogRef.current = activeDialog;

  const animatedScore = useAnimatedScore(hud.score);

  // Isolated 60fps simulation & Canvas loop
  useEffect(() => {
    const audio = new ArcadeAudio();
    const engine = new TetrisEngine(audio, (snapshot) => {
      setHud(snapshot);
    });
    audioRef.current = audio;
    engineRef.current = engine;
    setHud(engine.getSnapshot());

    const canvas = canvasRef.current;
    const container = boardContainerRef.current;
    if (!canvas || !container) {
      return () => audio.dispose();
    }

    let logicalW = 0;
    let logicalH = 0;
    let currentDpr = 0;
    let resizeRafId = 0;

    const resizeCanvas = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const maxH = Math.max(240, Math.floor(rect.height - 6));
      const maxW = Math.max(120, Math.floor(rect.width - 6));
      const cell = Math.floor(Math.min(maxW / 10, maxH / 20));
      const nextW = Math.max(180, cell * 10);
      const nextH = nextW * 2;
      const nextDpr = Math.min(window.devicePixelRatio || 1, 2);

      if (nextW === logicalW && nextH === logicalH && nextDpr === currentDpr) {
        return;
      }

      logicalW = nextW;
      logicalH = nextH;
      currentDpr = nextDpr;

      canvas.width = Math.round(logicalW * currentDpr);
      canvas.height = Math.round(logicalH * currentDpr);
      canvas.style.width = `${logicalW}px`;
      canvas.style.height = `${logicalH}px`;

      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(currentDpr, 0, 0, currentDpr, 0, 0);
      }
    };

    const scheduleResize = () => {
      if (resizeRafId) window.cancelAnimationFrame(resizeRafId);
      resizeRafId = window.requestAnimationFrame(() => {
        resizeRafId = 0;
        resizeCanvas();
      });
    };

    resizeCanvas();
    const observer = new ResizeObserver(scheduleResize);
    observer.observe(container);

    let rafId = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;

      engine.update(dt);
      const ctx = canvas.getContext('2d');
      if (ctx && logicalW > 0 && logicalH > 0) {
        renderBoardCanvas(ctx, engine, logicalW, logicalH, renderOptionsRef.current);
      }
      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      if (resizeRafId) window.cancelAnimationFrame(resizeRafId);
      observer.disconnect();
      audio.dispose();
      engineRef.current = null;
      audioRef.current = null;
    };
  }, []);

  // Keyboard bindings & blur safety
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (activeDialogRef.current) {
        if (e.code === 'Escape') {
          setActiveDialog(null);
        }
        return;
      }

      const engine = engineRef.current;
      if (!engine) return;

      const blockedKeys = ['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', 'Space'];
      if (blockedKeys.includes(e.code)) {
        e.preventDefault();
      }

      if (e.repeat) return;

      if (engine.phase === 'TITLE') {
        if (e.code === 'Enter' || e.code === 'Space') {
          engine.startNewGame();
        }
        return;
      }

      if (engine.phase === 'GAME_OVER') {
        if (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyR') {
          engine.startNewGame();
        } else if (e.code === 'Escape') {
          engine.returnToTitle();
        }
        return;
      }

      if (e.code === 'KeyP' || e.code === 'Escape') {
        engine.togglePause();
        return;
      }

      if (e.code === 'KeyR') {
        engine.startNewGame();
        return;
      }

      if (engine.phase !== 'PLAYING') return;

      switch (e.code) {
        case 'ArrowLeft':
          engine.setLeftHeld(true);
          break;
        case 'ArrowRight':
          engine.setRightHeld(true);
          break;
        case 'ArrowDown':
          engine.setDownHeld(true);
          break;
        case 'ArrowUp':
        case 'KeyX':
          engine.rotate(1);
          break;
        case 'KeyZ':
          engine.rotate(-1);
          break;
        case 'Space':
          engine.hardDrop();
          break;
        case 'KeyC':
        case 'ShiftLeft':
        case 'ShiftRight':
          engine.holdPiece();
          break;
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine) return;
      if (e.code === 'ArrowLeft') engine.setLeftHeld(false);
      else if (e.code === 'ArrowRight') engine.setRightHeld(false);
      else if (e.code === 'ArrowDown') engine.setDownHeld(false);
    };

    const handleBlur = () => {
      engineRef.current?.clearHeldKeys();
    };

    window.addEventListener('keydown', handleKeyDown, { passive: false });
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, []);

  const handlePrimaryPlayAction = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (engine.phase === 'PLAYING') {
      engine.togglePause();
    } else if (engine.phase === 'PAUSED') {
      engine.togglePause();
    } else {
      engine.startNewGame();
    }
  }, []);

  const handleRestart = useCallback(() => {
    setActiveDialog(null);
    engineRef.current?.startNewGame();
  }, []);

  const handleOpenDialog = useCallback((dialog: ActiveDialog) => {
    engineRef.current?.pauseIfPlaying();
    setActiveDialog(dialog);
  }, []);

  const handleToggleSfx = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.unlock();
    setSfxOn(audio.toggleSfx());
  }, []);

  const handleToggleMusic = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.unlock();
    setMusicOn(audio.toggleMusic());
  }, []);

  const handleClearLeaderboard = useCallback(() => {
    engineRef.current?.clearLeaderboard();
  }, []);

  const primaryLabel =
    hud.phase === 'PLAYING'
      ? 'Pause'
      : hud.phase === 'PAUSED'
        ? 'Resume'
        : hud.phase === 'GAME_OVER'
          ? 'Play Again'
          : 'Play';

  return (
    <main className="relative flex h-dvh w-screen flex-col items-center justify-center overflow-hidden bg-black text-white select-none p-3 md:p-6">
      {/* Compact Mobile Top Header (visible below md) */}
      <div className="mb-2 flex w-full max-w-md items-center justify-between border-b border-neutral-800 pb-2 text-xs md:hidden">
        <div className="flex items-center gap-3 font-mono-tabular">
          <span className="text-neutral-400">
            Score <strong className="text-white">{animatedScore.toLocaleString()}</strong>
          </span>
          <span aria-hidden="true" className="text-neutral-600">·</span>
          <span className="text-neutral-400">
            Lines <strong className="text-white">{hud.lines}</strong>
          </span>
          <span aria-hidden="true" className="text-neutral-600">·</span>
          <span className="text-neutral-400">
            Lv <strong className="text-white">{hud.level}</strong>
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handlePrimaryPlayAction}
            className="h-9 rounded-[3px] bg-white px-3 text-xs font-semibold text-black"
          >
            {primaryLabel}
          </button>
          <button
            type="button"
            onClick={() => handleOpenDialog('SETTINGS')}
            aria-label="Settings"
            className="flex h-9 w-9 items-center justify-center rounded-[3px] border border-neutral-700 bg-[#0A0A0A] text-white"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* 3-Column Classic-Modern Desktop Layout */}
      <div className="flex min-h-0 w-full max-w-[1040px] flex-1 items-stretch justify-center gap-6 lg:gap-10">
        {/* LEFT COLUMN: Brand Mark + Menu Stack + Subtle Wireframe Block Detail */}
        <aside className="hidden w-56 shrink-0 flex-col justify-between py-2 md:flex lg:w-60">
          <div className="flex flex-col">
            <div className="mb-7 flex justify-center">
              <TetrisLogo className="w-44" />
            </div>

            <nav aria-label="Game menu" className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={handlePrimaryPlayAction}
                className={`flex h-11 w-full items-center gap-3.5 rounded-[4px] px-4 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white whitespace-nowrap cursor-pointer ${
                  hud.phase === 'PLAYING'
                    ? 'border border-white bg-[#121212] text-white hover:bg-[#1C1C1C]'
                    : 'bg-white text-black hover:bg-neutral-200'
                }`}
              >
                {hud.phase === 'PLAYING' ? (
                  <Pause className="h-4 w-4 shrink-0" />
                ) : (
                  <Play className="h-4 w-4 shrink-0 fill-current" />
                )}
                <span>{primaryLabel}</span>
              </button>

              <button
                type="button"
                onClick={() => handleOpenDialog('HIGH_SCORES')}
                className="flex h-11 w-full items-center gap-3.5 rounded-[4px] border border-neutral-800 bg-[#0A0A0A] px-4 text-sm font-medium text-white transition-colors hover:border-neutral-600 hover:bg-[#141414] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white whitespace-nowrap cursor-pointer"
              >
                <Trophy className="h-4 w-4 shrink-0 text-neutral-300" />
                <span>High Scores</span>
              </button>

              <button
                type="button"
                onClick={() => handleOpenDialog('SETTINGS')}
                className="flex h-11 w-full items-center gap-3.5 rounded-[4px] border border-neutral-800 bg-[#0A0A0A] px-4 text-sm font-medium text-white transition-colors hover:border-neutral-600 hover:bg-[#141414] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white whitespace-nowrap cursor-pointer"
              >
                <Settings className="h-4 w-4 shrink-0 text-neutral-300" />
                <span>Settings</span>
              </button>

              <button
                type="button"
                onClick={() => handleOpenDialog('HOW_TO_PLAY')}
                className="flex h-11 w-full items-center gap-3.5 rounded-[4px] border border-neutral-800 bg-[#0A0A0A] px-4 text-sm font-medium text-white transition-colors hover:border-neutral-600 hover:bg-[#141414] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white whitespace-nowrap cursor-pointer"
              >
                <Info className="h-4 w-4 shrink-0 text-neutral-300" />
                <span>How to Play</span>
              </button>

              <button
                type="button"
                onClick={handleRestart}
                className="flex h-11 w-full items-center gap-3.5 rounded-[4px] border border-neutral-800 bg-[#0A0A0A] px-4 text-sm font-medium text-white transition-colors hover:border-neutral-600 hover:bg-[#141414] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="h-4 w-4 shrink-0 text-neutral-300" />
                <span>Restart</span>
              </button>
            </nav>
          </div>

          {/* Subtle architectural wireframe tetromino motif in bottom-left */}
          <div className="pt-4 opacity-50" aria-hidden="true">
            <svg viewBox="0 0 180 124" className="w-36 h-auto" fill="none">
              <g stroke="#262626" strokeWidth="1.5">
                <rect x="2" y="2" width="32" height="32" rx="2" />
                <rect x="2" y="34" width="32" height="32" rx="2" />
                <rect x="34" y="34" width="32" height="32" rx="2" />

                <rect x="74" y="58" width="32" height="32" rx="2" />
                <rect x="42" y="90" width="32" height="32" rx="2" />
                <rect x="74" y="90" width="32" height="32" rx="2" />
                <rect x="106" y="90" width="32" height="32" rx="2" />
              </g>
            </svg>
          </div>
        </aside>

        {/* CENTER COLUMN: Dominant 10x20 Playfield */}
        <div
          ref={boardContainerRef}
          className="relative flex min-h-0 min-w-0 flex-1 items-center justify-center overflow-hidden"
        >
          <div className="relative rounded-[4px] border border-neutral-700 bg-[#050505] p-[2px]">
            <canvas
              ref={canvasRef}
              className="block rounded-[2px]"
              aria-label="Tetris 10 by 20 playfield"
            />

            {/* Minimal Pause Overlay inside board frame */}
            {hud.phase === 'PAUSED' && !activeDialog && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/82 p-6 text-center">
                <h2 className="font-display text-3xl font-bold tracking-wider text-white uppercase">
                  Paused
                </h2>
                <p className="mt-1.5 text-xs text-neutral-400">
                  Press P or Esc to continue
                </p>
                <div className="mt-6 flex w-44 flex-col gap-2">
                  <button
                    type="button"
                    onClick={handlePrimaryPlayAction}
                    className="h-10 w-full rounded-[3px] bg-white text-xs font-semibold text-black transition-colors hover:bg-neutral-200 cursor-pointer"
                  >
                    Resume
                  </button>
                  <button
                    type="button"
                    onClick={handleRestart}
                    className="h-10 w-full rounded-[3px] border border-neutral-700 bg-[#0D0D0D] text-xs font-medium text-white transition-colors hover:border-neutral-500 cursor-pointer"
                  >
                    Restart
                  </button>
                </div>
              </div>
            )}

            {/* Minimal Game Over Overlay inside board frame */}
            {hud.phase === 'GAME_OVER' && !activeDialog && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/86 p-6 text-center">
                <h2 className="font-display text-3xl font-bold tracking-wider text-white uppercase">
                  Game Over
                </h2>
                {hud.isNewBest && hud.score > 0 && (
                  <p className="mt-1 font-mono-tabular text-xs text-neutral-300">
                    New High Score
                  </p>
                )}

                <dl className="mt-5 w-48 space-y-2 border-y border-neutral-800 py-3.5 text-xs">
                  <div className="flex justify-between">
                    <dt className="text-neutral-400">Final Score</dt>
                    <dd className="font-mono-tabular font-bold text-white">
                      {hud.score.toLocaleString()}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-neutral-400">Lines</dt>
                    <dd className="font-mono-tabular font-semibold text-white">{hud.lines}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-neutral-400">Level</dt>
                    <dd className="font-mono-tabular font-semibold text-white">{hud.level}</dd>
                  </div>
                </dl>

                <button
                  type="button"
                  onClick={handleRestart}
                  className="mt-5 h-10 w-48 rounded-[3px] bg-white text-xs font-semibold text-black transition-colors hover:bg-neutral-200 cursor-pointer"
                >
                  Play Again
                </button>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Next, Hold, Score/Lines/Level, Controls (matching screenshot stack) */}
        <aside className="hidden w-56 shrink-0 flex-col justify-between gap-3.5 py-2 md:flex lg:w-60">
          {/* Next Piece Box */}
          <section className="rounded-[4px] border border-neutral-800 bg-[#080808] p-3.5">
            <h2 className="mb-2.5 text-sm font-medium text-white">Next</h2>
            <div className="flex h-[78px] items-center justify-center rounded-[3px] border border-neutral-800 bg-black">
              <MiniPieceCanvas kind={hud.nextQueue[0] ?? null} width={144} height={70} />
            </div>
          </section>

          {/* Hold Piece Box */}
          <section className="rounded-[4px] border border-neutral-800 bg-[#080808] p-3.5">
            <h2 className="mb-2.5 text-sm font-medium text-white">Hold</h2>
            <div className="flex h-[74px] items-center justify-center rounded-[3px] border border-neutral-800 bg-black">
              {hud.holdKind ? (
                <MiniPieceCanvas
                  kind={hud.holdKind}
                  width={144}
                  height={66}
                  dimmed={hud.holdLocked}
                />
              ) : (
                <span className="font-mono-tabular text-lg text-neutral-500">—</span>
              )}
            </div>
          </section>

          {/* Score / Lines / Level Readout */}
          <section className="rounded-[4px] border border-neutral-800 bg-[#080808] px-4 py-3.5">
            <dl className="space-y-2.5 text-sm">
              <div className="flex items-baseline justify-between">
                <dt className="text-neutral-400">Score</dt>
                <dd className="font-mono-tabular text-base font-bold text-white">
                  {animatedScore.toLocaleString()}
                </dd>
              </div>
              <div className="flex items-baseline justify-between">
                <dt className="text-neutral-400">Lines</dt>
                <dd className="font-mono-tabular text-base font-bold text-white">{hud.lines}</dd>
              </div>
              <div className="flex items-baseline justify-between">
                <dt className="text-neutral-400">Level</dt>
                <dd className="font-mono-tabular text-base font-bold text-white">{hud.level}</dd>
              </div>
            </dl>
          </section>

          {/* Controls Legend */}
          <section className="flex-1 rounded-[4px] border border-neutral-800 bg-[#080808] p-3.5">
            <h2 className="mb-3 text-sm font-medium text-white">Controls</h2>
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex w-16 justify-center gap-1">
                  <KeyCap>←</KeyCap>
                  <KeyCap>→</KeyCap>
                </div>
                <span className="flex-1 text-neutral-300">Move</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex w-16 justify-center">
                  <KeyCap>↑</KeyCap>
                </div>
                <span className="flex-1 text-neutral-300">Rotate</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex w-16 justify-center">
                  <KeyCap>↓</KeyCap>
                </div>
                <span className="flex-1 text-neutral-300">Soft Drop</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex w-16 justify-center">
                  <KeyCap>Space</KeyCap>
                </div>
                <span className="flex-1 text-neutral-300">Hard Drop</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex w-16 justify-center">
                  <KeyCap>C</KeyCap>
                </div>
                <span className="flex-1 text-neutral-300">Hold</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex w-16 justify-center">
                  <KeyCap>P</KeyCap>
                </div>
                <span className="flex-1 text-neutral-300">Pause</span>
              </div>
            </div>
          </section>
        </aside>
      </div>

      {/* Mobile Touch Controls (below md) */}
      <div className="mt-2.5 grid w-full max-w-sm grid-cols-6 gap-1.5 md:hidden">
        <button
          type="button"
          onPointerDown={() => engineRef.current?.setLeftHeld(true)}
          onPointerUp={() => engineRef.current?.setLeftHeld(false)}
          onPointerLeave={() => engineRef.current?.setLeftHeld(false)}
          aria-label="Move left"
          className="flex h-12 items-center justify-center rounded-[3px] border border-neutral-800 bg-[#0A0A0A] text-white active:bg-neutral-800"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <button
          type="button"
          onPointerDown={() => engineRef.current?.setRightHeld(true)}
          onPointerUp={() => engineRef.current?.setRightHeld(false)}
          onPointerLeave={() => engineRef.current?.setRightHeld(false)}
          aria-label="Move right"
          className="flex h-12 items-center justify-center rounded-[3px] border border-neutral-800 bg-[#0A0A0A] text-white active:bg-neutral-800"
        >
          <ArrowRight className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => engineRef.current?.rotate(1)}
          aria-label="Rotate clockwise"
          className="flex h-12 items-center justify-center rounded-[3px] border border-neutral-800 bg-[#0A0A0A] text-white active:bg-neutral-800"
        >
          <RotateCw className="h-5 w-5" />
        </button>
        <button
          type="button"
          onPointerDown={() => engineRef.current?.setDownHeld(true)}
          onPointerUp={() => engineRef.current?.setDownHeld(false)}
          onPointerLeave={() => engineRef.current?.setDownHeld(false)}
          aria-label="Soft drop"
          className="flex h-12 items-center justify-center rounded-[3px] border border-neutral-800 bg-[#0A0A0A] text-white active:bg-neutral-800"
        >
          <ArrowDown className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => engineRef.current?.hardDrop()}
          aria-label="Hard drop"
          className="flex h-12 items-center justify-center rounded-[3px] bg-white text-black active:bg-neutral-300"
        >
          <ChevronDown className="h-5 w-5 stroke-[2.5]" />
        </button>
        <button
          type="button"
          onClick={() => engineRef.current?.holdPiece()}
          aria-label="Hold piece"
          className="flex h-12 items-center justify-center rounded-[3px] border border-neutral-800 bg-[#0A0A0A] text-white active:bg-neutral-800"
        >
          <Repeat2 className="h-5 w-5" />
        </button>
      </div>

      {/* HIGH SCORES MODAL */}
      {activeDialog === 'HIGH_SCORES' && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/82 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="dialog-high-scores"
        >
          <div className="w-full max-w-md rounded-[4px] border border-neutral-700 bg-[#0A0A0A] p-6">
            <div className="flex items-center justify-between border-b border-neutral-800 pb-3.5">
              <h2 id="dialog-high-scores" className="text-base font-semibold text-white">
                High Scores
              </h2>
              <button
                type="button"
                onClick={() => setActiveDialog(null)}
                aria-label="Close"
                className="flex h-8 w-8 items-center justify-center rounded-[3px] border border-neutral-800 text-neutral-400 hover:border-neutral-600 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4">
              {hud.leaderboard.length === 0 ? (
                <p className="py-8 text-center text-sm text-neutral-400">
                  No completed games yet. Finish a run to record your best score.
                </p>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-neutral-800 text-neutral-400">
                      <th className="py-2 font-medium">#</th>
                      <th className="py-2 font-medium">Score</th>
                      <th className="py-2 font-medium">Lines</th>
                      <th className="py-2 font-medium">Level</th>
                      <th className="py-2 text-right font-medium">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-900 font-mono-tabular">
                    {hud.leaderboard.map((row, idx) => (
                      <tr key={`${row.score}-${idx}`} className="text-white">
                        <td className="py-2.5 text-neutral-400">{idx + 1}</td>
                        <td className="py-2.5 font-bold">{row.score.toLocaleString()}</td>
                        <td className="py-2.5">{row.lines}</td>
                        <td className="py-2.5">{row.level}</td>
                        <td className="py-2.5 text-right text-neutral-400">{row.date}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="mt-5 flex items-center justify-between border-t border-neutral-800 pt-4">
              <button
                type="button"
                onClick={handleClearLeaderboard}
                disabled={hud.leaderboard.length === 0}
                className="text-xs text-neutral-400 hover:text-white disabled:opacity-35 cursor-pointer"
              >
                Reset Scores
              </button>
              <button
                type="button"
                onClick={() => setActiveDialog(null)}
                className="h-9 rounded-[3px] bg-white px-4 text-xs font-semibold text-black hover:bg-neutral-200 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SETTINGS MODAL */}
      {activeDialog === 'SETTINGS' && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/82 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="dialog-settings"
        >
          <div className="w-full max-w-sm rounded-[4px] border border-neutral-700 bg-[#0A0A0A] p-6">
            <div className="flex items-center justify-between border-b border-neutral-800 pb-3.5">
              <h2 id="dialog-settings" className="text-base font-semibold text-white">
                Settings
              </h2>
              <button
                type="button"
                onClick={() => setActiveDialog(null)}
                aria-label="Close"
                className="flex h-8 w-8 items-center justify-center rounded-[3px] border border-neutral-800 text-neutral-400 hover:border-neutral-600 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 divide-y divide-neutral-900 text-sm">
              <div className="flex items-center justify-between py-3">
                <span className="text-neutral-200">Sound Effects</span>
                <button
                  type="button"
                  onClick={handleToggleSfx}
                  className={`h-8 w-16 rounded-[3px] border text-xs font-semibold transition-colors cursor-pointer ${
                    sfxOn
                      ? 'border-white bg-white text-black'
                      : 'border-neutral-700 bg-black text-neutral-400'
                  }`}
                >
                  {sfxOn ? 'On' : 'Off'}
                </button>
              </div>

              <div className="flex items-center justify-between py-3">
                <span className="text-neutral-200">Background Music</span>
                <button
                  type="button"
                  onClick={handleToggleMusic}
                  className={`h-8 w-16 rounded-[3px] border text-xs font-semibold transition-colors cursor-pointer ${
                    musicOn
                      ? 'border-white bg-white text-black'
                      : 'border-neutral-700 bg-black text-neutral-400'
                  }`}
                >
                  {musicOn ? 'On' : 'Off'}
                </button>
              </div>

              <div className="flex items-center justify-between py-3">
                <span className="text-neutral-200">Ghost Piece</span>
                <button
                  type="button"
                  onClick={() => setShowGhost((prev) => !prev)}
                  className={`h-8 w-16 rounded-[3px] border text-xs font-semibold transition-colors cursor-pointer ${
                    showGhost
                      ? 'border-white bg-white text-black'
                      : 'border-neutral-700 bg-black text-neutral-400'
                  }`}
                >
                  {showGhost ? 'On' : 'Off'}
                </button>
              </div>

              <div className="flex items-center justify-between py-3">
                <span className="text-neutral-200">Board Grid Lines</span>
                <button
                  type="button"
                  onClick={() => setShowGrid((prev) => !prev)}
                  className={`h-8 w-16 rounded-[3px] border text-xs font-semibold transition-colors cursor-pointer ${
                    showGrid
                      ? 'border-white bg-white text-black'
                      : 'border-neutral-700 bg-black text-neutral-400'
                  }`}
                >
                  {showGrid ? 'On' : 'Off'}
                </button>
              </div>
            </div>

            <div className="mt-5 flex justify-end border-t border-neutral-800 pt-4">
              <button
                type="button"
                onClick={() => setActiveDialog(null)}
                className="h-9 rounded-[3px] bg-white px-4 text-xs font-semibold text-black hover:bg-neutral-200 cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* HOW TO PLAY MODAL */}
      {activeDialog === 'HOW_TO_PLAY' && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/82 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="dialog-how-to-play"
        >
          <div className="w-full max-w-md rounded-[4px] border border-neutral-700 bg-[#0A0A0A] p-6">
            <div className="flex items-center justify-between border-b border-neutral-800 pb-3.5">
              <h2 id="dialog-how-to-play" className="text-base font-semibold text-white">
                How to Play
              </h2>
              <button
                type="button"
                onClick={() => setActiveDialog(null)}
                aria-label="Close"
                className="flex h-8 w-8 items-center justify-center rounded-[3px] border border-neutral-800 text-neutral-400 hover:border-neutral-600 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-xs leading-relaxed text-neutral-300">
              <p>
                Arrange falling tetrominoes to complete solid horizontal lines. Completed lines clear
                immediately and increase your score. Every 10 lines raises the level and fall speed.
              </p>

              <div className="border-t border-neutral-800 pt-3">
                <h3 className="mb-2 text-xs font-semibold text-white">Scoring</h3>
                <dl className="space-y-1.5 font-mono-tabular">
                  <div className="flex justify-between">
                    <dt className="text-neutral-400">Single Line</dt>
                    <dd className="text-white">100 × Level</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-neutral-400">Double Line</dt>
                    <dd className="text-white">300 × Level</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-neutral-400">Triple Line</dt>
                    <dd className="text-white">500 × Level</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-neutral-400">Tetris (4 Lines)</dt>
                    <dd className="text-white">800 × Level</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-neutral-400">Soft / Hard Drop</dt>
                    <dd className="text-white">1 / 2 pts per cell</dd>
                  </div>
                </dl>
              </div>

              <div className="border-t border-neutral-800 pt-3">
                <h3 className="mb-1.5 text-xs font-semibold text-white">Extra Keys</h3>
                <p className="text-neutral-400">
                  Use <strong className="text-white">Z</strong> to rotate counterclockwise,{' '}
                  <strong className="text-white">X</strong> or <strong className="text-white">↑</strong>{' '}
                  to rotate clockwise, <strong className="text-white">Shift</strong> or{' '}
                  <strong className="text-white">C</strong> to hold, and{' '}
                  <strong className="text-white">R</strong> to restart anytime.
                </p>
              </div>
            </div>

            <div className="mt-5 flex justify-end border-t border-neutral-800 pt-4">
              <button
                type="button"
                onClick={() => setActiveDialog(null)}
                className="h-9 rounded-[3px] bg-white px-4 text-xs font-semibold text-black hover:bg-neutral-200 cursor-pointer"
              >
                Got It
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
