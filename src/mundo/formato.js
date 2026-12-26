// Lectura de los mapas de data/*.json (los escribe pipeline/empacar.py).
// Cada archivo trae un binario little-endian comprimido con deflate y en base64.
// Lo usan tanto el hilo principal como el obrero (Web Worker).

export const CELDA = 512, PAQ = 6, NX = 72, NZ = 90, X0 = -18432, Z0 = -15360, X1 = 18432, Z1 = 30720;

export const TIPO = { CASA1: 0, CASA2: 1, BLOCK: 2, TORRE: 3, OFICINA: 4, CENTRO: 5, COMERCIO: 6, GALPON: 7, PUBLICO: 8, IGLESIA: 9, TECHO: 10, HOSPITAL: 11, NEOCLASICO: 12 };
export const VIA = { AUTOPISTA: 0, EXPRESA: 1, PRIMARIA: 2, SECUNDARIA: 3, COLECTORA: 4, CALLE: 5, PASAJE: 6, SERVICIO: 7, PEATONAL: 8, VEREDA: 9, CICLOVIA: 10, SENDERO: 11, ESCALERA: 12, TREN: 13, METRO: 14, FUNICULAR: 15 };
// Banderas de cada tramo de calle
export const F = { UNA: 1, ENLACE: 2, ALTO: 4, CRUCE_INI: 8, CRUCE_FIN: 16, SEMAFORO_INI: 32, SEMAFORO_FIN: 64 };

function desdeBase64(t) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(t);
  const s = atob(t), b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return b;
}

/** Descarga y descomprime un archivo de datos. Devuelve un ArrayBuffer. */
export async function abrir(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`No se pudo cargar ${url} (${r.status})`);
  const j = await r.json();
  const flujo = new Blob([desdeBase64(j.datos)]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Response(flujo).arrayBuffer();
}

/** Lector secuencial: cada arreglo viene alineado a 4 bytes. */
class Lector {
  constructor(buf, o = 0) { this.b = buf; this.o = o; }
  u8(n) { const a = new Uint8Array(this.b, this.o, n); this.o += (n + 3) & ~3; return a; }
  u16(n) { const a = new Uint16Array(this.b, this.o, n); this.o += (n * 2 + 3) & ~3; return a; }
  i16(n) { const a = new Int16Array(this.b, this.o, n); this.o += (n * 2 + 3) & ~3; return a; }
  u32(n) { const a = new Uint32Array(this.b, this.o, n); this.o += n * 4; return a; }
  i32(n) { const a = new Int32Array(this.b, this.o, n); this.o += n * 4; return a; }
}

export const altoEdificio = (v) => (v <= 200 ? v / 2 : 100 + (v - 200) * 4);

/** Lee un paquete de 6x6 celdas. Las celdas vacías quedan en null. */
export function leerPaquete(buf) {
  const l = new Lector(buf, 4), [nc, ns] = l.u32(2), off = l.u32(nc);
  const nombres = new TextDecoder().decode(new Uint8Array(buf, l.o, ns)).replace(/\0+$/, '').split('\n');
  const celdas = Array.from(off, (o) => {
    if (!o) return null;
    const c = new Lector(buf, o);
    const [N, nr, nV, nR, nP, nE, nG, nA, nQ, nT, nO, nW, nWp] = c.u32(13);
    return {
      N, nr, ts: c.u8(N), h: c.u8(N), x: c.u16(N), z: c.u16(N), w: c.u8(nr), d: c.u8(nr), a: c.u8(nr), n: c.u8(N - nr), v: c.i16(nV * 2),
      nR, rc: c.u8(nR), rf: c.u8(nR), rw: c.u8(nR), rn: c.u16(nR), rk: c.u8(nR), rp: c.u16(nP * 2), re: c.u8(nE),
      nG, gt: c.u8(nG), gr: c.u8(nG), gk: c.u16(nA), gp: c.i16(nQ * 2),
      nT, tx: c.u16(nT), tz: c.u16(nT), tk: c.u8(nT),
      nO, ok: c.u8(nO), oy: c.u8(nO), ov: c.u8(nO), ox: c.u16(nO), oz: c.u16(nO),
      nW, wt: c.u8(nW), wk: c.u8(nW), wp: c.i16(nWp * 2),
    };
  });
  return { nombres, celdas };
}

/** Deshace el predictor de Paeth simple usado para comprimir los relieves. */
function sinDelta(l, w, h) {
  const n = w * h, lo = l.u8(n * 2), out = new Uint16Array(n);
  for (let i = 0; i < n; i++) {
    const u = lo[i] | (lo[n + i] << 8), d = (u >>> 1) ^ -(u & 1), c = i % w;
    const p = i < w ? (c ? out[i - 1] : 0) : c ? out[i - w] + out[i - 1] - out[i - w - 1] : out[i - w];
    out[i] = p + d;
  }
  return out;
}

/** Relieve de la ciudad (32 m), cordillera (300 m), comunas (128 m) y silueta de edificios altos. */
export function leerRelieve(buf, m) {
  const l = new Lector(buf); l.u32(4);
  const r = m.relieve, q = sinDelta(l, r.w, r.h), h = new Float32Array(q.length);
  for (let i = 0; i < q.length; i++) h[i] = r.min + q[i] * r.esc - r.y0;
  const e = m.lejos, lejos = sinDelta(l, e.w, e.h);
  const comuna = l.u8(m.comunas.w * m.comunas.h), n = m.silueta;
  const s = { n, x: l.u16(n), z: l.u16(n), w: l.u8(n), d: l.u8(n), a: l.u8(n), h: l.u8(n), t: l.u8(n) };
  const rel = { h, w: r.w, alto: r.h, lejos, comuna, silueta: s }; aplanar(rel, m.hitos); return rel;
}

/** Nivela el terreno bajo los lugares icónicos, para que escalinatas y entradas queden a la altura de la calle. */
function aplanar(rel, hitos) {
  const cerca = new Map(), LL = 46, FIN = 135; for (const [k, { p }] of Object.entries(hitos || {})) {
    if (k === 'virgen' || k === 'bahai') continue; const n = p.length / 2; let y = 0, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < n; i++) { const x = p[i * 2], z = p[i * 2 + 1]; y += altura(rel, x, z) / n; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    for (let j = Math.floor((z0 - FIN - Z0) / 32); j <= Math.ceil((z1 + FIN - Z0) / 32); j++) for (let i = Math.floor((x0 - FIN - X0) / 32); i <= Math.ceil((x1 + FIN - X0) / 32); i++) {
      const x = X0 + i * 32, z = Z0 + j * 32; let d = 1e9, den = false; for (let a = 0, b = n - 1; a < n; b = a++) { const ax = p[a * 2], az = p[a * 2 + 1], bx = p[b * 2] - ax, bz = p[b * 2 + 1] - az, t = Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz || 1))); d = Math.min(d, Math.hypot(ax + bx * t - x, az + bz * t - z)); if (az > z !== az + bz > z && x < (bx * (z - az)) / bz + ax) den = !den; }
      if (den) d = 0; if (d >= FIN) continue; const u = Math.min(1, (FIN - d) / (FIN - LL)), w = u * u * (3 - 2 * u), o = j * rel.w + i, e = cerca.get(o) || { s: 0, y: 0, k: 0 }; e.s += w * w; e.y += w * w * y; e.k = Math.max(e.k, w); cerca.set(o, e);
    }
  }
  for (const [o, e] of cerca) if (o >= 0 && o < rel.h.length && e.s) rel.h[o] += (e.y / e.s - rel.h[o]) * e.k;
}

/** Grafo de calles para el GPS. */
export function leerGps(buf) {
  const l = new Lector(buf), [n, m] = l.u32(2), x = new Uint16Array(buf, 8, n), z = new Uint16Array(buf, 8 + n * 2, n);
  l.o = 8 + n * 4; const g = l.u8(n), d = l.i32(m), largo = new Uint16Array(buf, l.o, m), clase = new Uint8Array(buf, l.o + m * 2, m), ini = new Uint32Array(n + 1);
  for (let i = 0; i < n; i++) ini[i + 1] = ini[i] + g[i];
  const px = new Float32Array(n), pz = new Float32Array(n), fin = new Int32Array(m);
  for (let i = 0; i < n; i++) { px[i] = X0 + (x[i] / 65535) * (X1 - X0); pz[i] = Z0 + (z[i] / 65535) * (Z1 - Z0); for (let k = ini[i]; k < ini[i + 1]; k++) fin[k] = i + d[k]; }
  return { n, x: px, z: pz, ini, fin, largo, clase };
}

/** Altura del terreno en metros (0 = La Moneda), con la misma triangulación que la malla. */
export function altura(rel, x, z) {
  let u = (x - X0) / 32, v = (z - Z0) / 32;
  u = u < 0 ? 0 : u > rel.w - 1.001 ? rel.w - 1.001 : u; v = v < 0 ? 0 : v > rel.alto - 1.001 ? rel.alto - 1.001 : v;
  const i = u | 0, j = v | 0, f = u - i, g = v - j, o = j * rel.w + i, h = rel.h, a = h[o], d = h[o + rel.w + 1];
  if (f >= g) { const b = h[o + 1]; return a + f * (b - a) + g * (d - b); }
  const c = h[o + rel.w]; return a + g * (c - a) + f * (d - c);
}

/** Latitud y longitud a metros del juego (misma proyección que pipeline/geo.py). */
const R0 = (-33.443 * Math.PI) / 180, MLAT = 111132.92 - 559.82 * Math.cos(2 * R0) + 1.175 * Math.cos(4 * R0), MLON = 111412.84 * Math.cos(R0) - 93.5 * Math.cos(3 * R0) + .118 * Math.cos(5 * R0);
export const xz = (lat, lon) => [(lon + 70.654) * MLON, -(lat + 33.443) * MLAT];

// Azar determinista a partir de enteros
export function azar(a, b = 0, c = 0) {
  let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
