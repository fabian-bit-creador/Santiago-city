"""Etapa de edificios: 1,27 millones de huellas -> forma compacta, altura real, tipo y comercio.

Regla de altura: dato oficial > pisos > raster satelital. Los edificios que pisan una calle se recortan.
"""
import pickle, time
import concurrent.futures as cf
import numpy as np
import warnings
import duckdb, shapely
warnings.filterwarnings("ignore")
import geo

PATH = str(geo.RAW / "buildings_building.parquet")
# Tipos (el shader de fachadas usa estos números)
CASA1, CASA2, BLOCK, TORRE, OFICINA, CENTRO, COMERCIO, GALPON, PUBLICO, IGLESIA, TECHO, HOSPITAL, NEOCLASICO = range(13)

# Hitos que se modelan a mano: se retiran de las teselas y su huella va a world.json
HITOS = {
    "moneda": ["Palacio de La Moneda"], "catedral": ["Catedral Metropolitana de Santiago de Chile"], "correo": ["Correo Central"],
    "audiencia": ["Palacio de la Real Audiencia de Santiago"], "munistgo": ["Ilustre Municipalidad de Santiago"],
    "sanfrancisco": ["Iglesia de San Francisco"], "uchile": ["Casa Central Universidad de Chile"], "biblioteca": ["Biblioteca Nacional de Chile"],
    "bellasartes": ["Palacio Museo de Bellas Artes"], "mapocho": ["Centro Cultural Estación Mapocho"], "estcentral": ["Estación Central"],
    "telefonica": ["Torre Telefónica"], "costanera": ["Gran Torre Costanera"], "cenco": ["Cenco Costanera"], "titanium": ["Edificio Titanium La Portada"],
    "monumental": ["Estadio Monumental David Arellano"], "nacional": ["Coliseo Central"], "arena": ["Santander Arena"],
    "maipu": ["Templo Votivo de Maipú"], "virgen": ["Virgen de la Inmaculada Concepción"], "bahai": ["Casa de Adoración Bahá'í de Sudamérica"],
}
MONUMENTO = ("palacio", "club de la uni", "bolsa de comercio", "teatro municipal de santiago", "tribunales", "casa central", "mercado central", "museo", "portal fern")

SHOP = {1: "restaurant casual_eatery fast_food_restaurant", 2: "food_and_beverage_store convenience_store grocery_store supermarket", 3: "pharmacy_and_drug_store",
        4: "hardware_home_and_garden_store building_or_construction_service", 5: "fashion_and_apparel_store shopping flowers_and_gifts_store second_hand_store",
        6: "personal_or_beauty_service personal_care_and_beauty_store wellness_service", 7: "automotive_service vehicle_parts_store auto_dealer",
        8: "bar cafe coffee_shop music_venue", 9: "dental_clinic health_care outpatient_care_facility diagnostics_imaging_or_lab_service", 10: "animal_or_pet_service animal_and_pet_store",
        11: "financial_service bank_or_credit_union", 12: "preschool specialty_school", 13: "gas_station", 14: "electronics_store books_music_and_video_store arts_crafts_and_hobby_store printing_service sporting_goods_store",
        15: "professional_service real_estate_service travel_service corporate_or_business_office lodging hotel"}


def _roads():
    d = pickle.load(open(geo.RAW / "build" / "roads.pkl", "rb"))
    P, idx, half, k = [], [], [], 0
    for r in d["roads"]:
        if r["c"] > 7 or (r["e"] is not None and r["e"].max() > 4):
            continue
        P.append(r["P"]); idx.append(np.full(len(r["P"]), k)); k += 1
        half.append(r["w"] / 2 + (.9 if r["c"] <= 6 else .2))
    return shapely.buffer(shapely.linestrings(np.vstack(P), indices=np.concatenate(idx)), np.array(half), cap_style="flat", join_style="mitre", mitre_limit=2)


_cor = None


def _init():
    global _cor, _tree, _H, _M, _T
    from pyproj import Transformer
    _cor = _roads(); _tree = shapely.STRtree(_cor)
    f = np.load(geo.RAW / "height2m.npz"); _H, _M = f["h"], f["meta"]
    _T = Transformer.from_crs(4326, 32719, always_xy=True)


def _chunk(a):
    lo, hi = a
    c = duckdb.connect(); c.execute("LOAD spatial; SET threads=1")
    t = c.execute(f"select name,subtype,class,height,num_floors,ST_AsWKB(geometry) g from '{PATH}' limit {hi-lo} offset {lo}").to_arrow_table().to_pydict()
    n = len(t["g"])
    g = shapely.from_wkb([bytes(x) for x in t["g"]])
    g = shapely.transform(g, lambda q: np.column_stack(geo.xz(q[:, 0], q[:, 1])))
    multi = shapely.get_type_id(g) == 6
    for i in np.flatnonzero(multi):
        g[i] = max(g[i].geoms, key=lambda p: p.area)
    g = shapely.make_valid(shapely.polygons(shapely.get_exterior_ring(g)))
    bad = shapely.get_type_id(g) != 3
    for i in np.flatnonzero(bad):
        ps = [p for p in getattr(g[i], "geoms", []) if p.geom_type == "Polygon"]
        g[i] = max(ps, key=lambda p: p.area) if ps else shapely.box(0, 0, .1, .1)
    area0 = shapely.area(g)
    keep = area0 > 9
    cls = np.array([x or "" for x in t["class"]]); sub = np.array([x or "" for x in t["subtype"]]); name = np.array([x or "" for x in t["name"]], object)
    roof = np.isin(cls, ["roof", "carport", "bridge_structure"])

    # Despejar calles
    bi, ri = _tree.query(g, predicate="intersects")
    m = keep[bi] & ~roof[bi]; bi, ri = bi[m], ri[m]
    o = np.argsort(bi, kind="stable"); bi, ri = bi[o], ri[o]
    ub, st = np.unique(bi, return_index=True)
    for b, rs in zip(ub, np.split(ri, st[1:])):
        d = shapely.difference(g[b], shapely.union_all(_cor[rs]) if len(rs) > 1 else _cor[rs[0]])
        ps = [p for p in getattr(d, "geoms", [d]) if p.geom_type == "Polygon" and p.area > 9]
        if not ps:
            keep[b] = False; continue
        p = max(ps, key=lambda p: p.area)
        if p.area < .35 * area0[b]:
            keep[b] = False
        g[b] = p
    g = shapely.polygons(shapely.get_exterior_ring(g))
    g = shapely.simplify(g, .35)
    area = shapely.area(g); ctr = shapely.get_coordinates(shapely.centroid(g))
    obb = shapely.get_coordinates(shapely.get_exterior_ring(shapely.oriented_envelope(g)))
    npt = shapely.get_num_coordinates(shapely.oriented_envelope(g))
    keep &= (npt == 5) & np.isfinite(ctr).all(1) & (area > 9)
    Q = np.zeros((n, 5, 2)); Q[npt == 5] = obb[np.repeat(npt == 5, npt)].reshape(-1, 5, 2)
    e1, e2 = Q[:, 1] - Q[:, 0], Q[:, 2] - Q[:, 1]
    w, d = np.hypot(*e1.T), np.hypot(*e2.T)
    ang = np.arctan2(e1[:, 1], e1[:, 0])
    oc = (Q[:, 0] + Q[:, 2]) / 2
    rect = (area > .87 * w * d) & (w < 63) & (d < 63)
    k = np.sqrt(np.clip(area / np.maximum(w * d, 1), .8, 1))

    # Altura: mediana del raster en 9 puntos interiores
    u1, u2 = e1 * .27, e2 * .27
    pts = np.stack([oc + a * u1 + b * u2 for a in (-1, 0, 1) for b in (-1, 0, 1)], 1)
    lon, lat = geo.lonlat(pts[..., 0], pts[..., 1])
    E, N = _T.transform(lon.ravel(), lat.ravel())
    X0, X1, Y0, Y1, R = _M
    c_ = np.clip(((E - X0) / R).astype(int), 0, _H.shape[1] - 1); r_ = np.clip(((Y1 - N) / R).astype(int), 0, _H.shape[0] - 1)
    hs = _H[r_, c_].reshape(n, 9) / 2.0
    hr = np.nan_to_num(np.nanpercentile(np.where(hs > 1.2, hs, np.nan), 60, axis=1), nan=0) if n else np.zeros(0)
    H = np.array([x if x else np.nan for x in t["height"]], float); F = np.array([x if x else np.nan for x in t["num_floors"]], float)
    official = np.where(np.isfinite(H) & (H > 2) & (H < 320), H, np.where(np.isfinite(F) & (F >= 1) & (F < 75), F * 3.05 + .6, np.nan))
    h = np.where(np.isfinite(official), official, hr)

    # Tipo
    x, z = ctr.T
    centro = np.hypot(x - 280, z + 560) < 1500
    prov = (np.hypot(x - 4500, z + 2800) < 1500) | (np.hypot(x - 7200, z + 3700) < 1700)
    rnd = np.modf(np.abs(np.sin(x * 12.9898 + z * 78.233) * 43758.5453))[0]
    T = np.full(n, CASA1, np.uint8)
    T[(h >= 4.3)] = CASA2
    T[(area >= 230) & (h < 9)] = COMERCIO
    T[(area >= 850) & (h < 16)] = GALPON
    T[(h >= 8.5) & (h < 19) & (area >= 110)] = BLOCK
    T[(h >= 19) & (area >= 120)] = TORRE
    T[(h >= 19) & (area >= 120) & ((prov & (rnd < .55)) | (centro & (rnd < .3)))] = OFICINA
    T[centro & (h < 24) & (area >= 70)] = CENTRO
    T[np.isin(cls, ["apartments", "dormitory", "residential"]) & (h >= 7)] = BLOCK
    T[np.isin(cls, ["apartments", "dormitory", "residential"]) & (h >= 19)] = TORRE
    T[np.isin(cls, ["office"]) & (h >= 15)] = OFICINA
    T[np.isin(cls, ["industrial", "warehouse", "hangar", "manufacture", "supermarket", "retail"]) & (area > 300)] = GALPON
    T[np.isin(sub, ["commercial"]) & (area <= 900) & (h < 12)] = COMERCIO
    T[np.isin(sub, ["education", "civic", "entertainment"]) & (h < 20)] = PUBLICO
    T[np.isin(sub, ["religious"]) & (area > 90)] = IGLESIA
    T[np.isin(sub, ["medical"])] = HOSPITAL
    T[roof] = TECHO
    low = np.array([s.lower() for s in name], object)
    T[np.array([any(k in s for k in MONUMENTO) and centro[i] for i, s in enumerate(low)], bool)] = NEOCLASICO
    # Alturas coherentes con el tipo
    h = np.where(T == CASA1, 2.55 + .5 * rnd, h); h = np.where(T == CASA2, 4.9 + .7 * rnd, h)
    h = np.where((T == COMERCIO), np.clip(h, 3.4, 9), h); h = np.where(T == GALPON, np.clip(h, 5, 14), h)
    h = np.where((T == PUBLICO) | (T == IGLESIA), np.clip(h, 4, 22), h); h = np.where(T == CENTRO, np.clip(h, 6.5, 24), h)
    h = np.where(T == NEOCLASICO, np.where(np.isfinite(official), np.maximum(official, 9), np.clip(h, 12, 19)), h)
    h = np.where(T == TECHO, 4.2, h); h = np.where(T == HOSPITAL, np.clip(h, 5, 40), h)
    small = (area < 24) & (T <= CASA2); h = np.where(small, 2.4, h); T[small] = CASA1

    poly = ~rect
    idx = np.flatnonzero(keep)
    rings = [None] * n
    for i in np.flatnonzero(keep & poly):
        q = shapely.get_coordinates(g[i])[:-1]
        if len(q) > 90:
            q = shapely.get_coordinates(shapely.simplify(g[i], 1.2))[:-1][:250]
        if shapely.is_ccw(shapely.linearrings(q)):
            q = q[::-1]
        rings[i] = (q - ctr[i]).astype(np.float32)
    hit = [(name[i], shapely.get_coordinates(g[i])[:-1].round(2).tolist(), float(h[i])) for i in idx if name[i]]
    C = np.where(rect[:, None], oc, ctr)
    return dict(x=C[idx, 0], z=C[idx, 1], w=(w * k)[idx], d=(d * k)[idx], a=ang[idx], rect=rect[idx], h=h[idx], t=T[idx], area=area[idx],
                ring=[rings[i] for i in idx], named=hit, clip=len(ub), drop=int(n - len(idx)))


def build():
    t0 = time.time()
    n = duckdb.connect().execute(f"select count(*) from '{PATH}'").fetchone()[0]
    step = n // 24 + 1
    with cf.ProcessPoolExecutor(4, initializer=_init) as ex:
        R = list(ex.map(_chunk, [(i, min(n, i + step)) for i in range(0, n, step)]))
    B = {k: np.concatenate([r[k] for r in R]) for k in ("x", "z", "w", "d", "a", "rect", "h", "t", "area")}
    B["ring"] = [q for r in R for q in r["ring"]]
    print(f"  edificios {len(B['x'])} de {n}; recortados por calles {sum(r['clip'] for r in R)}, descartados {sum(r['drop'] for r in R)} ({time.time()-t0:.1f} s)", flush=True)

    named = {}
    for r in R:
        for nm, ring, h in r["named"]:
            named.setdefault(nm, []).append((ring, h))
    hitos, dead = {}, np.zeros(len(B["x"]), bool)
    for key, names in HITOS.items():
        for nm in names:
            cand = sorted(named.get(nm, []), key=lambda q: -shapely.Polygon(q[0]).area)
            if not cand:
                print("    falta hito", nm); continue
            ring, h = cand[0]
            hitos[key] = dict(ring=ring, h=h)
            p = shapely.Polygon(ring).buffer(.5); shapely.prepare(p)
            dead |= shapely.contains_xy(p, B["x"], B["z"])

    # Comercio: cada local real marca el edificio más cercano
    c = duckdb.connect(); c.execute("LOAD spatial")
    cat = {k: i for i, s in SHOP.items() for k in s.split()}
    pl = c.execute(f"select cat, ST_X(geometry), ST_Y(geometry) from '{geo.RAW}/places_place.parquet' where confidence>0.45 and cat is not null").fetchall()
    pl = [(cat[a], *geo.xz(x, y)) for a, x, y in pl if a in cat]
    P = np.array(pl)
    from scipy.spatial import cKDTree
    kd = cKDTree(np.column_stack([B["x"], B["z"]]))
    r_eq = np.sqrt(B["area"] / np.pi)
    dist, near = kd.query(P[:, 1:], k=5)
    j = np.argmin(dist - r_eq[near], axis=1); q = near[np.arange(len(P)), j]; dd = dist[np.arange(len(P)), j] - r_eq[q]
    B["shop"] = np.zeros(len(B["x"]), np.uint8)
    ok = dd < 8
    B["shop"][q[ok]] = P[ok, 0].astype(np.uint8)
    conv = (B["shop"] > 0) & (B["t"] <= CASA2) & (B["area"] > 90)
    B["t"][conv] = COMERCIO; B["h"][conv] = np.maximum(B["h"][conv], 3.4)
    alive = ~dead
    B["ring"] = [q for q, a in zip(B["ring"], alive) if a]
    B = {k: (v if k == "ring" else v[alive]) for k, v in B.items()}
    pickle.dump(dict(B=B, hitos=hitos), open(geo.RAW / "build" / "buildings.pkl", "wb"), protocol=5)
    print(f"  tipos {np.bincount(B['t'], minlength=13).tolist()}; con comercio {int((B['shop']>0).sum())}; rectángulos {B['rect'].mean():.0%}; "
          f"altura p50 {np.median(B['h']):.1f} p99 {np.percentile(B['h'],99):.0f} max {B['h'].max():.0f} ({time.time()-t0:.1f} s)")


if __name__ == "__main__":
    build()
