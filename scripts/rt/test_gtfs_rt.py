#!/usr/bin/env python3
"""Tests of scripts/gtfs_rt.py. Offline: stored notice files and hand-written notices only.

    python3 scripts/rt/test_gtfs_rt.py            (needs protobuf: pip install -r scripts/rt/requirements.txt)

The first classes use a small hand-written index (INDEX below). TestAgainstExport builds the real index and the feeds
it is read from with `npx tsx scripts/rt_index.ts --feeds`, and checks every selector of every alert against those
feeds' own agency.txt, routes.txt and stops.txt; it is skipped when node is not installed.
"""
import csv, datetime as dt, glob, json, os, shutil, subprocess, sys, tempfile, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
import gtfs_rt                                                   # noqa: E402
import gtfs_realtime_pb2 as pb                                   # noqa: E402
from google.protobuf import json_format                          # noqa: E402

IST = dt.timezone(dt.timedelta(hours=5, minutes=30))
FIX = os.path.join(HERE, 'fixtures', 'published-2026-12-04')
def T(s): return dt.datetime.fromisoformat(s).replace(tzinfo=IST).timestamp()
def read_json(path):
    with open(path, encoding='utf-8') as f: return json.load(f)
def load(name): return read_json(os.path.join(FIX, name))

# A cut of what scripts/rt_index.ts writes, with the cases the tests need.
INDEX = {
    'chennai': {
        'agency': 'cmrl', 'lang': 'ta', 'feeds': ['chennai.json'], 'built': 'test',
        'agencies': {'cmrl': 'Chennai Metro Rail Limited', 'sr': 'Southern Railway'},
        'lines': {'blue': {'agency': 'cmrl', 'type': 1}, 'green': {'agency': 'cmrl', 'type': 1},
                  'yellow': {'agency': 'cmrl', 'type': 1}, 'mrts': {'agency': 'sr', 'type': 2}},
        'stops': {'thirumangalam': {'lines': ['green'], 'agencies': ['cmrl']},
                  'central': {'lines': ['blue', 'green'], 'agencies': ['cmrl']},
                  'guindy': {'lines': ['blue'], 'agencies': ['cmrl']},
                  'park_town': {'lines': ['mrts'], 'agencies': ['sr']}},
        'names': {'thirumangalam': [['thirumangalam', 0]], 'central': [['central', 0]], 'chennaicentral': [['central', 1]],
                  'guindy': [['guindy', 0]], 'parktown': [['park_town', 0]]},
    },
    'mumbai': {
        'agency': None, 'lang': 'mr', 'feeds': ['mumbai.json'], 'built': 'test',
        'agencies': {'mmopl': 'Mumbai Metro One Private Limited', 'mmmocl': 'Maha Mumbai Metro Operation Corporation Limited',
                     'mmrcl': 'Mumbai Metro Rail Corporation Limited', 'cidco': 'CIDCO (Navi Mumbai Metro)'},
        'lines': {'l1': {'agency': 'mmopl', 'type': 1}, '2a': {'agency': 'mmmocl', 'type': 1}, 'red': {'agency': 'mmmocl', 'type': 1},
                  'l3': {'agency': 'mmrcl', 'type': 1}, 'nm1': {'agency': 'cidco', 'type': 1}, 'mono': {'agency': 'mmmocl', 'type': 12}},
        'stops': {'mahalaxmi': {'lines': ['l3'], 'agencies': ['mmrcl']},
                  'sant_gadge_maharaj_chowk': {'lines': ['mono'], 'agencies': ['mmmocl']},
                  'andheri': {'lines': ['l1'], 'agencies': ['mmopl']}, 'andheri_west': {'lines': ['2a'], 'agencies': ['mmmocl']},
                  # two stations under one official name on different operators' lines (made up for the test)
                  'airport_t2_l3': {'lines': ['l3'], 'agencies': ['mmrcl']}, 'airport_t2_red': {'lines': ['red'], 'agencies': ['mmmocl']}},
        'names': {'mahalaxmi': [['mahalaxmi', 0], ['sant_gadge_maharaj_chowk', 1]], 'jacobcircle': [['sant_gadge_maharaj_chowk', 1]],
                  'andheri': [['andheri', 0]], 'andheriwest': [['andheri_west', 0]],
                  'airportt2': [['airport_t2_l3', 0], ['airport_t2_red', 0]]},
    },
    'bengaluru': {
        'agency': 'bmrcl', 'lang': 'kn', 'feeds': ['bengaluru.json'], 'built': 'test',
        'agencies': {'bmrcl': 'Bangalore Metro Rail Corporation Limited'},
        'lines': {c: {'agency': 'bmrcl', 'type': 1} for c in ('purple', 'green', 'yellow', 'pink')},
        'stops': {'majestic': {'lines': ['green', 'purple'], 'agencies': ['bmrcl']}}, 'names': {'majestic': [['majestic', 0]]},
    },
    'delhi': {
        'agency': 'dmrc', 'lang': 'hi', 'feeds': ['delhi.json', 'delhi-x.json'], 'built': 'test',
        'agencies': {'dmrc': 'Delhi Metro Rail Corporation', 'nmrc': 'Noida Metro Rail Corporation'},
        'lines': {'yellow': {'agency': 'dmrc', 'type': 1}, 'magenta': {'agency': 'dmrc', 'type': 1}, 'violet': {'agency': 'dmrc', 'type': 1},
                  'aqua': {'agency': 'nmrc', 'type': 1}},
        'stops': {s: {'lines': ['yellow'], 'agencies': ['dmrc']} for s in ('patel_chowk', 'central_secretariat', 'udyog_bhawan', 'lok_kalyan_marg')},
        'names': {'patelchowk': [['patel_chowk', 0]], 'centralsecretariat': [['central_secretariat', 0]], 'udyogbhawan': [['udyog_bhawan', 0]],
                  'lokkalyanmarg': [['lok_kalyan_marg', 0]]},
    },
}

def notice(**kw):
    n = {'id': '1', 'operator': 'CMRL', 'title': 'Service update', 'date': '2026-12-04', 'url': 'https://x.com/op/status/1',
         'kind': 'notice', 'affects': 'trains', 'lines': [], 'from': None, 'until': None, 'seenAt': '2026-12-04T10:00:00+05:30'}
    n.update(kw)
    return n

def make(city, notices, now, index=INDEX):
    """(alerts by entity id, report) for notices as the generator publishes them at `now`."""
    ents, rep = gtfs_rt.alerts(city, index[city], gtfs_rt.merge([{'notices': notices}]), T(now) if isinstance(now, str) else now)
    return {e.id: e.alert for e in ents}, rep

def sel(alert): return [json_format.MessageToDict(s, preserving_proto_field_name=True) for s in alert.informed_entity]
def tr(ts): return {t.language: t.text for t in ts.translation}

BMRCL_JATRE = notice(id='2128539393094996332', operator='BMRCL', seenAt='2026-12-03T22:48:32+05:30', date='2026-12-03',
                     title='ಬೆಂಗಳೂರು ಜಾತ್ರೆ ಪ್ರಯುಕ್ತ ನಮ್ಮ ಮೆಟ್ರೋ ಹೆಚ್ಚುವರಿ ರೈಲು ಸೇವೆಗಳು (ಡಿಸೆಂಬರ್ 4 ರಿಂದ 13, 2026ರವರೆಗೆ) / Namma Metro to Run Additional Train…',
                     text='ಬೆಂಗಳೂರು ಜಾತ್ರೆ ಪ್ರಯುಕ್ತ ನಮ್ಮ ಮೆಟ್ರೋ ಹೆಚ್ಚುವರಿ ರೈಲು ಸೇವೆಗಳು (ಡಿಸೆಂಬರ್ 4 ರಿಂದ 13, 2026ರವರೆಗೆ) / Namma Metro to Run Additional Train Services '
                          'during Bengaluru Jatre (4–13 December 2026. For details pl see the Media Release.')


class TestIds(unittest.TestCase):
    """Item 4: a selector names only what the static feed has."""

    def test_thirumangalam_is_the_open_green_line_station(self):
        a, rep = make('chennai', [notice(kind='closure', stations=['Thirumangalam Metro Station'], **{'from': '2026-12-04T09:00:00+05:30'})], '2026-12-04T10:30:00')
        self.assertEqual(sel(a['chennai-1']), [{'stop_id': 'thirumangalam'}])
        self.assertEqual(rep['dropped'], [])

    def test_mahalaxmi_in_a_line_3_notice_is_the_line_3_station(self):
        a, _ = make('mumbai', [notice(operator='MMRCL', kind='closure', lines=['l3'], stations=['Mahalaxmi'])], '2026-12-04T10:30:00')
        self.assertIn({'stop_id': 'mahalaxmi'}, sel(a['mumbai-1']))
        self.assertNotIn({'stop_id': 'sant_gadge_maharaj_chowk'}, sel(a['mumbai-1']))

    def test_mahalaxmi_with_no_line_is_the_station_of_that_name_not_the_alias(self):
        a, _ = make('mumbai', [notice(operator='MMRCL', kind='closure', stations=['Mahalaxmi'])], '2026-12-04T10:30:00')
        self.assertEqual(sel(a['mumbai-1']), [{'stop_id': 'mahalaxmi'}])

    def test_mahalaxmi_in_a_monorail_notice_is_the_monorail_station(self):
        a, _ = make('mumbai', [notice(operator='MMMOCL', kind='closure', lines=['mono'], stations=['Mahalaxmi'])], '2026-12-04T10:30:00')
        self.assertIn({'stop_id': 'sant_gadge_maharaj_chowk'}, sel(a['mumbai-1']))
        self.assertIn({'agency_id': 'mmmocl', 'route_id': 'mono', 'route_type': 12}, sel(a['mumbai-1']))

    def test_same_name_is_settled_by_the_operator(self):
        a, rep = make('mumbai', [notice(operator='MMRCL', kind='closure', stations=['Airport T2'])], '2026-12-04T10:30:00')
        self.assertEqual(sel(a['mumbai-1']), [{'stop_id': 'airport_t2_l3'}])

    def test_a_name_that_stays_ambiguous_is_left_out_and_reported(self):
        a, rep = make('mumbai', [notice(operator=None, kind='closure', lines=['l1'], stations=['Airport T2', 'Andheri'])], '2026-12-04T10:30:00')
        self.assertEqual(sel(a['mumbai-1']), [{'stop_id': 'andheri'}, {'agency_id': 'mmopl', 'route_id': 'l1', 'route_type': 1}])
        self.assertEqual([(d['selector'], d['value'], d['reason']) for d in rep['dropped']], [('stop', 'Airport T2', 'ambiguous_name')])

    def test_mumbai_notice_with_no_line_goes_to_the_operator_that_posted_it(self):
        for op, want in (('Mumbai Metro One', 'mmopl'), ('MMMOCL', 'mmmocl'), ('MMRCL', 'mmrcl')):
            a, _ = make('mumbai', [notice(operator=op)], '2026-12-04T10:30:00')
            self.assertEqual(sel(a['mumbai-1']), [{'agency_id': want}], op)

    def test_mumbai_notice_with_no_line_and_no_known_operator_never_names_mmr(self):
        for op in (None, 'Mumbai Metro', 'MMR', 'Some Other Body'):
            a, _ = make('mumbai', [notice(operator=op)], '2026-12-04T10:30:00')
            got = sel(a['mumbai-1'])
            self.assertTrue(got, op)
            for s in got:
                self.assertIn(s['agency_id'], INDEX['mumbai']['agencies'], op)
            self.assertEqual(sorted(s['agency_id'] for s in got), ['cidco', 'mmmocl', 'mmopl', 'mmrcl'], op)

    def test_a_line_not_in_the_feed_is_left_out_and_reported(self):
        a, rep = make('chennai', [notice(lines=['purple'], title='Purple Line trial runs begin')], '2026-12-04T10:30:00')
        self.assertEqual(sel(a['chennai-1']), [{'agency_id': 'cmrl'}])
        self.assertEqual([(d['selector'], d['value'], d['reason']) for d in rep['dropped']], [('route', 'purple', 'not_in_feed')])
        a, rep = make('chennai', [notice(lines=['purple', 'blue', 'red', 'orange'])], '2026-12-04T10:30:00')
        self.assertEqual(sel(a['chennai-1']), [{'agency_id': 'cmrl', 'route_id': 'blue', 'route_type': 1}])
        self.assertEqual(len(rep['dropped']), 3)

    def test_an_unknown_station_name_is_left_out_and_reported(self):
        a, rep = make('chennai', [notice(kind='closure', stations=['Guindy', 'Nowhere Nagar'])], '2026-12-04T10:30:00')
        self.assertEqual(sel(a['chennai-1']), [{'stop_id': 'guindy'}])
        self.assertEqual(rep['dropped'][0]['reason'], 'unknown_name')

    def test_route_selector_carries_the_routes_own_agency_and_type(self):
        a, _ = make('chennai', [notice(lines=['mrts'])], '2026-12-04T10:30:00')
        self.assertEqual(sel(a['chennai-1']), [{'agency_id': 'sr', 'route_id': 'mrts', 'route_type': 2}])

    def test_valid_refuses_what_the_feed_lacks(self):
        f = gtfs_rt.Feed(INDEX['mumbai'])
        self.assertFalse(f.valid({'agency_id': 'mmr'}))
        self.assertFalse(f.valid({'route_id': 'l4'}))
        self.assertFalse(f.valid({'stop_id': 'mahalaxmi:l3'}))
        self.assertFalse(f.valid({'agency_id': 'mmopl', 'route_id': 'l3'}))
        self.assertFalse(f.valid({}))
        self.assertTrue(f.valid({'agency_id': 'mmrcl', 'route_id': 'l3', 'route_type': 1}))

    def test_operator_names(self):
        f = gtfs_rt.Feed(INDEX['mumbai'])
        self.assertEqual(f.agency_of('Mumbai Metro One'), 'mmopl')
        self.assertEqual(f.agency_of('mmmocl'), 'mmmocl')
        self.assertIsNone(f.agency_of('Mumbai Metro'))            # three operators have those words
        self.assertIsNone(f.agency_of('MMR'))
        self.assertEqual(gtfs_rt.Feed({**INDEX['bengaluru'], 'agencies': {'hmr': 'L&T Metro Rail (Hyderabad) Limited'}}).agency_of('L&T Metro Hyderabad'), 'hmr')


class TestLanguage(unittest.TestCase):
    """M1: text is tagged with the language it is written in."""

    def test_kannada_and_english_in_one_post_are_two_translations(self):
        a, _ = make('bengaluru', [BMRCL_JATRE], '2026-12-04T11:36:00')
        a = a['bengaluru-2128539393094996332']
        h, d = tr(a.header_text), tr(a.description_text)
        self.assertEqual(set(h), {'en', 'kn'}); self.assertEqual(set(d), {'en', 'kn'})
        self.assertTrue(h['kn'].startswith('ಬೆಂಗಳೂರು ಜಾತ್ರೆ')); self.assertNotIn('Namma Metro', h['kn'])
        self.assertTrue(h['en'].startswith('Namma Metro to Run Additional Train Services during Bengaluru Jatre'))
        self.assertNotRegex(h['en'] + d['en'], '[ಀ-೿]')
        self.assertIn('For details pl see the Media Release.', d['en'])
        self.assertEqual(set(tr(a.url)), {'en', 'kn'})

    def test_a_post_only_in_kannada_is_kn(self):
        a, _ = make('bengaluru', [notice(operator='BMRCL', lang='kn', title='ಹಸಿರು ಮಾರ್ಗದಲ್ಲಿ ರೈಲು ಸೇವೆ ವಿಳಂಬವಾಗಿದೆ.',
                                         text='ಹಸಿರು ಮಾರ್ಗದಲ್ಲಿ ರೈಲು ಸೇವೆ ವಿಳಂಬವಾಗಿದೆ. ಪ್ರಯಾಣಿಕರು ಸಹಕರಿಸಬೇಕಾಗಿ ವಿನಂತಿ. #NammaMetro #BMRCL')], '2026-12-04T10:30:00')
        a = a['bengaluru-1']
        self.assertEqual(set(tr(a.header_text)), {'kn'}); self.assertEqual(set(tr(a.description_text)), {'kn'})

    def test_devanagari_is_marathi_in_mumbai_and_hindi_in_delhi(self):
        n = notice(operator='MMRCL', lang='mr', lines=['l3'], title='मेट्रो मार्ग ३ वरील सेवा उशिराने सुरू आहे.', text='मेट्रो मार्ग ३ वरील सेवा तांत्रिक कारणामुळे उशिराने सुरू आहे.')
        a, _ = make('mumbai', [n], '2026-12-04T10:30:00')
        self.assertEqual(set(tr(a['mumbai-1'].header_text)), {'mr'})
        a, _ = make('delhi', [dict(n, operator='DMRC', lines=['yellow'])], '2026-12-04T10:30:00')
        self.assertEqual(set(tr(a['delhi-1'].header_text)), {'hi'})

    def test_the_operators_tamil_post_is_ta_beside_the_english(self):
        n = [x for x in load('chennai.json')['notices'] if x.get('text_ta')][0]
        a, _ = make('chennai', [n], '2026-11-23T10:00:00')
        a = a[f"chennai-{n['id']}"]
        h, d = tr(a.header_text), tr(a.description_text)
        self.assertEqual(list(h), ['en', 'ta']); self.assertEqual(list(d), ['en', 'ta'])
        self.assertRegex(h['ta'], '[஀-௿]'); self.assertNotRegex(h['en'] + d['en'], '[஀-௿]')
        self.assertLessEqual(max(map(len, h.values())), 140)

    def test_an_english_heading_on_a_tamil_post_is_not_an_english_translation(self):
        t = 'Chennai Metro Rail Update:\nநீல வழித்தடத்தில் தொழில்நுட்பக் கோளாறு காரணமாக ரயில் சேவைகள் தாமதமாக இயங்குகின்றன. பயணிகள் ஒத்துழைக்க வேண்டுகிறோம்.'
        self.assertEqual(list(gtfs_rt.split_langs(t, 'hi')), ['ta'])

    def test_english_stays_en(self):
        for f in ('chennai.json', 'delhi-x.json'):
            for n in load(f)['notices']:
                h, d = gtfs_rt.texts({k: v for k, v in n.items() if not k.startswith('text_')}, 'hi')
                self.assertEqual((list(h), list(d)), (['en'], ['en']), n['id'])


class TestPeriods(unittest.TestCase):
    """M3, M7, M9: how long an alert lives, and the three period fields."""

    def test_stated_ranges(self):
        at = T('2026-12-03T22:48:00')
        day = lambda s: T(s + 'T00:00:00')
        for text, want in (
            ('Additional trains during Bengaluru Jatre (4–13 December 2026.', ('2026-12-04', '2026-12-14')),
            ('additional train services from 4 to 13 December 2026.', ('2026-12-04', '2026-12-14')),
            ('Extra trips from 5 to 7 Dec for the match', ('2026-12-05', '2026-12-08')),
            ('Extended hours December 4 to 13, 2026', ('2026-12-04', '2026-12-14')),
            ('Revised timings from 4th December to 13th December, 2026', ('2026-12-04', '2026-12-14')),
            ('Lift closed 04.12.2026 to 13.12.2026', ('2026-12-04', '2026-12-14')),
            ('Lift closed from 04-12-2026 (Friday) till 13-12-2026 (Sunday)', ('2026-12-04', '2026-12-14')),
            ('Special timings 28 Dec 2026 – 2 Jan 2027', ('2026-12-28', '2027-01-03')),
            ('Special timings 28 December to 2 January', ('2026-12-28', '2027-01-03')),
            ('Entry gate B closed till 13.12.2026', (None, '2026-12-14')),
            ('Entry gate B closed until 13th December', (None, '2026-12-14')),
        ):
            got = gtfs_rt.stated_period(text, at)
            self.assertEqual(got, (want[0] and day(want[0]), day(want[1])), text)
        for text in ('Trains every 5-10 minutes today', 'Delays since 5:15 PM today', 'Additional trains ran 4–13 November 2026',
                     'Normal services have resumed', 'Published 03.12.2026', 'New line by 4–13 December 2031'):
            self.assertIsNone(gtfs_rt.stated_period(text, at), text)
        self.assertEqual(gtfs_rt.stated_period('Extra trains on 6 December 2026 for the marathon', at, single_day=True), (day('2026-12-06'), day('2026-12-07')))
        self.assertIsNone(gtfs_rt.stated_period('Extra trains on 6 December 2026 for the marathon', at))

    def test_bmrcl_extra_trains_last_the_ten_days_they_say(self):
        eid = 'bengaluru-2128539393094996332'
        for now in ('2026-12-03T23:00:00', '2026-12-04T22:49:00', '2026-12-05T12:00:00', '2026-12-13T23:30:00'):
            a, _ = make('bengaluru', [BMRCL_JATRE], now)
            self.assertIn(eid, a, now)
        a, _ = make('bengaluru', [BMRCL_JATRE], '2026-12-14T00:01:00')
        self.assertNotIn(eid, a)
        a = make('bengaluru', [BMRCL_JATRE], '2026-12-05T12:00:00')[0][eid]
        rng = lambda r: [(p.start, p.end) for p in r]
        self.assertEqual(rng(a.impact_period), [(T('2026-12-04T00:00:00'), T('2026-12-14T00:00:00'))])
        self.assertEqual(rng(a.communication_period), [(T('2026-12-03T22:48:32'), T('2026-12-14T00:00:00'))])
        self.assertEqual(rng(a.active_period), rng(a.communication_period))

    def test_defaults_when_no_date_is_stated(self):
        n = notice(title='Token sales moved to the concourse', text='Token sales moved to the concourse.')
        self.assertIn('chennai-1', make('chennai', [n], '2026-12-05T09:59:00')[0])
        self.assertNotIn('chennai-1', make('chennai', [n], '2026-12-05T10:01:00')[0])
        d = notice(kind='disruption', title='Delays on the Blue Line', lines=['blue'], **{'from': '2026-12-04T10:00:00+05:30'})
        self.assertIn('chennai-1', make('chennai', [d], '2026-12-04T12:59:00')[0])
        self.assertNotIn('chennai-1', make('chennai', [d], '2026-12-04T13:01:00')[0])
        w = notice(title='Revised timings with effect from 10.12.2026', **{'from': '2026-12-10T00:00:00+05:30'})
        self.assertIn('chennai-1', make('chennai', [w], '2026-12-10T23:00:00')[0])
        self.assertNotIn('chennai-1', make('chennai', [w], '2026-12-11T00:01:00')[0])

    def test_a_closure_is_told_from_the_post_and_affects_its_stated_hours(self):
        n = notice(kind='closure', operator='DMRC', stations=['Patel Chowk'], seenAt='2026-12-04T10:00:00+05:30',
                   **{'from': '2026-12-04T21:00:00+05:30', 'until': '2026-12-05T18:00:00+05:30'})
        a = make('delhi', [n], '2026-12-04T10:30:00')[0]['delhi-1']
        self.assertEqual([(p.start, p.end) for p in a.impact_period], [(T('2026-12-04T21:00:00'), T('2026-12-05T18:00:00'))])
        self.assertEqual([(p.start, p.end) for p in a.communication_period], [(T('2026-12-04T10:00:00'), T('2026-12-05T18:00:00'))])
        self.assertNotIn('delhi-1', make('delhi', [n], '2026-12-05T18:00:01')[0])

    def test_impact_lies_inside_communication_and_active_repeats_it(self):
        seen = 0
        for f in sorted(glob.glob(os.path.join(FIX, '*.json'))):
            city = os.path.basename(f).split('.')[0].replace('-x', '')
            for n in read_json(f)['notices']:
                for a in make(city, [n], gtfs_rt.posted(n) + 60)[0].values():
                    seen += 1
                    c, i = a.communication_period[0], a.impact_period[0]
                    self.assertEqual((a.active_period[0].start, a.active_period[0].end), (c.start, c.end))
                    self.assertLessEqual(c.start, i.start)
                    self.assertTrue(not c.HasField('end') or (i.HasField('end') and i.end <= c.end))
        self.assertGreater(seen, 5)

    def test_an_all_clear_is_not_an_alert_and_ends_the_disruption(self):
        ns = load('delhi-x.json')['notices']
        dis = [n for n in ns if n.get('endedBy')][0]
        clear = [n for n in ns if str(n['id']) == str(dis['endedBy'])][0]
        during, _ = make('delhi', ns, gtfs_rt.ts(dis['from']) + 60)
        self.assertIn(f"delhi-{dis['id']}", during)
        after, rep = make('delhi', ns, gtfs_rt.posted(clear) + 60)
        self.assertNotIn(f"delhi-{dis['id']}", after); self.assertNotIn(f"delhi-{clear['id']}", after)
        self.assertGreaterEqual(rep['cleared'], 1)
        for a in list(during.values()) + list(after.values()):
            self.assertNotEqual(a.effect, pb.Alert.NO_EFFECT)


class TestContent(unittest.TestCase):
    """M6, M8, M12: description always there, causes, the second source."""

    def test_description_is_always_present(self):
        a = make('delhi', [notice(operator=None, kind='closure', title='SERVICE UPDATE', stations=['Patel Chowk', 'Udyog Bhawan'])], '2026-12-04T10:30:00')[0]['delhi-1']
        self.assertEqual(tr(a.header_text), {'en': 'SERVICE UPDATE'})
        self.assertEqual(tr(a.description_text), {'en': 'SERVICE UPDATE\nStations: Patel Chowk, Udyog Bhawan.'})
        a = make('chennai', [notice(title='Delays on the Blue Line', text='Delays on the Blue Line')], '2026-12-04T10:30:00')[0]['chennai-1']
        self.assertEqual(tr(a.description_text), {'en': 'Delays on the Blue Line'})
        a = make('chennai', [notice(title='', text=None)], '2026-12-04T10:30:00')[0]['chennai-1']
        self.assertTrue(tr(a.header_text)['en']); self.assertTrue(tr(a.description_text)['en'])
        for f in sorted(glob.glob(os.path.join(FIX, '*.json'))):
            city = os.path.basename(f).split('.')[0].replace('-x', '')
            for n in read_json(f)['notices']:
                for a in make(city, [n], gtfs_rt.posted(n) + 60)[0].values():
                    self.assertTrue(a.header_text.translation and a.description_text.translation)
                    self.assertEqual([t.language for t in a.header_text.translation], [t.language for t in a.description_text.translation])
                    self.assertTrue(all(t.text.strip() and t.language for t in list(a.header_text.translation) + list(a.description_text.translation)))

    def test_causes(self):
        for text, want in (('Namma Metro to Run Additional Train Services during Bengaluru Jatre', 'SPECIAL_EVENT'),
                           ('Extra trains for the IPL match at Chepauk', 'SPECIAL_EVENT'), ('Late trains after the concert', 'SPECIAL_EVENT'),
                           ('Karaga Utsav: extended hours', 'SPECIAL_EVENT'), ('Kadalekai Parishe habba special trains', 'SPECIAL_EVENT'),
                           ('Early start for the Chennai Marathon', 'SPECIAL_EVENT'),
                           ('Deepavali: evening peak service until 9 pm', 'HOLIDAY'), ('Republic Day parade: stations closed', 'HOLIDAY'),
                           ('Delay due to a technical issue', 'TECHNICAL_PROBLEM'), ('Delay due to a passenger on track', 'ACCIDENT'),
                           ('Heavy rain: services slowed', 'WEATHER'), ('Stations closed for security reasons', 'POLICE_ACTIVITY'),
                           ('Token sales moved', 'UNKNOWN_CAUSE'), ('Additional trains to match passenger demand', 'UNKNOWN_CAUSE'),
                           ('Lift at Stadium station is out of order', 'UNKNOWN_CAUSE'), ('In the event of a delay, tokens are refunded', 'UNKNOWN_CAUSE')):
            self.assertEqual(gtfs_rt.cause_of(text), want, text)
        a = make('bengaluru', [BMRCL_JATRE], '2026-12-05T12:00:00')[0]['bengaluru-2128539393094996332']
        self.assertEqual((a.cause, a.effect), (pb.Alert.SPECIAL_EVENT, pb.Alert.ADDITIONAL_SERVICE))

    def test_no_experimental_detail_fields(self):
        a = make('bengaluru', [BMRCL_JATRE], '2026-12-05T12:00:00')[0]['bengaluru-2128539393094996332']
        for f in ('cause_detail', 'effect_detail', 'image', 'tts_header_text'):
            self.assertFalse(a.HasField(f), f)


WEB = {'id': 544, 'title': 'SERVICE UPDATE', 'date': '2026-12-04', 'url': 'https://delhimetrorail.com/pages/en/service-update', 'kind': 'closure', 'mode': 'entry',
       'text': 'Due to security reasons, the entry and exit at the following metro stations will remain closed.', 'seenAt': '2026-12-04T19:10:00+05:30',
       'stations': ['Patel Chowk', 'Central Secretariat', 'Udyog Bhawan', 'Lok Kalyan Marg'], 'from': '2026-12-04T21:00:00+05:30', 'until': '2026-12-05T18:00:00+05:30'}
POST = {'id': '2128900000000000001', 'operator': 'DMRC', 'date': '2026-12-04', 'url': 'https://x.com/OfficialDMRC/status/2128900000000000001', 'kind': 'disruption',
        'title': 'Entry and exit at Patel Chowk, Central Secretariat, Udyog Bhawan and Lok Kalyan Marg metro stations closed for security reasons.',
        'text': 'Service Update\n\nEntry and exit at Patel Chowk, Central Secretariat, Udyog Bhawan and Lok Kalyan Marg metro stations closed for security reasons.',
        'affects': 'stations', 'lines': ['yellow'], 'from': '2026-12-04T19:02:00+05:30', 'until': None, 'seenAt': '2026-12-04T19:02:00+05:30'}

class TestMerge(unittest.TestCase):
    """M10, M12: one alert for an event two feeds tell, under an id that does not change."""

    def ids(self, feeds, now='2026-12-04T21:30:00'):
        ents, _ = gtfs_rt.alerts('delhi', INDEX['delhi'], gtfs_rt.merge(feeds), T(now))
        return {e.id: e.alert for e in ents}

    def test_the_id_is_the_first_seen_notices_whichever_is_kept(self):
        before = self.ids([{'notices': []}, {'notices': [POST]}], now='2026-12-04T19:05:00')
        self.assertEqual(list(before), ['delhi-2128900000000000001'])
        both = self.ids([{'notices': [WEB]}, {'notices': [POST]}])
        self.assertEqual(list(both), ['delhi-2128900000000000001'])              # the website's notice is kept (it lists the stations) …
        self.assertEqual(len([s for s in sel(both['delhi-2128900000000000001']) if 'stop_id' in s]), 4)
        self.assertEqual(list(self.ids([{'notices': [POST]}, {'notices': [WEB]}])), ['delhi-2128900000000000001'])   # … in either file order

    def test_website_first_keeps_the_websites_id(self):
        web = dict(WEB, seenAt='2026-12-04T18:55:00+05:30')
        self.assertEqual(list(self.ids([{'notices': [web]}, {'notices': []}])), ['delhi-544'])
        self.assertEqual(list(self.ids([{'notices': [web]}, {'notices': [POST]}])), ['delhi-544'])

    def test_a_revision_keeps_the_id_of_what_it_revises(self):
        rev = dict(WEB, id=545, title='SERVICE UPDATE - REVISED', revises=544, seenAt='2026-12-05T09:00:00+05:30', until='2026-12-05T22:00:00+05:30')
        self.assertEqual(list(self.ids([{'notices': [rev, WEB]}], now='2026-12-05T20:00:00')), ['delhi-544'])

    def test_the_other_sources_link_is_in_the_description(self):
        a = self.ids([{'notices': [WEB]}, {'notices': [POST]}])['delhi-2128900000000000001']
        self.assertEqual(tr(a.url), {'en': WEB['url']})
        self.assertIn('Also published at: ' + POST['url'], tr(a.description_text)['en'])

    def test_merge_does_not_change_its_input(self):
        feeds = [{'notices': [dict(WEB)]}, {'notices': [dict(POST)]}]
        snap = json.dumps(feeds, sort_keys=True)
        gtfs_rt.merge(feeds)
        self.assertEqual(json.dumps(feeds, sort_keys=True), snap)


class TestFiles(unittest.TestCase):
    """M2 and the files: header time, the .pb and its JSON twin, status.json."""

    def setUp(self):
        self.dir = tempfile.mkdtemp(prefix='gtfsrt-test-')
        gtfs_rt.LAST.clear(); gtfs_rt.LOGGED.clear()
        for f in glob.glob(os.path.join(FIX, '*.json')): shutil.copy(f, self.dir)
    def tearDown(self): shutil.rmtree(self.dir, ignore_errors=True)
    def read(self, city, name):
        with open(os.path.join(self.dir, 'rt', city, name), 'rb') as f: return f.read()
    def put(self, name, text):
        with open(os.path.join(self.dir, name), 'w', encoding='utf-8') as f: f.write(text)
    def status(self, city): return json.loads(self.read(city, 'status.json'))
    def feed(self, city):
        m = pb.FeedMessage(); m.ParseFromString(self.read(city, 'service_alerts.pb')); return m

    def test_header_timestamp_is_when_the_file_was_generated(self):
        now = T('2026-12-04T11:36:00')
        gtfs_rt.run(self.dir, INDEX, now)
        for city in INDEX:
            m = self.feed(city)
            self.assertTrue(m.IsInitialized())
            self.assertEqual((m.header.gtfs_realtime_version, m.header.incrementality, m.header.timestamp), ('2.0', pb.FeedHeader.FULL_DATASET, int(now)))
            self.assertEqual(self.status(city)['generated'], int(now))
        self.assertNotEqual(int(now), int(gtfs_rt.ts(load('bengaluru.json')['fetchedAt'])))
        gtfs_rt.run(self.dir, INDEX, now + 60)                        # nothing new in the sources: the time still moves
        self.assertEqual(self.feed('bengaluru').header.timestamp, int(now) + 60)

    def test_pb_decodes_and_json_is_the_same_message(self):
        gtfs_rt.run(self.dir, INDEX, T('2026-12-04T11:36:00'))
        n = 0
        for city in INDEX:
            m = self.feed(city)
            twin = json_format.Parse(self.read(city, 'service_alerts.json'), pb.FeedMessage())
            self.assertEqual(m, twin, city)
            n += len(m.entity)
            for e in m.entity:
                self.assertTrue(e.HasField('alert') and e.alert.informed_entity)
        self.assertEqual(self.feed('bengaluru').entity[0].id, 'bengaluru-2128539393094996332')
        self.assertGreaterEqual(n, 1)

    def test_entity_ids_are_the_same_on_the_next_poll(self):
        gtfs_rt.run(self.dir, INDEX, T('2026-12-03T18:40:00')); a = [e.id for e in self.feed('bengaluru').entity]
        gtfs_rt.run(self.dir, INDEX, T('2026-12-03T18:41:00')); b = [e.id for e in self.feed('bengaluru').entity]
        self.assertEqual(a, b); self.assertTrue(a)

    def test_status_is_written_when_there_are_no_alerts(self):
        now = T('2026-12-04T11:36:00')
        gtfs_rt.run(self.dir, INDEX, now)
        s = self.status('mumbai')
        self.assertEqual((s['alerts'], s['generated'], s['ok'], s['feed_written']), (0, int(now), True, True))
        self.assertEqual(s['sources'], [{'file': 'mumbai.json', 'ok': True, 'last_ok': int(now), 'fetched_at': int(T('2026-12-04T10:24:46')), 'notices': 0}])
        self.assertEqual(len(self.feed('mumbai').entity), 0)

    def test_status_says_so_when_a_source_is_missing_or_unreadable(self):
        os.remove(os.path.join(self.dir, 'mumbai.json'))
        self.put('delhi-x.json', '{"notices": [')
        now = T('2026-12-04T11:36:00')
        gtfs_rt.run(self.dir, INDEX, now)
        s = self.status('mumbai')
        self.assertEqual((s['generated'], s['ok'], s['feed_written'], s['alerts']), (int(now), False, False, None))
        self.assertEqual((s['sources'][0]['ok'], s['sources'][0]['last_ok']), (False, None))
        self.assertIn('FileNotFoundError', s['sources'][0]['error'])
        self.assertFalse(os.path.exists(os.path.join(self.dir, 'rt', 'mumbai', 'service_alerts.pb')))     # no feed that would say "no alerts"
        d = self.status('delhi')
        self.assertEqual((d['ok'], d['feed_written']), (False, True))
        self.assertEqual([x['ok'] for x in d['sources']], [True, False])

    def test_a_source_that_goes_missing_keeps_its_notices_and_its_last_good_time(self):
        t0 = T('2026-12-03T18:40:00')
        gtfs_rt.run(self.dir, INDEX, t0)
        had = [e.id for e in self.feed('bengaluru').entity]
        self.assertIn('bengaluru-2128475135799910610', had)                # the Green Line delay of 3 Dec, 18:33
        os.remove(os.path.join(self.dir, 'bengaluru.json'))
        gtfs_rt.run(self.dir, INDEX, t0 + 60)
        s = self.status('bengaluru')
        self.assertEqual((s['generated'], s['ok'], s['sources'][0]['ok'], s['sources'][0]['last_ok']), (int(t0) + 60, False, False, int(t0)))
        self.assertEqual([e.id for e in self.feed('bengaluru').entity], had)
        self.assertEqual(self.feed('bengaluru').header.timestamp, int(t0) + 60)
        gtfs_rt.LAST.clear()                                          # the process restarted meanwhile: last_ok comes from status.json
        gtfs_rt.run(self.dir, INDEX, t0 + 120)
        s = self.status('bengaluru')
        self.assertEqual((s['feed_written'], s['sources'][0]['last_ok']), (False, int(t0)))
        self.assertEqual(self.feed('bengaluru').header.timestamp, int(t0) + 60)     # the old file stays, its age visible

    def test_status_counts_what_was_left_out(self):
        f = load('chennai.json'); f['notices'] = [notice(lines=['purple'], seenAt='2026-12-04T11:00:00+05:30')]
        self.put('chennai.json', json.dumps(f))
        gtfs_rt.run(self.dir, INDEX, T('2026-12-04T11:36:00'))
        s = self.status('chennai')
        self.assertEqual((s['alerts'], s['dropped_selectors']), (1, 1))
        self.assertEqual(s['dropped'][0]['value'], 'purple')
        self.assertEqual(sel(self.feed('chennai').entity[0].alert), [{'agency_id': 'cmrl'}])


class TestBindings(unittest.TestCase):
    """Item 7: the official bindings, generated from a pinned proto; nothing written by hand."""

    def test_the_proto_is_the_pinned_one(self):
        import hashlib
        with open(os.path.join(HERE, 'gtfs-realtime.proto'), 'rb') as f: digest = hashlib.sha256(f.read()).hexdigest()
        with open(os.path.join(HERE, 'PROTO_VERSION'), encoding='utf-8') as f: pinned = f.read()
        self.assertIn(f'sha256: {digest}', pinned)
        self.assertRegex(pinned, r'repository commit: [0-9a-f]{40}')

    def test_the_bindings_are_what_protoc_generates_from_it(self):
        protoc = shutil.which('protoc')
        if not protoc: self.skipTest('protoc is not installed')
        with open(os.path.join(HERE, 'gtfs_realtime_pb2.py'), encoding='utf-8') as f: have = f.read()
        want_version = __import__('re').search(r'# Protobuf Python Version: (\S+)', have).group(1)
        d = tempfile.mkdtemp(prefix='gtfsrt-protoc-')
        try:
            subprocess.run([protoc, f'--proto_path={HERE}', f'--python_out={d}', 'gtfs-realtime.proto'], check=True)
            with open(os.path.join(d, 'gtfs_realtime_pb2.py'), encoding='utf-8') as f: fresh = f.read()
        finally: shutil.rmtree(d, ignore_errors=True)
        if f'# Protobuf Python Version: {want_version}' not in fresh: self.skipTest('a different protoc than the one the bindings were generated with')
        self.assertEqual(have, fresh)

    def test_the_bindings_have_the_current_fields(self):
        f = pb.Alert.DESCRIPTOR.fields_by_name
        self.assertEqual((f['active_period'].number, f['communication_period'].number, f['impact_period'].number), (1, 2, 3))
        self.assertEqual(pb.Alert.Cause.Value('SPECIAL_EVENT'), 13)
        self.assertEqual(pb.DESCRIPTOR.package, 'transit_realtime')

    def test_the_generator_has_no_encoder_of_its_own(self):
        with open(gtfs_rt.__file__, encoding='utf-8') as f: src = f.read()
        for word in ('_varint', 'struct.pack', 'def encode', 'f_msg'):
            self.assertNotIn(word, src)
        self.assertIn('SerializeToString', src)

    def test_runtime_versions_agree(self):
        import re
        def read(*p):
            with open(os.path.join(os.path.dirname(os.path.dirname(HERE)), *p), encoding='utf-8') as f: return f.read()
        req = re.search(r'^protobuf==(\S+)', read('scripts', 'rt', 'requirements.txt'), re.M).group(1)
        self.assertIn(f'ARG PROTOBUF={req}', read('deploy', 'gtfsrt.Dockerfile'))
        compose = read('deploy', 'docker-compose.yml')
        self.assertIn(f'PROTOBUF: "{req}"', compose); self.assertIn(f'image: india-metro-gtfsrt:protobuf-{req}', compose)
        gen = re.search(r'# Protobuf Python Version: (\S+)', read('scripts', 'rt', 'gtfs_realtime_pb2.py')).group(1)
        self.assertGreaterEqual(tuple(map(int, req.split('.'))), tuple(map(int, gen.split('.'))))
        self.assertIn('rt/gtfs_realtime_pb2.py', read('deploy.sh'))


NPX = shutil.which('npx')

@unittest.skipUnless(NPX, 'node is not installed: the real index and feeds cannot be built')
class TestAgainstExport(unittest.TestCase):
    """The real index (scripts/rt_index.ts) and the static feeds it is read from (scripts/gtfs_export.ts)."""

    @classmethod
    def setUpClass(cls):
        cls.dir = tempfile.mkdtemp(prefix='gtfsrt-export-')
        root = os.path.dirname(os.path.dirname(HERE))
        r = subprocess.run([NPX, 'tsx', 'scripts/rt_index.ts', os.path.join(cls.dir, 'index.json'), '--feeds', os.path.join(cls.dir, 'feeds')],
                           cwd=root, capture_output=True, text=True)
        if r.returncode: raise RuntimeError('rt_index.ts failed:\n' + r.stderr[-2000:])
        cls.index = read_json(os.path.join(cls.dir, 'index.json'))
        cls.static = {}
        for city in cls.index:
            def t(name):
                with open(os.path.join(cls.dir, 'feeds', city, name), encoding='utf-8', newline='') as f: return list(csv.DictReader(f))
            cls.static[city] = {'agency': {r['agency_id'] for r in t('agency.txt')},
                                'routes': {r['route_id']: (r['agency_id'], int(r['route_type'])) for r in t('routes.txt')},
                                'stops': {r['stop_id']: r.get('location_type') or '0' for r in t('stops.txt')}}
    @classmethod
    def tearDownClass(cls): shutil.rmtree(cls.dir, ignore_errors=True)

    def check(self, city, alert, what=''):
        st = self.static[city]
        self.assertTrue(alert.informed_entity, what)
        for s in alert.informed_entity:
            if s.HasField('agency_id'): self.assertIn(s.agency_id, st['agency'], what)
            if s.HasField('stop_id'):
                self.assertIn(s.stop_id, st['stops'], what); self.assertIn(st['stops'][s.stop_id], ('0', '1'), what)
            if s.HasField('route_id'):
                self.assertIn(s.route_id, st['routes'], what)
                self.assertEqual(st['routes'][s.route_id], (s.agency_id, s.route_type), what)

    def test_five_cities(self):
        self.assertEqual(sorted(self.index), ['bengaluru', 'chennai', 'delhi', 'hyderabad', 'mumbai'])

    def test_the_index_holds_only_what_the_feed_holds(self):
        for city, ix in self.index.items():
            st = self.static[city]
            self.assertEqual(set(ix['lines']), set(st['routes']), city)
            self.assertEqual({k: (v['agency'], v['type']) for k, v in ix['lines'].items()}, st['routes'], city)
            self.assertEqual(set(ix['agencies']), st['agency'], city)
            self.assertLessEqual(set(ix['stops']), set(st['stops']), city)
            self.assertTrue(all(st['stops'][s] in ('0', '1') for s in ix['stops']), city)
            self.assertLessEqual({c[0] for v in ix['names'].values() for c in v}, set(ix['stops']), city)
            self.assertTrue(ix['agency'] is None or ix['agency'] in st['agency'], city)
            self.assertTrue(all(set(v['lines']) <= set(st['routes']) for v in ix['stops'].values()), city)
        self.assertNotIn('purple', self.index['chennai']['lines'])
        self.assertNotIn('mmr', self.index['mumbai']['agencies'])
        self.assertIsNone(self.index['mumbai']['agency'])

    def test_thirumangalam(self):
        self.assertEqual(self.index['chennai']['names']['thirumangalam'], [['thirumangalam', 0]])
        a, rep = make('chennai', [notice(kind='closure', stations=['Thirumangalam'])], '2026-12-04T10:30:00', self.index)
        self.assertEqual(sel(a['chennai-1']), [{'stop_id': 'thirumangalam'}])
        self.check('chennai', a['chennai-1'])

    def test_mahalaxmi(self):
        a, _ = make('mumbai', [notice(operator='MMRCL', kind='closure', lines=['l3'], stations=['Mahalaxmi'])], '2026-12-04T10:30:00', self.index)
        self.assertEqual(sel(a['mumbai-1']), [{'stop_id': 'mahalaxmi'}, {'agency_id': 'mmrcl', 'route_id': 'l3', 'route_type': 1}])
        self.check('mumbai', a['mumbai-1'])
        a, _ = make('mumbai', [notice(operator='MMRCL', kind='closure', stations=['Mahalaxmi'])], '2026-12-04T10:30:00', self.index)
        self.assertEqual(sel(a['mumbai-1']), [{'stop_id': 'mahalaxmi'}])

    def test_monorail_alerts_resolve(self):
        if 'mono' not in self.index['mumbai']['lines']: self.skipTest('the export has no monorail route')
        self.assertEqual(self.index['mumbai']['lines']['mono']['type'], 12)
        a, rep = make('mumbai', [notice(operator='MMMOCL', kind='closure', lines=['mono'], stations=['Mahalaxmi', 'Chembur', 'Wadala Depot'])], '2026-12-04T10:30:00', self.index)
        self.assertIn({'stop_id': 'sant_gadge_maharaj_chowk'}, sel(a['mumbai-1']))
        self.assertEqual(rep['dropped'], [])
        self.check('mumbai', a['mumbai-1'])

    def test_mumbai_notice_with_no_line(self):
        for op in ('Mumbai Metro One', 'MMMOCL', 'MMRCL', None, 'Mumbai Metro'):
            a, _ = make('mumbai', [notice(operator=op)], '2026-12-04T10:30:00', self.index)
            self.check('mumbai', a['mumbai-1'], op)
            self.assertNotIn('mmr', [s['agency_id'] for s in sel(a['mumbai-1'])])
        a, _ = make('mumbai', [notice(operator='Mumbai Metro One')], '2026-12-04T10:30:00', self.index)
        self.assertEqual(sel(a['mumbai-1']), [{'agency_id': 'mmopl'}])
        a, _ = make('hyderabad', [notice(operator='L&T Metro Hyderabad')], '2026-12-04T10:30:00', self.index)
        self.assertEqual(sel(a['hyderabad-1']), [{'agency_id': 'hmr'}])

    def test_lines_not_open_are_left_out(self):
        for city, line in (('chennai', 'purple'), ('chennai', 'red'), ('bengaluru', 'blue'), ('delhi', 'golden')):
            a, rep = make(city, [notice(operator=None, lines=[line])], '2026-12-04T10:30:00', self.index)
            self.assertEqual([d['value'] for d in rep['dropped']], [line], (city, line))
            self.check(city, a[f'{city}-1'], (city, line))
            self.assertFalse(any('route_id' in s for s in sel(a[f'{city}-1'])))

    def test_every_selector_of_every_stored_notice_resolves(self):
        n_alerts = n_sel = 0
        feeds = {}
        for f in sorted(glob.glob(os.path.join(FIX, '*.json'))) + [os.path.join(os.path.dirname(os.path.dirname(HERE)), 'public', 'service', 'delhi.json')]:
            feeds.setdefault(os.path.basename(f).split('.')[0].replace('-x', ''), []).append(read_json(f))
        # every line and every station of the feed named once, and the notices above
        for city, ix in self.index.items():
            names = [k for k, v in ix['names'].items()]
            extra = [notice(id=f'all-lines', operator=None, lines=list(ix['lines']) + ['purple', 'nope']),
                     notice(id=f'all-stations', operator=None, kind='closure', stations=names)]
            feeds.setdefault(city, []).append({'notices': extra})
        for city, fs in feeds.items():
            merged_all = [n for f in fs for n in f['notices']]
            for n in merged_all:
                ents, _ = gtfs_rt.alerts(city, self.index[city], gtfs_rt.merge(fs), (gtfs_rt.ts(n.get('from')) or gtfs_rt.posted(n)) + 60)
                for e in ents:
                    n_alerts += 1; n_sel += len(e.alert.informed_entity)
                    self.check(city, e.alert, (city, e.id))
        self.assertGreater(n_alerts, 20); self.assertGreater(n_sel, 500)
        print(f'\n  {n_alerts} alerts, {n_sel} selectors, all in the exported feeds', file=sys.stderr)


if __name__ == '__main__':
    unittest.main(verbosity=1)
