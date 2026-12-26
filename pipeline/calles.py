"""Etapa de calles: corta los tramos en cruces, resuelve puentes con rampas y arma el grafo navegable.

Entrada: Overture transportation/segment. Salida: raw/build/roads.pkl
Cada pieza va de nodo a nodo (cruce) y trae su perfil de elevación sobre el terreno.
"""
import heapq, pickle, time
import concurrent.futures as cf
import numpy as np
import duckdb, shapely
import geo

# clase -> (id, ancho ida y vuelta, ancho un sentido, manejable)
CLS = {
    "motorway": (0, 14, 11, 1), "trunk": (1, 14, 10.5, 1), "primary": (2, 14, 10.5, 1), "secondary": (3, 11, 8.5, 1),
    "tertiary": (4, 9, 7.5, 1), "residential": (5, 7, 6, 1), "unclassified": (5, 7, 6, 1), "living_street": (6, 4.6, 4.6, 1),
    "service": (7, 4.2, 4, 1), "pedestrian": (8, 7, 7, 0), "footway": (9, 2, 2, 0), "cycleway": (10, 2.4, 2.4, 0),
    "path": (11, 1.6, 1.6, 0), "track": (11, 3, 3, 0), "steps": (12, 2.4, 2.4, 0),
}
RAIL = {"standard_gauge": 13, "narrow_gauge": 13, "subway": 14, "funicular": 15, "light_rail": 14}
DECK = 5.8        # altura de un paso sobre nivel (m)
SLOPE = 0.07      # pendiente máxima de rampa
FLAT = 11.0       # tramo plano sobre el cruce (m)


def _ranges(rules, key):
    out = []
    for r in rules or []:
        b = r["between"] or [0.0, 1.0]
        out.append((b[0], b[1], r[key]))
    return out


def _chunk(args):
    path, lo, hi = args
    c = duckdb.connect()
    c.execute("LOAD spatial; SET threads=1")
    rows = c.execute(f"""select id,name,subtype,class,subclass,road_flags,rail_flags,access_restrictions,width_rules,level_rules,
        connectors, ST_AsWKB(geometry) from '{path}' limit {hi-lo} offset {lo}""").fetchall()
    geoms = shapely.from_wkb([bytes(r[11]) for r in rows])
    out = []
    for r, g in zip(rows, geoms):
        _, name, sub, cls, scl, rf, lf, acc, wr, lv, con, _ = r
        if sub == "road":
            if cls not in CLS or scl in ("sidewalk", "crosswalk"):
                continue
            cid, w2, w1, drive = CLS[cls]
            flags = _ranges(rf, "values")
        elif sub == "rail" and cls in RAIL:
            cid, w2, w1, drive = RAIL[cls], 3.4, 3.4, 0
            flags = _ranges(lf, "values")
        else:
            continue
        allf = {f for _, _, v in flags for f in v}
        if allf & {"is_under_construction", "is_abandoned", "is_disused", "is_indoor"}:
            continue
        oneway = cid == 0 or any(a["access_type"] == "denied" and a["when"] and a["when"]["heading"] == "backward" and not a["when"]["using"] and not a["when"]["mode"]
                     for a in acc or [] if a["when"] is not None and "mode" in a["when"]) if drive else False
        if drive and not oneway:
            oneway = any(a["access_type"] == "denied" and a["when"] and a["when"].get("heading") == "backward" for a in acc or [])
        reverse = drive and any(a["access_type"] == "denied" and a["when"] and a["when"].get("heading") == "forward" for a in acc or []) and not oneway
        if drive and any(a["access_type"] == "denied" and not a["when"] for a in acc or []):
            continue
        w = w1 if oneway or reverse else w2
        if "is_link" in allf:
            w = min(w, 6.5)
        if wr and wr[0]["value"] and 2.5 < wr[0]["value"] < 30:
            w = float(wr[0]["value"])
        if scl in ("driveway", "parking_aisle", "alley"):
            w = 3.4
        ll = shapely.get_coordinates(g)
        P = np.column_stack(geo.xz(ll[:, 0], ll[:, 1]))
        if reverse:
            P = P[::-1]
            oneway = True
        seg = np.hypot(*np.diff(P, axis=0).T)
        s = np.concatenate([[0], np.cumsum(seg)])
        L = s[-1]
        if L < 0.5:
            continue
        levels = _ranges(lv, "value")
        inv = (lambda t: 1 - t) if reverse else (lambda t: t)
        cuts = {0.0: None, 1.0: None}
        for k in con or []:
            cuts[min(1.0, max(0.0, inv(k["at"])))] = k["connector_id"]
        for a, b, _ in flags + levels:
            for t in (inv(a), inv(b)):
                if min(abs(t - x) for x in cuts) * L > 1.0:
                    cuts[t] = None
        ts = sorted(cuts)
        for a, b in zip(ts[:-1], ts[1:]):
            if (b - a) * L < 0.3:
                continue
            m = inv((a + b) / 2)
            fl = {f for x, y, v in flags if x <= m <= y for f in v}
            lvl = max([v for x, y, v in levels if x <= m <= y], default=0)
            sa, sb = a * L, b * L
            i = (s > sa + 1e-3) & (s < sb - 1e-3)
            q = np.vstack([[np.interp(sa, s, P[:, 0]), np.interp(sa, s, P[:, 1])], P[i], [np.interp(sb, s, P[:, 0]), np.interp(sb, s, P[:, 1])]])
            out.append((cid, w, oneway, "is_link" in allf, "is_bridge" in fl, "is_tunnel" in fl or "is_covered" in fl and cid == 14, lvl, name, q))
    return out


def build():
    t0 = time.time()
    path = str(geo.RAW / "transportation_segment.parquet")
    n = duckdb.connect().execute(f"select count(*) from '{path}'").fetchone()[0]
    step = n // 16 + 1
    with cf.ProcessPoolExecutor(4) as ex:
        pieces = [p for r in ex.map(_chunk, [(path, i, min(n, i + step)) for i in range(0, n, step)]) for p in r]
    print(f"  piezas {len(pieces)} ({time.time()-t0:.1f} s)", flush=True)

    # Nodos: extremos que coinciden (los conectores comparten coordenadas exactas)
    ends = np.array([[*p[8][0], *p[8][-1]] for p in pieces])
    key = np.round(np.vstack([ends[:, :2], ends[:, 2:]]) * 20).astype(np.int64)
    _, inv = np.unique(key[:, 0] * 4_000_000 + key[:, 1], return_inverse=True)
    A, B = inv[:len(pieces)], inv[len(pieces):]
    nn = inv.max() + 1
    cid = np.array([p[0] for p in pieces]); lvl = np.array([p[6] for p in pieces])
    tun = np.array([p[5] for p in pieces]); bri = np.array([p[4] for p in pieces])
    drive = cid <= 7
    length = np.array([np.hypot(*np.diff(p[8], axis=0).T).sum() for p in pieces])
    # Túnel corto: calle a nivel. Túnel largo: no se dibuja ni se navega.
    hidden = tun & ((length > 180) | (cid >= 13)) | ((lvl < 0) & (cid >= 13)) | (tun & (lvl <= -2))
    lines = shapely.linestrings(np.vstack([p[8] for p in pieces]), indices=np.repeat(np.arange(len(pieces)), [len(p[8]) for p in pieces]))

    # Cruces a distinto nivel: puente (nivel>0) sobre una vía visible de nivel menor
    up = np.flatnonzero(((lvl > 0) | bri) & ~hidden & (cid != 9) & (cid != 10) & (cid != 12))
    low_ok = ~hidden & ((cid <= 7) | (cid == 13) | (cid == 14))
    low = np.flatnonzero(low_ok)
    tree = shapely.STRtree(lines[low])
    qi, ti = tree.query(lines[up], predicate="crosses")
    U, D = up[qi], low[ti]
    lu, ld = np.maximum(lvl[U], 1), np.where(lvl[D] > 0, lvl[D], 0)
    ok = (lu > ld) & (A[U] != A[D]) & (A[U] != B[D]) & (B[U] != A[D]) & (B[U] != B[D])
    U, D, lu = U[ok], D[ok], lu[ok]
    pt = shapely.get_coordinates(shapely.centroid(shapely.intersection(lines[U], lines[D])))
    sc = shapely.line_locate_point(lines[U], shapely.points(pt))
    cross = {}
    for u, s, l in zip(U, sc, lu):
        cross.setdefault(int(u), []).append((float(s), DECK * min(int(l), 3)))
    print(f"  pasos sobre nivel {len(cross)} ({time.time()-t0:.1f} s)", flush=True)

    # Rampas: se propaga la altura por la red vial bajando con pendiente fija
    adj = [[] for _ in range(nn)]
    for i in np.flatnonzero((drive | (cid == 14)) & ~hidden):
        adj[A[i]].append((B[i], length[i], i)); adj[B[i]].append((A[i], length[i], i))
    under = set(map(int, D))
    H = np.zeros(nn); heap = []
    for u, cs in cross.items():
        for s, h in cs:
            for node, d in ((A[u], s), (B[u], length[u] - s)):
                v = h - SLOPE * max(0, d - FLAT)
                if v > H[node]:
                    H[node] = v; heapq.heappush(heap, (-v, int(node), bool(cid[u] == 14)))
    while heap:
        v, a, metro = heapq.heappop(heap); v = -v
        if v < H[a] - 1e-6 or v <= 0:
            continue
        for b, l, i in adj[a]:
            if i in under and int(i) not in cross or (cid[i] == 14) != metro:
                continue
            nv = v - SLOPE * l
            if nv > H[b] + .05:
                H[b] = nv; heapq.heappush(heap, (-nv, int(b), metro))
    # El viaducto de Metro va siempre arriba, no solo donde cruza calles
    deg = np.bincount(np.concatenate([A[drive & ~hidden], B[drive & ~hidden]]), minlength=nn)

    roads = []
    for i, p in enumerate(pieces):
        if hidden[i]:
            continue
        P = p[8]
        if cid[i] <= 8 and len(P) > 2:
            P = shapely.get_coordinates(shapely.simplify(shapely.linestrings(P), 0.25))
        e = None
        if cid[i] == 14 and (bri[i] or lvl[i] > 0):
            e = np.full(len(P), 7.5)
        elif drive[i] and (H[A[i]] > .05 or H[B[i]] > .05 or i in cross):
            L = np.hypot(*np.diff(P, axis=0).T); s = np.concatenate([[0], np.cumsum(L)])
            k = max(2, int(np.ceil(s[-1] / 9)) + 1)
            t = np.unique(np.concatenate([np.linspace(0, s[-1], k), s]))
            P = np.column_stack([np.interp(t, s, P[:, 0]), np.interp(t, s, P[:, 1])])
            e = np.maximum(H[A[i]] - SLOPE * t, H[B[i]] - SLOPE * (s[-1] - t))
            for sc_, h in cross.get(i, []):
                e = np.maximum(e, h - SLOPE * np.maximum(0, np.abs(t - sc_) - FLAT))
            e = np.maximum(e, 0)
            if e.max() < .15:
                e = None
        roads.append(dict(c=int(cid[i]), w=float(p[1]), one=bool(p[2]), link=bool(p[3]), name=p[7], P=P, e=e, a=int(A[i]), b=int(B[i]),
                          da=int(deg[A[i]]), db=int(deg[B[i]]), lvl=int(lvl[i])))
    node = np.zeros((nn, 2)); node[A] = ends[:, :2]; node[B] = ends[:, 2:]
    pickle.dump(dict(roads=roads, node=node, deg=deg), open(geo.RAW / "build" / "roads.pkl", "wb"), protocol=5)
    km = sum(length[(drive) & ~hidden]) / 1000
    print(f"  calles visibles {len(roads)}, {km:.0f} km manejables, elevadas {sum(r['e'] is not None for r in roads)} ({time.time()-t0:.1f} s)", flush=True)


if __name__ == "__main__":
    build()
