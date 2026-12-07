#!/usr/bin/env python3
"""Data layers for the metro-map builder: Chennai.

    python3 scripts/builder_data_chennai.py                  # every layer
    python3 scripts/builder_data_chennai.py --only bus,rail  # some layers
    python3 scripts/builder_data_chennai.py --skip buildings
    python3 scripts/builder_data_chennai.py --only verify    # re-run the checks

Writes builder-data/chennai/ and describes every file in manifest.json there.

Numeric layers share ONE lon/lat grid: EPSG:4326, 0.0009 deg cells (~100 m),
500 x 778 cells anchored at the north-west corner (79.95 E, 13.40 N). Row 0 is
the north edge, column 0 the west edge. Each grid is a raw little-endian array
with no header, gzipped (<name>.bin.gz); the browser inflates it with
DecompressionStream('gzip') and reads cell (col, row) at row * width + col,
col = floor((lon - west) / cellDeg), row = floor((north - lat) / cellDeg).

  pop      uint16  people per cell          GHSL GHS-POP E2025
  built    uint16  built-up surface, m2     GHSL GHS-BUILT-S E2025
  bus      uint16  MTC bus trips/day passing through the cell
  landuse  uint8   dominant CMDA master-plan class, 0 = no plan data

Needs python3 + numpy, the GDAL command-line tools and tippecanoe.
Scratch files go to $BUILDER_SCRATCH (default <tmp>/builder-data-chennai).
"""
import argparse
import gzip
import json
import math
import os
import re
import shutil
import struct
import subprocess
import sys
import tempfile
import time
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent          # metro2.0
PROJ = ROOT.parent                                     # sibling projects (read-only)
OUT = ROOT / "builder-data" / "chennai"
SCR = Path(os.environ.get("BUILDER_SCRATCH") or Path(tempfile.gettempdir()) / "builder-data-chennai")

# ── the common grid ───────────────────────────────────────────────────────
W0, N0, CELL, NX, NY = 79.95, 13.40, 0.0009, 500, 778
S0 = round(N0 - NY * CELL, 7)   # 12.6998 - the grid is exactly NY whole cells tall
E0 = round(W0 + NX * CELL, 7)   # 80.40

# ── inputs ────────────────────────────────────────────────────────────────
# GHSL: the 100 m Mollweide tile itself, not popdense's *_cma.tif clips. Those
# were reprojected with nearest-neighbour (popdense/scripts/clip_all.sh, -r near),
# which neither preserves counts nor covers the parts of the box outside the CMA
# cut-line, and BUILT-S was clipped with nodata=255, a legitimate m2 value.
# gdalwarp -r sum straight from the tile apportions every source cell by overlap.
GHSL = PROJ / "popdense/data/raw/ghsl"
POP_TILE = GHSL / "GHS_POP_E2025_GLOBE_R2023A_54009_100_V1_0_R8_C26.tif"
BUILT_TILE = GHSL / "GHS_BUILT_S_E2025_GLOBE_R2023A_54009_100_V1_0_R8_C26.tif"
POP_CMA = PROJ / "popdense/data/clipped/ghsl_GHS_POP_E2025_GLOBE_R2023A_54009_100_V1_0_R8_C26_cma.tif"
MASTER_PLAN = PROJ / "master-plan/master_plan.gpkg"
LANDUSE_CATS = PROJ / "master-plan/landuse_categories.json"
MP_COLORS = PROJ / "maps-site/masterplan/data/colors.json"
MP_TILES = PROJ / "maps-site/masterplan/tiles"
MAPSV2 = PROJ / "maps-site/mapsv2/data"
WARDS = PROJ / "maps-site/chn/data/wards.geojson"
SHADE = PROJ / "chennai-shade/data"
BUILDINGS = SHADE / "buildings_overture.parquet"
OSM_INFRA = SHADE / "osm/infra.geojsons"

CMDA = "Chennai Metropolitan Development Authority"


def log(*a):
    print(*a, flush=True)


def run(*args, quiet=False):
    args = [str(a) for a in args]
    if not quiet:
        log("  $", " ".join(a if len(a) < 90 else a[:87] + "..." for a in args))
    subprocess.run(args, check=True)


def load_json(p):
    with open(p, encoding="utf-8") as f:
        return json.load(f)


def dump_json(obj, p, pretty=False):
    with open(p, "w", encoding="utf-8") as f:
        if pretty:
            json.dump(obj, f, ensure_ascii=False, indent=1)
        else:
            json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))


def write_grid(name, arr):
    """Raw little-endian bytes, gzipped (no header; shape lives in the manifest)."""
    assert arr.shape == (NY, NX), arr.shape
    raw = np.ascontiguousarray(arr).tobytes()
    p = OUT / f"{name}.bin.gz"
    p.write_bytes(gzip.compress(raw, compresslevel=9, mtime=0))
    log(f"  -> {p.name}  {arr.dtype}  {len(raw):,} B raw, {p.stat().st_size:,} B gz")
    return p.name


def read_grid(name, dtype):
    return np.frombuffer(gzip.decompress((OUT / f"{name}.bin.gz").read_bytes()), dtype).reshape(NY, NX)


def cell_centres():
    lon = W0 + (np.arange(NX) + 0.5) * CELL
    lat = N0 - (np.arange(NY) + 0.5) * CELL
    return np.meshgrid(lon, lat)


def lonlat_to_cell(lon, lat):
    return int(math.floor((N0 - lat) / CELL)), int(math.floor((lon - W0) / CELL))


# ══ 1-2  GHSL population and built-up surface ═══════════════════════════════
R_MOLL = 6378137.0   # ESRI:54009 as PROJ evaluates it (checked against gdaltransform to 1e-9 deg)


def moll_fwd(lon, lat):
    phi = np.radians(lat)
    th = phi.copy()
    for _ in range(40):
        th = th - (2 * th + np.sin(2 * th) - np.pi * np.sin(phi)) / (2 + 2 * np.cos(2 * th))
    return (2 * math.sqrt(2) / math.pi) * R_MOLL * np.radians(lon) * np.cos(th), math.sqrt(2) * R_MOLL * np.sin(th)


def moll_inv(x, y):
    th = np.arcsin(y / (math.sqrt(2) * R_MOLL))
    lat = np.degrees(np.arcsin((2 * th + np.sin(2 * th)) / math.pi))
    lon = np.degrees(math.pi * x / (2 * math.sqrt(2) * R_MOLL * np.cos(th)))
    return lon, lat


def ghsl_window(src):
    """Read the part of a Mollweide tile under the grid (with a margin) into numpy."""
    info = json.loads(subprocess.run(["gdalinfo", "-json", str(src)], capture_output=True, text=True, check=True).stdout)
    gt = info["geoTransform"]
    nodata = info["bands"][0].get("noDataValue")
    t = np.linspace(0, 1, 400)
    bx = np.concatenate([W0 + t * (E0 - W0), np.full_like(t, E0), W0 + t * (E0 - W0), np.full_like(t, W0)])
    by = np.concatenate([np.full_like(t, S0), S0 + t * (N0 - S0), np.full_like(t, N0), S0 + t * (N0 - S0)])
    X, Y = moll_fwd(bx, by)
    c0 = int(math.floor((X.min() - gt[0]) / gt[1])) - 3
    c1 = int(math.ceil((X.max() - gt[0]) / gt[1])) + 3
    r0 = int(math.floor((Y.max() - gt[3]) / gt[5])) - 3
    r1 = int(math.ceil((Y.min() - gt[3]) / gt[5])) + 3
    w, h = info["size"]
    assert 0 <= c0 and c1 <= w and 0 <= r0 and r1 <= h, "grid is not inside the GHSL tile"
    tmp = SCR / f"{Path(src).stem}_win.bin"
    run("gdal_translate", "-q", "-of", "ENVI", "-ot", "Float64", "-srcwin", c0, r0, c1 - c0, r1 - r0, src, tmp, quiet=True)
    a = np.fromfile(tmp, "<f8").reshape(r1 - r0, c1 - c0)
    if nodata is not None:
        a = np.where(a == nodata, 0.0, a)
    return np.where(a < 0, 0.0, a), (gt[0] + c0 * gt[1], gt[1], gt[3] + r0 * gt[5], gt[5])


def ghsl_supersample(src, k=8):
    """Independent check on gdalwarp: split every 100 m source cell into k x k parts,
    inverse-project each part's centre and drop its share into the grid cell it lands in.
    Returns (grid, total of the source that falls inside the box)."""
    a, (x0, dx, y0, dy) = ghsl_window(src)
    out = np.zeros(NX * NY)
    off = (np.arange(k) + 0.5) / k
    for i in range(a.shape[0]):
        row = a[i]
        nz = np.nonzero(row)[0]
        if nz.size == 0:
            continue
        xs = x0 + (nz[:, None] + off[None, :]) * dx
        ys = y0 + (i + off) * dy
        xx = np.broadcast_to(xs[:, None, :], (nz.size, k, k))
        yy = np.broadcast_to(ys[None, :, None], (nz.size, k, k))
        lon, lat = moll_inv(xx, yy)
        v = np.broadcast_to((row[nz] / (k * k))[:, None, None], (nz.size, k, k))
        cc = np.floor((lon - W0) / CELL).astype(np.int64)
        rr = np.floor((N0 - lat) / CELL).astype(np.int64)
        ok = (cc >= 0) & (cc < NX) & (rr >= 0) & (rr < NY)
        out += np.bincount(rr[ok] * NX + cc[ok], weights=v[ok], minlength=NX * NY)
    out = out.reshape(NY, NX)
    return out, float(out.sum())


def ghsl_sum(src, key):
    info = json.loads(subprocess.run(["gdalinfo", "-json", str(src)], capture_output=True, text=True, check=True).stdout)
    nodata = info["bands"][0].get("noDataValue")
    tmp = SCR / f"{key}_sum.bin"
    run("gdalwarp", "-overwrite", "-q", "-t_srs", "EPSG:4326", "-te", W0, S0, E0, N0, "-ts", NX, NY,
        "-r", "sum", "-ot", "Float64", "-srcnodata", nodata, "-dstnodata", -1, "-of", "ENVI", src, tmp)
    a = np.fromfile(tmp, "<f8").reshape(NY, NX)
    return np.where(a < 0, 0.0, a)


def cma_clip_total():
    """Reference only: the popdense CMA clip (nearest-neighbour, cut to the CMA)."""
    tmp = SCR / "pop_cma_clip.bin"
    run("gdal_translate", "-q", "-of", "ENVI", "-ot", "Float64", POP_CMA, tmp, quiet=True)
    info = json.loads(subprocess.run(["gdalinfo", "-json", str(POP_CMA)], capture_output=True, text=True, check=True).stdout)
    w, h = info["size"]
    gt = info["geoTransform"]
    a = np.fromfile(tmp, "<f8").reshape(h, w)
    a = np.where(a < 0, 0.0, a)
    lon = gt[0] + (np.arange(w) + 0.5) * gt[1]
    lat = gt[3] + (np.arange(h) + 0.5) * gt[5]
    inside = ((lat >= S0) & (lat < N0))[:, None] & ((lon >= W0) & (lon < E0))[None, :]
    return float(a.sum()), float(a[inside].sum())


def step_ghsl(M):
    for key, src, label, unit, rounding_note in (
        ("pop", POP_TILE, "Residents", "people",
         "people per ~100 m cell, rounded to whole people"),
        ("built", BUILT_TILE, "Built-up surface", "m2",
         "square metres of building footprint per cell (a ~9,700 m2 cell is at most ~9,700)"),
    ):
        log(f"[{key}] gdalwarp -r sum from {src.name}")
        g = ghsl_sum(src, key)
        ss, ss_total = ghsl_supersample(src)
        q = np.clip(np.rint(g), 0, 65535).astype("<u2")
        rel = (g.sum() - ss_total) / ss_total
        log(f"  source inside the box (8x8 supersampled tile) {ss_total:,.0f}")
        log(f"  gdalwarp -r sum                               {g.sum():,.0f}  ({rel:+.2e})")
        log(f"  after rounding to uint16                      {int(q.sum()):,}  max {int(q.max()):,}")
        assert abs(rel) < 1e-3, "gdalwarp -r sum did not conserve the total"
        entry = {
            "file": write_grid(key, q), "encoding": "uint16", "unit": unit, "label": label,
            "total": int(q.sum()), "max": int(q.max()), "note": rounding_note,
            "source": f"GHSL {src.stem.split('_GLOBE')[0].replace('_', '-')} R2023A, 100 m Mollweide tile R8_C26, "
                      "resampled with gdalwarp -r sum (area-weighted; totals conserved)",
            "check": {"sourceInBox": round(ss_total), "warpedFloat": round(float(g.sum())), "final": int(q.sum())},
        }
        if key == "pop":
            full, inbox = cma_clip_total()
            entry["check"]["popdenseCmaClip"] = {"wholeFile": round(full), "inBox": round(inbox),
                                                 "note": "nearest-neighbour clip to the CMA outline; reference only"}
            log(f"  popdense *_cma.tif (nearest-neighbour, CMA cut): whole {full:,.0f}, in box {inbox:,.0f}")
        M["grids"][key] = entry


# ══ 3  land use from the CMDA master plan ═══════════════════════════════════
LANDUSE_CLASSES = [
    # id, key, label, colour (planning colours: residential yellow, commercial red, ...)
    (1, "residential", "Residential", "#F4D35E"),
    (2, "mixed", "Mixed residential", "#F29E4C"),
    (3, "commercial", "Commercial", "#E4572E"),
    (4, "industrial", "Industrial", "#8E6BBF"),
    (5, "institutional", "Institutional / public & semi-public", "#3B6FD4"),
    (6, "open", "Open space, parks & forest", "#4CAF50"),
    (7, "agricultural", "Agricultural / non-urban", "#C5E1A5"),
    (8, "water", "Water bodies & catchment", "#8ED1E6"),
    (9, "transport", "Transport (roads, rail, airport)", "#9E9E9E"),
    (10, "vacant", "Vacant / urbanisable", "#E6DCCB"),
    (11, "special", "Special, hazardous & other", "#C2185B"),
]

LANDUSE_GROUPS = {
    1: ["Primary Residential", "Residential", "Residence-Existing", "Residence-Proposed",
        "Primary-Residence-Existing", "Primary-Residence-Proposed", "Proposed Residential",
        "Sparse-Residence-Existing", "Sparse-Residence-Proposed", "Sparse-Residential-Existing",
        "Sparse-Residential-Proposed", "EWS-Residence-Existing", "EWS-Residence-Proposed",
        "Natham Area (ARA)"],                       # natham = village house sites
    2: ["Mixed Residential", "Miixed Residential", "Mixed-Residence-Existing", "Mixed-Residence-Proposed",
        "Multi-Use-Zone-Existing", "Multi-Use-Zone-Proposed"],
    3: ["Commercial", "Commercial-Existing", "Commercial-Proposed", "Proposed Commercial",
        "Tourism Development"],
    4: ["Industrial", "Industrial-Existing", "Industrial-Proposed", "Proposed Industrial", "Light Industrial",
        "General Industrial", "General-Industrial-Existing", "General-Industrial-Proposed",
        "General-Industrial--Proposed", "Controlled-Industrial-Existing", "Controlled-Industrial-Proposed",
        "Controlled-Industrial-l-Existing", "Controlled-Industrial-l-Proposed", "Controlled-Industrial--Proposed"],
    5: ["Institutional", "Public-Semi-Public-Existing", "Public-Semi-Public-Proposed", "Educational-Existing",
        "Educational-Proposed", "Burial-Existing", "Burial-Proposed"],
    6: ["Open Space and Recreational", "Green-Strip-Existing", "Green-Strip-Proposed",
        "Preserved-Open-Place-Existing", "Preserved-Open-Place-Proposed", "Green Belt along NH Road Bye passes",
        "Reserved Forest", "Reserve-Forest-Existing", "Wooded-Area-Existing", "Wooded-Area-Proposed"],
    7: ["Agricultural", "Agricultural- Wet-Land Existing", "Agricultural- Dry-Land Existing",
        "Agricultural-Dry-Land Existing", "Agricultural-Dry-Land-Irrigated", "Agricultural-Wet-Land Existing",
        "Agricultural-Wet-Land-Irrigated", "Agricultural- Wet-Land Proposed", "Agricultural-Wet-Land Proposed",
        "Agricultural-Dry-Land Proposed", "Agricultural-Existing", "Agriculture Use", "Plantations-Agricultural",
        "Non-Urban", "Non Urban use zone", "Primary-Vegetative-Use-Zone-Existing",
        "Primary-Vegetative-Use-Zone-Proposed",
        "Restricted Development Zone (ARA)"],       # aquifer-recharge area: farmland, development restricted
    8: ["Water", "Water Body", "Water Bodies", "Redhills Catchment Area", "Pallikkaranai Swamp Area", "Salt Pan"],
    9: ["Road", "Other-Roads", "Village-Road", "Village Road", "Municipal-Road", "District-Roads", "State-Highway",
        "National-Highway", "Bye-Pass-Road", "Bye Pass Road", "Proposed-Bye-Pass-Road", "Proposed-Road",
        "Outer Ring Road", "Street Alignment", "Forest-Road", "Transportation", "Rail", "ICC Rail",
        "Railway-Broad-Gauge", "Railway-Meter-Gauge", "Railway-Narrow-Gauge", "Railway-Land-Existing",
        "Railway-Land-Proposed", "Proposed-Railway line", "Proposed-Railroad"],
    10: ["Urbanisable", "Vacant-Area", "Vacant-Area\r\nVacant-Area", "Urban-Area"],
    11: ["Special and Hazardous", "Special-Hazardous-Industrial-Existing", "Special-Hazardous-Industrial-Proposed",
         "Special-Hazardous-Industrial--Proposed", "Others", "Area around IAF station prohibited for development",
         "Area within 100m from IAF Boundary Prohibited for Development", "Area within 90m from CVRDE Boundary",
         "Area within 90m from CVRDE Boundary Prohibited for Development", "Prohibited-Zone-Existing",
         "Prohibited-Zone-Proposed", "Sterilised-Zone-Existing", "CRZ-I", "CRZ-III",
         "Coastal-Regulation-Zone-Existing", "Monument-Zone-Existing"],
    0: ["UNKNOWN", "Unknown", "NULL123"],
}
LANDUSE_MAP = {raw: cid for cid, raws in LANDUSE_GROUPS.items() for raw in raws}

# Where plan polygons overlap (rare: the CMDA polygons sum to ~1,199 km2 over the
# ~1,189 km2 old CMA), later burns win: broad zones first, then the specific
# overlays (open space, water, transport) on top.
BURN_ORDER = [7, 10, 1, 2, 3, 4, 5, 11, 6, 8, 9]
SUB = 5                    # 5 x 5 sub-cells of 0.00018 deg (~20 m) per grid cell
MIN_COVER = 8              # a cell needs >= 8 of its 25 sub-cells inside the plan to get a class
AIRPORT_OVERRIDE = True    # CMDA codes Chennai airport "Institutional"; class 9 says airports are transport


def sql_str(s):
    """SQLite string literal, with control characters spelled as char(n)."""
    parts, buf = [], ""
    for ch in s:
        if ord(ch) < 32:
            if buf:
                parts.append("'" + buf.replace("'", "''") + "'")
                buf = ""
            parts.append(f"char({ord(ch)})")
        else:
            buf += ch
    if buf or not parts:
        parts.append("'" + buf.replace("'", "''") + "'")
    return " || ".join(parts)


def step_landuse(M):
    cats = [c for c, _ in load_json(LANDUSE_CATS)]
    missing = [c for c in cats if c not in LANDUSE_MAP]
    assert not missing, f"unmapped land-use strings: {missing}"
    found = subprocess.run(["ogrinfo", "-ro", "-q", "-sql",
                            f"SELECT DISTINCT landuse FROM existing_master_plan WHERE planning_authority = {sql_str(CMDA)}",
                            str(MASTER_PLAN)], capture_output=True, text=True, check=True).stdout
    cmda_vals = re.findall(r"landuse \(String\) = (.*)", found)
    assert all(v in LANDUSE_MAP for v in cmda_vals), [v for v in cmda_vals if v not in LANDUSE_MAP]
    log(f"[landuse] {len(LANDUSE_MAP)} raw strings mapped; CMDA layer uses {len(cmda_vals)}")

    case = "CASE landuse " + " ".join(f"WHEN {sql_str(r)} THEN {c}" for r, c in LANDUSE_MAP.items()) + " ELSE 0 END"
    prio = "CASE cls " + " ".join(f"WHEN {c} THEN {i}" for i, c in enumerate(BURN_ORDER)) + " ELSE 99 END"
    sql = (f"SELECT geom, cls FROM (SELECT geom, {case} AS cls FROM existing_master_plan "
           f"WHERE planning_authority = {sql_str(CMDA)}) WHERE cls > 0 ORDER BY {prio}")
    fine = SCR / "landuse20.bin"
    fw, fh = NX * SUB, NY * SUB
    run("gdal_rasterize", "-q", "-a", "cls", "-sql", sql, "-te", W0, S0, E0, N0, "-ts", fw, fh,
        "-ot", "Byte", "-init", 0, "-of", "ENVI", MASTER_PLAN, fine)
    lu = np.fromfile(fine, np.uint8).reshape(fh, fw).copy()

    overrides = []
    if AIRPORT_OVERRIDE:
        feats = []
        with open(OSM_INFRA, encoding="utf-8") as f:
            for line in f:
                line = line.strip().lstrip("\x1e")
                if line:
                    ft = json.loads(line)
                    if ft["properties"].get("aeroway") == "aerodrome" and \
                            ft["properties"].get("name") == "Chennai International Airport":
                        feats.append(ft)
        if feats:
            src = SCR / "airport.geojson"
            dump_json({"type": "FeatureCollection", "features": feats}, src)
            mask_p = SCR / "airport20.bin"
            run("gdal_rasterize", "-q", "-burn", 1, "-te", W0, S0, E0, N0, "-ts", fw, fh,
                "-ot", "Byte", "-init", 0, "-of", "ENVI", src, mask_p)
            mask = np.fromfile(mask_p, np.uint8).reshape(fh, fw) > 0
            was = Counter(lu[mask].tolist())
            lu[mask] = 9
            overrides.append({
                "classId": 9, "where": "OpenStreetMap aeroway=aerodrome 'Chennai International Airport'",
                "why": "the CMDA plan codes part of the airport 'Institutional' and leaves the rest unmapped",
                "subCells": int(mask.sum()), "replaced": {str(k): v for k, v in sorted(was.items())}})
            log(f"  airport override: {int(mask.sum()):,} sub-cells -> 9 (were {dict(sorted(was.items()))})")

    blk = lu.reshape(NY, SUB, NX, SUB)
    counts = np.stack([(blk == c).sum(axis=(1, 3)) for c in range(1, 12)])     # (11, NY, NX)
    valid = counts.sum(axis=0)
    dom = (np.argmax(counts, axis=0) + 1).astype(np.uint8)
    dom[valid < MIN_COVER] = 0
    hist = Counter(dom.ravel().tolist())
    M["grids"]["landuse"] = {
        "file": write_grid("landuse", dom), "encoding": "uint8", "nodata": 0,
        "label": "Master-plan land use (dominant class)",
        "source": "CMDA Second Master Plan land use ('existing_master_plan', TNGIS GI Viewer WFS), "
                  f"planning_authority = '{CMDA}'",
        "method": f"rasterised at 0.00018 deg (~20 m), burn order {BURN_ORDER} (later wins where polygons "
                  f"overlap); each grid cell takes the most common class among its {SUB}x{SUB} sub-cells; "
                  f"cells with fewer than {MIN_COVER} of {SUB * SUB} sub-cells inside the plan are 0",
        "classes": [{"id": i, "key": k, "label": l, "color": c} for i, k, l, c in LANDUSE_CLASSES],
        "mapping": dict(sorted(LANDUSE_MAP.items(), key=lambda kv: (kv[1], kv[0]))),
        "overrides": overrides,
        "histogram": {str(k): hist.get(k, 0) for k in range(0, 12)},
    }
    log("  class histogram (cells):", {k: hist.get(k, 0) for k in range(12)})


# ══ 4  MTC bus movements per day ═══════════════════════════════════════════
def supercover(gx, gy):
    """Every grid cell a polyline passes through (exact: splits each segment at grid lines)."""
    ax, ay, bx, by = gx[:-1], gy[:-1], gx[1:], gy[1:]
    dx, dy = bx - ax, by - ay
    nseg = len(ax)
    segs, ts = [np.arange(nseg), np.arange(nseg)], [np.zeros(nseg), np.ones(nseg)]
    for a0, d, lo_v, hi_v in ((ax, dx, np.minimum(ax, bx), np.maximum(ax, bx)),
                              (ay, dy, np.minimum(ay, by), np.maximum(ay, by))):
        lo = np.floor(lo_v) + 1
        hi = np.ceil(hi_v) - 1
        n = np.maximum(0, hi - lo + 1).astype(np.int64)
        if n.sum() == 0:
            continue
        s = np.repeat(np.arange(nseg), n)
        k = lo[s] + (np.arange(n.sum()) - np.repeat(np.cumsum(n) - n, n))
        segs.append(s)
        ts.append((k - a0[s]) / d[s])
    s = np.concatenate(segs)
    t = np.concatenate(ts)
    o = np.lexsort((t, s))
    s, t = s[o], t[o]
    same = s[1:] == s[:-1]
    tm = ((t[1:] + t[:-1]) / 2)[same]
    sm = s[:-1][same]
    px = np.floor(ax[sm] + tm * dx[sm]).astype(np.int64)
    py = np.floor(ay[sm] + tm * dy[sm]).astype(np.int64)
    ok = (px >= 0) & (px < NX) & (py >= 0) & (py < NY)
    return np.unique(py[ok] * NX + px[ok])


def step_bus(M):
    # Same filter as transit-density/src/prep.py (see its ARCHITECTURE.md): trips/day per working
    # from the timetable; workings active in only one hour of the day (depot positioning moves,
    # one-off specials) or with no timetable are dropped. Each working counts once per cell.
    tim = load_json(MAPSV2 / "timings.json")
    routes = load_json(MAPSV2 / "mtc_routes.geojson")["features"]

    def active_hours(code):
        v = tim.get(str(code))
        return sum(1 for h in (v.get("hours") or []) if h > 0) if v else 0

    g = np.zeros(NX * NY, np.int64)
    kept = dropped = kept_trips = dropped_trips = 0
    for f in routes:
        p = f["properties"]
        trips = int(p.get("trips") or 0)
        if trips <= 0:
            continue
        if active_hours(p.get("code")) <= 1:
            dropped += 1
            dropped_trips += trips
            continue
        geom = f["geometry"]
        parts = [geom["coordinates"]] if geom["type"] == "LineString" else geom["coordinates"]
        cells = [supercover((c[:, 0] - W0) / CELL, (N0 - c[:, 1]) / CELL)
                 for c in (np.asarray(pt, float)[:, :2] for pt in parts) if len(c) >= 2]
        if not cells:
            continue
        g[np.unique(np.concatenate(cells))] += trips
        kept += 1
        kept_trips += trips
    gmax = int(g.max())
    q = np.clip(g, 0, 65535).astype("<u2").reshape(NY, NX)
    log(f"[bus] {kept:,} workings / {kept_trips:,} trips/day kept; dropped {dropped:,} single-hour or "
        f"untimetabled workings / {dropped_trips:,} trips; max cell {gmax:,}"
        f"{' (clipped to 65535)' if gmax > 65535 else ''}")
    M["grids"]["bus"] = {
        "file": write_grid("bus", q), "encoding": "uint16", "unit": "bus trips/day",
        "label": "Scheduled MTC bus movements per day",
        "max": int(q.max()), "maxUnclipped": gmax, "cellsServed": int((q > 0).sum()),
        "workings": kept, "tripsPerDay": kept_trips,
        "excluded": {"workings": dropped, "tripsPerDay": dropped_trips,
                     "rule": "active in only one hour of the day, or no timetable (transit-density/ARCHITECTURE.md)"},
        "method": "every scheduled working (route code + direction) is traced through the grid (supercover) "
                  "and adds its timetabled trips/day once to each cell it passes through",
        "source": "MTC routes and timetables via the Chennai One app (maps-site/mapsv2/data)",
    }


# ══ 5  master-plan tiles (copied) ═══════════════════════════════════════════
def pmtiles_meta(path):
    with open(path, "rb") as f:
        h = f.read(127)
        assert h[:7] == b"PMTiles" and h[7] == 3, f"{path}: not PMTiles v3"
        _, _, meta_off, meta_len = struct.unpack("<4Q", h[8:40])
        internal_comp = h[97]
        minz, maxz = h[100], h[101]
        bounds = [v / 1e7 for v in struct.unpack("<4i", h[102:118])]
        f.seek(meta_off)
        m = f.read(meta_len)
    if internal_comp == 2:
        m = gzip.decompress(m)
    return {"minzoom": minz, "maxzoom": maxz, "bounds": bounds}, json.loads(m)


def step_mp_tiles(M):
    colors = load_json(MP_COLORS)
    for ver in ("existing", "proposed"):
        src = MP_TILES / f"{ver}.pmtiles"
        name = f"landuse_{ver}.pmtiles"
        shutil.copyfile(src, OUT / name)
        hdr, meta = pmtiles_meta(OUT / name)
        layer = meta["vector_layers"][0]["id"]
        vals = []
        for l in meta.get("tilestats", {}).get("layers", []):
            for a in l.get("attributes", []):
                if l["layer"] == layer and a["attribute"] == "landuse":
                    vals = a["values"]
        cls_color = {i: c for i, _, _, c in LANDUSE_CLASSES}
        M["tiles"][f"landuse_{ver}"] = {
            "file": name, "sourceLayer": layer, "attr": "landuse",
            "minzoom": hdr["minzoom"], "maxzoom": hdr["maxzoom"], "bounds": hdr["bounds"],
            "fields": sorted(meta["vector_layers"][0].get("fields", {})),
            "label": f"CMDA master plan ({ver})",
            "colors": {v: colors.get(v) or cls_color.get(LANDUSE_MAP.get(v, 11), "#c9ced6") for v in vals},
            "defaultColor": "#c9ced6",
            "source": f"maps-site/masterplan/tiles/{ver}.pmtiles (CMDA features only)",
        }
        log(f"[tiles] {name}: layer '{layer}', z{hdr['minzoom']}-{hdr['maxzoom']}, {len(vals)} land-use values")


# ══ 6  building footprints ══════════════════════════════════════════════════
def step_buildings(M, minzoom=13):
    seq = SCR / "buildings.geojsonl"
    out = OUT / "buildings.pmtiles"
    t0 = time.time()
    if seq.exists():
        seq.unlink()
    run("ogr2ogr", "-f", "GeoJSONSeq", seq, BUILDINGS, "-spat", W0, S0, E0, N0,
        "-select", "height,num_floors", "-lco", "COORDINATE_PRECISION=7", "-nln", "buildings")
    n = sum(1 for _ in open(seq, "rb"))
    log(f"[buildings] {n:,} footprints in the box  ({time.time() - t0:.0f} s)")
    tmpdir = SCR / "tippecanoe_tmp"
    tmpdir.mkdir(exist_ok=True)
    run("tippecanoe", "-o", out, "-l", "buildings", "-n", "Chennai building footprints",
        "-A", "Overture Maps Foundation", f"-Z{minzoom}", "-z15", "--drop-smallest-as-needed",
        "-P", "-t", tmpdir, "--force", "--quiet", seq)
    hdr, meta = pmtiles_meta(out)
    size = out.stat().st_size
    log(f"  -> {out.name}  {size / 1e6:.1f} MB  z{hdr['minzoom']}-{hdr['maxzoom']}  ({time.time() - t0:.0f} s)")
    strat = meta.get("strategies", [])
    drops = {z: s.get("dropped_as_needed", 0) for z, s in enumerate(strat) if s and s.get("dropped_as_needed")}
    log(f"  smallest-first drops per zoom: {drops}")
    M["tiles"]["buildings"] = {
        "file": out.name, "sourceLayer": "buildings", "minzoom": hdr["minzoom"], "maxzoom": hdr["maxzoom"],
        "bounds": hdr["bounds"], "features": n,
        "attrs": {"height": "metres, where Overture has it (rare)", "num_floors": "where Overture has it (~0.3%)"},
        "droppedPerZoom": {str(z): v for z, v in drops.items()},
        "note": ("every footprint is kept at every zoom (only sub-pixel slivers are merged)" if not drops else
                 "the smallest footprints are dropped where a tile would exceed 500 kB (droppedPerZoom)"),
        "source": "Overture Maps Foundation buildings (chennai-shade/data/buildings_overture.parquet)",
    }
    seq.unlink()
    shutil.rmtree(tmpdir, ignore_errors=True)
    return size


# ══ helpers for vectors: titles, Douglas-Peucker, shared-boundary simplify ═══
ACRONYMS = {"IIT", "ITI", "ICF", "MTC", "LIC", "IOC", "ESI", "HCL", "TCS", "DLF", "AVM", "SRM", "VGP", "VIT",
            "EB", "PH", "GH", "IT", "AG", "DMS", "RBI", "IOB", "SBI", "TNHB", "MMDA", "CIT", "VOC", "ECR", "OMR",
            "GNT", "GST", "NH", "SH", "RTO", "PWD", "DAV", "TNEB", "CMRL", "MRTS", "SIDCO", "SIPCOT", "TIDEL",
            "ELCOT", "ESIC", "CPCL", "MRF", "BHEL", "HVF", "OTA", "AFS", "CRPF", "IAF", "MEPZ", "MGR", "TVS",
            "CMBT", "MKB", "KK", "JJ", "TTK", "MIT", "ICAT", "TNSTC", "SETC", "BSNL", "TNPL", "CLRI", "IOCL",
            "HP", "BPCL", "NIOT", "CPWD", "TB", "TV", "UTI", "KFC", "SRP", "MCC", "GKM", "MMM", "MRC", "RK", "SS",
            "MMC", "ITC", "SVS", "TNPSC", "IRT", "LB"}
SMALL = {"of", "and", "to", "the", "in", "on", "near", "via", "at", "by", "for", "or"}
NOT_ACRONYM = {"st", "jn", "rd", "dr", "mr", "ms", "sr", "jr", "pt", "ft", "rly", "stn", "pvt", "ltd", "nr", "hr"}


def title(s):
    s = " ".join(str(s).replace("\r", " ").replace("\n", " ").split())
    first = [True]

    def fix(m):
        w = m.group(0)
        lw = w.lower()
        is_first = first[0]
        first[0] = False
        if w.upper() in ACRONYMS:
            return w.upper()
        if len(w) > 1 and lw not in NOT_ACRONYM and not re.search(r"[aeiouy]", lw):
            return w.upper()
        if lw in SMALL and not is_first:
            return lw
        return lw[:1].upper() + lw[1:]
    return re.sub(r"[A-Za-z]+(?:'[A-Za-z]+)*", fix, s)


KM_LON = 111.320 * math.cos(math.radians(13.05))
KM_LAT = 110.574


def dp_keep(xy, tol):
    """Douglas-Peucker on an (n, 2) metric array; keeps both ends. Returns kept indices."""
    n = len(xy)
    keep = np.zeros(n, bool)
    keep[0] = keep[-1] = True
    stack = [(0, n - 1)]
    while stack:
        a, b = stack.pop()
        if b <= a + 1:
            continue
        p = xy[a + 1:b]
        A, B = xy[a], xy[b]
        d = B - A
        L2 = float(d @ d)
        if L2 == 0:
            dist = np.hypot(p[:, 0] - A[0], p[:, 1] - A[1])
        else:
            t = np.clip(((p - A) @ d) / L2, 0, 1)
            dist = np.hypot(p[:, 0] - (A[0] + t * d[0]), p[:, 1] - (A[1] + t * d[1]))
        i = int(np.argmax(dist))
        if dist[i] > tol:
            m = a + 1 + i
            keep[m] = True
            stack += [(a, m), (m, b)]
    return np.nonzero(keep)[0]


Q = 10 ** 6   # coordinate keys: integer micro-degrees


def keys_to_m(keys):
    k = np.asarray(keys, float)
    return np.column_stack([k[:, 0] / Q * KM_LON * 1000, k[:, 1] / Q * KM_LAT * 1000])


def dp_keys(keys, tol_m):
    return [keys[i] for i in dp_keep(keys_to_m(keys), tol_m)]


def simplify_polygons(geoms, tol_m, ndigits=5):
    """Simplify a set of (Multi)Polygons so that a boundary shared by two features is
    simplified once and stays shared (TopoJSON-style arcs split at junction vertices)."""
    def key(c):
        return (round(c[0] * Q), round(c[1] * Q))
    rings, struct_ = [], []
    for g in geoms:
        polys = [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]
        ps = []
        for poly in polys:
            rs = []
            for r in poly:
                ks = [key(c) for c in r]
                ks = [k for i, k in enumerate(ks) if i == 0 or k != ks[i - 1]]
                if ks[0] == ks[-1]:
                    ks = ks[:-1]
                if len(ks) >= 3:
                    rs.append(len(rings))
                    rings.append(ks)
            if rs:
                ps.append(rs)
        struct_.append(ps)
    nb = defaultdict(set)
    for ks in rings:
        n = len(ks)
        for i, k in enumerate(ks):
            nb[k].add(ks[i - 1])
            nb[k].add(ks[(i + 1) % n])
    junction = {k for k, v in nb.items() if len(v) > 2}
    cache = {}

    def arc(seq):
        rev = seq[::-1]
        canon, flip = (seq, False) if seq <= rev else (rev, True)
        if canon not in cache:
            cache[canon] = tuple(dp_keys(list(canon), tol_m))
        res = list(cache[canon])
        return res[::-1] if flip else res

    out = []
    for ks in rings:
        n = len(ks)
        js = [i for i, k in enumerate(ks) if k in junction]
        if not js:   # a ring nobody shares a junction with: canonical start + direction
            i0 = min(range(n), key=lambda i: ks[i])
            r = ks[i0:] + ks[:i0]
            alt = [r[0]] + r[1:][::-1]
            flip = alt < r
            c = tuple((alt if flip else r) + [r[0]])
            if c not in cache:
                cache[c] = tuple(dp_keys(list(c), tol_m))
            res = list(cache[c])
            ring = ([res[0]] + res[1:-1][::-1] + [res[0]]) if flip else res
        else:
            r = ks[js[0]:] + ks[:js[0]]
            jp = [i - js[0] for i in js] + [n]
            ring = []
            for a, b in zip(jp[:-1], jp[1:]):
                seg = tuple(r[a:b + 1]) if b < n else tuple(r[a:] + [r[0]])
                ring.extend(arc(seg)[:-1])
            ring.append(ring[0])
        if len(set(ring)) < 3:
            ring = ks + [ks[0]]
        out.append([[round(x / Q, ndigits), round(y / Q, ndigits)] for x, y in ring])
    res = []
    for ps in struct_:
        polys = [[out[i] for i in rs] for rs in ps]
        res.append({"type": "Polygon", "coordinates": polys[0]} if len(polys) == 1
                   else {"type": "MultiPolygon", "coordinates": polys})
    return res


def nverts(g):
    c = g["coordinates"]
    return sum(len(r) for r in c) if g["type"] == "Polygon" else sum(len(r) for p in c for r in p)


def fc(features):
    return {"type": "FeatureCollection", "features": features}


# ══ 7  bus stops ════════════════════════════════════════════════════════════
def step_bus_stops(M):
    feats = []
    for f in load_json(MAPSV2 / "bus_stops.geojson")["features"]:
        g = f.get("geometry")
        if not g or g["type"] != "Point":
            continue
        p = f["properties"]
        x, y = g["coordinates"][:2]
        feats.append({"type": "Feature", "properties": {"name": title(p.get("Stop Name") or ""),
                                                        "n": int(p.get("nroutes") or 0)},
                      "geometry": {"type": "Point", "coordinates": [round(x, 5), round(y, 5)]}})
    dump_json(fc(feats), OUT / "bus_stops.geojson")
    log(f"[bus_stops] {len(feats):,} stops")
    M["vectors"]["bus_stops"] = "bus_stops.geojson"
    M["vectorInfo"]["bus_stops"] = {"features": len(feats), "props": {"name": "stop name (title-cased)",
                                                                      "n": "number of MTC routes serving the stop"},
                                    "source": "MTC via Chennai One (maps-site/mapsv2/data/bus_stops.geojson)"}


# ══ 8  suburban rail + MRTS ════════════════════════════════════════════════
MRTS_CODES = {"MSB", "VLCY", "STM"}
STATION_CODES = {   # Indian Railways codes in metro_lines.geojson 'ln' (each checked against where its workings end)
    "MSB": "Chennai Beach", "MAS": "Chennai Central", "MS": "Chennai Egmore", "TBM": "Tambaram",
    "CGL": "Chengalpattu", "STM": "St. Thomas Mount", "VLCY": "Velachery", "TRL": "Tiruvallur",
    "GPD": "Gummidipoondi", "AJJ": "Arakkonam", "AVD": "Avadi", "PTMS": "Pattabiram Military Siding",
    "PAB": "Pattabiram", "SPE": "Sullurpeta", "TRT": "Tiruttani", "GI": "Guduvancheri", "TMLP": "Tirumalpur",
    "CJ": "Kanchipuram", "PON": "Ponneri", "ENR": "Ennore", "TI": "Tiruninravur", "KBT": "Kadambattur",
}
STATION_RENAME = {"Pattabiram 'E' Depot": "Pattabiram East Depot", "Pattabiram M Siding": "Pattabiram Military Siding"}


def densify_m(xy, step):
    """Points every ~step metres along a metric polyline (vertices kept)."""
    out = [xy[:1]]
    for a, b in zip(xy[:-1], xy[1:]):
        n = max(1, int(math.ceil(math.hypot(*(b - a)) / step)))
        t = (np.arange(1, n + 1) / n)[:, None]
        out.append(a + t * (b - a))
    return np.concatenate(out)


def merge_parallel(chains, tol=25.0, step=8.0, min_run=40.0):
    """Collapse near-parallel strands (separate tracks a few metres apart) into one line.
    Strands are taken busiest-first; a later strand of the same kind keeps only the stretches
    that are more than `tol` m from everything already kept, and each kept stretch is joined
    onto the line it leaves or meets."""
    grids = defaultdict(lambda: defaultdict(list))
    out = []
    for ch in sorted(chains, key=lambda c: (-c["w"], -c["len"])):
        xy = densify_m(keys_to_m(ch["keys"]), step)
        H = grids[ch["kind"]]
        near = [None] * len(xy)
        for i, (x, y) in enumerate(xy):
            cx, cy = int(x // tol), int(y // tol)
            best, bd = None, tol * tol
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    for p in H.get((cx + dx, cy + dy), ()):
                        d2 = (p[0] - x) ** 2 + (p[1] - y) ** 2
                        if d2 <= bd:
                            best, bd = p, d2
            near[i] = best
        free = np.array([p is None for p in near])
        i, n = 0, len(xy)
        while i < n:
            if not free[i]:
                i += 1
                continue
            j = i
            while j < n and free[j]:
                j += 1
            run = xy[i:j]
            if i > 0:
                run = np.vstack([near[i - 1], run])
            if j < n:
                run = np.vstack([run, near[j]])
            length = float(np.hypot(*np.diff(run, axis=0).T).sum()) if len(run) > 1 else 0.0
            if len(run) > 1 and (length >= min_run or (i == 0 and j == n)):
                out.append({**ch, "xy": run})
            i = j
        for x, y in xy:
            H[(int(x // tol), int(y // tol))].append((x, y))
    return out


def linemerge(lines):
    """Join polylines that meet end to end where exactly two ends touch."""
    lines = [[tuple(c) for c in l] for l in lines]
    while True:
        ends = defaultdict(list)
        for i, l in enumerate(lines):
            ends[l[0]].append((i, 0))
            ends[l[-1]].append((i, 1))
        pair = next(((v[0], v[1]) for v in ends.values() if len(v) == 2 and v[0][0] != v[1][0]), None)
        if not pair:
            return [[list(c) for c in l] for l in lines]
        (i, ei), (j, ej) = pair
        a = lines[i] if ei == 1 else lines[i][::-1]
        b = lines[j] if ej == 0 else lines[j][::-1]
        lines = [l for k, l in enumerate(lines) if k not in (i, j)] + [a + b[1:]]


def step_rail(M, tol_m=10.0, parallel_m=25.0):
    feats = [f for f in load_json(MAPSV2 / "metro_lines.geojson")["features"]
             if f["properties"].get("line") != "Metro"]
    stations = [f for f in load_json(MAPSV2 / "metro_stations.geojson")["features"]
                if f["properties"].get("line") != "Metro" and f["geometry"]["type"] == "Point"]
    st_xy = np.array([f["geometry"]["coordinates"][:2] for f in stations], float)
    st_title = [title(f["properties"]["name"]) for f in stations]
    st_title = [STATION_RENAME.get(n, n) for n in st_title]

    def codes(f):
        return [c.strip() for c in (f["properties"].get("ln") or "").upper().replace("–", "-").split("-")]

    def code_name(c):   # unknown codes: the station nearest to where their workings end
        if c in STATION_CODES:
            return STATION_CODES[c]
        pts = [f["geometry"]["coordinates"][0 if codes(f)[0] == c else -1][:2] for f in feats if c in codes(f)]
        p = np.median(np.array(pts), axis=0)
        i = int(np.argmin(np.hypot((st_xy[:, 0] - p[0]) * KM_LON, (st_xy[:, 1] - p[1]) * KM_LAT)))
        return re.sub(r" (Jn\.|Suburban)$", "", st_title[i])

    corr_n = Counter(tuple(sorted(codes(f))) for f in feats)
    seg = {}
    for f in feats:
        c = codes(f)
        kind = "MRTS" if c and set(c) <= MRTS_CODES else "Suburban"
        ks = [(round(p[0] * Q), round(p[1] * Q)) for p in f["geometry"]["coordinates"]]
        for a, b in zip(ks[:-1], ks[1:]):
            if a != b:
                s = seg.setdefault((a, b) if a < b else (b, a), [set(), set(), 0])
                s[0].add(kind)
                s[1].add(tuple(sorted(c)))
                s[2] += 1
    order = {"MSB": 0, "MAS": 1, "MS": 2}

    def corridor_name(corr, kind):
        if kind == "MRTS":
            return "MRTS: Chennai Beach – Velachery – St. Thomas Mount"
        a, b = sorted(corr, key=lambda c: (order.get(c, 9), c))
        return f"{code_name(a)} – {code_name(b)}"

    attr = {}
    for s, (kinds, corrs, _) in seg.items():
        kind = "MRTS" if kinds == {"MRTS"} else "Suburban"
        attr[s] = (kind, corridor_name(max(corrs, key=lambda c: (corr_n[c], c)), kind))

    # chain the unique segments between junctions (or where the corridor label changes)
    adj = defaultdict(list)
    for a, b in seg:
        adj[a].append(b)
        adj[b].append(a)

    def sk(a, b):
        return (a, b) if a < b else (b, a)

    def brk(n):
        nb = adj[n]
        return len(nb) != 2 or attr[sk(n, nb[0])] != attr[sk(n, nb[1])]

    seen, chains = set(), []
    for n in [n for n in adj if brk(n)] + list(adj):
        for m in adj[n]:
            s = sk(n, m)
            if s in seen:
                continue
            seen.add(s)
            chain, prev, cur = [n, m], n, m
            while not brk(cur) and cur != n:
                nxt = adj[cur][0] if adj[cur][0] != prev else adj[cur][1]
                s2 = sk(cur, nxt)
                if s2 in seen:
                    break
                seen.add(s2)
                chain.append(nxt)
                prev, cur = cur, nxt
            ss = [sk(a, b) for a, b in zip(chain[:-1], chain[1:])]
            chains.append({"kind": attr[s][0], "name": attr[s][1], "keys": chain,
                           "w": max(seg[x][2] for x in ss),
                           "len": float(np.hypot(*np.diff(keys_to_m(chain), axis=0).T).sum())})
    strands = merge_parallel(chains, tol=parallel_m)

    groups = defaultdict(list)
    nv = 0
    for st in strands:
        xy = st["xy"][dp_keep(st["xy"], tol_m)]
        nv += len(xy)
        groups[(st["kind"], st["name"])].append(
            [[round(x / (KM_LON * 1000), 5), round(y / (KM_LAT * 1000), 5)] for x, y in xy])
    out = []
    for (kind, name), lines in sorted(groups.items(), key=lambda kv: (kv[0][0] != "MRTS", kv[0][1])):
        lines = linemerge(lines)
        out.append({"type": "Feature", "properties": {"kind": "line", "name": name, "line": kind},
                    "geometry": {"type": "MultiLineString", "coordinates": lines} if len(lines) > 1
                    else {"type": "LineString", "coordinates": lines[0]}})

    # stations: MRTS if the nearest track is MRTS-only; interchange where MRTS and suburban
    # trains share the track at the station (Beach, Fort, St. Thomas Mount)
    def seg_dist(points, segs):
        if not segs:
            return np.full(len(points), np.inf)
        A = keys_to_m([a for a, _ in segs])
        B = keys_to_m([b for _, b in segs])
        P = np.column_stack([points[:, 0] * KM_LON * 1000, points[:, 1] * KM_LAT * 1000])
        d = B - A
        L2 = np.maximum((d * d).sum(1), 1e-9)
        t = np.clip(((P[:, None, :] - A[None]) * d[None]).sum(2) / L2[None], 0, 1)
        proj = A[None] + t[..., None] * d[None]
        return np.hypot(*(P[:, None, :] - proj).transpose(2, 0, 1)).min(1)
    d_m = seg_dist(st_xy, [s for s, v in seg.items() if v[0] == {"MRTS"}])
    d_sh = seg_dist(st_xy, [s for s, v in seg.items() if v[0] == {"MRTS", "Suburban"}])
    d_s = seg_dist(st_xy, [s for s, v in seg.items() if v[0] == {"Suburban"}])
    n_far = 0
    for name, (x, y), dm, dsh, ds in zip(st_title, st_xy, d_m, d_sh, d_s):
        n_far += min(dm, dsh, ds) > 150
        props = {"kind": "station", "name": name,
                 "line": "MRTS" if dm < min(dsh, ds) and dsh > 30 else "Suburban"}
        if dsh <= 30:
            props["mrts"] = True
        out.append({"type": "Feature", "properties": props,
                    "geometry": {"type": "Point", "coordinates": [round(x, 5), round(y, 5)]}})
    dump_json(fc(out), OUT / "rail.geojson")
    lines = [f for f in out if f["properties"]["kind"] == "line"]
    sts = [f["properties"] for f in out if f["properties"]["kind"] == "station"]
    log(f"[rail] {len(feats)} workings -> {len(seg):,} unique track segments -> {len(chains)} chains -> "
        f"{len(strands)} strands after merging tracks within {parallel_m:.0f} m -> {len(lines)} corridor features, "
        f"{nv:,} vertices (Douglas-Peucker {tol_m:.0f} m)")
    log(f"  stations {len(sts)}: {sum(p['line'] == 'MRTS' for p in sts)} MRTS-only, interchange "
        f"{[p['name'] for p in sts if p.get('mrts')]}, {n_far} more than 150 m from track")
    for f in lines:
        g = f["geometry"]
        log(f"    {f['properties']['line']:<8} {f['properties']['name']:<52} "
            f"{len(g['coordinates']) if g['type'] == 'MultiLineString' else 1} part(s)")
    M["vectors"]["rail"] = "rail.geojson"
    M["vectorInfo"]["rail"] = {
        "lines": len(lines), "stations": len(sts),
        "props": {"kind": "'line' | 'station'",
                  "name": "line: corridor, named after the busiest service pattern on that track; station: name",
                  "line": "'Suburban' | 'MRTS'",
                  "mrts": "stations only: true where MRTS and suburban trains both call (Beach, Fort, St. Thomas Mount)"},
        "method": "the 800 suburban/MRTS workings are snapped to shared track vertices, so every track segment is "
                  "kept once; segments are chained between junctions, separate tracks running within "
                  f"{parallel_m:.0f} m of a busier one are folded into it, Douglas-Peucker {tol_m:.0f} m, and "
                  "the pieces are grouped into one feature per corridor",
        "source": "Southern Railway suburban/MRTS workings and stations via Chennai One (maps-site/mapsv2/data)",
    }


# ══ 9  wards, CMA, GCC ═════════════════════════════════════════════════════
def step_boundaries(M, tol_m=20.0):
    src = load_json(WARDS)["features"]
    geoms = simplify_polygons([f["geometry"] for f in src], tol_m)
    feats = []
    for f, g in zip(src, geoms):
        p = f["properties"]
        m = re.search(r"ward (\d+)\s*$", p.get("n", ""))
        feats.append({"type": "Feature", "properties": {"name": p.get("n"), "corp": p.get("c"),
                                                        "ward": int(m.group(1)) if m else None},
                      "geometry": g})
    dump_json(fc(feats), OUT / "wards.geojson")
    log(f"[wards] {len(feats)} wards, {sum(nverts(f['geometry']) for f in src):,} -> "
        f"{sum(nverts(g) for g in geoms):,} vertices")
    M["vectors"]["wards"] = "wards.geojson"
    M["vectorInfo"]["wards"] = {
        "features": len(feats), "props": {"name": "e.g. 'Greater Chennai ward 168'",
                                          "corp": "Greater Chennai | Tambaram | Avadi | Kancheepuram",
                                          "ward": "ward number"},
        "method": f"shared boundaries simplified once (arcs between junctions), Douglas-Peucker {tol_m:.0f} m",
        "source": "TNGIS urban-local-body wards, gap-filled (maps-site/chn/data/wards.geojson)"}

    cma = load_json(SHADE / "cma.geojson")["features"]
    gcc = [f for f in load_json(SHADE / "gcc.geojson")["features"]
           if (f.get("properties") or {}).get("Corporatio") == "Chennai" and f["geometry"]["coordinates"]]
    for key, fs, name in (("cma", cma, "Chennai Metropolitan Area (2022)"),
                          ("gcc", gcc, "Greater Chennai Corporation")):
        assert len(fs) == 1, (key, len(fs))
        g = simplify_polygons([fs[0]["geometry"]], tol_m)[0]
        dump_json(fc([{"type": "Feature", "properties": {"name": name}, "geometry": g}]), OUT / f"{key}.geojson")
        log(f"[{key}] {nverts(fs[0]['geometry']):,} -> {nverts(g):,} vertices")
        M["vectors"][key] = f"{key}.geojson"
        M["vectorInfo"][key] = {"props": {"name": name}, "method": f"Douglas-Peucker {tol_m:.0f} m",
                                "source": "karthi209/the-shapefile-project (via chennai-shade/data)"}


# ══ verification ════════════════════════════════════════════════════════════
def within_km(lat, lon, km=1.0):
    LON, LAT = cell_centres()
    p1, p2 = np.radians(lat), np.radians(LAT)
    a = np.sin((p2 - p1) / 2) ** 2 + np.cos(p1) * np.cos(p2) * np.sin(np.radians(LON - lon) / 2) ** 2
    return 2 * 6371.0088 * np.arcsin(np.sqrt(a)) <= km


def step_verify(M):
    log("[verify]")
    res = {}
    g = M["grids"]
    if (OUT / "pop.bin.gz").exists():
        pop = read_grid("pop", "<u2").astype(np.int64)
        c = g.get("pop", {}).get("check", {})
        log(f"  (a) population: source in box {c.get('sourceInBox', 0):,} | warped {c.get('warpedFloat', 0):,} | "
            f"uint16 grid {int(pop.sum()):,}")
        for nm, lat, lon in (("Chennai Central", 13.0827, 80.2757), ("Chennai Airport metro", 12.9806, 80.1642)):
            m = within_km(lat, lon)
            res.setdefault("peopleWithin1km", {})[nm] = int(pop[m].sum())
            log(f"  (b) people within 1 km of {nm}: {int(pop[m].sum()):,} ({int(m.sum())} cells)")
    if (OUT / "bus.bin.gz").exists():
        bus = read_grid("bus", "<u2")
        r, cc = lonlat_to_cell(80.2532, 13.0587)
        near = np.where(within_km(13.0587, 80.2532, 0.5), bus, 0)
        rr, c2 = divmod(int(np.argmax(near)), NX)
        res["busThousandLights"] = {"point": [80.2532, 13.0587], "cell": int(bus[r, cc]),
                                    "busiestWithin500m": int(near.max()),
                                    "busiestAt": [round(W0 + (c2 + .5) * CELL, 5), round(N0 - (rr + .5) * CELL, 5)]}
        log(f"  (c) bus trips/day at (13.0587, 80.2532), Thousand Lights: cell {int(bus[r, cc]):,}; "
            f"busiest cell within 500 m {int(near.max()):,} at ({N0 - (rr + .5) * CELL:.4f}, "
            f"{W0 + (c2 + .5) * CELL:.4f}); grid max {int(bus.max()):,}")
        im = int(np.argmax(bus))
        log(f"      grid max at ({N0 - (im // NX + .5) * CELL:.4f}, {W0 + (im % NX + .5) * CELL:.4f})")
    if (OUT / "landuse.bin.gz").exists():
        lu = read_grid("landuse", np.uint8)
        h = Counter(lu.ravel().tolist())
        km2 = (CELL * KM_LAT) * (CELL * KM_LON)
        log("  (d) land-use classes: " + ", ".join(
            f"{i} {k} {h.get(i, 0):,} ({h.get(i, 0) * km2:.0f} km2)" for i, k, _, _ in [(0, "none", 0, 0)] + LANDUSE_CLASSES))
    log("  (e) files:")
    tot = 0
    for p in sorted(OUT.iterdir()):
        sz = p.stat().st_size
        if p.suffix != ".pmtiles":
            tot += sz
        log(f"      {p.name:<26} {sz / 1e6:8.2f} MB")
    log(f"      everything except *.pmtiles: {tot / 1e6:.2f} MB")
    return res


# ══ main ════════════════════════════════════════════════════════════════════
STEPS = ["ghsl", "landuse", "bus", "tiles", "buildings", "bus_stops", "rail", "boundaries", "verify"]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--only", help="comma list of steps: " + ",".join(STEPS))
    ap.add_argument("--skip", help="comma list of steps to skip")
    a = ap.parse_args()
    steps = a.only.split(",") if a.only else list(STEPS)
    if a.skip:
        steps = [s for s in steps if s not in a.skip.split(",")]
    bad = [s for s in steps if s not in STEPS]
    if bad:
        sys.exit(f"unknown step(s): {bad}")
    OUT.mkdir(parents=True, exist_ok=True)
    SCR.mkdir(parents=True, exist_ok=True)

    mp = OUT / "manifest.json"
    M = load_json(mp) if mp.exists() else {}
    M.update({"city": "chennai", "version": 1, "generated": time.strftime("%Y-%m-%d")})
    M["grid"] = {
        "bbox": [W0, S0, E0, N0], "width": NX, "height": NY, "cellDeg": CELL, "crs": "EPSG:4326",
        "order": "row-major, row 0 = north edge, column 0 = west edge",
        "index": "row * width + col; col = floor((lon - bbox[0]) / cellDeg), row = floor((bbox[3] - lat) / cellDeg)",
        "storage": "raw little-endian, no header, gzip (.bin.gz); inflate with DecompressionStream('gzip')",
        "cellSizeM": [round(CELL * KM_LON * 1000, 1), round(CELL * KM_LAT * 1000, 1)],
    }
    for k in ("grids", "tiles", "vectors", "vectorInfo"):
        M.setdefault(k, {})

    for s in steps:
        t0 = time.time()
        if s == "ghsl":
            step_ghsl(M)
        elif s == "landuse":
            step_landuse(M)
        elif s == "bus":
            step_bus(M)
        elif s == "tiles":
            step_mp_tiles(M)
        elif s == "buildings":
            step_buildings(M)
        elif s == "bus_stops":
            step_bus_stops(M)
        elif s == "rail":
            step_rail(M)
        elif s == "boundaries":
            step_boundaries(M)
        elif s == "verify":
            M["checks"] = step_verify(M)
        if s != "verify":
            log(f"  ({time.time() - t0:.1f} s)")

    M["sources"] = [
        "Population and built-up surface: GHSL GHS-POP and GHS-BUILT-S R2023A, epoch 2025 - European Commission, "
        "Joint Research Centre (CC BY 4.0)",
        "Land use: CMDA Second Master Plan, via the TNGIS GI Viewer (Government of Tamil Nadu, DTCP / CMDA)",
        "Bus routes, timetables and stops: Metropolitan Transport Corporation (Chennai) via the Chennai One app",
        "Suburban rail and MRTS: Southern Railway via the Chennai One app",
        "Buildings: Overture Maps Foundation (ODbL; includes OpenStreetMap, Google Open Buildings and Microsoft "
        "footprints)",
        "Wards: TNGIS urban local body wards; CMA and GCC outlines: karthi209/the-shapefile-project",
        "Airport footprint (land-use override): (c) OpenStreetMap contributors (ODbL)",
    ]
    order = ["city", "version", "generated", "grid", "grids", "tiles", "vectors", "vectorInfo", "checks", "sources"]
    M = {k: M[k] for k in order if k in M} | {k: v for k, v in M.items() if k not in order}
    dump_json(M, mp, pretty=True)
    log(f"manifest -> {mp}")


if __name__ == "__main__":
    main()
