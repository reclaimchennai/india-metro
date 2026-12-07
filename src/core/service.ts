import { useSyncExternalStore } from 'react';
import type { Closure, ServiceAlert, ServiceState } from './types';

/**
 * User-editable service state (closures, headway overrides, alerts),
 * persisted per city in localStorage and shared app-wide via a tiny store.
 */

const KEY = (cityId: string) => `metro2.service.${cityId}`;

const EMPTY: ServiceState = { closures: {}, headways: {}, alerts: [] };

const cache = new Map<string, ServiceState>();
const listeners = new Set<() => void>();

const read = (cityId: string): ServiceState => {
  if (cache.has(cityId)) return cache.get(cityId)!;
  let state = EMPTY;
  try {
    const raw = localStorage.getItem(KEY(cityId));
    if (raw) state = { ...EMPTY, ...JSON.parse(raw) };
  } catch {
    /* corrupted or unavailable storage — start clean */
  }
  cache.set(cityId, state);
  return state;
};

const write = (cityId: string, next: ServiceState) => {
  cache.set(cityId, next);
  try {
    localStorage.setItem(KEY(cityId), JSON.stringify(next));
  } catch {
    /* storage full/unavailable — keep in-memory state */
  }
  listeners.forEach((fn) => fn());
};

export const getService = (cityId: string): ServiceState => read(cityId);

export const useService = (cityId: string): ServiceState =>
  useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => read(cityId),
  );

export const setClosure = (cityId: string, stationId: string, closure: Closure | null) => {
  const s = read(cityId);
  const closures = { ...s.closures };
  if (closure) closures[stationId] = closure;
  else delete closures[stationId];
  write(cityId, { ...s, closures });
};

export const setHeadway = (cityId: string, lineId: string, minutes: number | null) => {
  const s = read(cityId);
  const headways = { ...s.headways };
  if (minutes && minutes > 0) headways[lineId] = minutes;
  else delete headways[lineId];
  write(cityId, { ...s, headways });
};

export const addAlert = (cityId: string, alert: Omit<ServiceAlert, 'id' | 'ts'>) => {
  const s = read(cityId);
  const a: ServiceAlert = { ...alert, id: `a${Date.now().toString(36)}`, ts: Date.now() };
  write(cityId, { ...s, alerts: [a, ...s.alerts].slice(0, 20) });
};

export const removeAlert = (cityId: string, id: string) => {
  const s = read(cityId);
  write(cityId, { ...s, alerts: s.alerts.filter((a) => a.id !== id) });
};

export const resetService = (cityId: string) => write(cityId, EMPTY);

export const hasDisruptions = (s: ServiceState): boolean =>
  Object.keys(s.closures).length > 0 || Object.keys(s.headways).length > 0 || s.alerts.length > 0;
