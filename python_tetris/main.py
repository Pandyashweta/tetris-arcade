"""
main.py — Application entry point for Tetris Arcade (Python + Pygame).
"""

from game import TetrisGame


def main() -> None:
    game = TetrisGame()
    game.run()


if __name__ == "__main__":
    main()
