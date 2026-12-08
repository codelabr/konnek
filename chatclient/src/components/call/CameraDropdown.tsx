import { useRef, useEffect, useState, useCallback } from 'react';
import { Video, FlipHorizontal, User } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { clsx } from 'clsx';
import { DeviceDropdown } from './DeviceDropdown';
import type { MediaDeviceInfo } from '../../hooks/useMediaDevices';

interface CameraDropdownProps {
  isOpen: boolean;
  onClose: () => void;
  devices: MediaDeviceInfo[];
  selectedDeviceId: string | null;
  onSelectDevice: (deviceId: string) => void;
  isMirrored: boolean;
  onMirrorToggle: (mirrored: boolean) => void;
  triggerRef?: React.RefObject<HTMLElement | null>;
}

export function CameraDropdown({
  isOpen,
  onClose,
  devices,
  selectedDeviceId,
  onSelectDevice,
  isMirrored,
  onMirrorToggle,
  triggerRef,
}: CameraDropdownProps) {
  const { t } = useTranslation();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  // Start preview when dropdown opens or device changes
  useEffect(() => {
    if (!isOpen) {
      // Stop preview when closed
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
      return;
    }

    const startPreview = async () => {
      setIsLoading(true);
      setPreviewError(null);

      try {
        // Stop existing stream
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((track) => track.stop());
        }

        // Get new stream
        const constraints: MediaStreamConstraints = {
          video: selectedDeviceId ? { deviceId: { exact: selectedDeviceId } } : true,
        };
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        streamRef.current = stream;

        // Attach to video element - use timeout to ensure DOM is ready after portal render
        setTimeout(() => {
          if (videoRef.current && streamRef.current) {
            videoRef.current.srcObject = streamRef.current;
          }
        }, 50);
      } catch (error) {
        console.error('Failed to start camera preview:', error);
        setPreviewError(t('call.devices.cameraPreviewError', 'Unable to access camera'));
      } finally {
        setIsLoading(false);
      }
    };

    // Small delay to ensure the portal content is mounted
    const timeoutId = setTimeout(startPreview, 50);

    return () => {
      clearTimeout(timeoutId);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, [isOpen, selectedDeviceId, t]);

  // Handle device selection
  const handleSelectDevice = useCallback((deviceId: string) => {
    onSelectDevice(deviceId);
  }, [onSelectDevice]);

  return (
    <DeviceDropdown
      isOpen={isOpen}
      onClose={onClose}
      title={t('call.devices.camera', 'Camera')}
      icon={<Video className="w-4 h-4" />}
      devices={devices}
      selectedDeviceId={selectedDeviceId}
      onSelectDevice={handleSelectDevice}
      triggerRef={triggerRef}
    >
      {/* Camera Preview */}
      <div className="space-y-3">
        <div className="text-xs text-gray-400">
          {t('call.devices.preview', 'Preview')}
        </div>

        {/* Preview container */}
        <div className="relative aspect-video bg-gray-900 rounded-lg overflow-hidden">
          {isLoading ? (
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : previewError ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-gray-500">
              <User className="w-10 h-10 mb-2 opacity-50" />
              <span className="text-xs text-center px-4">{previewError}</span>
            </div>
          ) : (
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={clsx(
                'w-full h-full object-cover',
                isMirrored && 'scale-x-[-1]'
              )}
            />
          )}
        </div>

        {/* Mirror Toggle */}
        <label className="flex items-center gap-3 cursor-pointer group">
          <div className="relative">
            <input
              type="checkbox"
              checked={isMirrored}
              onChange={(e) => onMirrorToggle(e.target.checked)}
              className="sr-only peer"
            />
            <div className="w-9 h-5 bg-gray-700/50 rounded-full peer peer-checked:bg-blue-500/50 transition-colors" />
            <div className="absolute left-0.5 top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform peer-checked:translate-x-4" />
          </div>
          <div className="flex items-center gap-2 text-sm text-gray-300 group-hover:text-white transition-colors">
            <FlipHorizontal className="w-4 h-4 text-gray-400" />
            {t('call.devices.mirrorVideo', 'Mirror video')}
          </div>
        </label>
      </div>
    </DeviceDropdown>
  );
}
