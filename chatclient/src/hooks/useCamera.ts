import { useState, useRef, useCallback, useEffect } from 'react';

export type CameraFacing = 'user' | 'environment';
export type FlashMode = 'off' | 'auto' | 'on';
export type CameraPermissionState = 'prompt' | 'granted' | 'denied' | 'unavailable';

interface UseCameraOptions {
  initialFacing?: CameraFacing;
  initialFlashMode?: FlashMode;
}

interface UseCameraReturn {
  // Stream and refs
  stream: MediaStream | null;
  videoRefCallback: (element: HTMLVideoElement | null) => void;

  // Permission state
  permissionState: CameraPermissionState;
  requestPermission: () => Promise<boolean>;

  // Camera controls
  facing: CameraFacing;
  switchCamera: () => Promise<void>;
  availableCameras: MediaDeviceInfo[];
  selectCamera: (deviceId: string) => Promise<void>;

  // Flash control (mobile only)
  flashMode: FlashMode;
  setFlashMode: (mode: FlashMode) => void;
  flashSupported: boolean;

  // Capture
  capturePhoto: (mirror: boolean) => Promise<Blob | null>;

  // State
  isLoading: boolean;
  error: string | null;

  // Cleanup
  stopCamera: () => void;
}

export function useCamera(options: UseCameraOptions = {}): UseCameraReturn {
  const { initialFacing = 'user', initialFlashMode = 'off' } = options;

  const [stream, setStream] = useState<MediaStream | null>(null);
  const [permissionState, setPermissionState] = useState<CameraPermissionState>('prompt');
  const [facing, setFacing] = useState<CameraFacing>(initialFacing);
  const [flashMode, setFlashMode] = useState<FlashMode>(initialFlashMode);
  const [flashSupported, setFlashSupported] = useState(false);
  const [availableCameras, setAvailableCameras] = useState<MediaDeviceInfo[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [_selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);

  const videoElementRef = useRef<HTMLVideoElement | null>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const isRequestingRef = useRef(false);

  // Keep streamRef in sync with stream state
  useEffect(() => {
    streamRef.current = stream;
  });

  // Callback ref that assigns srcObject whenever video element mounts
  const videoRefCallback = useCallback((element: HTMLVideoElement | null) => {
    videoElementRef.current = element;
    if (element && streamRef.current) {
      element.srcObject = streamRef.current;
    }
  }, []);

  // Get list of available cameras
  const enumerateCameras = useCallback(async () => {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const cameras = devices.filter(device => device.kind === 'videoinput');
      setAvailableCameras(cameras);
      return cameras;
    } catch (err) {
      console.error('Failed to enumerate cameras:', err);
      return [];
    }
  }, []);

  // Check if flash/torch is supported
  const checkFlashSupport = useCallback((track: MediaStreamTrack) => {
    try {
      const capabilities = track.getCapabilities?.();
      const supported = (capabilities as { torch?: boolean })?.torch === true;
      setFlashSupported(supported);
      return supported;
    } catch {
      setFlashSupported(false);
      return false;
    }
  }, []);

  // Apply flash mode to track
  const applyFlashMode = useCallback(async (track: MediaStreamTrack, mode: FlashMode) => {
    if (!flashSupported || mode === 'auto') return;

    try {
      await track.applyConstraints({
        advanced: [{ torch: mode === 'on' } as MediaTrackConstraintSet]
      });
    } catch (err) {
      console.error('Failed to apply flash mode:', err);
    }
  }, [flashSupported]);

  // Start camera stream
  const startCamera = useCallback(async (deviceId?: string, facingMode?: CameraFacing) => {
    // Prevent concurrent requests
    if (isRequestingRef.current) {
      return false;
    }
    isRequestingRef.current = true;

    setIsLoading(true);
    setError(null);

    // Stop existing stream using ref to get current value
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      setStream(null);
    }

    try {
      const constraints: MediaStreamConstraints = {
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          ...(deviceId
            ? { deviceId: { exact: deviceId } }
            : { facingMode: facingMode || facing }
          ),
        },
        audio: false,
      };

      const mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
      const videoTrack = mediaStream.getVideoTracks()[0];

      trackRef.current = videoTrack;
      setStream(mediaStream);
      setPermissionState('granted');

      // Check flash support
      checkFlashSupport(videoTrack);

      // Apply current flash mode
      if (flashMode !== 'off' && flashMode !== 'auto') {
        await applyFlashMode(videoTrack, flashMode);
      }

      // Connect to video element
      if (videoElementRef.current) {
        videoElementRef.current.srcObject = mediaStream;
      }

      // Enumerate cameras after permission granted
      await enumerateCameras();

      setIsLoading(false);
      isRequestingRef.current = false;
      return true;
    } catch (err: unknown) {
      setIsLoading(false);
      isRequestingRef.current = false;
      const error = err as Error;

      if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
        setPermissionState('denied');
        setError('PERMISSION_DENIED');
      } else if (error.name === 'NotFoundError' || error.name === 'DevicesNotFoundError') {
        setPermissionState('unavailable');
        setError('NOT_FOUND');
      } else if (error.name === 'NotReadableError' || error.name === 'TrackStartError') {
        setError('IN_USE');
      } else {
        setError('UNKNOWN');
      }

      console.error('Camera error:', err);
      return false;
    }
  }, [facing, flashMode, checkFlashSupport, applyFlashMode, enumerateCameras]);

  // Request permission and start camera
  const requestPermission = useCallback(async () => {
    return await startCamera();
  }, [startCamera]);

  // Switch between front/back camera
  const switchCamera = useCallback(async () => {
    const newFacing = facing === 'user' ? 'environment' : 'user';
    setFacing(newFacing);
    await startCamera(undefined, newFacing);
  }, [facing, startCamera]);

  // Select specific camera by device ID
  const selectCamera = useCallback(async (deviceId: string) => {
    setSelectedDeviceId(deviceId);
    await startCamera(deviceId);
  }, [startCamera]);

  // Handle flash mode change
  const handleSetFlashMode = useCallback((mode: FlashMode) => {
    setFlashMode(mode);
    if (trackRef.current) {
      applyFlashMode(trackRef.current, mode);
    }
  }, [applyFlashMode]);

  // Capture photo from video stream
  const capturePhoto = useCallback(async (mirror: boolean): Promise<Blob | null> => {
    if (!videoElementRef.current || !stream) return null;

    const video = videoElementRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // Mirror image if requested
    if (mirror) {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }

    ctx.drawImage(video, 0, 0);

    return new Promise((resolve) => {
      canvas.toBlob((blob) => {
        resolve(blob);
      }, 'image/jpeg', 0.9);
    });
  }, [stream]);

  // Stop camera and cleanup
  const stopCamera = useCallback(() => {
    // Use ref to get current stream value
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
    }
    setStream(null);
    trackRef.current = null;
    isRequestingRef.current = false;
    if (videoElementRef.current) {
      videoElementRef.current.srcObject = null;
    }
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }
    };
  }, []);

  return {
    stream,
    videoRefCallback,
    permissionState,
    requestPermission,
    facing,
    switchCamera,
    availableCameras,
    selectCamera,
    flashMode,
    setFlashMode: handleSetFlashMode,
    flashSupported,
    capturePhoto,
    isLoading,
    error,
    stopCamera,
  };
}
