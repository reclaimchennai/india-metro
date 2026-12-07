"""
Chennai suburban railway (Southern Railway EMUs) from the Chennai One / CUMTA suburban GTFS
→ src/suburban/chennai.data.ts (the suburban map, maps.reclaimchennai.city/suburban): the lines' station orders, the stations not already on the
metro map, every train stop by stop, running times and distances, and the track between each
pair of stations (for the geographic view).

Every line takes Southern Railway's timetable from 1 Nov 2026: see OFFICIAL below.
Sources (Reclaim Chennai's extracts of the CUMTA Chennai One app, ~/Desktop/projects/chennai_one):
- dataset/cumta_20260202/suburban: the raw feed; times, days of running, every stop including
  both termini (the cleaned copy drops the last stop of many trains);
- dataset/gtfs_clean/suburban: station positions and track shapes.
The feed ends at the CUMTA boundary (Arakkonam, Arambakkam): the Tiruttani and Sullurpeta ends
(Tiruttani; Tada, Akkampeta, Sullurpeta) are added with RailRadar's running times (EXTRA below),
positions from OpenStreetMap. Ichchiputtur is left out: the Tiruttani EMUs do not call there.

The MRTS keeps its own timetable (scripts/mrts_gtfs.py); its tracks are written here too.
Lines (ids in chennai.ts):
  south  Chennai Beach – Tambaram – Chengalpattu
  sw     Chengalpattu – Kanchipuram – Arakkonam
  west   Chennai Central – Avadi – Tiruvallur – Arakkonam – Tiruttani
  north  Chennai Central – Ennore – Ponneri – Gummidipoondi – Sullurpeta
  beach_west / beach_north   Chennai Beach – Royapuram – Washermanpet, on to the West line at
         Vyasarpadi Jeeva and the North line at Korukkupet (drawn as those lines)
A train that runs across lines (Beach–Avadi, Gummidipoondi–Chengalpattu) is split into a piece on
each line; the pieces meet at the junction, where the change is the same train running on.
"""
import collections, csv, json, math, os, re, statistics

HOME = os.path.expanduser('~/Desktop/projects/chennai_one/dataset')
RAW = os.path.join(HOME, 'cumta_20260202', 'suburban')
CLEAN = os.path.join(HOME, 'gtfs_clean', 'suburban')
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'src', 'suburban', 'chennai.data.ts')

# code → (id, en, ta, hi[, extra names]). Ids already on the map (metro stations, the MRTS, planned
# metro stations) are reused: the suburban stop becomes part of that station.
ST = {
    'MSB': ('chennai_beach',), 'MSF': ('chennai_fort',), 'MPK': ('central',), 'MAS': ('central',),
    'MS': ('egmore',), 'MSC': ('chetpet',), 'MKK': ('kodambakkam',), 'SP': ('saidapet',), 'GDY': ('guindy',),
    'STM': ('st_thomas_mount',), 'MN': ('meenambakkam',), 'TLM': ('airport',),
    'PER': ('perambur',), 'VLK': ('villivakkam',), 'WST': ('washermenpet',), 'WCN': ('wimco_nagar',),
    # beside stations of planned metro lines (src/cities/planned.ts), which stand on the main road
    'PV': ('pallavaram_rly', 'Pallavaram', 'பல்லாவரம்', 'पल्लावरम'),
    'CMP': ('chromepet_rly', 'Chromepet', 'குரோம்பேட்டை', 'क्रोमपेट'),
    'TBM': ('tambaram_rly', 'Tambaram', 'தாம்பரம்', 'तांबरम'),
    'PRGL': ('perungalathur_rly', 'Perungalathur', 'பெருங்களத்தூர்', 'पेरुंगलत्तूर'),
    'VDR': ('vandalur_rly', 'Vandalur', 'வண்டலூர்', 'वंडलूर'),
    'CGL': ('chengalpattu_rly', 'Chengalpattu', 'செங்கல்பட்டு', 'चेंगलपट्टु', 'Chengalpattu Junction'),
    'ABU': ('ambattur_rly', 'Ambattur', 'அம்பத்தூர்', 'अंबत्तूर'),
    'TMVL': ('thirumullaivoyal_rly', 'Thirumullaivoyal', 'திருமுல்லைவாயல்', 'तिरुमुल्लैवायल', 'Tirumullaivayil'),
    'AVD': ('avadi_rly', 'Avadi', 'ஆவடி', 'आवडी'),
    'HC': ('hindu_college_rly', 'Hindu College', 'இந்துக் கல்லூரி', 'हिंदू कॉलेज'),
    'PAB': ('pattabiram_rly', 'Pattabiram', 'பட்டாபிராம்', 'पट्टाभिराम'),
    # MRTS (tracks only)
    'MPKT': ('central',), 'MCPT': ('chintadripet',), 'MCPK': ('chepauk',), 'MTCN': ('thiruvallikeni',), 'MLHS': ('lighthouse',),
    'MKAK': ('mundakakanni_amman_koil',), 'MTMY': ('thirumayilai',), 'MNDY': ('mandaveli',), 'GWYR': ('greenways_road_mrts',),
    'KTPM': ('kotturpuram',), 'KTBR': ('kasturba_nagar',), 'INDR': ('indira_nagar',), 'TYMR': ('thiruvanmiyur',),
    'TRMN': ('taramani_mrts',), 'PRGD': ('perungudi_mrts',), 'VLCY': ('velachery',), 'PUZHUTHIVAKKAM': ('puzhuthivakkam',),
    # South
    'NBK': ('nungambakkam_rly', 'Nungambakkam', 'நுங்கம்பாக்கம்', 'नुंगमबक्कम'),
    'MBM': ('mambalam', 'Mambalam', 'மாம்பலம்', 'मांबलम'),
    'PZA': ('palavanthangal', 'Palavanthangal', 'பழவந்தாங்கல்', 'पलवंतांगल'),
    'TBMS': ('tambaram_sanatorium', 'Tambaram Sanatorium', 'தாம்பரம் சானடோரியம்', 'तांबरम सैनेटोरियम'),
    'KLBK': ('kilambakkam_rly', 'Kilambakkam', 'கிளாம்பாக்கம்', 'किलांबक्कम'),
    'UPM': ('urapakkam', 'Urapakkam', 'ஊரப்பாக்கம்', 'ऊरपक्कम'),
    'GI': ('guduvancheri', 'Guduvancheri', 'கூடுவாஞ்சேரி', 'गुडुवांचेरी'),
    'POTI': ('potheri', 'Potheri', 'பொத்தேரி', 'पोत्तेरी'),
    'CTM': ('kattankulathur', 'Kattankulathur', 'காட்டாங்கொளத்தூர்', 'कट्टनकुलत्तूर'),
    'MMNK': ('maraimalai_nagar', 'Maraimalai Nagar', 'மறைமலை நகர்', 'मरैमलै नगर'),
    'SKL': ('singaperumal_koil', 'Singaperumal Koil', 'சிங்கப்பெருமாள் கோவில்', 'सिंगपेरुमाल कोइल'),
    'PWU': ('paranur', 'Paranur', 'பரனூர்', 'परनूर'),
    # South West
    'RDY': ('reddipalayam', 'Reddipalayam', 'ரெட்டிப்பாளையம்', 'रेड्डिपालयम'),
    'VB': ('villiyambakkam', 'Villiyambakkam', 'வில்லியம்பாக்கம்', 'विल्लियमबक्कम'),
    'PALR': ('palur', 'Palur', 'பாலூர்', 'पालूर'),
    'PYV': ('palayaseevaram', 'Palayaseevaram', 'பழையசீவரம்', 'पलैयासीवरम'),
    'WJ': ('walajabad', 'Walajabad', 'வாலாஜாபாத்', 'वालाजाबाद'),
    'NTT': ('nathapettai', 'Nathapettai', 'நத்தப்பேட்டை', 'नत्तपेट्टै'),
    'CJE': ('kanchipuram_east', 'Kanchipuram East', 'காஞ்சிபுரம் கிழக்கு', 'कांचीपुरम ईस्ट'),
    'CJ': ('kanchipuram', 'Kanchipuram', 'காஞ்சிபுரம்', 'कांचीपुरम'),
    'TMLP': ('tirumalpur', 'Tirumalpur', 'திருமால்பூர்', 'तिरुमालपुर'),
    'TKO': ('takkolam', 'Takkolam', 'தக்கோலம்', 'तक्कोलम'),
    'AJJ': ('arakkonam', 'Arakkonam', 'அரக்கோணம்', 'अरक्कोणम', 'Arakkonam Junction'),
    # West
    'BBQ': ('basin_bridge', 'Basin Bridge', 'பேசின் பிரிட்ஜ்', 'बेसिन ब्रिज', 'Basin Bridge Junction'),
    'VJM': ('vyasarpadi_jeeva', 'Vyasarpadi Jeeva', 'வியாசர்பாடி ஜீவா', 'व्यासरपाडी जीवा'),
    'PCW': ('perambur_carriage_works', 'Perambur Carriage Works', 'பெரம்பூர் கேரேஜ் ஒர்க்ஸ்', 'पेरम्बूर कैरिज वर्क्स'),
    'PEW': ('perambur_loco_works', 'Perambur Loco Works', 'பெரம்பூர் லோகோ ஒர்க்ஸ்', 'पेरम्बूर लोको वर्क्स'),
    'KOTR': ('korattur', 'Korattur', 'கொரட்டூர்', 'कोरट्टूर'),
    'PVM': ('pattaravakkam', 'Pattaravakkam', 'பட்டரவாக்கம்', 'पट्टरवाक्कम'),
    'ANNR': ('annanur', 'Annanur', 'அண்ணனூர்', 'अन्नानूर'),
    'NEC': ('nemilicherry', 'Nemilicherry', 'நெமிலிச்சேரி', 'नेमिलिचेरी'),
    'TI': ('tiruninravur', 'Tiruninravur', 'திருநின்றவூர்', 'तिरुनिन्रवूर'),
    'VEU': ('veppampattu', 'Veppampattu', 'வேப்பம்பட்டு', 'वेप्पमपट्टु'),
    'SVR': ('sevvapet_road', 'Sevvapet Road', 'செவ்வாப்பேட்டை சாலை', 'सेव्वापेट रोड'),
    'PTLR': ('putlur', 'Putlur', 'புட்லூர்', 'पुटलूर'),
    'TRL': ('tiruvallur', 'Tiruvallur', 'திருவள்ளூர்', 'तिरुवल्लूर'),
    'EGT': ('egattur', 'Egattur', 'ஏகாட்டூர்', 'एकाट्टूर'),
    'KBT': ('kadambattur', 'Kadambattur', 'கடம்பத்தூர்', 'कडंबत्तूर'),
    'SPAM': ('senji_panambakkam', 'Senji Panambakkam', 'செஞ்சி பானம்பாக்கம்', 'सेंजी पानमबक्कम'),
    'MAF': ('manavur', 'Manavur', 'மணவூர்', 'मनवूर'),
    'TO': ('tiruvalangadu', 'Tiruvalangadu', 'திருவாலங்காடு', 'तिरुवालंगाडु'),
    'MSU': ('mosur', 'Mosur', 'மோசூர்', 'मोसूर'),
    'PLMG': ('puliyamangalam', 'Puliyamangalam', 'புளியமங்கலம்', 'पुलियमंगलम'),
    'TRT': ('tiruttani', 'Tiruttani', 'திருத்தணி', 'तिरुत्तणि'),
    # North
    'RPM': ('royapuram', 'Royapuram', 'ராயபுரம்', 'रायपुरम'),
    'KOK': ('korukkupet', 'Korukkupet', 'கொருக்குப்பேட்டை', 'कोरुक्कुपेट'),
    'TNP': ('tondiarpet_rly', 'Tondiarpet', 'தண்டையார்பேட்டை', 'तोंडियारपेट'),
    'VOC': ('voc_nagar', 'VOC Nagar', 'வ.உ.சி. நகர்', 'वीओसी नगर'),
    'TVT': ('tiruvottiyur_rly', 'Tiruvottiyur', 'திருவொற்றியூர்', 'तिरुवोट्रियूर'),
    'KAVM': ('kathivakkam', 'Kathivakkam', 'கத்திவாக்கம்', 'कत्तिवाक्कम'),
    'ENR': ('ennore', 'Ennore', 'எண்ணூர்', 'एन्नोर'),
    'AIPP': ('athipattu_pudunagar', 'Athipattu Pudunagar', 'அத்திப்பட்டு புதுநகர்', 'अत्तिपट्टु पुदुनगर'),
    'AIP': ('athipattu', 'Athipattu', 'அத்திப்பட்டு', 'अत्तिपट्टु'),
    'NPKM': ('nandiambakkam', 'Nandiambakkam', 'நந்தியம்பாக்கம்', 'नंदियमबक्कम'),
    'MJR': ('minjur', 'Minjur', 'மீஞ்சூர்', 'मीन्जूर'),
    'APB': ('anuppambattu', 'Anuppambattu', 'அனுப்பம்பட்டு', 'अनुप्पमपट्टु'),
    'PON': ('ponneri', 'Ponneri', 'பொன்னேரி', 'पोन्नेरी'),
    'KVP': ('kavaraipettai', 'Kavaraipettai', 'கவரைப்பேட்டை', 'कवरैप्पेट्टै'),
    'GPD': ('gummidipoondi', 'Gummidipoondi', 'கும்மிடிப்பூண்டி', 'गुम्मिडिपूंडी', 'Gummidipundi'),
    'ELR': ('elavur', 'Elavur', 'எளாவூர்', 'एलावूर'),
    'AKM': ('arambakkam', 'Arambakkam', 'ஆரம்பாக்கம்', 'आरमबक्कम'),
    'TADA': ('tada', 'Tada', 'தடா', 'ताडा', None, 'తడ'),
    'AKAT': ('akkampeta', 'Akkampeta', 'அக்கம்பேட்டை', 'अक्कमपेटा', None, 'అక్కంపేట'),
    'SPE': ('sullurpeta', 'Sullurpeta', 'சூளூர்பேட்டை', 'सूल्लूरपेटा', 'Sullurupeta', 'సూళ్లూరుపేట'),
}
# Beyond the feed: OpenStreetMap positions and minutes from the previous station (RailRadar's timetable: trains 43501/2, 42401/2)
EXTRA = {'TRT': (13.17929, 79.61218, 'AJJ', 22),
         'TADA': (13.58854, 80.03608, 'AKM', 8), 'AKAT': (13.64876, 80.0185, 'TADA', 7), 'SPE': (13.69685, 80.01862, 'AKAT', 6)}
EXTEND = {'TRT': ['TRT'], 'SPE': ['TADA', 'AKAT', 'SPE']}  # route terminus → stops added beyond the feed's end

LINES = {
    'south': 'MSB MSF MPK MS MSC NBK MKK MBM SP GDY STM PZA MN TLM PV CMP TBMS TBM PRGL VDR KLBK UPM GI POTI CTM MMNK SKL PWU CGL',
    'sw': 'CGL RDY VB PALR PYV WJ NTT CJE CJ TMLP TKO AJJ',
    'west': 'MAS BBQ VJM PER PCW PEW VLK KOTR PVM ABU TMVL ANNR AVD HC PAB NEC TI VEU SVR PTLR TRL EGT KBT SPAM MAF TO MSU PLMG AJJ TRT',
    'north': 'MAS BBQ KOK TNP VOC TVT WCN KAVM ENR AIPP AIP NPKM MJR APB PON KVP GPD ELR AKM TADA AKAT SPE',
    'beach_west': 'MSB RPM WST VJM',
    'beach_north': 'MSB RPM WST KOK',
    'vjm_kok': 'VJM KOK',   # the few West–North trains (Ennore–Tiruvallur, Ponneri–Tiruvallur)
}
MRTS = 'MSB MSF MPKT MCPT MCPK MTCN MLHS MKAK MTMY MNDY GWYR KTPM KTBR INDR TYMR TRMN PRGD VLCY PUZHUTHIVAKKAM'
# the Pattabiram military siding and E depot are not on the map: those trains end at Pattabiram
DROP = {'PTMS', 'PRES'}
# codes the live feed uses that the GTFS lacks (Puzhuthivakkam) or spells otherwise (Moore Market Complex)
LIVE_CODES = {'PZV': 'puzhuthivakkam', 'MASS': 'central'}
MRTS_ONLY = set(MRTS.split()[2:])

rd = lambda d, f: list(csv.DictReader(open(os.path.join(d, f), encoding='utf-8-sig')))
mins = lambda t: int(t.split(':')[0]) * 60 + int(t.split(':')[1])


ID = lambda c: ST[c][0]


def code_of(stop_id):
    return stop_id.split('_P_')[0]


# ── stations: positions from the clean feed (parent stations), else OSM ──
pos = {}
for s in rd(CLEAN, 'stops.txt'):
    if s['location_type'] in ('0', '') and not s['stop_id'].startswith('ENT'):
        code = s['stop_code'] or s['stop_name']
        pos.setdefault(code, (float(s['stop_lat']), float(s['stop_lon'])))
for c, (la, lo, _, _) in EXTRA.items():
    pos[c] = (la, lo)
pos['KLBK'] = (12.8755, 80.0755)  # being built between Vandalur and Urapakkam; position approximate
OPENS = {'KLBK': '2026-11'}       # reported for around Deepavali 2026; no date yet

# ── trains ──
routes = {r['route_id']: r for r in rd(RAW, 'routes.txt')}
trips = {t['trip_id']: t for t in rd(RAW, 'trips.txt')}
rows = collections.defaultdict(list)
for r in rd(RAW, 'stop_times.txt'):
    rows[r['trip_id']].append((int(r['stop_sequence']), code_of(r['stop_id']), r['departure_time'] or r['arrival_time'], r['arrival_time'] or r['departure_time']))

line_codes = {k: v.split() for k, v in LINES.items()}
adjacent = {}
for k, cs in line_codes.items():
    for a, b in zip(cs, cs[1:]):
        adjacent.setdefault(frozenset((a, b)), k)

# hop times between neighbouring stations (all-stops runs), for the extensions and segments
hop = collections.defaultdict(list)
for tid, rs in rows.items():
    rs.sort()
    for (_, a, da, _), (_, b, _, ab) in zip(rs, rs[1:]):
        if frozenset((a, b)) in adjacent:
            hop[frozenset((a, b))].append(mins(ab) - mins(da))
for c, (_, _, prev, m) in EXTRA.items():
    hop[frozenset((prev, c))] = [m]


def split(seq):
    """Cut a train's stops [(code, dep, arr)] into pieces on one line each, stops in line order."""
    out, i = [], 0
    while i < len(seq) - 1:
        best = None
        for k, cs in line_codes.items():
            if seq[i][0] not in cs:
                continue
            j, last = i, cs.index(seq[i][0])
            d = 0
            while j + 1 < len(seq) and seq[j + 1][0] in cs:
                n = cs.index(seq[j + 1][0])
                if n == last or (d and (n - last) * d < 0):
                    break
                d = d or (1 if n > last else -1)
                # a fast train may skip stations, but never jumps a line's length (Beach ↔ Central)
                if abs(n - last) > 12:
                    break
                j, last = j + 1, n
            if j > i and (not best or j > best[1]):
                best = (k, j)
        if not best:
            i += 1
            continue
        k, j = best
        out.append((k, seq[i:j + 1]))
        i = j
    return out


pieces = collections.defaultdict(list)  # line → [(train, mask, [(idx, dep, arr)])]
skipped = collections.Counter()
for tid, rs in rows.items():
    t = trips[tid]
    name = routes[t['route_id']]['route_long_name']
    rs.sort()
    if any(c in MRTS_ONLY for _, c, _, _ in rs):
        continue  # the MRTS (scripts/mrts_gtfs.py)
    seq = [(c, mins(d), mins(a)) for _, c, d, a in rs if c not in DROP]
    if not seq:
        continue
    dest = name.split('-')[-1]
    src = name.split('-')[0]
    # beyond the feed: run on to Tiruttani / Sullurpeta, or start from there
    if dest in EXTEND and seq[-1][0] != dest:
        for c in EXTEND[dest]:
            m = statistics.median(hop[frozenset((seq[-1][0], c))])
            t1 = seq[-1][1] + m
            seq.append((c, t1 + 1, t1))
    if src in EXTEND and seq[0][0] != src:
        for c in EXTEND[src]:
            m = statistics.median(hop[frozenset((seq[0][0], c))])
            t0 = seq[0][2] - m
            seq.insert(0, (c, t0, t0 - 1))
    svc = t['service_id'].replace('service_', '')
    mask = sum(1 << i for i, ch in enumerate(svc) if ch == '1') if svc.isdigit() and len(svc) == 7 else 127
    no = routes[t['route_id']]['route_short_name']
    parts = split(seq)
    if not parts:
        skipped[name] += 1
    end = ID(parts[-1][1][-1][0]) if parts else None
    for k, part in parts:
        cs = line_codes[k]
        pieces[k].append((no, mask, [(cs.index(c), d, a) for c, d, a in part], end if part[-1][0] != parts[-1][1][-1][0] else None))

# ── Southern Railway's timetable from 1 Nov 2026 ──
# Each train's stops come from the national Indian Railways GTFS; its times from the railway's own
# annexures at their timing points (scripts/data/suburban/chennai_*_2026-11.txt), the stations
# between moved in proportion. Replaces the CUMTA feed's trains on these lines. A train the national
# feed lacks (new, renumbered) takes the stops of its nearest train with the same timing points.
NATIONAL = os.path.expanduser('~/Desktop/projects/indianrailways-gtfs/gtfs')
OFFICIAL_DIR = os.path.join(os.path.dirname(OUT), '..', '..', 'scripts', 'data', 'suburban')
OFFICIAL = [('chennai_south_2026-11.txt', ('south', 'sw')),
            ('chennai_west_north_2026-11.txt', ('west', 'north', 'beach_west', 'beach_north', 'vjm_kok'))]
# press release: 43433 becomes slow, 43435 fast with 43433's old stops
STOPS_OF = {'43433': '43435', '43435': '43433'}
official = []
for name, lines_ in OFFICIAL:
    section = None
    for line in open(os.path.join(OFFICIAL_DIR, name), encoding='utf-8'):
        if line.startswith('#') or not line.strip():
            continue
        if line.startswith('['):
            section = line.strip()[1:-1]
            continue
        no, *pts = line.split()
        days = [int(p[5:]) for p in pts if p.startswith('days=')]
        pts = dict(p.split('=') for p in pts if not p.startswith('days='))
        official.append((no, 64 if section.startswith('sunday') else 63 if section.startswith('weekday') else days[0] if days else None, pts, lines_))
clock = lambda t: (lambda h, m: int(h) * 60 + int(m))(*t.split('.'))
nat_trip = {}
nat_days = {}
for t in rd(NATIONAL, 'trips.txt'):
    rd_end = t['service_id'].rsplit('-', 1)[-1]
    if t['route_id'] not in nat_trip or rd_end > nat_trip[t['route_id']][0]:
        nat_trip[t['route_id']] = (rd_end, t['trip_id'])
        nat_days[t['route_id']] = sum(1 << i for i, d in enumerate('Mon Tue Wed Thu Fri Sat Sun'.split()) if d in t['service_id'])
wanted = {v[1]: k for k, v in nat_trip.items() if k in {o[0] for o in official}}
nat_stops = collections.defaultdict(list)
for r in rd(NATIONAL, 'stop_times.txt'):
    if r['trip_id'] in wanted:
        nat_stops[wanted[r['trip_id']]].append((int(r['stop_sequence']), 'MAS' if r['stop_id'] == 'MASS' else r['stop_id'], mins(r['arrival_time']), mins(r['departure_time'])))
final = {}
for k in pieces:
    for no, _, st_, end in pieces[k]:
        if end:
            final[no] = end
OFFICIAL_LINES = [k for _, ls in OFFICIAL for k in ls]
for k in OFFICIAL_LINES:
    pieces[k] = []


def national_seq(no, codes):
    seq = [x for x in sorted(nat_stops[no]) if x[1] in codes]
    for i in range(1, len(seq)):      # times run on past midnight
        while seq[i][2] < seq[i - 1][3] - 600:
            seq[i] = (seq[i][0], seq[i][1], seq[i][2] + 1440, seq[i][3] + 1440)
    return seq


def in_order(seq, pts):
    at = [x[1] for x in seq]
    return all(c in at for c in pts) and [c for c in at if c in pts] == list(pts)


def borrowed_stops(no, pts, lines_, codes):
    """The stops of the train with the same timing points running nearest in time (same direction)."""
    best = None
    first = clock(next(iter(pts.values())).split('/')[-1])
    for other, _, opts, ls in official:
        if ls != lines_ or (int(other) - int(no)) % 2 or not nat_stops[other]:
            continue
        seq = national_seq(other, codes)
        if not in_order(seq, pts):
            continue
        score = (set(opts) != set(pts), abs(clock(next(iter(opts.values())).split('/')[-1]) - first))
        if not best or score < best[0]:
            best = (score, other, seq)
    return best


compare, unmatched, borrowed, stale = [], [], {}, set()
for no, mask, pts, lines_ in official:
    codes = {c for k in lines_ for c in line_codes[k]} | DROP
    pts = {c: t for c, t in pts.items() if c in codes}
    mask = mask if mask is not None else nat_days.get(no) or 127
    src = STOPS_OF.get(no, no)
    seq = national_seq(src, codes)
    if not seq:
        got = borrowed_stops(no, pts, lines_, codes)
        if got:
            borrowed[no] = got[1]
            seq = got[2]
    # Annexures A and B give each train's whole run (D and E can leave its start blank: 40530)
    if len(pts) > 1 and in_order(seq, pts) and 'west' in lines_:
        at = [x[1] for x in seq]
        ends = [at.index(c) for c in pts]
        seq = seq[min(ends):max(ends) + 1]
    # a stop added since the feed (40904 at Guduvancheri, 42522 from Elavur): placed by the line's order
    for c in pts:
        if c not in {x[1] for x in seq} and seq:
            cs = next((line_codes[k] for k in lines_ if c in line_codes[k] and sum(x[1] in line_codes[k] for x in seq) > 1), None)
            if not cs:
                continue
            order = [i for i, x in enumerate(seq) if x[1] in cs]
            at = cs.index(c)
            up = cs.index(seq[order[-1]][1]) > cs.index(seq[order[0]][1])
            where = next((i for i in order if (cs.index(seq[i][1]) > at) == up), len(seq))
            t_ = clock(pts[c])
            seq.insert(where, (0, c, t_, t_))
    anchors = []
    for i, (_, c, a, d) in enumerate(seq):
        if c in pts:
            v = pts[c].split('/')
            oa, od = clock(v[0]), clock(v[-1])
            if i == len(seq) - 1:
                gap = oa - a
            else:
                gap = od - d
            gap = (gap + 720) % 1440 - 720      # the feed may write a late train on either side of midnight
            if no not in borrowed:
                compare.append((abs(gap), no, c, pts[c], seq[i][3] if i < len(seq) - 1 else seq[i][2]))
            anchors.append((i, gap))
    missing = [c for c in pts if c not in {x[1] for x in seq}]
    if missing or not anchors:
        unmatched.append((no, missing))
    if not anchors:
        continue
    out = []
    for i, (_, c, a, d) in enumerate(seq):
        before = [x for x in anchors if x[0] <= i]
        after = [x for x in anchors if x[0] >= i]
        if before and after:
            (i0, g0), (i1, g1) = before[-1], after[0]
            gap = g0 if i1 == i0 else g0 + (g1 - g0) * (i - i0) / (i1 - i0)
        else:
            gap = (before or after)[-1 if before else 0][1]
        gap = round(gap)
        if c in pts:
            v = pts[c].split('/')
            base = (a + gap) // 1440 * 1440
            oa, od = clock(v[0]), clock(v[-1])
            oa, od = oa % 1440 + base, od % 1440 + base
            out.append((c, od, oa))
        else:
            out.append((c, d + gap, a + gap))
    out = [x for x in out if x[0] not in DROP]
    for i in range(1, len(out)):      # rounding must not run a stop backwards
        c, d, a_ = out[i]
        a_ = max(a_, out[i - 1][1])
        out[i] = (c, max(d, a_), a_)
    for k, part in split(out):
        if k not in lines_:
            continue
        cs = line_codes[k]
        last = out[-1][0]
        end = None if part[-1][0] == last and no not in final else final.get(no) or ID(last)
        if no in final and final[no] != ID(last):
            stale.add((no, final[no], ID(last)))
        pieces[k].append((no, mask, [(cs.index(c), d, a_) for c, d, a_ in part], end))
# running times out of line with the rest: a misread figure shows here
bad, runs = [], collections.defaultdict(list)
for k in OFFICIAL_LINES:
    for no, mask, st_, _ in pieces[k]:
        for (i, d, _), (j, _, a_) in zip(st_, st_[1:]):
            if a_ < d:
                bad.append((no, line_codes[k][i], line_codes[k][j], d, a_))
        ts = {line_codes[k][i]: d for i, d, _ in st_}
        if 'MSB' in ts and 'TBM' in ts:
            runs['MSB-TBM'].append((abs(ts['TBM'] - ts['MSB']), no))
        if 'TBM' in ts and 'CGL' in ts:
            runs['TBM-CGL'].append((abs(ts['CGL'] - ts['TBM']), no))
        for a_, b_ in (('MAS', 'AVD'), ('AVD', 'TRL'), ('TRL', 'AJJ'), ('MAS', 'GPD'), ('GPD', 'SPE'), ('AJJ', 'TRT')):
            if a_ in ts and b_ in ts:
                runs[f'{a_}-{b_}'].append((abs(ts[b_] - ts[a_]), no))
print('stops running backwards:', bad[:20])
print({k: (statistics.median(x for x, _ in v), sorted(v)[:5], sorted(v)[-6:]) for k, v in runs.items()})
big = [x for x in sorted(compare, reverse=True) if x[0] > 0]
print(f'official times against the national feed: {len(compare)} compared, {len(compare) - len(big)} equal, {len(big)} differ; not matched: {unmatched[:12]}')
print('largest differences (minutes, train, station, official):', [(g, n, c, o) for g, n, c, o, _ in big[:60]])
print('stops taken from another train:', borrowed)
print('destination not the last stop in the timetable:', sorted(stale))

# ── patterns: stops + minutes after the first departure ──
trip_tables = {}
for k, ps in pieces.items():
    pats, index, trs = [], {}, []
    for no, mask, stops, end in sorted(ps, key=lambda p: p[2][0][1]):
        t0 = stops[0][1]
        key = (tuple(s[0] for s in stops), tuple(s[1] - t0 for s in stops[1:-1]) + (stops[-1][2] - t0,))
        if key not in index:
            index[key] = len(pats)
            # 'at': departure from each stop after the first; arrival at the last
            pats.append({'stops': list(key[0]), 'at': [0] + list(key[1])})
        trs.append([index[key], t0, mask, no] + ([end] if end else []))
    trip_tables[k] = {'patterns': pats, 'trips': trs}


# ── tracks and distances from the shapes ──
def hav(a, b):
    la1, lo1, la2, lo2 = map(math.radians, (*a, *b))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 6371.0 * 2 * math.asin(math.sqrt(h))


def rdp(pts, eps_km):
    if len(pts) < 3:
        return pts
    a, b = pts[0], pts[-1]
    kx = math.cos(math.radians(a[0])) * 111.32
    ky = 110.57
    ax, ay, bx, by = a[1] * kx, a[0] * ky, b[1] * kx, b[0] * ky
    L = math.hypot(bx - ax, by - ay) or 1e-9
    dmax, imax = 0, 0
    for i, p in enumerate(pts[1:-1], 1):
        px, py = p[1] * kx, p[0] * ky
        d = abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / L
        if d > dmax:
            dmax, imax = d, i
    if dmax <= eps_km:
        return [a, b]
    return rdp(pts[:imax + 1], eps_km)[:-1] + rdp(pts[imax:], eps_km)


shapes = collections.defaultdict(list)
for r in rd(CLEAN, 'shapes.txt'):
    shapes[r['shape_id']].append((int(r['shape_pt_sequence']), float(r['shape_pt_lat']), float(r['shape_pt_lon'])))
shapes = {k: [(la, lo) for _, la, lo in sorted(v)] for k, v in shapes.items()}
ctrips = {t['trip_id']: t for t in rd(CLEAN, 'trips.txt')}
cstops = {s['stop_id']: (s['stop_code'] or s['stop_name']) for s in rd(CLEAN, 'stops.txt')}
crow = collections.defaultdict(list)
for r in rd(CLEAN, 'stop_times.txt'):
    crow[r['trip_id']].append((int(r['stop_sequence']), cstops[r['stop_id']]))

want = set()
for cs in list(line_codes.values()) + [MRTS.split()]:
    for a, b in zip(cs, cs[1:]):
        want.add(frozenset((a, b)))
tracks, track_km = {}, {}
for tid, rs in crow.items():
    sh = shapes.get(ctrips[tid]['shape_id'])
    if not sh:
        continue
    rs = [c for _, c in sorted(rs)]
    # nearest shape vertex to each stop, moving forward along the shape
    idx, j = [], 0
    for c in rs:
        p = pos.get(c)
        if not p:
            idx.append(None)
            continue
        best, bi = 1e9, j
        for q in range(j, len(sh)):
            d = hav(p, sh[q])
            if d < best:
                best, bi = d, q
            if d > best + 3:
                break
        idx.append(bi if best < 0.4 else None)
        if best < 0.4:
            j = bi
    for (a, ia), (b, ib) in zip(zip(rs, idx), list(zip(rs, idx))[1:]):
        e = frozenset((a, b))
        if e not in want or e in tracks or ia is None or ib is None or ib <= ia:
            continue
        seg = [pos[a]] + sh[ia:ib + 1] + [pos[b]]
        km = sum(hav(p, q) for p, q in zip(seg, seg[1:]))
        if km > 3.5 * hav(pos[a], pos[b]) + 0.5:
            continue  # the shape wanders (a loop or a reversal): keep the straight line
        track_km[e] = km
        simp = rdp(seg, 0.012)
        tracks[e] = (a, simp)

# ── output ──
lines_out = {k: [ID(c) for c in cs] for k, cs in line_codes.items()}
# names of the stations the metro map also has come from it (src/cities/chennai.ts), railway names where they differ
METRO_SRC = open(os.path.join(os.path.dirname(OUT), '..', 'cities', 'chennai.ts'), encoding='utf-8').read()
metro_names = {m[0]: m[1:4] for m in re.findall(r"S\('(\w+)', ['\"](.+?)['\"], '(.+?)', '(.+?)', [\d.]+, [\d.]+", METRO_SRC)}
RAIL_NAME = {'airport': ('Tirusulam', 'திரிசூலம்', 'तिरुसूलम'), 'central': ('Chennai Central', 'சென்னை சென்ட்ரல்', 'चेन्नई सेंट्रल'),
             'egmore': ('Chennai Egmore', 'சென்னை எழும்பூர்', 'चेन्नई एगमोर'), 'lighthouse': ('Light House', 'கலங்கரை விளக்கம்', 'लाइट हाउस'),
             'indira_nagar': ('Indira Nagar', 'இந்திரா நகர்', 'इंदिरा नगर')}
ALIAS = {'central': ['Chennai Park', 'Park', 'Park Town', 'Chennai Central Suburban', 'Moore Market Complex'], 'airport': ['Airport', 'Chennai Airport'],
         'meenambakkam': ['Minambakkam'], 'egmore': ['Egmore'], 'chetpet': ['Chennai Chetpet']}
new_stations, emitted = [], set()
for c, v in ST.items():
    # Central: the suburban terminus's position stands for Central, Park and Park Town
    if v[0] in emitted or c not in pos or c in ('MPK', 'MPKT'):
        continue
    emitted.add(v[0])
    if len(v) > 1:
        st = {'id': v[0], 'name': {'en': v[1], 'ta': v[2], 'hi': v[3]}, 'geo': [round(pos[c][0], 5), round(pos[c][1], 5)]}
        if len(v) > 5 and v[5]:
            st['name']['te'] = v[5]
        if len(v) > 4 and v[4]:
            st['alias'] = [v[4]]
    else:
        en, ta, hi = RAIL_NAME.get(v[0]) or metro_names[v[0]]
        st = {'id': v[0], 'name': {'en': en, 'ta': ta, 'hi': hi}, 'geo': [round(pos[c][0], 5), round(pos[c][1], 5)]}
        if v[0] in ALIAS:
            st['alias'] = ALIAS[v[0]]
    if c in OPENS:
        st['opens'], st['geoApprox'] = OPENS[c], True
    new_stations.append(st)
run = {}
for e, m in hop.items():
    a, b = sorted(ID(c) for c in e)
    if a == b:
        continue
    km = track_km.get(e) or hav(pos[tuple(e)[0]], pos[tuple(e)[1]]) * 1.12
    run[f'{a}|{b}'] = {'time': max(1, round(statistics.median(m))), 'distance': round(km, 2)}
# service hours of each line
hhmm = lambda m: f'{m // 60 % 24:02d}:{m % 60:02d}'
service = {k: {'first': hhmm(min(t[1] for t in v['trips'])),
               'last': hhmm(max(t[1] + v['patterns'][t[0]]['at'][-2 if len(v['patterns'][t[0]]['at']) > 1 else 0] for t in v['trips']))}
           for k, v in trip_tables.items()}
trk = {}
for e, (a, pts) in tracks.items():
    x, y = ID(a), ID(next(iter(e - {a})) if len(e) > 1 else a)
    if x == y:
        continue
    if x > y:
        x, y, pts = y, x, pts[::-1]
    trk[f'{x}|{y}'] = [round(v, 5) for p in pts[1:-1] for v in p]

ts = [
    '// Generated by scripts/suburban_gtfs.py from the Chennai One (CUMTA) suburban GTFS. Do not edit by hand.',
    "import type { StationDef, TripTable } from '../core/types';",
    '',
    '/** Station order of each suburban line. */',
    'export const SUBURBAN_LINES: Record<string, string[]> = ' + json.dumps(lines_out, ensure_ascii=False) + ';',
    '',
    '/** Every station of the suburban map and the MRTS (lines are filled in by chennai.ts). */',
    "export const SUBURBAN_STATIONS: Omit<StationDef, 'lines'>[] = " + json.dumps(new_stations, ensure_ascii=False) + ';',
    '',
    '/** Every train, stop by stop: trips are [pattern, minutes after midnight at the first stop, days (bit 0 = Monday), train number, the station it ends at on another line]. */',
    'export const SUBURBAN_TRIPS: Record<string, TripTable> = ' + json.dumps(trip_tables, separators=(',', ':')) + ';',
    '',
    '/** First and last departure of each line (any station). */',
    'export const SUBURBAN_SERVICE: Record<string, { first: string; last: string }> = ' + json.dumps(service) + ';',
    '',
    '/** Indian Railways station code → station id (suburban and MRTS), for the live train feed. */',
    'export const RAIL_CODES: Record<string, string> = ' + json.dumps({**{c: v[0] for c, v in ST.items() if c != 'PUZHUTHIVAKKAM'}, **LIVE_CODES}, separators=(',', ':')) + ';',
    '',
    '/** Minutes (median over the timetable) and track km between neighbouring stations. */',
    'export const SUBURBAN_RUN: Record<string, { time: number; distance: number }> = ' + json.dumps(run, separators=(',', ':')) + ';',
    '',
    '/** Track between neighbouring stations (suburban and MRTS), lat,lon pairs flattened, ends excluded; key "a|b" with a < b. */',
    'export const RAIL_TRACKS: Record<string, number[]> = ' + json.dumps(trk, separators=(',', ':')) + ';',
    '',
]
open(OUT, 'w').write('\n'.join(ts))
print({k: (len(v['trips']), len(v['patterns'])) for k, v in trip_tables.items()}, 'pieces/patterns;', len(new_stations), 'new stations;',
      len(run), 'hops;', len(trk), 'tracks of', len(want), 'edges; unplaced trains:', dict(skipped))
print('edges without track:', sorted('-'.join(sorted(e)) for e in want - set(tracks)))
