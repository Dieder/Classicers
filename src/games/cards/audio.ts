let audioCtx: AudioContext | null = null;
let muted = false;

function getCtx(): AudioContext | null {
  if (muted || typeof window === 'undefined') return null;
  const AudioCtor =
    window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor) return null;
  if (!audioCtx) {
    audioCtx = new AudioCtor();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function isCardSoundMuted(): boolean {
  return muted;
}

export function setCardSoundMuted(value: boolean): void {
  muted = value;
}

function playTone(freq: number, duration: number, type: OscillatorType = 'triangle', gainPeak = 0.08, delay = 0): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playCardClick(): void {
  playTone(620, 0.045, 'triangle', 0.045);
}

export function playCardSlide(): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(280, now);
  osc.frequency.exponentialRampToValueAtTime(160, now + 0.075);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.055, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.09);
}

export function playCardPair(): void {
  playTone(523.25, 0.1, 'triangle', 0.07, 0);
  playTone(659.25, 0.14, 'triangle', 0.08, 0.06);
}

export function playTrickWin(): void {
  playTone(440, 0.09, 'triangle', 0.065, 0);
  playTone(554.37, 0.1, 'triangle', 0.065, 0.06);
  playTone(659.25, 0.15, 'triangle', 0.07, 0.12);
}

export function playPenaltySound(): void {
  playTone(260, 0.14, 'sawtooth', 0.045, 0);
  playTone(195, 0.22, 'sawtooth', 0.05, 0.08);
}

export function playBombSound(): void {
  playTone(140, 0.22, 'sawtooth', 0.09, 0);
  playTone(92, 0.34, 'triangle', 0.11, 0.03);
  playTone(392, 0.18, 'triangle', 0.06, 0.08);
}

export function playVictoryChime(): void {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((n, i) => playTone(n, 0.26, 'triangle', 0.08, i * 0.085));
}
