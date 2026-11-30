import mainPy from '../../python_tetris/main.py?raw';
import gamePy from '../../python_tetris/game.py?raw';
import boardPy from '../../python_tetris/board.py?raw';
import piecesPy from '../../python_tetris/pieces.py?raw';
import rendererPy from '../../python_tetris/renderer.py?raw';
import uiPy from '../../python_tetris/ui.py?raw';
import settingsPy from '../../python_tetris/settings.py?raw';
import soundGenPy from '../../python_tetris/assets/sound_gen.py?raw';
import assetsInitPy from '../../python_tetris/assets/__init__.py?raw';
import highscoresJson from '../../python_tetris/data/highscores.json?raw';
import requirementsTxt from '../../python_tetris/requirements.txt?raw';
import readmeMd from '../../python_tetris/README.md?raw';

export interface PythonProjectFile {
  path: string;
  label: string;
  summary: string;
  content: string;
}

export const PYTHON_PROJECT_FILES: PythonProjectFile[] = [
  {
    path: 'python_tetris/README.md',
    label: 'README.md',
    summary: 'Installation, virtual environment setup, and execution instructions',
    content: readmeMd,
  },
  {
    path: 'python_tetris/main.py',
    label: 'main.py',
    summary: 'Application entry point',
    content: mainPy,
  },
  {
    path: 'python_tetris/game.py',
    label: 'game.py',
    summary: 'Main 60 FPS loop, DAS/ARR input handling, and state machine',
    content: gamePy,
  },
  {
    path: 'python_tetris/board.py',
    label: 'board.py',
    summary: '10×20 grid, collision checks, SRS kicks, ghost piece, line clearing',
    content: boardPy,
  },
  {
    path: 'python_tetris/pieces.py',
    label: 'pieces.py',
    summary: 'All 7 standard tetrominoes, SRS offsets, and 7-bag randomizer',
    content: piecesPy,
  },
  {
    path: 'python_tetris/renderer.py',
    label: 'renderer.py',
    summary: 'Neon beveled block graphics, cached glow halos, and particles',
    content: rendererPy,
  },
  {
    path: 'python_tetris/ui.py',
    label: 'ui.py',
    summary: 'HUD panels, Start/Pause/Game-Over overlays, and JSON high scores',
    content: uiPy,
  },
  {
    path: 'python_tetris/settings.py',
    label: 'settings.py',
    summary: 'Colors, scoring constants, gravity curve, and window settings',
    content: settingsPy,
  },
  {
    path: 'python_tetris/assets/sound_gen.py',
    label: 'assets/sound_gen.py',
    summary: 'Procedural PCM sound effects and toggleable synth BGM',
    content: soundGenPy,
  },
  {
    path: 'python_tetris/assets/__init__.py',
    label: 'assets/__init__.py',
    summary: 'Assets package initializer',
    content: assetsInitPy,
  },
  {
    path: 'python_tetris/data/highscores.json',
    label: 'data/highscores.json',
    summary: 'Local JSON high-score storage',
    content: highscoresJson,
  },
  {
    path: 'python_tetris/requirements.txt',
    label: 'requirements.txt',
    summary: 'Python package dependencies (pygame>=2.5.0)',
    content: requirementsTxt,
  },
];
