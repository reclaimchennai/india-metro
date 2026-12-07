import type { City } from '../core/types';
import type { GeoXform } from '../core/network';
import { autoLayout, type AutoOptions, type AutoResult } from './engine/autolayout';

/**
 * Runs the diagram generator in a worker (falls back to the main thread).
 * A newer request supersedes an older one: the older promise resolves null.
 */
let worker: Worker | null = null;
let failed = false;
let seq = 0;
const pending = new Map<number, { resolve: (r: AutoResult | null) => void; onProgress?: (n: number) => void }>();

const getWorker = () => {
  if (worker || failed) return worker;
  try {
    worker = new Worker(new URL('./engine/gen.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ id: number; progress?: number; done?: AutoResult }>) => {
      const p = pending.get(e.data.id);
      if (!p) return;
      if (e.data.done) { pending.delete(e.data.id); p.resolve(e.data.done); }
      else if (e.data.progress) p.onProgress?.(e.data.progress);
    };
    worker.onerror = () => { failed = true; worker = null; for (const p of pending.values()) p.resolve(null); pending.clear(); };
  } catch { failed = true; }
  return worker;
};

export const generate = (city: City, frame: GeoXform, opts: AutoOptions, onProgress?: (n: number) => void): Promise<AutoResult | null> => {
  const id = ++seq;
  // supersede anything still running
  for (const [k, p] of pending) if (k < id) { p.resolve(null); pending.delete(k); }
  const w = getWorker();
  if (!w) return Promise.resolve(autoLayout(city, frame, opts));
  return new Promise((resolve) => {
    pending.set(id, { resolve, onProgress });
    w.postMessage({ id, city, frame, opts });
  });
};

export const DEFAULT_GEN = { spacing: 1.3, fisheye: 2.5, fidelity: 0.15 };
