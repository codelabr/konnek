import { useTranslation } from 'react-i18next';
import { useChatStore } from '../../store/chatStore';
import { useAuthStore } from '../../store/authStore';
import { Avatar } from '../common/Avatar';
import type { TypingIndicator as TypingIndicatorData } from '../../types';

const EMPTY_ARRAY: TypingIndicatorData[] = [];

interface TypingIndicatorProps {
  roomId: number;
}

export function TypingIndicator({ roomId }: TypingIndicatorProps) {
  const { t } = useTranslation();
  const typingUsers = useChatStore((state) => state.typingUsers[roomId] ?? EMPTY_ARRAY);
  const currentUser = useAuthStore((state) => state.user);
  const rooms = useChatStore((state) => state.rooms);
  const activeRoom = rooms.find((r) => r.id === roomId);

  // Filter out current user
  const otherUsersTyping = typingUsers.filter(
    (t) => currentUser && t.userId !== currentUser.id
  );

  if (otherUsersTyping.length === 0) return null;

  // Get full user info from room participants
  const getParticipant = (userId: number) => {
    return activeRoom?.participants.find((p) => p.id === userId);
  };

  // Get display info for typing users
  const typingUsersInfo = otherUsersTyping.map((t) => {
    const participant = getParticipant(t.userId);
    return {
      id: t.userId,
      displayName: participant?.displayName || t.username,
      avatarUrl: participant?.avatarUrl,
    };
  });

  // Format display text
  let displayText = '';
  if (typingUsersInfo.length === 1) {
    displayText = t('chat.isTyping', { name: typingUsersInfo[0].displayName });
  } else if (typingUsersInfo.length === 2) {
    displayText = t('chat.areTyping', { name1: typingUsersInfo[0].displayName, name2: typingUsersInfo[1].displayName });
  } else {
    displayText = t('chat.multipleTyping', { name1: typingUsersInfo[0].displayName, name2: typingUsersInfo[1].displayName, count: typingUsersInfo.length - 2 });
  }

  return (
    <div className="absolute bottom-full left-4 mb-2 z-10">
      <div className="inline-flex items-center gap-2 bg-white border border-gray-200 rounded-full pl-1 pr-3 py-1 shadow-md">
        {/* Avatars - show up to 2 */}
        <div className="flex items-center -space-x-1">
          {typingUsersInfo.slice(0, 2).map((user) => (
            <div key={user.id} className="flex items-center justify-center rounded-full overflow-hidden border-2 border-white">
              <Avatar
                src={user.avatarUrl}
                alt={user.displayName}
                size="xs"
              />
            </div>
          ))}
          {typingUsersInfo.length > 2 && (
            <div className="w-5 h-5 rounded-full bg-gray-300 border-2 border-white flex items-center justify-center">
              <span className="text-[10px] font-medium text-gray-600">
                +{typingUsersInfo.length - 2}
              </span>
            </div>
          )}
        </div>

        {/* Text */}
        <span className="text-xs text-gray-600 font-medium">
          {displayText}
        </span>

        {/* Animated dots */}
        <div className="flex items-center gap-[3px]">
          <span className="w-1 h-1 bg-gray-400 rounded-full animate-[typing-bounce_1s_ease-in-out_infinite_0s]" />
          <span className="w-1 h-1 bg-gray-400 rounded-full animate-[typing-bounce_1s_ease-in-out_infinite_0.15s]" />
          <span className="w-1 h-1 bg-gray-400 rounded-full animate-[typing-bounce_1s_ease-in-out_infinite_0.3s]" />
        </div>
        <style>{`
          @keyframes typing-bounce {
            0%, 60%, 100% { transform: translateY(0); }
            30% { transform: translateY(-4px); }
          }
        `}</style>
      </div>
    </div>
  );
}
