import { defineConfig } from 'vite';

// StudyLoop is a plain Vite + vanilla JS app. No plugins are required:
// the Firebase web SDK ships as standard ESM and is bundled by Vite.
export default defineConfig({
  build: {
    target: 'es2022',
    sourcemap: false,
    // The Firebase web SDK is a single large vendor dependency (~800 kB
    // minified, ~200 kB gzip). That is normal for Firebase apps, so the
    // default 500 kB chunk warning is raised to match reality.
    chunkSizeWarningLimit: 900,
  },
  server: {
    port: 5173,
    host: true,
  },
});
