import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { roomApi } from '../../api/roomApi';
import { useChatStore } from '../../store/chatStore';
import { DraggableDialog } from '../common/DraggableDialog';
import type { Room } from '../../types';
import { toast } from 'react-hot-toast';

interface DeleteRoomModalProps {
  isOpen: boolean;
  onClose: () => void;
  room: Room;
}

export function DeleteRoomModal({ isOpen, onClose, room }: DeleteRoomModalProps) {
  const { t } = useTranslation();
  const removeRoom = useChatStore((state) => state.removeRoom);
  const setActiveRoom = useChatStore((state) => state.setActiveRoom);

  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmText, setConfirmText] = useState('');

  const roomTypeLabel = room.type === 'GROUP' ? t('groupRoomPanel.group') : t('groupRoomPanel.channel');
  const expectedConfirmText = room.name.slice(0, 20); // Use first 20 chars of room name

  const canDelete = confirmText === expectedConfirmText;

  const handleDelete = async () => {
    if (!canDelete) return;

    setIsDeleting(true);
    try {
      await roomApi.deleteRoomForEveryone(room.id);
      removeRoom(room.id);
      setActiveRoom(null);
      onClose();
      toast.success(t('groupRoomPanel.roomDeleted'));
    } catch (error) {
      console.error('Failed to delete room:', error);
      toast.error(t('groupRoomPanel.deleteRoomFailed'));
    } finally {
      setIsDeleting(false);
    }
  };

  const handleClose = () => {
    setConfirmText('');
    onClose();
  };

  return (
    <DraggableDialog
      open={isOpen}
      onClose={handleClose}
      title={t('groupRoomPanel.deleteRoom')}
      width="max-w-md"
    >
      <div className="space-y-4">
        {/* Warning */}
        <div className="flex items-start gap-3 p-3 bg-red-50 rounded-lg">
          <AlertTriangle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
          <div className="text-sm text-red-700">
            <p className="font-medium mb-1">{t('groupRoomPanel.deleteWarningTitle')}</p>
            <p>{t('groupRoomPanel.deleteWarningMessage', { type: roomTypeLabel })}</p>
          </div>
        </div>

        {/* Room info */}
        <div className="p-3 bg-gray-50 rounded-lg">
          <p className="text-sm text-gray-600">
            {t('groupRoomPanel.deletingRoom')}:
          </p>
          <p className="font-medium text-gray-900 mt-1">{room.name}</p>
          <p className="text-xs text-gray-500 mt-1">
            {t('room.members', { count: room.participants.length })}
          </p>
        </div>

        {/* Confirmation input */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            {t('groupRoomPanel.confirmDeletePrompt', { name: expectedConfirmText })}
          </label>
          <input
            type="text"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder={expectedConfirmText}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-transparent text-sm"
            autoFocus
          />
        </div>

        {/* Actions */}
        <div className="flex gap-3 pt-2">
          <button
            onClick={handleClose}
            disabled={isDeleting}
            className="flex-1 px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors disabled:opacity-50"
          >
            {t('common.cancel')}
          </button>
          <button
            onClick={handleDelete}
            disabled={!canDelete || isDeleting}
            className="flex-1 px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {isDeleting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              t('common.delete')
            )}
          </button>
        </div>
      </div>
    </DraggableDialog>
  );
}
