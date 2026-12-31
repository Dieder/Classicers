import type { ControlInput } from '../types';
import { HandTracking } from './HandTracking';
import { KeyboardController } from './KeyboardController';

export class InputManager {
  public readonly keyboard = new KeyboardController();
  public readonly handTracking = new HandTracking();

  public attach(): void {
    this.keyboard.attach();
  }

  public detach(): void {
    this.keyboard.detach();
    this.handTracking.stop();
  }

  public poll(nowMs: number): ControlInput {
    const kb = this.keyboard.consume();
    const ht = this.handTracking.poll(nowMs);

    return {
      flapPulse: kb.flapPulse || ht.flapPulse,
      flapStrength: ht.flapPulse ? ht.flapStrength : kb.flapStrength,
      steer: Math.abs(kb.steer) > 0.05 ? kb.steer : ht.steer,
      eggPulse: kb.eggPulse || ht.eggPulse,
      turboActive: kb.turboActive || ht.turboActive,
      pausePulse: kb.pausePulse || ht.pausePulse,
    };
  }
}
