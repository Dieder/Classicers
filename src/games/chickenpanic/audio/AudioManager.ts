export class AudioManager {
  private ctx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxVolume = 0.7;
  private musicVolume = 0.35;
  private musicTimer: number | null = null;
  private noteIndex = 0;
  private unlocked = false;

  private readonly melody = [
    523.25, 659.25, 783.99, 659.25,
    587.33, 698.46, 880.0, 698.46,
    523.25, 659.25, 783.99, 1046.5,
    987.77, 880.0, 783.99, 659.25,
  ];

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();
      this.sfxGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxVolume;
      this.musicGain.gain.value = this.musicVolume * 0.22;
      this.sfxGain.connect(this.ctx.destination);
      this.musicGain.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    this.unlocked = true;
  }

  public setSfxVolume(vol: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, vol));
    if (this.sfxGain) this.sfxGain.gain.value = this.sfxVolume;
  }

  public setMusicVolume(vol: number): void {
    this.musicVolume = Math.max(0, Math.min(1, vol));
    if (this.musicGain) this.musicGain.gain.value = this.musicVolume * 0.22;
  }

  private musicMode: 'normal' | 'boss' | 'panic' = 'normal';

  public startMusic(isBoss = false, panicMode = false): void {
    this.stopMusic();
    if (!this.unlocked || this.musicVolume <= 0.01) return;
    this.musicMode = panicMode ? 'panic' : isBoss ? 'boss' : 'normal';
    const tempoMs = panicMode ? 120 : isBoss ? 155 : 220;
    const pitchMult = panicMode ? 1.26 : isBoss ? 0.85 : 1;
    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || !this.musicGain || this.ctx.state !== 'running') return;
      if (this.musicVolume <= 0.01) return;
      const freq = this.melody[this.noteIndex % this.melody.length] * pitchMult;
      const bassFreq = freq * 0.25;
      const now = this.ctx.currentTime;

      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = this.musicMode === 'normal' ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      env.gain.setValueAtTime(0.001, now);
      env.gain.linearRampToValueAtTime(this.musicMode === 'panic' ? 0.34 : 0.28, now + 0.02);
      env.gain.exponentialRampToValueAtTime(0.001, now + tempoMs / 1000 * 0.82);
      osc.connect(env);
      env.connect(this.musicGain);
      osc.start(now);
      osc.stop(now + tempoMs / 1000);

      if (this.noteIndex % 2 === 0) {
        const bass = this.ctx.createOscillator();
        const bEnv = this.ctx.createGain();
        bass.type = 'square';
        bass.frequency.setValueAtTime(bassFreq, now);
        bEnv.gain.setValueAtTime(0.14, now);
        bEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        bass.connect(bEnv);
        bEnv.connect(this.musicGain);
        bass.start(now);
        bass.stop(now + 0.18);
      }
      this.noteIndex++;
    }, tempoMs);
  }

  public playMilestone(): void {
    this.playTone(660, 880, 0.08, 'triangle', 0.22);
    setTimeout(() => this.playTone(880, 1320, 0.16, 'triangle', 0.22), 70);
  }

  public playZap(): void {
    this.playTone(980, 190, 0.14, 'sawtooth', 0.18);
    this.playNoise(0.1, 0.14);
  }

  public playMissionComplete(): void {
    this.playTone(587.33, 880, 0.1, 'triangle', 0.22);
    setTimeout(() => this.playTone(880, 1174.66, 0.18, 'triangle', 0.22), 85);
  }

  public stopMusic(): void {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  public playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    gainLevel = 0.2,
  ): void {
    if (this.sfxVolume <= 0.01) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, freq), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    gain.gain.setValueAtTime(gainLevel, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playNoise(duration: number, gainLevel = 0.14): void {
    if (this.sfxVolume <= 0.01) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || ctx.state !== 'running') return;
    const len = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 600;
    const gain = ctx.createGain();
    gain.gain.value = gainLevel;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    source.start();
  }

  public playFlap(): void {
    this.playTone(170, 290, 0.09, 'triangle', 0.18);
    this.playNoise(0.06, 0.07);
  }

  public playCluck(): void {
    this.playTone(620, 420, 0.08, 'square', 0.09);
    setTimeout(() => this.playTone(760, 520, 0.07, 'square', 0.07), 60);
  }

  public playPanicScream(): void {
    this.playTone(680, 1280, 0.18, 'sawtooth', 0.14);
    setTimeout(() => this.playTone(1180, 520, 0.22, 'sawtooth', 0.12), 140);
  }

  public playEggDrop(): void {
    this.playTone(460, 170, 0.14, 'sine', 0.2);
  }

  public playEggSplash(): void {
    this.playTone(260, 95, 0.18, 'triangle', 0.22);
    this.playNoise(0.14, 0.12);
  }

  public playCollectCorn(combo = 1): void {
    const boost = Math.min(400, (combo - 1) * 45);
    this.playTone(740 + boost, 1080 + boost, 0.1, 'sine', 0.18);
  }

  public playPowerup(): void {
    this.playTone(520, 780, 0.09, 'triangle', 0.2);
    setTimeout(() => this.playTone(780, 1170, 0.14, 'sine', 0.2), 75);
  }

  public playImpact(): void {
    this.playTone(150, 55, 0.24, 'sawtooth', 0.28);
    this.playNoise(0.18, 0.18);
  }

  public playNearMiss(): void {
    this.playTone(500, 920, 0.07, 'sine', 0.11);
  }

  public playTurbo(): void {
    this.playTone(220, 620, 0.2, 'sawtooth', 0.12);
  }

  public playBossAttack(): void {
    this.playTone(210, 110, 0.3, 'sawtooth', 0.2);
  }

  public playBossHit(): void {
    this.playTone(300, 130, 0.18, 'square', 0.22);
    setTimeout(() => this.playTone(420, 260, 0.12, 'triangle', 0.16), 80);
  }

  public playVictoryFanfare(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      setTimeout(() => this.playTone(n, n * 1.03, 0.22, 'triangle', 0.2), idx * 110);
    });
  }

  public dispose(): void {
    this.stopMusic();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
