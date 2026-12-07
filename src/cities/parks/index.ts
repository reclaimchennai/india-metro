import type { GeoFeature } from '../../core/types';

// Generated with scripts/osm_parks.py: one lazily loaded file per city.
export const PARKS: Record<string, () => Promise<GeoFeature[]>> = {
  agra: () => import('./agra').then((m) => m.default),
  ahmedabad: () => import('./ahmedabad').then((m) => m.default),
  bengaluru: () => import('./bengaluru').then((m) => m.default),
  bhopal: () => import('./bhopal').then((m) => m.default),
  chennai: () => import('./chennai').then((m) => m.default),
  delhi: () => import('./delhi').then((m) => m.default),
  hyderabad: () => import('./hyderabad').then((m) => m.default),
  indore: () => import('./indore').then((m) => m.default),
  jaipur: () => import('./jaipur').then((m) => m.default),
  kanpur: () => import('./kanpur').then((m) => m.default),
  kochi: () => import('./kochi').then((m) => m.default),
  kolkata: () => import('./kolkata').then((m) => m.default),
  lucknow: () => import('./lucknow').then((m) => m.default),
  meerut: () => import('./meerut').then((m) => m.default),
  mumbai: () => import('./mumbai').then((m) => m.default),
  nagpur: () => import('./nagpur').then((m) => m.default),
  patna: () => import('./patna').then((m) => m.default),
  pune: () => import('./pune').then((m) => m.default),
  surat: () => import('./surat').then((m) => m.default),
};
