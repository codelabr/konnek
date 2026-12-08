import type { RoomType } from '../../types';

export const ROOM_TYPE_LABELS: Record<RoomType, string> = {
  DIRECT: 'Direct message',
  GROUP: 'Group',
  CHANNEL: 'Channel',
};

export const ROOM_TYPE_BADGE_CLASSES: Record<RoomType, string> = {
  DIRECT: 'bg-primary-50 text-primary-700 border-primary-200',
  GROUP: 'bg-green-50 text-success border-green-200',
  CHANNEL: 'bg-purple-50 text-purple-700 border-purple-200',
};
