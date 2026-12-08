import { getApiBaseUrl } from '../../api/axiosConfig';

interface Participant {
  id: number;
  displayName: string;
  avatarUrl?: string;
}

interface GroupAvatarProps {
  participants: Participant[];
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

/**
 * Displays overlapping avatars for group/channel rooms.
 * Shows up to 3 participant avatars in an overlapping style.
 */
export function GroupAvatar({ participants, size = 'md', className = '' }: GroupAvatarProps) {
  // Take first 3 participants for display
  const displayParticipants = participants.slice(0, 3);

  // Container size based on prop
  const containerSizes = {
    sm: 'w-8 h-8',
    md: 'w-10 h-10',
    lg: 'w-12 h-12',
    xl: 'w-24 h-24',
  };

  // Individual avatar sizes (smaller than container)
  const avatarSizes = {
    sm: 'w-5 h-5 text-[8px]',
    md: 'w-6 h-6 text-[9px]',
    lg: 'w-7 h-7 text-[10px]',
    xl: 'w-14 h-14 text-lg',
  };

  // Border widths for overlap effect
  const borderWidths = {
    sm: 'border',
    md: 'border-[1.5px]',
    lg: 'border-2',
    xl: 'border-2',
  };

  // Position offsets for 3 overlapping avatars (in percentage)
  const getPositions = (count: number) => {
    if (count === 1) {
      return [{ top: '50%', left: '50%', transform: 'translate(-50%, -50%)', zIndex: 3 }];
    }
    if (count === 2) {
      return [
        { top: '25%', left: '20%', transform: 'translate(-50%, -50%)', zIndex: 2 },
        { top: '55%', left: '60%', transform: 'translate(-50%, -50%)', zIndex: 3 },
      ];
    }
    // 3 avatars - triangular arrangement
    return [
      { top: '20%', left: '50%', transform: 'translate(-50%, -50%)', zIndex: 1 },
      { top: '60%', left: '25%', transform: 'translate(-50%, -50%)', zIndex: 2 },
      { top: '60%', left: '75%', transform: 'translate(-50%, -50%)', zIndex: 3 },
    ];
  };

  const positions = getPositions(displayParticipants.length);

  const getFullAvatarUrl = (url?: string) => {
    if (!url) return undefined;
    if (url.startsWith('http://') || url.startsWith('https://')) {
      return url;
    }
    const baseUrl = getApiBaseUrl();
    return `${baseUrl}${url.startsWith('/') ? '' : '/'}${url}`;
  };

  // Background colors for fallback avatars (rotating through a palette)
  const bgColors = [
    'bg-brand-500',
    'bg-emerald-500',
    'bg-amber-500',
    'bg-rose-500',
    'bg-cyan-500',
    'bg-violet-500',
  ];

  return (
    <div className={`relative ${containerSizes[size]} ${className}`}>
      {displayParticipants.map((participant, index) => {
        const avatarUrl = getFullAvatarUrl(participant.avatarUrl);
        const position = positions[index];
        const bgColor = bgColors[participant.id % bgColors.length];

        return (
          <div
            key={participant.id}
            className={`absolute ${avatarSizes[size]} rounded-full ${borderWidths[size]} border-white overflow-hidden`}
            style={{
              top: position.top,
              left: position.left,
              transform: position.transform,
              zIndex: position.zIndex,
            }}
          >
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={participant.displayName}
                className="w-full h-full object-cover"
                onError={(e) => {
                  (e.target as HTMLImageElement).style.display = 'none';
                  const fallback = (e.target as HTMLImageElement).nextElementSibling as HTMLElement;
                  if (fallback) fallback.style.display = 'flex';
                }}
              />
            ) : null}
            <div
              className={`w-full h-full ${bgColor} flex items-center justify-center text-white font-medium`}
              style={{ display: avatarUrl ? 'none' : 'flex' }}
            >
              {participant.displayName.charAt(0).toUpperCase()}
            </div>
          </div>
        );
      })}
    </div>
  );
}
