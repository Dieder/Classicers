// Procedural Web Audio API sound effects for Think Double

class ThinkDoubleAudio {
  private ctx: AudioContext | null = null;
  private enabled = true;

  public setEnabled(enabled: boolean) {
    this.enabled = enabled;
  }

  private getContext(): AudioContext | null {
    if (!this.enabled) return null;
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainLevel = 0.08,
    delay = 0,
    endFreq?: number,
  ) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainLevel, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public cupPickup() {
    this.playTone(140, 0.09, 'sine', 0.06, 0, 195);
  }

  public cupShake() {
    for (let i = 0; i < 6; i++) {
      this.playTone(420 + (i % 3) * 140, 0.045, 'triangle', 0.04, i * 0.09, 260);
    }
  }

  public diceRoll() {
    for (let i = 0; i < 8; i++) {
      this.playTone(
        680 + Math.random() * 520,
        0.04,
        'square',
        0.022,
        i * 0.055 + Math.random() * 0.02,
        300,
      );
    }
  }

  public dieSelect() {
    this.playTone(540, 0.08, 'triangle', 0.07, 0, 680);
  }

  public bonusUnlock() {
    this.playTone(523.25, 0.14, 'sine', 0.08, 0);
    this.playTone(659.25, 0.16, 'sine', 0.08, 0.08);
    this.playTone(783.99, 0.22, 'sine', 0.09, 0.16);
  }

  public chain(length: number) {
    const base = 440 * Math.pow(1.09, Math.min(8, length));
    this.playTone(base, 0.16, 'triangle', 0.09, 0);
    this.playTone(base * 1.25, 0.2, 'triangle', 0.09, 0.07);
    this.playTone(base * 1.5, 0.28, 'sine', 0.1, 0.14);
  }

  public error() {
    this.playTone(210, 0.12, 'sawtooth', 0.045, 0, 150);
  }

  public roundStart() {
    this.playTone(392, 0.15, 'triangle', 0.06, 0);
    this.playTone(523.25, 0.22, 'triangle', 0.07, 0.1);
  }

  public victory() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.playTone(n, 0.3, 'triangle', 0.09, i * 0.11);
    });
  }
}

export const rcAudio = new ThinkDoubleAudio();
