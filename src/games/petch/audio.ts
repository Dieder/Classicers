import type { PetchSettings } from './types';

export class PetchAudio {
  private ctx: AudioContext | null = null;
  private masterVolume = 0.7;
  private musicVolume = 0.3;
  private sfxVolume = 0.75;
  private muted = false;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private playingMusic = false;

  public applySettings(settings: PetchSettings): void {
    this.masterVolume = settings.masterVolume;
    this.musicVolume = settings.musicVolume;
    this.sfxVolume = settings.sfxVolume;
    this.muted = settings.muted;
    if (this.muted || this.musicVolume <= 0.01) {
      this.stopMusicTimer();
    } else if (this.playingMusic && this.musicTimer === null) {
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

  private sfxGain(scale = 1): number {
    if (this.muted) return 0;
    return Math.max(0, Math.min(1, this.masterVolume * this.sfxVolume * scale));
  }

  private musicGain(scale = 1): number {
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

  public setMusicPlaying(on: boolean): void {
    if (this.playingMusic === on) return;
    this.playingMusic = on;
    this.stopMusicTimer();
    if (on && !this.muted && this.musicVolume > 0.01) {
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
    const melody = [392, 523.2, 659.2, 523.2, 440, 587.3, 659.2, 493.8];
    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      const g = this.musicGain(0.05);
      if (g <= 0.001) return;
      const n = melody[this.musicStep % melody.length];
      this.playTone(n, n, 0.12, 'triangle', g);
      this.musicStep++;
    }, 240);
  }

  public playFootstep(): void {
    this.playTone(190, 140, 0.035, 'triangle', this.sfxGain(0.04));
  }

  public playIceSlide(): void {
    this.playTone(540, 820, 0.11, 'sine', this.sfxGain(0.11));
  }

  public playImpact(): void {
    this.playTone(180, 75, 0.09, 'square', this.sfxGain(0.12));
  }

  public playIceBreak(): void {
    this.playNoise(0.14, this.sfxGain(0.18));
    this.playTone(760, 260, 0.11, 'triangle', this.sfxGain(0.12));
  }

  public playEnemyDefeated(): void {
    this.playTone(380, 920, 0.12, 'square', this.sfxGain(0.14));
  }

  public playPlayerHit(): void {
    this.playNoise(0.28, this.sfxGain(0.24));
    this.playTone(260, 60, 0.25, 'sawtooth', this.sfxGain(0.18));
  }

  public playDiamondBonus(): void {
    const notes = [523.2, 659.2, 783.9, 1046.5, 1318.5];
    notes.forEach((n, idx) => {
      window.setTimeout(() => this.playTone(n, n, 0.16, 'triangle', this.sfxGain(0.18)), idx * 80);
    });
  }

  public playPowerUp(): void {
    this.playTone(480, 760, 0.09, 'triangle', this.sfxGain(0.16));
    window.setTimeout(() => this.playTone(760, 1140, 0.12, 'triangle', this.sfxGain(0.14)), 70);
  }

  public playLevelComplete(): void {
    const notes = [440, 554.4, 659.2, 880];
    notes.forEach((n, idx) => {
      window.setTimeout(() => this.playTone(n, n, 0.15, 'triangle', this.sfxGain(0.16)), idx * 85);
    });
  }

  public playGameOver(): void {
    const notes = [330, 293.7, 246.9, 196];
    notes.forEach((n, idx) => {
      window.setTimeout(() => this.playTone(n, n * 0.96, 0.18, 'sawtooth', this.sfxGain(0.14)), idx * 120);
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
