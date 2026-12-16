export interface User {
  id: number;
  username: string;
  displayName: string;
  avatarUrl?: string;
  phone?: string;
  email?: string;
  dateOfBirth?: string;
  gender?: Gender;
  status: UserStatus;
  enabled?: boolean;
  lastSeen?: string;
  roles: UserRole[];
}

export type Gender = 'MALE' | 'FEMALE' | 'OTHER';

export interface UserServiceCode {
  id: number;
  userId: number;
  serviceCode: string;
  active: boolean;
  assignedAt: string;
  assignedById?: number;
  assignedByName?: string;
  description?: string;
  /** Whether this extension has its own SIP password (the password itself is never returned) */
  hasSipPassword?: boolean;
}

export interface AdminUserDetail {
  user: User;
  serviceCode?: UserServiceCode;
}

export interface AdminUpdateUserRequest {
  displayName?: string;
  phone?: string;
  email?: string;
  dateOfBirth?: string;
  gender?: Gender;
  serviceCode?: string;
  /** The extension's own SIP password; omit to keep the current one for the same extension */
  sipPassword?: string;
}

export type UserStatus = 'ONLINE' | 'OFFLINE' | 'AWAY';

export type UserRole = 'KONNEK_USER' | 'KONNEK_ADMIN' | 'KONNEK_MODERATOR';

export interface Room {
  id: number;
  name: string;
  type: RoomType;
  createdBy: User;
  avatarUrl?: string;
  description?: string;
  isEncrypted: boolean;
  isArchived: boolean;
  participants: User[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateRoomRequest {
  name: string;
  type: RoomType;
  description?: string;
  isEncrypted: boolean;
  participantIds: number[];
}

// Admin room management (/api/admin/rooms)
export interface AdminRoomUser {
  id: number;
  username: string;
  displayName: string;
  avatarUrl?: string | null;
  status?: UserStatus | null;
  /** The room's creator (owner) */
  isCreator: boolean;
}

export interface AdminRoom {
  id: number;
  type: RoomType;
  /** Stored name; for DIRECT rooms it is not meaningful, use displayName */
  name: string;
  /** Name to show: the stored name, or "First ↔ Second" for DIRECT rooms */
  displayName: string;
  description?: string | null;
  avatarUrl?: string | null;
  memberCount: number;
  messageCount: number;
  lastMessageAt?: string | null;
  createdAt: string;
  createdBy?: AdminRoomUser | null;
  isArchived: boolean;
  isPublic: boolean;
}

export interface AdminRoomDetail {
  room: AdminRoom;
  participants: AdminRoomUser[];
}

export interface AdminRoomListParams {
  search?: string;
  type?: RoomType;
  archived?: boolean;
  page?: number;
  size?: number;
}

/** Only the fields that changed; DIRECT rooms cannot be updated */
export interface AdminRoomUpdateRequest {
  name?: string;
  description?: string;
}

export type RoomType = 'DIRECT' | 'GROUP' | 'CHANNEL';

export interface Media {
  id: string;
  filename: string;
  contentType: string;
  size: number;
  url: string;
  uploadedBy: User;
  createdAt: string;
}

// Media Library types
export interface MediaItem {
  id: number;
  filename: string;
  mimeType: string;
  size: number;
  storageUrl: string;
  thumbnailUrl?: string;
  /** Whether a generated thumbnail exists (images and videos once extraction has finished) */
  hasThumbnail?: boolean;
  uploadedAt: string;
  uploader: {
    id: number;
    displayName: string;
    username: string;
  };
  room?: {
    id: number;
    name: string;
  };
  messageId?: number;
}

export interface MediaStats {
  totalFiles: number;
  totalStorage: number;
  storageLimit: number;
  filesThisMonth: number;
}

export type MediaType = 'image' | 'video' | 'audio' | 'document';

export interface MediaFilters {
  mediaTypes: MediaType[];
}

export interface MediaListParams {
  search?: string;
  types?: MediaType[];
  page?: number;
  size?: number;
}

export interface UserListParams {
  search?: string;
  status?: UserStatus;
  page?: number;
  size?: number;
}

// Envelope returned by the server-side paginated list endpoints (page is 0-based)
export interface PageResponse<T> {
  items: T[];
  total: number;
  page: number;
  size: number;
  hasMore: boolean;
}

// Analytics types
export interface AnalyticsOverview {
  totalUsers: number;
  totalMessages: number;
  messageGrowth: number;
  activeRooms: number;
  totalStorage: number;
  messageTimeline: Record<string, number>;
  topRooms: Array<{
    roomId: number;
    /** Direct rooms: participants' names ("Alice ↔ Bob"), built by the server */
    roomName: string;
    roomType?: RoomType | null;
    messageCount: number;
  }>;
}

export interface UserAnalytics {
  totalUsers: number;
  newUsers: number;
  /** Distinct users who sent at least one message in the range */
  activeUsers: number;
  topContributors: Array<{
    userId: number;
    username: string;
    displayName: string;
    messageCount: number;
  }>;
  userGrowthTimeline: Record<string, number>;
}

export interface MessageAnalytics {
  totalMessages: number;
  textMessages: number;
  mediaMessages: number;
  avgMessagesPerUser: number;
  peakHour: number;
  messageVolumeTimeline: Record<string, number>;
  hourlyDistribution: Record<string, number>;
}

export interface RoomAnalytics {
  totalRooms: number;
  avgMembersPerRoom: number;
  emptyRooms: number;
  roomActivityRanking: Array<{
    roomId: number;
    roomName: string;
    roomType?: RoomType | null;
    memberCount: number;
    messageCount: number;
  }>;
  roomCreationTimeline: Record<string, number>;
}

export interface MediaAnalytics {
  totalFiles: number;
  totalStorage: number;
  fileTypeDistribution: Record<string, number>;
  storageGrowthTimeline: Record<string, number>;
  topUploaders: Array<{
    userId: number;
    username: string;
    displayName: string;
    uploadCount: number;
  }>;
  largestFile: {
    filename: string;
    size: number;
    mimeType: string;
  } | null;
}

// Settings types
export interface AdminProfile {
  displayName: string;
  email?: string;
  username: string;
  avatarUrl?: string;
  /** Highest Konnek role of the session: ADMIN, MODERATOR or USER */
  role?: string;
  /** When the user last signed in at Keycloak (token auth_time); absent if unknown */
  signedInAt?: string;
  keycloakId: string;
}

export interface ServerSettings {
  serverName: string;
  maxFileUploadSizeMB: number;
  /** Read only: the server's multipart limit in MB (highest value that can take effect); null when unlimited */
  uploadSizeCapMB?: number | null;
  maxMessageLength: number;
  maxRoomMembers: number;
  maxRoomsPerUser: number;
  /** 0 or null keeps messages forever */
  messageRetentionDays: number | null;
  messageEditTimeLimitMinutes: number;
  messageWithdrawTimeLimitMinutes: number;
  autoArchiveInactiveRooms: boolean;
  inactiveThresholdDays: number;
  // Room summaries (optional on update: a missing value keeps the stored one)
  summaryEnabled?: boolean;
  /** Read only: an LLM endpoint is configured on the server (LLM_BASE_URL) */
  llmConfigured?: boolean;
  summaryIntervalMinutes?: number;
  summaryMinNewMessages?: number;
  summaryManualMinNewMessages?: number;
  summaryMaxMessagesPerSegment?: number;
  summaryMaxRoomsPerRun?: number;
  summaryManualPerHour?: number;
  summaryManualPerDay?: number;
  summaryRoomCooldownMinutes?: number;
  summaryMaxQueuedManual?: number;
  summaryRetentionDays?: number;
  summaryLanguage?: SummaryLanguage;
}

/** Languages a summary can be written in (SupportedLanguages on the server) */
export type SummaryLanguage = 'en' | 'es' | 'vi';

/** GET /api/settings/client: server settings visible to every signed-in user */
export interface ClientSettings {
  serverName: string;
  messageEditTimeLimitMinutes: number;
  messageWithdrawTimeLimitMinutes: number;
  maxMessageLength: number;
  /** Effective per-file upload limit */
  maxFileUploadSizeMB: number;
  maxFileUploadSizeBytes: number;
  maxRoomMembers: number;
  maxRoomsPerUser: number;
}

export interface CleanupOptions {
  deleteOldMessages: boolean;
  deleteUnusedMedia: boolean;
  archiveInactiveRooms: boolean;
}

export interface CleanupResult {
  messagesDeleted: number;
  mediaDeleted: number;
  mediaBytesFreed: number;
  roomsArchived: number;
  /** Items that could not be processed (see the server log) */
  failures: number;
  /** A step stopped at its per-run limit; running cleanup again continues */
  incomplete: boolean;
  timestamp: string;
}

export interface CacheClearResult {
  keysRemoved: number;
  keysRemovedByPattern: Record<string, number>;
}

/** Result of the live connection test made when the integration settings are loaded */
export type IntegrationStatus = 'Connected' | 'Unreachable' | 'Not configured' | 'Model missing';

export interface IntegrationSettings {
  keycloak: {
    realm: string | null;
    clientId: string;
    issuerUri: string;
    jwkSetUri: string;
    status: IntegrationStatus;
  };
  livekit: {
    apiKey: string;
    wsUrl: string;
    status: IntegrationStatus;
  };
  storage: {
    endpoint: string;
    bucketName: string;
    region: string;
    globalLimitBytes: number;
    warningThresholdPercent: number;
    criticalThresholdPercent: number;
    currentUsageBytes: number;
    status: IntegrationStatus;
  };
  redis: {
    host: string;
    port: number;
    status: IntegrationStatus;
  };
  /** The LLM that writes room summaries (OpenAI-compatible endpoint, e.g. Ollama) */
  llm?: {
    baseUrl: string | null;
    model: string;
    status: IntegrationStatus;
  };
}

export interface SystemInfo {
  /** Absent when the backend build has no build info */
  applicationVersion?: string;
  springBootVersion: string;
  javaVersion: string;
  uptimeSeconds: number;
  lastRestart: string;
  /** Product name and version from the JDBC driver */
  databaseType?: string;
  /** Data + index size of the application schema */
  databaseSizeBytes?: number;
}

// Dashboard types
export interface DashboardData {
  realtimeMetrics: RealtimeMetrics;
  serviceHealth: ServiceHealth[];
  recentActivity: RecentActivity[];
  serverResources: ServerResources;
}

export interface RealtimeMetrics {
  usersOnline: number;
  messagesLastHour: number;
  activeConversations: number;
  criticalAlerts: number;
}

export interface ServiceHealth {
  name: string;
  status: 'healthy' | 'degraded' | 'down';
  // Absent when the service does not report one (Keycloak, LiveKit)
  version?: string | null;
  lastChecked: string;
  message: string;
}

export interface RecentActivity {
  type: string;
  description: string;
  timestamp: string;
  username: string;
  severity: 'info' | 'warning' | 'error';
}

export interface ServerResources {
  /** CPU load of the backend process in percent of all available CPUs; null when not reported */
  cpuUsage: number | null;
  memoryUsage: number;
  memoryTotal: number;
  memoryUsed: number;
  diskUsage: number;
}

// Security / audit log types
export const AUDIT_ACTIONS = [
  'USER_ENABLED',
  'USER_DISABLED',
  'USER_UPDATED',
  'SETTINGS_SERVER_UPDATED',
  'SETTINGS_INTEGRATIONS_UPDATED',
  'MAINTENANCE_CLEANUP',
  'MAINTENANCE_CACHE_CLEAR',
  'MEDIA_DELETED',
  'SIP_CONFIG_UPDATED',
  'SIP_SERVICE_CODE_ASSIGNED',
  'SIP_SERVICE_CODE_REVOKED',
  'SEARCH_REINDEX',
  'DATA_REENCRYPTED',
  'ROOM_UPDATED',
  'ROOM_MEMBERS_ADDED',
  'ROOM_MEMBER_REMOVED',
  'ROOM_ARCHIVED',
  'ROOM_UNARCHIVED',
  'ROOM_DELETED',
  'MEDIA_VIEWED',
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

/** One audit trail entry (backend AuditEventDTO). */
export interface AuditEvent {
  id: number;
  occurredAt: string;
  actorUserId?: number;
  actorUsername?: string;
  action: string;
  targetType?: string;
  targetId?: string;
  details?: Record<string, unknown>;
  ipAddress?: string;
}

export interface AuditLogParams {
  action?: AuditAction;
  /** Case-insensitive "contains" on the actor username */
  actor?: string;
  /** ISO-8601 UTC instant, inclusive */
  from?: string;
  /** ISO-8601 UTC instant, exclusive */
  to?: string;
  page?: number;
  size?: number;
}

/** Rows re-encrypted per `table.column` */
export type ReencryptResult = Record<string, number>;
