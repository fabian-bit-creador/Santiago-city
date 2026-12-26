"""Relieve urbano (32 m), comunas (128 m) y cordillera lejana."""
import math, pickle, time
import numpy as np
import duckdb, shapely
from scipy import ndimage as ndi
import geo

STEP = 32


def merc(lat, lon, z):
    k = 2 ** z * 256
    x = (lon + 180) / 360 * k
    y = (1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * k
    return x, y


def sample(npz, X, Z, order=1):
    z, x0, y0 = npz["meta"]
    lon, lat = geo.lonlat(X, Z)
    px, py = merc(lat, lon, int(z))
    return ndi.map_coordinates(npz["h"], [py - y0 * 256 - .5, px - x0 * 256 - .5], order=order, mode="nearest")


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def built_density():
    """Fracción construida cada 32 m, desde el raster de alturas (UTM -> juego)."""
    from pyproj import Transformer
    f = np.load(geo.RAW / "height2m.npz")
    H, (UX0, UX1, UY0, UY1, R) = f["h"], f["meta"]
    n = 8
    m = (H > 3).astype(np.float32)
    m = m[:m.shape[0] // n * n, :m.shape[1] // n * n].reshape(m.shape[0] // n, n, -1, n).mean((1, 3))
    gx = np.arange(geo.X0, geo.X1 + 1, STEP); gz = np.arange(geo.Z0, geo.Z1 + 1, STEP)
    X, Z = np.meshgrid(gx, gz)
    lon, lat = geo.lonlat(X, Z)
    e, nn = Transformer.from_crs(4326, 32719, always_xy=True).transform(lon, lat)
    return ndi.map_coordinates(m, [(UY1 - nn) / (R * n) - .5, (e - UX0) / (R * n) - .5], order=1, mode="constant")


def hill_mask(X, Z):
    """1 en cerros (parques en cerros y cumbres con nombre): ahí se respeta el relieve medido."""
    c = duckdb.connect(); c.execute("LOAD spatial")
    toxz = lambda g: shapely.transform(shapely.from_wkb(bytes(g)), lambda a: np.column_stack(geo.xz(a[:, 0], a[:, 1])))
    parks = [toxz(r[0]) for r in c.execute(f"""select ST_AsWKB(geometry) from '{geo.RAW}/base_land_use.parquet'
        where class='park' and (lower(name) like '%cerro%' or lower(name) like 'parque metropolitano%')""").fetchall()]
    peaks = [toxz(r[0]) for r in c.execute(f"select ST_AsWKB(geometry) from '{geo.RAW}/base_land.parquet' where class='peak'").fetchall()]
    m = np.zeros(X.shape, np.float32)
    for g in parks:
        g = g.buffer(45); shapely.prepare(g); m[shapely.contains_xy(g, X, Z)] = 1
    for p in peaks:
        m[np.hypot(X - p.x, Z - p.y) < 420] = 1
    return ndi.gaussian_filter(m, 1.2)


def build():
    t0 = time.time()
    f13 = np.load(geo.RAW / "terrain13.npz")
    gx = np.arange(geo.X0, geo.X1 + 1, STEP); gz = np.arange(geo.Z0, geo.Z1 + 1, STEP)
    X, Z = np.meshgrid(gx, gz)
    raw = sample(f13, X, Z).astype(np.float32)
    dens = ndi.gaussian_filter(built_density(), 1.6)
    urban = smooth(.03, .10, dens)
    # En zona construida el satélite mide techos: se toma el suelo (percentil bajo) y se suaviza
    low = ndi.percentile_filter(ndi.gaussian_filter(raw, 1), 25, size=9)
    ground = ndi.gaussian_filter(low, 5)
    hills = ndi.gaussian_filter(raw, .7)
    u = ndi.gaussian_filter(urban, 1.2) * (1 - smooth(.35, .8, hill_mask(X, Z)))
    h = ground * u + hills * (1 - u)
    # Llano sin construir (campos, parques planos): también suavizar, el ruido del radar es de ±3 m
    gy, gx_ = np.gradient(ndi.gaussian_filter(raw, 3), STEP)
    slope = np.hypot(gx_, gy)
    flat = 1 - smooth(.035, .085, slope)
    h = h * (1 - flat * (1 - u)) + ndi.gaussian_filter(raw, 4) * flat * (1 - u)
    print(f"  relieve {h.shape}, {h.min():.0f} a {h.max():.0f} m ({time.time()-t0:.1f} s)", flush=True)

    # Comunas
    c = duckdb.connect(); c.execute("LOAD spatial")
    rows = c.execute(f"select name, ST_AsWKB(geometry) from '{geo.RAW}/divisions_division_area.parquet' where subtype='locality' order by name").fetchall()
    names, polys = [], []
    for n, g in rows:
        p = shapely.transform(shapely.from_wkb(bytes(g)), lambda a: np.column_stack(geo.xz(a[:, 0], a[:, 1])))
        names.append(n); polys.append(p)
    cs = 128
    cx = np.arange(geo.X0 + cs / 2, geo.X1, cs); cz = np.arange(geo.Z0 + cs / 2, geo.Z1, cs)
    CX, CZ = np.meshgrid(cx, cz)
    com = np.zeros(CX.shape, np.uint8)
    for i, p in enumerate(polys):
        if names[i] == "Comunidad Luna Bella":
            continue
        shapely.prepare(p)
        com[shapely.contains_xy(p, CX, CZ)] = i + 1

    # Cordillera: grilla de 320 m en 130 km; el centro (la ciudad) lo tapa el terreno cercano
    f10 = np.load(geo.RAW / "terrain10.npz")
    fs = 300
    fx = np.arange(-66000, 84001, fs); fz = np.arange(-72000, 72001, fs)
    FX, FZ = np.meshgrid(fx, fz)
    far = ndi.gaussian_filter(sample(f10, FX, FZ), .5).astype(np.float32)
    print(f"  cordillera {far.shape}, máx {far.max():.0f} m ({time.time()-t0:.1f} s)", flush=True)
    base = float(sample(f13, np.array([[0.]]), np.array([[0.]]))[0, 0])
    y0 = float(h[int((0 - geo.Z0) / STEP), int((0 - geo.X0) / STEP)])
    pickle.dump(dict(h=h, y0=y0, urban=u, slope=slope, com=com, names=names, far=far, fx0=-66000, fz0=-72000, fs=fs),
                open(geo.RAW / "build" / "terrain.pkl", "wb"), protocol=5)
    for n, la, lo in [("La Moneda", -33.443, -70.654), ("Cumbre San Cristóbal", -33.4250, -70.6328), ("Santa Lucía", -33.4405, -70.6432),
                      ("Costanera", -33.4169, -70.6068), ("La Pintana", -33.5833, -70.634), ("Puente Alto", -33.6095, -70.5757)]:
        x, z = geo.xz(lo, la)
        print(f"    {n:22s} {h[int((z-geo.Z0)/STEP), int((x-geo.X0)/STEP)]:.0f} m  {names[com[int((z-geo.Z0)/cs), int((x-geo.X0)/cs)]-1]}")


if __name__ == "__main__":
    build()
