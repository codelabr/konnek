// File System Access API (Chromium only) — not yet in TypeScript's DOM lib
declare global {
  interface Window {
    showDirectoryPicker?: (options?: { mode?: 'read' | 'readwrite' }) => Promise<FileSystemDirectoryHandle>;
  }
}

export {};
