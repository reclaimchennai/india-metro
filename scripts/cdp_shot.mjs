// Screenshot a page once it says it is ready, over the Chrome DevTools Protocol
// (no puppeteer: Node's built-in WebSocket).
//
//   node scripts/cdp_shot.mjs <url> <out.png> <width> <height> [scale] [readyExpr] [extraWaitMs]
//
// readyExpr is evaluated in the page until truthy (default: document.readyState
// === 'complete'); e.g. "window.__basemapIdle >= 1" waits for MapLibre to finish.
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [url, out, w, h, scale = '1', ready = "document.readyState === 'complete'", extra = '600'] = process.argv.slice(2);
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const port = 9300 + Math.floor(Math.random() * 600);
const profile = mkdtempSync(join(tmpdir(), 'cdp-'));
const chrome = spawn(CHROME, ['--headless=new', '--hide-scrollbars', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  let list;
  for (let i = 0; i < 50 && !list; i++) { try { list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); } catch { await sleep(200); } }
  const ws = new WebSocket(list.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  let id = 0; const waiting = new Map();
  ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; waiting.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Emulation.setDeviceMetricsOverride', { width: +w, height: +h, deviceScaleFactor: +scale, mobile: false });
  await send('Page.enable');
  await send('Page.navigate', { url });
  const t0 = Date.now();
  for (;;) {
    const r = await send('Runtime.evaluate', { expression: `!!(${ready})`, returnByValue: true });
    if (r.result?.result?.value) break;
    if (Date.now() - t0 > 45000) { console.error('timed out waiting for', ready); break; }
    await sleep(250);
  }
  await sleep(+extra);
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(out, Buffer.from(shot.result.data, 'base64'));
  ws.close();
} finally {
  chrome.kill();
  await sleep(300);
  rmSync(profile, { recursive: true, force: true });
}
