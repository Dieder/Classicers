import type { GalagaSettings } from './types';

export class GalagaAudio {
  private ctx: AudioContext | null = null;
  private masterVolume = 0.7;
  private musicVolume = 0.35;
  private sfxVolume = 0.75;
  private muted = false;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private musicMode: 'off' | 'gameplay' | 'challenging' = 'off';

  public applySettings(settings: GalagaSettings): void {
    this.masterVolume = settings.masterVolume;
    this.musicVolume = settings.musicVolume;
    this.sfxVolume = settings.sfxVolume;
    this.muted = settings.muted;
    if (this.muted || this.musicVolume <= 0.01) {
      this.stopMusicTimer();
    } else if (this.musicMode !== 'off' && this.musicTimer === null) {
      this.startMusicTimer();
    }
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctx) {
        try {
          this.ctx = new Ctx();
        } catch {
          this.ctx = null;
        }
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  private getSfxGain(scale = 1): number {
    if (this.muted) return 0;
    return Math.max(0, Math.min(1, this.masterVolume * this.sfxVolume * scale));
  }

  private getMusicGain(scale = 1): number {
    if (this.muted) return 0;
    return Math.max(0, Math.min(1, this.masterVolume * this.musicVolume * scale));
  }

  private playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
  ): void {
    if (!this.ctx || volume <= 0.001) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
      }
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // Ignore audio errors
    }
  }

  private playNoise(duration: number, volume: number): void {
    if (!this.ctx || volume <= 0.001) return;
    try {
      const length = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / length);
      }
      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(volume, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + duration);
      source.connect(gain);
      gain.connect(this.ctx.destination);
      source.start();
    } catch {
      // Ignore noise errors
    }
  }

  public setMusicMode(mode: 'off' | 'gameplay' | 'challenging'): void {
    if (this.musicMode === mode) return;
    this.musicMode = mode;
    this.stopMusicTimer();
    if (mode !== 'off' && !this.muted && this.musicVolume > 0.01) {
      this.startMusicTimer();
    }
  }

  private stopMusicTimer(): void {
    if (this.musicTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private startMusicTimer(): void {
    if (typeof window === 'undefined') return;
    const notes =
      this.musicMode === 'challenging'
        ? [523.2, 659.2, 783.9, 659.2, 880, 783.9, 659.2, 587.3]
        : [130.8, 130.8, 164.8, 196, 130.8, 146.8, 164.8, 123.5];
    const intervalMs = this.musicMode === 'challenging' ? 160 : 250;

    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      const g = this.getMusicGain(0.06);
      if (g <= 0.001) return;
      const n = notes[this.musicStep % notes.length];
      this.playTone(n, n * 0.99, 0.11, this.musicMode === 'challenging' ? 'triangle' : 'square', g);
      this.musicStep++;
    }, intervalMs);
  }

  public playLaser(): void {
    this.playTone(980, 280, 0.08, 'square', this.getSfxGain(0.11));
  }

  public playEnemyDestroyed(): void {
    this.playNoise(0.15, this.getSfxGain(0.15));
    this.playTone(220, 48, 0.13, 'triangle', this.getSfxGain(0.15));
  }

  public playDive(): void {
    this.playTone(480, 180, 0.18, 'sawtooth', this.getSfxGain(0.06));
  }

  public playPlayerHit(): void {
    this.playNoise(0.35, this.getSfxGain(0.28));
    this.playTone(300, 55, 0.3, 'sawtooth', this.getSfxGain(0.22));
  }

  public playTractorBeam(): void {
    this.playTone(240, 420, 0.35, 'sine', this.getSfxGain(0.12));
    window.setTimeout(() => this.playTone(420, 260, 0.35, 'sine', this.getSfxGain(0.1)), 280);
  }

  public playCapture(): void {
    const notes = [440, 392, 349.2, 293.7];
    notes.forEach((n, i) => {
      window.setTimeout(() => this.playTone(n, n * 0.9, 0.16, 'sawtooth', this.getSfxGain(0.14)), i * 110);
    });
  }

  public playRescueMelody(): void {
    const notes = [523.2, 659.2, 783.9, 1046.5, 987.8, 1046.5];
    notes.forEach((n, i) => {
      window.setTimeout(() => this.playTone(n, n, 0.12, 'triangle', this.getSfxGain(0.16)), i * 85);
    });
  }

  public playPowerUp(): void {
    this.playTone(480, 720, 0.08, 'triangle', this.getSfxGain(0.16));
    window.setTimeout(() => this.playTone(720, 1080, 0.12, 'triangle', this.getSfxGain(0.14)), 70);
  }

  public playChallengingStart(): void {
    const notes = [392, 523.2, 659.2, 783.9];
    notes.forEach((n, i) => {
      window.setTimeout(() => this.playTone(n, n, 0.11, 'square', this.getSfxGain(0.11)), i * 95);
    });
  }

  public playPerfectVictory(): void {
    const notes = [523.2, 659.2, 783.9, 1046.5, 1318.5];
    notes.forEach((n, i) => {
      window.setTimeout(() => this.playTone(n, n * 1.01, 0.18, 'triangle', this.getSfxGain(0.18)), i * 95);
    });
  }

  public playStageComplete(): void {
    const notes = [440, 554.4, 659.2, 880];
    notes.forEach((n, i) => {
      window.setTimeout(() => this.playTone(n, n, 0.13, 'triangle', this.getSfxGain(0.14)), i * 80);
    });
  }

  public playGameOver(): void {
    const notes = [330, 293.7, 246.9, 196];
    notes.forEach((n, i) => {
      window.setTimeout(() => this.playTone(n, n * 0.96, 0.18, 'sawtooth', this.getSfxGain(0.15)), i * 120);
    });
  }

  public dispose(): void {
    this.stopMusicTimer();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
