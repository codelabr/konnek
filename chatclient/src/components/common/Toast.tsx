import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useToastStore, type Toast as ToastType } from '../../store/toastStore';

interface ToastItemProps {
  toast: ToastType;
  onRemove: (id: string) => void;
}

function ToastItem({ toast, onRemove }: ToastItemProps) {
  const [isExiting, setIsExiting] = useState(false);
  const [progress, setProgress] = useState(100);
  const [startTime] = useState(() => Date.now());
  const duration = toast.duration ?? 5000;

  // Animate progress bar
  useEffect(() => {
    if (duration <= 0) return;

    let animationId = 0;
    const animate = () => {
      const elapsed = Date.now() - startTime;
      const remaining = Math.max(0, 100 - (elapsed / duration) * 100);
      setProgress(remaining);

      if (remaining > 0) {
        animationId = requestAnimationFrame(animate);
      }
    };

    animationId = requestAnimationFrame(animate);
    // Cancel whichever frame is pending, not just the first one
    return () => cancelAnimationFrame(animationId);
  }, [duration, startTime]);

  const handleRemove = () => {
    setIsExiting(true);
    setTimeout(() => onRemove(toast.id), 200);
  };

  const handleAction = () => {
    if (toast.action?.onClick) {
      toast.action.onClick();
    }
    handleRemove();
  };

  return (
    <div
      className={`relative overflow-hidden bg-gray-800 text-white rounded-lg shadow-lg min-w-[280px] max-w-[400px] transition-all duration-200 ${
        isExiting ? 'opacity-0 translate-y-2' : 'opacity-100 translate-y-0'
      }`}
    >
      <div className="flex items-center gap-3 px-4 py-3">
        <span className="flex-1 text-sm">{toast.message}</span>

        {toast.action && (
          <button
            onClick={handleAction}
            className="text-brand-400 hover:text-brand-300 text-sm font-medium transition-colors"
          >
            {toast.action.label}
          </button>
        )}

        <button
          onClick={handleRemove}
          className="text-gray-400 hover:text-white transition-colors p-0.5"
        >
          <X size={16} />
        </button>
      </div>

      {/* Progress bar */}
      {duration > 0 && (
        <div className="absolute bottom-0 left-0 right-0 h-1 bg-gray-700">
          <div
            className="h-full bg-brand-500 transition-none"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}
    </div>
  );
}

export function ToastContainer() {
  const toasts = useToastStore((state) => state.toasts);
  const removeToast = useToastStore((state) => state.removeToast);

  if (toasts.length === 0) return null;

  return (
    <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-50 flex flex-col gap-2 pointer-events-auto">
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} onRemove={removeToast} />
      ))}
    </div>
  );
}
