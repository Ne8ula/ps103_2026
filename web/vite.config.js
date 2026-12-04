import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import legacy from '../vite.config.js';

const root = import.meta.dirname;

// Eva's landing and role flow are the main entry. The guided project keeps its own layout.
export default defineConfig({
  root,
  plugins:legacy.plugins,
  base: './',
  esbuild: { jsx: 'automatic' },
  // Discover the camera worker's dependency before a learner starts a practice session.
  optimizeDeps: { include: ['@mediapipe/tasks-vision'] },
  server: { proxy:legacy.server.proxy, host: '127.0.0.1', port: 5180, fs: { allow: [resolve(root, '..')] } },
  preview: { proxy:legacy.server.proxy, host: '127.0.0.1', port: 4180 },
  build: {
    outDir: resolve(root, 'dist'),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        landing: resolve(root, 'index.html'),
        demo: resolve(root, 'demo/index.html'),
        guided: resolve(root, 'guided/index.html'),
      },
    },
  },
});
