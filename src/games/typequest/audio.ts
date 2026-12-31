class TypeQuestAudio {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensure(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private beep(freq: number, dur: number, type: OscillatorType = 'triangle', gainPeak = 0.06): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  public keyHit(combo = 0): void {
    const pitchBoost = Math.min(180, Math.floor(combo / 3) * 14);
    this.beep(420 + pitchBoost, 0.045, 'triangle', 0.04);
  }

  public keyMiss(): void {
    this.beep(155, 0.09, 'sawtooth', 0.055);
  }

  public laser(): void {
    this.beep(760, 0.06, 'square', 0.03);
  }

  public explosion(): void {
    this.beep(110, 0.16, 'sawtooth', 0.075);
  }

  public passFanfare(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      window.setTimeout(() => this.beep(n, 0.18, 'triangle', 0.065), idx * 90);
    });
  }

  public failTone(): void {
    this.beep(260, 0.14, 'sawtooth', 0.05);
    window.setTimeout(() => this.beep(195, 0.22, 'sawtooth', 0.055), 110);
  }
}

export const tqAudio = new TypeQuestAudio();
