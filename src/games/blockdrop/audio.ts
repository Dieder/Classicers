export class BlockDropAudio {
  private ctx: AudioContext | null = null;
  private masterVolume = 0.7;
  private sfxVolume = 0.85;
  private musicVolume = 0.25;
  private muted = false;
  private musicTimer: number | null = null;
  private beatIdx = 0;

  configure(opts: {
    masterVolume: number;
    sfxVolume: number;
    musicVolume: number;
    muted: boolean;
  }): void {
    this.masterVolume = Math.max(0, Math.min(1, opts.masterVolume));
    this.sfxVolume = Math.max(0, Math.min(1, opts.sfxVolume));
    this.musicVolume = Math.max(0, Math.min(1, opts.musicVolume));
    this.muted = opts.muted;
    if (this.muted || this.musicVolume <= 0 || this.masterVolume <= 0) {
      this.stopMusic();
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || this.masterVolume <= 0) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    durationSec: number,
    type: OscillatorType = 'triangle',
    gain = 0.14,
    endFreq?: number,
    delaySec = 0,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || this.sfxVolume <= 0) return;
    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + durationSec);
    }
    const peak = Math.max(0.0001, gain * this.masterVolume * this.sfxVolume);
    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.linearRampToValueAtTime(peak, now + 0.008);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  playMove(): void {
    this.tone(240, 0.04, 'sine', 0.07, 290);
  }

  playRotate(): void {
    this.tone(360, 0.055, 'triangle', 0.09, 520);
  }

  playHold(): void {
    this.tone(320, 0.08, 'sine', 0.09, 480);
  }

  playSoftDrop(): void {
    this.tone(170, 0.035, 'sine', 0.05, 130);
  }

  playHardDrop(): void {
    this.tone(150, 0.11, 'square', 0.09, 55);
    this.tone(95, 0.14, 'triangle', 0.11, 45, 0.01);
  }

  playLock(): void {
    this.tone(190, 0.06, 'triangle', 0.08, 120);
  }

  playLineClear(lines: number): void {
    const base = lines >= 4 ? [523, 659, 784, 1046] : lines === 3 ? [440, 554, 659] : lines === 2 ? [392, 523] : [349, 440];
    base.forEach((f, idx) => {
      this.tone(f, lines >= 4 ? 0.22 : 0.14, lines >= 4 ? 'sawtooth' : 'triangle', lines >= 4 ? 0.1 : 0.11, f * 1.03, idx * 0.055);
    });
  }

  playExplosion(chainDepth = 1): void {
    const pitchBoost = Math.min(2.0, 1 + (chainDepth - 1) * 0.18);
    this.tone(120 * pitchBoost, 0.22, 'sawtooth', 0.13, 38);
    this.tone(240 * pitchBoost, 0.18, 'square', 0.08, 60, 0.03);
    if (chainDepth >= 2) {
      this.tone(520 * pitchBoost, 0.18, 'triangle', 0.1, 780 * pitchBoost, 0.06);
    }
  }

  playCombo(combo: number): void {
    const f = 380 + Math.min(8, combo) * 65;
    this.tone(f, 0.1, 'sine', 0.09, f * 1.25);
  }

  playPowerUp(): void {
    [440, 554, 659, 880].forEach((f, idx) => {
      this.tone(f, 0.13, 'triangle', 0.1, f * 1.04, idx * 0.045);
    });
  }

  playLevelUp(): void {
    [392, 494, 587, 784].forEach((f, idx) => {
      this.tone(f, 0.18, 'triangle', 0.12, f * 1.02, idx * 0.075);
    });
  }

  playHint(): void {
    this.tone(660, 0.09, 'sine', 0.07, 880);
  }

  playShieldSave(): void {
    [523, 392, 659, 1046].forEach((f, idx) => {
      this.tone(f, 0.16, 'triangle', 0.12, undefined, idx * 0.05);
    });
  }

  playGameOver(): void {
    [330, 294, 247, 196].forEach((f, idx) => {
      this.tone(f, 0.24, 'sawtooth', 0.09, f * 0.92, idx * 0.12);
    });
  }

  playVictory(): void {
    [523, 659, 784, 659, 1046].forEach((f, idx) => {
      this.tone(f, 0.22, 'triangle', 0.12, undefined, idx * 0.09);
    });
  }

  startMusic(tempoMs = 420): void {
    if (this.musicTimer !== null || this.muted || this.musicVolume <= 0 || this.masterVolume <= 0) {
      return;
    }
    const notes = [196, 220, 247, 294, 262, 247, 220, 175];
    this.musicTimer = window.setInterval(() => {
      const ctx = this.ensureContext();
      if (!ctx || this.muted || this.musicVolume <= 0) return;
      const freq = notes[this.beatIdx % notes.length];
      this.beatIdx++;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      const peak = Math.max(0.0001, 0.032 * this.masterVolume * this.musicVolume);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.3);
    }, tempoMs);
  }

  stopMusic(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  dispose(): void {
    this.stopMusic();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
