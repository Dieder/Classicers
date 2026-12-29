import { PacmanSettings } from './types';

export class PacmanAudioManager {
  private ctx: AudioContext | null = null;
  private settings: PacmanSettings;
  private wakaToggle = false;
  private sirenInterval: number | null = null;
  private sirenStep = 0;

  constructor(settings: PacmanSettings) {
    this.settings = { ...settings };
  }

  public updateSettings(settings: PacmanSettings): void {
    this.settings = { ...settings };
    if (this.settings.muted || this.settings.musicVolume === 0 || this.settings.masterVolume === 0) {
      this.stopFrightenedLoop();
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.settings.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    channel: 'sfx' | 'music',
    volumeScale = 0.18,
    delay = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const channelVol = channel === 'sfx' ? this.settings.sfxVolume : this.settings.musicVolume;
    const peak = this.settings.masterVolume * channelVol * volumeScale;
    if (peak <= 0.001) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, freqStart), now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public unlock(): void {
    this.ensureContext();
  }

  public playIntro(): void {
    const notes = [
      [493.88, 0.09],
      [987.77, 0.09],
      [739.99, 0.09],
      [622.25, 0.09],
      [987.77, 0.07],
      [739.99, 0.12],
      [622.25, 0.16],
      [523.25, 0.09],
      [1046.5, 0.09],
      [783.99, 0.09],
      [659.25, 0.09],
      [1046.5, 0.07],
      [783.99, 0.12],
      [659.25, 0.16],
    ];
    let t = 0;
    for (const [freq, dur] of notes) {
      this.playTone(freq, freq, dur * 0.92, 'square', 'music', 0.1, t);
      t += dur;
    }
  }

  public playPellet(): void {
    this.wakaToggle = !this.wakaToggle;
    if (this.wakaToggle) {
      this.playTone(260, 520, 0.065, 'triangle', 'sfx', 0.14);
    } else {
      this.playTone(500, 240, 0.065, 'triangle', 'sfx', 0.14);
    }
  }

  public playPowerPellet(): void {
    this.playTone(220, 680, 0.18, 'sawtooth', 'sfx', 0.16);
    this.playTone(440, 880, 0.22, 'triangle', 'sfx', 0.14, 0.06);
  }

  public playGhostEaten(): void {
    this.playTone(320, 1280, 0.12, 'sawtooth', 'sfx', 0.2);
    this.playTone(520, 1560, 0.16, 'square', 'sfx', 0.14, 0.08);
  }

  public playFruit(): void {
    const seq = [523.25, 659.25, 783.99, 1046.5];
    seq.forEach((f, idx) => {
      this.playTone(f, f * 1.04, 0.08, 'triangle', 'sfx', 0.18, idx * 0.055);
    });
  }

  public playGoldenFruit(): void {
    const seq = [587.33, 783.99, 1046.5, 1318.5, 1567.98];
    seq.forEach((f, idx) => {
      this.playTone(f, f * 1.06, 0.11, 'square', 'sfx', 0.15, idx * 0.055);
    });
  }

  public playPowerUp(): void {
    const seq = [440, 554.37, 659.25, 880];
    seq.forEach((f, idx) => {
      this.playTone(f, f * 1.12, 0.09, 'triangle', 'sfx', 0.17, idx * 0.045);
    });
  }

  public playTeleport(): void {
    this.playTone(760, 220, 0.14, 'sine', 'sfx', 0.16);
    this.playTone(260, 880, 0.16, 'triangle', 'sfx', 0.13, 0.05);
  }

  public playExtraLife(): void {
    const seq = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    seq.forEach((f, idx) => {
      this.playTone(f, f, 0.1, 'square', 'sfx', 0.14, idx * 0.06);
    });
  }

  public playDeath(): void {
    this.stopFrightenedLoop();
    const steps = 10;
    for (let i = 0; i < steps; i++) {
      const start = 620 - i * 48;
      this.playTone(start, start - 90, 0.09, 'sawtooth', 'sfx', 0.15, i * 0.105);
    }
    this.playTone(150, 70, 0.28, 'triangle', 'sfx', 0.18, steps * 0.105);
  }

  public playLevelComplete(): void {
    this.stopFrightenedLoop();
    const seq = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5, 1318.5];
    seq.forEach((f, idx) => {
      this.playTone(f, f, 0.12, 'square', 'music', 0.13, idx * 0.09);
    });
  }

  public playGameOver(): void {
    this.stopFrightenedLoop();
    const seq = [392.0, 349.23, 329.63, 261.63];
    seq.forEach((f, idx) => {
      this.playTone(f, f * 0.94, 0.24, 'triangle', 'music', 0.16, idx * 0.2);
    });
  }

  public startFrightenedLoop(): void {
    if (this.sirenInterval !== null || this.settings.muted || typeof window === 'undefined') return;
    this.sirenStep = 0;
    this.sirenInterval = window.setInterval(() => {
      if (this.settings.muted || this.settings.musicVolume <= 0 || this.settings.masterVolume <= 0) {
        return;
      }
      const freq = this.sirenStep % 2 === 0 ? 185 : 235;
      this.sirenStep++;
      this.playTone(freq, freq * 1.18, 0.12, 'sine', 'music', 0.09);
    }, 180);
  }

  public stopFrightenedLoop(): void {
    if (this.sirenInterval !== null && typeof window !== 'undefined') {
      window.clearInterval(this.sirenInterval);
      this.sirenInterval = null;
    }
  }

  public dispose(): void {
    this.stopFrightenedLoop();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
