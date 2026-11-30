"""
settings.py — Global configuration, color palette, layout metrics, and gameplay tuning.
"""

from pathlib import Path

# Project paths
BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
HIGHSCORE_FILE = DATA_DIR / "highscores.json"

# Window & timing
TITLE = "TETRIS ARCADE"
FPS = 60
WINDOW_WIDTH = 960
WINDOW_HEIGHT = 760
MIN_WINDOW_WIDTH = 760
MIN_WINDOW_HEIGHT = 640

# Playfield dimensions (standard 10x20 visible grid + 2 hidden spawn rows)
BOARD_COLS = 10
BOARD_ROWS = 20
HIDDEN_ROWS = 2
TOTAL_ROWS = BOARD_ROWS + HIDDEN_ROWS

# Theme palette (60-30-10 dark charcoal & neon arcade)
BG_COLOR = (11, 13, 18)          # Deep obsidian charcoal
PANEL_BG = (18, 22, 32)          # Structural cabinet panel
BOARD_BG = (14, 17, 25)          # Playfield interior
BOARD_BORDER = (46, 56, 78)      # Crisp cabinet bezel
GRID_LINE = (28, 34, 48)         # Subtle playfield grid
TEXT_PRIMARY = (241, 245, 249)   # Crisp off-white
TEXT_MUTED = (148, 163, 184)     # Muted slate label
ACCENT_CYAN = (0, 229, 255)      # Primary interactive accent
ACCENT_GOLD = (255, 214, 0)      # High score / Tetris highlight
DANGER_RED = (255, 46, 91)       # Game-over accent

# Neon tetromino colors: (core RGB, highlight RGB, shadow RGB)
PIECE_COLORS = {
    "I": ((0, 229, 255), (145, 248, 255), (0, 128, 150)),
    "O": ((255, 214, 0), (255, 242, 148), (168, 134, 0)),
    "T": ((192, 75, 255), (232, 168, 255), (112, 30, 168)),
    "S": ((0, 230, 118), (140, 255, 198), (0, 135, 68)),
    "Z": ((255, 46, 91), (255, 150, 172), (160, 18, 52)),
    "J": ((41, 121, 255), (148, 192, 255), (20, 68, 168)),
    "L": ((255, 122, 0), (255, 194, 128), (168, 72, 0)),
}

# Standard Tetris scoring
LINE_CLEAR_SCORES = {
    1: 100,   # Single
    2: 300,   # Double
    3: 500,   # Triple
    4: 800,   # Tetris
}
LINE_CLEAR_NAMES = {
    1: "SINGLE",
    2: "DOUBLE",
    3: "TRIPLE",
    4: "TETRIS!",
}
SOFT_DROP_POINTS = 1
HARD_DROP_POINTS = 2
LINES_PER_LEVEL = 10

# Input feel (Delayed Auto Shift & Auto Repeat Rate in seconds)
DAS_DELAY = 0.145
ARR_RATE = 0.042
SOFT_DROP_RATE = 0.038

# Lock delay & line clear animation timings (seconds)
LOCK_DELAY = 0.50
MAX_LOCK_RESETS = 15
LINE_CLEAR_DURATION = 0.34


def get_gravity_interval(level: int) -> float:
    """Return automatic drop interval in seconds for the given level."""
    # Smooth classic-inspired speed ramp from 0.80s (Lv 1) down to 0.05s (Lv 15+)
    return max(0.05, 0.80 * (0.83 ** (level - 1)))
