export interface Classification {
  id: number;
  name: string;
  color: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateClassificationRequest {
  name: string;
  color?: string;
}

export interface UpdateClassificationRequest {
  name?: string;
  color?: string;
  sortOrder?: number;
}

export interface RoomSettings {
  id: number;
  roomId: number;
  isPinned: boolean;
  pinnedAt?: string;
  classification?: Classification;
  isManuallyUnread: boolean;
  isMuted: boolean;
  mutedAt?: string;
  isDeleted: boolean;
  deletedAt?: string;
  historyDeletedAtMessageId?: number;
  historyDeletedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateRoomSettingsRequest {
  isPinned?: boolean;
  classificationId?: number | null; // null to clear, 0 to clear
  isManuallyUnread?: boolean;
  isDeleted?: boolean;
}
