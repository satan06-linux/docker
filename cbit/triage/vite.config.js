import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: '0.0.0.0',
  },
  preview: {
    port: 5173,
    host: '0.0.0.0',
  },
  build: {
    rollupOptions: {
      onwarn(warning, warn) {
        // Suppress known non-fatal warnings from leaflet, face-api, etc.
        if (warning.code === 'MODULE_LEVEL_DIRECTIVE') return;
        if (warning.code === 'INVALID_ANNOTATION') return;
        if (warning.message?.includes('face-api')) return;
        if (warning.message?.includes('@tensorflow')) return;
        if (warning.message?.includes('images/')) return;
        // Treat unresolved imports as errors only if they are truly fatal
        if (warning.code === 'UNRESOLVED_IMPORT') {
          // These are known peer deps that recharts/leaflet reference
          const knownPeers = ['react-is', 'react', 'react-dom'];
          if (knownPeers.some(p => warning.message?.includes(`"${p}"`))) return;
          throw new Error(warning.message);
        }
        warn(warning);
      },
    },
    commonjsOptions: {
      include: [/node_modules/],
      transformMixedEsModules: true,
    },
  },
  optimizeDeps: {
    include: ['face-api.js', 'react-is', 'recharts'],
    esbuildOptions: {
      target: 'es2020',
    },
  },
})
