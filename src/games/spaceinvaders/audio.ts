import type { SpaceInvadersSettings } from './types';

export class SpaceInvadersAudio {
  private ctx: AudioContext | null = null;
  private masterVolume = 0.7;
  private musicVolume = 0.35;
  private sfxVolume = 0.75;
  private muted = false;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private musicMode: 'off' | 'gameplay' | 'boss' = 'off';

  public applySettings(settings: SpaceInvadersSettings): void {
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
      // Ignore audio errors on restricted environments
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
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(volume, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + duration);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      source.start();
    } catch {
      // Ignore noise errors
    }
  }

  public setMusicMode(mode: 'off' | 'gameplay' | 'boss'): void {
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
    const tempoMs = this.musicMode === 'boss' ? 145 : 220;
    const bassLine =
      this.musicMode === 'boss'
        ? [110, 110, 130.8, 110, 146.8, 130.8, 123.5, 98]
        : [98, 98, 110, 98, 123.5, 110, 82.4, 87.3];

    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      const g = this.getMusicGain(0.08);
      if (g <= 0.001) return;
      const note = bassLine[this.musicStep % bassLine.length];
      this.playTone(note, note * 0.98, 0.12, this.musicMode === 'boss' ? 'sawtooth' : 'square', g);
      if (this.musicMode === 'boss' && this.musicStep % 2 === 1) {
        this.playTone(note * 2, note * 1.9, 0.08, 'triangle', g * 0.7);
      }
      this.musicStep++;
    }, tempoMs);
  }

  public playLaser(): void {
    this.playTone(880, 260, 0.09, 'square', this.getSfxGain(0.11));
  }

  public playEnemyShot(): void {
    this.playTone(260, 120, 0.08, 'sawtooth', this.getSfxGain(0.06));
  }

  public playExplosion(large = false): void {
    this.playNoise(large ? 0.38 : 0.16, this.getSfxGain(large ? 0.28 : 0.16));
    this.playTone(large ? 150 : 210, 42, large ? 0.34 : 0.14, 'triangle', this.getSfxGain(0.16));
  }

  public playShieldHit(): void {
    this.playTone(320, 150, 0.05, 'square', this.getSfxGain(0.07));
  }

  public playPlayerHit(): void {
    this.playNoise(0.32, this.getSfxGain(0.28));
    this.playTone(320, 65, 0.28, 'sawtooth', this.getSfxGain(0.2));
  }

  public playUfoSpawn(): void {
    this.playTone(540, 660, 0.14, 'sine', this.getSfxGain(0.09));
  }

  public playUfoDestroyed(): void {
    this.playTone(523, 1046, 0.18, 'triangle', this.getSfxGain(0.18));
    window.setTimeout(() => this.playTone(659, 1318, 0.22, 'triangle', this.getSfxGain(0.15)), 70);
  }

  public playPowerUp(): void {
    this.playTone(440, 660, 0.08, 'triangle', this.getSfxGain(0.16));
    window.setTimeout(() => this.playTone(660, 990, 0.12, 'triangle', this.getSfxGain(0.14)), 70);
  }

  public playBossWarning(): void {
    this.playTone(180, 140, 0.25, 'sawtooth', this.getSfxGain(0.16));
    window.setTimeout(() => this.playTone(150, 110, 0.3, 'sawtooth', this.getSfxGain(0.16)), 240);
  }

  public playBossDefeated(): void {
    this.playExplosion(true);
    window.setTimeout(() => this.playExplosion(true), 140);
    window.setTimeout(() => this.playWaveComplete(), 320);
  }

  public playWaveComplete(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      window.setTimeout(() => this.playTone(n, n * 1.01, 0.14, 'triangle', this.getSfxGain(0.14)), idx * 80);
    });
  }

  public playGameOver(): void {
    const notes = [330, 293.7, 246.9, 196];
    notes.forEach((n, idx) => {
      window.setTimeout(() => this.playTone(n, n * 0.96, 0.18, 'sawtooth', this.getSfxGain(0.14)), idx * 120);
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
