import type { StationFacilities } from '../core/types';

/**
 * Station facilities, Chennai Metro.
 * Parking: CMRL, "Parking facilities available @ station w.e.f. 11-10-2026"
 *   (chennaimetrorail.org/wp-content/uploads/2026/10/Parking-Facility-at-Stations.pdf).
 *   Airport: cars only at the entrance near Pallavaram.
 * Step-free access: CMRL, "Facilities for differently abled people" (updated 22 Sep 2026):
 *   every station has lifts from street to concourse to platform, wide AFC gates and
 *   wheelchairs at the station control room. Applied to every open station in chennai.ts.
 */
export const chennaiParking: Record<string, StationFacilities['parking']> = {
  ag_dms: 'two-wheeler',
  airport: 'car',
  alandur: 'car',
  anna_nagar_east: 'car',
  anna_nagar_tower: 'two-wheeler',
  arumbakkam: 'car',
  ashok_nagar: 'car',
  central: 'car',
  cmbt: 'none',
  egmore: 'none',
  ekkattuthangal: 'two-wheeler',
  government_estate: 'car',
  guindy: 'car',
  high_court: 'two-wheeler',
  iyyappanthangal: 'two-wheeler',
  kaladipet: 'two-wheeler',
  karayanchavadi: 'two-wheeler',
  kattupakkam: 'car',
  kilpauk: 'two-wheeler',
  koyambedu: 'car',
  kumananchavadi: 'two-wheeler',
  lic: 'car',
  little_mount: 'car',
  mannadi: 'car',
  meenambakkam: 'two-wheeler',
  mullaithottam: 'two-wheeler',
  nandanam: 'car',
  nanganallur_road: 'car',
  nehru_park: 'car',
  new_washermenpet: 'two-wheeler',
  pachaiyappas_college: 'car',
  poonamallee: 'none',
  poonamallee_bypass: 'car',
  porur_bypass: 'none',
  porur_junction: 'two-wheeler',
  saidapet: 'car',
  shenoy_nagar: 'car',
  sir_theagaraya_college: 'car',
  st_thomas_mount: 'car',
  teynampet: 'car',
  thelliyaragaram: 'car',
  thirumangalam: 'car',
  thiruvotriyur: 'two-wheeler',
  thiruvottriyur_theradi: 'two-wheeler',
  thousand_lights: 'two-wheeler',
  tollgate: 'car',
  tondiarpet: 'two-wheeler',
  vadapalani: 'two-wheeler',
  washermenpet: 'car',
  wimco_nagar: 'car',
  wimco_nagar_depot: 'car',
};
