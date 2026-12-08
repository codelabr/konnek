import { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import type {
  Room,
  RemoteParticipant,
  LocalParticipant,
  RemoteTrack,
  ConnectionState,
  LocalAudioTrack,
  LocalVideoTrack,
  RoomOptions,
} from 'livekit-client';
import { loadLiveKit, getLoadedLiveKit, type LiveKitModule } from '../services/livekitLoader';
import type { VideoResolution } from '../types/call';
import { useGroupCallStore } from '../store/groupCallStore';

interface UseLiveKitOptions {
  wsUrl?: string;
  token?: string;
  videoResolution?: VideoResolution;
  autoConnect?: boolean;
}

interface ParticipantState {
  identity: string;
  name: string;
  metadata?: string;
  avatarUrl?: string;
  isSpeaking: boolean;
  audioTrack: RemoteTrack | null;
  videoTrack: RemoteTrack | null;
  screenTrack: RemoteTrack | null;
  isMuted: boolean;
  isCameraOff: boolean;
  isScreenSharing: boolean;
}

// String values of LiveKit's ConnectionState enum, so the hook can hold state before the
// (lazily loaded) livekit-client module is available.
type LiveKitConnectionState = `${ConnectionState}`;

interface UseLiveKitReturn {
  // Connection state
  room: Room | null;
  connectionState: LiveKitConnectionState;
  isConnected: boolean;
  isConnecting: boolean;
  isReconnecting: boolean;
  error: string | null;

  // Connection actions
  connect: (wsUrl: string, token: string) => Promise<void>;
  disconnect: () => Promise<void>;

  // Local participant
  localParticipant: LocalParticipant | null;
  localAudioTrack: LocalAudioTrack | null;
  localVideoTrack: LocalVideoTrack | null;
  localScreenTrack: LocalVideoTrack | null;

  // Remote participants
  remoteParticipants: Map<string, ParticipantState>;

  // Media controls
  enableAudio: () => Promise<void>;
  disableAudio: () => void;
  enableVideo: () => Promise<void>;
  disableVideo: () => void;
  /** Resolves to true when the screen track was published (false: cancelled or failed). */
  startScreenShare: (withAudio?: boolean) => Promise<boolean>;
  stopScreenShare: () => void;
  toggleAudio: () => Promise<void>;
  toggleVideo: () => Promise<void>;

  // Device switching
  switchAudioInput: (deviceId: string) => Promise<void>;
  switchAudioOutput: (deviceId: string) => Promise<void>;
  switchVideoInput: (deviceId: string) => Promise<void>;

  // Data channel
  sendDataMessage: (payload: object, reliable?: boolean) => Promise<void>;

  // State
  isAudioEnabled: boolean;
  isVideoEnabled: boolean;
  isScreenSharing: boolean;
  isStartingScreenShare: boolean;
  isSpeaking: boolean;
}

const getVideoPreset = (lk: LiveKitModule, resolution: VideoResolution): LiveKitModule['VideoPresets']['h720'] => {
  switch (resolution) {
    case 'SD_360P':
      return lk.VideoPresets.h360;
    case 'HD_720P':
      return lk.VideoPresets.h720;
    case 'FHD_1080P':
      return lk.VideoPresets.h1080;
    default:
      return lk.VideoPresets.h720;
  }
};

export function useLiveKit(options: UseLiveKitOptions = {}): UseLiveKitReturn {
  const { videoResolution = 'HD_720P', autoConnect = false } = options;

  // Room state
  const [room, setRoom] = useState<Room | null>(null);
  const [connectionState, setConnectionState] = useState<LiveKitConnectionState>('disconnected');
  const [error, setError] = useState<string | null>(null);

  // Participant states
  const [localParticipant, setLocalParticipant] = useState<LocalParticipant | null>(null);
  const [remoteParticipants, setRemoteParticipants] = useState<Map<string, ParticipantState>>(new Map());

  // Local tracks
  const [localAudioTrack, setLocalAudioTrack] = useState<LocalAudioTrack | null>(null);
  const [localVideoTrack, setLocalVideoTrack] = useState<LocalVideoTrack | null>(null);
  const [localScreenTrack, setLocalScreenTrack] = useState<LocalVideoTrack | null>(null);

  // Media states - derived from actual track existence for accuracy
  // isAudioEnabled and isVideoEnabled are now computed from track state
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [isStartingScreenShare, setIsStartingScreenShare] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);

  // Derive enabled states from actual track existence - this ensures UI always matches reality
  const isAudioEnabled = localAudioTrack !== null;
  const isVideoEnabled = localVideoTrack !== null;

  // Refs for cleanup
  const roomRef = useRef<Room | null>(null);
  const audioLevelIntervalRef = useRef<number | null>(null);
  const audioContainerRef = useRef<HTMLDivElement | null>(null);

  // Create a dedicated container for audio elements (prevents DOM pollution)
  const getAudioContainer = useCallback(() => {
    if (!audioContainerRef.current) {
      const container = document.createElement('div');
      container.id = 'livekit-audio-container';
      container.style.display = 'none';
      document.body.appendChild(container);
      audioContainerRef.current = container;
    }
    return audioContainerRef.current;
  }, []);

  // Audio level threshold for speaking detection (0-1, lower = more sensitive)
  const SPEAKING_THRESHOLD = 0.01;

  // Start monitoring audio levels for more sensitive speaking detection
  const startAudioLevelMonitoring = useCallback((room: Room) => {
    // Clear any existing interval
    if (audioLevelIntervalRef.current) {
      clearInterval(audioLevelIntervalRef.current);
    }

    // Poll audio levels every 100ms for responsive detection (balanced performance)
    audioLevelIntervalRef.current = window.setInterval(() => {
      const lk = getLoadedLiveKit();
      if (!room || !lk || room.state !== lk.ConnectionState.Connected) return;

      // Check local participant audio level (skip if muted)
      const localAudioLevel = room.localParticipant?.audioLevel ?? 0;
      const isLocalMicOn = room.localParticipant?.isMicrophoneEnabled !== false;
      const isLocalSpeaking = isLocalMicOn && localAudioLevel > SPEAKING_THRESHOLD;
      setIsSpeaking(isLocalSpeaking);

      // Check remote participants audio levels
      setRemoteParticipants((prev) => {
        let hasChanges = false;
        const newMap = new Map(prev);

        room.remoteParticipants.forEach((participant) => {
          const audioLevel = participant.audioLevel ?? 0;
          // A muted participant should never show as speaking — LiveKit may
          // still report residual audio levels even when the mic is off.
          const isMicOn = participant.isMicrophoneEnabled !== false;
          const isParticipantSpeaking = isMicOn && audioLevel > SPEAKING_THRESHOLD;
          const currentState = newMap.get(participant.identity);

          if (currentState && currentState.isSpeaking !== isParticipantSpeaking) {
            hasChanges = true;
            newMap.set(participant.identity, {
              ...currentState,
              isSpeaking: isParticipantSpeaking,
            });
          }
        });

        return hasChanges ? newMap : prev;
      });
    }, 100);
  }, [SPEAKING_THRESHOLD]);

  // Stop audio level monitoring
  const stopAudioLevelMonitoring = useCallback(() => {
    if (audioLevelIntervalRef.current) {
      clearInterval(audioLevelIntervalRef.current);
      audioLevelIntervalRef.current = null;
    }
  }, []);

  // Create room options
  const getRoomOptions = useCallback((lk: LiveKitModule): RoomOptions => {
    const videoPreset = getVideoPreset(lk, videoResolution);
    return {
      adaptiveStream: true,
      dynacast: true,
      videoCaptureDefaults: {
        resolution: videoPreset.resolution,
      },
      publishDefaults: {
        videoSimulcastLayers: [lk.VideoPresets.h180, lk.VideoPresets.h360],
        videoCodec: 'vp8',
      },
    };
  }, [videoResolution]);

  // Update remote participant state
  const updateRemoteParticipant = useCallback((participant: RemoteParticipant) => {
    const lk = getLoadedLiveKit();
    // Participants only exist once a room is connected, which requires the module
    if (!lk) return;
    const { Track } = lk;
    setRemoteParticipants((prev) => {
      const newMap = new Map(prev);
      const audioTrack = participant.getTrackPublication(Track.Source.Microphone)?.track as RemoteTrack | null;
      const videoTrack = participant.getTrackPublication(Track.Source.Camera)?.track as RemoteTrack | null;
      const screenTrack = participant.getTrackPublication(Track.Source.ScreenShare)?.track as RemoteTrack | null;

      // Parse metadata to extract avatar URL
      let avatarUrl: string | undefined;
      if (participant.metadata) {
        try {
          const meta = JSON.parse(participant.metadata);
          avatarUrl = meta.avatarUrl || undefined;
        } catch {
          // Ignore parse errors
        }
      }

      newMap.set(participant.identity, {
        identity: participant.identity,
        name: participant.name || participant.identity,
        metadata: participant.metadata,
        avatarUrl,
        isSpeaking: participant.isSpeaking,
        audioTrack,
        videoTrack,
        screenTrack,
        isMuted: participant.isMicrophoneEnabled === false,
        isCameraOff: participant.isCameraEnabled === false,
        isScreenSharing: participant.isScreenShareEnabled,
      });
      return newMap;
    });
  }, []);

  // Remove remote participant
  const removeRemoteParticipant = useCallback((participant: RemoteParticipant) => {
    setRemoteParticipants((prev) => {
      const newMap = new Map(prev);
      newMap.delete(participant.identity);
      return newMap;
    });
  }, []);

  // Connect to room
  const connect = useCallback(async (wsUrl: string, token: string) => {
    setError(null);
    setConnectionState('connecting');

    try {
      const lk = await loadLiveKit();
      const { Room, RoomEvent, RemoteParticipant, Track, ConnectionState } = lk;
      const newRoom = new Room(getRoomOptions(lk));
      roomRef.current = newRoom;
      setRoom(newRoom);

      // Set up event handlers
      newRoom.on(RoomEvent.ConnectionStateChanged, (state) => {
        setConnectionState(state);
        if (state === ConnectionState.Disconnected) {
          setLocalParticipant(null);
          setRemoteParticipants(new Map());
        }
      });

      newRoom.on(RoomEvent.ParticipantConnected, (participant) => {
        updateRemoteParticipant(participant);
      });

      newRoom.on(RoomEvent.ParticipantDisconnected, (participant) => {
        removeRemoteParticipant(participant);
      });

      newRoom.on(RoomEvent.TrackSubscribed, (track, publication, participant) => {
        updateRemoteParticipant(participant);

        // Automatically attach remote audio tracks to audio elements for playback
        if (track.kind === Track.Kind.Audio) {
          const audioElement = track.attach();
          audioElement.id = `audio-${participant.identity}-${publication.trackSid}`;
          getAudioContainer().appendChild(audioElement);
        }
      });

      newRoom.on(RoomEvent.TrackUnsubscribed, (track, publication, participant) => {
        updateRemoteParticipant(participant);

        // Clean up audio element when track is unsubscribed
        if (track.kind === Track.Kind.Audio) {
          const audioElement = document.getElementById(`audio-${participant.identity}-${publication.trackSid}`);
          if (audioElement) {
            track.detach(audioElement as HTMLMediaElement);
            audioElement.remove();
          }
        }
      });

      // Handle remote participant publishing a track (e.g., starting screen share)
      newRoom.on(RoomEvent.TrackPublished, (_publication, participant) => {
        if (participant instanceof RemoteParticipant) {
          updateRemoteParticipant(participant);
        }
      });

      // Handle remote participant unpublishing a track (e.g., stopping screen share)
      newRoom.on(RoomEvent.TrackUnpublished, (_publication, participant) => {
        if (participant instanceof RemoteParticipant) {
          updateRemoteParticipant(participant);
        }
      });

      newRoom.on(RoomEvent.TrackMuted, (_publication, participant) => {
        if (participant instanceof RemoteParticipant) {
          updateRemoteParticipant(participant);
        }
      });

      newRoom.on(RoomEvent.TrackUnmuted, (_publication, participant) => {
        if (participant instanceof RemoteParticipant) {
          updateRemoteParticipant(participant);
        }
      });

      // Data channel: reactions, hand raise (peer-to-peer, no backend)
      newRoom.on(RoomEvent.DataReceived, (payload: Uint8Array, participant?: RemoteParticipant) => {
        if (!participant) return; // ignore server-sent
        try {
          const text = new TextDecoder().decode(payload);
          const data = JSON.parse(text);
          useGroupCallStore.getState().handleDataMessage?.(data, participant.identity);
        } catch (err) {
          console.warn('[useLiveKit] Failed to parse data message:', err);
        }
      });

      // Note: We use custom audio level monitoring instead of ActiveSpeakersChanged
      // for more sensitive speaking detection (see startAudioLevelMonitoring)

      newRoom.on(RoomEvent.LocalTrackPublished, (publication) => {
        const track = publication.track;
        if (track?.kind === Track.Kind.Audio) {
          setLocalAudioTrack(track as LocalAudioTrack);
          // isAudioEnabled is derived from localAudioTrack
        } else if (track?.kind === Track.Kind.Video) {
          if (publication.source === Track.Source.ScreenShare) {
            setLocalScreenTrack(track as LocalVideoTrack);
            setIsScreenSharing(true);
          } else {
            setLocalVideoTrack(track as LocalVideoTrack);
            // isVideoEnabled is derived from localVideoTrack
          }
        }
      });

      newRoom.on(RoomEvent.LocalTrackUnpublished, (publication) => {
        if (publication.source === Track.Source.Microphone) {
          setLocalAudioTrack(null);
          // isAudioEnabled is derived from localAudioTrack
        } else if (publication.source === Track.Source.Camera) {
          setLocalVideoTrack(null);
          // isVideoEnabled is derived from localVideoTrack
        } else if (publication.source === Track.Source.ScreenShare) {
          setLocalScreenTrack(null);
          setIsScreenSharing(false);
        }
      });

      // Connect to room
      await newRoom.connect(wsUrl, token);

      setLocalParticipant(newRoom.localParticipant);
      setConnectionState(ConnectionState.Connected);

      // Start sensitive audio level monitoring for speaking detection
      startAudioLevelMonitoring(newRoom);

      // Update existing remote participants
      newRoom.remoteParticipants.forEach((participant) => {
        updateRemoteParticipant(participant);
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to connect to call';
      setError(message);
      setConnectionState('disconnected');
      throw err;
    }
  }, [getRoomOptions, updateRemoteParticipant, removeRemoteParticipant, startAudioLevelMonitoring]);

  // Disconnect from room
  const disconnect = useCallback(async () => {
    // Stop audio level monitoring
    stopAudioLevelMonitoring();

    if (roomRef.current) {
      // Clean up all remote audio elements before disconnecting
      const audioElements = document.querySelectorAll('[id^="audio-"]');
      audioElements.forEach((el) => el.remove());

      await roomRef.current.disconnect();
      roomRef.current = null;
      setRoom(null);
      setLocalParticipant(null);
      setRemoteParticipants(new Map());
      setLocalAudioTrack(null);
      setLocalVideoTrack(null);
      setLocalScreenTrack(null);
      // isAudioEnabled and isVideoEnabled are derived from track state
      setIsScreenSharing(false);
      setIsSpeaking(false);
      setConnectionState('disconnected');
    }
  }, [stopAudioLevelMonitoring]);

  // Enable audio
  const enableAudio = useCallback(async () => {
    if (!roomRef.current) return;

    try {
      const lk = await loadLiveKit();
      const track = await lk.createLocalAudioTrack();
      // Check again after async operation in case room was disconnected
      if (!roomRef.current) {
        track.stop();
        return;
      }
      await roomRef.current.localParticipant.publishTrack(track);
    } catch {
      setError('Failed to enable microphone');
    }
  }, []);

  // Disable audio
  const disableAudio = useCallback(() => {
    if (!roomRef.current || !localAudioTrack) return;

    roomRef.current.localParticipant.unpublishTrack(localAudioTrack);
    localAudioTrack.stop();
  }, [localAudioTrack]);

  // Enable video
  const enableVideo = useCallback(async () => {
    if (!roomRef.current) return;

    try {
      const lk = await loadLiveKit();
      const videoPreset = getVideoPreset(lk, videoResolution);
      const track = await lk.createLocalVideoTrack({
        resolution: videoPreset.resolution,
      });
      // Check again after async operation in case room was disconnected
      if (!roomRef.current) {
        track.stop();
        return;
      }
      await roomRef.current.localParticipant.publishTrack(track);
    } catch {
      setError('Failed to enable camera');
    }
  }, [videoResolution]);

  // Disable video
  const disableVideo = useCallback(() => {
    if (!roomRef.current || !localVideoTrack) return;

    roomRef.current.localParticipant.unpublishTrack(localVideoTrack);
    localVideoTrack.stop();
  }, [localVideoTrack]);

  // Start screen share
  const startScreenShare = useCallback(async (withAudio: boolean = false): Promise<boolean> => {
    if (!roomRef.current) return false;

    setIsStartingScreenShare(true);
    try {
      const lk = await loadLiveKit();
      const tracks = await lk.createLocalScreenTracks({
        audio: withAudio,
      });

      // Check again after async operation in case room was disconnected
      if (!roomRef.current) {
        tracks.forEach(track => track.stop());
        setIsStartingScreenShare(false);
        return false;
      }

      for (const track of tracks) {
        await roomRef.current.localParticipant.publishTrack(track);
      }
      return true;
    } catch (err) {
      // User cancelled screen share selection
      if (err instanceof Error && err.name === 'NotAllowedError') {
        setIsStartingScreenShare(false);
        return false;
      }
      setError('Failed to start screen sharing');
      return false;
    } finally {
      setIsStartingScreenShare(false);
    }
  }, []);

  // Stop screen share
  const stopScreenShare = useCallback(() => {
    if (!roomRef.current || !localScreenTrack) return;

    roomRef.current.localParticipant.unpublishTrack(localScreenTrack);
    localScreenTrack.stop();
  }, [localScreenTrack]);

  // Send a JSON payload over the LiveKit data channel (reactions, hand raise)
  const sendDataMessage = useCallback(async (payload: object, reliable: boolean = false) => {
    if (!roomRef.current) return;
    try {
      const json = JSON.stringify(payload);
      const bytes = new TextEncoder().encode(json);
      await roomRef.current.localParticipant.publishData(bytes, { reliable });
    } catch (err) {
      console.warn('[useLiveKit] sendDataMessage failed:', err);
    }
  }, []);

  // Toggle audio
  const toggleAudio = useCallback(async () => {
    if (isAudioEnabled) {
      disableAudio();
    } else {
      await enableAudio();
    }
  }, [isAudioEnabled, enableAudio, disableAudio]);

  // Toggle video
  const toggleVideo = useCallback(async () => {
    if (isVideoEnabled) {
      disableVideo();
    } else {
      await enableVideo();
    }
  }, [isVideoEnabled, enableVideo, disableVideo]);

  // Switch audio input device
  const switchAudioInput = useCallback(async (deviceId: string) => {
    if (!roomRef.current) return;

    try {
      await roomRef.current.switchActiveDevice('audioinput', deviceId);
    } catch {
      setError('Failed to switch microphone');
    }
  }, []);

  // Switch audio output device
  const switchAudioOutput = useCallback(async (deviceId: string) => {
    if (!roomRef.current) return;

    try {
      await roomRef.current.switchActiveDevice('audiooutput', deviceId);
    } catch {
      setError('Failed to switch speaker');
    }
  }, []);

  // Switch video input device
  const switchVideoInput = useCallback(async (deviceId: string) => {
    if (!roomRef.current) return;

    try {
      await roomRef.current.switchActiveDevice('videoinput', deviceId);
    } catch {
      setError('Failed to switch camera');
    }
  }, []);

  // Auto-connect if token and wsUrl provided
  useEffect(() => {
    if (autoConnect && options.wsUrl && options.token) {
      connect(options.wsUrl, options.token);
    }

    return () => {
      if (roomRef.current) {
        roomRef.current.disconnect();
      }
    };
  }, [autoConnect, options.wsUrl, options.token, connect]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      // Stop audio level monitoring
      if (audioLevelIntervalRef.current) {
        clearInterval(audioLevelIntervalRef.current);
      }

      // Clean up all remote audio elements
      const audioElements = document.querySelectorAll('[id^="audio-"]');
      audioElements.forEach((el) => el.remove());

      if (roomRef.current) {
        roomRef.current.disconnect();
      }
    };
  }, []);

  // Memoize the return object to prevent unnecessary re-renders and effect re-runs
  return useMemo(() => ({
    room,
    connectionState,
    isConnected: connectionState === 'connected',
    isConnecting: connectionState === 'connecting',
    isReconnecting: connectionState === 'reconnecting',
    error,
    connect,
    disconnect,
    localParticipant,
    localAudioTrack,
    localVideoTrack,
    localScreenTrack,
    remoteParticipants,
    enableAudio,
    disableAudio,
    enableVideo,
    disableVideo,
    startScreenShare,
    stopScreenShare,
    toggleAudio,
    toggleVideo,
    switchAudioInput,
    switchAudioOutput,
    switchVideoInput,
    isAudioEnabled,
    isVideoEnabled,
    isScreenSharing,
    isStartingScreenShare,
    isSpeaking,
    sendDataMessage,
  }), [
    room,
    connectionState,
    error,
    connect,
    disconnect,
    localParticipant,
    localAudioTrack,
    localVideoTrack,
    localScreenTrack,
    remoteParticipants,
    enableAudio,
    disableAudio,
    enableVideo,
    disableVideo,
    startScreenShare,
    stopScreenShare,
    toggleAudio,
    toggleVideo,
    switchAudioInput,
    switchAudioOutput,
    switchVideoInput,
    isAudioEnabled,
    isVideoEnabled,
    isScreenSharing,
    isStartingScreenShare,
    isSpeaking,
    sendDataMessage,
  ]);
}
