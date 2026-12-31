import type { ControlInput } from '../types';

export class KeyboardController {
  private keys = new Set<string>();
  private flapQueued = false;
  private eggQueued = false;
  private pauseQueued = false;
  private attached = false;

  private readonly onKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyE', 'KeyS', 'KeyA', 'KeyD', 'ShiftLeft', 'ShiftRight', 'Escape'].includes(code)) {
      e.preventDefault();
    }
    if (!this.keys.has(code)) {
      if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') this.flapQueued = true;
      if (code === 'KeyE' || code === 'KeyS') this.eggQueued = true;
      if (code === 'Escape' || code === 'KeyP') this.pauseQueued = true;
    }
    this.keys.add(code);
  };

  private readonly onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private readonly onBlur = () => {
    this.keys.clear();
  };

  public attach(): void {
    if (this.attached || typeof window === 'undefined') return;
    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    this.attached = true;
  }

  public detach(): void {
    if (!this.attached || typeof window === 'undefined') return;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.keys.clear();
    this.attached = false;
  }

  public triggerFlap(): void {
    this.flapQueued = true;
  }

  public triggerEgg(): void {
    this.eggQueued = true;
  }

  public consume(): ControlInput {
    const left = this.keys.has('ArrowLeft') || this.keys.has('KeyA');
    const right = this.keys.has('ArrowRight') || this.keys.has('KeyD');
    const steer = (right ? 1 : 0) - (left ? 1 : 0);
    const turboActive = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');

    const input: ControlInput = {
      flapPulse: this.flapQueued,
      flapStrength: 1.0,
      steer,
      eggPulse: this.eggQueued,
      turboActive,
      pausePulse: this.pauseQueued,
    };

    this.flapQueued = false;
    this.eggQueued = false;
    this.pauseQueued = false;
    return input;
  }
}
