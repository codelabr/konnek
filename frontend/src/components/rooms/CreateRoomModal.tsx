import { useState } from 'react';
import { DraggableDialog } from '../common/DraggableDialog';
import { useRooms } from '../../hooks/useRooms';
import { useUsers } from '../../hooks/useUsers';
import type { CreateRoomRequest } from '../../types';

// Direct messages are opened from the chat app between two people, so admins create channels and groups only
type CreatableRoomType = 'CHANNEL' | 'GROUP';
import { Lock, Hash, Users as UsersIcon } from 'lucide-react';
import { getHttpStatus, getServerErrorMessage } from '../../utils/apiError';

// The users endpoint is paginated (max 100 per page); the picker shows the first page, sorted by username
const PARTICIPANT_PICKER_SIZE = 100;

interface CreateRoomModalProps {
  open: boolean;
  onClose: () => void;
}

export function CreateRoomModal({ open, onClose }: CreateRoomModalProps) {
  const { createRoomAsync, isCreating, createError } = useRooms();
  const { users } = useUsers({ size: PARTICIPANT_PICKER_SIZE });

  const [formData, setFormData] = useState<CreateRoomRequest>({
    name: '',
    type: 'CHANNEL',
    description: '',
    isEncrypted: false,
    participantIds: [],
  });

  const [errors, setErrors] = useState<{ name?: string; participants?: string; api?: string }>({});

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Validation
    const newErrors: { name?: string; participants?: string } = {};
    if (!formData.name.trim()) {
      newErrors.name = 'Room name is required';
    }
    if (formData.type === 'GROUP' && formData.participantIds.length === 0) {
      newErrors.participants = 'Please select at least one participant for group rooms';
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    try {
      await createRoomAsync(formData);
      // Reset form
      setFormData({
        name: '',
        type: 'CHANNEL',
        description: '',
        isEncrypted: false,
        participantIds: [],
      });
      setErrors({});
      onClose();
    } catch (error) {
      console.error('Failed to create room:', error);
      const errorMessage = getHttpStatus(error) === 403
        ? 'You do not have permission to create rooms. Admin role required.'
        : getServerErrorMessage(error) || 'Failed to create room. Please try again.';
      setErrors({ api: errorMessage });
    }
  };

  const handleTypeChange = (type: CreatableRoomType) => {
    setFormData((prev) => ({
      ...prev,
      type,
      // Clear participants if not GROUP type
      participantIds: type === 'GROUP' ? prev.participantIds : [],
    }));
  };

  const handleParticipantToggle = (userId: number) => {
    setFormData((prev) => ({
      ...prev,
      participantIds: prev.participantIds.includes(userId)
        ? prev.participantIds.filter((id) => id !== userId)
        : [...prev.participantIds, userId],
    }));
  };

  return (
    <DraggableDialog
      open={open}
      onClose={onClose}
      title="Create New Room"
      width="max-w-2xl"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
            disabled={isCreating}
          >
            Cancel
          </button>
          <button
            type="submit"
            form="create-room-form"
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            disabled={isCreating}
          >
            {isCreating ? 'Creating...' : 'Create Room'}
          </button>
        </>
      }
    >
      <form id="create-room-form" onSubmit={handleSubmit} className="space-y-6">
        {/* Error message */}
        {(createError || errors.api) && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
            {errors.api || 'Failed to create room. Please try again.'}
          </div>
        )}

        {/* Room Name */}
        <div>
          <label htmlFor="name" className="block text-sm font-medium text-gray-700 mb-2">
            Room Name <span className="text-red-500">*</span>
          </label>
          <input
            id="name"
            type="text"
            value={formData.name}
            onChange={(e) => {
              setFormData((prev) => ({ ...prev, name: e.target.value }));
              setErrors((prev) => ({ ...prev, name: undefined }));
            }}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            placeholder="Enter room name"
            disabled={isCreating}
          />
          {errors.name && <p className="mt-1 text-sm text-red-600">{errors.name}</p>}
        </div>

        {/* Room Type */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Room Type <span className="text-red-500">*</span>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => handleTypeChange('CHANNEL')}
              className={`p-4 border-2 rounded-lg transition-all ${
                formData.type === 'CHANNEL'
                  ? 'border-purple-500 bg-purple-50'
                  : 'border-gray-200 hover:border-gray-300'
              }`}
              disabled={isCreating}
            >
              <Hash className="w-6 h-6 mx-auto mb-2 text-purple-600" />
              <div className="text-sm font-medium text-gray-900">Channel</div>
              <div className="text-xs text-gray-500">Public discussion</div>
            </button>

            <button
              type="button"
              onClick={() => handleTypeChange('GROUP')}
              className={`p-4 border-2 rounded-lg transition-all ${
                formData.type === 'GROUP'
                  ? 'border-green-500 bg-green-50'
                  : 'border-gray-200 hover:border-gray-300'
              }`}
              disabled={isCreating}
            >
              <UsersIcon className="w-6 h-6 mx-auto mb-2 text-green-600" />
              <div className="text-sm font-medium text-gray-900">Group</div>
              <div className="text-xs text-gray-500">Private group</div>
            </button>

          </div>
        </div>

        {/* Description */}
        <div>
          <label htmlFor="description" className="block text-sm font-medium text-gray-700 mb-2">
            Description (Optional)
          </label>
          <textarea
            id="description"
            value={formData.description}
            onChange={(e) => setFormData((prev) => ({ ...prev, description: e.target.value }))}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            rows={3}
            placeholder="Enter room description"
            disabled={isCreating}
          />
        </div>

        {/* Encryption */}
        <div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={formData.isEncrypted}
              onChange={(e) => setFormData((prev) => ({ ...prev, isEncrypted: e.target.checked }))}
              className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
              disabled={isCreating}
            />
            <Lock className="w-4 h-4 text-gray-500" />
            <span className="text-sm font-medium text-gray-700">Enable end-to-end encryption</span>
          </label>
          <p className="mt-1 ml-6 text-xs text-gray-500">
            Messages in this room will be encrypted and only visible to participants
          </p>
        </div>

        {/* Participants (for GROUP type) */}
        {formData.type === 'GROUP' && (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Add Participants <span className="text-red-500">*</span>
            </label>
            <div className="border border-gray-300 rounded-lg max-h-48 overflow-y-auto">
              {users.length === 0 ? (
                <div className="p-4 text-sm text-gray-500 text-center">No users available</div>
              ) : (
                <div className="divide-y divide-gray-200">
                  {users.map((user) => (
                    <label
                      key={user.id}
                      className="flex items-center gap-3 p-3 hover:bg-gray-50 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={formData.participantIds.includes(user.id)}
                        onChange={() => handleParticipantToggle(user.id)}
                        className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                        disabled={isCreating}
                      />
                      <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-blue-700 rounded-full flex items-center justify-center text-white font-medium text-sm">
                        {user.displayName?.[0]?.toUpperCase() || 'U'}
                      </div>
                      <div className="flex-1">
                        <div className="text-sm font-medium text-gray-900">{user.displayName}</div>
                        <div className="text-xs text-gray-500">{user.username}</div>
                      </div>
                    </label>
                  ))}
                </div>
              )}
            </div>
            {errors.participants && <p className="mt-1 text-sm text-red-600">{errors.participants}</p>}
            {formData.participantIds.length > 0 && (
              <p className="mt-2 text-xs text-gray-600">
                {formData.participantIds.length} participant(s) selected
              </p>
            )}
          </div>
        )}
      </form>
    </DraggableDialog>
  );
}
