import type { ReactNode } from 'react';
import { clsx } from 'clsx';

export type StatusIndicator = 'connected' | 'connecting' | 'disconnected' | 'failed' | null;

interface ContactNavItemProps {
  icon: ReactNode;
  title: string;
  subtitle: string;
  badge?: number;
  isActive: boolean;
  isHighlighted?: boolean;
  statusIndicator?: StatusIndicator;
  onClick: () => void;
}

export function ContactNavItem({
  icon,
  title,
  subtitle,
  badge,
  isActive,
  isHighlighted = false,
  statusIndicator,
  onClick,
}: ContactNavItemProps) {
  const baseClasses = "mx-2 px-2 py-3 flex items-center gap-3 rounded-lg hover:bg-gray-100 transition-colors cursor-pointer";
  const activeClass = isActive ? "bg-brand-50" : "";

  return (
    <button
      onClick={onClick}
      className={`${baseClasses} ${activeClass} w-[calc(100%-1rem)]`}
    >
      {/* Icon */}
      <div className="relative w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center flex-shrink-0">
        <span className="text-gray-600">{icon}</span>
        {/* Status indicator dot */}
        {statusIndicator && (
          <div
            className={clsx(
              'absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-white',
              statusIndicator === 'connected' && 'bg-green-500',
              statusIndicator === 'connecting' && 'bg-yellow-500 animate-pulse',
              statusIndicator === 'disconnected' && 'bg-gray-400',
              statusIndicator === 'failed' && 'bg-red-500'
            )}
          />
        )}
      </div>

      {/* Text content */}
      <div className="flex-1 min-w-0 text-left">
        <h3 className={`text-[15px] truncate ${isActive ? 'font-bold text-gray-900' : 'font-semibold text-gray-900'}`}>
          {title}
        </h3>
        <p className="text-xs text-gray-500 truncate">
          {subtitle}
        </p>
      </div>

      {/* Badge */}
      {badge !== undefined && badge > 0 && (
        <div
          className={`text-xs font-semibold rounded-full min-w-[20px] h-5 px-1.5 flex items-center justify-center flex-shrink-0 ${
            isHighlighted
              ? 'bg-brand-500 text-white'
              : 'bg-gray-200 text-gray-600'
          }`}
        >
          {badge > 99 ? '99+' : badge}
        </div>
      )}
    </button>
  );
}
