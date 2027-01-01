let audioCtx: AudioContext | null = null;
let soundEnabled = true;

export function isRifrijkSoundEnabled(): boolean {
  return soundEnabled;
}

export function setRifrijkSoundEnabled(enabled: boolean): void {
  soundEnabled = enabled;
}

function getCtx(): AudioContext | null {
  if (!soundEnabled || typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function tone(
  freq: number,
  duration: number,
  type: OscillatorType = 'sine',
  gainPeak = 0.08,
  delay = 0,
  freqEnd?: number,
): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (freqEnd !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
  }
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playTilePlace(): void {
  tone(260, 0.14, 'triangle', 0.09, 0, 140);
  tone(520, 0.18, 'sine', 0.04, 0.03, 660);
}

export function playCoralPlace(): void {
  tone(580, 0.1, 'sine', 0.07, 0, 740);
}

export function playFishAttract(): void {
  tone(523, 0.12, 'sine', 0.07, 0);
  tone(659, 0.14, 'sine', 0.07, 0.07);
  tone(784, 0.22, 'sine', 0.08, 0.14);
}

export function playHazardAlert(): void {
  tone(190, 0.22, 'sawtooth', 0.05, 0, 110);
  tone(145, 0.28, 'triangle', 0.07, 0.08, 95);
}

export function playRepair(): void {
  tone(440, 0.12, 'sine', 0.06, 0);
  tone(660, 0.18, 'sine', 0.07, 0.07);
}

export function playShield(): void {
  tone(392, 0.16, 'triangle', 0.06, 0);
  tone(587, 0.24, 'sine', 0.07, 0.06);
}

export function playVictory(): void {
  const notes = [523, 659, 784, 1046];
  notes.forEach((n, i) => tone(n, 0.34, 'triangle', 0.08, i * 0.11));
}
