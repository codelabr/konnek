import { useEffect, useRef } from 'react';

const EMOJI_LIST = ['👏', '👍', '❤️', '😂', '😮', '🎉'];

interface CallReactionPickerProps {
  onSelectEmoji: (emoji: string) => void;
  onClose: () => void;
}

/**
 * Floating emoji picker for group calls — appears above the React button.
 * Dark semi-transparent card matching the call controls aesthetic.
 * Closes on selection or click outside.
 */
export function CallReactionPicker({ onSelectEmoji, onClose }: CallReactionPickerProps) {
  const ref = useRef<HTMLDivElement>(null);

  // Close on click outside
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose();
      }
    };
    // Defer so the opening click doesn't immediately close it
    const id = requestAnimationFrame(() => {
      document.addEventListener('mousedown', handleClick);
    });
    return () => {
      cancelAnimationFrame(id);
      document.removeEventListener('mousedown', handleClick);
    };
  }, [onClose]);

  // Close on Escape
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [onClose]);

  return (
    <div
      ref={ref}
      className="absolute bottom-full mb-3 left-1/2 -translate-x-1/2 z-50
                 flex items-center gap-1 px-2 py-1.5
                 bg-gray-800/95 backdrop-blur-sm rounded-xl
                 shadow-xl border border-white/10
                 animate-[fade-in_150ms_ease-out]"
    >
      {EMOJI_LIST.map((emoji) => (
        <button
          key={emoji}
          onClick={() => onSelectEmoji(emoji)}
          className="w-10 h-10 flex items-center justify-center rounded-lg
                     text-2xl hover:bg-white/15 active:scale-110
                     transition-all duration-100 cursor-pointer"
        >
          {emoji}
        </button>
      ))}
    </div>
  );
}
