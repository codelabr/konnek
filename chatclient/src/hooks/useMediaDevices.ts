import { useState, useEffect, useCallback, useRef } from 'react';

export interface MediaDeviceInfo {
  deviceId: string;
  label: string;
  kind: 'audioinput' | 'audiooutput' | 'videoinput';
}

interface UseMediaDevicesReturn {
  // Device lists
  audioInputDevices: MediaDeviceInfo[];
  audioOutputDevices: MediaDeviceInfo[];
  videoInputDevices: MediaDeviceInfo[];

  // Selected devices
  selectedAudioInput: string | null;
  selectedAudioOutput: string | null;
  selectedVideoInput: string | null;

  // Selection functions
  setSelectedAudioInput: (deviceId: string) => void;
  setSelectedAudioOutput: (deviceId: string) => void;
  setSelectedVideoInput: (deviceId: string) => void;

  // Audio level monitoring
  audioInputLevel: number;
  startAudioInputMonitoring: (deviceId?: string) => Promise<void>;
  stopAudioInputMonitoring: () => void;

  // Speaker test
  testSpeaker: (deviceId?: string) => Promise<void>;
  isTestingAudio: boolean;

  // Speaker volume
  speakerVolume: number;
  setSpeakerVolume: (volume: number) => void;

  // Output mute
  isOutputMuted: boolean;
  setOutputMuted: (muted: boolean) => void;

  // Refresh devices
  refreshDevices: () => Promise<void>;

  // Loading state
  isLoading: boolean;
}

export function useMediaDevices(): UseMediaDevicesReturn {
  // Device lists
  const [audioInputDevices, setAudioInputDevices] = useState<MediaDeviceInfo[]>([]);
  const [audioOutputDevices, setAudioOutputDevices] = useState<MediaDeviceInfo[]>([]);
  const [videoInputDevices, setVideoInputDevices] = useState<MediaDeviceInfo[]>([]);

  // Selected devices
  const [selectedAudioInput, setSelectedAudioInput] = useState<string | null>(null);
  const [selectedAudioOutput, setSelectedAudioOutput] = useState<string | null>(null);
  const [selectedVideoInput, setSelectedVideoInput] = useState<string | null>(null);

  // Audio monitoring
  const [audioInputLevel, setAudioInputLevel] = useState(0);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const monitoringStreamRef = useRef<MediaStream | null>(null);
  const animationFrameRef = useRef<number | null>(null);

  // Speaker test
  const [isTestingAudio, setIsTestingAudio] = useState(false);

  // Speaker volume and mute
  const [speakerVolume, setSpeakerVolume] = useState(100);
  const [isOutputMuted, setOutputMuted] = useState(false);

  // Loading state
  const [isLoading, setIsLoading] = useState(true);

  // Enumerate devices
  const refreshDevices = useCallback(async () => {
    try {
      setIsLoading(true);
      const devices = await navigator.mediaDevices.enumerateDevices();

      const audioInputs: MediaDeviceInfo[] = [];
      const audioOutputs: MediaDeviceInfo[] = [];
      const videoInputs: MediaDeviceInfo[] = [];

      devices.forEach((device) => {
        const info: MediaDeviceInfo = {
          deviceId: device.deviceId,
          label: device.label || `${device.kind} (${device.deviceId.slice(0, 8)}...)`,
          kind: device.kind as MediaDeviceInfo['kind'],
        };

        switch (device.kind) {
          case 'audioinput':
            audioInputs.push(info);
            break;
          case 'audiooutput':
            audioOutputs.push(info);
            break;
          case 'videoinput':
            videoInputs.push(info);
            break;
        }
      });

      setAudioInputDevices(audioInputs);
      setAudioOutputDevices(audioOutputs);
      setVideoInputDevices(videoInputs);

      // Set default selections if not already set
      if (!selectedAudioInput && audioInputs.length > 0) {
        setSelectedAudioInput(audioInputs[0].deviceId);
      }
      if (!selectedAudioOutput && audioOutputs.length > 0) {
        setSelectedAudioOutput(audioOutputs[0].deviceId);
      }
      if (!selectedVideoInput && videoInputs.length > 0) {
        setSelectedVideoInput(videoInputs[0].deviceId);
      }
    } catch (error) {
      console.error('Failed to enumerate devices:', error);
    } finally {
      setIsLoading(false);
    }
  }, [selectedAudioInput, selectedAudioOutput, selectedVideoInput]);

  // Start audio input level monitoring
  const startAudioInputMonitoring = useCallback(async (deviceId?: string) => {
    try {
      // Stop any existing monitoring
      if (monitoringStreamRef.current) {
        monitoringStreamRef.current.getTracks().forEach((track) => track.stop());
      }
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }

      // Get audio stream from specified device
      const constraints: MediaStreamConstraints = {
        audio: deviceId ? { deviceId: { exact: deviceId } } : true,
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      monitoringStreamRef.current = stream;

      // Create audio context and analyser
      if (!audioContextRef.current) {
        audioContextRef.current = new AudioContext();
      }

      const audioContext = audioContextRef.current;
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 256;
      analyserRef.current = analyser;

      const source = audioContext.createMediaStreamSource(stream);
      source.connect(analyser);

      // Monitor audio levels
      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      const updateLevel = () => {
        if (!analyserRef.current) return;

        analyserRef.current.getByteFrequencyData(dataArray);
        const average = dataArray.reduce((a, b) => a + b, 0) / dataArray.length;
        const normalizedLevel = Math.min(average / 128, 1); // Normalize to 0-1
        setAudioInputLevel(normalizedLevel);

        animationFrameRef.current = requestAnimationFrame(updateLevel);
      };

      updateLevel();
    } catch (error) {
      console.error('Failed to start audio monitoring:', error);
    }
  }, []);

  // Stop audio input monitoring
  const stopAudioInputMonitoring = useCallback(() => {
    if (monitoringStreamRef.current) {
      monitoringStreamRef.current.getTracks().forEach((track) => track.stop());
      monitoringStreamRef.current = null;
    }
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    setAudioInputLevel(0);
  }, []);

  // Test speaker by playing a test tone
  const testSpeaker = useCallback(async (deviceId?: string) => {
    if (isTestingAudio) return;

    try {
      setIsTestingAudio(true);

      // Create audio context to generate tone
      const audioContext = new AudioContext();
      const oscillator = audioContext.createOscillator();
      const gainNode = audioContext.createGain();

      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(440, audioContext.currentTime); // A4 note

      // Apply volume
      const volume = isOutputMuted ? 0 : speakerVolume / 100;
      gainNode.gain.setValueAtTime(volume * 0.3, audioContext.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 0.5);

      // Create a MediaStreamDestination to capture the audio
      const destination = audioContext.createMediaStreamDestination();
      oscillator.connect(gainNode);
      gainNode.connect(destination);

      // Create an audio element to play through the selected device
      const audio = new Audio();
      audio.srcObject = destination.stream;

      // Set output device if supported and deviceId provided
      const targetDeviceId = deviceId || selectedAudioOutput;
      if (targetDeviceId && 'setSinkId' in audio) {
        try {
          await (audio as HTMLAudioElement & { setSinkId: (id: string) => Promise<void> }).setSinkId(targetDeviceId);
        } catch (e) {
          console.warn('Failed to set audio output device:', e);
        }
      }

      // Start playback
      oscillator.start();
      oscillator.stop(audioContext.currentTime + 0.5);
      await audio.play();

      // Clean up after tone finishes
      setTimeout(() => {
        audio.pause();
        audio.srcObject = null;
        audioContext.close();
        setIsTestingAudio(false);
      }, 600);
    } catch (error) {
      console.error('Failed to test speaker:', error);
      setIsTestingAudio(false);
    }
  }, [isTestingAudio, isOutputMuted, speakerVolume, selectedAudioOutput]);

  // Listen for device changes
  useEffect(() => {
    refreshDevices();

    const handleDeviceChange = () => {
      refreshDevices();
    };

    navigator.mediaDevices.addEventListener('devicechange', handleDeviceChange);

    return () => {
      navigator.mediaDevices.removeEventListener('devicechange', handleDeviceChange);
      stopAudioInputMonitoring();
      if (audioContextRef.current) {
        audioContextRef.current.close();
      }
    };
  }, [refreshDevices, stopAudioInputMonitoring]);

  return {
    // Device lists
    audioInputDevices,
    audioOutputDevices,
    videoInputDevices,

    // Selected devices
    selectedAudioInput,
    selectedAudioOutput,
    selectedVideoInput,

    // Selection functions
    setSelectedAudioInput,
    setSelectedAudioOutput,
    setSelectedVideoInput,

    // Audio level monitoring
    audioInputLevel,
    startAudioInputMonitoring,
    stopAudioInputMonitoring,

    // Speaker test
    testSpeaker,
    isTestingAudio,

    // Speaker volume
    speakerVolume,
    setSpeakerVolume,

    // Output mute
    isOutputMuted,
    setOutputMuted,

    // Refresh devices
    refreshDevices,

    // Loading state
    isLoading,
  };
}
