import { defineConfig } from 'vite';

/** The Android app's offline engine (src/engine/engine.ts) as one self-contained script. */
export default defineConfig({
  publicDir: false,
  build: {
    outDir: 'dist-engine',
    emptyOutDir: true,
    target: 'es2020',
    lib: { entry: 'src/engine/engine.ts', name: 'metroEngineLib', formats: ['iife'], fileName: () => 'engine.js' },
    rollupOptions: { output: { inlineDynamicImports: true } },
    minify: true,
  },
});
