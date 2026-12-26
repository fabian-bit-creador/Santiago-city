"""Color real desde Sentinel-2 (Copernicus, 10 m): ciudad desde el aire y cordillera nevada.

Escena del 06-10-2025, elegida por cielo despejado, campos verdes y nieve solo en la cordillera.
"""
import os, time
import concurrent.futures as cf
import numpy as np
import geo

os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif", GDAL_HTTP_MULTIPLEX="YES", GDAL_HTTP_MAX_RETRY="4", GDAL_HTTP_RETRY_DELAY="1")
BASE = "https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/19/H/{q}/2025/10/{id}/TCI.tif"
ESCENA = {"HBC": "S2A_19HBC_20251006_0_L2A", "HCC": "S2A_19HCC_20251006_1_L2A", "HBD": "S2A_19HBD_20251006_0_L2A", "HCD": "S2A_19HCD_20251006_1_L2A", "HDC": "S2B_19HDC_20251006_0_L2A", "HDD": "S2B_19HDD_20251006_0_L2A"}


def read(q, bounds, res):
    """Ventana UTM a la resolución pedida. Devuelve (rgb, x0, y1, res)."""
    import rasterio
    from rasterio.windows import from_bounds
    with rasterio.open("/vsicurl/" + BASE.format(q=q, id=ESCENA["H" + q])) as r:
        b = r.bounds
        x0, x1 = max(bounds[0], b.left), min(bounds[2], b.right); y0, y1 = max(bounds[1], b.bottom), min(bounds[3], b.top)
        sh = (3, int((y1 - y0) / res), int((x1 - x0) / res))
        return r.read(window=from_bounds(x0, y0, x1, y1, r.transform), out_shape=sh), x0, y1, res


def mosaic(parts, E, N):
    from scipy import ndimage as ndi
    out = np.zeros((*E.shape, 3), np.float32); w = np.zeros(E.shape, np.float32)
    for a, x0, y1, res in parts:
        r, c = (y1 - N) / res - .5, (E - x0) / res - .5
        inside = (r > 1) & (c > 1) & (r < a.shape[1] - 2) & (c < a.shape[2] - 2)
        v = np.stack([ndi.map_coordinates(b.astype(np.float32), [r, c], order=1, mode="constant") for b in a], -1)
        k = inside & (v.sum(-1) > 6)
        out[k] = v[k]; w[k] = 1
    return out, w


def grid(x0, x1, z0, z1, nx, nz):
    from pyproj import Transformer
    x = np.linspace(x0, x1, nx, endpoint=False) + (x1 - x0) / nx / 2; z = np.linspace(z0, z1, nz, endpoint=False) + (z1 - z0) / nz / 2
    # La proyección es suave: se calcula en una grilla gruesa y se interpola
    from scipy import ndimage as ndi
    gx, gz = np.meshgrid(np.linspace(x0, x1, 65), np.linspace(z0, z1, 65))
    E, N = Transformer.from_crs(4326, 32719, always_xy=True).transform(*geo.lonlat(gx, gz))
    r, c = np.meshgrid((z - z0) / (z1 - z0) * 64, (x - x0) / (x1 - x0) * 64, indexing="ij")
    return [ndi.map_coordinates(a, [r, c], order=1) for a in (E, N)]


def tone(a, gain, gamma, sat):
    v = np.clip(a / 255 * gain, 0, 1) ** gamma
    l = v.mean(-1, keepdims=True)
    return np.clip((l + (v - l) * sat) * 255, 0, 255).astype(np.uint8)


def build():
    from PIL import Image
    t0 = time.time()
    E, N = grid(geo.X0, geo.X1, geo.Z0, geo.Z1, 4096, 5120)
    bb = (E.min() - 200, N.min() - 200, E.max() + 200, N.max() + 200)
    E2, N2 = grid(-66000, 84000, -72000, 72000, 2048, 2048)
    b2 = (E2.min(), N2.min(), E2.max(), N2.max())
    with cf.ThreadPoolExecutor(4) as ex:
        near = [ex.submit(read, q, bb, 10) for q in ("CC", "CD")]; far = [ex.submit(read, q, b2, 60) for q in ("BC", "BD", "DC", "DD", "CC", "CD")]
        near = [f.result() for f in near]; far = [f.result() for f in far]
    print(f"  descarga ({time.time()-t0:.1f} s)", flush=True)
    a, w = mosaic(near, E, N)
    print("  ciudad cobertura", round(float(w.mean()), 3), "media", a.reshape(-1, 3).mean(0).round(), flush=True)
    im = Image.fromarray(tone(a, 1.18, 1.0, 1.1))
    im.save(geo.OUT / "ciudad.jpg", quality=70, subsampling=2)
    im.resize((2048, 2560), Image.LANCZOS).save(geo.OUT / "ciudad_s.jpg", quality=74)
    f, w = mosaic(far, E2, N2)
    # Fuera de la escena (costa y Argentina): color medio según cercanía, para que no quede negro
    from scipy import ndimage as ndi
    idx = ndi.distance_transform_edt(w < .5, return_distances=False, return_indices=True)
    fill = ndi.gaussian_filter(f, (14, 14, 0))[idx[0], idx[1]]
    f = np.where(w[..., None] > .5, f, fill)
    Image.fromarray(tone(f, .86, 1.0, 1.05)).save(geo.OUT / "cordillera.jpg", quality=80)
    for n in ("ciudad.jpg", "ciudad_s.jpg", "cordillera.jpg"):
        print("  ", n, round((geo.OUT / n).stat().st_size / 1e6, 2), "MB")
    print(f"  listo ({time.time()-t0:.1f} s)")


if __name__ == "__main__":
    build()
