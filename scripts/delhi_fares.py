"""
Delhi Metro (DMRC) fares between every two stations, from DMRC's own journey planner API, and Rapid Metro Gurugram's.

  python3 scripts/delhi_fares.py            writes src/cities/delhi.fares.ts (resumes from scripts/data/fares/dmrc.json)

DMRC charges by the distance of the shortest route between the two stations (DMRC FAQ), whatever route the rider takes,
so the fare goes by the two ends alone. The planner API (GET https://backend.delhimetrorail.com/api/v2/en/station_route/
<from>/<to>/least-distance/<YYYY-MM-DD HH:MM:SS.ffffff>, open JSON, no key; Cloudflare wants a browser User-Agent and
DMRC's Origin/Referer) returns `fare`, the token fare on that day. It is asked for a Tuesday; Sundays and 26 Jan, 15 Aug,
2 Oct are one slab lower (DMRC fare table, 25 Aug 2025), so DELHI_PAIRS_SUNDAY shares the zones string with other prices.

  - A shortest route the API runs over the Airport Express (Orange Line) or the Rapid Metro is priced with those lines'
    own fares (e.g. Burari-Dwarka Sector 10 Rs 128), which no rider pays; the API also answers 0 for some stations
    (Shree Ram Mayur Vihar Mandir) and once Rs 11 for an 11-station trip. Such a pair is asked the other way round, then
    by 'minimum-interchange'; if no answer is plausible it is left '0' (the app falls back to its km slabs). Fares are
    otherwise symmetric (150 random pairs asked both ways, 2026-12-07).
  - Punjabi Bagh (Green, PBGA) and Punjabi Bagh West (Pink, PBGW) are one station in the app: a pair whose fare differs
    between the two is left '0'. Dhaula Kuan in the app is the Pink Line's Durgabai Deshmukh South Campus here (DDSC).
  - Cards (smart card, NCMC): 10% off every journey, the card fare is token x 0.9 (off-peak extra 10% not encoded).
  - Rapid Metro Gurugram (RAPID_PAIRS): the API's prices between its stations. From Sikanderpur the API adds DMRC's Rs 11
    minimum (it prices from the Yellow Line station), which is taken off; DMRC's fare page says Rs 20 from Sikanderpur.
"""
import json, os, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, 'scripts', 'data', 'fares', 'dmrc.json')
API = 'https://backend.delhimetrorail.com/api/v2/en'
H = {'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36',
     'Origin': 'https://www.delhimetrorail.com', 'Referer': 'https://www.delhimetrorail.com/'}
WHEN = '2026-12-08%2012:00:00.000000'  # a Tuesday: the Mon-Sat fare
# DMRC station code -> the app's id (Delhi main network: Red, Yellow, Blue, Green, Violet, Pink, Magenta, Grey)
MAIN = {
    'AHNR': 'adarsh_nagar', 'AIIMS': 'aiims', 'ASDM': 'akshardham', 'AVIT': 'anand_vihar', 'AJG': 'arjan_garh',
    'ATHA': 'arthala', 'APMN': 'ashok_park_main', 'AHRM': 'ashram', 'AZU': 'azadpur', 'BAPB': 'badarpur_border',
    'BKMR': 'badkal_mor', 'BUSS': 'bahadurgarh_city', 'BRKR': 'barakhamba_road', 'BACH': 'bata_chowk',
    'BJPU': 'bhajanpura', 'BLSW': 'bhalaswa', 'BKCP': 'bhikaji_cama_place', 'BCGN': 'botanical_garden',
    'CIPK': 'brigadier_hoshiyar_singh', 'BURI': 'burari', 'CTST': 'central_secretariat', 'CHK': 'chandni_chowk',
    'CWBR': 'chawri_bazar', 'CHTP': 'chhatarpur', 'CDLI': 'chirag_delhi', 'CL': 'civil_lines', 'DBMR': 'dabri_mor',
    'DSHP': 'dashrath_puri', 'DPCK': 'deepali_chowk', 'DLIC': 'delhi_cantt', 'DLIG': 'delhi_gate',
    'DNBT': 'dhansa_bus_stand', 'INA': 'ina', 'DSG': 'dilshad_garden', 'RHW': 'rohini_west', 'DDSC': 'dhaula_kuan',
    'DM': 'dwarka_mor', 'DST': 'dwarka_sector_10', 'DSE': 'dwarka_sector_11', 'DSW': 'dwarka_sector_12',
    'DSTN': 'dwarka_sector_13', 'DSFN': 'dwarka_sector_14', 'DSTO': 'dwarka_sector_21', 'DSET': 'dwarka_sector_8',
    'DSN': 'dwarka_sector_9', 'DW': 'dwarka', 'EANR': 'east_azad_nagar', 'VENT': 'east_vinod_nagar',
    'ECMJ': 'escorts_mujesar', 'ESIH': 'esi_basai_darapur', 'GHEM': 'ghevra', 'GTNI': 'ghitorni',
    'GKPR': 'gokulpuri', 'GEC': 'golf_course', 'GDPI': 'govind_puri', 'GKEI': 'greater_kailash',
    'GNPK': 'green_park', 'GE': 'guru_dronacharya', 'GTBR': 'gtb_nagar', 'BIMR': 'haiderpur_badli_mor',
    'HNOK': 'harkesh_nagar_okhla', 'HKS': 'hauz_khas', 'HDNR': 'hindon_river', 'IPE': 'ip_extension',
    'IFOC': 'iffco_chowk', 'IIT': 'iit_delhi', 'ILOK': 'inderlok', 'IDPT': 'indraprastha', 'ITO': 'ito',
    'JFRB': 'jaffrabad', 'JPVE': 'jagatpur', 'JGPI': 'jahangirpuri', 'JAMD': 'jama_masjid',
    'JANR': 'jamia_millia_islamia', 'JPE': 'janakpuri_east', 'JPW': 'janakpuri_west', 'JGPA': 'jangpura',
    'JNPH': 'janpath', 'JLA8': 'jasola_vihar_shaheen_bagh', 'JLA': 'jasola_apollo', 'JW': 'jhandewalan',
    'JRMR': 'jharoda_majra', 'JLML': 'jhilmil', 'JLNS': 'jln_stadium', 'JIEE': 'johri_enclave', 'JB': 'jor_bagh',
    'KHCY': 'kailash_colony', 'KIKJ': 'kalindi_kunj', 'KJMD': 'kalkaji_mandir', 'KN': 'kanhaiya_nagar',
    'KKDA': 'karkarduma', 'KKDC': 'karkarduma_court', 'KB': 'karol_bagh', 'KG': 'kashmere_gate', 'KSHI': 'kaushambi',
    'KP': 'keshav_puram', 'KJKS': 'khajuri_khas', 'KM': 'khan_market', 'KNR': 'kirti_nagar', 'KE': 'kohat_enclave',
    'KHNA': 'krishna_nagar', 'KPEN': 'krishna_park_extension', 'LJPN': 'lajpat_nagar', 'LLQA': 'lal_qila',
    'LN': 'laxmi_nagar', 'LKM': 'lok_kalyan_marg', 'MGRO': 'mg_road', 'PTP': 'madhuban_chowk', 'MAPR': 'madipur',
    'SMSM': 'maharaja_surajmal_stadium', 'MKPR': 'majlis_park', 'RJNM': 'major_mohit_sharma',
    'MVNR': 'malviya_nagar', 'VNNR': 'mandawali', 'MDHS': 'mandi_house', 'MPK': 'mansarovar_park',
    'MUPR': 'maujpur_babarpur', 'MYPI': 'mayapuri', 'MVP1': 'mayur_vihar_1', 'MVE': 'mayur_vihar_ext',
    'MMJR': 'mewala_maharajpur', 'HCC': 'millennium_city_centre', 'MDTW': 'model_town', 'METE': 'mohan_estate',
    'MNGM': 'mohan_nagar', 'MLCD': 'moolchand', 'MN': 'moti_nagar', 'MUDK': 'mundka',
    'MIAA': 'mundka_industrial_area', 'MIRK': 'munirka', 'NFGH': 'najafgarh', 'NNGI': 'nangli', 'NNOI': 'nangloi',
    'NRSN': 'nangloi_railway_station', 'NAVR': 'naraina_vihar', 'NWD': 'nawada', 'NCAJ': 'neelam_chowk_ajronda',
    'NUEE': 'nehru_enclave', 'NP': 'nehru_place', 'NSHP': 'netaji_subhash_place', 'NAGR': 'new_ashok_nagar',
    'NDI': 'new_delhi', 'NHPC': 'nhpc_chowk', 'NV': 'nirman_vihar', 'NCC': 'noida_city_centre',
    'NECC': 'noida_electronic_city', 'NSFT': 'noida_sector_15', 'NSST': 'noida_sector_16', 'NSET': 'noida_sector_18',
    'NPPR': 'haiderpur_village', 'OKBS': 'okhla_bird_sanctuary', 'OKNS': 'okhla_nsic', 'OVA': 'okhla_vihar',
    'OFDB': 'old_faridabad', 'PALM': 'palam', 'PSPK': 'panchsheel_park', 'MIEE': 'pandit_shree_ram_sharma',
    'PVE': 'paschim_vihar_east', 'PVW': 'paschim_vihar_west', 'PTCK': 'patel_chowk', 'PN': 'patel_nagar',
    'PAGI': 'peera_garhi', 'PHVR': 'uttari_pitampura', 'PRA': 'pratap_nagar', 'PTVR': 'preet_vihar',
    'PBGH': 'pulbangash', 'PBGA': 'punjabi_bagh_west', 'PBGW': 'punjabi_bagh_west', 'QM': 'qutab_minar',
    'RKPM': 'rk_puram', 'RJBH': 'raj_bagh', 'BVHM': 'raja_nahar_singh', 'RDPK': 'rajdhani_park',
    'RP': 'rajendra_place', 'RCK': 'rajiv_chowk', 'RG': 'rajouri_garden', 'RKAM': 'rk_ashram_marg',
    'RN': 'ramesh_nagar', 'RI': 'rithala', 'RHE': 'rohini_east', 'RISE': 'rohini_sector_18_19',
    'SABR': 'sadar_bazaar_cantonment', 'SAKT': 'saket', 'SPBI': 'samaypur_badli', 'NCBC': 'sant_surdas_sihi',
    'SRAI': 'sarai', 'NIZM': 'sarai_kale_khan', 'STVR': 'sarita_vihar', 'SOJI': 'sarojini_nagar',
    'SRSM': 'satguru_ram_singh_marg', 'STFN': 'noida_sector_34', 'SFTN': 'noida_sector_52',
    'SFNN': 'noida_sector_59', 'SSON': 'noida_sector_61', 'SSTN': 'noida_sector_62', 'STTA': 'sector_28_faridabad',
    'SLAP': 'seelampur', 'UDB': 'udyog_bhawan', 'SP': 'shadipur', 'SHD': 'shahdara', 'SHDN': 'shaheed_nagar',
    'NBAA': 'shaheed_sthal', 'SAKP': 'shakurpur', 'SMBG': 'shalimar_bagh', 'SKVR': 'shankar_vihar',
    'SHT': 'shastri_nagar', 'SHPK': 'shastri_park', 'SVVR': 'shiv_vihar', 'SHVP': 'shivaji_park',
    'MVPO': 'mayur_vihar_pocket_1', 'SMPK': 'shyam_park', 'SKRP': 'sikandarpur', 'SVMB': 'moti_bagh',
    'SNVH': 'sonia_vihar', 'SOOG': 'soorghat', 'SOEN': 'south_extension', 'SN': 'subhash_nagar',
    'IWNR': 'sukhdev_vihar', 'SLTP': 'sultanpur', 'PTMD': 'supreme_court', 'TG': 'tagore_garden',
    'IGDA': 'terminal_1_igi_airport', 'TKBR': 'tikri_border', 'TKLM': 'tikri_kalan', 'TN': 'tilak_nagar',
    'TZI': 'tis_hazari', 'TKPR': 'trilokpuri', 'TKDS': 'tughlakabad_station', 'UNRG': 'udyog_nagar',
    'UNE': 'uttam_nagar_east', 'UNW': 'uttam_nagar_west', 'VASI': 'vaishali', 'VTVR': 'vasant_vihar',
    'VS': 'vidhan_sabha', 'VNPR': 'vinobapuri', 'VW': 'vishwavidyalaya', 'WC': 'welcome', 'YB': 'yamuna_bank',
    'YMVR': 'yamuna_vihar',
}
EXTRA = {'PBGA': 'punjabi_bagh_west'}  # Green Line's Punjabi Bagh: same app station as PBGW
RAPID = {
    'SKRP': 'sikandarpur',
    'BEL': 'belvedere_towers', 'GAT': 'cyber_city', 'MAL': 'moulsari_avenue', 'PH1': 'dlf_phase_1',
    'DL2': 'dlf_phase_2', 'DL3': 'phase_3', 'S55': 'sector_55_56', 'SUL': 'sector_42_43', 'S53': 'sector_53_54',
    'AIT': 'sector_54_chowk',
}
SUNDAY = {11: 11, 21: 11, 32: 21, 43: 32, 54: 43, 64: 54}  # DMRC fare table, 25 Aug 2025


def get(path):
    for i in range(6):
        try:
            return json.load(urllib.request.urlopen(urllib.request.Request(API + path, headers=H), timeout=30))
        except Exception:
            time.sleep(1.5 * (i + 1))
    return None


def route(a, b, kind='least-distance'):
    r = get(f'/station_route/{a}/{b}/{kind}/{WHEN}')
    if not r or 'fare' not in r:
        return None
    return {'fare': r['fare'], 'stations': r.get('stations'), 'lines': [x.get('line') for x in r.get('route', [])]}


cache = json.load(open(CACHE)) if os.path.exists(CACHE) else {}


def ask(a, b, kind='least-distance'):
    key = f'{a}|{b}|{kind}'
    if key not in cache:
        cache[key] = route(a, b, kind)
    return cache[key]


def save():
    snap = dict(cache)
    json.dump(snap, open(CACHE, "w"), indent=0, sort_keys=True)


def plausible(r):
    # the API sometimes answers 0, Rs 11 for a long trip (GTB Nagar-Moti Nagar; Moti Nagar-GTB Nagar is Rs 43) or an
    # off-table sum (Sikandarpur-Shree Ram Mayur Vihar Mandir Rs 74): only DMRC's own six fares count
    return r and r['fare'] in SUNDAY and not (r['fare'] == 11 and (r['stations'] or 0) > 3) and not {'Orange Line', 'RMGL'} & set(r['lines'])


def main_fare(a, b):
    for x, y, kind in ((a, b, 'least-distance'), (b, a, 'least-distance'), (a, b, 'minimum-interchange'), (b, a, 'minimum-interchange')):
        r = ask(x, y, kind)
        if plausible(r):
            return r['fare']
    return 0


def pairs_of(codes, fare):
    ids = list(dict.fromkeys(codes.values()))
    by_id = {}
    for c, i in codes.items():
        by_id.setdefault(i, []).append(c)
    jobs = [(ids[x], ids[y]) for x in range(len(ids)) for y in range(x + 1, len(ids))]

    def one(job):
        vals = {fare(a, b) for a in by_id[job[0]] for b in by_id[job[1]]}
        return job, (vals.pop() if len(vals) == 1 else 0)
    out = {}
    with ThreadPoolExecutor(int(os.environ.get('THREADS', 6))) as ex:
        for k, (job, f) in enumerate(ex.map(one, jobs)):
            out[job] = f
            if k % 500 == 0:
                save(); print(f'  {k}/{len(jobs)}', file=sys.stderr, flush=True)
    save()
    return ids, out


def rapid_fare(a, b):
    vals = [r['fare'] for r in (ask(a, b), ask(b, a)) if r and r['fare']]
    if not vals:
        return 0
    f = min(vals)
    return f - 11 if 'SKRP' in (a, b) and f > 20 else f


def encode(ids, fares, zones_of):
    vals = sorted({f for f in fares.values() if f})
    assert len(vals) <= 35, vals
    n = len(ids)
    zone = ''.join('0123456789abcdefghijklmnopqrstuvwxyz'[vals.index(fares[ids[a], ids[b]]) + 1] if fares[ids[a], ids[b]] else '0'
                   for a in range(n) for b in range(a + 1, n))
    return zone, vals


stations = {s['station_code'] for s in get('/station_list') or []}
gone = [c for c in list(MAIN) + list(RAPID) if c not in stations]
assert stations and not gone, f'codes not in the DMRC station list: {gone}'
main_codes = {**MAIN, **EXTRA}
ids, fares = pairs_of(main_codes, main_fare)
zone, vals = encode(ids, fares, None)
assert set(vals) <= set(SUNDAY), vals
rids, rf = pairs_of(RAPID, rapid_fare)
rzone, rvals = encode(rids, rf, None)
day = time.strftime('%Y-%m-%d')
z = lambda vs, m=None: json.dumps([{'name': f'₹{m[v] if m else v}', 'token': m[v] if m else v, 'card': round((m[v] if m else v) * 0.9, 2)} for v in vs], ensure_ascii=False)
ts = f"""// Generated by scripts/delhi_fares.py from DMRC's journey-planner API ({day}). Do not edit by hand.
import type {{ FareTable }} from '../core/types';

/** DMRC's token fare (Mon-Sat) between every two stations of the main network; card 10% off. '0' = not known (use the slabs). */
export const DELHI_PAIRS: NonNullable<FareTable['pairs']> = {{
  source: 'DMRC journey planner (backend.delhimetrorail.com station_route, least-distance)', asOf: '{day}',
  ids: {json.dumps(ids)},
  zone: '{zone}',
  zones: {z(vals)},
}};

/** The same pairs on Sundays and 26 Jan, 15 Aug, 2 Oct: one slab lower. */
export const DELHI_PAIRS_SUNDAY: NonNullable<FareTable['pairs']> = {{ ...DELHI_PAIRS, zones: {z(vals, SUNDAY)} }};

/** Rapid Metro Gurugram between its stations, as DMRC's API prices them (no card discount). */
export const RAPID_PAIRS: NonNullable<FareTable['pairs']> = {{
  source: 'DMRC journey planner (Rapid Metro Gurugram)', asOf: '{day}',
  ids: {json.dumps(rids)},
  zone: '{rzone}',
  zones: {json.dumps([{'name': f'₹{v}', 'token': v, 'card': v} for v in rvals], ensure_ascii=False)},
}};
"""
open(os.path.join(ROOT, 'src', 'cities', 'delhi.fares.ts'), 'w').write(ts)
unk = sum(1 for f in fares.values() if not f)
print(f'{len(ids)} stations, {len(fares)} pairs ({unk} unknown); fares {vals}; Rapid {len(rids)} stations {rvals}')
