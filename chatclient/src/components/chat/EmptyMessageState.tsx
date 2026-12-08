import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { MessageCircle, Users, Hash } from 'lucide-react';
import type { Room } from '../../types';
import type { User } from '../../types/user';
import { Avatar } from '../common/Avatar';
import { clsx } from 'clsx';

interface QuickMessage {
  text: string;
  delay: number; // Animation delay in ms
}

interface EmptyMessageStateProps {
  room: Room;
  currentUser: User | null;
  onSendMessage: (text: string) => void;
}

export function EmptyMessageState({ room, currentUser, onSendMessage }: EmptyMessageStateProps) {
  const { t } = useTranslation();

  // Get the other participant for direct messages
  const otherParticipant = useMemo(() => {
    if (room.type !== 'DIRECT' || !currentUser) return null;
    return room.participants.find(p => p.id !== currentUser.id) || null;
  }, [room, currentUser]);

  // Get first name for personalized messages
  const firstName = useMemo(() => {
    if (!otherParticipant) return '';
    const name = otherParticipant.displayName || otherParticipant.username;
    return name.split(' ')[0];
  }, [otherParticipant]);

  // Quick messages based on room type
  const quickMessages: QuickMessage[] = useMemo(() => {
    switch (room.type) {
      case 'DIRECT':
        return [
          { text: t('emptyState.direct.hey'), delay: 0 },
          { text: t('emptyState.direct.hiName', { name: firstName }), delay: 100 },
          { text: t('emptyState.direct.howsItGoing'), delay: 200 },
          { text: t('emptyState.direct.hello'), delay: 300 },
        ];
      case 'GROUP':
        return [
          { text: t('emptyState.group.heyEveryone'), delay: 0 },
          { text: t('emptyState.group.hiTeam'), delay: 100 },
          { text: t('emptyState.group.letsChat'), delay: 200 },
          { text: t('emptyState.group.helloAll'), delay: 300 },
        ];
      case 'CHANNEL':
        return [
          { text: t('emptyState.channel.helloEveryone'), delay: 0 },
          { text: t('emptyState.channel.excitedToBeHere'), delay: 100 },
          { text: t('emptyState.channel.hiChannel'), delay: 200 },
          { text: t('emptyState.channel.happyToJoin'), delay: 300 },
        ];
      default:
        return [];
    }
  }, [room.type, firstName, t]);

  const handleQuickSend = useCallback((text: string) => {
    onSendMessage(text);
  }, [onSendMessage]);

  // Render visual element based on room type
  const renderVisual = () => {
    switch (room.type) {
      case 'DIRECT':
        return (
          <div className="relative mb-6">
            {/* Floating bubbles background */}
            <div className="absolute inset-0 -m-8">
              <div className="absolute top-2 left-4 w-3 h-3 bg-brand-200 rounded-full animate-float opacity-60" style={{ animationDelay: '0s' }} />
              <div className="absolute top-8 right-6 w-2 h-2 bg-sky-200 rounded-full animate-float opacity-50" style={{ animationDelay: '0.5s' }} />
              <div className="absolute bottom-4 left-8 w-2.5 h-2.5 bg-pink-200 rounded-full animate-float opacity-55" style={{ animationDelay: '1s' }} />
              <div className="absolute bottom-2 right-4 w-2 h-2 bg-brand-300 rounded-full animate-float opacity-45" style={{ animationDelay: '1.5s' }} />
            </div>

            {/* Avatar with glow */}
            <div className="relative">
              <div className="absolute inset-0 bg-gradient-to-br from-brand-400 to-sky-400 rounded-full blur-xl opacity-20 scale-150" />
              {otherParticipant ? (
                <Avatar
                  src={otherParticipant.avatarUrl}
                  alt={otherParticipant.displayName}
                  size="xl"
                  className="relative ring-4 ring-white shadow-lg"
                />
              ) : (
                <div className="relative w-20 h-20 bg-gradient-to-br from-brand-100 to-sky-100 rounded-full flex items-center justify-center ring-4 ring-white shadow-lg">
                  <MessageCircle className="w-10 h-10 text-brand-400" />
                </div>
              )}
            </div>
          </div>
        );

      case 'GROUP':
        return (
          <div className="relative mb-6">
            {/* Overlapping avatars */}
            <div className="flex items-center justify-center -space-x-3">
              {room.participants.slice(0, 4).map((participant, index) => (
                <div
                  key={participant.id}
                  className="relative animate-float"
                  style={{
                    animationDelay: `${index * 0.2}s`,
                    zIndex: 4 - index
                  }}
                >
                  <div className="absolute inset-0 bg-gradient-to-br from-emerald-400 to-teal-400 rounded-full blur-md opacity-20 scale-125" />
                  <Avatar
                    src={participant.avatarUrl}
                    alt={participant.displayName}
                    size="lg"
                    className="relative ring-3 ring-white shadow-md"
                  />
                </div>
              ))}
              {room.participants.length > 4 && (
                <div
                  className="relative w-12 h-12 bg-gradient-to-br from-emerald-100 to-teal-100 rounded-full flex items-center justify-center ring-3 ring-white shadow-md animate-float"
                  style={{ animationDelay: '0.8s' }}
                >
                  <span className="text-sm font-semibold text-emerald-600">
                    +{room.participants.length - 4}
                  </span>
                </div>
              )}
            </div>

            {/* Group icon below */}
            <div className="mt-4 flex justify-center">
              <div className="w-10 h-10 bg-gradient-to-br from-emerald-50 to-teal-50 rounded-full flex items-center justify-center">
                <Users className="w-5 h-5 text-emerald-500" />
              </div>
            </div>
          </div>
        );

      case 'CHANNEL':
        return (
          <div className="relative mb-6">
            {/* Confetti-like particles */}
            <div className="absolute inset-0 -m-12">
              <div className="absolute top-0 left-1/4 w-2 h-2 bg-amber-300 rounded-full animate-drift opacity-70" style={{ animationDelay: '0s' }} />
              <div className="absolute top-4 right-1/4 w-1.5 h-1.5 bg-rose-300 rounded-full animate-drift opacity-60" style={{ animationDelay: '0.3s' }} />
              <div className="absolute top-8 left-1/3 w-2 h-2 bg-violet-300 rounded-full animate-drift opacity-65" style={{ animationDelay: '0.6s' }} />
              <div className="absolute top-2 right-1/3 w-1.5 h-1.5 bg-emerald-300 rounded-full animate-drift opacity-55" style={{ animationDelay: '0.9s' }} />
              <div className="absolute bottom-8 left-1/4 w-2 h-2 bg-sky-300 rounded-full animate-drift opacity-60" style={{ animationDelay: '1.2s' }} />
              <div className="absolute bottom-4 right-1/4 w-1.5 h-1.5 bg-pink-300 rounded-full animate-drift opacity-50" style={{ animationDelay: '1.5s' }} />
            </div>

            {/* Channel icon with glow */}
            <div className="relative">
              <div className="absolute inset-0 bg-gradient-to-br from-violet-400 to-purple-500 rounded-2xl blur-xl opacity-25 scale-150" />
              <div className="relative w-20 h-20 bg-gradient-to-br from-violet-500 to-purple-600 rounded-2xl flex items-center justify-center shadow-lg transform rotate-3">
                <Hash className="w-10 h-10 text-white" />
              </div>
            </div>

            {/* Sparkle decorations */}
            <div className="absolute -top-2 -right-2 text-xl animate-pulse">✨</div>
            <div className="absolute -bottom-1 -left-2 text-lg animate-pulse" style={{ animationDelay: '0.5s' }}>🎉</div>
          </div>
        );
    }
  };

  // Render headline based on room type
  const renderHeadline = () => {
    switch (room.type) {
      case 'DIRECT':
        return (
          <h3 className="text-lg font-semibold text-gray-800 mb-1">
            {t('emptyState.direct.headline', { name: otherParticipant?.displayName || room.name })}
          </h3>
        );
      case 'GROUP':
        return (
          <h3 className="text-lg font-semibold text-gray-800 mb-1">
            {t('emptyState.group.headline')}
          </h3>
        );
      case 'CHANNEL':
        return (
          <h3 className="text-lg font-semibold text-gray-800 mb-1">
            {t('emptyState.channel.headline', { name: room.name })}
          </h3>
        );
    }
  };

  // Get color scheme based on room type
  const colorScheme = useMemo(() => {
    switch (room.type) {
      case 'DIRECT':
        return {
          bg: 'bg-gradient-to-br from-brand-50 to-sky-50',
          pillBg: 'bg-white hover:bg-brand-50',
          pillBorder: 'border-brand-100 hover:border-brand-200',
          pillText: 'text-gray-700 hover:text-brand-700',
          pillShadow: 'hover:shadow-brand-100',
        };
      case 'GROUP':
        return {
          bg: 'bg-gradient-to-br from-emerald-50 to-teal-50',
          pillBg: 'bg-white hover:bg-emerald-50',
          pillBorder: 'border-emerald-100 hover:border-emerald-200',
          pillText: 'text-gray-700 hover:text-emerald-700',
          pillShadow: 'hover:shadow-emerald-100',
        };
      case 'CHANNEL':
        return {
          bg: 'bg-gradient-to-br from-violet-50 to-purple-50',
          pillBg: 'bg-white hover:bg-violet-50',
          pillBorder: 'border-violet-100 hover:border-violet-200',
          pillText: 'text-gray-700 hover:text-violet-700',
          pillShadow: 'hover:shadow-violet-100',
        };
    }
  }, [room.type]);

  return (
    <div className="flex items-center justify-center h-full p-8">
      <div className={clsx(
        'flex flex-col items-center text-center max-w-md p-8 rounded-3xl',
        colorScheme.bg
      )}>
        {/* Visual element */}
        {renderVisual()}

        {/* Headline */}
        {renderHeadline()}

        {/* Subtitle */}
        <p className="text-sm text-gray-500 mb-6">
          {t('emptyState.subtitle')}
        </p>

        {/* Quick message options */}
        <div className="flex flex-wrap justify-center gap-2">
          {quickMessages.map((msg, index) => (
            <button
              key={index}
              onClick={() => handleQuickSend(msg.text)}
              className={clsx(
                'px-4 py-2 rounded-full border text-sm font-medium transition-all duration-200',
                'animate-float-subtle shadow-sm hover:shadow-md',
                colorScheme.pillBg,
                colorScheme.pillBorder,
                colorScheme.pillText,
                colorScheme.pillShadow
              )}
              style={{ animationDelay: `${msg.delay}ms` }}
            >
              {msg.text}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
