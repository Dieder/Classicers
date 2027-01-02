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

  private ambienceInterval: number | null = null;
  private ambienceMode: 'bright' | 'twilight' | 'night' = 'bright';
  private ambienceStep = 0;

  public setLevelAmbience(level: number): void {
    const next: 'bright' | 'twilight' | 'night' =
      level === 10 ? 'night' : level === 9 ? 'twilight' : 'bright';
    if (this.ambienceMode === next && this.ambienceInterval !== null) return;
    this.ambienceMode = next;
    this.stopAmbience();
    if (next === 'bright' || this.settings.muted || typeof window === 'undefined') return;
    const notes =
      next === 'twilight'
        ? [293.66, 349.23, 440.0, 329.63, 261.63, 392.0]
        : [196.0, 233.08, 293.66, 220.0, 174.61, 246.94];
    const intervalMs = next === 'twilight' ? 1450 : 1850;
    this.ambienceInterval = window.setInterval(() => {
      if (this.settings.muted || this.settings.musicVolume <= 0 || this.settings.masterVolume <= 0) {
        return;
      }
      const f = notes[this.ambienceStep % notes.length];
      this.ambienceStep++;
      this.playTone(f, f * 0.992, 0.95, 'sine', 'music', next === 'night' ? 0.04 : 0.05);
      // Occasional distant soft cat cue in Midnight Cheese Run
      if (next === 'night' && this.ambienceStep % 7 === 0) {
        this.playCatMeow(0.045, 0.25);
      }
    }, intervalMs);
  }

  public stopAmbience(): void {
    if (this.ambienceInterval !== null && typeof window !== 'undefined') {
      window.clearInterval(this.ambienceInterval);
      this.ambienceInterval = null;
    }
  }

  public playCatMeow(volumeScale = 0.09, delay = 0): void {
    this.playTone(540, 740, 0.14, 'triangle', 'sfx', volumeScale, delay);
    this.playTone(740, 440, 0.22, 'sine', 'sfx', volumeScale * 0.9, delay + 0.13);
  }

  public playBonusFood(kind?: string): void {
    if (kind === 'cookie') {
      // Crisp cookie crunch
      this.playTone(900, 320, 0.06, 'sawtooth', 'sfx', 0.12, 0);
      this.playTone(620, 980, 0.08, 'triangle', 'sfx', 0.15, 0.05);
      this.playTone(880, 1174.66, 0.12, 'triangle', 'sfx', 0.14, 0.11);
      return;
    }
    if (kind === 'candy') {
      // Cheerful candy pop
      this.playTone(520, 1220, 0.09, 'sine', 'sfx', 0.16, 0);
      this.playTone(659.25, 1318.5, 0.11, 'triangle', 'sfx', 0.15, 0.06);
      return;
    }
    if (kind === 'chocolate') {
      // Rich chocolate chord
      [392.0, 493.88, 587.33, 783.99].forEach((f, idx) => {
        this.playTone(f, f * 1.02, 0.12, 'triangle', 'sfx', 0.14, idx * 0.045);
      });
      return;
    }
    // Peanuts crisp chime
    this.playTone(660, 880, 0.07, 'triangle', 'sfx', 0.15, 0);
    this.playTone(880, 1320, 0.11, 'sine', 'sfx', 0.15, 0.06);
  }

  public playPellet(): void {
    // Soft satisfying mouse cheese nibble + tiny squeak highlight
    this.wakaToggle = !this.wakaToggle;
    if (this.wakaToggle) {
      this.playTone(420, 690, 0.055, 'triangle', 'sfx', 0.11);
      this.playTone(1180, 1480, 0.03, 'sine', 'sfx', 0.04, 0.015);
    } else {
      this.playTone(560, 340, 0.055, 'triangle', 'sfx', 0.11);
    }
  }

  public playPowerPellet(): void {
    // Funny sour candy zing + magical power-up burst
    this.playTone(300, 980, 0.12, 'sawtooth', 'sfx', 0.12);
    this.playTone(1120, 620, 0.09, 'square', 'sfx', 0.09, 0.09);
    this.playTone(523.25, 1046.5, 0.24, 'triangle', 'sfx', 0.15, 0.14);
    this.playTone(783.99, 1567.98, 0.26, 'sine', 'sfx', 0.12, 0.2);
  }

  public playGhostEaten(): void {
    // Playful cartoon cat poof + upward bonus chime
    this.playCatMeow(0.11, 0);
    this.playTone(520, 1420, 0.14, 'triangle', 'sfx', 0.16, 0.06);
  }

  public playFruit(): void {
    this.playBonusFood('chocolate');
  }

  public playGoldenFruit(): void {
    const seq = [587.33, 783.99, 1046.5, 1318.5, 1567.98];
    seq.forEach((f, idx) => {
      this.playTone(f, f * 1.05, 0.11, 'triangle', 'sfx', 0.14, idx * 0.055);
    });
  }

  public playPowerUp(): void {
    const seq = [440, 554.37, 659.25, 880];
    seq.forEach((f, idx) => {
      this.playTone(f, f * 1.12, 0.09, 'triangle', 'sfx', 0.15, idx * 0.045);
    });
  }

  public playTeleport(): void {
    this.playTone(760, 220, 0.14, 'sine', 'sfx', 0.14);
    this.playTone(260, 880, 0.16, 'triangle', 'sfx', 0.12, 0.05);
  }

  public playExtraLife(): void {
    const seq = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    seq.forEach((f, idx) => {
      this.playTone(f, f, 0.1, 'triangle', 'sfx', 0.14, idx * 0.06);
    });
  }

  public playDeath(): void {
    this.stopFrightenedLoop();
    // Playful cartoon mouse surprise squeak + spring boing
    this.playTone(1240, 1680, 0.09, 'sine', 'sfx', 0.14, 0);
    this.playTone(580, 280, 0.16, 'triangle', 'sfx', 0.15, 0.08);
    this.playTone(420, 620, 0.1, 'sine', 'sfx', 0.12, 0.24);
    this.playTone(360, 140, 0.3, 'triangle', 'sfx', 0.15, 0.36);
  }

  public playLevelComplete(): void {
    this.stopFrightenedLoop();
    const seq = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5, 1318.5];
    seq.forEach((f, idx) => {
      this.playTone(f, f, 0.12, 'triangle', 'music', 0.14, idx * 0.09);
    });
  }

  public playGameOver(): void {
    this.stopFrightenedLoop();
    this.stopAmbience();
    const seq = [392.0, 349.23, 329.63, 261.63];
    seq.forEach((f, idx) => {
      this.playTone(f, f * 0.94, 0.24, 'triangle', 'music', 0.15, idx * 0.2);
    });
  }

  public startFrightenedLoop(): void {
    if (this.sirenInterval !== null || this.settings.muted || typeof window === 'undefined') return;
    this.sirenStep = 0;
    this.sirenInterval = window.setInterval(() => {
      if (this.settings.muted || this.settings.musicVolume <= 0 || this.settings.masterVolume <= 0) {
        return;
      }
      const freq = this.sirenStep % 2 === 0 ? 220 : 293.66;
      this.sirenStep++;
      this.playTone(freq, freq * 1.15, 0.11, 'sine', 'music', 0.075);
    }, 190);
  }

  public stopFrightenedLoop(): void {
    if (this.sirenInterval !== null && typeof window !== 'undefined') {
      window.clearInterval(this.sirenInterval);
      this.sirenInterval = null;
    }
  }

  public dispose(): void {
    this.stopFrightenedLoop();
    this.stopAmbience();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
