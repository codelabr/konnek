import { useState } from 'react';
import { Loader2, Upload, X, Trash2, Archive, ArchiveRestore, AlertTriangle, UserPlus, Info } from 'lucide-react';
import { DraggableDialog } from '../common/DraggableDialog';
import { Button } from '../common/Button';
import { Input } from '../common/Input';
import { Textarea } from '../common/Textarea';
import { useToast } from '../common/ToastContextValue';
import { useRoom } from '../../hooks/useRoom';
import { useAuthStore } from '../../store/authStore';
import { getServerErrorMessage } from '../../utils/apiError';
import { cn } from '../../utils/cn';
import type { AdminRoom, AdminRoomUpdateRequest } from '../../types';
import { AddParticipantsPicker } from './AddParticipantsPicker';
import { ROOM_TYPE_LABELS } from './roomLabels';

interface ManageRoomModalProps {
  open: boolean;
  onClose: () => void;
  roomId: number | null;
}

type TabType = 'details' | 'participants' | 'settings';

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
// Direct rooms have no meaningful name to retype, so their delete confirmation uses a fixed word
const DIRECT_DELETE_CONFIRMATION = 'DELETE';

interface DetailsForm {
  name: string;
  description: string;
}

const formFrom = (room: AdminRoom): DetailsForm => ({ name: room.name, description: room.description ?? '' });

export function ManageRoomModal({ open, onClose, roomId }: ManageRoomModalProps) {
  const [activeTab, setActiveTab] = useState<TabType>('details');
  const { showToast } = useToast();
  const isAdmin = useAuthStore((state) => state.user?.roles?.includes('KONNEK_ADMIN') ?? false);
  const {
    room,
    participants,
    isLoading,
    error,
    updateRoom,
    isUpdating,
    addMembers,
    isAddingMembers,
    removeMember,
    isRemovingMember,
    setArchived,
    isArchiving,
    deleteRoom,
    isDeleting,
    uploadAvatar,
    deleteAvatar,
    isChangingAvatar,
  } = useRoom(roomId);

  // Filled once the room has loaded (adjusted during render, not in an effect); the modal is keyed by room id
  const [form, setForm] = useState<DetailsForm | null>(null);
  if (room && form === null) {
    setForm(formFrom(room));
  }
  const [nameError, setNameError] = useState<string>();
  const [showPicker, setShowPicker] = useState(false);
  const [confirmRemoveId, setConfirmRemoveId] = useState<number | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  const isDirect = room?.type === 'DIRECT';
  const busy = isUpdating || isAddingMembers || isRemovingMember || isArchiving || isDeleting || isChangingAvatar;

  const fail = (error: unknown, fallback: string) => showToast('error', getServerErrorMessage(error) || fallback);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!room || !form || isDirect) return;

    const name = form.name.trim();
    const description = form.description.trim();
    if (!name) {
      setNameError('Room name is required');
      return;
    }

    const changes: AdminRoomUpdateRequest = {};
    if (name !== room.name) changes.name = name;
    if (description !== (room.description ?? '')) changes.description = description;
    if (Object.keys(changes).length === 0) {
      showToast('info', 'No changes to save');
      return;
    }

    try {
      const updated = await updateRoom(changes);
      setForm(formFrom(updated.room));
      showToast('success', 'Room updated');
    } catch (error) {
      fail(error, 'Failed to update room');
    }
  };

  const handleAvatarSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('error', 'Please select an image file');
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      showToast('error', 'Image size must be less than 2MB');
      return;
    }
    try {
      await uploadAvatar(file);
      showToast('success', 'Channel avatar updated');
    } catch (error) {
      fail(error, 'Failed to upload avatar');
    }
  };

  const handleRemoveAvatar = async () => {
    try {
      await deleteAvatar();
      showToast('success', 'Channel avatar removed');
    } catch (error) {
      fail(error, 'Failed to remove avatar');
    }
  };

  const handleAddMembers = async (userIds: number[]) => {
    try {
      await addMembers(userIds);
      showToast('success', `${userIds.length} participant${userIds.length === 1 ? '' : 's'} added`);
      setShowPicker(false);
      return true;
    } catch (error) {
      fail(error, 'Failed to add participants');
      return false;
    }
  };

  const handleRemoveMember = async (userId: number) => {
    try {
      await removeMember(userId);
      setConfirmRemoveId(null);
      showToast('success', 'Participant removed');
    } catch (error) {
      fail(error, 'Failed to remove participant');
    }
  };

  const handleArchiveToggle = async () => {
    if (!room) return;
    const archive = !room.isArchived;
    try {
      await setArchived(archive);
      showToast('success', archive ? 'Room archived' : 'Room restored');
    } catch (error) {
      fail(error, archive ? 'Failed to archive room' : 'Failed to restore room');
    }
  };

  const deleteConfirmation = room ? (isDirect ? DIRECT_DELETE_CONFIRMATION : room.name) : '';

  const handleDelete = async () => {
    if (!room || deleteConfirmText !== deleteConfirmation) return;
    try {
      await deleteRoom();
      showToast('success', 'Room deleted');
      onClose();
    } catch (error) {
      fail(error, 'Failed to delete room');
    }
  };

  const tabs = [
    { id: 'details' as TabType, label: 'Details' },
    { id: 'participants' as TabType, label: `Participants (${participants.length})` },
    { id: 'settings' as TabType, label: 'Settings' },
  ];

  return (
    <DraggableDialog
      open={open}
      onClose={onClose}
      title={`Manage Room: ${room?.displayName ?? ''}`}
      width="max-w-2xl md:min-w-2xl"
      height="max-h-[80vh] min-h-[600px]"
      footer={
        <>
          <Button type="button" onClick={onClose} variant="default" disabled={busy}>
            Close
          </Button>
          {activeTab === 'details' && room && !isDirect && (
            <Button type="submit" form="manage-room-form" variant="primary" loading={isUpdating}>
              Save Changes
            </Button>
          )}
        </>
      }
    >
      {isLoading && (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
        </div>
      )}

      {error && !isLoading && (
        <div className="p-4 bg-red-50 border border-red-200 rounded text-sm text-red-700">
          {getServerErrorMessage(error) || 'Failed to load the room. Please try again.'}
        </div>
      )}

      {room && form && (
        <>
          {/* Tabs */}
          <div className="border-b border-gray-200 mb-6">
            <nav className="flex gap-6">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    'pb-3 px-1 text-sm font-medium border-b-2 transition-colors',
                    activeTab === tab.id
                      ? 'border-blue-600 text-blue-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </nav>
          </div>

          {isDirect && (
            <div className="mb-4 flex gap-2 p-3 bg-blue-50 border border-blue-200 rounded text-sm text-blue-800">
              <Info className="w-4 h-4 mt-0.5 flex-shrink-0" />
              <span>
                Direct message between {participants.map((p) => p.displayName).join(' and ') || 'two users'}. Its
                name and members cannot be changed.
              </span>
            </div>
          )}

          {activeTab === 'details' && (
            <form id="manage-room-form" onSubmit={handleSave} className="space-y-4">
              {!isDirect && (
                <>
                  <Input
                    label="Room Name"
                    value={form.name}
                    maxLength={255}
                    onChange={(e) => {
                      setForm({ ...form, name: e.target.value });
                      setNameError(undefined);
                    }}
                    error={nameError}
                    disabled={isUpdating}
                    required
                  />
                  <Textarea
                    label="Description"
                    value={form.description}
                    maxLength={255}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    rows={3}
                    disabled={isUpdating}
                  />
                </>
              )}

              {room.type === 'CHANNEL' && (
                <div>
                  <span className="block text-sm font-medium text-neutral-900 mb-1">Channel Avatar</span>
                  <div className="flex items-center gap-3">
                    {room.avatarUrl ? (
                      <div className="relative inline-block">
                        <img
                          src={room.avatarUrl}
                          alt="Channel avatar"
                          className="w-16 h-16 rounded object-cover border border-neutral-300"
                        />
                        <button
                          type="button"
                          onClick={handleRemoveAvatar}
                          disabled={isChangingAvatar}
                          aria-label="Remove avatar"
                          className="absolute -top-1 -right-1 w-5 h-5 bg-error text-white rounded-full flex items-center justify-center hover:bg-error/90 transition-colors shadow-elevation-4 disabled:opacity-50"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ) : (
                      <div className="w-16 h-16 rounded border border-dashed border-neutral-300 bg-neutral-50" />
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleAvatarSelect}
                      className="hidden"
                      id="room-avatar-upload"
                      disabled={isChangingAvatar}
                    />
                    <label
                      htmlFor="room-avatar-upload"
                      className={cn(
                        'inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-white text-neutral-900 border border-neutral-300 hover:bg-neutral-100 shadow-elevation-4 rounded transition-all duration-150 cursor-pointer',
                        isChangingAvatar && 'opacity-50 cursor-not-allowed'
                      )}
                    >
                      {isChangingAvatar ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                      Upload Image
                    </label>
                  </div>
                  <p className="mt-1 text-xs text-gray-500">PNG, JPG or WEBP up to 2MB, square works best.</p>
                </div>
              )}

              {/* Room Info */}
              <div className="p-4 bg-gray-50 rounded border border-gray-200">
                <h4 className="text-sm font-medium text-gray-900 mb-3">Room Information</h4>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <span className="text-gray-500">Type:</span>
                    <span className="ml-2 font-medium text-gray-900">{ROOM_TYPE_LABELS[room.type]}</span>
                  </div>
                  <div>
                    <span className="text-gray-500">Status:</span>
                    <span className="ml-2 font-medium text-gray-900">{room.isArchived ? 'Archived' : 'Active'}</span>
                  </div>
                  <div>
                    <span className="text-gray-500">Members:</span>
                    <span className="ml-2 font-medium text-gray-900">{room.memberCount}</span>
                  </div>
                  <div>
                    <span className="text-gray-500">Messages:</span>
                    <span className="ml-2 font-medium text-gray-900">{room.messageCount}</span>
                  </div>
                </div>
              </div>
            </form>
          )}

          {activeTab === 'participants' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-gray-900">Room Participants ({participants.length})</h3>
                {!isDirect && !showPicker && (
                  <Button type="button" variant="primary" size="sm" onClick={() => setShowPicker(true)}>
                    <UserPlus className="w-4 h-4 mr-1.5" />
                    Add Participants
                  </Button>
                )}
              </div>

              {showPicker && (
                <AddParticipantsPicker
                  memberIds={participants.map((p) => p.id)}
                  onAdd={handleAddMembers}
                  onCancel={() => setShowPicker(false)}
                  isAdding={isAddingMembers}
                />
              )}

              {participants.length > 0 ? (
                <div className="border border-gray-200 rounded max-h-96 overflow-y-auto">
                  <div className="divide-y divide-gray-200">
                    {participants.map((participant) => (
                      <div key={participant.id} className="flex items-center justify-between gap-3 p-3 hover:bg-gray-50">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 bg-gradient-to-br from-blue-500 to-blue-700 rounded-full flex items-center justify-center text-white font-medium text-sm flex-shrink-0">
                            {participant.displayName[0]?.toUpperCase() || 'U'}
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-gray-900 truncate">
                              {participant.displayName}
                              {participant.isCreator && !isDirect && (
                                <span className="ml-2 text-xs font-normal text-amber-700">Owner</span>
                              )}
                            </div>
                            <div className="text-xs text-gray-500 truncate">{participant.username}</div>
                          </div>
                        </div>
                        <div className="flex items-center gap-3 flex-shrink-0">
                          {participant.status && (
                            <span className="text-xs text-gray-500 capitalize">{participant.status.toLowerCase()}</span>
                          )}
                          {!isDirect &&
                            (confirmRemoveId === participant.id ? (
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs text-red-700">Remove?</span>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="default"
                                  onClick={() => setConfirmRemoveId(null)}
                                  disabled={isRemovingMember}
                                >
                                  No
                                </Button>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveMember(participant.id)}
                                  disabled={isRemovingMember}
                                  className="px-2.5 py-1 text-xs bg-red-600 text-white rounded hover:bg-red-700 disabled:opacity-50"
                                >
                                  {isRemovingMember ? 'Removing...' : 'Remove'}
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmRemoveId(participant.id)}
                                aria-label={`Remove ${participant.displayName}`}
                                title="Remove from room"
                                className="p-1 text-red-600 hover:bg-red-50 rounded transition-colors"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="text-center py-8 text-gray-500 text-sm">No participants</div>
              )}
            </div>
          )}

          {activeTab === 'settings' && (
            <div className="space-y-6">
              {/* Archive Room */}
              <div className="p-4 border border-gray-200 rounded">
                <div className="flex items-start gap-3">
                  {room.isArchived ? (
                    <ArchiveRestore className="w-5 h-5 text-orange-600 mt-0.5" />
                  ) : (
                    <Archive className="w-5 h-5 text-orange-600 mt-0.5" />
                  )}
                  <div className="flex-1">
                    <h4 className="text-sm font-semibold text-gray-900 mb-1">
                      {room.isArchived ? 'Unarchive Room' : 'Archive Room'}
                    </h4>
                    <p className="text-sm text-gray-600 mb-3">
                      {room.isArchived
                        ? 'Return this room to its members’ room lists.'
                        : 'Hide this room from its members’ room lists. Messages are kept and the room can be restored.'}
                    </p>
                    <button
                      type="button"
                      onClick={handleArchiveToggle}
                      disabled={isArchiving}
                      className="px-4 py-2 bg-orange-600 text-white rounded hover:bg-orange-700 transition-colors text-sm disabled:opacity-50"
                    >
                      {isArchiving ? 'Saving...' : room.isArchived ? 'Unarchive' : 'Archive Room'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Delete Room (ADMIN only) */}
              {isAdmin && (
                <div className="p-4 border border-red-200 bg-red-50 rounded">
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="w-5 h-5 text-red-600 mt-0.5" />
                    <div className="flex-1">
                      <h4 className="text-sm font-semibold text-red-900 mb-1">Delete Room</h4>
                      <p className="text-sm text-red-700 mb-3">
                        Removes this room from every member’s room list and from this page. Its message history stays
                        on the server.
                      </p>
                      {!showDeleteConfirm ? (
                        <button
                          type="button"
                          onClick={() => setShowDeleteConfirm(true)}
                          className="px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700 transition-colors text-sm"
                        >
                          <Trash2 className="w-4 h-4 inline mr-2" />
                          Delete Room
                        </button>
                      ) : (
                        <div className="space-y-2">
                          <label htmlFor="delete-room-confirm" className="block text-sm font-medium text-red-900">
                            Type &quot;{deleteConfirmation}&quot; to confirm:
                          </label>
                          <input
                            id="delete-room-confirm"
                            type="text"
                            value={deleteConfirmText}
                            onChange={(e) => setDeleteConfirmText(e.target.value)}
                            className="w-full px-3 py-2 border border-red-300 rounded focus:outline-none focus:ring-1 focus:ring-red-500 text-sm"
                            placeholder={deleteConfirmation}
                            autoComplete="off"
                            disabled={isDeleting}
                          />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setShowDeleteConfirm(false);
                                setDeleteConfirmText('');
                              }}
                              disabled={isDeleting}
                              className="px-4 py-2 bg-white border border-gray-300 rounded hover:bg-gray-50 transition-colors text-sm"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={handleDelete}
                              disabled={deleteConfirmText !== deleteConfirmation || isDeleting}
                              className="px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700 transition-colors text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              {isDeleting ? 'Deleting...' : 'Confirm Delete'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </DraggableDialog>
  );
}
