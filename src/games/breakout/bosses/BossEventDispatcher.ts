import type { BossEvent } from './types';

export type BossEventListener = (event: BossEvent) => void;

export class BossEventDispatcher {
  private listeners = new Set<BossEventListener>();

  subscribe(listener: BossEventListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  dispatch(event: BossEvent): void {
    for (const listener of this.listeners) {
      listener(event);
    }
  }

  clear(): void {
    this.listeners.clear();
  }
}
