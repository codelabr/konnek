import { useEffect, useRef } from 'react';
import { useSipStore } from '../../store/sipStore';
import { sipService } from '../../services/sipService';
import { useAuthStore } from '../../store/authStore';
import { SipCallDialog } from './SipCallDialog';
import { SipActiveCallDialog } from './SipActiveCallDialog';
import { SipIncomingCallNotification } from './SipIncomingCallNotification';

interface SipProviderProps {
  children: React.ReactNode;
}

export function SipProvider({ children }: SipProviderProps) {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const user = useAuthStore((state) => state.user);

  const checkSipAccess = useSipStore((state) => state.checkSipAccess);
  const hasSipAccess = useSipStore((state) => state.hasSipAccess);
  const configuration = useSipStore((state) => state.configuration);

  // Track if we've already initialized to prevent double initialization
  const isInitializedRef = useRef(false);

  // Check SIP access when authenticated
  useEffect(() => {
    if (isAuthenticated && user) {
      checkSipAccess();
    }
  }, [isAuthenticated, user, checkSipAccess]);

  // Initialize SIP service when user has access and configuration is loaded
  useEffect(() => {
    // Only initialize once when we have access and configuration
    if (hasSipAccess && configuration && !isInitializedRef.current) {
      isInitializedRef.current = true;
      sipService.initialize().catch(() => {
        // Reset flag on failure so it can retry
        isInitializedRef.current = false;
      });
    }

    // Cleanup only on actual unmount
    return () => {
      // Only disconnect on unmount, not on re-renders
    };
  }, [hasSipAccess, configuration]);

  // Separate effect for cleanup on unmount only
  useEffect(() => {
    return () => {
      isInitializedRef.current = false;
      sipService.disconnect();
    };
  }, []);

  return (
    <>
      {children}
      {/* SIP Dialogs */}
      <SipCallDialog />
      <SipActiveCallDialog />
      <SipIncomingCallNotification />
    </>
  );
}
