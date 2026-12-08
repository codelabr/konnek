import type { RTCSession, UA } from 'jssip';
import { useSipStore } from '../store/sipStore';
import { useExternalContactStore } from '../store/externalContactStore';
import { sipApi } from '../api/sipApi';
import type { SipCallState, SipConnectionStatus, SipCallLogRequest } from '../types/sip';

// JsSIP debug logging disabled for production

interface SipConfig {
  uri: string;
  password: string;
  wsServer: string;
}

type JsSIPModule = typeof import('jssip');

// JsSIP (~700 KB) is only needed by users with SIP access, so it is loaded on demand in initialize()
async function loadJsSIP(): Promise<JsSIPModule> {
  const mod = await import('jssip');
  // jssip is CommonJS: the bundler exposes module.exports as `default`
  const withDefault = mod as JsSIPModule & { default?: JsSIPModule };
  return withDefault.default ?? mod;
}

interface CallFailedDetails {
  cause?: string;
  message?: string;
  status_code?: number;
}

class SipService {
  private ua: UA | null = null;
  private currentSession: RTCSession | null = null;
  private isRegistered: boolean = false;
  private config: SipConfig | null = null;
  private remoteAudioElement: HTMLAudioElement | null = null;
  private currentCallLogId: number | null = null;
  private callStartTime: Date | null = null;

  /**
   * Initialize and register the SIP user agent
   */
  async initialize(): Promise<void> {
    const sipStore = useSipStore.getState();
    const configuration = sipStore.configuration;

    if (!configuration || !configuration.sipUri || !configuration.wsServer) {
      throw new Error('SIP configuration not available');
    }

    // Disconnect existing connection if already initialized
    if (this.ua) {
      this.disconnect();
    }

    // Store config for later use
    this.config = {
      uri: configuration.sipUri,
      password: configuration.password || '',
      wsServer: configuration.wsServer,
    };

    try {
      const JsSIP = await loadJsSIP();
      const socket = new JsSIP.WebSocketInterface(this.config.wsServer);

      const uaConfig = {
        sockets: [socket],
        uri: this.config.uri,
        password: this.config.password,
        register: true,
        session_timers: false,
        pcConfig: {
          iceServers: [],
        },
      };

      this.ua = new JsSIP.UA(uaConfig);

      // Setup UA event listeners
      this.ua.on('registered', () => {
        this.isRegistered = true;
        this.updateConnectionStatus('connected');
      });

      this.ua.on('unregistered', () => {
        this.isRegistered = false;
        this.updateConnectionStatus('disconnected');
      });

      this.ua.on('registrationFailed', (e: { cause?: string; response?: unknown }) => {
        this.isRegistered = false;
        this.updateConnectionStatus('failed');
        const errorMsg = e.cause ? `SIP registration failed: ${e.cause}` : 'SIP registration failed. Check network connection.';
        useSipStore.getState().setError(errorMsg);
      });

      // Transport-level events
      this.ua.on('disconnected', () => {
        this.isRegistered = false;
        this.updateConnectionStatus('disconnected');
      });

      this.ua.on('connected', () => {
        this.updateConnectionStatus('connecting');
      });

      // Incoming call handling
      this.ua.on('newRTCSession', (data: { session: RTCSession }) => {
        const session = data.session;

        if (session.direction === 'incoming') {
          this.handleIncomingCall(session);
        }
      });

      // Start the UA
      this.ua.start();
    } catch (error) {
      useSipStore.getState().setError('Failed to initialize SIP service');
      throw error;
    }
  }

  /**
   * Handle incoming call
   */
  private async handleIncomingCall(session: RTCSession): Promise<void> {
    const callerNumber = session.remote_identity?.uri?.user || 'Unknown';

    // Set current session immediately
    this.currentSession = session;

    // Try to find contact name
    let contactName: string | undefined;
    try {
      const contact = await useExternalContactStore.getState().findByPhoneNumber(callerNumber);
      if (contact) {
        contactName = contact.name;
      }
    } catch {
      // Ignore error, use phone number
    }

    // Notify store about incoming call
    useSipStore.getState().setIncomingCall(callerNumber, contactName);

    // Log the incoming call
    await this.logCallStart(callerNumber, 'INBOUND', contactName);

    // Setup session event listeners
    this.setupIncomingSessionListeners(session);
  }

  /**
   * Make an outgoing call
   */
  async makeCall(phoneNumber: string, contactName?: string): Promise<void> {
    if (!this.ua || !this.isRegistered) {
      useSipStore.getState().setError('SIP service not ready. Please wait.');
      return;
    }

    if (this.currentSession) {
      useSipStore.getState().setError('A call is already in progress.');
      return;
    }

    // Notify connecting state
    useSipStore.getState().startOutgoingCall(phoneNumber, contactName);
    this.updateCallState('CONNECTING');

    // Extract domain from current config URI
    const domain = this.config!.uri.split('@')[1];
    const target = `sip:${phoneNumber}@${domain}`;

    const options = {
      mediaConstraints: {
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      },
      pcConfig: {
        iceServers: [],
      },
    };

    try {
      this.currentSession = this.ua.call(target, options);

      // Log the outgoing call
      await this.logCallStart(phoneNumber, 'OUTBOUND', contactName);

      // Attach audio stream handler immediately after creating session
      if (this.currentSession.connection) {
        // Use ontrack (modern API)
        this.currentSession.connection.ontrack = (event: RTCTrackEvent) => {
          if (event.streams && event.streams[0]) {
            this.setupRemoteAudio(event.streams[0]);
          }
        };

        // Fallback for older browsers using addstream (deprecated)
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (this.currentSession.connection as any).onaddstream = (event: any) => {
          if (event.stream) {
            this.setupRemoteAudio(event.stream);
          }
        };
      }

      this.setupSessionListeners();
    } catch {
      useSipStore.getState().setError('Failed to initiate call.');
      this.updateCallState('FAILED');
    }
  }

  /**
   * End the current call
   */
  endCall(): void {
    if (this.currentSession) {
      this.currentSession.terminate();
    }
  }

  /**
   * Accept incoming call
   */
  acceptIncomingCall(): void {
    const session = this.currentSession;
    if (!session) {
      return;
    }

    const options = {
      mediaConstraints: {
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      },
      pcConfig: {
        iceServers: [],
      },
    };

    try {
      session.answer(options);
      useSipStore.getState().answerCall();

      // Setup audio stream handler
      if (session.connection) {
        // Use ontrack (modern API)
        session.connection.ontrack = (event: RTCTrackEvent) => {
          if (event.streams && event.streams[0]) {
            this.setupRemoteAudio(event.streams[0]);
          }
        };

        // Fallback for older browsers using addstream (deprecated)
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (session.connection as any).onaddstream = (event: any) => {
          if (event.stream) {
            this.setupRemoteAudio(event.stream);
          }
        };
      }
    } catch {
      useSipStore.getState().setError('Failed to accept incoming call');
    }
  }

  /**
   * Decline incoming call
   */
  declineIncomingCall(): void {
    const session = this.currentSession;
    if (!session) {
      return;
    }

    try {
      // For incoming calls not yet answered, send 486 Busy Here
      if (session.direction === 'incoming' && session.status === session.C.STATUS_WAITING_FOR_ANSWER) {
        session.terminate({
          status_code: 486,
          reason_phrase: 'Busy Here'
        });
      } else {
        session.terminate();
      }
      useSipStore.getState().declineCall();
      this.logCallEnd('DECLINED');
    } catch {
      useSipStore.getState().setError('Failed to decline incoming call');
    }
  }

  /**
   * Setup event listeners for incoming session
   */
  private setupIncomingSessionListeners(session: RTCSession): void {
    session.on('accepted', () => {
      this.updateCallState('ANSWERED');
      this.callStartTime = new Date();
      setTimeout(() => {
        this.updateCallState('ACTIVE');
      }, 100);
    });

    session.on('confirmed', () => {
      // Call confirmed
    });

    session.on('ended', () => {
      this.updateCallState('ENDED');
      this.logCallEnd('ENDED');
      this.cleanup();
    });

    session.on('failed', (e: CallFailedDetails) => {
      const cause = e.cause || e.message || 'Unknown error';
      useSipStore.getState().setError(`Call failed: ${cause}`);
      this.updateCallState('FAILED');
      this.logCallEnd('FAILED');
      this.cleanup();
    });
  }

  /**
   * Setup event listeners for the current session
   */
  private setupSessionListeners(): void {
    if (!this.currentSession) return;

    const session = this.currentSession;

    session.on('progress', () => {
      this.updateCallState('RINGING');
    });

    session.on('accepted', () => {
      this.updateCallState('ANSWERED');
      this.callStartTime = new Date();
      setTimeout(() => {
        this.updateCallState('ACTIVE');
      }, 100);
    });

    session.on('confirmed', () => {
      // Call confirmed
    });

    session.on('ended', () => {
      this.updateCallState('ENDED');
      this.logCallEnd('ENDED');
      this.cleanup();
    });

    session.on('failed', (e: CallFailedDetails) => {
      const statusCode = e.status_code;
      const cause = e.cause || e.message || 'Unknown error';

      let state: SipCallState = 'FAILED';
      let errorMessage = 'Call failed';
      let logStatus: 'DECLINED' | 'BUSY' | 'NO_ANSWER' | 'FAILED' = 'FAILED';

      // Map SIP status codes to user-friendly messages
      if (statusCode === 486) {
        state = 'BUSY';
        errorMessage = 'Line is busy';
        logStatus = 'BUSY';
      } else if (statusCode === 603) {
        state = 'DECLINED';
        errorMessage = 'Call was declined';
        logStatus = 'DECLINED';
      } else if (statusCode === 408) {
        state = 'FAILED';
        errorMessage = 'No answer';
        logStatus = 'NO_ANSWER';
      } else if (statusCode === 480) {
        state = 'FAILED';
        errorMessage = 'Temporarily unavailable';
      } else if (cause === 'Canceled') {
        state = 'ENDED';
        errorMessage = 'Call canceled';
      } else {
        errorMessage = `Call failed: ${cause}`;
      }

      useSipStore.getState().setError(errorMessage);
      this.updateCallState(state);
      this.logCallEnd(logStatus);
      this.cleanup();
    });
  }

  /**
   * Log call start to backend
   */
  private async logCallStart(
    phoneNumber: string,
    direction: 'INBOUND' | 'OUTBOUND',
    contactName?: string
  ): Promise<void> {
    try {
      const request: SipCallLogRequest = {
        phoneNumber,
        direction,
        status: direction === 'OUTBOUND' ? 'INITIATING' : 'RINGING',
        contactName,
      };
      const callLog = await sipApi.logCall(request);
      this.currentCallLogId = callLog.id;
    } catch {
      // Ignore logging errors
    }
  }

  /**
   * Log call end to backend
   */
  private async logCallEnd(
    status: 'ENDED' | 'MISSED' | 'DECLINED' | 'FAILED' | 'BUSY' | 'NO_ANSWER'
  ): Promise<void> {
    if (!this.currentCallLogId) return;

    try {
      const endTime = new Date();
      const durationSeconds = this.callStartTime
        ? Math.floor((endTime.getTime() - this.callStartTime.getTime()) / 1000)
        : 0;

      const activeCall = useSipStore.getState().activeCall;

      const request: SipCallLogRequest = {
        phoneNumber: activeCall?.phoneNumber || '',
        direction: activeCall?.direction || 'OUTBOUND',
        status,
        startedAt: this.callStartTime?.toISOString(),
        endedAt: endTime.toISOString(),
        durationSeconds,
        contactName: activeCall?.contactName,
      };

      await sipApi.updateCallLog(this.currentCallLogId, request);

      // Add to local history
      const updatedLog = await sipApi.getCallHistory(0, 1);
      if (updatedLog.content.length > 0) {
        useSipStore.getState().addToSipCallHistory(updatedLog.content[0]);
      }
    } catch {
      // Ignore logging errors
    }
  }

  /**
   * Cleanup after call ends
   */
  private cleanup(): void {
    this.currentSession = null;
    this.currentCallLogId = null;
    this.callStartTime = null;
    useSipStore.getState().endCall();
  }

  /**
   * Update connection status in store
   */
  private updateConnectionStatus(status: SipConnectionStatus): void {
    useSipStore.getState().setConnectionStatus(status);
  }

  /**
   * Update call state in store
   */
  private updateCallState(state: SipCallState): void {
    useSipStore.getState().updateCallState(state);
  }

  /**
   * Setup remote audio stream
   */
  private setupRemoteAudio(stream: MediaStream): void {
    if (!this.remoteAudioElement) {
      this.remoteAudioElement = document.getElementById('sipRemoteAudio') as HTMLAudioElement;
    }

    if (!this.remoteAudioElement) {
      // Create audio element if it doesn't exist
      this.remoteAudioElement = document.createElement('audio');
      this.remoteAudioElement.id = 'sipRemoteAudio';
      this.remoteAudioElement.autoplay = true;
      document.body.appendChild(this.remoteAudioElement);
    }

    // Set the stream
    this.remoteAudioElement.srcObject = stream;
    this.remoteAudioElement.pause();
    this.remoteAudioElement.muted = false;
    this.remoteAudioElement.volume = 1.0;

    // Play the audio
    this.remoteAudioElement.play().catch(() => {
      // Retry after a short delay
      setTimeout(() => {
        this.remoteAudioElement?.play().catch(() => {
          // Ignore retry failure
        });
      }, 500);
    });
  }

  /**
   * Cleanup and disconnect
   */
  disconnect(): void {
    if (this.currentSession) {
      this.currentSession.terminate();
    }
    if (this.ua) {
      this.ua.stop();
      this.ua = null;
    }
    this.isRegistered = false;
    this.currentSession = null;
    this.config = null;
    this.updateConnectionStatus('disconnected');
  }

  /**
   * Check if service is ready
   */
  isReady(): boolean {
    return this.isRegistered;
  }

  /**
   * Check if there's an active call
   */
  hasActiveCall(): boolean {
    return this.currentSession !== null;
  }

  /**
   * Get current config
   */
  getConfig(): SipConfig | null {
    return this.config;
  }
}

// Export singleton instance
export const sipService = new SipService();
