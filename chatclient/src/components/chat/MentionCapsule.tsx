import { forwardRef } from 'react';

interface MentionCapsuleProps {
  userId: number;
  displayName: string;
  avatarUrl?: string;
  onClick?: () => void;
  isSent?: boolean;
  className?: string;
}

/**
 * MentionCapsule - Teams-style subtle capsule for displaying mentions
 * Styling adapts to sent/received message context (consistent with quote blocks)
 */
export const MentionCapsule = forwardRef<HTMLSpanElement, MentionCapsuleProps>(
  ({ userId, displayName, onClick, isSent, className = '' }, ref) => {
    const handleClick = (e: React.MouseEvent) => {
      if (onClick) {
        e.preventDefault();
        e.stopPropagation();
        onClick();
      }
    };

    // Style based on context - consistent with quote block styling
    const bgClass = isSent
      ? 'bg-white/50 hover:bg-white/70 text-gray-700'
      : 'bg-gray-200/60 hover:bg-gray-200/80 text-gray-700';

    return (
      <span
        ref={ref}
        data-mention-user-id={userId}
        data-mention-display-name={displayName}
        onClick={handleClick}
        className={`inline-block px-1 py-0.5 mx-0.5 rounded text-sm select-none cursor-pointer transition-colors ${bgClass} ${className}`}
      >
        @{displayName}
      </span>
    );
  }
);

MentionCapsule.displayName = 'MentionCapsule';
