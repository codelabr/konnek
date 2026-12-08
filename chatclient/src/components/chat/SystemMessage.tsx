import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { UserPlus, UserMinus, LogIn, LogOut, Pencil, ImageIcon, ImageOff } from 'lucide-react';
import type { Message } from '../../types';

interface SystemMessageProps {
  message: Message;
}

type SystemEvent =
  | 'MEMBER_JOIN'
  | 'MEMBER_LEAVE'
  | 'MEMBER_ADDED'
  | 'MEMBERS_ADDED'
  | 'MEMBER_REMOVED'
  | 'ROOM_NAME_CHANGED'
  | 'ROOM_AVATAR_CHANGED'
  | 'ROOM_AVATAR_REMOVED';

export function SystemMessage({ message }: SystemMessageProps) {
  const { t } = useTranslation();

  const { icon, text } = useMemo(() => {
    const content = message.content as {
      event: SystemEvent;
      actorId: number;
      actorName: string;
      targetIds?: number[];
      targetNames?: string[];
      count?: number;
      newValue?: string;
    };

    const event = content.event;
    const actorName = content.actorName;
    const targetNames = content.targetNames || [];
    const count = content.count || targetNames.length;
    const newValue = content.newValue;

    let IconComponent = UserPlus;
    let messageText = '';

    switch (event) {
      case 'MEMBER_JOIN':
        IconComponent = LogIn;
        messageText = t('systemMessage.memberJoin', { name: actorName });
        break;

      case 'MEMBER_LEAVE':
        IconComponent = LogOut;
        messageText = t('systemMessage.memberLeave', { name: actorName });
        break;

      case 'MEMBER_ADDED':
        IconComponent = UserPlus;
        messageText = t('systemMessage.memberAdded', {
          actor: actorName,
          name: targetNames[0] || '',
        });
        break;

      case 'MEMBERS_ADDED':
        IconComponent = UserPlus;
        messageText = t('systemMessage.membersAdded', {
          actor: actorName,
          count: count,
        });
        break;

      case 'MEMBER_REMOVED':
        IconComponent = UserMinus;
        messageText = t('systemMessage.memberRemoved', {
          actor: actorName,
          name: targetNames[0] || '',
        });
        break;

      case 'ROOM_NAME_CHANGED':
        IconComponent = Pencil;
        messageText = t('systemMessage.roomNameChanged', {
          name: actorName,
          newName: newValue || '',
        });
        break;

      case 'ROOM_AVATAR_CHANGED':
        IconComponent = ImageIcon;
        messageText = t('systemMessage.roomAvatarChanged', { name: actorName });
        break;

      case 'ROOM_AVATAR_REMOVED':
        IconComponent = ImageOff;
        messageText = t('systemMessage.roomAvatarRemoved', { name: actorName });
        break;

      default:
        messageText = t('systemMessage.unknown');
    }

    return { icon: IconComponent, text: messageText };
  }, [message.content, t]);

  const Icon = icon;

  return (
    <div className="flex justify-center my-2 select-none">
      <div className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 rounded-full">
        <Icon className="w-3.5 h-3.5 text-gray-500" />
        <span className="text-xs text-gray-600">{text}</span>
      </div>
    </div>
  );
}
