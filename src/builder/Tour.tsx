import React, { useEffect, useLayoutEffect, useState } from 'react';
import { Ico } from './icons';

/**
 * First-run tour: a spotlight walks over each part of the editor with a line
 * or two about it. Skippable; reopens from the help button or "?".
 */
interface Step { target?: string; title: string; body: string }

const DESKTOP: Step[] = [
  { title: 'Welcome to the Metro Builder', body: 'Draw a network on the real map, let the builder turn it into a clean diagram, then make it yours. Everything — every station, line, name and colour — can be changed. A quick look round?' },
  { target: '#tour-tools', title: 'Tools', body: 'Select and move (V), draw lines (L), add stations (S), or just move around (H). Hold Space to pan with any tool.' },
  { target: '#tour-view', title: 'Real map and diagram', body: 'Switch with M. Both are the same network: move a station on the real map and the diagram follows; drag it on the diagram to tidy the drawing.' },
  { target: '#tour-gen', title: 'Generate a diagram', body: 'One press builds a diagram from geography with the rules of Beck and Vignelli: clean angles, even spacing, a roomy centre and no false crossings.' },
  { target: '#tour-lines', title: 'Lines', body: 'Every line is here. Tap one to select it; New line (N) starts another. While drawing, tap a station on another line to make an interchange.' },
  { target: '#tour-tabs', title: 'Edit, style, layers, check', body: 'Names in thirteen languages, colours, status; house styles from London to Tokyo; population and land-use layers for Chennai; and a design check with one-tap fixes.' },
  { target: '#tour-share', title: 'Share it', body: 'Export a poster-sharp PNG or SVG, save the map file, or copy a link that holds the whole map. Your work also saves itself in this browser.' },
];
const PHONE: Step[] = [
  DESKTOP[0],
  { target: '#tour-tools', title: 'Tools', body: 'Select and move, draw lines, add stations. Pinch to zoom; drag the map with one finger. Press and hold anything for more.' },
  { target: '#tour-view', title: 'Real map and diagram', body: 'The same network two ways. Draw on the real map; tidy the diagram.' },
  { target: '#tour-gen', title: 'Generate', body: 'Builds a clean diagram from the real map in a moment.' },
  { target: '#tour-lines', title: 'Lines', body: 'Tap a line to select it, or start a new one.' },
  { target: '#tour-share', title: 'Share it', body: 'Pictures, the map file, or a link. Your work saves itself on this phone.' },
];

export const tourDone = () => { try { return localStorage.getItem('builder.tour') === '1'; } catch { return true; } };

export const Tour: React.FC<{ narrow: boolean; onClose: () => void }> = ({ narrow, onClose }) => {
  const steps = narrow ? PHONE : DESKTOP;
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const step = steps[i];
  const close = () => { try { localStorage.setItem('builder.tour', '1'); } catch { /* private mode */ } onClose(); };
  useLayoutEffect(() => {
    const measure = () => setRect(step.target ? document.querySelector(step.target)?.getBoundingClientRect() ?? null : null);
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [step]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); if (i < steps.length - 1) setI(i + 1); else close(); }
      else if (e.key === 'ArrowLeft' && i > 0) setI(i - 1);
    };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  });
  const pad = 8;
  const W = window.innerWidth, H = window.innerHeight;
  const spot = rect ? { left: rect.left - pad, top: rect.top - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 } : { left: W / 2, top: H / 2, width: 0, height: 0 };
  // bubble: beside the target where there is room
  const bw = Math.min(340, W - 24);
  let bx = W / 2 - bw / 2, by = H / 2 - 110;
  if (rect) {
    if (rect.bottom + 190 < H) { by = rect.bottom + 16; bx = rect.left + rect.width / 2 - bw / 2; }
    else if (rect.top > 200) { by = rect.top - 16 - 170; bx = rect.left + rect.width / 2 - bw / 2; }
    if (rect.right + bw + 24 < W && rect.height > 200) { bx = rect.right + 18; by = rect.top + 10; }
    else if (rect.left - bw - 24 > 0 && rect.height > 200) { bx = rect.left - bw - 18; by = rect.top + 10; }
  }
  bx = Math.max(12, Math.min(W - bw - 12, bx));
  by = Math.max(12, Math.min(H - 190, by));
  return (
    <div className="tour" role="dialog" aria-label="Tour">
      <div className={`tour-spot${rect ? '' : ' none'}`} style={spot} />
      <div className="tour-card" style={{ left: bx, top: by, width: bw }}>
        <div className="tour-step">{i + 1} of {steps.length}</div>
        <h4>{step.title}</h4>
        <p>{step.body}</p>
        <div className="tour-actions">
          <button type="button" className="link" onClick={close}>{i === 0 ? 'Not now' : 'Skip'}</button>
          <div className="dots">{steps.map((_, k) => <i key={k} className={k === i ? 'on' : ''} />)}</div>
          {i > 0 && <button type="button" className="btn gray small" onClick={() => setI(i - 1)}><Ico name="chevron-left" size={16} /></button>}
          <button type="button" className="btn filled small" onClick={() => (i < steps.length - 1 ? setI(i + 1) : close())}>{i === 0 ? 'Show me' : i < steps.length - 1 ? 'Next' : 'Start building'}</button>
        </div>
      </div>
    </div>
  );
};

// ---------- first-use tips: one short tip the first time each tool or panel is used ----------

export const TIPS: Record<string, { anchor?: string; text: string }> = {
  select: { anchor: '#tour-tools', text: 'Click a station, line or name to select it; drag to move. On the diagram, P pins a station so Generate leaves it in place.' },
  line: { anchor: '#tour-tools', text: 'Click the map to place stations in order; click a station on another line to share it. Enter or Done finishes the line.' },
  station: { anchor: '#tour-tools', text: 'Click a line to insert a station between two stops, or anywhere on the map for a new one. Double-click a station to rename it.' },
  join: { text: "Drop a station on another line's station to make an interchange. Over a stop on its own line, hold a moment to join the two." },
  label: { text: "Drag a name to any of eight spots round its station. Keep a straight run's names on one side, so they read like a list." },
  generate: { anchor: '#tour-gen', text: 'Generate turns your drawing into a clean diagram. Stations you placed by hand stay put; switch views to compare.' },
  style: { anchor: '#tour-tabs', text: 'Pick a style such as London, Paris, Tokyo or Moscow. It is only a starting point: change any colour, font or size.' },
  layers: { anchor: '#tour-tabs', text: 'Turn on population, land use or bus density to see where people live, work and already ride. The slider fades them.' },
  catchment: { anchor: '#tour-tabs', text: 'Scroll down to see how many people live within a 10-minute walk of this station, and what the land there is used for.' },
  lint: { anchor: '#tour-tabs', text: 'The check flags crowded names, sharp bends, clashing colours and more. Click an issue to jump to it; many have a one-tap fix.' },
  export: { anchor: '#tour-share', text: 'Export a PNG or SVG, or copy a link. People who open it get their own copy to remix.' },
};

const seenKey = 'builder.tips';
const readSeen = (): string[] => { try { return JSON.parse(localStorage.getItem(seenKey) ?? '[]'); } catch { return []; } };
const tipsOff = () => { try { return localStorage.getItem('builder.tipsOff') === '1'; } catch { return false; } };
let current: string | null = null;
const listeners = new Set<() => void>();
const emitTip = () => listeners.forEach((l) => l());

/** Show a tip if it has not been seen yet (and tips are on). */
export const coach = (key: string) => {
  if (tipsOff() || !tourDone() || readSeen().includes(key) || current === key || !TIPS[key]) return;
  current = key;
  try { localStorage.setItem(seenKey, JSON.stringify([...readSeen(), key])); } catch { /* private mode */ }
  emitTip();
};
export const resetTips = () => { try { localStorage.removeItem(seenKey); localStorage.removeItem('builder.tipsOff'); } catch { /* */ } };

export const CoachTip: React.FC = () => {
  const [, force] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  useEffect(() => { const l = () => force((n) => n + 1); listeners.add(l); return () => { listeners.delete(l); }; }, []);
  const key = current;
  useLayoutEffect(() => {
    if (!key) return;
    const a = TIPS[key].anchor;
    setRect(a ? document.querySelector(a)?.getBoundingClientRect() ?? null : null);
    const t = window.setTimeout(() => { if (current === key) { current = null; emitTip(); } }, 9000);
    return () => clearTimeout(t);
  }, [key]);
  if (!key) return null;
  const W = window.innerWidth, H = window.innerHeight, bw = Math.min(300, W - 24);
  let x = W / 2 - bw / 2, y = H - 190, side = 'none';
  if (rect) {
    if (rect.height > rect.width * 1.5 && rect.right + bw + 16 < W) { x = rect.right + 12; y = rect.top + rect.height / 2 - 40; side = 'left'; }
    else if (rect.bottom + 140 < H) { x = rect.left + rect.width / 2 - bw / 2; y = rect.bottom + 12; side = 'top'; }
    else { x = rect.left + rect.width / 2 - bw / 2; y = rect.top - 130; side = 'bottom'; }
  }
  x = Math.max(12, Math.min(W - bw - 12, x)); y = Math.max(12, Math.min(H - 140, y));
  const close = () => { current = null; emitTip(); };
  return (
    <div className={`coach arrow-${side}`} style={{ left: x, top: y, width: bw }} role="status">
      <Ico name="bulb" size={18} />
      <p>{TIPS[key].text}</p>
      <div className="coach-actions">
        <button type="button" onClick={() => { try { localStorage.setItem('builder.tipsOff', '1'); } catch { /* */ } close(); }}>Turn off tips</button>
        <button type="button" className="got" onClick={close}>Got it</button>
      </div>
    </div>
  );
};

/** Every shortcut, for the help menu. */
export const SHORTCUTS: [string, string][] = [
  ['V', 'Select and move'], ['L', 'Draw a line'], ['S', 'Add a station'], ['H or Space', 'Move around'],
  ['M', 'Real map ↔ diagram'], ['B', 'Street map ↔ satellite'], ['G', 'Generate panel'], ['Shift G', 'Generate again'], ['N', 'New line'],
  ['Enter', 'Finish the line / rename the selection'], ['Esc', 'Stop drawing / deselect'], ['Delete', 'Delete the selection'],
  ['P', 'Pin or unpin a station (diagram)'], ['Arrows', 'Nudge the station (Shift: further)'], ['F or 0', 'Fit the map'],
  ['+ / −', 'Zoom'], ['⌘Z / ⇧⌘Z', 'Undo / redo'], ['?', 'Tour'], ['Right-click or hold', 'More actions'],
];
