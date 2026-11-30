export type SoundEffect =
  | 'move'
  | 'rotate'
  | 'softDrop'
  | 'hardDrop'
  | 'lock'
  | 'hold'
  | 'lineClear'
  | 'tetris'
  | 'levelUp'
  | 'gameOver';

// Subtle arcade-synth minor loop (bass + lead frequencies in Hz)
const BGM_BASS = [
  110.0, 110.0, 164.81, 110.0, 130.81, 110.0, 164.81, 146.83,
  87.31, 87.31, 130.81, 87.31, 110.0, 87.31, 130.81, 98.0,
  130.81, 130.81, 196.0, 130.81, 164.81, 130.81, 196.0, 164.81,
  82.41, 82.41, 123.47, 82.41, 103.83, 123.47, 164.81, 123.47,
];

const BGM_LEAD = [
  440.0, 0, 523.25, 659.25, 587.33, 523.25, 493.88, 0,
  349.23, 0, 440.0, 523.25, 493.88, 440.0, 392.0, 0,
  523.25, 0, 659.25, 783.99, 659.25, 587.33, 523.25, 0,
  493.88, 0, 415.3, 493.88, 659.25, 587.33, 493.88, 415.3,
];

export class ArcadeAudio {
  private ctx: AudioContext | null = null;
  private sfxMuted = false;
  private musicMuted = false;
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private bgmActive = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public isSfxMuted(): boolean {
    return this.sfxMuted;
  }

  public isMusicMuted(): boolean {
    return this.musicMuted;
  }

  public toggleSfx(): boolean {
    this.sfxMuted = !this.sfxMuted;
    return !this.sfxMuted;
  }

  public toggleMusic(): boolean {
    this.musicMuted = !this.musicMuted;
    if (this.musicMuted) {
      this.stopBgmTimer();
    } else if (this.bgmActive) {
      this.startBgmTimer();
    }
    return !this.musicMuted;
  }

  public startMusic(): void {
    this.bgmActive = true;
    if (!this.musicMuted) {
      this.startBgmTimer();
    }
  }

  public pauseMusic(): void {
    this.stopBgmTimer();
  }

  public stopMusic(): void {
    this.bgmActive = false;
    this.bgmStep = 0;
    this.stopBgmTimer();
  }

  private startBgmTimer(): void {
    if (this.bgmTimer !== null) return;
    this.ensureContext();
    this.bgmTimer = window.setInterval(() => {
      this.playBgmStep();
    }, 148);
  }

  private stopBgmTimer(): void {
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  private playBgmStep(): void {
    if (this.musicMuted || !this.bgmActive) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const bassFreq = BGM_BASS[this.bgmStep % BGM_BASS.length];
    const leadFreq = BGM_LEAD[this.bgmStep % BGM_LEAD.length];
    this.bgmStep = (this.bgmStep + 1) % BGM_BASS.length;

    // Warm triangle bass pulse
    this.tone(ctx, bassFreq, bassFreq, 0.125, 'triangle', 0.045, now);
    // Soft filtered square lead
    if (leadFreq > 0) {
      this.tone(ctx, leadFreq, leadFreq, 0.11, 'square', 0.018, now);
    }
  }

  private tone(
    ctx: AudioContext,
    startFreq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    startTime: number,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, startTime);
    if (endFreq !== startFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + duration);
    }

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
  }

  public play(effect: SoundEffect): void {
    if (this.sfxMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    switch (effect) {
      case 'move':
        this.tone(ctx, 310, 360, 0.035, 'triangle', 0.06, now);
        break;
      case 'rotate':
        this.tone(ctx, 480, 740, 0.055, 'sine', 0.085, now);
        break;
      case 'softDrop':
        this.tone(ctx, 210, 170, 0.025, 'triangle', 0.04, now);
        break;
      case 'hardDrop':
        this.tone(ctx, 185, 58, 0.11, 'triangle', 0.16, now);
        this.tone(ctx, 420, 140, 0.06, 'sine', 0.06, now);
        break;
      case 'lock':
        this.tone(ctx, 240, 140, 0.055, 'sine', 0.08, now);
        break;
      case 'hold':
        this.tone(ctx, 380, 560, 0.055, 'sine', 0.075, now);
        this.tone(ctx, 560, 440, 0.055, 'sine', 0.06, now + 0.05);
        break;
      case 'lineClear':
        this.tone(ctx, 523.25, 523.25, 0.07, 'square', 0.06, now);
        this.tone(ctx, 659.25, 659.25, 0.07, 'square', 0.06, now + 0.065);
        this.tone(ctx, 783.99, 880.0, 0.16, 'sine', 0.1, now + 0.13);
        break;
      case 'tetris':
        this.tone(ctx, 523.25, 523.25, 0.07, 'square', 0.07, now);
        this.tone(ctx, 659.25, 659.25, 0.07, 'square', 0.07, now + 0.065);
        this.tone(ctx, 783.99, 783.99, 0.07, 'square', 0.07, now + 0.13);
        this.tone(ctx, 1046.5, 1174.66, 0.28, 'sine', 0.12, now + 0.195);
        break;
      case 'levelUp':
        this.tone(ctx, 440, 554.37, 0.075, 'sine', 0.09, now);
        this.tone(ctx, 554.37, 659.25, 0.075, 'sine', 0.09, now + 0.075);
        this.tone(ctx, 659.25, 880, 0.2, 'sine', 0.11, now + 0.15);
        break;
      case 'gameOver':
        this.tone(ctx, 392.0, 311.13, 0.16, 'sawtooth', 0.07, now);
        this.tone(ctx, 311.13, 233.08, 0.18, 'sawtooth', 0.07, now + 0.16);
        this.tone(ctx, 233.08, 110.0, 0.36, 'triangle', 0.1, now + 0.34);
        break;
    }
  }

  public dispose(): void {
    this.stopMusic();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
