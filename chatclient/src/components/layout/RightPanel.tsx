import { useState, useLayoutEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { X, Users } from 'lucide-react';
import { Avatar } from '../common/Avatar';
import { UserPresence } from '../common/UserPresence';
import { DirectRoomPanel } from './DirectRoomPanel';
import { GroupRoomPanel } from './GroupRoomPanel';
import { useChatStore } from '../../store/chatStore';
import { useUIStore } from '../../store/uiStore';
import { useAuthStore } from '../../store/authStore';
import { usePresenceStore } from '../../store/presenceStore';
import { useDisplayName } from '../../hooks/useDisplayName';
import type { User } from '../../types';

// Sub-component to use useDisplayName hook for each participant
interface ParticipantItemProps {
  participant: User;
  status: 'ONLINE' | 'OFFLINE' | 'AWAY';
  isCurrentUser: boolean;
  onClick: (e: React.MouseEvent) => void;
}

function ParticipantItem({ participant, status, isCurrentUser, onClick }: ParticipantItemProps) {
  const { t } = useTranslation();
  const displayName = useDisplayName(participant.id, participant.displayName);

  return (
    <div
      className={`flex items-center gap-3 p-2 rounded-md ${
        isCurrentUser ? '' : 'hover:bg-gray-50 cursor-pointer'
      }`}
      onClick={onClick}
    >
      <Avatar
        src={participant.avatarUrl}
        alt={displayName}
        size="sm"
        status={status}
        showStatus
        positionX={participant.avatarPositionX}
        positionY={participant.avatarPositionY}
        zoom={participant.avatarZoom}
      />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-gray-800 truncate">
          {displayName}
          {isCurrentUser && <span className="text-gray-500 font-normal"> ({t('common.you')})</span>}
        </p>
        <p className="text-xs text-gray-500 truncate">
          @{participant.username}
        </p>
      </div>
      <UserPresence status={status} />
    </div>
  );
}

export function RightPanel() {
  const { t } = useTranslation();
  const activeRoomId = useChatStore((state) => state.activeRoomId);
  const rooms = useChatStore((state) => state.rooms);
  const activeRoom = rooms.find((r) => r.id === activeRoomId);
  const closeRightPanel = useUIStore((state) => state.closeRightPanel);
  const setViewProfileUserId = useUIStore((state) => state.setViewProfileUserId);
  const currentUser = useAuthStore((state) => state.user);
  const userStatuses = usePresenceStore((state) => state.userStatuses);

  // Helper to get real-time status from store, falling back to participant data
  const getStatus = (userId: number, fallbackStatus: 'ONLINE' | 'OFFLINE' | 'AWAY') => {
    return userStatuses.get(userId) || fallbackStatus;
  };

  const [isVisible, setIsVisible] = useState(false);
  const [isClosing, setIsClosing] = useState(false);

  // Trigger slide-in animation on mount
  useLayoutEffect(() => {
    const timer = requestAnimationFrame(() => {
      setIsVisible(true);
    });
    return () => cancelAnimationFrame(timer);
  }, []);

  // Handle close with animation
  const handleClose = useCallback(() => {
    if (isClosing) return;
    setIsClosing(true);
    setIsVisible(false);
    setTimeout(() => {
      closeRightPanel();
    }, 300);
  }, [closeRightPanel, isClosing]);

  if (!activeRoom) return null;

  const isDirectRoom = activeRoom.type === 'DIRECT';
  const isGroupOrChannel = activeRoom.type === 'GROUP' || activeRoom.type === 'CHANNEL';

  return (
    <>
      {/* Backdrop - click to close */}
      <div
        className={`fixed inset-0 z-30 transition-opacity duration-300 ease-out ${
          isVisible ? 'bg-black/10' : 'bg-transparent pointer-events-none'
        }`}
        onClick={handleClose}
      />

      {/* Panel */}
      <div
        className={`fixed top-0 right-0 bottom-0 w-80 bg-white border-l border-gray-200 flex flex-col z-40 shadow-xl transition-transform duration-300 ease-out ${
          isVisible ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {isDirectRoom ? (
          <DirectRoomPanel room={activeRoom} onClose={handleClose} />
        ) : isGroupOrChannel ? (
          <GroupRoomPanel room={activeRoom} onClose={handleClose} />
        ) : (
          <>
            {/* Header */}
            <div className="h-16 px-4 border-b border-gray-200 flex items-center justify-between flex-shrink-0">
              <h3 className="font-semibold text-gray-800">{t('common.details')}</h3>
              <button
                onClick={handleClose}
                className="p-1 hover:bg-gray-100 rounded-md transition-colors"
              >
                <X className="w-5 h-5 text-gray-600" />
              </button>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto p-4">
              {/* Room Info */}
              <div className="mb-6">
                <div className="flex flex-col items-center text-center mb-4">
                  <Avatar
                    src={activeRoom.avatarUrl}
                    alt={activeRoom.name}
                    size="lg"
                    positionX={activeRoom.avatarPositionX}
                    positionY={activeRoom.avatarPositionY}
                    zoom={activeRoom.avatarZoom}
                  />
                  <h4 className="mt-3 font-semibold text-gray-800">{activeRoom.name}</h4>
                  {activeRoom.description && (
                    <p className="mt-1 text-sm text-gray-500">{activeRoom.description}</p>
                  )}
                </div>
              </div>

              {/* Participants */}
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <Users className="w-4 h-4 text-gray-600" />
                  <h5 className="font-medium text-gray-800">
                    {t('room.participantsCount', { count: activeRoom.participants.length })}
                  </h5>
                </div>
                <div className="space-y-2">
                  {activeRoom.participants.map((participant) => {
                    const status = getStatus(participant.id, participant.status);
                    const isCurrentUser = currentUser?.id === participant.id;
                    return (
                      <ParticipantItem
                        key={participant.id}
                        participant={participant}
                        status={status}
                        isCurrentUser={isCurrentUser}
                        onClick={(e) => {
                          if (!isCurrentUser) {
                            setViewProfileUserId(participant.id, e);
                          }
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}
