/**
 * Service Worker Registration Helper
 * Handles registration, updates, and communication with the service worker
 */

type ServiceWorkerMessageHandler = (message: ServiceWorkerMessage) => void;

export interface ServiceWorkerMessage {
  type: string;
  action?: string;
  callId?: number;
}

class ServiceWorkerManager {
  private registration: ServiceWorkerRegistration | null = null;
  private messageHandlers: Set<ServiceWorkerMessageHandler> = new Set();
  private isSupported: boolean = false;

  constructor() {
    this.isSupported = 'serviceWorker' in navigator;
  }

  /**
   * Register the service worker
   */
  async register(): Promise<ServiceWorkerRegistration | null> {
    if (!this.isSupported) {
      console.warn('[SW] Service workers are not supported in this browser');
      return null;
    }

    try {
      // Register the service worker
      // Scope the worker to the chat app's base path only: on a shared origin it must never control
      // (or cache) other apps such as the admin portal at "/"
      const base = import.meta.env.BASE_URL;

      // Remove the worker older versions registered at the origin root ("/")
      const rootScope = `${window.location.origin}/`;
      if (base !== '/') {
        const existing = await navigator.serviceWorker.getRegistrations();
        await Promise.all(existing
          .filter((r) => r.scope === rootScope)
          .map((r) => r.unregister()));
      }

      const registration = await navigator.serviceWorker.register(`${base}sw.js`, {
        scope: base,
      });

      this.registration = registration;

      // Set up message listener
      navigator.serviceWorker.addEventListener('message', this.handleMessage);

      // Handle updates
      registration.addEventListener('updatefound', () => {
        const newWorker = registration.installing;
        if (newWorker) {
          newWorker.addEventListener('statechange', () => {
            // New service worker available, will activate on reload
          });
        }
      });

      // Wait for the service worker to be ready
      await navigator.serviceWorker.ready;

      return registration;
    } catch (error) {
      console.error('[SW] Service worker registration failed:', error);
      return null;
    }
  }

  /**
   * Get the current service worker registration
   */
  getRegistration(): ServiceWorkerRegistration | null {
    return this.registration;
  }

  /**
   * Check if service workers are supported
   */
  isServiceWorkerSupported(): boolean {
    return this.isSupported;
  }

  /**
   * Handle incoming messages from the service worker
   */
  private handleMessage = (event: MessageEvent) => {
    const message = event.data as ServiceWorkerMessage;

    // Notify all registered handlers
    this.messageHandlers.forEach((handler) => {
      try {
        handler(message);
      } catch (error) {
        console.error('[SW] Error in message handler:', error);
      }
    });
  };

  /**
   * Register a message handler
   */
  onMessage(handler: ServiceWorkerMessageHandler): () => void {
    this.messageHandlers.add(handler);
    // Return unsubscribe function
    return () => {
      this.messageHandlers.delete(handler);
    };
  }

  /**
   * Send a message to the service worker
   */
  postMessage(message: unknown): void {
    if (this.registration?.active) {
      this.registration.active.postMessage(message);
    }
  }

  /**
   * Unregister the service worker
   */
  async unregister(): Promise<boolean> {
    if (this.registration) {
      navigator.serviceWorker.removeEventListener('message', this.handleMessage);
      const success = await this.registration.unregister();
      if (success) {
        this.registration = null;
      }
      return success;
    }
    return false;
  }
}

// Export singleton instance
export const serviceWorkerManager = new ServiceWorkerManager();
