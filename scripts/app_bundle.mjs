// Map bundles for the Android app (../metro-android): the website's own map, drawn by its own
// layout engine in headless Chrome, read back as static SVG for every names level and language,
// with light and dark colours as theme classes, plus the line geometry the app draws routes with.
//
//   node scripts/app_bundle.mjs <base-url> <out-dir> [city …]
//
// base-url serves the built site (npx vite preview) or the dev server. Writes per city:
//   <out>/<city>/backdrop.svg            water, parks, sand (drawn once into textures by the app)
//   <out>/<city>/base_<level>.svg        lines, stations, landmarks at each names level
//   <out>/<city>/labels_<lang>_<level>.svg
//   <out>/<city>/theme.json              light/dark class colours and map background
//   <out>/<city>/bundle.json             levels, viewBox, start view, station positions, line geometry
// and <out>/manifest.json (each city's version hash and size), which the app compares for OTA.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [base, out, ...only] = process.argv.slice(2);
if (!base || !out) throw new Error('usage: app_bundle.mjs <base-url> <out-dir> [city …]');
const CITIES = only.length ? only : [...readFileSync(new URL('../src/cities/index.ts', import.meta.url), 'utf8').matchAll(/^    id: '([a-z]+)'/gm)].map((m) => m[1]);
const LANGS = ['en', 'hi', 'bn', 'mr', 'te', 'ta', 'gu', 'ur', 'kn', 'or', 'ml', 'pa', 'as'];
const LEVELS = [0, 1, 2, 3, 4, 5, 6];
const W = 412, H = 915; // a phone, in CSS px (the app scales the start view to its own screen)

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- in the page: the drawn map as a tree with resolved styles ----------
const SERIALIZE = String.raw`(groups) => {
  const g = document.querySelector('.mapwrap > svg g[transform]');
  const STYLE = ['fill','fill-opacity','fill-rule','stroke','stroke-width','stroke-opacity','stroke-dasharray','stroke-dashoffset',
    'stroke-linecap','stroke-linejoin','stroke-miterlimit','opacity','font-family','font-size','font-weight','font-style',
    'text-anchor','dominant-baseline','letter-spacing','clip-rule','paint-order','image-rendering'];
  const DEFAULT = { 'fill-opacity': '1', 'fill-rule': 'nonzero', 'stroke-opacity': '1', 'stroke-dasharray': 'none',
    'stroke-dashoffset': '0px', 'stroke-linecap': 'butt', 'stroke-linejoin': 'miter', 'stroke-miterlimit': '4', opacity: '1',
    'font-style': 'normal', 'text-anchor': 'start', 'dominant-baseline': 'auto', 'letter-spacing': 'normal', 'clip-rule': 'nonzero',
    'paint-order': 'normal', 'image-rendering': 'auto' };
  const GEO = ['d','cx','cy','r','rx','ry','x','y','x1','y1','x2','y2','width','height','points','transform','id','href',
    'clip-path','mask','maskUnits','maskContentUnits','clipPathUnits','viewBox','preserveAspectRatio','startOffset','dx','dy',
    'gradientUnits','gradientTransform','offset','fx','fy','spreadMethod','patternUnits','stop-color','stop-opacity'];
  const TEXTY = new Set(['text','tspan','textPath']);
  const walk = (el, parentStyle) => {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return null;
    const tag = el.tagName;
    const n = { t: tag, a: {}, s: {}, c: [] };
    for (const k of GEO) { const v = el.getAttribute(k) ?? (k === 'href' ? el.getAttribute('xlink:href') : null); if (v !== null) n.a[k] = v; }
    const inDefs = !!el.closest('defs, clipPath, mask, symbol');
    for (const k of STYLE) {
      let v = cs.getPropertyValue(k);
      if (!v) continue;
      if (!TEXTY.has(tag) && k.startsWith('font') || !TEXTY.has(tag) && (k === 'text-anchor' || k === 'dominant-baseline' || k === 'letter-spacing')) continue;
      if (parentStyle && parentStyle[k] === v && !['opacity'].includes(k)) continue; // inherited: say it once
      if (k === 'opacity' && v === '1') continue;
      if (DEFAULT[k] === v && !(parentStyle && parentStyle[k] && parentStyle[k] !== v)) continue;
      n.s[k] = v;
    }
    const own = { ...(parentStyle || {}) };
    for (const k of STYLE) { const v = cs.getPropertyValue(k); if (v) own[k] = v; }
    for (const ch of el.childNodes) {
      if (ch.nodeType === 3) { if (ch.textContent) n.c.push(ch.textContent); }
      else if (ch.nodeType === 1) { const w = walk(ch, own); if (w) n.c.push(w); }
    }
    void inDefs;
    return n;
  };
  const kids = [...g.children];
  const pick = (cls) => kids.filter((k) => groups.includes(k.tagName === 'defs' ? 'defs' : (k.getAttribute('class') || '').split(' ')[0]));
  return pick().map((k) => walk(k, null)).filter(Boolean);
}`;

// ---------- Chrome over the DevTools Protocol ----------
const port = 9300 + Math.floor(Math.random() * 600);
const profile = mkdtempSync(join(tmpdir(), 'appbundle-'));
const chrome = spawn(CHROME, ['--headless=new', '--hide-scrollbars', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
let list;
for (let i = 0; i < 60 && !list; i++) { try { list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); } catch { await sleep(200); } }
const ws = new WebSocket(list.find((t) => t.type === 'page').webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let seq = 0; const waiting = new Map();
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } });
const send = (method, params = {}) => new Promise((r) => { const i = ++seq; waiting.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? JSON.stringify(r.result.exceptionDetails));
  return r.result?.result?.value;
};
const until = async (expr, ms = 30000) => {
  const t0 = Date.now();
  while (!(await evaluate(`!!(${expr})`))) { if (Date.now() - t0 > ms) throw new Error('timed out: ' + expr); await sleep(100); }
};
/** Two frames and the fonts: the map has been laid out and painted for the last change. */
const settled = () => evaluate('document.fonts.ready.then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 60)))))');

await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: true });
await send('Page.enable');

// ---------- light + dark trees → one SVG with theme classes ----------
const COLOR = new Set(['fill', 'stroke', 'stop-color']);
const tokens = new Map(); // `${light}|${dark}` → class name, per city
const classFor = (prop, light, dark) => {
  const key = `${prop}|${light}|${dark}`;
  if (!tokens.has(key)) tokens.set(key, `${prop === 'fill' ? 'f' : prop === 'stroke' ? 's' : 'c'}${tokens.size}`);
  return tokens.get(key);
};
const esc = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const num = (v) => v.replace(/(\d+\.\d{2})\d+/g, '$1'); // 2 decimals is plenty in map units
const emit = (L, D) => {
  if (typeof L === 'string') return esc(L);
  const dn = D && typeof D !== 'string' ? D : undefined;
  const classes = [];
  const style = { ...L.s };
  for (const k of COLOR) {
    if (!(k in style)) continue;
    const d = dn?.s[k];
    if (d !== undefined && d !== style[k]) { classes.push(classFor(k, style[k], d)); delete style[k]; }
  }
  const order = style['paint-order'];
  delete style['paint-order'];
  const attrs = (st, cls) => {
    const a = Object.entries(L.a).map(([k, v]) => ` ${k === 'href' ? 'xlink:href' : k}="${esc(k === 'd' || k === 'points' || k === 'transform' ? num(v) : v)}"`).join('');
    const sty = Object.entries(st).map(([k, v]) => ` ${k}="${esc(k === 'font-size' || k === 'stroke-width' ? num(v) : v)}"`).join('');
    return a + sty + (cls.length ? ` class="${cls.join(' ')}"` : '');
  };
  const kids = (L.c ?? []).map((c, i) => emit(c, dn?.c?.[i])).join('');
  const stroked = (style.stroke && style.stroke !== 'none') || classes.some((c) => c.startsWith('s'));
  // Halos: SVG 2's paint-order isn't in the app's renderer, so the stroke goes first, as its own copy.
  if (L.t === 'text' && order && order.startsWith('stroke') && stroked) {
    const halo = attrs({ ...style, fill: 'none' }, classes.filter((c) => !c.startsWith('f')));
    const face = attrs({ ...style, stroke: 'none' }, classes.filter((c) => !c.startsWith('s')));
    return `<text${halo}>${kids}</text><text${face}>${kids}</text>`;
  }
  return `<${L.t}${attrs(style, classes)}>${kids}</${L.t}>`;
};
const svgDoc = (body, vb) => `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${vb.join(' ')}" width="${vb[2]}" height="${vb[3]}">${body}</svg>`;
const sameShape = (a, b) => typeof a === typeof b && (typeof a === 'string' || (a.t === b.t && a.c.length === b.c.length && a.c.every((x, i) => sameShape(x, b.c[i]))));

mkdirSync(out, { recursive: true });
const manifest = { generated: new Date().toISOString(), cities: {} };

try {
  for (const city of CITIES) {
    tokens.clear();
    const dir = join(out, city);
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    const t0 = Date.now();
    await send('Page.navigate', { url: `${base}/${city}?appexport=1` });
    await until(`window.__appState && window.__appState.ready && window.__mapExport && window.metroApp`);
    await evaluate(`metroApp.setView('schematic'), metroApp.setFuture(true), metroApp.setLang('en'), metroApp.setDark(false)`);
    await settled();

    // Light and dark of one state, read in lockstep.
    const both = async (groups) => {
      await evaluate('metroApp.setDark(false)'); await settled();
      const L = await evaluate(`(${SERIALIZE})(${JSON.stringify(groups)})`);
      await evaluate('metroApp.setDark(true)'); await settled();
      const D = await evaluate(`(${SERIALIZE})(${JSON.stringify(groups)})`);
      await evaluate('metroApp.setDark(false)');
      if (!L.every((x, i) => D[i] && sameShape(x, D[i]))) console.warn(`  ${city}: light/dark differ in shape for ${groups}`);
      return L.map((x, i) => emit(x, sameShape(x, D[i]) ? D[i] : undefined)).join('');
    };

    const geometry = await evaluate('__mapExport.geometry()');
    const fit = await evaluate('__mapExport.fit()');
    const start = await evaluate('__mapExport.start()');
    // One viewBox for every layer: the network and its scenery, from the drawn map itself.
    const vb = await evaluate(`(() => { const b = document.querySelector('.mapwrap > svg g[transform]').getBBox(); return [b.x, b.y, b.width, b.height].map((v) => Math.round(v)); })()`);
    const bg = {};
    for (const dark of [false, true]) {
      await evaluate(`metroApp.setDark(${dark})`); await settled();
      bg[dark ? 'dark' : 'light'] = await evaluate(`getComputedStyle(document.documentElement).getPropertyValue('--map-bg').trim()`);
    }
    await evaluate('metroApp.setDark(false)'); await settled();

    // Backdrop at the whole-network level (it is scenery: the app draws it into textures).
    await evaluate('__mapExport.setLevel(0)'); await settled();
    writeFileSync(join(dir, 'backdrop.svg'), svgDoc(await both(['parks', 'art']), vb));

    const levels = [];
    for (const lang of LANGS) {
      await evaluate(`metroApp.setLang('${lang}')`); await settled();
      for (const level of LEVELS) {
        const scale = await evaluate(`__mapExport.setLevel(${level})`); await settled();
        if (lang === 'en') {
          levels.push({ level, scale });
          writeFileSync(join(dir, `base_${level}.svg`), svgDoc(await both(['landmarks', 'lines', 'defs', 'marks', 'places']), vb));
        }
        writeFileSync(join(dir, `labels_${lang}_${level}.svg`), svgDoc(await both(['defs', 'labels']), vb));
      }
    }
    await evaluate(`metroApp.setLang('en')`);

    const css = { light: '', dark: '' };
    for (const [key, cls] of tokens) {
      const [prop, light, dark] = key.split('|');
      css.light += `.${cls}{${prop}:${light}}`;
      css.dark += `.${cls}{${prop}:${dark}}`;
    }
    writeFileSync(join(dir, 'theme.json'), JSON.stringify({ light: { css: css.light, bg: bg.light }, dark: { css: css.dark, bg: bg.dark } }));
    writeFileSync(join(dir, 'bundle.json'), JSON.stringify({ city, viewBox: vb, fit, viewport: [W, H], start, levels, langs: LANGS, ...geometry }));

    const files = readdirSync(dir).sort();
    const h = createHash('sha256');
    let size = 0;
    for (const f of files) { const b = readFileSync(join(dir, f)); h.update(f).update(b); size += statSync(join(dir, f)).size; }
    manifest.cities[city] = { version: h.digest('hex').slice(0, 16), size, files };
    console.log(`${city}: ${files.length} files, ${(size / 1e6).toFixed(1)} MB, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  }
  writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest, null, 1));
} finally {
  ws.close();
  chrome.kill();
  await sleep(300);
  rmSync(profile, { recursive: true, force: true });
}
