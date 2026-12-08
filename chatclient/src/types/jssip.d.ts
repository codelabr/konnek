// Type declarations for JsSIP
declare module 'jssip' {
  export class WebSocketInterface {
    constructor(wsServer: string);
  }

  export interface UAConfiguration {
    sockets: WebSocketInterface[];
    uri: string;
    password?: string;
    register?: boolean;
    session_timers?: boolean;
    pcConfig?: RTCConfiguration;
  }

  export interface RTCSessionEventMap {
    progress: () => void;
    accepted: () => void;
    confirmed: () => void;
    ended: () => void;
    failed: (e: RTCSessionFailedEvent) => void;
    peerconnection: (e: { peerconnection: RTCPeerConnection }) => void;
    sdp: (e: { originator: string; type: string; sdp: string }) => void;
    icecandidate: (e: RTCIceCandidateEvent) => void;
    getusermediafailed: (e: Error) => void;
    connecting: () => void;
    sending: () => void;
    update: () => void;
    refer: () => void;
    replaces: () => void;
    hold: () => void;
    unhold: () => void;
    muted: () => void;
    unmuted: () => void;
    reinvite: () => void;
  }

  export interface RTCSessionFailedEvent {
    cause?: string;
    message?: string;
    status_code?: number;
    originator?: string;
  }

  export interface RTCSessionTerminateOptions {
    status_code?: number;
    reason_phrase?: string;
    extraHeaders?: string[];
    body?: string;
  }

  export interface RTCSessionAnswerOptions {
    mediaConstraints?: MediaStreamConstraints;
    pcConfig?: RTCConfiguration;
    mediaStream?: MediaStream;
    rtcOfferConstraints?: RTCOfferOptions;
    extraHeaders?: string[];
    sessionTimersExpires?: number;
  }

  export interface RTCSessionConstants {
    STATUS_NULL: number;
    STATUS_INVITE_SENT: number;
    STATUS_1XX_RECEIVED: number;
    STATUS_INVITE_RECEIVED: number;
    STATUS_WAITING_FOR_ANSWER: number;
    STATUS_ANSWERED: number;
    STATUS_WAITING_FOR_ACK: number;
    STATUS_CANCELED: number;
    STATUS_TERMINATED: number;
    STATUS_CONFIRMED: number;
  }

  export interface RemoteIdentity {
    uri: {
      user: string;
      host: string;
      toString(): string;
    };
    display_name?: string;
  }

  export interface RTCSession {
    direction: 'incoming' | 'outgoing';
    status: number;
    connection: RTCPeerConnection | null;
    remote_identity: RemoteIdentity;
    C: RTCSessionConstants;

    on<K extends keyof RTCSessionEventMap>(
      event: K,
      callback: RTCSessionEventMap[K]
    ): void;

    answer(options?: RTCSessionAnswerOptions): void;
    terminate(options?: RTCSessionTerminateOptions): void;
    hold(): void;
    unhold(): void;
    mute(options?: { audio?: boolean; video?: boolean }): void;
    unmute(options?: { audio?: boolean; video?: boolean }): void;
    sendDTMF(tone: string, options?: { duration?: number; interToneGap?: number }): void;
    isOnHold(): { local: boolean; remote: boolean };
    isMuted(): { audio: boolean; video: boolean };
  }

  export interface UAEventMap {
    connected: () => void;
    disconnected: () => void;
    registered: () => void;
    unregistered: () => void;
    registrationFailed: (e: { cause: string; response: unknown }) => void;
    registrationExpiring: () => void;
    newRTCSession: (e: { originator: string; session: RTCSession; request: unknown }) => void;
    newMessage: (e: unknown) => void;
  }

  export interface CallOptions {
    mediaConstraints?: MediaStreamConstraints;
    pcConfig?: RTCConfiguration;
    mediaStream?: MediaStream;
    rtcOfferConstraints?: RTCOfferOptions;
    extraHeaders?: string[];
    sessionTimersExpires?: number;
    anonymous?: boolean;
    fromDisplayName?: string;
    fromUserName?: string;
  }

  export interface UA {
    on<K extends keyof UAEventMap>(event: K, callback: UAEventMap[K]): void;
    start(): void;
    stop(): void;
    call(target: string, options?: CallOptions): RTCSession;
    terminateSessions(): void;
    isRegistered(): boolean;
    isConnected(): boolean;
    register(): void;
    unregister(options?: { all?: boolean }): void;
  }

  export interface UAConstructor {
    new (configuration: UAConfiguration): UA;
  }

  export const UA: UAConstructor;
  export const WebSocketInterface: new (wsServer: string) => WebSocketInterface;

  export const debug: {
    enable(namespace: string): void;
    disable(): void;
  };

  export const version: string;
}

declare module 'jssip/lib/types' {
  export { UA, RTCSession, WebSocketInterface, UAConfiguration } from 'jssip';
}
