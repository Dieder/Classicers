let audioCtx: AudioContext | null = null;
let muted = false;

function getCtx(): AudioContext | null {
  if (muted || typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextCtor =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioContextCtor) {
      audioCtx = new AudioContextCtor();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function setSoundMuted(next: boolean): void {
  muted = next;
}

export function isSoundMuted(): boolean {
  return muted;
}

function tone(freq: number, duration: number, type: OscillatorType = 'sine', gain = 0.08, delay = 0): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(gain, now + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(g);
  g.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export const sfx = {
  place: () => tone(360, 0.09, 'triangle', 0.09),
  capture: () => {
    tone(240, 0.08, 'triangle', 0.1);
    tone(180, 0.1, 'sine', 0.07, 0.05);
  },
  roll: () => {
    tone(190, 0.04, 'triangle', 0.07, 0);
    tone(260, 0.04, 'triangle', 0.07, 0.05);
    tone(310, 0.05, 'triangle', 0.07, 0.1);
  },
  select: () => tone(520, 0.05, 'sine', 0.05),
  win: () => {
    tone(440, 0.14, 'triangle', 0.08, 0);
    tone(554.37, 0.14, 'triangle', 0.08, 0.09);
    tone(659.25, 0.24, 'triangle', 0.09, 0.18);
  },
  lose: () => {
    tone(329.63, 0.16, 'sine', 0.07, 0);
    tone(261.63, 0.24, 'sine', 0.07, 0.12);
  },
  draw: () => {
    tone(392, 0.14, 'sine', 0.07, 0);
    tone(392, 0.16, 'sine', 0.06, 0.12);
  },
};
