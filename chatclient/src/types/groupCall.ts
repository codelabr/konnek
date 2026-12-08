import type { User } from './user';

// Group call types matching backend enums
export type GroupCallType = 'AUDIO' | 'VIDEO';

export type GroupCallStatus = 'RINGING' | 'ACTIVE' | 'ENDED';

export type GroupCallParticipantStatus =
  | 'RINGING'
  | 'JOINED'
  | 'LEFT'
  | 'DECLINED'
  | 'MISSED';

// Group call participant DTO matching backend GroupCallParticipantDTO
export interface GroupCallParticipant {
  id: number;
  groupCallId: number;
  user: User;
  status: GroupCallParticipantStatus;
  joinedAt?: string;
  leftAt?: string;
  createdAt: string;
}

// Group call DTO matching backend GroupCallDTO
export interface GroupCall {
  id: number;
  roomId: number;
  startedBy: User;
  type: GroupCallType;
  status: GroupCallStatus;
  livekitRoomName: string;
  createdAt: string;
  activeAt?: string;
  endedAt?: string;
  participants?: GroupCallParticipant[];
  // LiveKit connection info (only when joining)
  livekitToken?: string;
  livekitWsUrl?: string;
}

// Group call event types for WebSocket
export type GroupCallEventType =
  | 'INCOMING_CALL'
  | 'CALL_ACTIVE'
  | 'CALL_ENDED'
  | 'PARTICIPANT_JOINED'
  | 'PARTICIPANT_LEFT'
  | 'ALONE_IN_CALL'
  | 'ALONE_AFTER_TIMEOUT'
  | 'MUTE_REQUEST';

// Group call event DTO matching backend GroupCallEventDTO
export interface GroupCallEvent {
  eventType: GroupCallEventType;
  callId: number;
  roomId: number;
  callType: GroupCallType;
  callStatus: GroupCallStatus;
  startedBy?: User;
  participant?: User; // For join/leave events
  timestamp: string;
  // Set when the event was built from a GroupCallInvitation rather than the call's own ring
  invitedBy?: User;
  expiresAt?: string;
}

// Payload of /user/queue/group-call-invitations (plain object, not wrapped in WebSocketMessage)
export interface GroupCallInvitation {
  callId: number;
  roomId: number;
  callType: GroupCallType;
  invitedBy: User;
  expiresAt: string;
}

// Request types
export interface StartGroupCallRequest {
  roomId: number;
  type: GroupCallType;
}

// Group call state for the store
export interface GroupCallState {
  // Current group call state
  activeCall: GroupCall | null;
  incomingCall: GroupCallEvent | null;

  // UI state
  isCallDialogOpen: boolean;
  isCallMinimized: boolean;
  isIncomingCallVisible: boolean;

  // Alone notification
  isAloneInCall: boolean;
  showAlonePrompt: boolean;
}
