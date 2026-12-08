import { useState, useCallback, useRef } from 'react';
import { X } from 'lucide-react';
import { Tooltip } from './Tooltip';

interface RippleEffect {
  id: number;
  x: number;
  y: number;
}

interface CloseButtonProps {
  onClick: () => void;
  tooltip?: string;
  size?: 'sm' | 'md';
  className?: string;
}

export function CloseButton({ onClick, tooltip, size = 'sm', className = '' }: CloseButtonProps) {
  const [isPressed, setIsPressed] = useState(false);
  const [ripples, setRipples] = useState<RippleEffect[]>([]);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const rippleIdRef = useRef(0);

  const sizeClasses = size === 'sm'
    ? 'w-8 h-8'
    : 'w-10 h-10';

  const iconSizeClasses = size === 'sm'
    ? 'w-5 h-5'
    : 'w-6 h-6';

  const createRipple = useCallback((e: React.PointerEvent) => {
    if (!buttonRef.current) return;

    const button = buttonRef.current;
    const rect = button.getBoundingClientRect();

    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const newRipple: RippleEffect = {
      id: rippleIdRef.current++,
      x,
      y,
    };

    setRipples((prev) => [...prev, newRipple]);

    // Remove ripple after animation completes
    setTimeout(() => {
      setRipples((prev) => prev.filter((r) => r.id !== newRipple.id));
    }, 500);
  }, []);

  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    setIsPressed(true);
    createRipple(e);
  }, [createRipple]);

  const handlePointerUp = useCallback(() => {
    setIsPressed(false);
  }, []);

  const handlePointerLeave = useCallback(() => {
    setIsPressed(false);
  }, []);

  const handleClick = useCallback(() => {
    onClick();
  }, [onClick]);

  const button = (
    <button
      ref={buttonRef}
      onClick={handleClick}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerLeave}
      className={`relative flex items-center justify-center rounded-lg transition-colors overflow-hidden hover:bg-gray-100 ${sizeClasses} ${className}`}
    >
      {/* Ripple effects */}
      {ripples.map((ripple) => (
        <span
          key={ripple.id}
          className="absolute rounded-full bg-gray-400/30 pointer-events-none animate-ripple"
          style={{
            left: ripple.x,
            top: ripple.y,
            transform: 'translate(-50%, -50%)',
          }}
        />
      ))}

      {/* X icon with squeeze animation */}
      <X
        className={`text-gray-600 transition-transform duration-150 ease-out ${iconSizeClasses} ${
          isPressed ? 'scale-75' : 'scale-100'
        }`}
        style={{
          transitionTimingFunction: isPressed
            ? 'cubic-bezier(0.4, 0, 0.2, 1)'
            : 'cubic-bezier(0.34, 1.56, 0.64, 1)', // Slight overshoot on release
        }}
      />
    </button>
  );

  if (tooltip) {
    return (
      <Tooltip text={tooltip} position="bottom">
        {button}
      </Tooltip>
    );
  }

  return button;
}
