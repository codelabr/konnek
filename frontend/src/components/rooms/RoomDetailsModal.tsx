import { DraggableDialog } from '../common/DraggableDialog';
import { useRoom } from '../../hooks/useRoom';
import { Hash, Users, Calendar, Settings2, Loader2, MessageSquare, Clock, Crown } from 'lucide-react';
import { format } from 'date-fns';
import type { RoomType } from '../../types';
import { cn } from '../../utils/cn';
import { ROOM_TYPE_BADGE_CLASSES, ROOM_TYPE_LABELS } from './roomLabels';

interface RoomDetailsModalProps {
  open: boolean;
  onClose: () => void;
  roomId: number | null;
  onManage?: () => void;
}

const getRoomTypeIcon = (type: RoomType) => {
  switch (type) {
    case 'CHANNEL':
      return <Hash className="w-5 h-5 text-purple-600" />;
    case 'GROUP':
      return <Users className="w-5 h-5 text-green-600" />;
    case 'DIRECT':
      return <Users className="w-5 h-5 text-blue-600" />;
  }
};

const formatDate = (value?: string | null) => (value ? format(new Date(value), 'MMM d, yyyy HH:mm') : '—');

export function RoomDetailsModal({ open, onClose, roomId, onManage }: RoomDetailsModalProps) {
  const { room, participants, isLoading, error } = useRoom(roomId);

  return (
    <DraggableDialog
      open={open}
      onClose={onClose}
      title={room?.displayName || 'Room Details'}
      width="max-w-2xl sm:min-w-[500px]"
      height="max-h-[80vh]"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded hover:bg-gray-50 transition-colors text-sm"
          >
            Close
          </button>
          {onManage && room && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onManage();
              }}
              className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors text-sm"
            >
              <Settings2 className="w-4 h-4 inline mr-2" />
              Manage Room
            </button>
          )}
        </>
      }
    >
      {isLoading && (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
        </div>
      )}

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded text-sm text-red-700">
          Failed to load room details. Please try again.
        </div>
      )}

      {room && (
        <div className="space-y-6">
          {/* Room Header */}
          <div className="flex items-start gap-4">
            {room.avatarUrl ? (
              <img src={room.avatarUrl} alt="" className="w-16 h-16 rounded-lg object-cover flex-shrink-0" />
            ) : (
              <div className="w-16 h-16 bg-gradient-to-br from-blue-500 to-purple-600 rounded-lg flex items-center justify-center text-white font-bold text-2xl flex-shrink-0">
                {room.displayName[0]?.toUpperCase() ?? '#'}
              </div>
            )}
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <h2 className="text-xl font-semibold text-gray-900 break-words">{room.displayName}</h2>
                <span
                  className={cn('px-2 py-0.5 text-xs font-medium rounded border', ROOM_TYPE_BADGE_CLASSES[room.type])}
                >
                  {ROOM_TYPE_LABELS[room.type]}
                </span>
              </div>
              {room.description && <p className="text-sm text-gray-600">{room.description}</p>}
            </div>
          </div>

          {room.isArchived && (
            <div className="p-3 bg-yellow-50 border border-yellow-200 rounded">
              <p className="text-sm text-yellow-800">
                This room is archived and hidden from its members&apos; room lists.
              </p>
            </div>
          )}

          {/* Room Info Grid */}
          <div className="grid grid-cols-2 gap-4 p-4 bg-gray-50 rounded border border-gray-200">
            <div className="flex items-center gap-3">
              {getRoomTypeIcon(room.type)}
              <div>
                <div className="text-xs text-gray-500">Room Type</div>
                <div className="text-sm font-medium text-gray-900">
                  {ROOM_TYPE_LABELS[room.type]}
                  {room.isPublic && ' (public)'}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Users className="w-5 h-5 text-gray-500" />
              <div>
                <div className="text-xs text-gray-500">Members</div>
                <div className="text-sm font-medium text-gray-900">{room.memberCount}</div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <MessageSquare className="w-5 h-5 text-gray-500" />
              <div>
                <div className="text-xs text-gray-500">Messages</div>
                <div className="text-sm font-medium text-gray-900">{room.messageCount}</div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Clock className="w-5 h-5 text-gray-500" />
              <div>
                <div className="text-xs text-gray-500">Last Message</div>
                <div className="text-sm font-medium text-gray-900">{formatDate(room.lastMessageAt)}</div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Calendar className="w-5 h-5 text-gray-500" />
              <div>
                <div className="text-xs text-gray-500">Created</div>
                <div className="text-sm font-medium text-gray-900">{formatDate(room.createdAt)}</div>
              </div>
            </div>
            {room.createdBy && (
              <div className="flex items-center gap-3">
                <Crown className="w-5 h-5 text-gray-500" />
                <div className="min-w-0">
                  <div className="text-xs text-gray-500">Created By</div>
                  <div className="text-sm font-medium text-gray-900 truncate">
                    {room.createdBy.displayName}{' '}
                    <span className="text-xs font-normal text-gray-500">@{room.createdBy.username}</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Participants */}
          <div>
            <h3 className="text-sm font-semibold text-gray-900 mb-3">Participants ({participants.length})</h3>
            {participants.length === 0 ? (
              <p className="text-sm text-gray-500">This room has no members.</p>
            ) : (
              <div className="border border-gray-200 rounded max-h-64 overflow-y-auto">
                <div className="divide-y divide-gray-200">
                  {participants.map((participant) => (
                    <div key={participant.id} className="flex items-center gap-3 p-3 hover:bg-gray-50">
                      <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-blue-700 rounded-full flex items-center justify-center text-white font-medium text-xs">
                        {participant.displayName[0]?.toUpperCase() || 'U'}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium text-gray-900 truncate">
                          {participant.displayName}
                          {participant.isCreator && room.type !== 'DIRECT' && (
                            <span className="ml-2 text-xs font-normal text-amber-700">Owner</span>
                          )}
                        </div>
                        <div className="text-xs text-gray-500">{participant.username}</div>
                      </div>
                      {participant.status && (
                        <div className="flex items-center gap-2">
                          {participant.status === 'ONLINE' && <span className="w-2 h-2 bg-green-500 rounded-full"></span>}
                          <span className="text-xs text-gray-500 capitalize">{participant.status.toLowerCase()}</span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </DraggableDialog>
  );
}
