/// <reference lib="webworker" />
import { autoLayout, type AutoOptions } from './autolayout';
import type { City } from '../../core/types';
import type { GeoXform } from '../../core/network';

/** Diagram generation off the main thread, so the canvas never stalls. */
self.onmessage = (e: MessageEvent<{ id: number; city: City; frame: GeoXform; opts: AutoOptions }>) => {
  const { id, city, frame, opts } = e.data;
  let steps = 0;
  const res = autoLayout(city, frame, opts, () => { steps++; (self as unknown as Worker).postMessage({ id, progress: steps }); });
  (self as unknown as Worker).postMessage({ id, done: res });
};
