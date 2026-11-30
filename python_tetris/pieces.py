"""
pieces.py — Standard 7 Tetrominoes, Super Rotation System (SRS) offsets, and 7-bag generator.
"""

from __future__ import annotations

import random
from typing import Dict, List, Tuple

Coord = Tuple[int, int]

# SRS canonical 4-state cell coordinates (col, row) relative to piece origin
SHAPES: Dict[str, List[List[Coord]]] = {
    "I": [
        [(0, 1), (1, 1), (2, 1), (3, 1)],
        [(2, 0), (2, 1), (2, 2), (2, 3)],
        [(0, 2), (1, 2), (2, 2), (3, 2)],
        [(1, 0), (1, 1), (1, 2), (1, 3)],
    ],
    "O": [
        [(1, 0), (2, 0), (1, 1), (2, 1)],
        [(1, 0), (2, 0), (1, 1), (2, 1)],
        [(1, 0), (2, 0), (1, 1), (2, 1)],
        [(1, 0), (2, 0), (1, 1), (2, 1)],
    ],
    "T": [
        [(1, 0), (0, 1), (1, 1), (2, 1)],
        [(1, 0), (1, 1), (2, 1), (1, 2)],
        [(0, 1), (1, 1), (2, 1), (1, 2)],
        [(1, 0), (0, 1), (1, 1), (1, 2)],
    ],
    "S": [
        [(1, 0), (2, 0), (0, 1), (1, 1)],
        [(1, 0), (1, 1), (2, 1), (2, 2)],
        [(1, 1), (2, 1), (0, 2), (1, 2)],
        [(0, 0), (0, 1), (1, 1), (1, 2)],
    ],
    "Z": [
        [(0, 0), (1, 0), (1, 1), (2, 1)],
        [(2, 0), (1, 1), (2, 1), (1, 2)],
        [(0, 1), (1, 1), (1, 2), (2, 2)],
        [(1, 0), (0, 1), (1, 1), (0, 2)],
    ],
    "J": [
        [(0, 0), (0, 1), (1, 1), (2, 1)],
        [(1, 0), (2, 0), (1, 1), (1, 2)],
        [(0, 1), (1, 1), (2, 1), (2, 2)],
        [(1, 0), (1, 1), (0, 2), (1, 2)],
    ],
    "L": [
        [(2, 0), (0, 1), (1, 1), (2, 1)],
        [(1, 0), (1, 1), (1, 2), (2, 2)],
        [(0, 1), (1, 1), (2, 1), (0, 2)],
        [(0, 0), (1, 0), (1, 1), (1, 2)],
    ],
}

# Standard SRS wall-kick offset tests: (from_rot, to_rot) -> list of (dx, dy) in screen coords (y down)
JLSTZ_KICKS: Dict[Tuple[int, int], List[Coord]] = {
    (0, 1): [(0, 0), (-1, 0), (-1, -1), (0, 2), (-1, 2)],
    (1, 0): [(0, 0), (1, 0), (1, 1), (0, -2), (1, -2)],
    (1, 2): [(0, 0), (1, 0), (1, 1), (0, -2), (1, -2)],
    (2, 1): [(0, 0), (-1, 0), (-1, -1), (0, 2), (-1, 2)],
    (2, 3): [(0, 0), (1, 0), (1, -1), (0, 2), (1, 2)],
    (3, 2): [(0, 0), (-1, 0), (-1, 1), (0, -2), (-1, -2)],
    (3, 0): [(0, 0), (-1, 0), (-1, 1), (0, -2), (-1, -2)],
    (0, 3): [(0, 0), (1, 0), (1, -1), (0, 2), (1, 2)],
}

I_KICKS: Dict[Tuple[int, int], List[Coord]] = {
    (0, 1): [(0, 0), (-2, 0), (1, 0), (-2, 1), (1, -2)],
    (1, 0): [(0, 0), (2, 0), (-1, 0), (2, -1), (-1, 2)],
    (1, 2): [(0, 0), (-1, 0), (2, 0), (-1, -2), (2, 1)],
    (2, 1): [(0, 0), (1, 0), (-2, 0), (1, 2), (-2, -1)],
    (2, 3): [(0, 0), (2, 0), (-1, 0), (2, -1), (-1, 2)],
    (3, 2): [(0, 0), (-2, 0), (1, 0), (-2, 1), (1, -2)],
    (3, 0): [(0, 0), (1, 0), (-2, 0), (1, 2), (-2, -1)],
    (0, 3): [(0, 0), (-1, 0), (2, 0), (-1, -2), (2, 1)],
}

PIECE_TYPES = ("I", "O", "T", "S", "Z", "J", "L")


class Tetromino:
    """Represents an active falling Tetris piece with SRS rotation support."""

    def __init__(self, kind: str, x: int = 3, y: int = 0) -> None:
        self.kind = kind
        self.x = x
        self.y = y
        self.rotation = 0

    def cells(
        self,
        dx: int = 0,
        dy: int = 0,
        rotation: int | None = None,
    ) -> List[Coord]:
        """Return board coordinates occupied by this piece at an optional offset/rotation."""
        rot = self.rotation if rotation is None else rotation % 4
        return [
            (self.x + dx + cx, self.y + dy + cy)
            for cx, cy in SHAPES[self.kind][rot]
        ]

    def get_kick_tests(self, target_rotation: int) -> List[Coord]:
        """Return ordered SRS wall-kick (dx, dy) offsets for rotating to target_rotation."""
        if self.kind == "O":
            return [(0, 0)]
        key = (self.rotation, target_rotation % 4)
        table = I_KICKS if self.kind == "I" else JLSTZ_KICKS
        return table.get(key, [(0, 0)])

    def clone(self) -> "Tetromino":
        copy = Tetromino(self.kind, self.x, self.y)
        copy.rotation = self.rotation
        return copy


class BagRandomizer:
    """Standard 7-bag randomizer ensuring balanced piece distribution."""

    def __init__(self, preview_count: int = 4) -> None:
        self._queue: List[str] = []
        self._preview_count = preview_count
        self._ensure_queue()

    def _refill_bag(self) -> None:
        bag = list(PIECE_TYPES)
        random.shuffle(bag)
        self._queue.extend(bag)

    def _ensure_queue(self) -> None:
        while len(self._queue) < self._preview_count + 7:
            self._refill_bag()

    def next_piece(self) -> str:
        """Pop and return the next piece kind from the 7-bag queue."""
        self._ensure_queue()
        piece = self._queue.pop(0)
        self._ensure_queue()
        return piece

    def peek(self, count: int | None = None) -> List[str]:
        """Return upcoming piece kinds without removing them."""
        self._ensure_queue()
        n = self._preview_count if count is None else count
        return list(self._queue[:n])
