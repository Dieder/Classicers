import type { BookwormSettings } from './types';

export class BookwormAudio {
  private ctx: AudioContext | null = null;
  private masterVolume = 0.7;
  private musicVolume = 0.25;
  private sfxVolume = 0.75;
  private muted = false;

  public applySettings(settings: BookwormSettings): void {
    this.masterVolume = settings.masterVolume;
    this.musicVolume = settings.musicVolume;
    this.sfxVolume = settings.sfxVolume;
    this.muted = settings.muted;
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

  private playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delaySec = 0,
  ): void {
    if (!this.ctx || volume <= 0.001) return;
    try {
      const now = this.ctx.currentTime + delaySec;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(25, endFreq), now + duration);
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

  public playSelect(stepIndex = 0): void {
    const base = 360 + Math.min(10, stepIndex) * 42;
    this.playTone(base, base * 1.06, 0.045, 'triangle', this.sfxGain(0.11));
  }

  public playValidWord(length = 4): void {
    const notes = length >= 6 ? [523.2, 659.2, 783.9, 1046.5] : [440, 554.4, 659.2];
    notes.forEach((n, idx) =>
      this.playTone(n, n, 0.12, 'triangle', this.sfxGain(0.15), idx * 0.06),
    );
  }

  public playInvalidWord(): void {
    this.playTone(210, 145, 0.14, 'sawtooth', this.sfxGain(0.11));
  }

  public playTilePop(): void {
    this.playTone(620, 260, 0.06, 'sine', this.sfxGain(0.08));
  }

  public playTileFall(): void {
    this.playTone(170, 95, 0.055, 'triangle', this.sfxGain(0.07), 0.14);
  }

  public playBonusCreated(): void {
    this.playTone(880, 1320, 0.12, 'sine', this.sfxGain(0.14));
    this.playTone(1174, 1568, 0.15, 'triangle', this.sfxGain(0.12), 0.07);
  }

  public playBurningAppear(): void {
    this.playTone(300, 210, 0.16, 'square', this.sfxGain(0.1));
    this.playTone(240, 180, 0.18, 'square', this.sfxGain(0.09), 0.12);
  }

  public playBurningExtinguish(): void {
    this.playTone(540, 980, 0.14, 'sine', this.sfxGain(0.14));
  }

  public playScramble(): void {
    [320, 420, 520, 380, 620].forEach((f, i) =>
      this.playTone(f, f * 1.1, 0.05, 'triangle', this.sfxGain(0.1), i * 0.04),
    );
  }

  public playLevelUp(): void {
    [523.2, 659.2, 783.9, 1046.5, 1318.5].forEach((n, idx) =>
      this.playTone(n, n, 0.18, 'triangle', this.sfxGain(0.17), idx * 0.08),
    );
  }

  public playGameOver(): void {
    [330, 293.7, 246.9, 196].forEach((n, idx) =>
      this.playTone(n, n * 0.94, 0.2, 'sawtooth', this.sfxGain(0.13), idx * 0.12),
    );
  }

  public dispose(): void {
    void this.musicVolume;
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
