// livekit-client is ~800 KB minified, so it is loaded on demand (first call connect or idle prefetch)
// instead of shipping in the main bundle. Ringing / incoming call UI does not need it.
export type LiveKitModule = typeof import('livekit-client');

let modulePromise: Promise<LiveKitModule> | null = null;
let loadedModule: LiveKitModule | null = null;

export function loadLiveKit(): Promise<LiveKitModule> {
  if (!modulePromise) {
    modulePromise = import('livekit-client')
      .then((mod) => {
        loadedModule = mod;
        return mod;
      })
      .catch((err: unknown) => {
        // Allow a retry (e.g. transient network error while fetching the chunk)
        modulePromise = null;
        throw err;
      });
  }
  return modulePromise;
}

// Synchronous access for code that only runs after loadLiveKit() resolved (e.g. room event handlers)
export function getLoadedLiveKit(): LiveKitModule | null {
  return loadedModule;
}
