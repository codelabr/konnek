import { useEffect, useState } from 'react';

interface CountdownOverlayProps {
  duration: number; // 3 or 10
  onComplete: () => void;
  onCancel: () => void;
}

export function CountdownOverlay({
  duration,
  onComplete,
  onCancel,
}: CountdownOverlayProps) {
  const [count, setCount] = useState(duration);

  useEffect(() => {
    if (count <= 0) {
      onComplete();
      return;
    }

    const timer = setTimeout(() => {
      setCount(count - 1);
    }, 1000);

    return () => clearTimeout(timer);
  }, [count, onComplete]);

  // Handle escape key to cancel
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCancel();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onCancel]);

  return (
    <div
      className="absolute inset-0 flex items-center justify-center bg-black/40 z-10"
      onClick={onCancel}
    >
      <div className="relative">
        {/* Animated ring */}
        <svg className="w-32 h-32" viewBox="0 0 128 128">
          <circle
            cx="64"
            cy="64"
            r="56"
            fill="none"
            stroke="rgba(255,255,255,0.3)"
            strokeWidth="8"
          />
          <circle
            cx="64"
            cy="64"
            r="56"
            fill="none"
            stroke="white"
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray="352"
            strokeDashoffset={352 * (1 - count / duration)}
            className="transition-all duration-1000 ease-linear -rotate-90 origin-center"
            style={{ transform: 'rotate(-90deg)', transformOrigin: 'center' }}
          />
        </svg>

        {/* Count number */}
        <div className="absolute inset-0 flex items-center justify-center">
          <span
            key={count}
            className="text-6xl font-bold text-white animate-pulse"
          >
            {count}
          </span>
        </div>
      </div>

      {/* Cancel hint */}
      <div className="absolute bottom-4 left-0 right-0 text-center">
        <span className="text-white/70 text-sm">
          Press ESC or tap to cancel
        </span>
      </div>
    </div>
  );
}
