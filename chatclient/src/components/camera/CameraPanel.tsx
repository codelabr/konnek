import { useState, useCallback, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { GripVertical, Minus, X, Camera, AlertCircle } from 'lucide-react';
import { useCamera } from '../../hooks/useCamera';
import { useMediaRecorder } from '../../hooks/useMediaRecorder';
import { useDraggable } from '../../hooks/useDraggable';
import { CameraPreview } from './CameraPreview';
import { CameraControls, type CaptureMode, type TimerDuration } from './CameraControls';
import { CaptureButton } from './CaptureButton';
import { CountdownOverlay } from './CountdownOverlay';
import { MediaPreview } from './MediaPreview';
import { Tooltip } from '../common/Tooltip';

interface CameraPanelProps {
  isOpen: boolean;
  onCapture: (blob: Blob, type: 'photo' | 'video', mirror?: boolean) => void;
  onClose: () => void;
  onMinimize?: () => void;
}

type PanelState = 'permission' | 'camera' | 'countdown' | 'preview' | 'error';

const MAX_VIDEO_DURATION = 30; // seconds

// Helper functions for mirror preference persistence
const getMirrorPreference = (facing: 'user' | 'environment'): boolean => {
  try {
    const saved = localStorage.getItem(`camera-mirror-${facing}`);
    if (saved !== null) {
      return saved === 'true';
    }
  } catch (e) {
    console.error('Failed to load mirror preference:', e);
  }
  // Default: mirror ON for front camera, OFF for back camera
  return facing === 'user';
};

const saveMirrorPreference = (facing: 'user' | 'environment', mirror: boolean) => {
  try {
    localStorage.setItem(`camera-mirror-${facing}`, String(mirror));
  } catch (e) {
    console.error('Failed to save mirror preference:', e);
  }
};

export function CameraPanel({ isOpen, onCapture, onClose, onMinimize }: CameraPanelProps) {
  const { t } = useTranslation();

  // Panel state
  const [panelState, setPanelState] = useState<PanelState>('permission');
  const [captureMode, setCaptureMode] = useState<CaptureMode>('photo');
  const [timerDuration, setTimerDuration] = useState<TimerDuration>(0);
  const [capturedMedia, setCapturedMedia] = useState<{ blob: Blob; url: string } | null>(null);
  const [mirror, setMirror] = useState<boolean>(true); // Will be updated when camera starts

  // Camera hook
  const {
    videoRefCallback,
    stream,
    permissionState,
    requestPermission,
    facing,
    switchCamera,
    availableCameras,
    flashMode,
    setFlashMode,
    flashSupported,
    capturePhoto,
    isLoading: cameraLoading,
    error: cameraError,
    stopCamera,
  } = useCamera();

  // Media recorder hook
  const {
    isRecording,
    duration: recordingDuration,
    startRecording,
    stopRecording,
    recordedBlob,
    recordedUrl,
  } = useMediaRecorder({ maxDuration: MAX_VIDEO_DURATION });

  // Draggable hook
  const {
    position,
    isDragging,
    handleMouseDown,
    handleTouchStart,
  } = useDraggable({
    initialPosition: { x: window.innerWidth - 336, y: window.innerHeight - 500 },
    storageKey: 'camera-panel-position',
    padding: 16,
  });

  // Reset panel state when closed
  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      if (capturedMedia?.url) {
        URL.revokeObjectURL(capturedMedia.url);
      }
      setCapturedMedia(null);
      setPanelState('permission');
    }
  }, [isOpen]);

  // Request camera permission on mount
  useEffect(() => {
    if (isOpen && panelState === 'permission') {
      requestPermission().then((granted) => {
        if (granted) {
          setPanelState('camera');
        } else {
          setPanelState('error');
        }
      });
    }
  }, [isOpen, panelState, requestPermission]);

  // Update mirror preference when facing changes
  useEffect(() => {
    setMirror(getMirrorPreference(facing));
  }, [facing]);

  // Handle mirror change
  const handleMirrorChange = useCallback((newMirror: boolean) => {
    setMirror(newMirror);
    saveMirrorPreference(facing, newMirror);
  }, [facing]);

  // Handle recorded video completion
  useEffect(() => {
    if (recordedBlob && recordedUrl) {
      setCapturedMedia({ blob: recordedBlob, url: recordedUrl });
      setPanelState('preview');
    }
  }, [recordedBlob, recordedUrl]);

  // Handle capture action
  const handleCapture = useCallback(async () => {
    if (timerDuration > 0) {
      setPanelState('countdown');
      return;
    }

    if (captureMode === 'photo') {
      const blob = await capturePhoto(mirror);
      if (blob) {
        const url = URL.createObjectURL(blob);
        setCapturedMedia({ blob, url });
        setPanelState('preview');
      }
    } else {
      // Start video recording
      if (stream) {
        startRecording(stream);
      }
    }
  }, [captureMode, timerDuration, capturePhoto, mirror, stream, startRecording]);

  // Handle countdown complete
  const handleCountdownComplete = useCallback(async () => {
    setPanelState('camera');

    if (captureMode === 'photo') {
      const blob = await capturePhoto(mirror);
      if (blob) {
        const url = URL.createObjectURL(blob);
        setCapturedMedia({ blob, url });
        setPanelState('preview');
      }
    } else {
      if (stream) {
        startRecording(stream);
      }
    }
  }, [captureMode, capturePhoto, mirror, stream, startRecording]);

  // Handle countdown cancel
  const handleCountdownCancel = useCallback(() => {
    setPanelState('camera');
  }, []);

  // Handle stop recording
  const handleStopRecording = useCallback(async () => {
    await stopRecording();
    // The useEffect watching recordedBlob will handle the preview state
  }, [stopRecording]);

  // Handle retake
  const handleRetake = useCallback(() => {
    if (capturedMedia?.url) {
      URL.revokeObjectURL(capturedMedia.url);
    }
    setCapturedMedia(null);
    setPanelState('camera');
  }, [capturedMedia]);

  // Handle send
  const handleSend = useCallback(() => {
    if (capturedMedia) {
      // For photos, mirror is already baked into the image
      // For videos, pass the mirror flag so playback can apply CSS transform
      const mirrorFlag = captureMode === 'video' ? mirror : undefined;
      onCapture(capturedMedia.blob, captureMode, mirrorFlag);
      handleRetake();
      onClose();
    }
  }, [capturedMedia, captureMode, mirror, onCapture, handleRetake, onClose]);

  // Handle close - just call onClose directly
  const handleClose = useCallback(() => {
    onClose();
  }, [onClose]);

  // Handle escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && panelState !== 'countdown') {
        handleClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [panelState, handleClose]);

  // Handle permission request button click
  const handleRequestPermission = useCallback(async () => {
    const granted = await requestPermission();
    if (granted) {
      setPanelState('camera');
    } else {
      setPanelState('error');
    }
  }, [requestPermission]);

  // Render permission request
  const renderPermissionRequest = () => (
    <div className="flex flex-col items-center justify-center h-64 p-6 text-center">
      <Camera className="w-12 h-12 text-gray-400 mb-4" />
      <h3 className="text-lg font-medium text-gray-800 mb-2">
        {t('camera.permissionTitle')}
      </h3>
      <p className="text-sm text-gray-500 mb-4">
        {t('camera.permissionDescription')}
      </p>
      {cameraLoading ? (
        <div className="w-8 h-8 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
      ) : (
        <button
          onClick={handleRequestPermission}
          className="px-4 py-2 bg-brand-500 text-white rounded-lg font-medium hover:bg-brand-600 transition-colors"
        >
          {t('camera.enableCamera')}
        </button>
      )}
    </div>
  );

  // Get translated error message based on error code
  const getErrorMessage = () => {
    switch (cameraError) {
      case 'PERMISSION_DENIED':
        return t('camera.errorPermissionDenied');
      case 'NOT_FOUND':
        return t('camera.errorNotFound');
      case 'IN_USE':
        return t('camera.errorInUse');
      case 'UNKNOWN':
      default:
        return t('camera.errorDescription');
    }
  };

  // Render error state
  const renderError = () => (
    <div className="flex flex-col items-center justify-center h-64 p-6 text-center">
      <AlertCircle className="w-12 h-12 text-red-400 mb-4" />
      <h3 className="text-lg font-medium text-gray-800 mb-2">
        {t('camera.errorTitle')}
      </h3>
      <p className="text-sm text-gray-500 mb-4">
        {getErrorMessage()}
      </p>
      {permissionState === 'denied' && (
        <p className="text-xs text-gray-400">
          {t('camera.permissionDeniedHint')}
        </p>
      )}
      {cameraError === 'IN_USE' && (
        <button
          onClick={handleRequestPermission}
          className="mt-2 px-4 py-2 bg-brand-500 text-white rounded-lg font-medium hover:bg-brand-600 transition-colors"
        >
          {t('camera.retry')}
        </button>
      )}
    </div>
  );

  // Render camera view
  const renderCamera = () => (
    <>
      <div className="relative">
        <CameraPreview
          videoRef={videoRefCallback}
          mirror={mirror}
          isRecording={isRecording}
        />
        {panelState === 'countdown' && (
          <CountdownOverlay
            duration={timerDuration}
            onComplete={handleCountdownComplete}
            onCancel={handleCountdownCancel}
          />
        )}
      </div>

      <CameraControls
        facing={facing}
        onSwitchCamera={switchCamera}
        hasMultipleCameras={availableCameras.length > 1}
        mode={captureMode}
        onModeChange={setCaptureMode}
        flashMode={flashMode}
        onFlashChange={setFlashMode}
        flashSupported={flashSupported}
        timerDuration={timerDuration}
        onTimerChange={setTimerDuration}
        mirror={mirror}
        onMirrorChange={handleMirrorChange}
        disabled={isRecording}
      />

      <CaptureButton
        mode={captureMode}
        isRecording={isRecording}
        duration={recordingDuration}
        maxDuration={MAX_VIDEO_DURATION}
        onCapture={handleCapture}
        onStopRecording={handleStopRecording}
        disabled={panelState === 'countdown'}
      />
    </>
  );

  // Render preview
  const renderPreview = () => {
    if (!capturedMedia) return null;

    return (
      <MediaPreview
        type={captureMode}
        src={capturedMedia.url}
        mirror={mirror}
        onMirrorChange={handleMirrorChange}
        onRetake={handleRetake}
        onSend={handleSend}
      />
    );
  };

  if (!isOpen) return null;

  return (
    <div
      data-draggable
      className={`fixed z-50 bg-white rounded-lg shadow-2xl border border-gray-200 overflow-hidden ${
        isDragging ? 'cursor-grabbing' : ''
      }`}
      style={{
        width: 320,
        left: position.x,
        top: position.y,
      }}
    >
      {/* Header */}
      <div
        className="flex items-center justify-between px-3 py-2 bg-gray-50 border-b border-gray-200 cursor-grab"
        onMouseDown={handleMouseDown}
        onTouchStart={handleTouchStart}
      >
        <div className="flex items-center gap-2">
          <GripVertical className="w-4 h-4 text-gray-400" />
          <span className="text-sm font-medium text-gray-700">
            {t('camera.title')}
          </span>
        </div>

        <div className="flex items-center gap-1">
          {onMinimize && (
            <Tooltip text={t('common.minimize')} position="bottom">
              <button
                onClick={onMinimize}
                className="p-1.5 rounded hover:bg-gray-200 text-gray-500 transition-colors"
              >
                <Minus className="w-4 h-4" />
              </button>
            </Tooltip>
          )}
          <Tooltip text={t('common.close')} position="bottom" align="end">
            <button
              onClick={handleClose}
              className="p-1.5 rounded hover:bg-gray-200 text-gray-500 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </Tooltip>
        </div>
      </div>

      {/* Content */}
      <div className="flex flex-col">
        {(panelState === 'permission' || cameraLoading) && renderPermissionRequest()}
        {panelState === 'error' && renderError()}
        {(panelState === 'camera' || panelState === 'countdown') && renderCamera()}
        {panelState === 'preview' && renderPreview()}
      </div>
    </div>
  );
}
