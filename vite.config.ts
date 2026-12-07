import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import fs from 'fs';
import { execSync } from 'child_process';

/** Shown at the foot of the menu: the commit the site was built from. */
const BUILD = (() => { try { return execSync('git rev-parse --short HEAD', { cwd: __dirname }).toString().trim(); } catch { return 'dev'; } })();

/** /builder/data/* from builder-data/ in dev and preview (production: Caddy), with byte ranges for PMTiles. */
const serveData = (req: import('http').IncomingMessage, res: import('http').ServerResponse, next: () => void) => {
  const rel = decodeURIComponent((req.url ?? '/').split('?')[0]);
  const root = path.join(__dirname, 'builder-data');
  const file = path.join(root, rel);
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return next();
  const size = fs.statSync(file).size;
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Type', /\.(geo)?json$/.test(file) ? 'application/json' : 'application/octet-stream');
  const range = req.headers.range?.match(/bytes=(\d+)-(\d*)/);
  if (range) {
    const start = Number(range[1]), end = range[2] ? Number(range[2]) : size - 1;
    res.statusCode = 206;
    res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
    res.setHeader('Content-Length', String(end - start + 1));
    fs.createReadStream(file, { start, end }).pipe(res);
  } else {
    res.setHeader('Content-Length', String(size));
    fs.createReadStream(file).pipe(res);
  }
};
const builderData = (): Plugin => ({
  name: 'builder-data',
  configureServer(server) { server.middlewares.use('/builder/data', serveData); },
  configurePreviewServer(server) { server.middlewares.use('/builder/data', serveData); },
});

export default defineConfig({
  plugins: [react(), builderData()],
  define: { __APP_BUILD__: JSON.stringify(BUILD) },
  resolve: {
    alias: { '@': path.resolve(__dirname, 'src') },
  },
  server: {
    host: '0.0.0.0',
    port: 3010,
  },
  worker: { format: 'es' },
  build: {
    target: 'es2020',
    cssMinify: true,
    rollupOptions: {
      input: {
        main: path.resolve(__dirname, 'index.html'),
        builder: path.resolve(__dirname, 'builder/index.html'),
        db: path.resolve(__dirname, 'db/index.html'),
      },
    },
  },
});
