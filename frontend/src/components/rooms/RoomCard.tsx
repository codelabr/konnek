import { Users, MessageSquare, Archive, Globe } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import type { AdminRoom } from '../../types';
import { cn } from '../../utils/cn';
import { Button } from '../common/Button';
import { ROOM_TYPE_BADGE_CLASSES, ROOM_TYPE_LABELS } from './roomLabels';

interface RoomCardProps {
  room: AdminRoom;
  onView?: (roomId: number) => void;
  onManage?: (roomId: number) => void;
}

export function RoomCard({ room, onView, onManage }: RoomCardProps) {
  const lastActivity = room.lastMessageAt ?? room.createdAt;

  return (
    <div
      className={cn(
        'bg-white border border-neutral-300 rounded p-4 transition-all duration-150 hover:shadow-elevation-8',
        room.isArchived && 'bg-neutral-50'
      )}
    >
      <div className="flex items-start justify-between mb-3 gap-2">
        {room.avatarUrl ? (
          <img
            src={room.avatarUrl}
            alt=""
            className="w-12 h-12 rounded object-cover border border-neutral-200"
          />
        ) : (
          <div className="w-12 h-12 bg-primary-500 rounded flex items-center justify-center text-white font-semibold text-base">
            {room.displayName[0]?.toUpperCase() ?? '#'}
          </div>
        )}
        <div className="flex flex-wrap justify-end gap-1">
          {room.isArchived && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded border bg-neutral-100 text-neutral-700 border-neutral-300">
              <Archive className="w-3 h-3" />
              Archived
            </span>
          )}
          <span className={cn('px-2 py-0.5 text-xs font-medium rounded border', ROOM_TYPE_BADGE_CLASSES[room.type])}>
            {ROOM_TYPE_LABELS[room.type]}
          </span>
        </div>
      </div>

      <h3 className="font-semibold text-neutral-900 text-sm mb-0.5 truncate" title={room.displayName}>
        {room.displayName}
      </h3>
      <p className="text-xs text-neutral-600 mb-3 truncate">
        {room.type === 'DIRECT'
          ? 'Direct message between two users'
          : `Created by ${room.createdBy?.displayName ?? 'unknown'}`}
      </p>

      <div className="flex items-center justify-between pt-3 border-t border-neutral-200 text-xs text-neutral-600">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1.5" title="Members">
            <Users className="w-3.5 h-3.5" />
            {room.memberCount}
          </span>
          <span className="flex items-center gap-1.5" title="Messages">
            <MessageSquare className="w-3.5 h-3.5" />
            {room.messageCount}
          </span>
          {room.isPublic && (
            <span className="flex items-center gap-1" title="Public channel">
              <Globe className="w-3.5 h-3.5" />
            </span>
          )}
        </div>
        <span title={new Date(lastActivity).toLocaleString()}>
          {formatDistanceToNow(new Date(lastActivity), { addSuffix: true })}
        </span>
      </div>

      <div className="mt-3 flex gap-2">
        <Button onClick={() => onView?.(room.id)} variant="default" size="sm" className="flex-1">
          View
        </Button>
        <Button onClick={() => onManage?.(room.id)} variant="primary" size="sm" className="flex-1">
          Manage
        </Button>
      </div>
    </div>
  );
}
