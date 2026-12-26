// Caminos a pie: por dónde pasa una persona entre casas, rejas, kioscos y calles.
import { S } from '../mundo/obrero.js';

// Lo que cuesta pisar cada suelo. Sin número, no se pasa.
const PESO = { [S.LIBRE]: 1.35, [S.CALLE]: 2.4, [S.VEREDA]: 1, [S.PASTO]: 1.2, [S.PLAZA]: 1, [S.CANCHA]: 1.3, [S.CERRO]: 1.6, [S.CULTIVO]: 1.9, [S.ESTACION]: 1.2, [S.PEATONAL]: 1, [S.SENDERO]: 1 };
const VEC = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]], P = { x: 0, z: 0 };

/** Busca en casillas de un metro. Devuelve [x,z,x,z,...] sin el punto de partida, o null si no hay paso. */
export function caminoPie(j, x0, z0, x1, z1, o = {}) {
  const C = j.ciudad, D = Math.hypot(x1 - x0, z1 - z0); if (D < 1 || D > (o.max || 340)) return null;
  const mg = Math.min(70, 16 + D * .4), ox = Math.floor(Math.min(x0, x1) - mg), oz = Math.floor(Math.min(z0, z1) - mg), W = Math.ceil(Math.max(x0, x1) + mg) - ox + 1, A = Math.ceil(Math.max(z0, z1) + mg) - oz + 1, n = W * A;
  const peso = new Float32Array(n), costo = new Float32Array(n).fill(1e9), de = new Int32Array(n).fill(-1), listo = new Uint8Array(n), M = [], K = []; let c = 0;
  const ver = (a, b) => {
    if (a < 0 || b < 0 || a >= W || b >= A) return -1; const i = b * W + a; if (peso[i]) return peso[i]; const x = ox + a + .5, z = oz + b + .5; let w = PESO[C.codigo(x, z)] || -1;
    if (w > 0) { const y = C.terreno(x, z); P.x = x; P.z = z; if (C.chocar(P, .36, y, 1.65) && Math.hypot(P.x - x, P.z - z) > .2) w = -1; else { P.x = x; P.z = z; if (j.obst.chocar(P, .3, y, null) && Math.hypot(P.x - x, P.z - z) > .3) w = -1; } } return (peso[i] = w);
  };
  const libre = (x, z) => { const a = Math.floor(x - ox), b = Math.floor(z - oz); for (let r = 0; r < 5; r++) { let m = -1, md = 1e9; for (let v = -r; v <= r; v++) for (let u = -r; u <= r; u++) { if (Math.max(Math.abs(u), Math.abs(v)) !== r || ver(a + u, b + v) < 0) continue; const d = Math.hypot(ox + a + u + .5 - x, oz + b + v + .5 - z); if (d < md) { md = d; m = (b + v) * W + a + u; } } if (m >= 0) return m; } return -1; };
  const meter = (i, k) => { let q = c++; while (q > 0) { const p = (q - 1) >> 1; if (K[p] <= k) break; M[q] = M[p]; K[q] = K[p]; q = p; } M[q] = i; K[q] = k; };
  const sacar = () => { const r = M[0], i = M[--c], k = K[c]; let q = 0; for (;;) { let p = q * 2 + 1; if (p >= c) break; if (p + 1 < c && K[p + 1] < K[p]) p++; if (K[p] >= k) break; M[q] = M[p]; K[q] = K[p]; q = p; } M[q] = i; K[q] = k; return r; };
  const ini = libre(x0, z0), fin = libre(x1, z1); if (ini < 0 || fin < 0) return null; const fa = fin % W, fb = (fin / W) | 0, h = (a, b) => { const u = Math.abs(a - fa), v = Math.abs(b - fb); return u + v - .586 * Math.min(u, v); };
  costo[ini] = 0; meter(ini, h(ini % W, (ini / W) | 0)); let ok = false, van = 0;
  while (c) {
    const i = sacar(); if (listo[i]) continue; listo[i] = 1; if (i === fin) { ok = true; break; } if (++van > 26000) break; const a = i % W, b = (i / W) | 0, w0 = peso[i];
    for (const [u, v, l] of VEC) { const w = ver(a + u, b + v); if (w < 0 || (u && v && (ver(a + u, b) < 0 || ver(a, b + v) < 0))) continue; const k = i + v * W + u; if (listo[k]) continue; const g = costo[i] + l * (w0 + w) * .5; if (g < costo[k]) { costo[k] = g; de[k] = i; meter(k, g + h(a + u, b + v)); } }
  }
  if (!ok) return null; const l = []; for (let i = fin; i >= 0; i = de[i]) l.push(i); l.reverse();
  // Endereza: se salta casillas mientras la línea recta no pise algo peor que el camino
  const r = [], X = (i) => ox + (i % W) + .5, Z = (i) => oz + ((i / W) | 0) + .5; let i = 0; while (i < l.length - 1) {
    let m = i + 1, tope = Math.max(peso[l[i]], peso[l[i + 1]]); for (let k = i + 2; k < Math.min(l.length, i + 34); k++) { tope = Math.max(tope, peso[l[k]]); const ax = X(l[i]), az = Z(l[i]), dx = X(l[k]) - ax, dz = Z(l[k]) - az, L = Math.hypot(dx, dz), q = Math.ceil(L * 2); let bien = true; for (let s = 1; s < q && bien; s++) { const x = ax + (dx * s) / q, z = az + (dz * s) / q, w = ver(Math.floor(x - ox), Math.floor(z - oz)); if (w < 0 || w > tope) bien = false; } if (bien) m = k; }
    i = m; r.push(X(l[i]), Z(l[i]));
  }
  if (Math.hypot(X(fin) - x1, Z(fin) - z1) < 1) { r.length = Math.max(0, r.length - 2); r.push(x1, z1); } return r;
}
