import type { User } from './user';

// Call types matching backend enums
export type CallType = 'AUDIO' | 'VIDEO';

export type CallStatus =
  | 'INITIATING'
  | 'RINGING'
  | 'CONNECTING'
  | 'ACTIVE'
  | 'ENDED'
  | 'MISSED'
  | 'DECLINED'
  | 'CANCELLED'
  | 'FAILED'
  | 'BUSY';

export type CallEndReason =
  | 'CALLER_ENDED'
  | 'CALLEE_ENDED'
  | 'CALLER_CANCELLED'
  | 'CALLEE_DECLINED'
  | 'TIMEOUT'
  | 'CONNECTION_FAILED'
  | 'CALLEE_BUSY'
  | 'CALLER_BUSY'
  | 'RECONNECT_FAILED';

export type ParticipantRole = 'INITIATOR' | 'PARTICIPANT';

export type ParticipantStatus =
  | 'INVITED'
  | 'RINGING'
  | 'JOINING'
  | 'CONNECTED'
  | 'RECONNECTING'
  | 'LEFT'
  | 'DECLINED'
  | 'MISSED'
  | 'KICKED';

// Call DTO matching backend CallDTO
export interface Call {
  id: number;
  roomId: number;
  caller: User;
  callee: User;
  type: CallType;
  status: CallStatus;
  livekitRoomName: string;
  createdAt: string;
  startedAt?: string;
  endedAt?: string;
  durationSeconds?: number;
  endReason?: CallEndReason;
  videoEnabled?: boolean;
  screenShareUsed?: boolean;
  participants?: CallParticipant[];
  // LiveKit connection info (only when joining)
  livekitToken?: string;
  livekitWsUrl?: string;
  // Stranger call indicator
  isStrangerCall?: boolean;
}

// Call participant matching backend CallParticipantDTO
export interface CallParticipant {
  id: number;
  callId: number;
  user: User;
  role: ParticipantRole;
  status: ParticipantStatus;
  joinedAt?: string;
  leftAt?: string;
  audioEnabled?: boolean;
  videoEnabled?: boolean;
  screenSharing?: boolean;
}

// Call event types for WebSocket
export type CallEventType =
  | 'INCOMING_CALL'
  | 'CALL_CANCELLED'
  | 'CALL_ACCEPTED'
  | 'CALL_DECLINED'
  | 'CALL_CONNECTED'
  | 'CALL_ENDED'
  | 'CALL_MISSED'
  | 'CALL_FAILED'
  | 'CALL_BUSY'
  | 'AUDIO_TOGGLED'
  | 'VIDEO_TOGGLED'
  | 'SCREEN_SHARE_STARTED'
  | 'SCREEN_SHARE_STOPPED'
  | 'VIDEO_UPGRADE_REQUEST'
  | 'VIDEO_UPGRADE_ACCEPTED'
  | 'VIDEO_UPGRADE_DECLINED'
  | 'PARTICIPANT_RECONNECTING'
  | 'PARTICIPANT_RECONNECTED'
  | 'RECONNECT_FAILED';

// Call event DTO matching backend CallEventDTO
export interface CallEvent {
  eventType: CallEventType;
  callId: number;
  roomId?: number;
  callType?: CallType;
  callStatus?: CallStatus;
  caller?: User;
  callee?: User;
  livekitRoomName?: string;
  timestamp: string;
  // For media events
  userId?: number;
  audioEnabled?: boolean;
  videoEnabled?: boolean;
  screenSharing?: boolean;
  // For connection info
  livekitToken?: string;
  livekitWsUrl?: string;
  // For error/busy events
  message?: string;
  // For call end events
  endReason?: CallEndReason;
  durationSeconds?: number;
  // For stranger call indicator
  isStrangerCall?: boolean;
}

// Request types
export interface CallInitiateRequest {
  roomId: number;
  type: CallType;
}

export interface MediaStateRequest {
  audioEnabled?: boolean;
  videoEnabled?: boolean;
  screenSharing?: boolean;
}

// Response types
export interface CallEligibility {
  eligible: boolean;
  friendshipRequired?: boolean;
  strangerCallsDisabled?: boolean;
  targetUserId?: number;
  targetUserName?: string;
  message?: string;
}

export interface CallError {
  error: string;
  message: string;
  targetUserId?: number;
}

// Call settings matching backend CallSettingsDTO
export type VideoResolution = 'SD_360P' | 'HD_720P' | 'FHD_1080P';

export interface CallSettings {
  callTimeoutSeconds: number;
  videoResolution: VideoResolution;
  bandwidthAdaptation: boolean;
  dataSaverMode: boolean;
  shareAudioOnScreenShare: boolean;
  reconnectTimeoutSeconds: number;
}

// Default call settings
export const DEFAULT_CALL_SETTINGS: CallSettings = {
  callTimeoutSeconds: 30,
  videoResolution: 'HD_720P',
  bandwidthAdaptation: true,
  dataSaverMode: false,
  shareAudioOnScreenShare: false,
  reconnectTimeoutSeconds: 30,
};

// Call state for the store
export interface CallState {
  // Current call state
  activeCall: Call | null;
  incomingCall: Call | null;
  callStatus: CallStatus | null;

  // Local media state
  isLocalAudioEnabled: boolean;
  isLocalVideoEnabled: boolean;
  isScreenSharing: boolean;

  // Remote media state
  isRemoteAudioEnabled: boolean;
  isRemoteVideoEnabled: boolean;
  isRemoteScreenSharing: boolean;

  // UI state
  isCallDialogOpen: boolean;
  isCallMinimized: boolean;
  isIncomingCallVisible: boolean;

  // Video upgrade request
  pendingVideoUpgradeRequest: boolean;
  videoUpgradeRequestFrom: number | null;

  // Reconnection state
  isReconnecting: boolean;
  reconnectingUserId: number | null;
}

// Call history item for the call log
export interface CallHistoryItem extends Call {
  isOutgoing: boolean; // Determined by comparing caller.id with current user
}

// ==================== UNIFIED CALL HISTORY ====================

/**
 * Information about the other party in a call
 */
export interface OtherPartyInfo {
  userId?: number;          // User ID if it's a user in the system
  displayName: string;      // Display name or contact name
  username?: string;        // Username if available
  avatarUrl?: string;       // Avatar URL if available
  phoneNumber?: string;     // Phone number for SIP calls
  isExternalContact?: boolean; // True if this is an external contact (not a user)
}

/**
 * Unified call DTO that represents both in-app calls and SIP phone calls
 */
export interface UnifiedCall {
  id: number;

  /**
   * Call source: "APP" for in-app calls, "SIP" for SIP phone calls
   */
  callSource: 'APP' | 'SIP';

  /**
   * Call type: "AUDIO", "VIDEO" for in-app calls, "PHONE" for SIP calls
   */
  callType: 'AUDIO' | 'VIDEO' | 'PHONE';

  /**
   * Call direction: "OUTBOUND" or "INBOUND"
   */
  direction: 'OUTBOUND' | 'INBOUND';

  /**
   * Call status as string
   */
  status: string;

  /**
   * The other party in the call
   */
  otherParty: OtherPartyInfo;

  /**
   * Room ID (if associated with a chat room)
   */
  roomId?: number;

  createdAt: string;
  startedAt?: string;
  endedAt?: string;
  durationSeconds?: number;

  // App-specific fields (only for in-app calls)
  videoEnabled?: boolean;
  screenShareUsed?: boolean;
  endReason?: string;

  // SIP-specific fields (only for SIP calls)
  phoneNumber?: string;
  externalContactId?: number;
}
