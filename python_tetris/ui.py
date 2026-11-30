"""
ui.py — Arcade HUD, Start/Pause/Game-Over overlays, interactive buttons, and high-score JSON storage.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from typing import Dict, List, Optional, Tuple

import pygame

from renderer import Renderer
from settings import (
    ACCENT_CYAN,
    ACCENT_GOLD,
    BOARD_BORDER,
    DANGER_RED,
    DATA_DIR,
    HIGHSCORE_FILE,
    LINES_PER_LEVEL,
    PANEL_BG,
    TEXT_MUTED,
    TEXT_PRIMARY,
)


def load_high_score() -> int:
    """Read persisted high score from local JSON file."""
    try:
        if HIGHSCORE_FILE.exists():
            data = json.loads(HIGHSCORE_FILE.read_text(encoding="utf-8"))
            return int(data.get("high_score", 0))
    except (OSError, ValueError, TypeError):
        pass
    return 0


def save_high_score(score: int, level: int, lines: int) -> None:
    """Persist new high score record to data/highscores.json."""
    try:
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        payload = {
            "high_score": int(score),
            "best_level": int(level),
            "best_lines": int(lines),
        }
        HIGHSCORE_FILE.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    except OSError:
        pass


@dataclass
class Button:
    rect: pygame.Rect
    label: str
    action: str
    primary: bool = False

    def draw(self, surface: pygame.Surface, font: pygame.font.Font, mouse_pos: Tuple[int, int]) -> None:
        hovered = self.rect.collidepoint(mouse_pos)
        if self.primary:
            bg = (28, 240, 255) if hovered else ACCENT_CYAN
            fg = (11, 13, 18)
            pygame.draw.rect(surface, bg, self.rect, border_radius=8)
        else:
            bg = (34, 42, 60) if hovered else (24, 30, 44)
            fg = TEXT_PRIMARY
            pygame.draw.rect(surface, bg, self.rect, border_radius=8)
            pygame.draw.rect(surface, BOARD_BORDER, self.rect, width=1, border_radius=8)

        text_surf = font.render(self.label, True, fg)
        surface.blit(text_surf, text_surf.get_rect(center=self.rect.center))

    def is_clicked(self, pos: Tuple[int, int]) -> bool:
        return self.rect.collidepoint(pos)


class UIManager:
    """Renders side HUD panels, score meters, next/hold boxes, and modal screens."""

    def __init__(self) -> None:
        self.font_title = pygame.font.SysFont("arial,helvetica,sans-serif", 52, bold=True)
        self.font_heading = pygame.font.SysFont("arial,helvetica,sans-serif", 28, bold=True)
        self.font_label = pygame.font.SysFont("arial,helvetica,sans-serif", 13, bold=True)
        self.font_value = pygame.font.SysFont("consolas,dejavusansmono,monospace", 26, bold=True)
        self.font_body = pygame.font.SysFont("arial,helvetica,sans-serif", 15)
        self.font_button = pygame.font.SysFont("arial,helvetica,sans-serif", 17, bold=True)
        self.buttons: List[Button] = []

    def _draw_panel(self, surface: pygame.Surface, rect: pygame.Rect, title: str) -> pygame.Rect:
        pygame.draw.rect(surface, PANEL_BG, rect, border_radius=10)
        pygame.draw.rect(surface, BOARD_BORDER, rect, width=1, border_radius=10)
        lbl = self.font_label.render(title, True, TEXT_MUTED)
        surface.blit(lbl, (rect.left + 14, rect.top + 10))
        return pygame.Rect(rect.left + 10, rect.top + 32, rect.width - 20, rect.height - 42)

    def draw_hud(
        self,
        surface: pygame.Surface,
        renderer: Renderer,
        board_rect: pygame.Rect,
        display_score: int,
        high_score: int,
        level: int,
        lines: int,
        hold_kind: Optional[str],
        hold_locked: bool,
        next_queue: List[str],
        sfx_on: bool,
        music_on: bool,
        mouse_pos: Tuple[int, int],
        state: str,
    ) -> None:
        """Render left Hold/controls panel and right Score/Next panel."""
        panel_w = max(175, min(220, (surface.get_width() - board_rect.width) // 2 - 36))
        left_x = board_rect.left - panel_w - 24
        right_x = board_rect.right + 24

        hud_buttons: List[Button] = []

        # --- LEFT COLUMN: HOLD + CONTROLS + QUICK ACTIONS ---
        hold_rect = pygame.Rect(left_x, board_rect.top, panel_w, 128)
        hold_inner = self._draw_panel(surface, hold_rect, "HOLD  (C)")
        renderer.draw_mini_piece(surface, hold_kind, hold_inner, dimmed=hold_locked)

        ctrl_rect = pygame.Rect(left_x, hold_rect.bottom + 16, panel_w, 250)
        self._draw_panel(surface, ctrl_rect, "CONTROLS")
        controls = [
            ("Move", "Left / Right"),
            ("Soft Drop", "Down"),
            ("Hard Drop", "Space"),
            ("Rotate CW", "Up / X"),
            ("Rotate CCW", "Z"),
            ("Hold", "C / Shift"),
            ("Pause", "P / Esc"),
            ("Restart", "R"),
        ]
        cy = ctrl_rect.top + 36
        for label, key in controls:
            l_surf = self.font_body.render(label, True, TEXT_MUTED)
            k_surf = self.font_body.render(key, True, TEXT_PRIMARY)
            surface.blit(l_surf, (ctrl_rect.left + 14, cy))
            surface.blit(k_surf, (ctrl_rect.right - 14 - k_surf.get_width(), cy))
            cy += 25

        # Quick interactive HUD controls (Pause, Restart, SFX, Music)
        btn_y = ctrl_rect.bottom + 16
        half_w = (panel_w - 8) // 2
        hud_buttons.append(Button(pygame.Rect(left_x, btn_y, half_w, 38), "Pause", "pause"))
        hud_buttons.append(Button(pygame.Rect(left_x + half_w + 8, btn_y, half_w, 38), "Restart", "restart"))
        hud_buttons.append(
            Button(pygame.Rect(left_x, btn_y + 46, half_w, 38), f"SFX: {'On' if sfx_on else 'Off'}", "toggle_sfx")
        )
        hud_buttons.append(
            Button(
                pygame.Rect(left_x + half_w + 8, btn_y + 46, half_w, 38),
                f"BGM: {'On' if music_on else 'Off'}",
                "toggle_music",
            )
        )

        # --- RIGHT COLUMN: SCORE / HIGH SCORE / LEVEL / NEXT ---
        score_rect = pygame.Rect(right_x, board_rect.top, panel_w, 224)
        self._draw_panel(surface, score_rect, "SCORE")
        score_txt = self.font_value.render(f"{display_score:,}", True, TEXT_PRIMARY)
        surface.blit(score_txt, (score_rect.left + 14, score_rect.top + 32))

        hi_lbl = self.font_label.render("HIGH SCORE", True, TEXT_MUTED)
        surface.blit(hi_lbl, (score_rect.left + 14, score_rect.top + 74))
        hi_color = ACCENT_GOLD if display_score >= high_score and display_score > 0 else TEXT_PRIMARY
        hi_txt = self.font_value.render(f"{max(high_score, display_score):,}", True, hi_color)
        surface.blit(hi_txt, (score_rect.left + 14, score_rect.top + 94))

        # Level & Lines
        lv_lbl = self.font_label.render("LEVEL", True, TEXT_MUTED)
        ln_lbl = self.font_label.render("LINES", True, TEXT_MUTED)
        surface.blit(lv_lbl, (score_rect.left + 14, score_rect.top + 138))
        surface.blit(ln_lbl, (score_rect.centerx + 4, score_rect.top + 138))

        lv_val = self.font_value.render(str(level), True, ACCENT_CYAN)
        ln_val = self.font_value.render(str(lines), True, TEXT_PRIMARY)
        surface.blit(lv_val, (score_rect.left + 14, score_rect.top + 158))
        surface.blit(ln_val, (score_rect.centerx + 4, score_rect.top + 158))

        # Level progress bar
        progress = (lines % LINES_PER_LEVEL) / LINES_PER_LEVEL
        bar_bg = pygame.Rect(score_rect.left + 14, score_rect.bottom - 18, panel_w - 28, 6)
        pygame.draw.rect(surface, (30, 38, 54), bar_bg, border_radius=3)
        if progress > 0:
            bar_fg = pygame.Rect(bar_bg.left, bar_bg.top, int(bar_bg.width * progress), bar_bg.height)
            pygame.draw.rect(surface, ACCENT_CYAN, bar_fg, border_radius=3)

        # Next queue panel (top 3 upcoming pieces)
        next_rect = pygame.Rect(right_x, score_rect.bottom + 16, panel_w, 290)
        next_inner = self._draw_panel(surface, next_rect, "NEXT")
        slot_h = next_inner.height // 3
        for idx, kind in enumerate(next_queue[:3]):
            slot = pygame.Rect(next_inner.left, next_inner.top + idx * slot_h, next_inner.width, slot_h)
            renderer.draw_mini_piece(surface, kind, slot)

        if state == "PLAYING":
            self.buttons = hud_buttons
            for btn in hud_buttons:
                btn.draw(surface, self.font_body, mouse_pos)
        else:
            for btn in hud_buttons:
                btn.draw(surface, self.font_body, (-1, -1))

    def draw_overlay(
        self,
        surface: pygame.Surface,
        state: str,
        score: int,
        high_score: int,
        level: int,
        lines: int,
        is_new_best: bool,
        mouse_pos: Tuple[int, int],
    ) -> None:
        """Render Start, Pause, or Game-Over modal overlays with interactive buttons."""
        w, h = surface.get_size()
        scrim = pygame.Surface((w, h), pygame.SRCALPHA)
        scrim.fill((8, 10, 15, 205))
        surface.blit(scrim, (0, 0))

        card_w, card_h = 380, 340
        card = pygame.Rect((w - card_w) // 2, (h - card_h) // 2, card_w, card_h)
        pygame.draw.rect(surface, PANEL_BG, card, border_radius=14)
        pygame.draw.rect(surface, BOARD_BORDER, card, width=2, border_radius=14)

        self.buttons = []

        if state == "START":
            title = self.font_title.render("TETRIS", True, ACCENT_CYAN)
            surface.blit(title, title.get_rect(center=(card.centerx, card.top + 68)))

            sub = self.font_body.render("Modern Neon Arcade Edition", True, TEXT_MUTED)
            surface.blit(sub, sub.get_rect(center=(card.centerx, card.top + 110)))

            best = self.font_body.render(f"Best Score: {high_score:,}", True, ACCENT_GOLD)
            surface.blit(best, best.get_rect(center=(card.centerx, card.top + 148)))

            play_btn = Button(pygame.Rect(card.centerx - 110, card.top + 190, 220, 48), "Play Game", "start", primary=True)
            quit_btn = Button(pygame.Rect(card.centerx - 110, card.top + 252, 220, 42), "Quit", "quit")
            self.buttons = [play_btn, quit_btn]

        elif state == "PAUSED":
            head = self.font_heading.render("PAUSED", True, TEXT_PRIMARY)
            surface.blit(head, head.get_rect(center=(card.centerx, card.top + 64)))

            resume_btn = Button(pygame.Rect(card.centerx - 110, card.top + 124, 220, 46), "Resume", "resume", primary=True)
            restart_btn = Button(pygame.Rect(card.centerx - 110, card.top + 184, 220, 42), "Restart", "restart")
            menu_btn = Button(pygame.Rect(card.centerx - 110, card.top + 240, 220, 42), "Main Menu", "menu")
            self.buttons = [resume_btn, restart_btn, menu_btn]

        elif state == "GAME_OVER":
            head = self.font_heading.render("GAME OVER", True, DANGER_RED)
            surface.blit(head, head.get_rect(center=(card.centerx, card.top + 52)))

            if is_new_best:
                nb = self.font_label.render("NEW HIGH SCORE", True, ACCENT_GOLD)
                surface.blit(nb, nb.get_rect(center=(card.centerx, card.top + 84)))

            stats = [
                ("Final Score", f"{score:,}"),
                ("High Score", f"{high_score:,}"),
                ("Level / Lines", f"Lv {level}  /  {lines} lines"),
            ]
            sy = card.top + 112
            for label, val in stats:
                l_s = self.font_body.render(label, True, TEXT_MUTED)
                v_s = self.font_body.render(val, True, TEXT_PRIMARY)
                surface.blit(l_s, (card.left + 44, sy))
                surface.blit(v_s, (card.right - 44 - v_s.get_width(), sy))
                sy += 30

            again_btn = Button(pygame.Rect(card.centerx - 110, card.top + 218, 220, 46), "Play Again", "restart", primary=True)
            menu_btn = Button(pygame.Rect(card.centerx - 110, card.top + 276, 220, 40), "Main Menu", "menu")
            self.buttons = [again_btn, menu_btn]

        for btn in self.buttons:
            btn.draw(surface, self.font_button, mouse_pos)

    def handle_click(self, pos: Tuple[int, int]) -> Optional[str]:
        for btn in self.buttons:
            if btn.is_clicked(pos):
                return btn.action
        return None
