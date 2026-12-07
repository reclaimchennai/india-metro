/**
 * Every train each suburban timetable expects, for the tracker's daily summaries (scripts/suburban_live.py):
 * scripts/suburban-expected.json, { city: { timetable, from, lines, stations, trains: { no: [days, line] } } }.
 * days is a bitmask, Monday = 1; stations maps the live feed's codes to names.
 * usage: npx tsx scripts/suburban_expected.ts
 */
import fs from 'fs';
import path from 'path';
import chennai from '../src/suburban/chennai';
import mumbai from '../src/suburban/mumbai';
import delhi from '../src/suburban/delhi';
import kolkata from '../src/suburban/kolkata';
import type { City } from '../src/core/types';

// `from`: before this date the railway ran an older timetable, so absent trains are not counted
const TIMETABLES: Record<string, { timetable: string; from: string }> = {
  chennai: { timetable: 'Southern Railway, 1 Nov 2026', from: '2026-11-01' },
  mumbai: { timetable: 'Central and Western Railway public timetables', from: '' },
  delhi: { timetable: 'National Indian Railways timetable', from: '' },
  kolkata: { timetable: 'National Indian Railways timetable', from: '' },
};
// the feed's codes for stations the map knows under another
const ALSO: Record<string, Record<string, string>> = { chennai: { VPY: 'VJM' } };
// not on RailRadar's live map: these lines are run by others and would all read as absent
const NOT_TRACKED = /mono|rrts|namo/i;

const doc: Record<string, unknown> = {};
for (const city of [chennai, mumbai, delhi, kolkata] as City[]) {
  const trains: Record<string, [number, string]> = {};
  const stops: Record<string, number> = {};
  const lines: Record<string, { name: string; color: string }> = {};
  for (const l of city.lines) {
    if (!l.trips || NOT_TRACKED.test(l.id)) continue;
    lines[l.id] = { name: l.name.en, color: l.color };
    for (const t of l.trips.trips) {
      const no = t[3].split(' ')[0], n = l.trips.patterns[t[0]].stops.length;
      // a train on several lines counts on the one it spends longest on
      const line = !trains[no] || n > stops[no] ? l.id : trains[no][1];
      trains[no] = [(trains[no]?.[0] ?? 0) | t[2], line];
      stops[no] = Math.max(stops[no] ?? 0, n);
    }
  }
  const stations: Record<string, string> = {};
  for (const [code, id] of Object.entries(city.live?.codes ?? {})) {
    if (city.stations[id]) stations[code] = city.stations[id].name.en;
  }
  for (const [code, known] of Object.entries(ALSO[city.id] ?? {})) stations[code] = stations[known];
  doc[city.id] = { ...TIMETABLES[city.id], lines, stations, trains };
}
fs.writeFileSync(path.join(import.meta.dirname, 'suburban-expected.json'), JSON.stringify(doc));
for (const [id, c] of Object.entries(doc) as [string, { lines: object; trains: object; stations: object }][]) {
  console.log(id, Object.keys(c.lines).join(' '), '|', Object.keys(c.trains).length, 'trains,', Object.keys(c.stations).length, 'stations');
}
