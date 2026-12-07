import { useSyncExternalStore } from 'react';
import type { P } from '../core/layout';

/**
 * The canvas camera lives outside React: panning and zooming only rewrite one
 * transform. Overlays that must stay a fixed size on screen subscribe here.
 */
export interface Cam { x: number; y: number; s: number }
export const camera: { cam: Cam; tick: number } = { cam: { x: 0, y: 0, s: 1 }, tick: 0 };
const ls = new Set<() => void>();
export const onCamera = (l: () => void) => { ls.add(l); return () => { ls.delete(l); }; };
export const emitCamera = () => { camera.tick++; ls.forEach((l) => l()); };
export const useCameraTick = () => useSyncExternalStore(onCamera, () => camera.tick, () => camera.tick);

/** Commands the editor sends to the canvas. */
export const canvasApi = {
  fit: (_animate = true) => {},
  zoomBy: (_k: number) => {},
  focus: (_id: string) => {},
  toMap: (_clientX: number, _clientY: number): P => ({ x: 0, y: 0 }),
  /** Raster of the diagram for export. */
  svg: (): SVGSVGElement | null => null,
};

/** Names the canvas could not place at the current zoom (for the design check). */
export const runtime: { dropped: string[]; tick: number } = { dropped: [], tick: 0 };
const rl = new Set<() => void>();
export const onRuntime = (l: () => void) => { rl.add(l); return () => { rl.delete(l); }; };
export const setDropped = (ids: string[]) => {
  if (ids.length === runtime.dropped.length && ids.every((x, i) => x === runtime.dropped[i])) return;
  runtime.dropped = ids; runtime.tick++;
  rl.forEach((l) => l());
};
