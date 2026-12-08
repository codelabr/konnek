// Service Worker for Konnek Chat Application
// Handles push notifications, notification actions, and offline caching

const SW_VERSION = '1.0.2';
const CACHE_NAME = `konnek-cache-v${SW_VERSION}`;
// The app's base URL (e.g. /webchat/), derived from where this worker is served
const APP_ROOT = new URL('./', self.location).pathname;

// Assets to cache for offline use — relative to this script, so they follow the app's base path (/webchat/)
const PRECACHE_ASSETS = [
  './',
  './manifest.json',
  './konnek.svg',
  './sounds/ringtone.mp3',
  './sounds/notification.mp3',
];

// Install event - cache essential assets
self.addEventListener('install', (event) => {
  console.log('[ServiceWorker] Install, version:', SW_VERSION);

  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      console.log('[ServiceWorker] Pre-caching assets');
      return cache.addAll(PRECACHE_ASSETS).catch((err) => {
        console.warn('[ServiceWorker] Pre-cache failed for some assets:', err);
      });
    })
  );

  // Skip waiting to activate immediately
  self.skipWaiting();
});

// Activate event - clean up old caches
self.addEventListener('activate', (event) => {
  console.log('[ServiceWorker] Activate');

  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheName !== CACHE_NAME) {
            console.log('[ServiceWorker] Deleting old cache:', cacheName);
            return caches.delete(cacheName);
          }
        })
      );
    }).then(() => {
      // Claim all clients immediately
      return self.clients.claim();
    })
  );
});

// Fetch event - serve from cache, fallback to network
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-GET requests
  if (request.method !== 'GET') return;

  // Only same-origin requests. Cross-origin ones (OpenStreetMap tiles, link-preview images, ...) go straight
  // to the network: a fetch() made here is checked against this worker's own CSP, whose connect-src does
  // not list those hosts, so intercepting them made every map tile fail.
  if (url.origin !== self.location.origin) return;

  // Skip API calls and WebSocket connections
  if (url.pathname.startsWith('/api/') ||
      url.pathname.startsWith('/ws/') ||
      url.protocol === 'ws:' ||
      url.protocol === 'wss:') {
    return;
  }

  // For navigation requests (HTML), use network-first strategy
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          // Cache successful responses
          if (response.ok) {
            const responseClone = response.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(request, responseClone);
            });
          }
          return response;
        })
        .catch(() => {
          // Fallback to cache if offline
          return caches.match(request).then((cachedResponse) => {
            return cachedResponse || caches.match(APP_ROOT);
          });
        })
    );
    return;
  }

  // For static assets, use cache-first strategy
  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      if (cachedResponse) {
        return cachedResponse;
      }

      return fetch(request).then((response) => {
        // Don't cache non-successful responses
        if (!response || response.status !== 200 || response.type !== 'basic') {
          return response;
        }

        // Cache the fetched response
        const responseClone = response.clone();
        caches.open(CACHE_NAME).then((cache) => {
          cache.put(request, responseClone);
        });

        return response;
      });
    })
  );
});

// Notification click event - handles both notification body click and action buttons
self.addEventListener('notificationclick', (event) => {
  const notification = event.notification;
  const action = event.action;
  const data = notification.data || {};

  console.log('[ServiceWorker] Notification click:', { action, data });

  // Close the notification
  notification.close();

  // Handle the action
  event.waitUntil(handleNotificationAction(action, data));
});

// Handle notification close (user dismissed without action)
self.addEventListener('notificationclose', (event) => {
  const data = event.notification.data || {};
  console.log('[ServiceWorker] Notification closed:', data);

  // Notify the app that notification was dismissed
  if (data.type === 'incoming_call') {
    broadcastToClients({
      type: 'NOTIFICATION_DISMISSED',
      callId: data.callId,
    });
  }
});

/**
 * Handle notification action
 */
async function handleNotificationAction(action, data) {
  // Get all window clients
  const clients = await self.clients.matchAll({
    type: 'window',
    includeUncontrolled: true,
  });

  // Find a client that's already open
  let targetClient = null;
  for (const client of clients) {
    if (client.url.includes(self.location.origin)) {
      targetClient = client;
      break;
    }
  }

  if (data.type === 'incoming_call') {
    if (action === 'answer') {
      // User clicked Answer button
      if (targetClient) {
        targetClient.focus();
        targetClient.postMessage({
          type: 'CALL_ACTION',
          action: 'answer',
          callId: data.callId,
        });
      } else {
        // Open the app if not already open
        const newClient = await self.clients.openWindow(APP_ROOT);
        // Send message after a short delay to allow app to initialize
        setTimeout(() => {
          newClient.postMessage({
            type: 'CALL_ACTION',
            action: 'answer',
            callId: data.callId,
          });
        }, 1000);
      }
    } else if (action === 'decline') {
      // User clicked Decline button
      if (targetClient) {
        targetClient.postMessage({
          type: 'CALL_ACTION',
          action: 'decline',
          callId: data.callId,
        });
      }
      // No need to focus window for decline
    } else {
      // User clicked on notification body (no specific action)
      // Just focus the window
      if (targetClient) {
        targetClient.focus();
      } else {
        await self.clients.openWindow(APP_ROOT);
      }
    }
  }
}

/**
 * Broadcast message to all clients
 */
async function broadcastToClients(message) {
  const clients = await self.clients.matchAll({
    type: 'window',
    includeUncontrolled: true,
  });

  for (const client of clients) {
    client.postMessage(message);
  }
}

// Listen for messages from the main app
self.addEventListener('message', (event) => {
  const { type, data } = event.data || {};
  console.log('[ServiceWorker] Message received:', type, data);

  if (type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
