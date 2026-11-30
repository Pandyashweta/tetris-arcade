"""
board.py — Playfield grid, collision detection, ghost projection, and line clearing.
"""

from __future__ import annotations

from typing import List, Optional, Tuple

from pieces import Tetromino
from settings import BOARD_COLS, HIDDEN_ROWS, TOTAL_ROWS


class Board:
    """Manages the 10x22 internal grid (2 hidden spawn rows + 20 visible rows)."""

    def __init__(self) -> None:
        self.cols = BOARD_COLS
        self.rows = TOTAL_ROWS
        self.hidden_rows = HIDDEN_ROWS
        self.grid: List[List[Optional[str]]] = [
            [None for _ in range(self.cols)] for _ in range(self.rows)
        ]

    def reset(self) -> None:
        """Clear all locked blocks from the board."""
        self.grid = [
            [None for _ in range(self.cols)] for _ in range(self.rows)
        ]

    def is_valid_position(
        self,
        piece: Tetromino,
        dx: int = 0,
        dy: int = 0,
        rotation: int | None = None,
    ) -> bool:
        """Return True if the piece fits within bounds and does not overlap locked blocks."""
        for col, row in piece.cells(dx=dx, dy=dy, rotation=rotation):
            if col < 0 or col >= self.cols or row >= self.rows:
                return False
            if row >= 0 and self.grid[row][col] is not None:
                return False
        return True

    def try_rotate(self, piece: Tetromino, direction: int) -> bool:
        """
        Attempt to rotate a piece (+1 clockwise, -1 counterclockwise) using SRS wall kicks.
        Mutates piece in place and returns True on success.
        """
        target_rot = (piece.rotation + direction) % 4
        for dx, dy in piece.get_kick_tests(target_rot):
            if self.is_valid_position(piece, dx=dx, dy=dy, rotation=target_rot):
                piece.x += dx
                piece.y += dy
                piece.rotation = target_rot
                return True
        return False

    def get_ghost_y(self, piece: Tetromino) -> int:
        """Compute the lowest valid y coordinate for the ghost landing preview."""
        dy = 0
        while self.is_valid_position(piece, dy=dy + 1):
            dy += 1
        return piece.y + dy

    def lock_piece(self, piece: Tetromino) -> Tuple[List[int], bool]:
        """
        Commit piece blocks into the board grid.
        Returns (completed_row_indices, topped_out).
        """
        topped_out = True
        for col, row in piece.cells():
            if 0 <= row < self.rows and 0 <= col < self.cols:
                self.grid[row][col] = piece.kind
                if row >= self.hidden_rows:
                    topped_out = False

        full_rows = [
            r for r in range(self.rows) if all(cell is not None for cell in self.grid[r])
        ]
        return full_rows, topped_out

    def remove_rows(self, row_indices: List[int]) -> None:
        """Delete the specified full rows and insert fresh empty rows at the top."""
        row_set = set(row_indices)
        remaining = [row for idx, row in enumerate(self.grid) if idx not in row_set]
        cleared = len(row_set)
        fresh_rows = [[None for _ in range(self.cols)] for _ in range(cleared)]
        self.grid = fresh_rows + remaining
