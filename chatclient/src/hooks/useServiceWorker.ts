import { useEffect, useRef, useCallback } from 'react';
import {
  serviceWorkerManager,
  type ServiceWorkerMessage,
} from '../services/serviceWorkerRegistration';
import { ringtoneService } from '../services/ringtoneService';
import { useCallStore } from '../store/callStore';

/**
 * Hook to initialize Service Worker and handle audio unlock
 * - Registers the service worker on mount
 * - Sets up audio unlock on first user interaction
 * - Handles messages from service worker (call actions)
 */
export function useServiceWorker() {
  const audioUnlocked = useRef(false);
  const swRegistered = useRef(false);

  // Get call actions from store
  const acceptCall = useCallStore((state) => state.acceptCall);
  const declineCall = useCallStore((state) => state.declineCall);
  const incomingCall = useCallStore((state) => state.incomingCall);

  // Register service worker on mount (production only)
  useEffect(() => {
    if (swRegistered.current) return;
    swRegistered.current = true;

    const setupSW = async () => {
      // In development mode, unregister any existing SW to avoid caching issues
      if (import.meta.env.DEV) {
        const registrations = await navigator.serviceWorker?.getRegistrations();
        if (registrations?.length) {
          for (const registration of registrations) {
            await registration.unregister();
          }
          // Clear all caches to ensure fresh state
          const cacheNames = await caches.keys();
          for (const cacheName of cacheNames) {
            await caches.delete(cacheName);
          }
        }
        return;
      }

      // Production: register the service worker
      await serviceWorkerManager.register();
    };

    setupSW();
  }, []);

  // Handle messages from service worker
  useEffect(() => {
    const handleMessage = (message: ServiceWorkerMessage) => {
      if (message.type === 'CALL_ACTION' && message.callId) {
        if (message.action === 'answer') {
          acceptCall(message.callId);
        } else if (message.action === 'decline') {
          declineCall(message.callId);
        }
      }
      // NOTIFICATION_DISMISSED is handled silently - call continues ringing in-app
    };

    const unsubscribe = serviceWorkerManager.onMessage(handleMessage);
    return unsubscribe;
  }, [acceptCall, declineCall]);

  // Stable callback for audio unlock - defined outside useEffect to maintain reference
  const unlockAudio = useCallback(async () => {
    if (audioUnlocked.current) return;
    audioUnlocked.current = true;

    await ringtoneService.unlock();
  }, []);

  // Set up audio unlock on first user interaction
  useEffect(() => {
    if (audioUnlocked.current) return;

    // Use { once: true } to auto-remove after first trigger
    const options = { once: true, passive: true };

    document.addEventListener('click', unlockAudio, options);
    document.addEventListener('touchstart', unlockAudio, options);
    document.addEventListener('keydown', unlockAudio, options);

    return () => {
      document.removeEventListener('click', unlockAudio);
      document.removeEventListener('touchstart', unlockAudio);
      document.removeEventListener('keydown', unlockAudio);
    };
  }, [unlockAudio]);

  // Return current incoming call for reference
  return {
    incomingCall,
  };
}
