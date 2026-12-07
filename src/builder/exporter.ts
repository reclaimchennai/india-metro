import { canvasApi } from './camera';
import { getState } from './store';
import type { BuilderDoc } from './doc';
import { LANG_META } from '../core/i18n';

/**
 * Exports. The diagram is taken from the canvas itself (what you see is what
 * you get), cut to the network with a title and credits, fonts embedded so
 * the PNG renders them too.
 */

const fontFamilies = (doc: BuilderDoc) => {
  const fams = new Set<string>();
  const m = doc.style.font.match(/'([^']+)'/);
  if (m) fams.add(m[1]);
  for (const l of [doc.langs.primary, doc.langs.secondary]) { const f = l && LANG_META[l]?.font; if (f) fams.add(f); }
  return [...fams];
};

const toB64 = async (url: string) => {
  const buf = new Uint8Array(await (await fetch(url)).arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
};

/** @font-face rules with the font files inlined (only the subsets the names use). */
const embeddedFonts = async (doc: BuilderDoc) => {
  const keep = /\/\* (latin|latin-ext|tamil|devanagari|bengali|telugu|kannada|malayalam|gujarati|oriya|gurmukhi|arabic) \*\//;
  let css = '';
  for (const fam of fontFamilies(doc)) {
    try {
      const txt = await (await fetch(`https://fonts.googleapis.com/css2?family=${fam.replace(/ /g, '+')}:wght@400;500;600;700;800&display=swap`)).text();
      const blocks = txt.split(/(?=\/\*)/).filter((b) => keep.test(b) || !b.startsWith('/*'));
      for (const b of blocks) {
        const url = b.match(/url\((https:[^)]+)\)/)?.[1];
        if (!url) continue;
        css += b.replace(url, `data:font/woff2;base64,${await toB64(url)}`);
      }
    } catch { /* offline: the image falls back to system fonts */ }
  }
  return css;
};

export const diagramSVG = async (embed: boolean): Promise<{ svg: string; w: number; h: number } | null> => {
  const live = canvasApi.svg();
  const doc = getState().doc;
  if (!live || !doc) return null;
  const g = live.querySelector(':scope > g') as SVGGElement;
  // the network's extent (lines, stations, names), not the far edges of the water
  const parts = ['.cv-lines', '.cv-stations', '.cv-labels'].map((s) => g.querySelector(s) as SVGGraphicsElement | null).filter(Boolean) as SVGGraphicsElement[];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of parts) { const b = p.getBBox(); if (!b.width && !b.height) continue; x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.width); y1 = Math.max(y1, b.y + b.height); }
  if (!Number.isFinite(x0)) return null;
  const pad = Math.max(30, (x1 - x0) * 0.04);
  const head = Math.max(46, (x1 - x0) * 0.05), foot = head * 0.5;
  const vb = { x: x0 - pad, y: y0 - pad - head, w: x1 - x0 + pad * 2, h: y1 - y0 + pad * 2 + head + foot };
  const clone = live.cloneNode(true) as SVGSVGElement;
  clone.querySelector('.cv-grid')?.remove();
  const cg = clone.querySelector(':scope > g')!;
  cg.removeAttribute('transform');
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.w} ${vb.h}`);
  clone.setAttribute('width', String(Math.round(vb.w)));
  clone.setAttribute('height', String(Math.round(vb.h)));
  clone.removeAttribute('class');
  const NS = 'http://www.w3.org/2000/svg';
  const bg = document.createElementNS(NS, 'rect');
  bg.setAttribute('x', String(vb.x)); bg.setAttribute('y', String(vb.y)); bg.setAttribute('width', String(vb.w)); bg.setAttribute('height', String(vb.h));
  bg.setAttribute('fill', doc.style.background);
  clone.insertBefore(bg, clone.firstChild);
  const font = doc.style.font;
  const title = document.createElementNS(NS, 'text');
  title.setAttribute('x', String(x0)); title.setAttribute('y', String(vb.y + pad + head * 0.55));
  title.setAttribute('font-size', String(head * 0.62)); title.setAttribute('font-weight', '700'); title.setAttribute('fill', doc.style.ink);
  title.setAttribute('font-family', font);
  title.textContent = doc.title;
  clone.appendChild(title);
  const credit = document.createElementNS(NS, 'text');
  credit.setAttribute('x', String(x1)); credit.setAttribute('y', String(vb.y + vb.h - foot * 0.45));
  credit.setAttribute('font-size', String(foot * 0.42)); credit.setAttribute('text-anchor', 'end'); credit.setAttribute('fill', doc.style.ink); credit.setAttribute('opacity', '0.55');
  credit.setAttribute('font-family', font);
  credit.textContent = `Made with India Metro Builder · metro.reclaimchennai.city/builder · @reclaimchennai${doc.base ? ' · network data from India Metro' : ''}`;
  clone.appendChild(credit);
  if (embed) {
    const style = document.createElementNS(NS, 'style');
    style.textContent = await embeddedFonts(doc);
    clone.insertBefore(style, clone.firstChild);
  }
  return { svg: new XMLSerializer().serializeToString(clone), w: vb.w, h: vb.h };
};

const save = (blob: Blob, name: string) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
};
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'metro-map';

export const exportSVG = async () => {
  const r = await diagramSVG(true);
  if (!r) return false;
  save(new Blob([r.svg], { type: 'image/svg+xml' }), `${slug(getState().doc!.title)}.svg`);
  return true;
};

export const exportPNG = async (scale = 3) => {
  const r = await diagramSVG(true);
  if (!r) return false;
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(r.svg)}`;
  await img.decode();
  const k = Math.min(scale, 12000 / Math.max(r.w, r.h));
  const c = document.createElement('canvas');
  c.width = Math.round(r.w * k); c.height = Math.round(r.h * k);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  const blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/png'));
  if (!blob) return false;
  save(blob, `${slug(getState().doc!.title)}.png`);
  return true;
};

export const exportJSON = () => {
  const d = getState().doc!;
  save(new Blob([JSON.stringify(d)], { type: 'application/json' }), `${slug(d.title)}.metro.json`);
};

const b64url = (buf: Uint8Array) => { let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

export const shareLink = async () => {
  const d = getState().doc!;
  const bytes = new TextEncoder().encode(JSON.stringify(d));
  const gz = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
  return `${location.origin}/builder/#m=${b64url(gz)}`;
};

export const docFromHash = async (hash: string): Promise<BuilderDoc | null> => {
  const m = hash.match(/m=([A-Za-z0-9_-]+)/);
  if (!m) return null;
  try {
    const raw = await new Response(new Blob([unb64url(m[1])]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
    const d = JSON.parse(raw) as BuilderDoc;
    return d?.v === 1 && d.city ? d : null;
  } catch { return null; }
};
