"""
game.py — Core TetrisGame state machine, 60 FPS loop, DAS/ARR controls, and scoring.
"""

from __future__ import annotations

from typing import List, Optional

import pygame

from assets.sound_gen import SoundManager
from board import Board
from pieces import BagRandomizer, Tetromino
from renderer import Renderer
from settings import (
    ACCENT_CYAN,
    ACCENT_GOLD,
    ARR_RATE,
    BOARD_COLS,
    BOARD_ROWS,
    DAS_DELAY,
    FPS,
    HARD_DROP_POINTS,
    LINE_CLEAR_DURATION,
    LINE_CLEAR_NAMES,
    LINE_CLEAR_SCORES,
    LINES_PER_LEVEL,
    LOCK_DELAY,
    MAX_LOCK_RESETS,
    MIN_WINDOW_HEIGHT,
    MIN_WINDOW_WIDTH,
    SOFT_DROP_POINTS,
    SOFT_DROP_RATE,
    TITLE,
    WINDOW_HEIGHT,
    WINDOW_WIDTH,
    get_gravity_interval,
)
from ui import UIManager, load_high_score, save_high_score


class TetrisGame:
    """Orchestrates the Pygame window, game loop, input handling, and state transitions."""

    def __init__(self) -> None:
        pygame.init()
        pygame.display.set_caption(TITLE)
        self.screen = pygame.display.set_mode(
            (WINDOW_WIDTH, WINDOW_HEIGHT),
            pygame.RESIZABLE,
        )
        self.clock = pygame.time.Clock()
        self.running = True

        self.board = Board()
        self.bag = BagRandomizer()
        self.renderer = Renderer()
        self.ui = UIManager()
        self.sound = SoundManager()

        self.state = "START"  # START | PLAYING | PAUSED | GAME_OVER
        self.score = 0
        self.display_score = 0.0
        self.high_score = load_high_score()
        self.is_new_best = False
        self.level = 1
        self.lines = 0

        self.active_piece: Optional[Tetromino] = None
        self.hold_kind: Optional[str] = None
        self.hold_locked = False

        # Timers
        self.gravity_timer = 0.0
        self.lock_timer = 0.0
        self.lock_resets = 0
        self.clearing_rows: List[int] = []
        self.clear_timer = 0.0

        # Horizontal DAS/ARR & soft drop tracking
        self.move_dir = 0
        self.das_timer = 0.0
        self.arr_timer = 0.0
        self.soft_drop_timer = 0.0

    def _compute_board_layout(self) -> tuple[pygame.Rect, int]:
        """Compute responsive centered playfield rect and cell size for current window."""
        w, h = self.screen.get_size()
        max_cell_h = (h - 72) // BOARD_ROWS
        max_cell_w = (w - 440) // BOARD_COLS
        cell_size = max(20, min(36, max_cell_h, max_cell_w))
        board_w = cell_size * BOARD_COLS
        board_h = cell_size * BOARD_ROWS
        rect = pygame.Rect((w - board_w) // 2, (h - board_h) // 2, board_w, board_h)
        return rect, cell_size

    def start_new_game(self) -> None:
        """Reset all state for a fresh run without closing the application."""
        self.board.reset()
        self.bag = BagRandomizer()
        self.renderer.reset_effects()

        self.score = 0
        self.display_score = 0.0
        self.is_new_best = False
        self.level = 1
        self.lines = 0
        self.hold_kind = None
        self.hold_locked = False

        self.gravity_timer = 0.0
        self.lock_timer = 0.0
        self.lock_resets = 0
        self.clearing_rows = []
        self.clear_timer = 0.0
        self.move_dir = 0
        self.das_timer = 0.0
        self.arr_timer = 0.0
        self.soft_drop_timer = 0.0

        self.state = "PLAYING"
        self._spawn_next_piece()
        self.sound.start_music()

    def _spawn_next_piece(self, kind: Optional[str] = None) -> None:
        piece_kind = kind if kind is not None else self.bag.next_piece()
        spawn = Tetromino(piece_kind, x=3, y=0)
        if not self.board.is_valid_position(spawn):
            self._trigger_game_over()
            return
        self.active_piece = spawn
        self.gravity_timer = 0.0
        self.lock_timer = 0.0
        self.lock_resets = 0

    def _trigger_game_over(self) -> None:
        self.state = "GAME_OVER"
        self.active_piece = None
        self.sound.stop_music()
        self.sound.play("game_over")
        if self.score > self.high_score:
            self.high_score = self.score
            self.is_new_best = True
            save_high_score(self.high_score, self.level, self.lines)

    def _add_score(self, points: int) -> None:
        self.score += points
        if self.score > self.high_score:
            self.high_score = self.score
            self.is_new_best = True

    def _reset_lock_if_grounded(self) -> None:
        if (
            self.active_piece is not None
            and not self.board.is_valid_position(self.active_piece, dy=1)
            and self.lock_resets < MAX_LOCK_RESETS
        ):
            self.lock_timer = 0.0
            self.lock_resets += 1

    def _move_horizontal(self, dx: int) -> bool:
        if self.active_piece is None or self.clearing_rows:
            return False
        if self.board.is_valid_position(self.active_piece, dx=dx):
            self.active_piece.x += dx
            self._reset_lock_if_grounded()
            self.sound.play("move")
            return True
        return False

    def _rotate(self, direction: int) -> None:
        if self.active_piece is None or self.clearing_rows:
            return
        if self.board.try_rotate(self.active_piece, direction):
            self._reset_lock_if_grounded()
            self.sound.play("rotate")

    def _soft_drop(self) -> None:
        if self.active_piece is None or self.clearing_rows:
            return
        if self.board.is_valid_position(self.active_piece, dy=1):
            self.active_piece.y += 1
            self._add_score(SOFT_DROP_POINTS)
            self.gravity_timer = 0.0
            self.sound.play("soft_drop")

    def _hard_drop(self) -> None:
        if self.active_piece is None or self.clearing_rows:
            return
        start_y = self.active_piece.y
        ghost_y = self.board.get_ghost_y(self.active_piece)
        dist = ghost_y - start_y
        if dist > 0:
            self.active_piece.y = ghost_y
            self._add_score(dist * HARD_DROP_POINTS)
            self.renderer.spawn_hard_drop_trail(start_y, ghost_y, self.active_piece)
        self.renderer.trigger_shake(intensity=4.0, duration=0.11)
        self.sound.play("hard_drop")
        self._lock_active_piece()

    def _hold_piece(self) -> None:
        if self.active_piece is None or self.hold_locked or self.clearing_rows:
            return
        current_kind = self.active_piece.kind
        if self.hold_kind is None:
            self.hold_kind = current_kind
            self._spawn_next_piece()
        else:
            swap_kind = self.hold_kind
            self.hold_kind = current_kind
            self._spawn_next_piece(swap_kind)
        self.hold_locked = True
        self.sound.play("hold")

    def _lock_active_piece(self) -> None:
        if self.active_piece is None:
            return
        full_rows, topped_out = self.board.lock_piece(self.active_piece)
        self.active_piece = None
        self.hold_locked = False

        if topped_out:
            self._trigger_game_over()
            return

        if full_rows:
            self.clearing_rows = full_rows
            self.clear_timer = LINE_CLEAR_DURATION
            board_rect, cell_size = self._compute_board_layout()
            self.renderer.spawn_line_particles(full_rows, self.board, board_rect, cell_size)
            count = len(full_rows)
            if count == 4:
                self.renderer.trigger_shake(intensity=8.0, duration=0.22)
                self.sound.play("tetris")
            else:
                self.renderer.trigger_shake(intensity=3.5, duration=0.12)
                self.sound.play("line_clear")

            points = LINE_CLEAR_SCORES.get(count, 100) * self.level
            self._add_score(points)
            label = f"{LINE_CLEAR_NAMES.get(count, 'CLEAR')} +{points:,}"
            color = ACCENT_GOLD if count == 4 else ACCENT_CYAN
            self.renderer.spawn_floating_text(label, board_rect.centerx, board_rect.centery - 20, color)
        else:
            self.sound.play("lock")
            self._spawn_next_piece()

    def _finish_line_clear(self) -> None:
        count = len(self.clearing_rows)
        self.board.remove_rows(self.clearing_rows)
        self.clearing_rows = []
        self.lines += count
        new_level = (self.lines // LINES_PER_LEVEL) + 1
        if new_level > self.level:
            self.level = new_level
            self.sound.play("level_up")
            board_rect, _ = self._compute_board_layout()
            self.renderer.spawn_floating_text(f"LEVEL {self.level}", board_rect.centerx, board_rect.top + 80, ACCENT_GOLD)
        if self.is_new_best:
            save_high_score(self.high_score, self.level, self.lines)
        self._spawn_next_piece()

    def _handle_action(self, action: Optional[str]) -> None:
        if action is None:
            return
        if action == "start":
            self.start_new_game()
        elif action == "restart":
            self.start_new_game()
        elif action == "pause" and self.state == "PLAYING":
            self.state = "PAUSED"
        elif action == "resume" and self.state == "PAUSED":
            self.state = "PLAYING"
        elif action == "menu":
            self.state = "START"
            self.sound.stop_music()
        elif action == "toggle_sfx":
            self.sound.toggle_sfx()
        elif action == "toggle_music":
            self.sound.toggle_music()
        elif action == "quit":
            self.running = False

    def _handle_events(self) -> None:
        for event in pygame.event.get():
            if event.type == pygame.QUIT:
                self.running = False
                return

            if event.type == pygame.VIDEORESIZE:
                w = max(MIN_WINDOW_WIDTH, event.w)
                h = max(MIN_WINDOW_HEIGHT, event.h)
                self.screen = pygame.display.set_mode((w, h), pygame.RESIZABLE)
                continue

            if event.type == pygame.MOUSEBUTTONDOWN and event.button == 1:
                self._handle_action(self.ui.handle_click(event.pos))
                continue

            if event.type == pygame.KEYDOWN:
                key = event.key

                if self.state == "START":
                    if key in (pygame.K_RETURN, pygame.K_SPACE):
                        self.start_new_game()
                    elif key == pygame.K_ESCAPE:
                        self.running = False
                    continue

                if self.state == "GAME_OVER":
                    if key in (pygame.K_RETURN, pygame.K_SPACE, pygame.K_r):
                        self.start_new_game()
                    elif key == pygame.K_ESCAPE:
                        self.state = "START"
                    continue

                if key in (pygame.K_p, pygame.K_ESCAPE):
                    self.state = "PAUSED" if self.state == "PLAYING" else "PLAYING"
                    continue

                if key == pygame.K_r:
                    self.start_new_game()
                    continue

                if self.state != "PLAYING":
                    continue

                if key == pygame.K_LEFT:
                    self.move_dir = -1
                    self.das_timer = 0.0
                    self.arr_timer = 0.0
                    self._move_horizontal(-1)
                elif key == pygame.K_RIGHT:
                    self.move_dir = 1
                    self.das_timer = 0.0
                    self.arr_timer = 0.0
                    self._move_horizontal(1)
                elif key == pygame.K_DOWN:
                    self.soft_drop_timer = 0.0
                    self._soft_drop()
                elif key in (pygame.K_UP, pygame.K_x):
                    self._rotate(1)
                elif key == pygame.K_z:
                    self._rotate(-1)
                elif key == pygame.K_SPACE:
                    self._hard_drop()
                elif key in (pygame.K_c, pygame.K_LSHIFT, pygame.K_RSHIFT):
                    self._hold_piece()

            elif event.type == pygame.KEYUP:
                keys = pygame.key.get_pressed()
                if event.key == pygame.K_LEFT and self.move_dir == -1:
                    self.move_dir = 1 if keys[pygame.K_RIGHT] else 0
                    self.das_timer = 0.0
                elif event.key == pygame.K_RIGHT and self.move_dir == 1:
                    self.move_dir = -1 if keys[pygame.K_LEFT] else 0
                    self.das_timer = 0.0

    def _update(self, dt: float) -> None:
        # Smoothly animate displayed score toward actual score
        if self.display_score < self.score:
            diff = self.score - self.display_score
            self.display_score = min(float(self.score), self.display_score + max(diff * 12.0, 120.0) * dt)

        self.renderer.update(dt)

        if self.state != "PLAYING":
            return

        # Line-clear animation freeze phase
        if self.clearing_rows:
            self.clear_timer -= dt
            if self.clear_timer <= 0.0:
                self._finish_line_clear()
            return

        if self.active_piece is None:
            return

        # Continuous held movement (DAS / ARR)
        keys = pygame.key.get_pressed()
        if self.move_dir != 0:
            self.das_timer += dt
            if self.das_timer >= DAS_DELAY:
                self.arr_timer += dt
                while self.arr_timer >= ARR_RATE:
                    self.arr_timer -= ARR_RATE
                    if not self._move_horizontal(self.move_dir):
                        break

        # Continuous soft drop
        if keys[pygame.K_DOWN]:
            self.soft_drop_timer += dt
            while self.soft_drop_timer >= SOFT_DROP_RATE:
                self.soft_drop_timer -= SOFT_DROP_RATE
                self._soft_drop()

        # Gravity & lock delay
        if self.board.is_valid_position(self.active_piece, dy=1):
            self.lock_timer = 0.0
            self.gravity_timer += dt
            interval = get_gravity_interval(self.level)
            while self.gravity_timer >= interval:
                self.gravity_timer -= interval
                if self.board.is_valid_position(self.active_piece, dy=1):
                    self.active_piece.y += 1
                else:
                    break
        else:
            self.lock_timer += dt
            if self.lock_timer >= LOCK_DELAY:
                self._lock_active_piece()

    def _render(self) -> None:
        Renderer.draw_background(self.screen)
        board_rect, cell_size = self._compute_board_layout()
        clear_progress = (
            1.0 - (self.clear_timer / LINE_CLEAR_DURATION) if self.clearing_rows else 0.0
        )

        self.renderer.draw_board(
            self.screen,
            self.board,
            self.active_piece,
            board_rect,
            cell_size,
            self.clearing_rows,
            clear_progress,
        )

        mouse_pos = pygame.mouse.get_pos()
        self.ui.draw_hud(
            self.screen,
            self.renderer,
            board_rect,
            int(self.display_score),
            self.high_score,
            self.level,
            self.lines,
            self.hold_kind,
            self.hold_locked,
            self.bag.peek(3),
            not self.sound.sfx_muted,
            not self.sound.music_muted,
            mouse_pos,
            self.state,
        )

        if self.state in ("START", "PAUSED", "GAME_OVER"):
            self.ui.draw_overlay(
                self.screen,
                self.state,
                self.score,
                self.high_score,
                self.level,
                self.lines,
                self.is_new_best,
                mouse_pos,
            )

        pygame.display.flip()

    def run(self) -> None:
        """Main fixed-cap 60 FPS game loop."""
        while self.running:
            dt = min(self.clock.tick(FPS) / 1000.0, 0.05)
            self._handle_events()
            self._update(dt)
            self._render()

        if self.is_new_best:
            save_high_score(self.high_score, self.level, self.lines)
        pygame.quit()
