import { defineConfig } from 'vite';

// SINGLE=1 (used by `npm run build:single`): one JavaScript file with no extra chunks, built into dist-single/,
// so penalty-warfare.html works when opened straight from disk, where a page cannot load other files.
const single = !!process.env.SINGLE;

export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2000,
    // the single page also carries the player model (as a data URL); the normal build keeps it a file
    ...(single ? { outDir: 'dist-single', rolldownOptions: { output: { codeSplitting: false } }, assetsInlineLimit: (file: string) => (file.endsWith('.glb') ? true : undefined) } : {}),
  },
});
