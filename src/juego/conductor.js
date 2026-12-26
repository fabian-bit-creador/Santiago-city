// Chofer automático para persecuciones, escoltas y patrullas: traza la ruta por las calles, frena en las curvas y esquiva.
import { VEL } from './red.js';

const PI2 = Math.PI * 2, dif = (a, b) => { let d = a - b; while (d > Math.PI) d -= PI2; while (d < -Math.PI) d += PI2; return d; }, lim = (v, a, b) => (v < a ? a : v > b ? b : v);
const PASO = 2.5, G = 9.8, A = {}, B = {}, SAL = {}, PT = {};
let vez = 0;

export class Conductor {
  /** meta: {x,z} o función que lo entrega. o: {vel (m/s), directo (m), alLlegar, llegada (m), bravo, ignora} */
  constructor(j, v, meta, o = {}) {
    Object.assign(this, { j, v, vel: 17, directo: 32, llegada: 7, bravo: false }, o); this.meta = typeof meta === 'function' ? meta : () => meta;
    this.tc = 0; this.te = 0; this.i = 0; this.off = 0; this.lat = 0; this.tr = 0; this.atras = 0; this.trabado = 0; this.mal = 0; this.vOb = 99; this.libre = 99;
    v.modo = 'libre'; v.dormido = false; v.importante = true; v.vl ??= 0; v.piloto = this;
  }

  // ------------------------------------------------------------ ruta
  /** Calle donde está un punto; con giro prefiere la que va en ese sentido. */
  #tramo(x, z, y, giro, max) { return this.#tramos(x, z, y, giro, max)[0]; }
  /** Calles posibles de un punto, de la más a la menos probable: en los nudos viales hay varias muy juntas. */
  #tramos(x, z, y, giro, max = 45) {
    const l = []; let md = 1e9; for (const t of this.j.red.tramos) {
      if (t.cl > 7 || t.w < 3.3) continue; const P = t.P, n = t.n * 3; if (Math.min(Math.abs(P[0] - x), Math.abs(P[n - 3] - x)) > max + t.L || Math.min(Math.abs(P[2] - z), Math.abs(P[n - 1] - z)) > max + t.L) continue;
      let m = null, me = 1e9; for (let i = 1; i < t.n; i++) {
        const ax = P[i * 3 - 3], az = P[i * 3 - 1], bx = P[i * 3] - ax, bz = P[i * 3 + 2] - az, L2 = bx * bx + bz * bz || 1, u = lim(((x - ax) * bx + (z - az) * bz) / L2, 0, 1), px = ax + bx * u, pz = az + bz * u; let d = Math.hypot(px - x, pz - z); if (d > max || d > md + 9) continue; const yy = P[i * 3 - 2] + (P[i * 3 + 1] - P[i * 3 - 2]) * u;
        if (y !== undefined && Math.abs(yy - y) > 3.5) d += 60; d = Math.max(0, d - t.w * .4); if (giro !== undefined) { const c = Math.cos(Math.atan2(bx, bz) - giro); d += t.una ? (1 - c) * 4 : (1 - Math.abs(c)) * 4; } if (t.cl === 7) d += 4; if (d < me) { me = d; m = { t, d, s: t.s[i - 1] + u * Math.sqrt(L2), x: px, z: pz, giro: Math.atan2(bx, bz) }; }
      } if (m) { l.push(m); md = Math.min(md, me); }
    } l.sort((p, q) => p.d - q.d); return l.filter((q) => q.d < md + 9).slice(0, 6);
  }

  /** Camino más rápido por la red cercana desde un punto de calle hasta el mejor de los candidatos: [{t, d, s0, s1}] en el sentido del avance. */
  #buscar(a, bs) {
    const b0 = bs[0], ex = (b) => (b.d - b0.d) * .35;
    const contra = this.bravo ? 1.5 : 3.5, W = (t, d, L) => (L / Math.min(this.vel, (VEL[t.cl] || 5) * 1.25)) * (t.una && d < 0 ? contra : 1), al = Math.cos(a.giro - this.v.giro) >= 0 ? 1 : -1, vuelta = 2.5 + Math.abs(this.v.vl) * .35;
    let mejor = 1e9, fin = null; for (const b of bs) if (a.t === b.t) { const d = b.s >= a.s ? 1 : -1, c = W(a.t, d, Math.abs(b.s - a.s)) + (d === al ? 0 : vuelta) + ex(b); if (c < mejor) { mejor = c; fin = { solo: d, b }; } }
    const v = ++vez, H = [], K = [], h = (n) => Math.hypot(n.x - b0.x, n.z - b0.z) / Math.min(this.vel, 24); let n = 0;
    const meter = (i, k) => { let c = n++; while (c > 0) { const p = (c - 1) >> 1; if (K[p] <= k) break; H[c] = H[p]; K[c] = K[p]; c = p; } H[c] = i; K[c] = k; };
    const sacar = () => { const r = H[0], i = H[--n], k = K[n]; let c = 0; for (;;) { let q = c * 2 + 1; if (q >= n) break; if (q + 1 < n && K[q + 1] < K[q]) q++; if (K[q] >= k) break; H[c] = H[q]; K[c] = K[q]; c = q; } H[c] = i; K[c] = k; return r; };
    const ver = (nd, g, de, e) => { if (nd.vz === v && nd.g <= g) return; nd.vz = v; nd.g = g; nd.de = de; nd.por = e; nd.ce = false; meter(nd, g + h(nd)); };
    ver(a.t.b, W(a.t, 1, a.t.L - a.s) + (al > 0 ? 0 : vuelta), null, { t: a.t, d: 1 }); ver(a.t.a, W(a.t, -1, a.s) + (al < 0 ? 0 : vuelta), null, { t: a.t, d: -1 });
    let q = 0; while (n && q++ < 2600) {
      const f = K[0], nd = sacar(); if (nd.ce || nd.vz !== v) continue; if (f >= mejor) break; nd.ce = true;
      for (const b of bs) { if (nd === b.t.a) { const g = nd.g + W(b.t, 1, b.s) + ex(b); if (g < mejor) { mejor = g; fin = { nd, d: 1, b }; } } if (nd === b.t.b) { const g = nd.g + W(b.t, -1, b.t.L - b.s) + ex(b); if (g < mejor) { mejor = g; fin = { nd, d: -1, b }; } } }
      for (const e of nd.l) { const t = e.t; if (t.cl > 7 || t.w < 3.3 || t === nd.por.t) continue; ver(e.d > 0 ? t.b : t.a, nd.g + W(t, e.d, t.L) + .5, nd, e); }
    }
    if (!fin) return null; const b = fin.b; if (fin.solo) return [{ t: a.t, d: fin.solo, s0: fin.solo > 0 ? a.s : a.t.L - a.s, s1: fin.solo > 0 ? b.s : a.t.L - b.s }];
    const l = [{ t: b.t, d: fin.d, s0: 0, s1: fin.d > 0 ? b.s : b.t.L - b.s }]; let nd = fin.nd, g = 0; while (nd && g++ < 400) { const e = nd.por; l.push({ t: e.t, d: e.d, s0: nd.de ? 0 : e.d > 0 ? a.s : a.t.L - a.s, s1: e.t.L }); nd = nd.de; } return l.reverse();
  }

  /** Camino por la red cercana pegado a la línea del GPS: llega lo más adelante que se pueda sin salirse de ella. */
  #seguirLinea(a, G) {
    const n = G.length / 2, S = new Float64Array(n), W = (t, d, L) => (L / Math.min(this.vel, (VEL[t.cl] || 5) * 1.25)) * (t.una && d < 0 ? 8 : 1); if (n < 2) return null; for (let i = 1; i < n; i++) S[i] = S[i - 1] + Math.hypot(G[i * 2] - G[i * 2 - 2], G[i * 2 + 1] - G[i * 2 - 1]);
    const pr = (x, z, s0, s1) => { let md = 1e9, ms = 0; for (let i = 1; i < n; i++) { if (S[i] < s0) continue; if (S[i - 1] > s1) break; const ax = G[i * 2 - 2], az = G[i * 2 - 1], dx = G[i * 2] - ax, dz = G[i * 2 + 1] - az, u = lim(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1), d = (ax + dx * u - x) ** 2 + (az + dz * u - z) ** 2; if (d < md) { md = d; ms = S[i - 1] + u * (S[i] - S[i - 1]); } } A.d = Math.sqrt(md); return ms; };
    const v = ++vez, al = Math.cos(a.giro - this.v.giro) >= 0 ? 1 : -1, C = []; let m = null, mc = -1e9;
    // Un tramo sirve si su mitad y su final van sobre la línea
    const ver = (e, s0, L, av, g, de) => { const t = e.t, nd = e.d > 0 ? t.b : t.a, s1 = av + L * 1.3 + 14; if (nd.vz === v && nd.g <= g) return; this.j.red.punto(t, e.d > 0 ? s0 + L / 2 : t.L - s0 - L / 2, B); pr(B.x, B.z, av - 6, s1); if (A.d > 9.5) return; const q = pr(nd.x, nd.z, av - 6, s1); if (A.d > 9.5 && q < S[n - 1] - 2) return; nd.vz = v; nd.g = g; nd.de = de; nd.por = e; nd.av = q; nd.ce = false; C.push(nd); };
    ver({ t: a.t, d: 1 }, a.s, a.t.L - a.s, 0, W(a.t, 1, a.t.L - a.s) + (al > 0 ? 0 : 5), null); ver({ t: a.t, d: -1 }, a.t.L - a.s, a.s, 0, W(a.t, -1, a.s) + (al < 0 ? 0 : 5), null);
    for (let q = 0; C.length && q < 700; q++) { let k = 0; for (let i = 1; i < C.length; i++) if (C[i].g < C[k].g) k = i; const nd = C[k]; C[k] = C[C.length - 1]; C.pop(); if (nd.ce) continue; nd.ce = true; const c = nd.av - nd.g * .2; if (c > mc) { mc = c; m = nd; } if (nd.av > S[n - 1] - 3) continue; for (const e of nd.l) { const t = e.t; if (t.cl > 7 || t.w < 3.3 || t === nd.por.t) continue; ver(e, 0, t.L, nd.av, nd.g + W(t, e.d, t.L) + .3, nd); } }
    if (!m || m.av < Math.min(45, S[n - 1] * .6)) return null; const l = []; for (let nd = m, g = 0; nd && g++ < 400; nd = nd.de) { const e = nd.por; l.push({ t: e.t, d: e.d, s0: nd.de ? 0 : e.d > 0 ? a.s : a.t.L - a.s, s1: e.t.L }); } return l.reverse();
  }

  /** Nodo del GPS que viene por la calle en que va el auto, y los puntos hasta llegar a él. */
  #desde(a) {
    const { v, j } = this, g = j.gps.g; let t = a.t, d = t.una || Math.cos(a.giro - v.giro) >= 0 ? 1 : -1; const p = [a.x, a.z]; for (let q = 0; q < 16; q++) {
      const nd = d > 0 ? t.b : t.a, i = j.gps.nodo(nd.x, nd.z); if (i >= 0 && Math.hypot(g.x[i] - nd.x, g.z[i] - nd.z) < 2.4) return { i, p }; for (let k = 1; k < t.n - 1; k++) { const o = (d > 0 ? k : t.n - 1 - k) * 3; p.push(t.P[o], t.P[o + 2]); } p.push(nd.x, nd.z); let m = null, mw = 9; for (const e of j.red.salidas(t, d)) if (Math.abs(e.ang) < mw) { mw = Math.abs(e.ang); m = e; } if (!m) return null; t = m.t; d = m.d;
    } return null;
  }
  /** Próximo punto de la ruta larga del GPS que ya está cargado, y la línea hasta él. */
  #porGps(m, a) {
    const { v, j } = this, q = this.g; if (!q || Math.hypot(q.x - m.x, q.z - m.z) > 60 || this.lejosDe > 16) { const s = a && this.#desde(a), r = j.gps.ruta(v.x, v.z, m.x, m.z, s?.i); if (!r) return null; this.g = { x: m.x, z: m.z, p: s ? [...s.p, ...r.p] : r.p, k: 0 }; this.lejosDe = 0; }
    const g = this.g, P = g.p, n = P.length / 2; let b = g.k, bd = 1e9, bu = 0; for (let i = g.k; i < Math.min(n - 1, g.k + 60); i++) { const ax = P[i * 2], az = P[i * 2 + 1], dx = P[i * 2 + 2] - ax, dz = P[i * 2 + 3] - az, u = lim(((v.x - ax) * dx + (v.z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1), d = Math.hypot(ax + dx * u - v.x, az + dz * u - v.z); if (d < bd - .5) { bd = d; b = i; bu = u; } } g.k = b; this.lejosDe = bd;
    const linea = []; let L = 0, x = P[b * 2] + (P[b * 2 + 2] - P[b * 2]) * bu, z = P[b * 2 + 1] + (P[b * 2 + 3] - P[b * 2 + 1]) * bu, gx = x, gz = z; linea.push(x, z); for (let i = b + 1; i < n && L < 330; i++) { // avanza de a 30 m mientras el mapa esté cargado
      const X = P[i * 2], Z = P[i * 2 + 1], d = Math.hypot(X - x, Z - z), N = Math.max(1, Math.ceil(d / 30)), x0 = x, z0 = z; let corta = false; for (let q = 1; q <= N; q++) { const X1 = x0 + ((X - x0) * q) / N, Z1 = z0 + ((Z - z0) * q) / N; if (!j.ciudad.celda(X1, Z1)?.occ || L > 330) { corta = true; break; } L += d / N; gx = X1; gz = Z1; linea.push(X1, Z1); } if (corta) break; x = X; z = Z; } return { x: gx, z: gz, L, linea };
  }

  /** Sigue la línea del GPS, por la derecha, cuando la red cercana no alcanza para llegar. */
  #porLinea(G) {
    const { v } = this, n = G.length / 2, X = [], Z = []; for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = G[b * 2] - G[a * 2], dz = G[b * 2 + 1] - G[a * 2 + 1], h = Math.hypot(dx, dz) || 1, x = G[i * 2] - (dz / h) * 2, z = G[i * 2 + 1] + (dx / h) * 2; if (X.length && Math.hypot(x - X[X.length - 1], z - Z[Z.length - 1]) < .5) continue; X.push(x); Z.push(z); }
    if (X.length < 2) { this.#recta({ x: X[0] ?? v.x, z: Z[0] ?? v.z }, 5); return; } this.#fijar(X, Z, X.map(() => 2.2), X.map(() => -2.6), X.map(() => -9), false);
  }
  #recta(m, D) { const { v } = this, n = Math.max(2, Math.ceil(D / PASO) + 1), X = [], Z = []; for (let i = 0; i < n; i++) { const u = i / (n - 1); X.push(v.x + (m.x - v.x) * u); Z.push(v.z + (m.z - v.z) * u); } this.#fijar(X, Z, X.map(() => 5), X.map(() => -5), X.map(() => -9), true); this.recto = true; }
  /** ¿Se puede ir derecho hasta el punto? */
  #despejado(m, D) { const { v, j } = this, dx = (m.x - v.x) / D, dz = (m.z - v.z) / D, w = v.t.w * .5; if (m.y !== undefined && Math.abs(m.y - v.y) > 4) return false; for (const o of [-w, w]) if (j.ciudad.rayo(v.x - dz * o, v.y + .9, v.z + dx * o, dx, 0, dz, D) < D - 1.2) return false; return true; }

  #trazar(m, D) {
    const { v, j } = this; this.recto = false; if (D < this.directo && this.#despejado(m, D)) { this.#recta(m, D); this.tc = .4; return; }
    const a = this.#tramo(v.x, v.z, v.y, v.giro, 60); let q = m, lejos = false; if (D > 420 || !j.ciudad.celda(m.x, m.z)?.occ) { q = this.#porGps(m, a); lejos = true; } let l = null; if (lejos) { this.pie = null; if (a && q) { const G = q.linea; l = this.#seguirLinea(a, G); if (!l && G.length > 3) { const a2 = this.#tramo(G[0], G[1], v.y, Math.atan2(G[2] - G[0], G[3] - G[1]), 14); if (a2 && a2.t !== a.t) l = this.#seguirLinea(a2, G); } } } else { let b = this.#tramos(m.x, m.z, m.y, m.vl > 2 ? m.giro : undefined, 60); if (!b.length) b = this.#tramos(m.x, m.z, undefined, undefined, 220); l = a && b.length ? this.#buscar(a, b) : null; this.pie = l && { x: b[0].x, z: b[0].z, d: Math.hypot(b[0].x - m.x, b[0].z - m.z) }; }
    if (!l) { if (!lejos) q = this.#porGps(m, a); if (q && q.L > 12) this.#porLinea(q.linea); else this.#recta(m, Math.max(1, D)); this.tc = 1.4; return; }
    const X = [], Z = [], R = [], I = [], C = [], pon = (x, z, r, i, c) => { const n = X.length; if (n && Math.hypot(X[n - 1] - x, Z[n - 1] - z) < .25) return; X.push(x); Z.push(z); R.push(r); I.push(i); C.push(c); }; let px = 0, pz = 0, ux = 0, uz = 0, hay = false;
    for (let k = 0; k < l.length; k++) {
      const e = l[k], t = e.t, d = e.d, hw = t.w / 2, m0 = .25 + v.t.w / 2; let s0 = e.s0, s1 = e.s1; const L = s1 - s0; if (k < l.length - 1) s1 -= Math.min(j.red.margen(t, d), L * .48); if (k) s0 += Math.min(j.red.margen(t, -d), L * .48);
      let of = j.red.carril(t, t.cl <= 4 && t.carr > 1 ? 1 : 0); if (t.una && d < 0) of = -of; const izq = -hw + m0 - of, der = hw - m0 - of, cen = t.una ? -99 : -of; const N = Math.max(1, Math.ceil((s1 - s0) / 4));
      for (let i = 0; i <= N; i++) { const s = s0 + ((s1 - s0) * i) / N; j.red.punto(t, d > 0 ? s : t.L - s, A); const tx = A.tx * d, tz = A.tz * d, x = A.x - tz * of, z = A.z + tx * of; if (!i && hay) { const D2 = Math.hypot(x - px, z - pz), w = D2 * .39; if (D2 > 1.2) { const M = Math.max(2, Math.ceil(D2 / 1.6)); for (let u = 1; u < M; u++) { const f = u / M, g = 1 - f, b0 = g * g * g, b1 = 3 * g * g * f, b2 = 3 * g * f * f, b3 = f * f * f; pon(px * b0 + (px + ux * w) * b1 + (x - tx * w) * b2 + x * b3, pz * b0 + (pz + uz * w) * b1 + (z - tz * w) * b2 + z * b3, 1.6, -1.6, -99); } } } pon(x, z, der, izq, cen); px = x; pz = z; ux = tx; uz = tz; hay = true; }
    }
    if (!lejos) { const D2 = Math.hypot(m.x - px, m.z - pz); if (D2 > 3 && D2 < 40) for (let u = 1, N = Math.ceil(D2 / 2.5); u <= N; u++) pon(px + ((m.x - px) * u) / N, pz + ((m.z - pz) * u) / N, 1.5, -1.5, -99); }
    if (X.length < 2) { this.#recta(q, Math.max(1, Math.hypot(q.x - v.x, q.z - v.z))); this.tc = .8; return; } this.#fijar(X, Z, R, I, C, !lejos); this.tc = lejos ? 5 : 1.5;
  }

  /** Convierte los puntos en un camino parejo, suavizado y con velocidad máxima por curva. */
  #fijar(X, Z, R, I, C, fin) {
    const s = [0]; for (let i = 1; i < X.length; i++) s.push(s[i - 1] + Math.hypot(X[i] - X[i - 1], Z[i] - Z[i - 1])); const L = s[s.length - 1], n = Math.max(2, Math.ceil(L / PASO) + 1), x = new Float32Array(n), z = new Float32Array(n), r = new Float32Array(n), iz = new Float32Array(n), ce = new Float32Array(n), vc = new Float32Array(n).fill(99), tx = new Float32Array(n), tz = new Float32Array(n);
    for (let i = 0, k = 1; i < n; i++) { const q = Math.min(L, i * PASO); while (k < s.length - 1 && s[k] < q) k++; const u = lim((q - s[k - 1]) / (s[k] - s[k - 1] || 1), 0, 1); x[i] = X[k - 1] + (X[k] - X[k - 1]) * u; z[i] = Z[k - 1] + (Z[k] - Z[k - 1]) * u; const c = u < .5 ? k - 1 : k; r[i] = R[c]; iz[i] = I[c]; ce[i] = C[c]; }
    for (let q = 0; q < 2; q++) { let ax = x[0], az = z[0]; for (let i = 1; i < n - 1; i++) { const bx = x[i], bz = z[i]; x[i] = (ax + 2 * bx + x[i + 1]) / 4; z[i] = (az + 2 * bz + z[i + 1]) / 4; ax = bx; az = bz; } }
    for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = x[b] - x[a], dz = z[b] - z[a], h = Math.hypot(dx, dz) || 1; tx[i] = dx / h; tz[i] = dz / h; }
    const ay = this.bravo ? 6.6 : 5.2; for (let i = 0; i < n; i++) { const a = Math.max(0, i - 2), b = Math.min(n - 1, i + 2), g = Math.abs(dif(Math.atan2(tx[b], tz[b]), Math.atan2(tx[a], tz[a]))), h = (b - a) * PASO; if (g > .04) vc[i] = Math.max(3.6, Math.sqrt((ay * h) / g)); }
    this.c = { n, x, z, tx, tz, r, iz, ce, vc, fin }; this.i = 0; this.#ubicar(true);
  }

  /** Índice del camino más cercano al auto y desvío lateral (derecha positiva). */
  #ubicar(todo) { const c = this.c, v = this.v, a = todo ? 0 : Math.max(0, this.i - 2), b = todo ? Math.min(c.n, 60) : Math.min(c.n, this.i + 14); let m = this.i, md = 1e18; for (let i = a; i < b; i++) { const d = (c.x[i] - v.x) ** 2 + (c.z[i] - v.z) ** 2; if (d < md) { md = d; m = i; } } this.i = m; this.lat = -(v.x - c.x[m]) * c.tz[m] + (v.z - c.z[m]) * c.tx[m]; this.des = Math.sqrt(md); }

  // ------------------------------------------------------------ esquivar
  #juntar(cx, cz, r) {
    const { v, j } = this, O = (this.o = []), y = v.y, tres = (o, mv) => { const s = Math.sin(o.giro), k = Math.cos(o.giro), q = o.t.w * .5, e = o.t.L / 2 - q, N = Math.max(1, Math.round((o.t.L - o.t.w) / o.t.w)); for (let i = 0; i <= N; i++) { const p = -e + (2 * e * i) / N; O.push(o.x + s * p, o.z + k * p, q, mv ? o.vx : 0, mv ? o.vz : 0); } };
    j.obst.cerca(cx, cz, r, (e) => { if (Math.abs(e.y - y) < 4 && !(this.bravo && e.rompe && e.r < .2)) O.push(e.x, e.z, e.r, 0, 0); }); j.flota.aparcados(cx, cz, r, (o) => { if (Math.abs(o.y - y) < 3) tres(o, false); }); const jg = j.jug.auto; j.flota.cercanos(cx, cz, r, (o) => { if (o === v || o === this.ignora || Math.abs(o.y - y) > 3 || (this.bravo && o === jg)) return; tres(o, true); });
  }
  #esquivar() {
    const { v, c, j } = this, i0 = this.i, vl = Math.max(0, v.vl), vis = lim(8 + vl * 1.7, 12, 46), K = Math.min(Math.ceil(vis / PASO), 18), Dt = Math.max(5, vl * .8), rv = v.t.w * .5 + .12, la = v.t.L * .5 - v.t.w * .5, s = Math.sin(v.giro), k = Math.cos(v.giro); this.#juntar(v.x + s * vis * .5, v.z + k * vis * .5, vis * .5 + 5); const O = this.o, n = O.length, hoy = [];
    for (let q = 0; q < n; q += 5) { const dx = O[q] - v.x, dz = O[q + 1] - v.z, a = dx * s + dz * k, b = Math.abs(dx * k - dz * s); if (a < la && !(b > rv + O[q + 2] && Math.hypot(O[q + 3], O[q + 4]) > 1)) continue; hoy.push(q); }
    const lat = lim(this.lat, -7, 7), der = c.r[Math.min(c.n - 1, i0 + 3)], izq = c.iz[Math.min(c.n - 1, i0 + 3)], cen = c.ce[Math.min(c.n - 1, i0 + 3)]; let mejor = 1e9, mo = 0, mf = vis, mv = 99; const T = [0, this.off]; for (let o = Math.min(izq, 0) - 1.2; o <= Math.max(der, 0) + 1.25; o += .85) T.push(o);
    for (const o of T) {
      let f = vis, vo = 99; for (let q = 1; q <= K; q++) {
        const i = Math.min(c.n - 1, i0 + q), d = q * PASO, u = Math.min(1, d / Dt), w = u * u * (3 - 2 * u), e = lat + (o - lat) * w, x = c.x[i] - c.tz[i] * e, z = c.z[i] + c.tx[i] * e, t = d / Math.max(4, vl); let ch = false;
        for (const p of hoy) { const mx = O[p] + O[p + 3] * t, mz = O[p + 1] + O[p + 4] * t, R = rv + O[p + 2]; for (let g = 0; g < 2; g++) { const ax = x + c.tx[i] * la * g - mx, az = z + c.tz[i] * la * g - mz; if (ax * ax + az * az < R * R) { ch = true; vo = Math.max(0, O[p + 3] * c.tx[i] + O[p + 4] * c.tz[i]); break; } } if (ch) break; }
        if (!ch && (this.recto || e > c.r[i] + .3 || e < c.iz[i] - .3)) { PT.x = x; PT.z = z; if (j.ciudad.chocar(PT, rv - .1, v.y + .3, 1.1, SAL)) { ch = true; vo = 0; } } if (ch) { f = d - PASO * .5; break; }
      }
      const fuera = Math.max(0, o - Math.max(der, 0), Math.min(izq, 0) - o), costo = (f < vis ? 9 + (1 - f / vis) * 34 - Math.min(vo, vl) * .5 : 0) + Math.abs(o) * .55 + Math.abs(o - this.off) * .8 + (o < cen - .4 ? 2.2 : 0) + fuera * 5; if (costo < mejor) { mejor = costo; mo = o; mf = f; mv = vo; }
    }
    this.metaOff = mo; this.libre = mf; this.vOb = mf < vis ? Math.sqrt(Math.max(0, Math.min(mv, 40) ** 2 + 2 * 6 * Math.max(0, mf - la - 1.6))) : 99;
  }
  /** ¿Choca el auto si avanza (o retrocede) d metros? */
  #tapado(d) { const { v, j } = this, s = Math.sin(v.giro), k = Math.cos(v.giro), q = (v.t.L / 2 - v.t.w * .5) * Math.sign(d) + d, x = v.x + s * q, z = v.z + k * q, r = v.t.w * .5; PT.x = x; PT.z = z; if (j.ciudad.chocar(PT, r, v.y + .3, 1.1, SAL)) return true; this.#juntar(x, z, 6); const O = this.o; for (let p = 0; p < O.length; p += 5) if ((O[p] - x) ** 2 + (O[p + 1] - z) ** 2 < (r + O[p + 2]) ** 2) return true; return false; }

  /** Lo deja en la pista, más adelante, cuando nadie lo ve. */
  #reubicar() { const { v, j, c } = this, u = j.jug; if (v.chofer === u || !c) return; const D = Math.hypot(v.x - u.x, v.z - u.z), mira = (v.x - u.x) * j.mira.x + (v.z - u.z) * j.mira.z > D * .3; if ((mira && D < 95) || D < 28) return; for (let i = this.i + 3; i < Math.min(c.n, this.i + 24); i++) { let l = true; this.#juntar(c.x[i], c.z[i], 7); const O = this.o; for (let p = 0; p < O.length; p += 5) if ((O[p] - c.x[i]) ** 2 + (O[p + 1] - c.z[i]) ** 2 < (v.t.L * .5 + O[p + 2]) ** 2) { l = false; break; } if (!l) continue; v.x = c.x[i]; v.z = c.z[i]; v.y = j.piso ? j.piso(v.x, v.z) + .05 : v.y; v.giro = Math.atan2(c.tx[i], c.tz[i]); v.vx = v.vz = v.wy = 0; this.mal = 0; this.i = i; return; } }

  actualizar(dt) {
    const { v, j } = this; if (v.fuera || v.dano >= 1) { this.muerto = true; return; }
    const m = this.meta(), D = Math.hypot(m.x - v.x, m.z - v.z), c = v.ctrl; c.mano = 0; this.dist = D;
    // Llegó, o la calle no se acerca más al lugar
    const pie = this.pie; if (D < this.llegada || (pie && pie.d > 36 && !this.recto && Math.hypot(pie.x - v.x, pie.z - v.z) < this.llegada + 3)) { c.ac = 0; c.fr = v.vl > .5 ? 1 : 0; c.dir = 0; c.mano = Math.abs(v.vl) < 1 ? 1 : 0; this.tc = 0; if (Math.abs(v.vl) < 1.5 && !this.llego) { this.llego = true; this.alLlegar?.(); } return; } this.llego = false;
    this.tc -= dt; if (this.c) this.#ubicar(); if (!this.c || this.tc <= 0 || this.des > 13 || (!this.c.fin && this.c.n - this.i < 50 && this.tc < 3.5)) this.#trazar(m, D); const q = this.c; this.te -= dt;
    const vl = Math.max(0, v.vl), i1 = Math.min(q.n - 1, this.i + Math.max(1, Math.round(lim(3.6 + vl * .42, 4, 17) / PASO))); this.off += lim((this.metaOff ?? 0) - this.off, -dt * (1.4 + vl * .24), dt * (1.4 + vl * .24));
    let ox = q.x[i1] - q.tz[i1] * this.off, oz = q.z[i1] + q.tx[i1] * this.off; if (i1 === q.n - 1 && q.fin && !this.recto) { ox = m.x; oz = m.z; } const an = dif(Math.atan2(ox - v.x, oz - v.z), v.giro), ld = Math.max(2.5, Math.hypot(ox - v.x, oz - v.z)); if (this.te <= 0) { this.te = .09 + Math.random() * .03; if (Math.abs(an) < 1.05) this.#esquivar(); else { this.vOb = 99; this.libre = 99; this.metaOff = 0; } }
    // Velocidad: la de crucero, la de las curvas que vienen y la de lo que haya adelante
    let vo = this.vel; const fr = 5; for (let i = this.i, N = Math.min(q.n, this.i + 32); i < N; i++) if (q.vc[i] < 99) vo = Math.min(vo, Math.sqrt(q.vc[i] ** 2 + 2 * fr * Math.max(0, (i - this.i) * PASO - 2))); if (q.fin && !this.bravo) vo = Math.min(vo, 3 + Math.sqrt(2 * 3 * Math.max(0, D - this.llegada))); vo = Math.min(vo, this.vOb, Math.abs(an) > .5 ? Math.max(3.6, 15 - Math.abs(an) * 11) : 99);
    // Marcha atrás para salir de un atasco o dar la vuelta
    if (this.atras > 0) { this.atras -= dt; c.ac = 0; c.fr = 1; c.dir = -Math.sign(this.gira || an || 1); this.tv = (this.tv || 0) - dt; if (this.tv < 0) { this.tv = .15; if ((Math.abs(an) < .4 && this.atras < this.at0 - .8) || (v.vl < -.4 && this.#tapado(-.9))) this.atras = 0; } if (this.atras <= 0) { this.tr = 0; this.off = this.metaOff = 0; } return; }
    const tope = Math.min(.62, Math.atan((v.t.wb * G * 1.2) / Math.max(1, vl * vl))); c.dir = lim(Math.atan((2 * v.t.wb * Math.sin(lim(an, -1.45, 1.45))) / ld) / tope, -1, 1); const e = vo - v.vl; c.ac = lim(e * .55, 0, 1); c.fr = e < -.8 && v.vl > .8 ? lim(-e * .24, 0, 1) : 0; if (this.bravo && Math.abs(an) > 1 && v.vl > 10) c.mano = 1;
    this.tr = Math.abs(v.vl) < .8 ? this.tr + dt : 0; this.ronda = Math.abs(an) > .8 ? (this.ronda || 0) + Math.abs(v.wy || 0) * dt : 0; const giro = Math.abs(an) > .9 && Math.abs(v.vl) < 3; if (this.tr > 1.1 || this.ronda > 4.4 || (giro && this.tr > .25 && this.#tapado(1))) {
      if (this.vOb < 1 && this.tr < 2.6 && !giro) return; this.tr = this.ronda = 0; this.trabado++; const d = Math.hypot(v.x - (this.mx ?? 1e9), v.z - (this.mz ?? 1e9)); this.mal = d < 9 ? this.mal + 1 : 0; if (d >= 9) { this.mx = v.x; this.mz = v.z; } if (this.mal > 3) this.#reubicar(); this.gira = this.mal % 3 === 2 ? -an : an || this.lat; this.atras = this.at0 = 1.1 + Math.min(1.2, this.mal * .3) + Math.random() * .4; this.tc = 0;
    }
  }
}
void B;
