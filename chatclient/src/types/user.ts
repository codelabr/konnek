export interface User {
  id: number;
  keycloakId: string;
  username: string;
  displayName: string;
  avatarUrl?: string;
  avatarPositionX?: number; // Horizontal position percentage (0-100), 50 = center
  avatarPositionY?: number; // Vertical position percentage (0-100), 50 = center
  avatarZoom?: number; // Zoom level (1.0-3.0), 1.0 = no zoom
  coverPhotoUrl?: string;
  coverPositionY?: number; // Vertical position percentage (0-100), 50 = center
  phone?: string;
  email?: string;
  dateOfBirth?: string; // ISO date string (YYYY-MM-DD)
  gender?: Gender;
  status: UserStatus;
  lastSeen?: string;
  roles: UserRole[];
  language?: string; // 'en' | 'es' | 'vi' (see LANGUAGES in i18n/index.ts)
}

export type UserStatus = 'ONLINE' | 'OFFLINE' | 'AWAY';

export type UserRole = 'KONNEK_USER' | 'KONNEK_ADMIN' | 'KONNEK_MODERATOR';

export type Gender = 'MALE' | 'FEMALE' | 'OTHER';
