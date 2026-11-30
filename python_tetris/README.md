# Tetris Arcade (Python + Pygame)

A modern, dark-themed neon arcade Tetris desktop game built with Python 3 and Pygame.

## Features
- All 7 standard tetrominoes (`I`, `O`, `T`, `S`, `Z`, `J`, `L`) with Super Rotation System (SRS) wall kicks
- 7-bag randomizer, Ghost piece landing preview, Hold piece (`C`/`Shift`), 3-piece Next queue
- Soft drop (+1/cell), Hard drop (+2/cell) with neon beam trails, and forgiving lock delay
- Standard arcade scoring (`100 / 300 / 500 / 800 × level`) with level progression every 10 lines
- Procedural arcade SFX and toggleable synth background music (zero external audio files required)
- Persistent local JSON high-score tracking (`data/highscores.json`)
- Animated line-clear flashes, particle bursts, micro screen shake, and smooth score roll-up

## Project Architecture
```text
python_tetris/
├── main.py                # Application entry point
├── game.py                # Main 60 FPS loop, DAS/ARR input, and state machine
├── board.py               # 10x20 grid, collision checks, ghost projection, line clearing
├── pieces.py              # Tetromino definitions, SRS wall kicks, 7-bag generator
├── renderer.py            # Neon beveled blocks, glow caching, particles, popups
├── ui.py                  # HUD panels, buttons, Start/Pause/Game-Over overlays, JSON storage
├── settings.py            # Colors, layout constants, gravity curve, scoring rules
├── assets/
│   └── sound_gen.py       # Procedural Web-free PCM synth SFX & looping BGM
├── data/
│   └── highscores.json    # Local high-score persistence
└── requirements.txt       # Python dependencies
```

## Installation & Execution

1. **Ensure Python 3.10+ is installed:**
   ```bash
   python3 --version
   ```

2. **Create and activate a virtual environment (recommended):**
   ```bash
   python3 -m venv .venv
   # macOS / Linux:
   source .venv/bin/activate
   # Windows (PowerShell):
   .venv\Scripts\Activate.ps1
   ```

3. **Install dependencies:**
   ```bash
   pip install -r requirements.txt
   ```

4. **Run the game:**
   ```bash
   python main.py
   ```

## Keyboard Controls
| Key | Action |
|---|---|
| `Left Arrow` | Move left |
| `Right Arrow` | Move right |
| `Down Arrow` | Soft drop |
| `Up Arrow` / `X` | Rotate clockwise |
| `Z` | Rotate counterclockwise |
| `Space` | Hard drop |
| `C` / `Shift` | Hold piece |
| `P` / `Esc` | Pause / Resume |
| `R` | Restart |
