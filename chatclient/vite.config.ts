import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Stable, always-needed vendor libraries get their own chunks so they stay cached across app
// releases. Heavy optional libraries (LiveKit, JsSIP, pdf.js, xlsx, mammoth, leaflet, emoji-mart,
// react-markdown) must NOT be listed here: they are dynamic imports and get lazy chunks automatically.
const vendorChunkByPackage: Record<string, string> = {
  react: 'vendor-react',
  'react-dom': 'vendor-react',
  scheduler: 'vendor-react',
  'react-router': 'vendor-react',
  'react-router-dom': 'vendor-react',
  '@tanstack/react-query': 'vendor-query',
  '@tanstack/query-core': 'vendor-query',
  '@tanstack/react-virtual': 'vendor-query',
  '@tanstack/virtual-core': 'vendor-query',
  '@stomp/stompjs': 'vendor-net',
  axios: 'vendor-net',
  i18next: 'vendor-i18n',
  'react-i18next': 'vendor-i18n',
  'i18next-browser-languagedetector': 'vendor-i18n',
}

export default defineConfig({
	base: '/webchat/',
  plugins: [react()],
  define: {
    global: 'globalThis',
  },
  build: {
    // Disable source maps in production to avoid exposing source code
    sourcemap: false,
    rollupOptions: {
      output: {
        // See vendorChunkByPackage above
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined
          const path = id.split('\\').join('/')
          const afterNodeModules = path.slice(path.lastIndexOf('node_modules/') + 'node_modules/'.length)
          const parts = afterNodeModules.split('/')
          const pkg = parts[0].startsWith('@') ? `${parts[0]}/${parts[1]}` : parts[0]
          return vendorChunkByPackage[pkg]
        },
      },
    },
  },
  esbuild: {
    // Remove console and debugger in production
    drop: ['console', 'debugger'],
  },
  server: {
	host: true,
    port: 5173,
	allowedHosts: ['host.docker.internal'],
    proxy: {
      // Same tile path as the nginx proxy in docker/web/nginx.conf (utils/mapTiles.ts)
      '/tiles': {
        target: 'https://tile.openstreetmap.org',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/tiles/, ''),
        headers: { 'User-Agent': 'Konnek-dev-tile-proxy/1.0' },
      },
      '/api': {
        target: 'http://localhost:8086',
        changeOrigin: true,
        secure: false,
      },
    },
  },
})
