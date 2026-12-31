import type { EngineSnapshot, GestureSnapshot } from '../types';

interface DebugOverlayProps {
  snap: EngineSnapshot;
  gesture: GestureSnapshot;
  visible: boolean;
}

export function DebugOverlay({ snap, gesture, visible }: DebugOverlayProps) {
  if (!visible) return null;
  return (
    <div className="fixed bottom-24 left-4 z-30 bg-slate-950/85 border border-emerald-400/40 rounded-lg px-3 py-2 text-[11px] font-mono text-emerald-200 pointer-events-none space-y-0.5">
      <div>FPS: {snap.fps} | Obs: {snap.obstacleCount}</div>
      <div>Pos Y: {snap.chickenY} | Vel: ({snap.velocityX}, {snap.velocityY})</div>
      <div>Cam: {gesture.status} | Hands: {gesture.handsDetected} | Conf: {Math.round(gesture.confidence * 100)}%</div>
      <div>Gesture: {gesture.activeGesture} | FlapRate: {gesture.flapRate}/s</div>
    </div>
  );
}
