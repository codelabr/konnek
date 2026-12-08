/**
 * SIP calling types
 */

// External contact types
export interface ExternalContact {
  id: number;
  userId: number;
  name: string;
  phoneNumber: string;
  email?: string;
  notes?: string;
  avatarUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExternalContactRequest {
  name: string;
  phoneNumber: string;
  email?: string;
  notes?: string;
  avatarUrl?: string;
}

// SIP configuration types
export interface SipConfiguration {
  id: number;
  name: string;
  sipUri: string;
  password?: string; // Only included when user has SIP access
  wsServer: string;
  active: boolean;
  description?: string;
  updatedAt: string;
}

export interface SipConfigurationRequest {
  name: string;
  sipUri: string;
  password: string;
  wsServer: string;
  description?: string;
}

// User service code types
export interface UserServiceCode {
  id: number;
  userId: number;
  serviceCode: string;
  active: boolean;
  assignedAt: string;
  assignedById?: number;
  assignedByName?: string;
  description?: string;
  createdAt: string;
}

export interface UserServiceCodeRequest {
  userId: number;
  serviceCode: string;
  description?: string;
}

// SIP call log types
export type SipCallDirection = 'INBOUND' | 'OUTBOUND';

export type SipCallStatus =
  | 'INITIATING'
  | 'RINGING'
  | 'CONNECTING'
  | 'ACTIVE'
  | 'ENDED'
  | 'MISSED'
  | 'DECLINED'
  | 'FAILED'
  | 'BUSY'
  | 'NO_ANSWER';

export interface SipCallLog {
  id: number;
  userId: number;
  phoneNumber: string;
  contactId?: number;
  contactName?: string;
  direction: SipCallDirection;
  status: SipCallStatus;
  startedAt?: string;
  endedAt?: string;
  durationSeconds?: number;
  createdAt: string;
  callSource: 'SIP';
  contact?: ExternalContact;
}

export interface SipCallLogRequest {
  phoneNumber: string;
  direction: SipCallDirection;
  status: SipCallStatus;
  startedAt?: string;
  endedAt?: string;
  durationSeconds?: number;
  contactName?: string;
}

// SIP connection state
export type SipConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'failed';

// SIP call state (for active calls)
export type SipCallState =
  | 'IDLE'
  | 'CONNECTING'
  | 'RINGING'
  | 'INCOMING'
  | 'ANSWERED'
  | 'ACTIVE'
  | 'DECLINED'
  | 'BUSY'
  | 'FAILED'
  | 'ENDED';

export interface ActiveSipCall {
  id?: number; // Call log ID (once logged)
  phoneNumber: string;
  contactName?: string;
  direction: SipCallDirection;
  state: SipCallState;
  startedAt?: Date;
  duration: number; // in seconds
}

// API response types
export interface SipAccessResponse {
  hasAccess: boolean;
}

export interface PagedResponse<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
  first: boolean;
  last: boolean;
  empty: boolean;
}
