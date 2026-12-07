import { kolkataWater } from '../cities/kolkata.water';
import { JOIN, railCity, type LineStyle } from './common';
import * as data from './kolkata.data';
import type { L10n } from '../core/types';

const GROUP: Record<string, [string, string, string, L10n]> = {
  sealdah_south: ['SS', '#c2337a', '#ea7fb0', { en: 'Sealdah South', bn: 'শিয়ালদহ দক্ষিণ', hi: 'सियालदह दक्षिण' }],
  sealdah_east: ['SN', '#0f7c7c', '#45bcb0', { en: 'Sealdah North', bn: 'শিয়ালদহ উত্তর', hi: 'सियालदह उत्तर' }],
  howrah: ['HW', '#1f4596', '#6b9be0', { en: 'Howrah', bn: 'হাওড়া', hi: 'हावड़ा' }],
  south_eastern: ['SE', '#2e7d3e', '#6cc27e', { en: 'South Eastern', bn: 'দক্ষিণ পূর্ব', hi: 'दक्षिण पूर्व' }],
  circular: ['CR', '#b8432c', '#e57a60', { en: 'Circular Railway', bn: 'চক্ররেল', hi: 'सर्कुलर रेलवे' }],
  chord: ['CH', '#8a7a12', '#c9b84a', { en: 'Sealdah–Dankuni Chord', bn: 'শিয়ালদহ–ডানকুনি কর্ড', hi: 'सियालदह–डानकुनी कॉर्ड' }],
};
const nameOf = Object.fromEntries(data.SUBURBAN_STATIONS.map((s) => [s.id, s.name]));
const styles: Record<string, LineStyle> = Object.fromEntries(Object.entries(data.SUBURBAN_LINES).map(([id, st]) => {
  const meta = data.LINE_META[id], [short, color, colorDark, g] = GROUP[meta.group!];
  const a = nameOf[st[0]].en, b = nameOf[st[st.length - 1]].en;
  return [id, { short, color, colorDark, headway: { peak: 15, offPeak: 30 }, name: { en: a === b ? g.en : `${g.en}: ${a}–${b}`, bn: g.bn, hi: g.hi }, ...(meta.parent ? { extendsLine: meta.parent } : {}) }];
}));

export default railCity({
  id: 'kolkata', name: { en: 'Kolkata', bn: 'কলকাতা', hi: 'कोलकाता' }, agency: 'Eastern and South Eastern Railway', languages: ['bn', 'hi'], data, styles,
  sources: ['Indian Railways timetable: national GTFS by P. Radha Krishna (github.com/Neo2308/indianrailways-gtfs), Aug 2026', "Lines, stations and track: Brian95's Kolkata Public Transit Map on MetroDreamin (metrodreamin.com), 9 Jun 2026", '© OpenStreetMap contributors (ODbL) — names'],
  transfers: data.RAIL_JOINS.flatMap(([st, a, b]) => JOIN(st, a, b)), geoFeatures: kolkataWater,
  landmarks: [
    { icon: 'howrah-bridge', name: { en: 'Howrah Bridge', bn: 'হাওড়া ব্রিজ', hi: 'हावड़ा ब्रिज' }, geo: [22.5851, 88.347], span: [[22.5862, 88.3432], [22.5843, 88.3498]] },
    { icon: 'victoria-memorial', name: { en: 'Victoria Memorial', bn: 'ভিক্টোরিয়া মেমোরিয়াল', hi: 'विक्टोरिया मेमोरियल' }, geo: [22.5448, 88.3426] },
  ],
  layout: {
    grid: 24,
    nodes: {
      liluah: [42.5, 67.17], belur_math: [45, 64.67],
      amta: [17.5, 68.5],
      bally: [42.5, 57.5],
      ballygunge: [49, 81.5],
      bandel: [55, 40.5],
      bangaon: [80.5, 36.5],
      barasat: [65, 49],
      barddhaman: [25, 29],
      baruipur: [58, 90.5],
      bidhannagar_road: [51.5, 71.5],
      budge_budge: [30.5, 80],
      canning: [74.5, 91],
      dankuni: [36.5, 55.5],
      diamond_harbour: [37.5, 98.5],
      digha: [19, 105],
      dum_dum: [52, 64.5],
      gede: [74, 18.5],
      goghat: [13, 47.5],
      haldia: [32.5, 101.5],
      hasnabad: [89.5, 68.5],
      howrah: [42.5, 72],
      kalinarayanpur: [66, 26.5],
      kalyani_main: [58, 34],
      kalyani_simanta: [55, 31.5],
      katwa: [36.5, 10.5],
      krishnanagar_city: [58.5, 24.5],
      lake_gardens: [46.5, 82.5],
      lalgola: [44.5, 2],
      majerhat: [42, 81],
      midnapore: [2, 72.5],
      naihati: [54.5, 35.5],
      namkhana: [42.5, 113],
      new_alipore: [43.5, 82],
      panskura: [15.5, 81],
      park_circus: [49, 79.5],
      rabindara_sarobar: [45, 82.5],
      ranaghat: [61, 27.5],
      saktigarh: [28.5, 29],
      santragachi: [37.5, 71],
      sealdah: [49, 76],
      seoraphuli: [44, 43.5],
      shalimar: [40, 76],
      sonarpur: [56.5, 87.5],
      tamluk: [21, 89],
    },
    runs: {
    },
  },
});
