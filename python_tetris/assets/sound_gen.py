"""
assets/sound_gen.py — Procedural arcade sound effects and toggleable synth BGM.

Generates crisp PCM audio in memory using Python's standard library (math, array, wave)
so the game ships with zero missing external audio dependencies.
"""

from __future__ import annotations

import array
import io
import math
import wave
from typing import Dict, List, Optional, Tuple

import pygame

SAMPLE_RATE = 44100


def _wave_sample(waveform: str, phase: float) -> float:
    """Evaluate basic oscillator waveform at phase in radians."""
    if waveform == "square":
        return 1.0 if math.sin(phase) >= 0 else -1.0
    if waveform == "triangle":
        return (2.0 / math.pi) * math.asin(math.sin(phase))
    if waveform == "saw":
        t = (phase / (2.0 * math.pi)) % 1.0
        return 2.0 * t - 1.0
    return math.sin(phase)


def _build_sound(
    notes: List[Tuple[float, float, float, str]],
    volume: float = 0.25,
) -> pygame.mixer.Sound:
    """
    Synthesize a mono 16-bit PCM pygame.mixer.Sound from a sequence of
    (freq_start, freq_end, duration_sec, waveform) tuples.
    """
    samples = array.array("h")
    phase = 0.0

    for f_start, f_end, duration, waveform in notes:
        total = max(1, int(SAMPLE_RATE * duration))
        for i in range(total):
            t = i / total
            freq = f_start + (f_end - f_start) * t
            phase += 2.0 * math.pi * freq / SAMPLE_RATE

            # Smooth attack & exponential release envelope
            attack = min(1.0, i / max(1, int(SAMPLE_RATE * 0.005)))
            decay = (1.0 - t) ** 1.4
            env = attack * decay

            val = _wave_sample(waveform, phase) * env * volume
            samples.append(max(-32767, min(32767, int(val * 32767))))

    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SAMPLE_RATE)
        wf.writeframes(samples.tobytes())
    buf.seek(0)
    return pygame.mixer.Sound(file=buf)


def _build_bgm_loop() -> pygame.mixer.Sound:
    """Synthesize a seamless 8-bar dark synth-arcade bass + arpeggio loop."""
    step_sec = 0.14
    # Classic minor arcade progression (A minor -> F -> C -> E7)
    bass_notes = [
        110.0, 110.0, 164.81, 110.0, 130.81, 110.0, 164.81, 146.83,
        87.31, 87.31, 130.81, 87.31, 110.0, 87.31, 130.81, 98.0,
        130.81, 130.81, 196.0, 130.81, 164.81, 130.81, 196.0, 164.81,
        82.41, 82.41, 123.47, 82.41, 103.83, 123.47, 164.81, 123.47,
    ]
    lead_notes = [
        440.0, 0.0, 523.25, 659.25, 587.33, 523.25, 493.88, 0.0,
        349.23, 0.0, 440.0, 523.25, 493.88, 440.0, 392.0, 0.0,
        523.25, 0.0, 659.25, 783.99, 659.25, 587.33, 523.25, 0.0,
        493.88, 0.0, 415.30, 493.88, 659.25, 587.33, 493.88, 415.30,
    ]

    samples = array.array("h")
    bass_phase = 0.0
    lead_phase = 0.0
    step_samples = int(SAMPLE_RATE * step_sec)

    for b_freq, l_freq in zip(bass_notes, lead_notes):
        for i in range(step_samples):
            t = i / step_samples
            env = min(1.0, i / 160.0) * ((1.0 - t) ** 0.75)

            bass_phase += 2.0 * math.pi * b_freq / SAMPLE_RATE
            val = _wave_sample("triangle", bass_phase) * 0.14 * env

            if l_freq > 0:
                lead_phase += 2.0 * math.pi * l_freq / SAMPLE_RATE
                val += _wave_sample("square", lead_phase) * 0.055 * env

            samples.append(max(-32767, min(32767, int(val * 32767))))

    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SAMPLE_RATE)
        wf.writeframes(samples.tobytes())
    buf.seek(0)
    return pygame.mixer.Sound(file=buf)


class SoundManager:
    """Handles procedural sound effects and toggleable looping background music."""

    def __init__(self) -> None:
        self.enabled = False
        self.sfx_muted = False
        self.music_muted = False
        self._sounds: Dict[str, pygame.mixer.Sound] = {}
        self._bgm: Optional[pygame.mixer.Sound] = None
        self._bgm_channel: Optional[pygame.mixer.Channel] = None

        try:
            if not pygame.mixer.get_init():
                pygame.mixer.init(frequency=SAMPLE_RATE, size=-16, channels=2, buffer=512)
            self._init_sounds()
            self.enabled = True
        except pygame.error:
            self.enabled = False

    def _init_sounds(self) -> None:
        self._sounds = {
            "move": _build_sound([(320, 360, 0.035, "triangle")], volume=0.16),
            "rotate": _build_sound([(480, 720, 0.055, "sine")], volume=0.20),
            "soft_drop": _build_sound([(220, 180, 0.025, "triangle")], volume=0.10),
            "hard_drop": _build_sound([(190, 62, 0.11, "triangle")], volume=0.32),
            "lock": _build_sound([(240, 140, 0.055, "sine")], volume=0.18),
            "hold": _build_sound([(380, 560, 0.06, "sine"), (560, 440, 0.05, "sine")], volume=0.18),
            "line_clear": _build_sound(
                [(523.25, 523.25, 0.07, "square"), (659.25, 659.25, 0.07, "square"), (783.99, 880.0, 0.14, "sine")],
                volume=0.22,
            ),
            "tetris": _build_sound(
                [
                    (523.25, 523.25, 0.07, "square"),
                    (659.25, 659.25, 0.07, "square"),
                    (783.99, 783.99, 0.07, "square"),
                    (1046.5, 1174.66, 0.24, "sine"),
                ],
                volume=0.26,
            ),
            "level_up": _build_sound(
                [(440, 554.37, 0.07, "sine"), (554.37, 659.25, 0.07, "sine"), (659.25, 880.0, 0.18, "sine")],
                volume=0.24,
            ),
            "game_over": _build_sound(
                [(392.0, 311.13, 0.15, "saw"), (311.13, 233.08, 0.18, "saw"), (233.08, 110.0, 0.35, "triangle")],
                volume=0.24,
            ),
        }
        self._bgm = _build_bgm_loop()

    def play(self, name: str) -> None:
        if not self.enabled or self.sfx_muted:
            return
        snd = self._sounds.get(name)
        if snd is not None:
            snd.play()

    def start_music(self) -> None:
        if not self.enabled or self.music_muted or self._bgm is None:
            return
        if self._bgm_channel is None or not self._bgm_channel.get_busy():
            self._bgm_channel = self._bgm.play(loops=-1)

    def stop_music(self) -> None:
        if self._bgm_channel is not None:
            self._bgm_channel.stop()
            self._bgm_channel = None

    def toggle_music(self) -> bool:
        self.music_muted = not self.music_muted
        if self.music_muted:
            self.stop_music()
        else:
            self.start_music()
        return not self.music_muted

    def toggle_sfx(self) -> bool:
        self.sfx_muted = not self.sfx_muted
        return not self.sfx_muted
