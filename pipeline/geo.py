"""Sistema de coordenadas del juego, compartido por toda la pipeline.

El mundo es plano y en metros reales (escala 1:1), con origen en La Moneda.
x crece hacia el este y z hacia el sur (convención de Three.js); y es la altura.
"""
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "pipeline" / "raw"
OUT = ROOT / "data"

LAT0, LON0 = -33.4430, -70.6540                     # La Moneda
W, S, E, N = -70.85, -33.70, -70.48, -33.33         # Gran Santiago
OVERTURE = "2026-12-16.0"

_p = math.radians(LAT0)
MLAT = 111132.92 - 559.82 * math.cos(2 * _p) + 1.175 * math.cos(4 * _p)
MLON = 111412.84 * math.cos(_p) - 93.5 * math.cos(3 * _p) + 0.118 * math.cos(5 * _p)

CELL = 512            # celda de streaming (m)
PACK_CELLS = 6        # celdas por lado en cada archivo
PACK = CELL * PACK_CELLS


def xz(lon, lat):
    """lon/lat (grados) -> x/z (metros del juego). Acepta escalares o arrays."""
    return (lon - LON0) * MLON, -(lat - LAT0) * MLAT


def lonlat(x, z):
    return x / MLON + LON0, -z / MLAT + LAT0


# Límites del mundo alineados a la grilla de archivos
_x0, _z0 = xz(W, N)
_x1, _z1 = xz(E, S)
PX0, PZ0 = math.floor(_x0 / PACK), math.floor(_z0 / PACK)
PX1, PZ1 = math.ceil(_x1 / PACK), math.ceil(_z1 / PACK)
X0, Z0, X1, Z1 = PX0 * PACK, PZ0 * PACK, PX1 * PACK, PZ1 * PACK
