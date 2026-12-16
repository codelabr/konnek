import type { UserSettings } from '../api/settingsApi';
import type { Room, RoomType, User } from '../types';

/** The user has summaries on for this type of room (the server applies the same rule). */
export function summariesOnForType(settings: UserSettings, type: RoomType): boolean {
  if (!settings.summaryEnabled) return false;
  switch (type) {
    case 'DIRECT':
      return settings.summaryDirect;
    case 'GROUP':
      return settings.summaryGroup;
    case 'CHANNEL':
      return settings.summaryChannel;
  }
}

/** Who may turn summaries on or off for a room: either participant of a DM, the group creator, admins. */
export function canManageRoomSummaries(room: Room, user: User | null, isAdmin: boolean): boolean {
  if (isAdmin) return true;
  if (!user) return false;
  return room.type === 'DIRECT' || room.createdBy?.id === user.id;
}

/** Whole minutes until an ISO instant, at least 1. */
export function minutesUntil(iso: string, now = Date.now()): number {
  return Math.max(1, Math.ceil((new Date(iso).getTime() - now) / 60_000));
}
