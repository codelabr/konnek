import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { roomService } from '../services/roomService';
import { AUDIT_LOG_KEY } from './useAuditLog';
import { ROOMS_KEY } from './useRooms';
import type { AdminRoomDetail, AdminRoomUpdateRequest } from '../types';

const roomKey = (roomId: number | null) => [...ROOMS_KEY, 'detail', roomId] as const;

/** One room for the admin portal, with the admin actions on it */
export function useRoom(roomId: number | null) {
  const queryClient = useQueryClient();

  const { data: detail, isLoading, error } = useQuery({
    queryKey: roomKey(roomId),
    queryFn: () => roomService.getRoom(roomId as number),
    enabled: roomId !== null,
  });

  // Every action is audited and can change the list (name, members, archived, deleted)
  const onChanged = (updated?: AdminRoomDetail) => {
    if (updated) {
      queryClient.setQueryData(roomKey(updated.room.id), updated);
    }
    queryClient.invalidateQueries({ queryKey: [...ROOMS_KEY, 'list'] });
    queryClient.invalidateQueries({ queryKey: AUDIT_LOG_KEY });
  };

  const requireRoom = () => {
    if (roomId === null) throw new Error('No room selected');
    return roomId;
  };

  const updateMutation = useMutation({
    mutationFn: (data: AdminRoomUpdateRequest) => roomService.updateRoom(requireRoom(), data),
    onSuccess: onChanged,
  });

  const addMembersMutation = useMutation({
    mutationFn: (userIds: number[]) => roomService.addMembers(requireRoom(), userIds),
    onSuccess: onChanged,
  });

  const removeMemberMutation = useMutation({
    mutationFn: (userId: number) => roomService.removeMember(requireRoom(), userId),
    onSuccess: onChanged,
  });

  const setArchivedMutation = useMutation({
    mutationFn: (archived: boolean) => roomService.setArchived(requireRoom(), archived),
    onSuccess: onChanged,
  });

  const deleteMutation = useMutation({
    mutationFn: () => roomService.deleteRoom(requireRoom()),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: roomKey(roomId) });
      onChanged();
    },
  });

  // The avatar endpoints return the chat-side room; refetch the admin detail instead
  const avatarChanged = () => {
    queryClient.invalidateQueries({ queryKey: ROOMS_KEY });
  };

  const uploadAvatarMutation = useMutation({
    mutationFn: (file: File) => roomService.uploadChannelAvatar(requireRoom(), file),
    onSuccess: avatarChanged,
  });

  const deleteAvatarMutation = useMutation({
    mutationFn: () => roomService.deleteChannelAvatar(requireRoom()),
    onSuccess: avatarChanged,
  });

  return {
    detail,
    room: detail?.room,
    participants: detail?.participants ?? [],
    isLoading,
    error,
    updateRoom: updateMutation.mutateAsync,
    isUpdating: updateMutation.isPending,
    addMembers: addMembersMutation.mutateAsync,
    isAddingMembers: addMembersMutation.isPending,
    removeMember: removeMemberMutation.mutateAsync,
    isRemovingMember: removeMemberMutation.isPending,
    setArchived: setArchivedMutation.mutateAsync,
    isArchiving: setArchivedMutation.isPending,
    deleteRoom: deleteMutation.mutateAsync,
    isDeleting: deleteMutation.isPending,
    uploadAvatar: uploadAvatarMutation.mutateAsync,
    deleteAvatar: deleteAvatarMutation.mutateAsync,
    isChangingAvatar: uploadAvatarMutation.isPending || deleteAvatarMutation.isPending,
  };
}
