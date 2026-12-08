import { useState, useCallback, useEffect } from 'react';

export type PermissionStatus = 'granted' | 'denied' | 'prompt' | 'unavailable';

interface MediaPermissions {
  audio: PermissionStatus;
  video: PermissionStatus;
}

interface UseCallPermissionsReturn {
  permissions: MediaPermissions;
  isLoading: boolean;
  error: string | null;

  // Permission checks
  checkPermissions: () => Promise<MediaPermissions>;
  requestAudioPermission: () => Promise<boolean>;
  requestVideoPermission: () => Promise<boolean>;
  requestAllPermissions: () => Promise<{ audio: boolean; video: boolean }>;

  // Device checks
  hasAudioDevice: boolean;
  hasVideoDevice: boolean;
  checkDevices: () => Promise<{ audio: boolean; video: boolean }>;

  // Helper states
  canMakeAudioCall: boolean;
  canMakeVideoCall: boolean;
}

export function useCallPermissions(): UseCallPermissionsReturn {
  const [permissions, setPermissions] = useState<MediaPermissions>({
    audio: 'prompt',
    video: 'prompt',
  });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hasAudioDevice, setHasAudioDevice] = useState(false);
  const [hasVideoDevice, setHasVideoDevice] = useState(false);

  // Check if mediaDevices API is available
  const isMediaDevicesAvailable = typeof navigator !== 'undefined' && !!navigator.mediaDevices;

  // Check permission status using Permissions API
  const checkPermissionStatus = useCallback(async (name: 'microphone' | 'camera'): Promise<PermissionStatus> => {
    if (!isMediaDevicesAvailable) {
      return 'unavailable';
    }

    try {
      // Try Permissions API first (not all browsers support it)
      if (navigator.permissions) {
        const result = await navigator.permissions.query({ name: name as PermissionName });
        return result.state as PermissionStatus;
      }
    } catch {
      // Permissions API not supported or permission not queryable
    }

    // Fall back to 'prompt' as we can't determine the status
    return 'prompt';
  }, [isMediaDevicesAvailable]);

  // Check both permissions
  const checkPermissions = useCallback(async (): Promise<MediaPermissions> => {
    setIsLoading(true);
    setError(null);

    try {
      const [audioStatus, videoStatus] = await Promise.all([
        checkPermissionStatus('microphone'),
        checkPermissionStatus('camera'),
      ]);

      const newPermissions = {
        audio: audioStatus,
        video: videoStatus,
      };

      setPermissions(newPermissions);
      return newPermissions;
    } catch (err) {
      console.error('Failed to check permissions:', err);
      setError('Failed to check media permissions');
      // Return default permissions on error
      return { audio: 'prompt', video: 'prompt' };
    } finally {
      setIsLoading(false);
    }
  }, [checkPermissionStatus]);

  // Check available devices
  const checkDevices = useCallback(async (): Promise<{ audio: boolean; video: boolean }> => {
    if (!isMediaDevicesAvailable) {
      return { audio: false, video: false };
    }

    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const audioDevices = devices.filter((d) => d.kind === 'audioinput');
      const videoDevices = devices.filter((d) => d.kind === 'videoinput');

      const hasAudio = audioDevices.length > 0;
      const hasVideo = videoDevices.length > 0;

      setHasAudioDevice(hasAudio);
      setHasVideoDevice(hasVideo);

      return { audio: hasAudio, video: hasVideo };
    } catch (err) {
      console.error('Failed to enumerate devices:', err);
      return { audio: false, video: false };
    }
  }, [isMediaDevicesAvailable]);

  // Request audio permission
  const requestAudioPermission = useCallback(async (): Promise<boolean> => {
    if (!isMediaDevicesAvailable) {
      setError('Media devices are not available in this browser');
      return false;
    }

    setError(null);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // Stop all tracks immediately - we just needed permission
      stream.getTracks().forEach((track) => track.stop());

      setPermissions((prev) => ({ ...prev, audio: 'granted' }));
      return true;
    } catch (err) {
      console.error('Audio permission denied:', err);
      const errorMessage = err instanceof Error ? err.message : 'Unknown error';

      if (errorMessage.includes('NotAllowedError') || errorMessage.includes('Permission denied')) {
        setPermissions((prev) => ({ ...prev, audio: 'denied' }));
        setError('Microphone access was denied. Please enable it in your browser settings.');
      } else if (errorMessage.includes('NotFoundError')) {
        setError('No microphone found. Please connect a microphone and try again.');
      } else {
        setError('Failed to access microphone: ' + errorMessage);
      }

      return false;
    }
  }, [isMediaDevicesAvailable]);

  // Request video permission
  const requestVideoPermission = useCallback(async (): Promise<boolean> => {
    if (!isMediaDevicesAvailable) {
      setError('Media devices are not available in this browser');
      return false;
    }

    setError(null);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      // Stop all tracks immediately - we just needed permission
      stream.getTracks().forEach((track) => track.stop());

      setPermissions((prev) => ({ ...prev, video: 'granted' }));
      return true;
    } catch (err) {
      console.error('Video permission denied:', err);
      const errorMessage = err instanceof Error ? err.message : 'Unknown error';

      if (errorMessage.includes('NotAllowedError') || errorMessage.includes('Permission denied')) {
        setPermissions((prev) => ({ ...prev, video: 'denied' }));
        setError('Camera access was denied. Please enable it in your browser settings.');
      } else if (errorMessage.includes('NotFoundError')) {
        setError('No camera found. Please connect a camera and try again.');
      } else {
        setError('Failed to access camera: ' + errorMessage);
      }

      return false;
    }
  }, [isMediaDevicesAvailable]);

  // Request both permissions
  const requestAllPermissions = useCallback(async (): Promise<{ audio: boolean; video: boolean }> => {
    if (!isMediaDevicesAvailable) {
      setError('Media devices are not available in this browser');
      return { audio: false, video: false };
    }

    setError(null);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
      // Stop all tracks immediately
      stream.getTracks().forEach((track) => track.stop());

      setPermissions({ audio: 'granted', video: 'granted' });
      return { audio: true, video: true };
    } catch (err) {
      console.error('Media permissions denied:', err);

      // Try requesting separately if combined request fails
      const audioResult = await requestAudioPermission();
      const videoResult = await requestVideoPermission();

      return { audio: audioResult, video: videoResult };
    }
  }, [isMediaDevicesAvailable, requestAudioPermission, requestVideoPermission]);

  // Listen for permission changes
  useEffect(() => {
    if (!navigator.permissions) return;

    const controllers: AbortController[] = [];

    const watchPermission = async (name: 'microphone' | 'camera', key: 'audio' | 'video') => {
      try {
        const status = await navigator.permissions.query({ name: name as PermissionName });
        const controller = new AbortController();
        controllers.push(controller);

        status.addEventListener(
          'change',
          () => {
            setPermissions((prev) => ({
              ...prev,
              [key]: status.state as PermissionStatus,
            }));
          },
          { signal: controller.signal }
        );
      } catch {
        // Permission not supported for watching
      }
    };

    watchPermission('microphone', 'audio');
    watchPermission('camera', 'video');

    return () => {
      controllers.forEach((c) => c.abort());
    };
  }, []);

  // Initial check on mount
  useEffect(() => {
    checkPermissions();
    checkDevices();
  }, [checkPermissions, checkDevices]);

  // Listen for device changes
  useEffect(() => {
    if (!isMediaDevicesAvailable) return;

    const handleDeviceChange = () => {
      checkDevices();
    };

    navigator.mediaDevices.addEventListener('devicechange', handleDeviceChange);

    return () => {
      navigator.mediaDevices.removeEventListener('devicechange', handleDeviceChange);
    };
  }, [isMediaDevicesAvailable, checkDevices]);

  return {
    permissions,
    isLoading,
    error,
    checkPermissions,
    requestAudioPermission,
    requestVideoPermission,
    requestAllPermissions,
    hasAudioDevice,
    hasVideoDevice,
    checkDevices,
    canMakeAudioCall: hasAudioDevice && permissions.audio !== 'denied',
    canMakeVideoCall: hasAudioDevice && hasVideoDevice && permissions.audio !== 'denied' && permissions.video !== 'denied',
  };
}
