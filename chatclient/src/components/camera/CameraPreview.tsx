interface CameraPreviewProps {
  isRecording?: boolean;
  mirror: boolean;
  videoRef: (element: HTMLVideoElement | null) => void;
}

export function CameraPreview({ isRecording = false, mirror, videoRef }: CameraPreviewProps) {
  return (
    <div className="relative w-full aspect-[4/3] bg-gray-900 overflow-hidden rounded">
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className="w-full h-full object-cover"
        style={{
          transform: mirror ? 'scaleX(-1)' : 'none',
          transition: 'transform 0.2s ease',
        }}
      />

      {/* Recording indicator */}
      {isRecording && (
        <div className="absolute top-3 left-3 flex items-center gap-2 bg-black/50 px-2 py-1 rounded">
          <div className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" />
          <span className="text-white text-xs font-medium">REC</span>
        </div>
      )}
    </div>
  );
}
