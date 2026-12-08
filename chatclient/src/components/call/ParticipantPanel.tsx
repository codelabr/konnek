import { useRef, useEffect, useCallback, memo, useState } from 'react';
import { X, Mic, MicOff, Video, VideoOff, User, MoreVertical } from 'lucide-react';
import { clsx } from 'clsx';
import { useTranslation } from 'react-i18next';
import type { RemoteTrack } from 'livekit-client';
import { getApiBaseUrl } from '../../api/axiosConfig';

interface ParticipantState {
  identity: string;
  name: string;
  avatarUrl?: string;
  isSpeaking: boolean;
  audioTrack: RemoteTrack | null;
  videoTrack: RemoteTrack | null;
  screenTrack: RemoteTrack | null;
  isMuted: boolean;
  isCameraOff: boolean;
  isScreenSharing: boolean;
}

interface ParticipantPanelProps {
  isOpen: boolean;
  onClose: () => void;
  localName: string;
  localAvatarUrl?: string;
  isLocalMuted: boolean;
  isLocalCameraOff: boolean;
  isLocalSpeaking: boolean;
  remoteParticipants: Map<string, ParticipantState>;
  canMute?: boolean;
  onMuteParticipant?: (userId: number) => void;
  className?: string;
}

// Height of each participant row
const ROW_HEIGHT = 64;
// Buffer rows to render outside viewport
const OVERSCAN = 3;
// Panel width
const PANEL_WIDTH = 240;

// Helper to get full avatar URL
const getFullAvatarUrl = (url?: string) => {
  if (!url || !url.trim()) return undefined;
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  const baseUrl = getApiBaseUrl();
  return `${baseUrl}${url.startsWith('/') ? '' : '/'}${url}`;
};

// Memoized participant row component for performance
interface ParticipantRowProps {
  identity: string;
  name: string;
  avatarUrl?: string;
  isMuted: boolean;
  isCameraOff: boolean;
  isSpeaking: boolean;
  isLocal?: boolean;
  canMute?: boolean;
  onMute?: () => void;
  style?: React.CSSProperties;
}

const ParticipantRow = memo(function ParticipantRow({
  identity: _identity,
  name,
  avatarUrl,
  isMuted,
  isCameraOff,
  isSpeaking,
  isLocal = false,
  canMute = false,
  onMute,
  style,
}: ParticipantRowProps) {
  const { t } = useTranslation();
  const [showMenu, setShowMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const fullAvatarUrl = getFullAvatarUrl(avatarUrl);

  // Close menu when clicking outside
  useEffect(() => {
    if (!showMenu) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setShowMenu(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showMenu]);

  const handleMuteClick = () => {
    setShowMenu(false);
    onMute?.();
  };

  // Can show menu if user can mute and this is not the local user and participant is not already muted
  const showMenuButton = canMute && !isLocal && !isMuted;

  return (
    <div
      style={style}
      className={clsx(
        'flex items-center gap-3 px-3 py-2 transition-colors group',
        isSpeaking && 'bg-green-500/10'
      )}
    >
      {/* Avatar */}
      <div className="relative flex-shrink-0">
        {fullAvatarUrl ? (
          <img
            src={fullAvatarUrl}
            alt={name}
            className={clsx(
              'w-10 h-10 rounded-full object-cover',
              isSpeaking && 'ring-2 ring-green-500'
            )}
          />
        ) : (
          <div
            className={clsx(
              'w-10 h-10 rounded-full bg-gray-600 flex items-center justify-center',
              isSpeaking && 'ring-2 ring-green-500'
            )}
          >
            <User className="w-5 h-5 text-gray-400" />
          </div>
        )}
        {/* Speaking indicator */}
        {isSpeaking && (
          <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-green-500 rounded-full border-2 border-gray-800" />
        )}
      </div>

      {/* Name and status */}
      <div className="flex-1 min-w-0">
        <p className="text-white text-sm font-medium truncate">
          {name}
          {isLocal && <span className="text-gray-400 ml-1">(You)</span>}
        </p>
        <div className="flex items-center gap-2 mt-0.5">
          {isMuted ? (
            <MicOff className="w-3 h-3 text-red-400" />
          ) : (
            <Mic className="w-3 h-3 text-gray-400" />
          )}
          {isCameraOff ? (
            <VideoOff className="w-3 h-3 text-gray-500" />
          ) : (
            <Video className="w-3 h-3 text-gray-400" />
          )}
        </div>
      </div>

      {/* Context menu button */}
      {showMenuButton && (
        <div className="relative" ref={menuRef}>
          <button
            onClick={() => setShowMenu(!showMenu)}
            className={clsx(
              'p-1 rounded hover:bg-white/10 text-gray-400 hover:text-white transition-colors',
              'opacity-0 group-hover:opacity-100',
              showMenu && 'opacity-100 bg-white/10'
            )}
          >
            <MoreVertical className="w-4 h-4" />
          </button>

          {/* Dropdown menu */}
          {showMenu && (
            <div className="absolute right-0 top-full mt-1 w-32 bg-gray-700 rounded-lg shadow-lg border border-gray-600 z-50 overflow-hidden">
              <button
                onClick={handleMuteClick}
                className="w-full px-3 py-2 text-left text-sm text-white hover:bg-gray-600 transition-colors flex items-center gap-2"
              >
                <MicOff className="w-4 h-4" />
                {t('call.muteParticipant', 'Mute')}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
});

interface ParticipantData {
  identity: string;
  name: string;
  avatarUrl?: string;
  isMuted: boolean;
  isCameraOff: boolean;
  isSpeaking: boolean;
  isLocal: boolean;
}

export function ParticipantPanel({
  isOpen,
  onClose,
  localName,
  localAvatarUrl,
  isLocalMuted,
  isLocalCameraOff,
  isLocalSpeaking,
  remoteParticipants,
  canMute = false,
  onMuteParticipant,
  className,
}: ParticipantPanelProps) {
  const { t } = useTranslation();
  const containerRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [containerHeight, setContainerHeight] = useState(400);

  // Build participant list with local user first, then sorted by speaking/name
  const participantList: ParticipantData[] = useCallback(() => {
    const remote = Array.from(remoteParticipants.entries()).map(([identity, state]) => ({
      identity,
      name: state.name || identity,
      avatarUrl: state.avatarUrl,
      isMuted: state.isMuted,
      isCameraOff: state.isCameraOff,
      isSpeaking: state.isSpeaking,
      isLocal: false,
    }));

    // Sort: speaking first, then alphabetically
    remote.sort((a, b) => {
      if (a.isSpeaking && !b.isSpeaking) return -1;
      if (!a.isSpeaking && b.isSpeaking) return 1;
      return a.name.localeCompare(b.name);
    });

    // Local user always first
    return [
      {
        identity: 'local',
        name: localName,
        avatarUrl: localAvatarUrl,
        isMuted: isLocalMuted,
        isCameraOff: isLocalCameraOff,
        isSpeaking: isLocalSpeaking,
        isLocal: true,
      },
      ...remote,
    ];
  }, [remoteParticipants, localName, localAvatarUrl, isLocalMuted, isLocalCameraOff, isLocalSpeaking])();

  const totalCount = participantList.length;
  const totalHeight = totalCount * ROW_HEIGHT;

  // Calculate visible range
  const startIndex = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
  const endIndex = Math.min(
    totalCount,
    Math.ceil((scrollTop + containerHeight) / ROW_HEIGHT) + OVERSCAN
  );

  // Get visible items
  const visibleItems = participantList.slice(startIndex, endIndex);

  // Handle scroll
  const handleScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    setScrollTop(e.currentTarget.scrollTop);
  }, []);

  // Update container height on resize
  useEffect(() => {
    if (!containerRef.current) return;

    const updateHeight = () => {
      if (containerRef.current) {
        // Subtract header height (48px)
        const height = containerRef.current.clientHeight - 48;
        setContainerHeight(Math.max(height, 100));
      }
    };

    updateHeight();

    const resizeObserver = new ResizeObserver(updateHeight);
    resizeObserver.observe(containerRef.current);

    return () => resizeObserver.disconnect();
  }, [isOpen]);

  // Handle mute participant
  const handleMuteParticipant = useCallback((identity: string) => {
    // identity is the user ID as a string
    const userId = parseInt(identity, 10);
    if (!isNaN(userId) && onMuteParticipant) {
      onMuteParticipant(userId);
    }
  }, [onMuteParticipant]);

  if (!isOpen) return null;

  return (
    <div
      ref={containerRef}
      className={clsx(
        'flex flex-col bg-gray-800 border-l border-gray-700',
        'h-full overflow-hidden',
        className
      )}
      style={{ width: PANEL_WIDTH }}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-gray-700 bg-gray-800/80 h-12 flex-shrink-0">
        <h3 className="text-white font-medium text-sm">
          {t('call.participants', 'Participants')} ({totalCount})
        </h3>
        <button
          onClick={onClose}
          className="p-1 rounded hover:bg-white/10 text-gray-400 hover:text-white transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Virtualized participant list */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto scrollbar-thin scrollbar-thumb-gray-600 scrollbar-track-gray-800"
        onScroll={handleScroll}
      >
        {/* Spacer for total height */}
        <div style={{ height: totalHeight, position: 'relative' }}>
          {/* Only render visible items */}
          {visibleItems.map((participant, i) => (
            <ParticipantRow
              key={participant.identity}
              identity={participant.identity}
              name={participant.name}
              avatarUrl={participant.avatarUrl}
              isMuted={participant.isMuted}
              isCameraOff={participant.isCameraOff}
              isSpeaking={participant.isSpeaking}
              isLocal={participant.isLocal}
              canMute={canMute}
              onMute={() => handleMuteParticipant(participant.identity)}
              style={{
                position: 'absolute',
                top: (startIndex + i) * ROW_HEIGHT,
                left: 0,
                right: 0,
                height: ROW_HEIGHT,
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
