import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

/** The suburban rail map: the app of src/, with src/suburban's cities in place of src/cities. */
const suburbanCities = (): Plugin => ({
  name: 'suburban-cities',
  enforce: 'pre',
  resolveId(source, importer) {
    if (importer?.includes('/src/') && /^(\.\.?\/)+cities$/.test(source)) return path.resolve(__dirname, 'src/suburban/index.ts');
    return null;
  },
});

export default defineConfig({
  root: path.resolve(__dirname, 'suburban-app'),
  base: '/suburban/',
  publicDir: false,
  plugins: [suburbanCities(), react()],
  define: { 'import.meta.env.VITE_SUBURBAN': JSON.stringify('1') },
  server: { host: '0.0.0.0', port: 3012, fs: { allow: [path.resolve(__dirname)] } },
  build: {
    target: 'es2020', cssMinify: true, outDir: path.resolve(__dirname, 'dist-suburban/suburban'), emptyOutDir: true,
    rollupOptions: { input: { main: path.resolve(__dirname, 'suburban-app/index.html'), delays: path.resolve(__dirname, 'suburban-app/delays/index.html') } },
  },
});
