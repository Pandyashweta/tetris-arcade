"""
renderer.py — Neon block rendering, glow halos, particles, line-clear effects, and popups.
"""

from __future__ import annotations

import math
import random
from dataclasses import dataclass
from typing import Dict, List, Optional, Tuple

import pygame

from board import Board
from pieces import SHAPES, Tetromino
from settings import (
    ACCENT_CYAN,
    ACCENT_GOLD,
    BG_COLOR,
    BOARD_BG,
    BOARD_BORDER,
    BOARD_COLS,
    BOARD_ROWS,
    GRID_LINE,
    HIDDEN_ROWS,
    PANEL_BG,
    PIECE_COLORS,
)


@dataclass
class Particle:
    x: float
    y: float
    vx: float
    vy: float
    color: Tuple[int, int, int]
    size: float
    life: float
    max_life: float


@dataclass
class FloatingText:
    text: str
    x: float
    y: float
    color: Tuple[int, int, int]
    life: float
    max_life: float


@dataclass
class DropTrail:
    cells: List[Tuple[int, int]]
    color: Tuple[int, int, int]
    life: float
    max_life: float


class Renderer:
    """Handles all neon arcade board graphics, glow caching, and visual juice."""

    def __init__(self) -> None:
        self.particles: List[Particle] = []
        self.floating_texts: List[FloatingText] = []
        self.drop_trails: List[DropTrail] = []
        self.shake_timer = 0.0
        self.shake_intensity = 0.0
        self._glow_cache: Dict[Tuple[str, int], pygame.Surface] = {}
        self._popup_font: Optional[pygame.font.Font] = None

    def _get_popup_font(self, size: int) -> pygame.font.Font:
        if self._popup_font is None:
            self._popup_font = pygame.font.SysFont("consolas,dejavusansmono,monospace", size, bold=True)
        return self._popup_font

    def reset_effects(self) -> None:
        self.particles.clear()
        self.floating_texts.clear()
        self.drop_trails.clear()
        self.shake_timer = 0.0
        self.shake_intensity = 0.0

    def trigger_shake(self, intensity: float = 5.0, duration: float = 0.16) -> None:
        self.shake_intensity = max(self.shake_intensity, intensity)
        self.shake_timer = max(self.shake_timer, duration)

    def spawn_line_particles(
        self,
        rows: List[int],
        board: Board,
        board_rect: pygame.Rect,
        cell_size: int,
    ) -> None:
        """Emit neon particle bursts across every cleared row."""
        for row in rows:
            vis_row = row - HIDDEN_ROWS
            if vis_row < 0:
                continue
            for col in range(BOARD_COLS):
                kind = board.grid[row][col]
                color = PIECE_COLORS[kind][0] if kind else ACCENT_CYAN
                cx = board_rect.left + (col + 0.5) * cell_size
                cy = board_rect.top + (vis_row + 0.5) * cell_size
                for _ in range(5):
                    angle = random.uniform(0, math.tau)
                    speed = random.uniform(70, 260)
                    life = random.uniform(0.30, 0.65)
                    self.particles.append(
                        Particle(
                            x=cx,
                            y=cy,
                            vx=math.cos(angle) * speed,
                            vy=math.sin(angle) * speed - 40,
                            color=color,
                            size=random.uniform(2.5, 5.5),
                            life=life,
                            max_life=life,
                        )
                    )

    def spawn_hard_drop_trail(
        self,
        start_y: int,
        end_y: int,
        piece: Tetromino,
    ) -> None:
        """Create a fading vertical neon beam behind a hard-dropped piece."""
        trail_cells: List[Tuple[int, int]] = []
        for col, row in piece.cells():
            vis_end = row - HIDDEN_ROWS
            vis_start = max(0, (row - (end_y - start_y)) - HIDDEN_ROWS)
            for r in range(vis_start, vis_end + 1):
                trail_cells.append((col, r))
        color = PIECE_COLORS[piece.kind][0]
        self.drop_trails.append(DropTrail(cells=trail_cells, color=color, life=0.18, max_life=0.18))

    def spawn_floating_text(
        self,
        text: str,
        x: float,
        y: float,
        color: Tuple[int, int, int] = ACCENT_GOLD,
    ) -> None:
        self.floating_texts.append(
            FloatingText(text=text, x=x, y=y, color=color, life=0.95, max_life=0.95)
        )

    def update(self, dt: float) -> None:
        """Advance particles, trails, screen shake, and floating text."""
        if self.shake_timer > 0:
            self.shake_timer = max(0.0, self.shake_timer - dt)
            if self.shake_timer == 0:
                self.shake_intensity = 0.0

        alive_particles: List[Particle] = []
        for p in self.particles:
            p.life -= dt
            if p.life > 0:
                p.x += p.vx * dt
                p.y += p.vy * dt
                p.vy += 420.0 * dt
                alive_particles.append(p)
        self.particles = alive_particles

        alive_trails: List[DropTrail] = []
        for tr in self.drop_trails:
            tr.life -= dt
            if tr.life > 0:
                alive_trails.append(tr)
        self.drop_trails = alive_trails

        alive_texts: List[FloatingText] = []
        for ft in self.floating_texts:
            ft.life -= dt
            if ft.life > 0:
                ft.y -= 36.0 * dt
                alive_texts.append(ft)
        self.floating_texts = alive_texts

    def _get_glow_surface(self, kind: str, cell_size: int) -> pygame.Surface:
        key = (kind, cell_size)
        if key not in self._glow_cache:
            pad = max(4, cell_size // 3)
            surf = pygame.Surface((cell_size + pad * 2, cell_size + pad * 2), pygame.SRCALPHA)
            core = PIECE_COLORS[kind][0]
            pygame.draw.rect(
                surf,
                (*core, 38),
                pygame.Rect(2, 2, cell_size + pad * 2 - 4, cell_size + pad * 2 - 4),
                border_radius=8,
            )
            pygame.draw.rect(
                surf,
                (*core, 68),
                pygame.Rect(pad // 2, pad // 2, cell_size + pad, cell_size + pad),
                border_radius=6,
            )
            self._glow_cache[key] = surf
        return self._glow_cache[key]

    def draw_block(
        self,
        surface: pygame.Surface,
        x: int,
        y: int,
        size: int,
        kind: str,
        alpha: int = 255,
        glow: bool = True,
    ) -> None:
        """Render a beveled neon arcade tetromino cell with subtle outer bloom."""
        core, hi, lo = PIECE_COLORS[kind]
        if glow and alpha >= 200:
            pad = max(4, size // 3)
            surface.blit(self._get_glow_surface(kind, size), (x - pad, y - pad))

        rect = pygame.Rect(x + 1, y + 1, size - 2, size - 2)
        block_surf = pygame.Surface((rect.width, rect.height), pygame.SRCALPHA)

        # Base neon body
        pygame.draw.rect(block_surf, (*core, alpha), block_surf.get_rect(), border_radius=4)

        # Inner dark sheen for arcade glass depth
        inner = block_surf.get_rect().inflate(-6, -6)
        if inner.width > 2 and inner.height > 2:
            pygame.draw.rect(block_surf, (*lo, min(alpha, 120)), inner, border_radius=2)

        # Top-left specular highlight edge
        pygame.draw.line(block_surf, (*hi, alpha), (3, 2), (rect.width - 4, 2), 2)
        pygame.draw.line(block_surf, (*hi, alpha), (2, 3), (2, rect.height - 4), 2)

        # Bottom-right crisp shadow edge
        pygame.draw.line(block_surf, (*lo, alpha), (3, rect.height - 2), (rect.width - 3, rect.height - 2), 2)
        pygame.draw.line(block_surf, (*lo, alpha), (rect.width - 2, 3), (rect.width - 2, rect.height - 3), 2)

        surface.blit(block_surf, rect.topleft)

    def draw_ghost_block(
        self,
        surface: pygame.Surface,
        x: int,
        y: int,
        size: int,
        kind: str,
    ) -> None:
        """Render the ghost landing indicator outline."""
        core = PIECE_COLORS[kind][0]
        rect = pygame.Rect(x + 2, y + 2, size - 4, size - 4)
        ghost_surf = pygame.Surface((rect.width, rect.height), pygame.SRCALPHA)
        pygame.draw.rect(ghost_surf, (*core, 28), ghost_surf.get_rect(), border_radius=4)
        pygame.draw.rect(ghost_surf, (*core, 165), ghost_surf.get_rect(), width=2, border_radius=4)
        surface.blit(ghost_surf, rect.topleft)

    def draw_board(
        self,
        surface: pygame.Surface,
        board: Board,
        active_piece: Optional[Tetromino],
        board_rect: pygame.Rect,
        cell_size: int,
        clearing_rows: List[int],
        clear_progress: float,
    ) -> None:
        """Render the complete centered playfield, grid, ghost, active piece, and FX."""
        ox, oy = 0, 0
        if self.shake_timer > 0 and self.shake_intensity > 0:
            mag = self.shake_intensity * (self.shake_timer / 0.16)
            ox = int(random.uniform(-mag, mag))
            oy = int(random.uniform(-mag, mag))

        shifted = board_rect.move(ox, oy)

        # Outer cabinet frame & playfield surface
        frame_rect = shifted.inflate(10, 10)
        pygame.draw.rect(surface, PANEL_BG, frame_rect, border_radius=10)
        pygame.draw.rect(surface, BOARD_BG, shifted, border_radius=6)

        # Subtle grid lines
        for c in range(1, BOARD_COLS):
            gx = shifted.left + c * cell_size
            pygame.draw.line(surface, GRID_LINE, (gx, shifted.top), (gx, shifted.bottom), 1)
        for r in range(1, BOARD_ROWS):
            gy = shifted.top + r * cell_size
            pygame.draw.line(surface, GRID_LINE, (shifted.left, gy), (shifted.right, gy), 1)

        # Hard-drop light trails
        for tr in self.drop_trails:
            alpha = int(85 * (tr.life / tr.max_life))
            trail_surf = pygame.Surface((cell_size - 4, cell_size), pygame.SRCALPHA)
            trail_surf.fill((*tr.color, alpha))
            for col, vis_row in tr.cells:
                if 0 <= vis_row < BOARD_ROWS:
                    surface.blit(
                        trail_surf,
                        (shifted.left + col * cell_size + 2, shifted.top + vis_row * cell_size),
                    )

        # Locked board blocks
        clearing_set = set(clearing_rows)
        for row in range(HIDDEN_ROWS, board.rows):
            vis_row = row - HIDDEN_ROWS
            for col in range(BOARD_COLS):
                kind = board.grid[row][col]
                if kind is None:
                    continue
                bx = shifted.left + col * cell_size
                by = shifted.top + vis_row * cell_size
                if row in clearing_set:
                    # Animated neon flash & dissolve sweep
                    flash_surf = pygame.Surface((cell_size - 2, cell_size - 2), pygame.SRCALPHA)
                    flash_alpha = max(0, int(255 * (1.0 - clear_progress)))
                    flash_surf.fill((255, 255, 255, flash_alpha))
                    surface.blit(flash_surf, (bx + 1, by + 1))
                else:
                    self.draw_block(surface, bx, by, cell_size, kind)

        # Ghost & active falling piece (hidden during line-clear freeze)
        if active_piece is not None and not clearing_rows:
            ghost_y = board.get_ghost_y(active_piece)
            dy = ghost_y - active_piece.y
            if dy > 0:
                for col, row in active_piece.cells(dy=dy):
                    vis_row = row - HIDDEN_ROWS
                    if 0 <= vis_row < BOARD_ROWS:
                        self.draw_ghost_block(
                            surface,
                            shifted.left + col * cell_size,
                            shifted.top + vis_row * cell_size,
                            cell_size,
                            active_piece.kind,
                        )

            for col, row in active_piece.cells():
                vis_row = row - HIDDEN_ROWS
                if 0 <= vis_row < BOARD_ROWS:
                    self.draw_block(
                        surface,
                        shifted.left + col * cell_size,
                        shifted.top + vis_row * cell_size,
                        cell_size,
                        active_piece.kind,
                    )

        # Crisp bezel border
        pygame.draw.rect(surface, BOARD_BORDER, frame_rect, width=2, border_radius=10)

        # Particles
        for p in self.particles:
            ratio = max(0.0, p.life / p.max_life)
            radius = max(1, int(p.size * ratio))
            p_surf = pygame.Surface((radius * 2 + 2, radius * 2 + 2), pygame.SRCALPHA)
            pygame.draw.circle(p_surf, (*p.color, int(255 * ratio)), (radius + 1, radius + 1), radius)
            surface.blit(p_surf, (int(p.x) - radius, int(p.y) - radius))

        # Floating action callouts
        popup_font = self._get_popup_font(max(18, cell_size - 8))
        for ft in self.floating_texts:
            ratio = max(0.0, ft.life / ft.max_life)
            txt = popup_font.render(ft.text, True, ft.color)
            txt.set_alpha(int(255 * min(1.0, ratio * 1.4)))
            rect = txt.get_rect(center=(int(ft.x), int(ft.y)))
            surface.blit(txt, rect)

    def draw_mini_piece(
        self,
        surface: pygame.Surface,
        kind: Optional[str],
        box_rect: pygame.Rect,
        dimmed: bool = False,
    ) -> None:
        """Center and draw a tetromino inside a Hold or Next preview box."""
        if kind is None:
            return
        coords = SHAPES[kind][0]
        min_x = min(c[0] for c in coords)
        max_x = max(c[0] for c in coords)
        min_y = min(c[1] for c in coords)
        max_y = max(c[1] for c in coords)
        span_x = max_x - min_x + 1
        span_y = max_y - min_y + 1

        cell = min((box_rect.width - 20) // 4, (box_rect.height - 16) // 3, 24)
        total_w = span_x * cell
        total_h = span_y * cell
        start_x = box_rect.centerx - total_w // 2
        start_y = box_rect.centery - total_h // 2

        alpha = 110 if dimmed else 255
        for cx, cy in coords:
            px = start_x + (cx - min_x) * cell
            py = start_y + (cy - min_y) * cell
            self.draw_block(surface, px, py, cell, kind, alpha=alpha, glow=not dimmed)

    @staticmethod
    def draw_background(surface: pygame.Surface) -> None:
        """Draw clean dark charcoal arcade background with subtle horizon glow."""
        surface.fill(BG_COLOR)
        w, h = surface.get_size()
        glow = pygame.Surface((w, h), pygame.SRCALPHA)
        pygame.draw.ellipse(glow, (0, 229, 255, 12), pygame.Rect(w // 6, -h // 4, (w * 2) // 3, h // 2))
        surface.blit(glow, (0, 0))
