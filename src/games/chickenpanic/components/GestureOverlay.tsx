import { useEffect, useRef } from 'react';
import type { InputManager } from '../input/InputManager';
import type { GestureSnapshot } from '../types';

interface GestureOverlayProps {
  inputManager: InputManager;
  gesture: GestureSnapshot;
  visible: boolean;
}

export function GestureOverlay({ inputManager, gesture, visible }: GestureOverlayProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    inputManager.handTracking.attachPreview(videoRef.current, canvasRef.current);
  }, [inputManager, gesture.enabled, visible]);

  const showCard = gesture.enabled && visible;

  return (
    <>
      {/* Always mounted offscreen (NOT display:none) so mobile Safari/Chrome keep decoding camera frames */}
      <video
        ref={videoRef}
        playsInline
        autoPlay
        muted
        className="fixed -left-[9999px] top-0 w-px h-px opacity-0 pointer-events-none"
      />
      {showCard && (
        <div className="fixed top-18 right-3 sm:right-5 z-30 bg-slate-950/85 border border-white/20 rounded-xl overflow-hidden shadow-lg w-[148px] sm:w-[168px]">
          <canvas ref={canvasRef} width={168} height={126} className="block w-full h-auto bg-slate-900" />
          <div className="px-2.5 py-1.5 flex items-center justify-between text-[10px] font-bold text-slate-200 border-t border-white/10">
            <span className="truncate">
              {gesture.handsDetected > 0
                ? `${gesture.handsDetected} hand${gesture.handsDetected === 1 ? '' : 's'}`
                : 'Show hand'}
            </span>
            <span className="text-amber-300 tabular-nums">{Math.round(gesture.confidence * 100)}%</span>
          </div>
        </div>
      )}
    </>
  );
}
