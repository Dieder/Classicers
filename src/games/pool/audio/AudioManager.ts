/**
 * Procedural Web Audio API sound & ambient lounge music manager for 8-Ball Pool.
 * Zero external audio assets required; all hits scale dynamically with collision impulse.
 */

export interface AudioSettings {
  masterVolume: number; // 0..1
  sfxVolume: number; // 0..1
  musicVolume: number; // 0..1
  muted: boolean;
}

export class PoolAudioManager {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private musicTimer: number | null = null;
  private musicChordIndex = 0;
  private musicGain: GainNode | null = null;
  private settings: AudioSettings = {
    masterVolume: 0.8,
    sfxVolume: 0.85,
    musicVolume: 0.2,
    muted: false,
  };

  constructor(initial?: Partial<AudioSettings>) {
    if (initial) this.settings = { ...this.settings, ...initial };
  }

  public updateSettings(next: Partial<AudioSettings>): void {
    this.settings = { ...this.settings, ...next };
    if (this.musicGain && this.ctx) {
      const target = this.settings.muted ? 0 : this.settings.masterVolume * this.settings.musicVolume * 0.14;
      this.musicGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.12);
    }
    if (!this.settings.muted && this.settings.musicVolume > 0.01 && this.ctx) {
      this.startAmbientMusic();
    } else {
      this.stopAmbientMusic();
    }
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.createNoiseBuffer();
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0;
      this.musicGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    if (!this.settings.muted && this.settings.musicVolume > 0.01) {
      this.startAmbientMusic();
    }
  }

  private createNoiseBuffer(): void {
    if (!this.ctx) return;
    const len = Math.floor(this.ctx.sampleRate * 0.18);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  private sfxGain(scale = 1): number {
    if (this.settings.muted) return 0;
    return Math.max(0, Math.min(1, this.settings.masterVolume * this.settings.sfxVolume * scale));
  }

  /** Crisp leather-tip chalked cue strike sound. */
  public playCueStrike(power = 0.5): void {
    if (!this.ctx) return;
    const gainLevel = this.sfxGain(0.4 + power * 0.55);
    if (gainLevel < 0.01) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220 + power * 130, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.055);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gainLevel * 0.7, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.075);

    if (this.noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1800 + power * 900;
      filter.Q.value = 3.2;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(gainLevel * 0.45, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
      noise.connect(filter);
      filter.connect(ng);
      ng.connect(this.ctx.destination);
      noise.start(now);
      noise.stop(now + 0.04);
    }
  }

  /** Iconic sharp phenolic ball-to-ball clack scaled by collision impulse. */
  public playBallCollision(intensity = 0.5): void {
    if (!this.ctx) return;
    const amp = Math.max(0.05, Math.min(1, intensity));
    const gainLevel = this.sfxGain(0.18 + amp * 0.65);
    if (gainLevel < 0.01) return;
    const now = this.ctx.currentTime;

    const freqs = [2450, 3920, 5200];
    for (let i = 0; i < freqs.length; i++) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      const jitter = 0.96 + Math.random() * 0.08;
      osc.frequency.setValueAtTime(freqs[i] * jitter, now);
      const g = this.ctx.createGain();
      const partial = i === 0 ? 0.55 : i === 1 ? 0.28 : 0.14;
      g.gain.setValueAtTime(gainLevel * partial, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.022 + i * 0.005);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.045);
    }
  }

  /** Soft rubber cushion thud. */
  public playCushionBounce(intensity = 0.4): void {
    if (!this.ctx) return;
    const amp = Math.max(0.05, Math.min(1, intensity));
    const gainLevel = this.sfxGain(0.16 + amp * 0.55);
    if (gainLevel < 0.01) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140 + amp * 40, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.08);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gainLevel * 0.6, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  /** Hollow wooden/leather pocket drop rattle. */
  public playPocketDrop(): void {
    if (!this.ctx) return;
    const gainLevel = this.sfxGain(0.7);
    if (gainLevel < 0.01) return;
    const now = this.ctx.currentTime;

    const drops = [0, 0.07, 0.14];
    drops.forEach((delay, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(185 - idx * 28, now + delay);
      osc.frequency.exponentialRampToValueAtTime(62, now + delay + 0.09);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(gainLevel * (0.48 - idx * 0.12), now + delay);
      g.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.12);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + 0.13);
    });
  }

  public playFoul(): void {
    if (!this.ctx) return;
    const gainLevel = this.sfxGain(0.45);
    if (gainLevel < 0.01) return;
    const now = this.ctx.currentTime;

    [220, 175].forEach((freq, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = freq;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 600;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(gainLevel * 0.28, now + i * 0.14);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.14 + 0.22);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now + i * 0.14);
      osc.stop(now + i * 0.14 + 0.24);
    });
  }

  public playTurnChange(): void {
    if (!this.ctx) return;
    const gainLevel = this.sfxGain(0.26);
    if (gainLevel < 0.01) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(523.25, now);
    osc.frequency.setValueAtTime(659.25, now + 0.08);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gainLevel * 0.35, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  public playVictory(): void {
    if (!this.ctx) return;
    const gainLevel = this.sfxGain(0.55);
    if (gainLevel < 0.01) return;
    const now = this.ctx.currentTime;

    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(gainLevel * 0.38, now + i * 0.11);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.11 + 0.45);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now + i * 0.11);
      osc.stop(now + i * 0.11 + 0.48);
    });
  }

  /** Subtle warm lounge jazz chord pad when Music volume > 0. */
  private startAmbientMusic(): void {
    if (this.musicTimer !== null || !this.ctx || !this.musicGain) return;
    const chords = [
      [196.0, 246.94, 293.66, 369.99], // Gmaj7
      [164.81, 196.0, 246.94, 293.66], // Em7
      [220.0, 261.63, 329.63, 392.0], // Am7
      [146.83, 220.0, 261.63, 329.63], // D9
    ];

    const playChord = () => {
      if (!this.ctx || !this.musicGain || this.settings.muted || this.settings.musicVolume <= 0.01) return;
      const now = this.ctx.currentTime;
      const targetGain = this.settings.masterVolume * this.settings.musicVolume * 0.12;
      this.musicGain.gain.setTargetAtTime(targetGain, now, 0.4);

      const chord = chords[this.musicChordIndex % chords.length];
      this.musicChordIndex++;
      chord.forEach((freq) => {
        if (!this.ctx || !this.musicGain) return;
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = freq;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.22, now + 0.8);
        g.gain.exponentialRampToValueAtTime(0.001, now + 3.9);
        osc.connect(g);
        g.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 4.1);
      });
    };

    playChord();
    this.musicTimer = window.setInterval(playChord, 4000);
  }

  private stopAmbientMusic(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  public dispose(): void {
    this.stopAmbientMusic();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
