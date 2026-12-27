import type { BreakoutSettings } from './types';

export class BreakoutAudioManager {
  private ctx: AudioContext | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private currentLevel = 1;
  private isFrozenTheme = false;
  private musicPlaying = false;
  private settings: BreakoutSettings;

  constructor(settings: BreakoutSettings) {
    this.settings = settings;
  }

  updateSettings(settings: BreakoutSettings): void {
    this.settings = settings;
    if (!this.canPlayMusic()) {
      this.stopMusic();
    } else if (this.musicPlaying && this.musicTimer === null) {
      this.startMusicLoop();
    }
  }

  setLevel(level: number, frozen = false): void {
    this.currentLevel = level;
    this.isFrozenTheme = frozen;
  }

  private ensureCtx(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (Ctor) {
        this.ctx = new Ctor();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getSfxGain(base: number): number {
    if (this.settings.muted || !this.settings.sfxEnabled) return 0;
    return base * (this.settings.masterVolume / 100) * (this.settings.sfxVolume / 100);
  }

  private getMusicGain(base: number): number {
    if (this.settings.muted || !this.settings.musicEnabled) return 0;
    return base * (this.settings.masterVolume / 100) * (this.settings.musicVolume / 100);
  }

  private canPlayMusic(): boolean {
    return (
      !this.settings.muted &&
      this.settings.musicEnabled &&
      this.settings.masterVolume > 0 &&
      this.settings.musicVolume > 0
    );
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType,
    gainVal: number,
    delay = 0,
    freqEnd?: number,
  ): void {
    if (gainVal <= 0.0005) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    }
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(gainVal, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  paddleHit(): void {
    this.playTone(300, 0.075, 'triangle', this.getSfxGain(0.16), 0, 420);
  }

  wallHit(): void {
    this.playTone(210, 0.045, 'sine', this.getSfxGain(0.09), 0, 160);
  }

  brickHit(combo = 1): void {
    const pitchBoost = Math.min(combo * 24, 240);
    this.playTone(420 + pitchBoost, 0.06, 'square', this.getSfxGain(0.065), 0, 320 + pitchBoost);
  }

  iceCrack(): void {
    const g = this.getSfxGain(0.11);
    this.playTone(1240, 0.06, 'triangle', g, 0, 880);
    this.playTone(1680, 0.05, 'sine', g * 0.7, 0.02, 1120);
  }

  brickDestroy(combo = 1, explosive = false): void {
    const boost = Math.min(combo * 28, 280);
    if (explosive) {
      this.playTone(170, 0.28, 'sawtooth', this.getSfxGain(0.16), 0, 45);
      this.playTone(110, 0.34, 'triangle', this.getSfxGain(0.14), 0.02, 38);
    } else {
      this.playTone(520 + boost, 0.1, 'triangle', this.getSfxGain(0.12), 0, 780 + boost);
    }
  }

  chainExplosion(chainLength: number): void {
    const g = this.getSfxGain(0.14);
    const pitch = Math.min(chainLength * 55, 320);
    this.playTone(200 + pitch * 0.4, 0.32, 'sawtooth', g, 0, 42);
    this.playTone(360 + pitch, 0.16, 'triangle', g * 0.7, 0.04, 620 + pitch);
  }

  bossHit(heavy = false): void {
    const g = this.getSfxGain(heavy ? 0.18 : 0.13);
    this.playTone(heavy ? 180 : 240, heavy ? 0.22 : 0.12, 'sawtooth', g, 0, heavy ? 60 : 120);
  }

  bossPhaseShift(): void {
    const g = this.getSfxGain(0.15);
    this.playTone(196, 0.25, 'sawtooth', g, 0, 293.66);
    this.playTone(293.66, 0.3, 'triangle', g, 0.15, 392);
  }

  snowstormWarning(): void {
    const g = this.getSfxGain(0.09);
    this.playTone(740, 0.22, 'sine', g, 0, 520);
    this.playTone(660, 0.26, 'sine', g * 0.8, 0.16, 440);
  }

  fireballCast(): void {
    const g = this.getSfxGain(0.14);
    this.playTone(220, 0.22, 'sawtooth', g, 0, 620);
  }

  laserShoot(): void {
    this.playTone(900, 0.08, 'sawtooth', this.getSfxGain(0.055), 0, 260);
  }

  powerUpPickup(): void {
    const g = this.getSfxGain(0.11);
    this.playTone(523.25, 0.08, 'triangle', g, 0);
    this.playTone(659.25, 0.08, 'triangle', g, 0.055);
    this.playTone(783.99, 0.14, 'triangle', g, 0.11);
  }

  shieldBounce(): void {
    const g = this.getSfxGain(0.14);
    this.playTone(280, 0.18, 'sine', g, 0, 620);
  }

  lifeLost(): void {
    const g = this.getSfxGain(0.14);
    this.playTone(330, 0.14, 'sawtooth', g * 0.7, 0, 220);
    this.playTone(240, 0.24, 'sawtooth', g * 0.7, 0.12, 120);
  }

  levelComplete(): void {
    const g = this.getSfxGain(0.12);
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => this.playTone(n, 0.16, 'triangle', g, i * 0.08));
  }

  bossVictory(): void {
    const g = this.getSfxGain(0.14);
    const notes = [392, 523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((n, i) => this.playTone(n, 0.22, 'triangle', g, i * 0.085));
  }

  gameOver(): void {
    const g = this.getSfxGain(0.12);
    const notes = [392, 349.23, 311.13, 261.63];
    notes.forEach((n, i) => this.playTone(n, 0.22, 'triangle', g, i * 0.11));
  }

  gameWon(): void {
    const g = this.getSfxGain(0.13);
    const notes = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5];
    notes.forEach((n, i) => this.playTone(n, 0.2, 'triangle', g, i * 0.09));
  }

  startMusic(): void {
    this.musicPlaying = true;
    if (!this.canPlayMusic()) return;
    if (this.musicTimer === null) {
      this.startMusicLoop();
    }
  }

  stopMusic(): void {
    this.musicPlaying = false;
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private startMusicLoop(): void {
    const classicBass = [110, 110, 130.81, 146.83, 110, 110, 164.81, 146.83];
    const frozenBass = [130.81, 130.81, 155.56, 174.61, 130.81, 116.54, 155.56, 146.83];
    const classicLead = [440, 0, 523.25, 0, 659.25, 587.33, 523.25, 392];
    const frozenLead = [523.25, 0, 622.25, 0, 783.99, 698.46, 622.25, 466.16];
    const tempoMs = Math.max(150, 225 - this.currentLevel * 3);

    this.musicTimer = window.setInterval(() => {
      if (!this.canPlayMusic() || !this.musicPlaying) return;
      const bass = this.isFrozenTheme ? frozenBass : classicBass;
      const lead = this.isFrozenTheme ? frozenLead : classicLead;
      const idx = this.musicStep % bass.length;
      const g = this.getMusicGain(0.032);
      this.playTone(bass[idx], 0.14, 'triangle', g);
      if (this.currentLevel >= 4 && lead[idx] > 0) {
        this.playTone(lead[idx], 0.09, 'sine', g * 0.45);
      }
      this.musicStep++;
    }, tempoMs);
  }

  dispose(): void {
    this.stopMusic();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
