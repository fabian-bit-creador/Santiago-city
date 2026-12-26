"""Descarga los datos abiertos del Gran Santiago a pipeline/raw/.

Fuentes: Overture Maps (OpenStreetMap + Microsoft + Google Open Buildings),
alturas de edificios Open Buildings 2.5D Temporal (Google) y relieve Terrain Tiles.
"""
import concurrent.futures as cf, io, json, math, os, sys, time, urllib.request
import numpy as np
import geo

RAW = geo.RAW
RAW.mkdir(parents=True, exist_ok=True)
UA = {"User-Agent": "python-urllib"}


def get(url, tries=4):
    for i in range(tries):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40).read()
        except Exception:
            if i == tries - 1:
                raise
            time.sleep(1 + i)


LAYERS = {
    "buildings/building": "id, names.primary as name, subtype, class, height, num_floors, geometry",
    "transportation/segment": "id, names.primary as name, subtype, class, subclass, road_flags, rail_flags, access_restrictions, width_rules, level_rules, connectors, geometry",
    "places/place": "id, names.primary as name, basic_category as cat, confidence, geometry",
    "base/land_use": "id, names.primary as name, subtype, class, surface, source_tags, geometry",
    "base/land": "id, names.primary as name, subtype, class, source_tags, geometry",
    "base/water": "id, names.primary as name, subtype, class, geometry",
    "base/infrastructure": "id, names.primary as name, subtype, class, height, geometry",
    "divisions/division_area": "id, names.primary as name, subtype, class, geometry",
}


def overture(layer):
    import duckdb
    t = time.time()
    out = RAW / (layer.replace("/", "_") + ".parquet")
    if out.exists():
        return f"{layer}: ya estaba"
    base = f"https://stac.overturemaps.org/{geo.OVERTURE}/{layer}/"
    col = json.loads(get(base + "collection.json"))
    urls = [l["href"] if l["href"].startswith("http") else base + l["href"].lstrip("./") for l in col["links"] if l["rel"] == "item"]
    with cf.ThreadPoolExecutor(32) as ex:
        items = [json.loads(b) for b in ex.map(get, urls)]
    files = [i["assets"]["aws"]["href"] for i in items
             if i["bbox"][0] <= geo.E and i["bbox"][2] >= geo.W and i["bbox"][1] <= geo.N and i["bbox"][3] >= geo.S]
    c = duckdb.connect()
    c.execute("INSTALL httpfs; LOAD httpfs; INSTALL spatial; LOAD spatial; SET threads=4;")
    c.execute(f"""COPY (SELECT {LAYERS[layer]} FROM read_parquet({files}, hive_partitioning=0)
        WHERE bbox.xmin<{geo.E} AND bbox.xmax>{geo.W} AND bbox.ymin<{geo.N} AND bbox.ymax>{geo.S})
        TO '{out}' (FORMAT parquet, COMPRESSION zstd)""")
    n = c.execute(f"select count(*) from '{out}'").fetchone()[0]
    return f"{layer}: {n} filas en {time.time()-t:.1f} s"


def heights():
    """Altura real de edificios, 2 m por píxel, uint8 en unidades de 0,5 m (UTM 19S)."""
    out = RAW / "height2m.npz"
    if out.exists():
        return "alturas: ya estaban"
    os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif",
                      GDAL_HTTP_MULTIPLEX="YES", GDAL_HTTP_MAX_RETRY="4", GDAL_HTTP_RETRY_DELAY="1", GDAL_CACHEMAX="256")
    import rasterio
    from pyproj import Transformer
    from rasterio.windows import Window
    t = time.time()
    T = Transformer.from_crs(4326, 32719, always_xy=True)
    xs, ys = zip(*[T.transform(a, b) for a in (geo.W, geo.E) for b in (geo.S, geo.N)])
    r2 = lambda v, f: int(f(v / 100) * 100)
    X0, X1, Y0, Y1, R = r2(min(xs), math.floor), r2(max(xs), math.ceil), r2(min(ys), math.floor), r2(max(ys), math.ceil), 2
    man = json.loads(get("https://storage.googleapis.com/open-buildings-temporal-data/v1/manifests/97_EPSG_32719_2023_06_30.json"))
    pre = man["uriPrefix"].replace("gs://", "https://storage.googleapis.com/")
    hits = []
    for ts in man["tilesets"]:
        for s in ts["sources"]:
            a, d = s["affineTransform"], s["dimensions"]
            b = (a["translateX"], a["translateY"] - .5 * d["height"], a["translateX"] + .5 * d["width"], a["translateY"])
            if b[0] < X1 and b[2] > X0 and b[1] < Y1 and b[3] > Y0:
                hits.append((pre + s["uris"][0], b))
    H = np.zeros(((Y1 - Y0) // R, (X1 - X0) // R), np.uint8)

    def job(h):
        url, b = h
        x0, x1, y0, y1 = max(b[0], X0), min(b[2], X1), max(b[1], Y0), min(b[3], Y1)
        with rasterio.open("/vsicurl/" + url) as r:
            a = r.read(2, window=Window((x0 - b[0]) * 2, (b[3] - y1) * 2, (x1 - x0) * 2, (y1 - y0) * 2),
                       out_shape=(int((y1 - y0) // R), int((x1 - x0) // R)))
        return int((x0 - X0) // R), int((Y1 - y1) // R), np.clip(np.round(np.where(a < 0, 0, a) * 2), 0, 255).astype(np.uint8)

    with cf.ThreadPoolExecutor(10) as ex:
        for f in cf.as_completed([ex.submit(job, h) for h in hits]):
            c, r, a = f.result()
            s = H[r:r + a.shape[0], c:c + a.shape[1]]
            np.maximum(s, a[:s.shape[0], :s.shape[1]], out=s)
    np.savez_compressed(out, h=H, meta=np.array([X0, X1, Y0, Y1, R]))
    return f"alturas: {len(hits)} teselas en {time.time()-t:.1f} s"


def terrain(z, w, s, e, n, name):
    """Mosaico de relieve (metros) en proyección Mercator."""
    from PIL import Image
    out = RAW / f"{name}.npz"
    if out.exists():
        return f"{name}: ya estaba"
    t = time.time()
    k = 2 ** z
    tx = lambda lon: (lon + 180) / 360 * k
    ty = lambda lat: (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * k
    x0, x1, y0, y1 = int(tx(w)), int(tx(e)), int(ty(n)), int(ty(s))
    M = np.zeros(((y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256), np.float32)

    def job(p):
        x, y = p
        a = np.asarray(Image.open(io.BytesIO(get(f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"))).convert("RGB"), np.float32)
        return x, y, a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768

    with cf.ThreadPoolExecutor(24) as ex:
        for x, y, a in ex.map(job, [(x, y) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)]):
            M[(y - y0) * 256:(y - y0 + 1) * 256, (x - x0) * 256:(x - x0 + 1) * 256] = a
    np.savez_compressed(out, h=M, meta=np.array([z, x0, y0]))
    return f"{name}: {M.shape} en {time.time()-t:.1f} s"


if __name__ == "__main__":
    jobs = [(overture, (l,)) for l in LAYERS] + [
        (heights, ()),
        (terrain, (13, geo.W - .03, geo.S - .03, geo.E + .03, geo.N + .03, "terrain13")),
        (terrain, (10, -71.55, -34.25, -69.55, -32.65, "terrain10")),
    ]
    with cf.ProcessPoolExecutor(4) as ex:
        for f in cf.as_completed([ex.submit(fn, *a) for fn, a in jobs]):
            print(f.result(), flush=True)
