"""Etapa final: reparte todo en celdas de 512 m, agrupa 6x6 celdas por archivo y comprime.

Formato de cada data/p_X_Z.json: binario little-endian, comprimido con deflate y en base64
(JSON porque cualquier servidor lo entrega sin configurar nada). Se lee en src/mundo/formato.js
"""
import base64, json, math, multiprocessing as mp, pickle, time, zlib
import numpy as np
import duckdb, shapely
from scipy.spatial import cKDTree
import geo
from geo import CELL, PACK_CELLS, X0, Z0, X1, Z1

NX, NZ = (X1 - X0) // CELL, (Z1 - Z0) // CELL

METRO = {
    "1": ("#e2231a", "San Pablo|Neptuno|Pajaritos|Las Rejas|Ecuador|San Alberto Hurtado|Universidad de Santiago|Estación Central|Unión Latinoamericana|República|Los Héroes|La Moneda|Universidad de Chile|Santa Lucía|Universidad Católica|Baquedano|Salvador|Manuel Montt|Pedro de Valdivia|Los Leones|Tobalaba|El Golf|Alcántara|Escuela Militar|Manquehue|Hernando de Magallanes|Los Dominicos"),
    "2": ("#f5a800", "Vespucio Norte|Zapadores|Dorsal|Einstein|Cementerios|Cerro Blanco|Patronato|Puente Cal y Canto|Santa Ana|Los Héroes|Toesca|Parque O'Higgins|Rondizzoni|Franklin|El Llano|San Miguel|Lo Vial|Departamental|Ciudad del Niño|Lo Ovalle|El Parrón|La Cisterna|El Bosque|Observatorio|Copa Lo Martínez|Hospital El Pino"),
    "3": ("#7d4a1e", "Plaza Quilicura|Lo Cruzat|Ferrocarril|Los Libertadores|Cardenal Caro|Vivaceta|Conchalí|Plaza Chacabuco|Hospitales|Puente Cal y Canto|Plaza de Armas|Universidad de Chile|Parque Almagro|Matta|Irarrázaval|Monseñor Eyzaguirre|Ñuñoa|Chile España|Villa Frei|Plaza Egaña|Fernando Castillo Velasco"),
    "4": ("#1f3c8c", "Tobalaba|Cristóbal Colón|Francisco Bilbao|Príncipe de Gales|Simón Bolívar|Plaza Egaña|Los Orientales|Grecia|Los Presidentes|Quilín|Las Torres|Macul|Vicuña Mackenna|Vicente Valdés|Rojas Magallanes|Trinidad|San José de la Estrella|Los Quillayes|Elisa Correa|Hospital Sótero del Río|Protectora de la Infancia|Las Mercedes|Plaza de Puente Alto"),
    "4A": ("#3f8fd6", "La Cisterna|San Ramón|Santa Rosa|La Granja|Santa Julia|Vicuña Mackenna"),
    "5": ("#00934a", "Plaza de Maipú|Santiago Bueras|Del Sol|Monte Tabor|Las Parcelas|Laguna Sur|Barrancas|Pudahuel|San Pablo|Lo Prado|Blanqueado|Gruta de Lourdes|Quinta Normal|Cumming|Santa Ana|Plaza de Armas|Bellas Artes|Baquedano|Parque Bustamante|Santa Isabel|Irarrázaval|Ñuble|Rodrigo de Araya|Carlos Valdovinos|Camino Agrícola|San Joaquín|Pedrero|Mirador|Bellavista de La Florida|Vicente Valdés"),
    "6": ("#8e3a97", "Cerrillos|Lo Valledor|Presidente Pedro Aguirre Cerda|Franklin|Bío Bío|Ñuble|Estadio Nacional|Ñuñoa|Inés de Suárez|Los Leones"),
}

# Suelos (los pinta src/mundo/suelo.js)
G = dict(pasto=1, cancha=2, tierra=3, multicancha=4, tenis=5, cultivo=6, plaza=7, estacionamiento=8, colegio=9, cementerio=10, cerro=11, golf=12, industria=13,
         arena=14, pista=15, agua=16, piscina=17, rio=18, canal=19, juegos=20, atletismo=21, obra=22)


def h_enc(h):
    return np.where(h <= 100, np.round(h * 2), np.minimum(255, 200 + np.round((h - 100) / 4))).astype(np.uint8)


def toxz(gs):
    g = shapely.from_wkb([bytes(x) for x in gs])
    return shapely.transform(g, lambda a: np.column_stack(geo.xz(a[:, 0], a[:, 1])))


def q(sql):
    c = duckdb.connect(); c.execute("LOAD spatial")
    return c.execute(sql).fetchall()


def ground():
    """Polígonos de suelo recortados por celda: lista de (celda, tipo, area, geom)."""
    R = geo.RAW
    rows = []
    for name, sub, cls, surf, sport, g in q(f"select name,subtype,class,surface,source_tags['sport'],ST_AsWKB(geometry) from '{R}/base_land_use.parquet'"):
        t = None
        if cls == "pitch":
            t = "tenis" if sport in ("tennis", "padel") else "multicancha" if (surf == "recreation_paved" or sport in ("basketball", "skateboard", "volleyball", "multi")) else "tierra" if surf == "recreation_sand" else "cancha"
        elif cls in ("grass", "park", "garden", "village_green", "meadow", "flowerbed", "recreation_ground", "dog_park", "grassland", "plant_nursery"): t = "pasto"
        elif cls in ("farmland", "orchard", "vineyard", "farmyard", "greenfield", "allotments", "greenhouse_horticulture"): t = "cultivo"
        elif cls in ("pedestrian", "plaza"): t = "plaza"
        elif sub == "education": t = "colegio"
        elif sub == "cemetery" or cls in ("cemetery", "grave_yard"): t = "cementerio"
        elif sub == "golf": t = "arena" if cls == "bunker" else "golf"
        elif cls in ("industrial", "works", "railway", "depot"): t = "industria"
        elif cls == "playground": t = "juegos"
        elif cls == "track": t = "atletismo"
        elif cls in ("construction", "brownfield", "landfill", "quarry"): t = "obra"
        if t: rows.append((t, g))
    for cls, sub, g in q(f"select class,subtype,ST_AsWKB(geometry) from '{R}/base_land.parquet' where class not in ('tree','tree_row','peak','ridge','cliff')"):
        t = "cerro" if cls in ("wood", "forest", "scrub", "heath", "shrub", "scree", "bare_rock", "shrubbery") else "pasto" if sub == "grass" else "arena" if sub == "sand" or cls == "shingle" else None
        if t: rows.append((t, g))
    for cls, sub, name, g in q(f"select class,subtype,name,ST_AsWKB(geometry) from '{R}/base_water.parquet'"):
        if cls == "swimming_pool": t = "piscina"
        elif cls in ("river",): t = "rio"
        elif cls in ("canal",): t = "canal"
        elif cls == "stream" and name and "anj" in name and "guada" in name: t = "canal"
        elif cls in ("pond", "water", "lake", "reservoir", "lagoon", "reflecting_pool", "basin", "wastewater", "fountain"): t = "agua"
        else: continue
        rows.append((t, g))
    for cls, g in q(f"select class,ST_AsWKB(geometry) from '{R}/base_infrastructure.parquet' where class in ('runway','taxiway','apron','parking','stopway')"):
        rows.append(("estacionamiento" if cls == "parking" else "pista", g))
    T = np.array([r[0] for r in rows]); g = toxz([r[1] for r in rows])
    dim = shapely.get_dimensions(g)
    # Líneas: canales angostos y pistas; el Mapocho urbano ya viene como polígono
    wid = {"canal": 3.4, "pista": 9, "rio": 0}
    for i in np.flatnonzero(dim == 1):
        w = wid.get(T[i], 0)
        L = shapely.length(g[i])
        if T[i] == "pista" and L > 500 and shapely.length(g[i]) / max(1, shapely.hausdorff_distance(g[i], shapely.LineString([g[i].coords[0], g[i].coords[-1]]))) > 200:
            w = 24
        g[i] = shapely.buffer(g[i], w, cap_style="flat", quad_segs=2) if w else None
    ok = ~shapely.is_missing(g) & (shapely.get_dimensions(g) == 2)
    g, T = shapely.make_valid(shapely.simplify(g[ok], .4)), T[ok]
    return T, g


def props(roads):
    """Señales, paraderos, pasos de cebra, luminarias y torres, orientados a la calle más cercana."""
    dr = [r for r in roads if r["c"] <= 6 and (r["e"] is None or r["e"].max() < 1)]
    L = shapely.linestrings(np.vstack([r["P"] for r in dr]), indices=np.repeat(np.arange(len(dr)), [len(r["P"]) for r in dr]))
    tree = shapely.STRtree(L)
    out = []
    sig = []
    rows = q(f"select class,name,height,ST_X(ST_Centroid(geometry)),ST_Y(ST_Centroid(geometry)) from '{geo.RAW}/base_infrastructure.parquet' "
             "where class in ('bus_stop','traffic_signals','crossing','street_lamp','power_tower','fountain','communication_tower','mobile_phone_tower','bench','artwork','lighting')")
    kind = dict(bus_stop=1, traffic_signals=2, crossing=3, street_lamp=4, power_tower=6, fountain=7, artwork=8, bench=9, communication_tower=10, mobile_phone_tower=10, lighting=11)
    P = np.array([geo.xz(r[3], r[4]) for r in rows])
    pts = shapely.points(P)
    (qi, ti), dist = tree.query_nearest(pts, return_distance=True, all_matches=False)
    near = np.full(len(P), -1); near[qi] = ti; dd = np.full(len(P), 1e9); dd[qi] = dist
    for i, r in enumerate(rows):
        k = kind[r[0]]; x, z = P[i]; yaw = 0.; v = 0
        rd = dr[near[i]] if near[i] >= 0 else None
        if k in (1, 2, 3) and (rd is None or dd[i] > (25 if k == 1 else 6)):
            continue
        if rd is not None and dd[i] < 40:
            ln = L[near[i]]; s = ln.project(pts[i]); a, b = ln.interpolate(max(0, s - 2)), ln.interpolate(min(ln.length, s + 2)); c = ln.interpolate(s)
            dx, dz = b.x - a.x, b.y - a.y
            n = math.hypot(dx, dz) or 1; dx, dz = dx / n, dz / n
            if k == 2:
                if not rd["one"]:
                    ends = [(s, rd["da"], -1), (ln.length - s, rd["db"], 1)]
                    ends = [e for e in ends if e[1] >= 3] or ends
                    if min(ends)[2] < 0: dx, dz = -dx, -dz
                sig.append((x, z)); w = rd["w"] / 2 + .9
                x, z = c.x - dz * w, c.y + dx * w; yaw = math.atan2(dx, dz)
            elif k == 3:
                x, z = c.x, c.y; yaw = math.atan2(dx, dz); v = min(255, int(rd["w"] * 10))
            elif k in (1, 4, 9):
                tx, tz = c.x - x, c.y - z; m = math.hypot(tx, tz)
                need = rd["w"] / 2 + (1.9 if k == 1 else .7)
                if m < .3: tx, tz, m = dz, -dx, 1
                if dd[i] < need: x, z = c.x - tx / m * need, c.y - tz / m * need
                yaw = math.atan2(tx, tz)
        if k == 10: v = min(255, int((r[2] or 30)))
        out.append((k, yaw, x, z, v))
    return np.array(out), np.array(sig)


def trees():
    sp = []
    for species, genus, leaf, h, x, y in q(f"select source_tags['species'],source_tags['genus'],source_tags['leaf_type'],source_tags['height'],ST_X(geometry),ST_Y(geometry) from '{geo.RAW}/base_land.parquet' where class='tree'"):
        s = (species or genus or "").lower()
        k = (4 if "jubaea" in s else 3 if "phoenix" in s or "washingtonia" in s or "trachy" in s or leaf == "palm" else 2 if "prunus" in s else 7 if "jacaranda" in s else 8 if "schinus" in s
             else 5 if leaf == "needleleaved" or "cedrus" in s or "pinus" in s or "cupress" in s or "araucaria" in s else 11 if "populus" in s or "eucal" in s else 0 if "platanus" in s else 1 if s else 15)
        try: hh = float(str(h).split()[0].replace(",", "."))
        except Exception: hh = 0
        x, z = geo.xz(x, y)
        r = abs(math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1
        if k == 15: k = 0 if r < .35 else 1 if r < .8 else 8 if r < .9 else 2
        size = int(np.clip(hh / 2 if hh else 3 + r * 6, 1, 15))
        sp.append((x, z, k * 16 + size))
    return np.array(sp)


def walls():
    out = []
    rows = q(f"select class,ST_AsWKB(geometry) from '{geo.RAW}/base_infrastructure.parquet' where class in ('wall','fence','hedge','retaining_wall') ")
    for (cls, _), g in zip(rows, toxz([r[1] for r in rows])):
        if g.geom_type == "Polygon": g = g.exterior
        if g.geom_type != "LineString": continue
        p = shapely.get_coordinates(g.simplify(.3))
        t = {"wall": 0, "retaining_wall": 0, "fence": 1, "hedge": 2}[cls]
        out.append((t, p))
    return out


def split(P, e):
    """Corta una polilínea en los bordes de celda. Devuelve [(cx, cz, P, e, inicio, fin)]."""
    cx, cz = np.floor((P[:, 0] - X0) / CELL), np.floor((P[:, 1] - Z0) / CELL)
    if (cx == cx[0]).all() and (cz == cz[0]).all():
        return [(int(cx[0]), int(cz[0]), P, e, True, True)]
    d = np.diff(P, axis=0); s = np.concatenate([[0], np.cumsum(np.hypot(*d.T))]); ts = [0, s[-1]]
    for ax, o in ((0, X0), (1, Z0)):
        for i in range(len(d)):
            a, b = (P[i, ax] - o) / CELL, (P[i + 1, ax] - o) / CELL
            lo, hi = sorted((a, b))
            for k in range(math.ceil(lo), math.floor(hi) + 1):
                if a != b: ts.append(s[i] + (k - a) / (b - a) * (s[i + 1] - s[i]))
    ts = np.unique(np.round(ts, 4)); out = []
    for a, b in zip(ts[:-1], ts[1:]):
        if b - a < .02: continue
        m = (a + b) / 2; mx, mz = np.interp(m, s, P[:, 0]), np.interp(m, s, P[:, 1])
        k = (s > a + .01) & (s < b - .01); t = np.concatenate([[a], s[k], [b]])
        out.append((math.floor((mx - X0) / CELL), math.floor((mz - Z0) / CELL), np.column_stack([np.interp(t, s, P[:, 0]), np.interp(t, s, P[:, 1])]),
                    None if e is None else np.interp(t, s, e), a < .02, b > s[-1] - .02))
    return out


D = None  # datos compartidos con los procesos hijos (fork)


def pad(b):
    return b + b"\0" * (-len(b) % 4)


def pack(a):
    px, pz = a
    names, nid, cells = [""], {"": 0}, []
    B = D["B"]
    for cz in range(pz * PACK_CELLS, (pz + 1) * PACK_CELLS):
        for cx in range(px * PACK_CELLS, (px + 1) * PACK_CELLS):
            c = cz * NX + cx; ox, oz = X0 + cx * CELL, Z0 + cz * CELL
            enc = lambda v, o: np.clip(np.round((v - o) / CELL * 65535), 0, 65535).astype("<u2")
            i = D["bi"][D["bs"][c]:D["bs"][c + 1]]
            r = B["rect"][i]; i = np.concatenate([i[r], i[~r]]); nr = int(r.sum())
            rings = [B["ring"][j] for j in i[nr:]]
            V = np.vstack(rings) if rings else np.zeros((0, 2))
            ang = np.round((B["a"][i[:nr]] % math.pi) / math.pi * 256) % 256
            bb = [(B["t"][i] | (B["shop"][i] << 4)).astype("u1"), h_enc(B["h"][i]), enc(B["x"][i], ox), enc(B["z"][i], oz),
                  np.clip(np.round(B["w"][i[:nr]] * 4), 4, 255).astype("u1"), np.clip(np.round(B["d"][i[:nr]] * 4), 4, 255).astype("u1"), ang.astype("u1"),
                  np.array([len(x) for x in rings], "u1"), np.clip(np.round(V * 20), -32768, 32767).astype("<i2")]
            R = D["rc"].get(c, []); rp = [], [], [], [], []
            pts, el = [], []
            for cl, w, fl, nm, P, e in R:
                if nm not in nid: nid[nm] = len(names); names.append(nm)
                for s in range(0, max(1, len(P) - 1), 200):
                    Q = P[s:s + 201]
                    f = fl
                    if s: f &= ~(8 | 32)
                    if s + 201 < len(P): f &= ~(16 | 64)
                    rp[0].append(cl); rp[1].append(f); rp[2].append(min(255, round(w * 5))); rp[3].append(nid[nm]); rp[4].append(len(Q)); pts.append(Q)
                    if e is not None: el.append(e[s:s + 201])
            Pt = np.vstack(pts) if pts else np.zeros((0, 2)); El = np.concatenate(el) if el else np.zeros(0)
            rr = [np.array(rp[0], "u1"), np.array(rp[1], "u1"), np.array(rp[2], "u1"), np.array(rp[3], "<u2"), np.array(rp[4], "u1"),
                  np.column_stack([enc(Pt[:, 0], ox), enc(Pt[:, 1], oz)]), np.clip(np.round(El * 10), 0, 255).astype("u1")]
            ctr = np.array([ox + CELL / 2, oz + CELL / 2]); fine = lambda p: np.clip(np.round((p - ctr) * 32), -32768, 32767).astype("<i2")
            qt, qr, qk, qp = [], [], [], []
            for t, _, g in sorted(D["gc"].get(c, []), key=lambda v: -v[1]):
                for p in getattr(g, "geoms", [g]):
                    if p.geom_type != "Polygon" or p.area < 1.5: continue
                    rg = [p.exterior, *[h for h in p.interiors if shapely.Polygon(h).area > 12]][:250]
                    qt.append(t); qr.append(len(rg))
                    for h in rg:
                        co = shapely.get_coordinates(h)[:-1]; qk.append(len(co)); qp.append(co)
            Qp = np.vstack(qp) if qp else np.zeros((0, 2))
            gg = [np.array(qt, "u1"), np.array(qr, "u1"), np.array(qk, "<u2"), fine(Qp)]
            T = D["T"][D["ti"][D["ts"][c]:D["ts"][c + 1]]]; tt = [enc(T[:, 0], ox), enc(T[:, 1], oz), T[:, 2].astype("u1")]
            Pp = D["P"][D["pi"][D["ps"][c]:D["ps"][c + 1]]]
            pp = [Pp[:, 0].astype("u1"), (np.round(Pp[:, 1] / (2 * math.pi) * 256) % 256).astype("u1"), Pp[:, 4].astype("u1"), enc(Pp[:, 2], ox), enc(Pp[:, 3], oz)]
            W = D["wc"].get(c, []); Wp = np.vstack([w[1] for w in W]) if W else np.zeros((0, 2))
            ww = [np.array([w[0] for w in W], "u1"), np.array([len(w[1]) for w in W], "u1"), fine(Wp)]
            head = np.array([len(i), nr, len(V), len(rp[0]), len(Pt), len(El), len(qt), len(qk), len(Qp), len(T), len(Pp), len(W), len(Wp)], "<u4")
            cells.append(b"" if head.sum() == 0 else head.tobytes() + b"".join(pad(x.tobytes()) for x in bb + rr + gg + tt + pp + ww))
    if not any(cells):
        return None
    st = pad("\n".join(n.replace("\n", " ") for n in names).encode())
    off, o = [], 12 + 4 * len(cells) + len(st)
    for c in cells:
        off.append(o if c else 0); o += len(c)
    raw = b"SCP1" + np.array([len(cells), len(st), *off], "<u4").tobytes() + st + b"".join(cells)
    return [px, pz, guardar(f"p_{px}_{pz}", raw), len(raw)]


def index(x, z):
    """Orden por celda: (indices ordenados, inicio por celda)."""
    cx, cz = np.floor((x - X0) / CELL).astype(int), np.floor((z - Z0) / CELL).astype(int)
    ok = (cx >= 0) & (cz >= 0) & (cx < NX) & (cz < NZ)
    c = np.where(ok, cz * NX + cx, NX * NZ); o = np.argsort(c, kind="stable")
    return o, np.searchsorted(c[o], np.arange(NX * NZ + 1))


def guardar(nombre, raw):
    z = zlib.compressobj(9, zlib.DEFLATED, -15)
    t = json.dumps({"formato": "ver src/mundo/formato.js", "largo": len(raw), "datos": base64.b64encode(z.compress(raw) + z.flush()).decode()}, separators=(",", ":"))
    (geo.OUT / f"{nombre}.json").write_text(t); return len(t)


def delta16(a):
    """uint16 2D -> diferencias (izquierda/arriba) con bytes altos y bajos separados: comprime mucho mejor."""
    a = a.astype(np.int64); p = np.zeros_like(a); p[:, 1:] = a[:, :-1]; p[1:, 0] = a[:-1, 0]
    p[1:, 1:] = a[1:, :-1] + a[:-1, 1:] - a[:-1, :-1]
    d = (a - p); d = ((d << 1) ^ (d >> 63)).astype(np.uint16).ravel()
    return (d & 255).astype("u1").tobytes() + (d >> 8).astype("u1").tobytes()


def graph(roads, node, deg):
    """Grafo para el GPS: nodos en cruces, arcos dirigidos, solo la componente fuertemente conexa principal."""
    from scipy.sparse import csr_matrix
    from scipy.sparse.csgraph import connected_components
    # Las curvas se conservan: cada calle se parte en tramos que se apartan menos de 4 m de su forma real
    E, node, n0 = [], [np.asarray(node, float)], len(node)
    R = [r for r in roads if r["c"] <= 7 and r["a"] != r["b"]]
    for r, g in zip(R, shapely.simplify(np.array([shapely.LineString(np.asarray(r["P"], float)[:, :2]) for r in R]), 4)):
        Q = shapely.get_coordinates(g); ids = [r["a"], *range(n0, n0 + len(Q) - 2), r["b"]]
        if len(Q) > 2: node.append(Q[1:-1]); n0 += len(Q) - 2
        L = np.hypot(*np.diff(Q, axis=0).T); real = np.hypot(*np.diff(np.asarray(r["P"], float)[:, :2], axis=0).T).sum(); L = L * real / max(L.sum(), 1e-6)
        E += [(ids[i], ids[i + 1], L[i], r["c"], r["one"]) for i in range(len(L))]
    node = np.vstack(node)
    a, b, L, c, one = map(np.array, zip(*E)); n = len(node)
    s = np.concatenate([a, b[~one]]); t = np.concatenate([b, a[~one]]); l = np.concatenate([L, L[~one]]); k = np.concatenate([c, c[~one]])
    _, lab = connected_components(csr_matrix((np.ones(len(s)), (s, t)), (n, n)), directed=True, connection="strong")
    big = np.bincount(lab).argmax(); keep = lab == big
    m = keep[s] & keep[t]; s, t, l, k = s[m], t[m], l[m], k[m]
    ids = np.flatnonzero(keep); P = node[ids]
    order = np.lexsort((P[:, 0], np.floor(P[:, 1] / 256))); ids = ids[order]; new = np.full(n, -1); new[ids] = np.arange(len(ids))
    s, t = new[s], new[t]; o = np.lexsort((t, s)); s, t, l, k = s[o], t[o], l[o], k[o]
    start = np.searchsorted(s, np.arange(len(ids) + 1))
    P = node[ids]
    # Un arco puede ser una curva: largo real en metros/2 (u16) para el costo
    raw = (np.array([len(ids), len(t)], "<u4").tobytes() + np.column_stack([(P[:, 0] - X0) / (X1 - X0) * 65535, (P[:, 1] - Z0) / (Z1 - Z0) * 65535]).round().astype("<u2").T.tobytes()
           + np.diff(start).astype("u1").tobytes() + b"")
    raw = pad(raw); raw += (t - s).astype("<i4").tobytes() + np.minimum(65535, np.round(l * 4)).astype("<u2").tobytes() + k.astype("u1").tobytes()
    print(f"  gps: {len(ids)} cruces, {len(t)} arcos, {guardar('gps', raw)/1e6:.2f} MB", flush=True)


def build():
    global D
    t0 = time.time(); geo.OUT.mkdir(exist_ok=True)
    for f in geo.OUT.glob("p_*.json"): f.unlink()
    bd = pickle.load(open(geo.RAW / "build" / "buildings.pkl", "rb")); rd = pickle.load(open(geo.RAW / "build" / "roads.pkl", "rb")); tr = pickle.load(open(geo.RAW / "build" / "terrain.pkl", "rb"))
    B, roads = bd["B"], rd["roads"]
    P, sig = props(roads); T = trees(); print(f"  props {len(P)}, árboles {len(T)} ({time.time()-t0:.1f} s)", flush=True)
    dsig, _ = cKDTree(sig).query(rd["node"], distance_upper_bound=27); sigN = np.isfinite(dsig) & (rd["deg"] >= 3)
    rc = {}
    for r in roads:
        f0 = r["one"] * 1 | r["link"] * 2 | (r["e"] is not None) * 4
        for cx, cz, Q, e, ini, fin in split(r["P"], r["e"]):
            if not (0 <= cx < NX and 0 <= cz < NZ): continue
            f = f0 | (ini and r["da"] >= 3) * 8 | (fin and r["db"] >= 3) * 16 | (ini and bool(sigN[r["a"]])) * 32 | (fin and bool(sigN[r["b"]])) * 64
            rc.setdefault(cz * NX + cx, []).append((r["c"], r["w"], int(f), r["name"] or "", Q, e))
    print(f"  calles repartidas ({time.time()-t0:.1f} s)", flush=True)
    wc = {}
    for t, p in walls():
        for cx, cz, Q, _, _, _ in split(p, None):
            if 0 <= cx < NX and 0 <= cz < NZ:
                for s in range(0, max(1, len(Q) - 1), 200): wc.setdefault(cz * NX + cx, []).append((t, Q[s:s + 201]))
    GT, g = ground()
    cb = shapely.box(X0 + np.tile(np.arange(NX), NZ) * CELL, Z0 + np.repeat(np.arange(NZ), NX) * CELL, X0 + np.tile(np.arange(NX) + 1, NZ) * CELL, Z0 + np.repeat(np.arange(NZ) + 1, NX) * CELL)
    ci, gi = shapely.STRtree(g).query(cb, predicate="intersects")
    area = shapely.area(g); whole = np.isin(GT[gi], ["cancha", "tierra", "multicancha", "tenis"]) & (area[gi] < 40000)
    cut = np.where(whole, g[gi], None); k = ~whole
    cut[k] = shapely.intersection(g[gi[k]], cb[ci[k]])
    gc = {}
    for c, i, h in zip(ci, gi, cut):
        if not h.is_empty: gc.setdefault(int(c), []).append((G[GT[i]], area[i], h))
    print(f"  suelos {len(g)} -> {len(ci)} trozos ({time.time()-t0:.1f} s)", flush=True)
    bi, bs = index(B["x"], B["z"]); ti, ts = index(T[:, 0], T[:, 1]); pi, ps = index(P[:, 2], P[:, 3])
    D = dict(B=B, bi=bi, bs=bs, rc=rc, wc=wc, gc=gc, T=T, ti=ti, ts=ts, P=P, pi=pi, ps=ps)
    npx, npz = NX // PACK_CELLS, NZ // PACK_CELLS
    with mp.get_context("fork").Pool(4) as pool:
        packs = [r for r in pool.imap_unordered(pack, [(x, z) for z in range(npz) for x in range(npx)], chunksize=2) if r]
    print(f"  {len(packs)} archivos, {sum(p[2] for p in packs)/1e6:.1f} MB (sin comprimir {sum(p[3] for p in packs)/1e6:.0f}); mayor {max(p[2] for p in packs)/1e3:.0f} KB ({time.time()-t0:.1f} s)", flush=True)

    # Silueta lejana: todo edificio alto o muy grande de la ciudad
    far = (B["h"] >= 20) | ((B["area"] > 5000) & (B["h"] > 8))
    j = np.flatnonzero(far); w = np.where(B["rect"][j], B["w"][j], np.sqrt(B["area"][j])); d = np.where(B["rect"][j], B["d"][j], np.sqrt(B["area"][j]))
    sk = [np.round((B["x"][j] - X0) / (X1 - X0) * 65535).astype("<u2"), np.round((B["z"][j] - Z0) / (Z1 - Z0) * 65535).astype("<u2"), np.clip(w * 2, 2, 255).astype("u1"), np.clip(d * 2, 2, 255).astype("u1"),
          (np.round((B["a"][j] % math.pi) / math.pi * 256) % 256).astype("u1"), h_enc(B["h"][j]), B["t"][j].astype("u1")]
    H = tr["h"]; hmin = math.floor(H.min()); hq = np.round((H - hmin) / .05).astype(np.uint16); fq = np.round(np.clip(tr["far"], 0, None)).astype(np.uint16)
    parts = [delta16(hq), delta16(fq), tr["com"].tobytes(), b"".join(pad(x.tobytes()) for x in sk)]
    rel = guardar("relieve", np.array([len(p) for p in parts], "<u4").tobytes() + b"".join(pad(p) for p in parts))
    graph(roads, rd["node"], rd["deg"])

    st = {n: geo.xz(x, y) for n, x, y in q(f"select name,ST_X(ST_Centroid(geometry)),ST_Y(ST_Centroid(geometry)) from '{geo.RAW}/base_infrastructure.parquet' where class='subway_station'")}
    lines = []
    for k, (col, s) in METRO.items():
        s = s.split("|"); miss = [n for n in s if n not in st]
        if miss: print("    estaciones sin posición:", k, miss)
        lines.append(dict(id=k, color=col, st=[n for n in s if n in st]))
    world = dict(v=1, origen=[geo.LAT0, geo.LON0], limites=[X0, Z0, X1, Z1], celda=CELL, paquete=PACK_CELLS, nx=NX, nz=NZ,
                 relieve=dict(paso=32, w=H.shape[1], h=H.shape[0], min=hmin, esc=.05, y0=round(tr["y0"], 2)),
                 lejos=dict(x0=tr["fx0"], z0=tr["fz0"], paso=tr["fs"], w=tr["far"].shape[1], h=tr["far"].shape[0]),
                 comunas=dict(paso=128, w=tr["com"].shape[1], h=tr["com"].shape[0], nombres=tr["names"]), silueta=int(len(j)),
                 paquetes=sorted([p[:3] for p in packs]), hitos={k: dict(h=round(v["h"], 1), p=[c for xy in v["ring"] for c in xy]) for k, v in bd["hitos"].items()},
                 metro=dict(estaciones={n: [round(x, 1), round(z, 1)] for n, (x, z) in st.items()}, lineas=lines),
                 creditos="© colaboradores de OpenStreetMap, Overture Maps Foundation, Microsoft, Google Open Buildings; relieve Mapzen/AWS Terrain Tiles; contiene datos Copernicus Sentinel-2 modificados (2025)")
    (geo.OUT / "mundo.json").write_text(json.dumps(world, ensure_ascii=False, separators=(",", ":")))
    tot = sum(f.stat().st_size for f in geo.OUT.iterdir())
    print(f"  silueta {len(j)}; relieve {rel/1e6:.2f} MB; TOTAL {tot/1e6:.1f} MB en {len(list(geo.OUT.iterdir()))} archivos ({time.time()-t0:.1f} s)")


if __name__ == "__main__":
    build()
