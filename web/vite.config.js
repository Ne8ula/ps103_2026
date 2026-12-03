import { defineConfig } from 'vite';
import { resolve } from 'node:path';

const root = import.meta.dirname;

// Two pages share one component library:
//   /        landing page   (web/index.html  -> src/landing)
//   /demo/   product demo   (web/demo/index.html -> src/demo)
// Demo media and data come from pipeline/demo/out via the web/public/demo-data symlink.
// The learner camera sends hand poses to the pipeline API (`python -m tutorialgen serve`) under /api.
const api = { '/api': { target: process.env.TUTORIALGEN_API || 'http://127.0.0.1:8000', rewrite: (p) => p.replace(/^\/api/, '') } };
export default defineConfig({
  root,
  base: './',
  esbuild: { jsx: 'automatic' },
  server: { host: '127.0.0.1', port: 5180, fs: { allow: [resolve(root, '..')] }, proxy: api },
  preview: { host: '127.0.0.1', port: 4180, proxy: api },
  build: {
    outDir: resolve(root, 'dist'),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        landing: resolve(root, 'index.html'),
        demo: resolve(root, 'demo/index.html'),
      },
    },
  },
});
