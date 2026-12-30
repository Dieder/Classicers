let ctx: AudioContext | null = null;
let muted = false;

function getCtx(): AudioContext | null {
  if (muted || typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!ctx) ctx = new Ctor();
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }
  return ctx;
}

export function isHeatSoundMuted(): boolean {
  return muted;
}

export function setHeatSoundMuted(v: boolean): void {
  muted = v;
}

function tone(
  freqStart: number,
  freqEnd: number,
  dur: number,
  type: OscillatorType,
  peak: number,
  delay = 0,
): void {
  const c = getCtx();
  if (!c) return;
  const now = c.currentTime + delay;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(25, freqEnd), now + dur);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(peak, now + 0.018);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  osc.connect(gain);
  gain.connect(c.destination);
  osc.start(now);
  osc.stop(now + dur + 0.03);
}

export function playGearShift(): void {
  tone(170, 95, 0.08, 'square', 0.055, 0);
  tone(240, 140, 0.09, 'sawtooth', 0.04, 0.045);
}

export function playEngineRev(speed: number): void {
  const pitch = Math.min(340, 90 + speed * 26);
  tone(75, pitch, 0.28, 'sawtooth', 0.055, 0);
  tone(150, pitch * 1.4, 0.26, 'triangle', 0.03, 0.02);
}

export function playHeatPay(): void {
  tone(420, 180, 0.16, 'sawtooth', 0.05, 0);
  tone(900, 320, 0.12, 'triangle', 0.035, 0.03);
}

export function playCooldownSound(): void {
  tone(520, 740, 0.16, 'sine', 0.05, 0);
  tone(660, 880, 0.18, 'triangle', 0.045, 0.06);
}

export function playSlipstreamWhoosh(): void {
  tone(260, 620, 0.2, 'triangle', 0.06, 0);
  tone(180, 480, 0.22, 'sine', 0.04, 0.05);
}

export function playSpinOutSound(): void {
  tone(680, 110, 0.38, 'sawtooth', 0.08, 0);
  tone(440, 80, 0.32, 'square', 0.05, 0.08);
}

export function playCheckeredFlag(): void {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((n, i) => tone(n, n * 1.01, 0.28, 'triangle', 0.075, i * 0.09));
}
