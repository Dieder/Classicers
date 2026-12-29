import { useRef } from 'react';
import { RotateCcw } from 'lucide-react';

interface SpinSelectorProps {
  spinX: number;
  spinY: number;
  onChange: (spinX: number, spinY: number) => void;
  onReset: () => void;
  disabled?: boolean;
  size?: number;
}

export function SpinSelector({
  spinX,
  spinY,
  onChange,
  onReset,
  disabled = false,
  size = 64,
}: SpinSelectorProps) {
  const padRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const updateFromClient = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el || disabled) return;
    const rect = el.getBoundingClientRect();
    const r = rect.width / 2;
    const nx = (clientX - (rect.left + r)) / (r * 0.8);
    const ny = -(clientY - (rect.top + r)) / (r * 0.8);
    const len = Math.hypot(nx, ny);
    if (len > 1) {
      onChange(nx / len, ny / len);
    } else {
      onChange(nx, ny);
    }
  };

  const hasSpin = Math.abs(spinX) > 0.04 || Math.abs(spinY) > 0.04;
  const dotX = 50 + spinX * 36;
  const dotY = 50 - spinY * 36;

  return (
    <div className="flex flex-col items-center gap-1 select-none">
      <div
        ref={padRef}
        role="slider"
        aria-label="Cue ball spin selector"
        aria-valuetext={`Side ${Math.round(spinX * 100)}%, Top/Back ${Math.round(spinY * 100)}%`}
        style={{ width: size, height: size, touchAction: 'none' }}
        onPointerDown={(e) => {
          if (disabled) return;
          draggingRef.current = true;
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          updateFromClient(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return;
          updateFromClient(e.clientX, e.clientY);
        }}
        onPointerUp={() => {
          draggingRef.current = false;
        }}
        onPointerCancel={() => {
          draggingRef.current = false;
        }}
        className={`relative rounded-full border-2 border-[#D4AF5A]/80 shadow-inner ${
          disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-crosshair'
        }`}
      >
        {/* Cue ball sphere gradient */}
        <div
          className="absolute inset-0 rounded-full"
          style={{
            background:
              'radial-gradient(circle at 35% 32%, #FFFFFF 0%, #F1EFE8 58%, #B8B2A4 100%)',
          }}
        />
        {/* Max legal miscue circle */}
        <div className="absolute inset-[13%] rounded-full border border-dashed border-[#0F4C35]/35 pointer-events-none" />
        {/* Center crosshairs */}
        <div className="absolute left-1/2 top-[15%] bottom-[15%] w-px bg-[#0F4C35]/20 -translate-x-1/2 pointer-events-none" />
        <div className="absolute top-1/2 left-[15%] right-[15%] h-px bg-[#0F4C35]/20 -translate-y-1/2 pointer-events-none" />
        {/* Cue tip impact dot */}
        <div
          className="absolute w-3.5 h-3.5 rounded-full bg-[#DC2626] border-2 border-white shadow pointer-events-none -translate-x-1/2 -translate-y-1/2 transition-[left,top] duration-75"
          style={{ left: `${dotX}%`, top: `${dotY}%` }}
        />
      </div>

      <button
        type="button"
        onClick={onReset}
        disabled={disabled || !hasSpin}
        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium text-[#E9D9B8] hover:text-white disabled:opacity-40 cursor-pointer"
        title="Center cue tip (reset spin)"
      >
        <RotateCcw className="w-2.5 h-2.5" />
        {hasSpin
          ? `${spinY > 0.15 ? 'Top' : spinY < -0.15 ? 'Back' : 'Mid'} ${spinX > 0.15 ? 'R' : spinX < -0.15 ? 'L' : ''}`.trim()
          : 'Center'}
      </button>
    </div>
  );
}
