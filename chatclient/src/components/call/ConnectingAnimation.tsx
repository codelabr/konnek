import { useTranslation } from 'react-i18next';

interface ConnectingAnimationProps {
  avatarUrl?: string;
  displayName: string;
}

export function ConnectingAnimation({ avatarUrl, displayName }: ConnectingAnimationProps) {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col items-center justify-center h-full bg-gradient-to-b from-gray-900 to-gray-800">
      {/* Avatar with subtle pulse */}
      <div className="relative mb-6">
        <div className="absolute inset-0 rounded-full bg-green-500/20 animate-pulse" style={{ transform: 'scale(1.15)' }} />
        {avatarUrl ? (
          <img
            src={avatarUrl}
            alt={displayName}
            className="w-28 h-28 rounded-full object-cover relative z-10 ring-4 ring-green-500/50"
            onError={(e) => {
              (e.target as HTMLImageElement).style.display = 'none';
              const fallback = (e.target as HTMLImageElement).nextElementSibling as HTMLElement;
              if (fallback) fallback.style.display = 'flex';
            }}
          />
        ) : null}
        <div
          className="w-28 h-28 rounded-full bg-brand-600 items-center justify-center text-white font-bold text-3xl relative z-10 ring-4 ring-green-500/50"
          style={{ display: avatarUrl ? 'none' : 'flex' }}
        >
          {(displayName || '?').charAt(0).toUpperCase()}
        </div>
      </div>

      {/* Name */}
      <h2 className="text-white text-xl font-medium mb-2">
        {displayName}
      </h2>

      {/* Animated dots */}
      <div className="flex items-center gap-1 mb-3">
        <AnimatedDots />
      </div>

      {/* Connecting message */}
      <p className="text-gray-400 text-sm">
        {t('call.establishingConnection', 'Establishing secure connection')}
      </p>
    </div>
  );
}

function AnimatedDots() {
  return (
    <div className="flex items-center gap-1.5">
      <span
        className="w-2 h-2 bg-green-500 rounded-full animate-bounce"
        style={{ animationDelay: '0ms', animationDuration: '600ms' }}
      />
      <span
        className="w-2 h-2 bg-green-500 rounded-full animate-bounce"
        style={{ animationDelay: '150ms', animationDuration: '600ms' }}
      />
      <span
        className="w-2 h-2 bg-green-500 rounded-full animate-bounce"
        style={{ animationDelay: '300ms', animationDuration: '600ms' }}
      />
    </div>
  );
}
