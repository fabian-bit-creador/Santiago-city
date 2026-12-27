// Obrero (Web Worker): arma cada celda de 512 m a partir de los mapas.
// Nivel 0 = cerca del jugador (todo el detalle). Nivel 1 = a la distancia (volúmenes y suelo).
import { abrir, leerPaquete, altura, azar, altoEdificio, CELDA, PAQ, X0, Z0, TIPO, VIA, F } from './formato.js';
import { NIVEL, ARBOLES, colorPared, colorTecho } from './paleta.js';
import { aerodromo, hayAerodromo, tipoAero } from './aerodromos.js';

let meta, rel, conf, base;
const cache = new Map();
const M = CELDA; // la grilla de ocupación tiene 1 m por casilla
// Qué hay en cada metro cuadrado (también lo usa el juego para saber dónde pisa cada uno)
export const S = { LIBRE: 0, EDIFICIO: 1, CALLE: 2, VEREDA: 3, RIO: 4, PASTO: 5, PLAZA: 6, CANCHA: 7, CANAL: 8, CERRO: 9, CULTIVO: 10, AGUA: 11, ESTACION: 12, PEATONAL: 13, SENDERO: 14 };

/** Malla que crece sola. */
class Malla {
  constructor(campos, n = 2048) { this.c = campos; this.n = 0; this.k = 0; this.P = new Float32Array(n * 3); this.I = new Uint32Array(n * 2); if (campos.A) this.A = new Float32Array(n * 4); if (campos.N) this.N = new Int8Array(n * 4); if (campos.T) this.T = new Uint8Array(n * 4); if (campos.C) this.C = new Uint8Array(n * 4); }
  crecer(k) { const b = this[k], a = new b.constructor(b.length * 2); a.set(b); this[k] = a; }
  v(x, y, z) {
    const i = this.n++; if (i * 3 + 3 > this.P.length) for (const k of ['P', 'A', 'N', 'T', 'C']) if (this[k]) this.crecer(k);
    const o = i * 3; this.P[o] = x; this.P[o + 1] = y; this.P[o + 2] = z; return i;
  }
  a(a, b, c, d) { const o = (this.n - 1) * 4; this.A[o] = a; this.A[o + 1] = b; this.A[o + 2] = c; this.A[o + 3] = d; return this; }
  nn(x, y, z) { const o = (this.n - 1) * 4; this.N[o] = x * 127; this.N[o + 1] = y * 127; this.N[o + 2] = z * 127; return this; }
  t(a, b, c, d) { const o = (this.n - 1) * 4; this.T[o] = a; this.T[o + 1] = b; this.T[o + 2] = c; this.T[o + 3] = d; return this; }
  col(a, b, c, d) { const o = (this.n - 1) * 4; this.C[o] = a; this.C[o + 1] = b; this.C[o + 2] = c; this.C[o + 3] = d; return this; }
  tri(a, b, c) { if (this.k + 3 > this.I.length) this.crecer('I'); this.I[this.k++] = a; this.I[this.k++] = b; this.I[this.k++] = c; }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
  fin(salida) {
    if (!this.k) return null;
    const r = { P: this.P.slice(0, this.n * 3), I: this.n < 65536 ? new Uint16Array(this.I.subarray(0, this.k)) : this.I.slice(0, this.k) };
    for (const k of ['A', 'N', 'T', 'C']) if (this[k]) r[k] = this[k].slice(0, this.n * 4);
    for (const k in r) salida.push(r[k].buffer);
    return r;
  }
}

async function paquete(px, pz) {
  const k = px + ',' + pz; let p = cache.get(k);
  if (p) { cache.delete(k); cache.set(k, p); return p; }
  p = (meta.paquetes.some((q) => q[0] === px && q[1] === pz) ? abrir(`${base}p_${px}_${pz}.json`).then(leerPaquete) : Promise.resolve({ nombres: [''], celdas: [] }));
  cache.set(k, p); p.catch(() => cache.delete(k));
  if (cache.size > conf.paquetes) cache.delete(cache.keys().next().value);
  return p;
}

const comunaEn = (x, z) => { const c = meta.comunas, i = Math.floor((x - X0) / c.paso), j = Math.floor((z - Z0) / c.paso); return i < 0 || j < 0 || i >= c.w || j >= c.h ? 0 : rel.comuna[j * c.w + i]; };
const nivelEn = (x, z) => NIVEL[meta.comunas.nombres[comunaEn(x, z) - 1]] ?? 0;
const arbolEn = (x, z) => ARBOLES[meta.comunas.nombres[comunaEn(x, z) - 1]] ?? .28;

/** Triangula un anillo simple (corte de orejas). */
function triangular(p) {
  const n = p.length / 2, idx = []; let s = 0;
  for (let i = 0, j = n - 1; i < n; j = i++) s += p[j * 2] * p[i * 2 + 1] - p[i * 2] * p[j * 2 + 1];
  const v = Array.from({ length: n }, (_, i) => (s > 0 ? i : n - 1 - i)); let guarda = 2 * n;
  for (let i = 0; v.length > 2 && guarda-- > 0;) {
    const m = v.length, a = v[(i + m - 1) % m], b = v[i % m], c = v[(i + 1) % m];
    const ax = p[a * 2], ay = p[a * 2 + 1], bx = p[b * 2], by = p[b * 2 + 1], cx = p[c * 2], cy = p[c * 2 + 1];
    let ok = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax) > 1e-6;
    for (let k = 0; ok && k < m; k++) {
      const q = v[k]; if (q === a || q === b || q === c) continue; const x = p[q * 2], y = p[q * 2 + 1];
      if ((bx - ax) * (y - ay) - (by - ay) * (x - ax) >= 0 && (cx - bx) * (y - by) - (cy - by) * (x - bx) >= 0 && (ax - cx) * (y - cy) - (ay - cy) * (x - cx) >= 0) ok = false;
    }
    if (ok) { idx.push(a, b, c); v.splice(i % m, 1); guarda = 2 * v.length; } else i++;
  }
  return idx;
}

/** Rellena un polígono (varios anillos, regla par-impar) en la grilla de ocupación. */
function rellenar(occ, anillos, val, tapa) {
  let z0 = 1e9, z1 = -1e9; for (const r of anillos) for (let i = 1; i < r.length; i += 2) { z0 = Math.min(z0, r[i]); z1 = Math.max(z1, r[i]); }
  for (let z = Math.max(0, Math.ceil(z0 - .5)); z < Math.min(M, z1); z++) {
    const c = z + .5, xs = [];
    for (const r of anillos) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const a = r[j + 1], b = r[i + 1]; if (a <= c !== b <= c) xs.push(r[j] + ((c - a) / (b - a)) * (r[i] - r[j])); }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.max(0, Math.ceil(xs[k] - .5)), e = Math.min(M, xs[k + 1] - .5 + 1e-6); x < e; x++) { const o = z * M + x; if (!tapa || tapa(occ[o])) occ[o] = val; }
  }
}

/** Marca una banda alrededor de un segmento. */
function banda(occ, x1, z1, x2, z2, r, val, tapa) {
  const dx = x2 - x1, dz = z2 - z1, l2 = dx * dx + dz * dz || 1, r2 = r * r;
  for (let z = Math.max(0, Math.floor(Math.min(z1, z2) - r)), ze = Math.min(M - 1, Math.max(z1, z2) + r); z <= ze; z++)
    for (let x = Math.max(0, Math.floor(Math.min(x1, x2) - r)), xe = Math.min(M - 1, Math.max(x1, x2) + r); x <= xe; x++) {
      const px = x + .5 - x1, pz = z + .5 - z1, t = Math.max(0, Math.min(1, (px * dx + pz * dz) / l2)), ex = px - t * dx, ez = pz - t * dz, o = z * M + x;
      if (ex * ex + ez * ez <= r2 && (!tapa || tapa(occ[o]))) occ[o] = val;
    }
}

/** Calles de esta celda y de las vecinas del mismo paquete, en coordenadas locales (metros). */
function leerVias(p, cx, cz) {
  const out = [], lx = ((cx % PAQ) + PAQ) % PAQ, lz = ((cz % PAQ) + PAQ) % PAQ;
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const i = lx + dx, j = lz + dz; if (i < 0 || j < 0 || i >= PAQ || j >= PAQ) continue;
    const c = p.celdas[j * PAQ + i]; if (!c) continue;
    let o = 0, oe = 0;
    for (let k = 0; k < c.nR; k++) {
      const n = c.rk[k], P = new Float32Array(n * 2); let cerca = !dx && !dz;
      for (let q = 0; q < n; q++) { const x = (c.rp[(o + q) * 2] / 65535 + dx) * CELDA, z = (c.rp[(o + q) * 2 + 1] / 65535 + dz) * CELDA; P[q * 2] = x; P[q * 2 + 1] = z; if (x > -45 && z > -45 && x < CELDA + 45 && z < CELDA + 45) cerca = true; }
      let E = null; if (c.rf[k] & F.ALTO) { E = new Float32Array(n); for (let q = 0; q < n; q++) E[q] = c.re[oe + q] / 10; oe += n; }
      o += n;
      if (cerca) out.push({ c: c.rc[k], f: c.rf[k], w: c.rw[k] / 5, nom: p.nombres[c.rn[k]], P, E, n, prop: !dx && !dz });
    }
  }
  return out;
}

const anchoVereda = (c, nv) => (c < 2 || c > 6 ? 0 : [0, 0, 3.6, 3.2, 2.7, 2.2, 1.1][c] + (nv === 3 && c < 6 ? .7 : 0));

/** Remuestrea una calle cada pocos metros para que siga el terreno. Devuelve [x,z,s,e,nx,nz]. */
function remuestrear(v, paso) {
  const r = [], P = v.P; let s = 0;
  for (let i = 0; i < v.n; i++) {
    const x = P[i * 2], z = P[i * 2 + 1]; if (i) { const ax = P[i * 2 - 2], az = P[i * 2 - 1], L = Math.hypot(x - ax, z - az); if (L < .05) continue; const m = Math.ceil(L / paso); for (let k = 1; k < m; k++) r.push({ x: ax + ((x - ax) * k) / m, z: az + ((z - az) * k) / m, s: s + (L * k) / m, e: v.E ? v.E[i - 1] + ((v.E[i] - v.E[i - 1]) * k) / m : 0 }); s += L; }
    r.push({ x, z, s, e: v.E ? v.E[i] : 0 });
  }
  for (let i = 0; i < r.length; i++) {
    const a = r[Math.max(0, i - 1)], b = r[i], c = r[Math.min(r.length - 1, i + 1)]; let ux = b.x - a.x, uz = b.z - a.z, vx = c.x - b.x, vz = c.z - b.z; const lu = Math.hypot(ux, uz) || 1, lv = Math.hypot(vx, vz) || 1;
    ux /= lu; uz /= lu; vx /= lv; vz /= lv; if (i === 0) { ux = vx; uz = vz; } if (i === r.length - 1) { vx = ux; vz = uz; }
    let mx = ux + vx, mz = uz + vz; const m = Math.hypot(mx, mz) || 1; mx /= m; mz /= m; const k = 1 / Math.max(.55, mx * ux + mz * uz);
    b.nx = -mz * k; b.nz = mx * k; // hacia la derecha del avance
  }
  r.L = s; return r;
}

function edificios(c, cx, cz, vias, nivel, occ) {
  const ox = X0 + cx * CELDA, oz = Z0 + cz * CELDA, nr = c.nr, N = c.N;
  // Índice de segmentos de calle para saber hacia dónde mira cada fachada
  const G = 38, seg = [], gr = Array.from({ length: G * G }, () => []);
  if (nivel === 0) for (const v of vias) {
    if (v.c < 1 || v.c > 8 || v.E) continue;
    for (let i = 1; i < v.n; i++) {
      const s = [v.P[i * 2 - 2], v.P[i * 2 - 1], v.P[i * 2], v.P[i * 2 + 1], v.w / 2], k = seg.push(s) - 1, g = (q) => Math.max(0, Math.min(G - 1, Math.floor((q + 48) / 16)));
      for (let b = g(Math.min(s[1], s[3]) - 12); b <= g(Math.max(s[1], s[3]) + 12); b++) for (let a = g(Math.min(s[0], s[2]) - 12); a <= g(Math.max(s[0], s[2]) + 12); a++) gr[b * G + a].push(k);
    }
  }
  const dist = (x, z) => {
    const a = Math.floor((x + 48) / 16), b = Math.floor((z + 48) / 16); if (a < 0 || b < 0 || a >= G || b >= G) return 99; let m = 99;
    for (const k of gr[b * G + a]) { const s = seg[k], dx = s[2] - s[0], dz = s[3] - s[1], t = Math.max(0, Math.min(1, ((x - s[0]) * dx + (z - s[1]) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(x - s[0] - t * dx, z - s[1] - t * dz) - s[4]; if (d < m) m = d; }
    return m;
  };
  const aer = hayAerodromo(ox, oz, CELDA), P = [], D = [], T = [], C = [], cp = new Float32Array(N * 3), cajas = [];
  const add = (x, y, z, h, w, d, ca, sa, t, s, m, r, cw, ct, nv) => { P.push(x, y, z, h); D.push(w, d, ca, sa); T.push(t, s, m, r); C.push(cw, ct, nv, 0); };
  for (let i = 0; i < N; i++) {
    const x = (c.x[i] / 65535) * CELDA, z = (c.z[i] / 65535) * CELDA, h = altoEdificio(c.h[i]), t0 = c.ts[i] & 15, t = aer && i < nr ? tipoAero(ox + x, oz + z, t0, h, (c.w[i] * c.d[i]) / 16) : t0, s = c.ts[i] >> 4;
    const sem = Math.floor(azar(ox + x * 4, oz + z * 4, 7) * 256), nv = t === t0 ? nivelEn(ox + x, oz + z) : 3, y = altura(rel, ox + x, oz + z);
    cp[i * 3] = x; cp[i * 3 + 1] = y; cp[i * 3 + 2] = z;
    if (i >= nr) continue;
    let w = c.w[i] / 4, d = c.d[i] / 4, a = (c.a[i] / 256) * Math.PI; if (d > w) { [w, d] = [d, w]; a += Math.PI / 2; }
    const ca = Math.cos(a), sa = Math.sin(a), r1 = azar(sem, i, 1), r2 = azar(sem, i, 2);
    // Lados: 0 +z, 1 +x, 2 -z, 3 -x (en el eje del edificio)
    let masc = 0;
    if (nivel === 0) {
      const ds = [[0, d / 2 + .3], [w / 2 + .3, 0], [0, -d / 2 - .3], [-w / 2 - .3, 0]].map(([u, v]) => dist(x + u * ca - v * sa, z + u * sa + v * ca)), m = Math.min(...ds);
      ds.forEach((q, k) => { if (q < 24 && (q === m || q < 4.5)) masc |= 1 << k; });
    } else masc = 5;
    let techo = 0;
    if (t < 2) techo = r1 < .62 ? 1 : r1 < (nv === 2 ? .95 : .76) ? 2 : r1 < .9 ? 3 : 0;
    else if (t === TIPO.BLOCK) techo = nv === 2 || nv === 3 ? (r1 < .3 ? 2 : 0) : r1 < .45 ? 1 : r1 < .75 ? 2 : 0;
    else if (t === TIPO.GALPON) techo = 1; else if (t === TIPO.COMERCIO) techo = h < 7 && r1 < .5 ? (r1 < .3 ? 1 : 3) : 0;
    else if (t === TIPO.PUBLICO) techo = r1 < .5 ? 2 : 0; else if (t === TIPO.IGLESIA) techo = 4;
    if (w > 45 && t !== TIPO.GALPON) techo = 0;
    add(x, y, z, h, w, d, ca, sa, t, s, masc | (techo << 4), sem, colorPared(t, nv, r1 * .999), colorTecho(t, nv, r2), nv);
    if (!techo && h > 17 && w > 9 && d > 8) { const u = (r2 - .5) * w * .3; add(x + u * ca, y + h, z + u * sa, 2.6 + r1 * 2, Math.min(9, w * .4), Math.min(7, d * .5), ca, sa, 13, 0, 0, sem, colorPared(t === 4 ? 3 : t, nv, r1), colorTecho(t, nv, r2), nv); }
    if (occ) { const u = w / 2, v = d / 2; rellenar(occ, [[x + -u * ca + v * sa, z - u * sa - v * ca, x + u * ca + v * sa, z + u * sa - v * ca, x + u * ca - v * sa, z + u * sa + v * ca, x - u * ca - v * sa, z - u * sa + v * ca]], S.EDIFICIO); }
  }
  // Edificios con planta irregular: malla propia
  const m = new Malla({ A: 1, N: 1, T: 1, C: 1 }, 4096), anillos = []; let o = 0;
  for (let i = nr; i < N; i++) {
    const n = c.n[i - nr], x = cp[i * 3], y = cp[i * 3 + 1], z = cp[i * 3 + 2], h = altoEdificio(c.h[i]), t0 = c.ts[i] & 15, s = c.ts[i] >> 4, R = new Float32Array(n * 2);
    let ar = 0; for (let k = 0; k < n; k++) { R[k * 2] = x + c.v[(o + k) * 2] / 20; R[k * 2 + 1] = z + c.v[(o + k) * 2 + 1] / 20; }
    o += n; for (let k = 0, j = n - 1; k < n; j = k++) ar += R[j * 2] * R[k * 2 + 1] - R[k * 2] * R[j * 2 + 1];
    const t = aer ? tipoAero(ox + x, oz + z, t0, h, Math.abs(ar) / 2) : t0;
    anillos.push(R); if (occ) rellenar(occ, [R], S.EDIFICIO);
    const sem = Math.floor(azar(ox + x * 4, oz + z * 4, 7) * 256), nv = t === t0 ? nivelEn(ox + x, oz + z) : 3, r1 = azar(sem, i, 1), r2 = azar(sem, i, 2), cw = colorPared(t, nv, r1), ct = colorTecho(t, nv, r2), sg = ar > 0 ? 1 : -1;
    for (let k = 0; k < n; k++) {
      const a = sg > 0 ? k : n - 1 - k, b = sg > 0 ? (k + 1) % n : (2 * n - 2 - k) % n, ax = R[a * 2], az = R[a * 2 + 1], bx = R[b * 2], bz = R[b * 2 + 1], L = Math.hypot(bx - ax, bz - az); if (L < .1) continue;
      const nx = (bz - az) / L, nz = -(bx - ax) / L, fr = nivel ? 1 : dist((ax + bx) / 2 + nx * .3, (az + bz) / 2 + nz * .3) < 12 ? 1 : 0;
      const f = (px, py, pz, u, v) => m.v(px, py, pz) + 0 * m.a(u, v, L, h).nn(nx, 0, nz).t(t, s, fr, sem).col(cw, ct, nv, 0).n;
      // Visto de afuera, la pared va de b (izquierda) hacia a (derecha)
      const q0 = f(bx, y - 2, bz, 0, -2), q1 = f(ax, y - 2, az, L, -2), q2 = f(ax, y + h, az, L, h), q3 = f(bx, y + h, bz, 0, h); m.quad(q0, q1, q2, q3);
    }
    const i0 = m.n; for (let k = 0; k < n; k++) { m.v(R[k * 2], y + h, R[k * 2 + 1]); m.a(R[k * 2] - x, R[k * 2 + 1] - z, 0, h).nn(0, 1, 0).t(t, s, 128, sem).col(cw, ct, nv, 0); }
    const tr = triangular(R); for (let k = 0; k < tr.length; k += 3) m.tri(i0 + tr[k], i0 + tr[k + 2], i0 + tr[k + 1]);
    if (h > 17 && Math.abs(ar) > 300 && t !== 7) add(x, y + h, z, 2.8 + r1 * 2, 6, 5, 1, 0, 13, 0, 0, sem, cw, ct, nv);
  }
  return { P: new Float32Array(P), D: new Float32Array(D), T: new Uint8Array(T), C: new Uint8Array(C), n: P.length / 4, m, anillos, cp };
}

/** Pinta el suelo: usos, senderos y calles. Magenta = zanja (río o canal). Azul puro = agua. */
function pintar(c, vias, nivel, cx, cz, lado) {
  const cv = new OffscreenCanvas(lado, lado), g = cv.getContext('2d'), k = lado / CELDA; g.scale(k, k); g.lineJoin = g.lineCap = 'round';
  const COL = { 1: '#6d8443', 2: '#5c8a3c', 3: '#b59c75', 4: '#74868c', 5: '#b4623f', 6: 'rgba(120,125,70,.25)', 7: '#b3aa9b', 8: '#77777a', 9: '#aaa498', 10: '#8b9368', 11: 'rgba(132,122,78,.18)', 12: '#6c9c48', 13: 'rgba(150,146,136,.55)', 14: '#c6b48c', 15: '#63666a', 16: '#0000ff', 17: '#39b4d0', 18: '#ff00ff', 19: '#ff00ff', 20: '#c2a468', 21: '#ad4c38', 22: '#a38d6b' };
  const polis = []; let oa = 0, op = 0;
  for (let i = 0; i < c.nG; i++) { const an = []; for (let q = 0; q < c.gr[i]; q++) { const n = c.gk[oa++], R = new Float32Array(n * 2); for (let j = 0; j < n * 2; j++) R[j] = c.gp[op * 2 + j] / 32 + CELDA / 2; op += n; an.push(R); } polis.push({ t: c.gt[i], an }); }
  const camino = (an) => { g.beginPath(); for (const R of an) { g.moveTo(R[0], R[1]); for (let j = 2; j < R.length; j += 2) g.lineTo(R[j], R[j + 1]); g.closePath(); } };
  const zanjas = polis.filter((p) => p.t === 18 || p.t === 19);
  for (const p of polis) {
    if (p.t === 18 || p.t === 19) continue; g.fillStyle = COL[p.t] || '#999'; camino(p.an); g.fill('evenodd');
    if (nivel === 0 && p.t >= 2 && p.t <= 5) lineasCancha(g, p);
    else if (nivel === 0 && p.t === 8) { g.save(); camino(p.an); g.clip('evenodd'); const b = cajaOrientada(p.an[0]); g.translate(b.x, b.z); g.rotate(b.a); g.strokeStyle = 'rgba(235,235,230,.75)'; g.lineWidth = .14; g.beginPath(); for (let v = -b.d / 2 + 1; v < b.d / 2; v += 16) for (let u = -b.w / 2; u < b.w / 2; u += 2.6) { g.moveTo(u, v); g.lineTo(u, v + 4.8); g.moveTo(u, v + 10.4); g.lineTo(u, v + 15.2); } g.stroke(); g.restore(); }
    else if (nivel === 0 && p.t === 7) { g.save(); camino(p.an); g.clip('evenodd'); g.strokeStyle = 'rgba(90,80,70,.22)'; g.lineWidth = .1; g.beginPath(); for (let q = 0; q < CELDA; q += 2) { g.moveTo(q, 0); g.lineTo(q, CELDA); g.moveTo(0, q); g.lineTo(CELDA, q); } g.stroke(); g.restore(); }
  }
  const linea = (v) => { g.beginPath(); g.moveTo(v.P[0], v.P[1]); for (let i = 1; i < v.n; i++) g.lineTo(v.P[i * 2], v.P[i * 2 + 1]); g.stroke(); };
  const orden = vias.filter((v) => !v.E && v.c !== 14).sort((a, b) => b.c - a.c);
  for (const v of orden) if (v.c >= 9 && v.c <= 12) { g.strokeStyle = v.c === 10 ? '#8f6257' : v.c === 11 ? '#a8936c' : '#b5aea1'; g.lineWidth = Math.max(1.4, v.w); linea(v); }
  for (const p of zanjas) { g.fillStyle = COL[p.t]; camino(p.an); g.fill('evenodd'); }
  for (const v of orden) if (v.c >= 2 && v.c <= 6) { g.strokeStyle = '#a29d94'; g.lineWidth = v.w + 2 * anchoVereda(v.c, 0); linea(v); }
  for (const v of orden) if (v.c <= 8 || v.c === 13) { g.strokeStyle = v.c === 8 ? '#aea393' : v.c === 13 ? '#7b7067' : v.c >= 5 ? '#85837f' : '#66676a'; g.lineWidth = v.w; linea(v); }
  return { tex: cv.transferToImageBitmap(), polis, zanjas };
}

/** Caja orientada de un anillo (por el lado más largo). */
function cajaOrientada(R) {
  let L = 0, a = 0; for (let i = 0, j = R.length - 2; i < R.length; j = i, i += 2) { const dx = R[i] - R[j], dz = R[i + 1] - R[j + 1], l = Math.hypot(dx, dz); if (l > L) { L = l; a = Math.atan2(dz, dx); } }
  const c = Math.cos(a), s = Math.sin(a); let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
  for (let i = 0; i < R.length; i += 2) { const u = R[i] * c + R[i + 1] * s, v = -R[i] * s + R[i + 1] * c; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  const u = (u0 + u1) / 2, v = (v0 + v1) / 2; return { x: u * c - v * s, z: u * s + v * c, w: u1 - u0, d: v1 - v0, a };
}

function lineasCancha(g, p) {
  const b = cajaOrientada(p.an[0]); g.save(); g.translate(b.x, b.z); g.rotate(b.a); g.strokeStyle = p.t === 3 ? 'rgba(245,240,225,.45)' : 'rgba(250,250,245,.9)'; g.lineWidth = p.t === 5 ? .12 : .16;
  if (p.t === 5) { const n = Math.max(1, Math.round(b.d / 17)); for (let i = 0; i < n; i++) { const y = -b.d / 2 + ((i + .5) * b.d) / n; g.fillStyle = '#a4552f'; for (const [w, h] of [[23.8, 11], [23.8, 8.2], [12.8, 8.2]]) g.strokeRect(-w / 2, y - h / 2, w, h); g.beginPath(); g.moveTo(-6.4, y); g.lineTo(6.4, y); g.moveTo(0, y - 6); g.lineTo(0, y + 6); g.stroke(); } g.restore(); return; }
  const w = b.w * .93, h = b.d * .92, r = Math.min(9.15, h * .16); g.strokeRect(-w / 2, -h / 2, w, h); g.beginPath(); g.moveTo(0, -h / 2); g.lineTo(0, h / 2); g.moveTo(r, 0); g.arc(0, 0, r, 0, 7); g.stroke();
  const aw = w * .155, ah = h * .56; g.strokeRect(-w / 2, -ah / 2, aw, ah); g.strokeRect(w / 2 - aw, -ah / 2, aw, ah); g.restore();
}

function construir(p, cx, cz, nivel) {
  const lx = ((cx % PAQ) + PAQ) % PAQ, lz = ((cz % PAQ) + PAQ) % PAQ, vacia = { N: 0, nr: 0, nR: 0, nG: 0, nT: 0, nO: 0, nW: 0, ts: [], h: [], x: [], z: [], v: [], gr: [], gt: [], n: [] };
  const c = p.celdas[lz * PAQ + lx] || vacia, ox = X0 + cx * CELDA, oz = Z0 + cz * CELDA, tr = [], out = { cx, cz, nivel };
  const alt = (x, z) => altura(rel, ox + x, oz + z), vias = leerVias(p, cx, cz), propias = vias.filter((v) => v.prop), cerca = nivel === 0;
  const occ = new Uint8Array(M * M);

  // --- Suelo
  const { tex, polis, zanjas } = pintar(c, vias, nivel, cx, cz, cerca ? conf.texCerca : conf.texLejos);
  out.tex = tex; tr.push(tex);
  const OC = { 1: S.PASTO, 2: S.CANCHA, 3: S.CANCHA, 4: S.CANCHA, 5: S.CANCHA, 6: S.CULTIVO, 7: S.PLAZA, 8: S.ESTACION, 9: S.PLAZA, 10: S.PASTO, 11: S.CERRO, 12: S.PASTO, 15: S.PLAZA, 16: S.AGUA, 17: S.AGUA, 18: S.RIO, 19: S.CANAL, 20: S.PLAZA, 21: S.CANCHA };
  for (const q of polis) if (OC[q.t] && !(q.t === 18 || q.t === 19)) rellenar(occ, q.an, OC[q.t]);
  for (const q of zanjas) rellenar(occ, q.an, OC[q.t]);
  const t = terreno(alt, cerca ? 16 : 8); out.ter = t; tr.push(t.P.buffer, t.N.buffer);

  // --- Edificios
  const ed = edificios(c, cx, cz, vias, nivel, occ);
  out.ed = { P: ed.P, D: ed.D, T: ed.T, C: ed.C, n: ed.n }; tr.push(ed.P.buffer, ed.D.buffer, ed.T.buffer, ed.C.buffer); out.pol = ed.m.fin(tr);

  // --- Calles: primero ocupan la grilla, después la malla
  const nvC = nivelEn(ox + 256, oz + 256), aLa = (q) => q !== S.EDIFICIO;
  for (const v of vias) { if (v.E || v.c > 8) continue; const sv = anchoVereda(v.c, nivelEn(ox + v.P[0], oz + v.P[1])); v.sv = v.f & F.ENLACE ? 0 : sv; if (v.sv) for (let i = 1; i < v.n; i++) banda(occ, v.P[i * 2 - 2], v.P[i * 2 - 1], v.P[i * 2], v.P[i * 2 + 1], v.w / 2 + sv, S.VEREDA, aLa); }
  for (const v of vias) if (!v.E && v.c >= 9 && v.c <= 12) for (let i = 1; i < v.n; i++) banda(occ, v.P[i * 2 - 2], v.P[i * 2 - 1], v.P[i * 2], v.P[i * 2 + 1], Math.max(.8, v.w / 2), S.SENDERO, (q) => q === S.PASTO || q === S.LIBRE || q === S.CERRO || q === S.RIO || q === S.CANAL);
  for (const v of vias) if (!v.E && (v.c <= 8 || v.c === 13)) for (let i = 1; i < v.n; i++) banda(occ, v.P[i * 2 - 2], v.P[i * 2 - 1], v.P[i * 2], v.P[i * 2 + 1], v.w / 2, v.c === 8 ? S.PEATONAL : S.CALLE, null);
  const en = (x, z) => (x < 0 || z < 0 || x >= M || z >= M ? 255 : occ[(z | 0) * M + (x | 0)]);
  const est = new Malla({ N: 1, C: 1 }, 2048);
  if (cerca) { const r = calles(propias, alt, nvC, ox, oz, c, est, occ); out.via = r.via.fin(tr); out.ver = r.ver.fin(tr); }
  estructuras(propias, alt, est, occ, cerca, polis, vias); out.est = est.fin(tr);

  // --- Árboles, postes, cercos y autos estacionados
  const det = detalles(c, vias, propias, alt, occ, en, ox, oz, cerca, polis);
  out.arb = det.arb; tr.push(det.arb.P.buffer, det.arb.T.buffer);
  if (cerca) {
    out.obj = det.obj; out.aut = det.aut; tr.push(det.obj.buffer, det.aut.buffer); out.cer = det.cer.fin(tr); out.cab = det.cab.fin(tr);
    out.occ = occ; tr.push(occ.buffer);
    out.col = colisiones(ed, c, det.seg); tr.push(...Object.values(out.col).map((a) => a.buffer));
    out.red = red(propias, alt); tr.push(out.red.P.buffer, out.red.R.buffer);
  }
  return [out, tr];
}

function terreno(alt, n) {
  const k = n + 1, P = new Float32Array((k * k + 4 * k) * 3), N = new Int8Array((k * k + 4 * k) * 4), d = CELDA / n; let o = 0;
  const pon = (i, j, baja) => { const x = i * d, z = j * d, h = alt(x, z), nx = (alt(x - 16, z) - alt(x + 16, z)) / 32, nz = (alt(x, z - 16) - alt(x, z + 16)) / 32, l = Math.hypot(nx, 1, nz); P[o * 3] = x; P[o * 3 + 1] = h - baja; P[o * 3 + 2] = z; N[o * 4] = (nx / l) * 127; N[o * 4 + 1] = 127 / l; N[o * 4 + 2] = (nz / l) * 127; o++; };
  for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) pon(i, j, 0);
  for (let i = 0; i < k; i++) pon(i, 0, 9); for (let i = 0; i < k; i++) pon(i, n, 9); for (let j = 0; j < k; j++) pon(0, j, 9); for (let j = 0; j < k; j++) pon(n, j, 9);
  return { P, N, n };
}

/** Cinta de asfalto y veredas de cada calle, con cruces y pasos de cebra. */
function calles(propias, alt, nv, ox, oz, c, est, occ) {
  const via = new Malla({ A: 1, T: 1 }, 8192), ver = new Malla({ A: 1, T: 1 }, 8192), nodos = new Map();
  for (const v of [...propias].sort((a, b) => b.c - a.c)) {
    if (v.c > 8 && v.c !== 13) continue;
    const R = remuestrear(v, v.E ? 6 : 14), hw = v.w / 2, L = R.L; if (R.length < 2) continue;
    let hs = 0; for (let i = 0; i < v.nom.length; i++) hs = (hs * 31 + v.nom.charCodeAt(i)) & 255; if (!v.nom) hs = Math.floor(azar(v.P[0] * 4 + ox, v.P[1] * 4 + oz) * 256);
    const carr = Math.max(1, Math.round(v.w / 3.4)), al = v.E ? .02 : v.c === 13 ? .06 : .045; let a0 = -1, b0 = -1;
    const nor = nivelEn(ox + v.P[0], oz + v.P[1]);
    for (const r of R) {
      const lx = r.x - r.nx * hw, lz = r.z - r.nz * hw, rx = r.x + r.nx * hw, rz = r.z + r.nz * hw, yc = v.E ? alt(r.x, r.z) + r.e : 0, yl = (v.E ? yc : alt(lx, lz)) + al, yr = (v.E ? yc : alt(rx, rz)) + al;
      const a = via.v(lx, yl, lz); via.a(r.s, -hw, hw, L).t(v.c, v.f & 255, carr, hs); const b = via.v(rx, yr, rz); via.a(r.s, hw, hw, L).t(v.c, v.f & 255, carr, hs);
      if (a0 >= 0) via.quad(a0, b0, b, a); a0 = a; b0 = b;
    }
    for (const [i, fl] of [[0, F.CRUCE_INI], [R.length - 1, F.CRUCE_FIN]]) if (v.f & fl && v.c < 8) { const r = R[i], k = Math.round(r.x * 5) + ',' + Math.round(r.z * 5), q = nodos.get(k); if (!q || q.hw < hw) nodos.set(k, { x: r.x, z: r.z, hw, c: Math.min(v.c, q?.c ?? 9), e: v.E ? r.e : 0, hs }); }
    if (v.sv > 0) for (const lado of [-1, 1]) {
      // Perfil: solera, borde interior, borde exterior, faldón
      const sec = [[hw, 0], [hw, .16], [hw + v.sv, .16], [hw + v.sv + .3, -.08]]; let prev = null;
      for (const r of R) {
        const fila = sec.map(([d, y], i) => { const x = r.x + r.nx * d * lado, z = r.z + r.nz * d * lado, k = ver.v(x, alt(x, z) + .035, z); ver.a(r.s, d - hw, y, L).t(v.c, nor, i, hs); return k; });
        if (prev) for (let i = 0; i < 3; i++) lado > 0 ? ver.quad(prev[i], prev[i + 1], fila[i + 1], fila[i]) : ver.quad(prev[i], fila[i], fila[i + 1], prev[i + 1]);
        prev = fila;
      }
    }
  }
  for (const q of nodos.values()) {
    const y = q.e ? alt(q.x, q.z) + q.e + .03 : 0, k0 = via.v(q.x, q.e ? y : alt(q.x, q.z) + .05, q.z), r = q.hw * 1.03; via.a(0, 0, 0, 0).t(20, q.c, 0, q.hs); let p = -1;
    for (let i = 0; i <= 14; i++) { const a = (i / 14) * 6.28319, x = q.x + Math.cos(a) * r, z = q.z + Math.sin(a) * r, k = via.v(x, q.e ? y : alt(x, z) + .05, z); via.a(0, 0, 0, 0).t(20, q.c, 0, q.hs); if (p >= 0) via.tri(k0, k, p); p = k; }
  }
  for (let i = 0; i < c.nO; i++) if (c.ok[i] === 3) {
    const x = (c.ox[i] / 65535) * CELDA, z = (c.oz[i] / 65535) * CELDA, a = (c.oy[i] / 256) * 6.28319, dx = Math.sin(a), dz = Math.cos(a), w = c.ov[i] / 20 + .1, k = [];
    for (const [u, q] of [[-1.7, -w], [-1.7, w], [1.7, w], [1.7, -w]]) { const px = x + dx * u + dz * q, pz = z + dz * u - dx * q; k.push(via.v(px, alt(px, pz) + .055, pz)); via.a(u, q, w, 3.4).t(21, 0, 0, 0); }
    via.quad(k[0], k[1], k[2], k[3]); if ((dx * dz) || 1) via.quad(k[0], k[3], k[2], k[1]);
  }
  return { via, ver };
}

const HORM = [176, 172, 164], HORM2 = [150, 147, 141], METAL = [120, 128, 134];
/** Caja sin tapa inferior opcional, para pilares y tableros. */
function prisma(m, x, z, y0, y1, w, d, ca, sa, col) {
  const e = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([u, v]) => [x + u * ca - v * sa, z + u * sa + v * ca]);
  for (let i = 0; i < 4; i++) { const a = e[i], b = e[(i + 1) % 4], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / L, nz = -(b[0] - a[0]) / L, k = [[a, y0], [b, y0], [b, y1], [a, y1]].map(([q, y]) => { const r = m.v(q[0], y, q[1]); m.nn(nx, 0, nz).col(...col, 0); return r; }); m.quad(k[1], k[0], k[3], k[2]); }
  const k = e.map((q) => { const r = m.v(q[0], y1, q[1]); m.nn(0, 1, 0).col(...col, 0); return r; }); m.quad(k[3], k[2], k[1], k[0]);
}

function estructuras(propias, alt, m, occ, cerca, polis, vias) {
  for (const v of propias) {
    if (!v.E || (v.c > 8 && v.c !== 14) || (!cerca && v.c > 4 && v.c !== 14)) continue;
    const R = remuestrear(v, cerca ? 10 : 30), metro = v.c === 14, hw = metro ? 4.6 : v.w / 2 + .5, gr = metro ? 1.7 : 1.1, col = metro ? [186, 183, 176] : HORM; let pr = null, sp = 14;
    for (const r of R) {
      const y = alt(r.x, r.z) + r.e, L = [r.x - r.nx * hw, r.z - r.nz * hw], D = [r.x + r.nx * hw, r.z + r.nz * hw], par = r.e > 1.2 ? .85 : .5;
      const q = (P, yy, nx, ny, nz, cc) => { const k = m.v(P[0], yy, P[1]); m.nn(nx, ny, nz).col(...cc, 0); return k; };
      const f = [q(L, y + par, -r.nx, 0, -r.nz, col), q(L, y - gr, -r.nx, 0, -r.nz, HORM2), q(D, y + par, r.nx, 0, r.nz, col), q(D, y - gr, r.nx, 0, r.nz, HORM2), q(L, y - gr, 0, -1, 0, [96, 94, 90]), q(D, y - gr, 0, -1, 0, [96, 94, 90]),
        q([L[0] + r.nx * .35, L[1] + r.nz * .35], y + par, r.nx, 0, r.nz, col), q([L[0] + r.nx * .35, L[1] + r.nz * .35], y, r.nx, 0, r.nz, col), q([D[0] - r.nx * .35, D[1] - r.nz * .35], y + par, -r.nx, 0, -r.nz, col), q([D[0] - r.nx * .35, D[1] - r.nz * .35], y, -r.nx, 0, -r.nz, col), metro ? q(L, y, 0, 1, 0, HORM2) : 0, metro ? q(D, y, 0, 1, 0, HORM2) : 0];
      if (pr && r.e + pr.e > .3) { const p = pr.f; m.quad(p[0], f[0], f[1], p[1]); m.quad(p[2], p[3], f[3], f[2]); m.quad(p[4], f[4], f[5], p[5]); m.quad(p[6], p[7], f[7], f[6]); m.quad(p[8], f[8], f[9], p[9]); m.quad(p[0], p[6], f[6], f[0]); m.quad(p[8], p[2], f[2], f[8]); if (metro) m.quad(p[10], p[11], f[11], f[10]); }
      pr = { f, e: r.e };
      // Pilares: solo donde no hay calle abajo
      if (r.s > sp && r.e > 3.4) { const o = (Math.max(0, Math.min(M - 1, r.z | 0))) * M + Math.max(0, Math.min(M - 1, r.x | 0)); if (occ[o] !== S.CALLE) { const a = Math.atan2(r.nz, r.nx), ca = Math.cos(a), sa = Math.sin(a), g = alt(r.x, r.z); prisma(m, r.x, r.z, g - 1, y - gr - .9, metro ? 2 : Math.min(2.4, hw), 1.3, ca, sa, HORM2); prisma(m, r.x, r.z, y - gr - .9, y - gr, hw * 1.7, 1.6, ca, sa, HORM2); sp = r.s + 27; } }
    }
  }
  // Río y canales: muros de piedra y fondo de agua café
  for (const p of polis) {
    if (p.t !== 18 && p.t !== 19) continue; const hondo = p.t === 18 ? 5.2 : 2.6;
    for (const R of p.an) { let s = 0; for (let i = 0, j = R.length - 2; i < R.length; j = i, i += 2) s += R[j] * R[i + 1] - R[i] * R[j + 1];
      for (let i = 0, j = R.length - 2; i < R.length; j = i, i += 2) {
        const ax = R[j], az = R[j + 1], bx = R[i], bz = R[i + 1]; if ((ax < .2 && bx < .2) || (az < .2 && bz < .2) || (ax > 511.8 && bx > 511.8) || (az > 511.8 && bz > 511.8)) continue;
        const L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 16), g = s > 0 ? 1 : -1, nx = (-(bz - az) / L) * g, nz = ((bx - ax) / L) * g; let q = null;
        for (let k = 0; k <= n; k++) {
          const x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n, y = alt(x, z), f = [[0, .25], [0, -hondo - .5], [-.7, .25], [-.7, -.3]].map(([d, dy], w) => { const r = m.v(x + nx * d, y + dy, z + nz * d); if (w < 2) m.nn(nx, 0, nz).col(142, 128, 108, 255); else m.nn(0, w === 2 ? 1 : 0, 0).col(168, 160, 146, 0); return r; });
          f.push(m.v(x, y + .25, z)); m.nn(0, 1, 0).col(168, 160, 146, 0);
          if (q) { m.quad(q[0], q[1], f[1], f[0]); m.quad(q[0], f[0], f[1], q[1]); m.quad(q[4], f[4], f[2], q[2]); m.quad(q[4], q[2], f[2], f[4]); } q = f;
        }
      } }
    // Fondo: grilla gruesa recortada por la misma zanja (lo tapa el terreno fuera de ella)
    let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; const R = p.an[0]; for (let i = 0; i < R.length; i += 2) { a0 = Math.min(a0, R[i]); a1 = Math.max(a1, R[i]); b0 = Math.min(b0, R[i + 1]); b1 = Math.max(b1, R[i + 1]); }
    const pa = 16, i0 = Math.max(0, Math.floor(a0 / pa)), i1 = Math.min(32, Math.ceil(a1 / pa)), j0 = Math.max(0, Math.floor(b0 / pa)), j1 = Math.min(32, Math.ceil(b1 / pa)), id = new Map();
    const vt = (i, j) => { const k = i * 40 + j; if (!id.has(k)) { const x = i * pa, z = j * pa; id.set(k, m.v(x, alt(x, z) - hondo, z)); m.nn(0, 1, 0).col(118, 98, 72, 128); } return id.get(k); };
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { let hay = false; for (let z = j * pa; z < (j + 1) * pa && !hay; z += 2) for (let x = i * pa; x < (i + 1) * pa; x += 2) { const q = occ[z * M + x]; if (q === S.RIO || q === S.CANAL || q === S.CALLE) { hay = true; break; } } if (hay) m.quad(vt(i, j), vt(i, j + 1), vt(i + 1, j + 1), vt(i + 1, j)); }
  }
  // Costados de los puentes que cruzan una zanja a nivel de calle
  if (cerca && polis.some((p) => p.t === 18 || p.t === 19)) for (const v of propias) {
    if (v.E || v.c > 9) continue; const R = remuestrear(v, 4), hw = v.w / 2 + (v.sv || 0) + .1; let q = null;
    for (const r of R) {
      const dentro = [-1, 1].some((l) => { const x = r.x + r.nx * (hw + 1.5) * l, z = r.z + r.nz * (hw + 1.5) * l; if (x < 0 || z < 0 || x >= M || z >= M) return false; const o = occ[(z | 0) * M + (x | 0)]; return o === S.RIO || o === S.CANAL; });
      if (!dentro) { q = null; continue; }
      const y = alt(r.x, r.z), f = []; for (const l of [-1, 1]) for (const [d, dy, nx, ny] of [[hw, .95, l, 0], [hw, -1.1, l, 0], [hw - .22, .95, -l, 0], [hw - .22, .1, -l, 0]]) { const k = m.v(r.x + r.nx * d * l, y + dy, r.z + r.nz * d * l); m.nn(r.nx * nx, ny, r.nz * nx).col(...(dy < 0 ? HORM2 : HORM), 0); f.push(k); }
      if (q) for (const o of [0, 4]) { m.quad(q[o], f[o], f[o + 1], q[o + 1]); m.quad(q[o], q[o + 1], f[o + 1], f[o]); m.quad(q[o + 2], f[o + 2], f[o + 3], q[o + 3]); m.quad(q[o + 2], q[o + 3], f[o + 3], f[o + 2]); m.quad(q[o], q[o + 2], f[o + 2], f[o]); m.quad(q[o], f[o], f[o + 2], q[o + 2]); }
      q = f;
    }
  }
}

// Objetos de la calle: [tipo, x, y, z, giro, variante]
export const OBJ = { PARADERO: 1, SEMAFORO: 2, FAROL: 4, POSTE: 5, TORRE_ALTA: 6, FUENTE: 7, ESCULTURA: 8, BANCA: 9, ANTENA: 10, KIOSCO: 12, BASURERO: 13, CONTENEDOR: 14, JUEGOS: 15, ARCO: 16, CARRITO: 17 };

function detalles(c, vias, propias, alt, occ, en, ox, oz, cerca, polis) {
  const A = [], At = [], obj = [], aut = [], seg = [], cer = new Malla({ A: 1, N: 1, T: 1 }, 2048), cab = new Malla({ A: 1 }, 2048);
  const aer = hayAerodromo(ox, oz, CELDA), libreDeAvion = (x, z) => !aer || aerodromo(x + ox, z + oz) !== 1;
  const arbol = (x, z, esp, esc) => { if (!libreDeAvion(x, z)) return; const r = Math.floor(azar(x * 16 + ox, z * 16 + oz, 3) * 256); A.push(x, alt(x, z), z, esc); At.push(esp, r, Math.floor(azar(r, x * 8, 5) * 256), 0); };
  const despejado = (x, z, r) => { for (let i = 0; i < A.length; i += 4) if (Math.hypot(A[i] - x, A[i + 2] - z) < r) return false; for (let i = 0; i < obj.length; i += 6) if (Math.hypot(obj[i + 1] - x, obj[i + 3] - z) < r) return false; return true; };
  const ESC = [9, 6.4, 5, 10, 11, 11, 13, 8, 7, 2, 4, 15];
  for (let i = 0; i < c.nT; i++) { const x = (c.tx[i] / 65535) * CELDA, z = (c.tz[i] / 65535) * CELDA, q = en(x, z); if (q === S.EDIFICIO || q === S.CALLE) continue; const e = Math.min(11, c.tk[i] >> 4); arbol(x, z, e, Math.max(ESC[e] * .7, Math.min(ESC[e] * 1.5, (c.tk[i] & 15) * 2))); }
  const mapeados = c.nT > 60;
  for (let i = 0; i < c.nO; i++) { const k = c.ok[i]; if (k === 3) continue; const x = (c.ox[i] / 65535) * CELDA, z = (c.oz[i] / 65535) * CELDA; if ((k !== 6 && k !== 10 && en(x, z) === S.EDIFICIO) || !libreDeAvion(x, z)) continue; obj.push(k === 11 ? 4 : k, x, alt(x, z), z, (c.oy[i] / 256) * 6.28319, c.ov[i]); }

  for (const v of propias) {
    if (v.E || v.c > 6 || v.c < 2 || v.f & F.ENLACE) continue;
    const R = remuestrear(v, 60), L = R.L, hw = v.w / 2, sv = v.sv || 0; if (L < 12) continue;
    let hs = 7; for (let i = 0; i < v.nom.length; i++) hs = (hs * 31 + v.nom.charCodeAt(i)) & 0xffff; if (!v.nom) hs = Math.floor(azar(v.P[0] + ox, v.P[1] + oz) * 65536);
    const wx = ox + v.P[0], wz = oz + v.P[1], nv = nivelEn(wx, wz), dens = arbolEn(wx, wz) * (v.c === 6 ? .25 : v.c < 4 ? 1.1 : 1), r0 = azar(hs, 1);
    const esp = v.c === 6 ? 2 : nv >= 2 && nv < 4 ? (r0 < .46 ? 0 : r0 < .62 ? 2 : r0 < .74 ? 7 : r0 < .93 ? 1 : 3) : r0 < .16 ? 0 : r0 < .36 ? 2 : r0 < .5 ? 8 : r0 < .56 ? 7 : r0 < .6 ? 3 : 1;
    const punto = (s, d) => { let i = 1; while (i < R.length - 1 && R[i].s < s) i++; const a = R[i - 1], b = R[i], t = (s - a.s) / (b.s - a.s || 1), tx = b.x - a.x, tz = b.z - a.z, l = Math.hypot(tx, tz) || 1; return [a.x + tx * t - (tz / l) * d, a.z + tz * t + (tx / l) * d, tx / l, tz / l]; };
    const m0 = v.f & F.CRUCE_INI ? 11 : 1, m1 = L - (v.f & F.CRUCE_FIN ? 11 : 1), paso = esp === 0 ? 10 : esp === 2 ? 6.5 : 8;
    for (const l of [-1, 1]) {
      if (sv >= 1.8 || (v.c === 6 && sv)) for (let s = m0 + paso * .5 * (1 + l * .3); s < m1; s += paso) {
        const [x, z] = punto(s, l * (hw + Math.min(.95, sv * .45))), r = azar(x * 8 + ox, z * 8 + oz, 11); if (r > dens || en(x, z) !== S.VEREDA) continue;
        if (en(x + 1.4, z) === 1 || en(x - 1.4, z) === 1 || en(x, z + 1.4) === 1 || en(x, z - 1.4) === 1) continue;
        arbol(x, z, r < dens * .12 ? 1 : esp, ESC[esp] * (.7 + .55 * azar(r * 9999, 2)) * (nv === 0 ? .8 : 1));
      }
      if (!cerca) continue;
      // Autos estacionados
      if (v.c >= 4 || nv === 3) for (let s = m0 + 4; s < m1 - 3; s += 6.4) { const [x, z, tx, tz] = punto(s, l * (hw - 1.05)), r = azar(x * 8 + ox, z * 8 + oz, 21); if (r < (v.c === 4 ? .12 : v.c === 6 ? .1 : .2) && v.w > 5) aut.push(x, alt(x, z), z, Math.atan2(tx * l, tz * l), Math.floor(azar(r * 1e5, 3) * 65536)); }
      // Cercos y rejas de cada casa
      if (v.c >= 3 && nv !== 3 && sv) {
        const off = hw + sv + .12, lote = nv === 0 ? 7 : nv === 1 ? 8.5 : 13;
        for (let s = m0 * .55, k = 0; s < m1 + 4; s += lote, k++) {
          const s1 = Math.min(s + lote, m1 + 4); if (s1 - s < 2.5) break;
          const [x, z, tx, tz] = punto(s, l * off), [x1, z1] = punto(s1, l * off), nx = -tz * l, nz = tx * l, r = azar(x * 8 + ox, z * 8 + oz, 31); let libre = true, fondo = 0;
          for (let q = 0; q <= 4 && libre; q++) { const px = x + ((x1 - x) * q) / 4 + nx * .4, pz = z + ((z1 - z) * q) / 4 + nz * .4, o = en(px, pz); if (o === 1 || o === 2 || o === 3 || o === 255 || (o >= 4 && o !== S.CERRO)) libre = false; }
          if (!libre) continue;
          for (let q = 2; q < 16 && !fondo; q += 1.5) if (en((x + x1) / 2 + nx * q, (z + z1) / 2 + nz * q) === 1) fondo = q; if (!fondo) continue;
          // 0 reja, 1 murete con reja, 2 pandereta, 3 madera, 4 cerco vivo, 5 zinc
          const est = nv === 0 ? (r < .42 ? 0 : r < .66 ? 1 : r < .8 ? 2 : r < .9 ? 5 : 3) : nv === 1 ? (r < .4 ? 0 : r < .75 ? 1 : r < .87 ? 2 : 4) : r < .22 ? 0 : r < .5 ? 1 : r < .72 ? 2 : 4, h = est === 4 ? 1.7 : est === 2 || est === 5 ? 2 : 1.55 + .4 * azar(r * 1e4, 1), col = Math.floor(azar(r * 1e5, 2) * 256);
          cerco(cer, seg, alt, x, z, x1, z1, h, est, col, nx, nz);
          if (k && fondo > 3) { let q = 1; while (q < 9 && en(x + nx * q, z + nz * q) !== 1) q++; if (q > 2) cerco(cer, seg, alt, x + nx * .1, z + nz * .1, x + nx * (q - .5), z + nz * (q - .5), 1.9, nv === 2 && r < .5 ? 4 : 2, col, tx, tz); }
        }
      }
    }
    if (!cerca) continue;
    // Postes con cables a un lado de la calle; faroles en las avenidas y el centro
    const farol = v.c <= 3 || (nv >= 2 && nv < 4), l = hs & 1 ? 1 : -1, sep = farol ? 30 : 34; let ant = null;
    if (v.c !== 6 || L > 24) for (let s = Math.max(5, m0 - 3); s < m1 + 2; s += sep) {
      const [x, z, tx, tz] = punto(s, l * (hw + .42)), q = en(x, z); if (q === S.EDIFICIO || q === S.CALLE || q === 255 || !libreDeAvion(x, z)) { ant = null; continue; }
      const y = alt(x, z) + .15, g = Math.atan2(tz * l, -tx * l), gy = Math.atan2(-(-tz * l), -(tx * l)); obj.push(farol ? OBJ.FAROL : OBJ.POSTE, x, y, z, gy, hs & 255);
      if (!farol) { if (ant) cables(cab, ant, [x, y, z], tx, tz, l); ant = [x, y, z]; }
      if (farol && v.c <= 3 && v.w > 14) { const [a, b] = punto(s + sep / 2, -l * (hw + .42)), o = en(a, b); if (o !== 1 && o !== 2 && o !== 255) obj.push(OBJ.FAROL, a, alt(a, b) + .15, b, gy + Math.PI, hs & 255); }
    }
    if (L > 60 && (nv === 3 && v.c >= 3 ? azar(hs, 77) < .5 : v.c >= 2 && v.c <= 4 && azar(hs, 77) < .2)) { const [x, z, tx, tz] = punto(L * .5, -l * (hw + sv * .5)); if (en(x, z) === S.VEREDA && sv > 3) obj.push(OBJ.KIOSCO, x, alt(x, z) + .15, z, Math.atan2(-tz * -l, tx * -l), hs & 255); }
    // Carritos de sopaipillas: caben en las veredas de barrio, donde un kiosco no entra
    if (nv < 2 && v.c >= 3 && v.c <= 5 && sv >= 1.7 && L > 36 && azar(wx, wz, 79) < (v.c === 5 ? .07 : .34)) for (const f of [.34, .44, .56, .66, .25]) {
      const [x, z, tx, tz] = punto(L * f, -l * (hw + .55)); if (en(x, z) !== S.VEREDA || !despejado(x, z, 1.7)) continue;
      obj.push(OBJ.CARRITO, x, alt(x, z) + .15, z, Math.atan2(tz * l, -tx * l), hs & 255); break;
    }
    if (nv === 0 && v.c === 5 && azar(hs, 78) < .25) { const [x, z, tx, tz] = punto(Math.min(L - 3, m0 + 3), -l * (hw - .9)); obj.push(OBJ.CONTENEDOR, x, alt(x, z), z, Math.atan2(tx, tz), hs & 255); }
  }
  // Parques y cerros: árboles sobre una grilla con ruido, si el mapa no los trae
  const dp = cerca ? 8 : 11;
  for (let z = dp / 2; z < M; z += dp) for (let x = dp / 2; x < M; x += dp) {
    const r = azar(x * 4 + ox, z * 4 + oz, 41), px = x + (r - .5) * dp * .9, pz = z + (azar(r * 1e6, 4) - .5) * dp * .9, o = en(px, pz);
    if (o === S.PASTO) { if (!mapeados && r < .42) arbol(px, pz, r < .05 ? 4 : r < .1 ? 5 : r < .2 ? 0 : r < .27 ? 11 : r < .33 ? 8 : 1, 5 + 7 * azar(r * 1e5, 9)); }
    else if (o === S.CERRO) { if (r < .5) arbol(px, pz, r < .3 ? 10 : r < .38 ? 5 : r < .43 ? 11 : 9, 2 + 5 * azar(r * 1e5, 9)); }
    else if (o === S.LIBRE && r < .035 && en(px + 2, pz) === 0 && en(px, pz + 2) === 0 && en(px - 2, pz) === 0) arbol(px, pz, r < .012 ? 9 : 1, 3 + 3.5 * azar(r * 1e6, 9)); // patios
  }
  if (cerca) {
    for (const p of polis) {
      const b = p.t === 7 || p.t === 8 || p.t === 20 || p.t === 1 || (p.t >= 2 && p.t <= 4) ? cajaOrientada(p.an[0]) : null; if (!b) continue; const ca = Math.cos(b.a), sa = Math.sin(b.a), loc = (u, v) => [b.x + u * ca - v * sa, b.z + u * sa + v * ca];
      if (p.t === 8) { let n = 0; for (let v = -b.d / 2 + 1; v < b.d / 2 && n < 130; v += 16) for (let u = -b.w / 2 + 1.3; u < b.w / 2; u += 2.6) for (const w of [2.4, 12.8]) { const [x, z] = loc(u, v + w), r = azar(x * 8, z * 8, 51); if (r < .4 && en(x, z) === S.ESTACION && en(x + 2, z) !== 1 && en(x - 2, z) !== 1) { aut.push(x, alt(x, z), z, Math.atan2(-sa, ca) + (w > 5 ? 0 : Math.PI), Math.floor(r * 1e5) & 65535); n++; } } }
      else if (p.t === 20) { const [x, z] = loc(0, 0); if (x > 0 && z > 0 && x < M && z < M) obj.push(OBJ.JUEGOS, x, alt(x, z), z, -b.a, 0); }
      else if (p.t >= 2 && p.t <= 4 && b.w > 18 && b.w < 130) { for (const l of [-1, 1]) { const [x, z] = loc((l * b.w * .93) / 2, 0); if (x > 0 && z > 0 && x < M && z < M) obj.push(OBJ.ARCO, x, alt(x, z), z, -b.a - (l * Math.PI) / 2, Math.min(255, b.w * 2)); } }
    }
    for (const v of propias) if (v.c === 9 && !v.E) { const R = remuestrear(v, 22); for (let i = 1; i < R.length - 1; i++) { const r = R[i], h = azar(r.x * 8 + ox, r.z * 8 + oz, 61), x = r.x + r.nx * (v.w / 2 + .7), z = r.z + r.nz * (v.w / 2 + .7), o = en(x, z); if (h < .4 && (o === S.PASTO || o === S.PLAZA)) obj.push(h < .06 ? OBJ.BASURERO : OBJ.BANCA, x, alt(x, z), z, Math.atan2(-r.nx, -r.nz), 0); else if (h > .62 && (o === S.PASTO || o === S.PLAZA)) obj.push(OBJ.FAROL, x, alt(x, z), z, Math.atan2(-r.nx, -r.nz), 1); } }
    // Muros y rejas del mapa
    let o = 0; for (let i = 0; i < c.nW; i++) { for (let k = 1; k < c.wk[i]; k++) { const q = (j) => c.wp[(o + j) * 2] / 32 + 256, w = (j) => c.wp[(o + j) * 2 + 1] / 32 + 256, x = q(k - 1), z = w(k - 1), x1 = q(k), z1 = w(k), L = Math.hypot(x1 - x, z1 - z); if (L > .4) cerco(cer, seg, alt, x, z, x1, z1, c.wt[i] === 2 ? 1.6 : 2.1, [2, 0, 4][c.wt[i]], 90, -(z1 - z) / L, (x1 - x) / L); } o += c.wk[i]; }
  }
  return { arb: { P: new Float32Array(A), T: new Uint8Array(At), n: A.length / 4 }, obj: new Float32Array(obj), aut: new Float32Array(aut), seg, cer, cab };
}

function cerco(m, seg, alt, x, z, x1, z1, h, est, col, nx, nz) {
  const L = Math.hypot(x1 - x, z1 - z), y = alt(x, z), y1 = alt(x1, z1), g = est === 4 ? .35 : est === 2 ? .08 : 0; seg.push(x, z, x1, z1, Math.min(y, y1), h);
  for (const l of g ? [-1, 1] : [1]) { const f = [[x, y - .3, z, 0, -.3], [x1, y1 - .3, z1, L, -.3], [x1, y1 + h, z1, L, h], [x, y + h, z, 0, h]].map(([a, b, d, u, v]) => { const k = m.v(a + nx * g * l, b, d + nz * g * l); m.a(u, v, L, h).nn(nx * l, 0, nz * l).t(est, col, l + 1, 0); return k; }); l > 0 === (nx * (z1 - z) - nz * (x1 - x) > 0) ? m.quad(f[1], f[0], f[3], f[2]) : m.quad(f[0], f[1], f[2], f[3]); }
  if (g) { const f = [[x, y + h, z, -1], [x1, y1 + h, z1, -1], [x1, y1 + h, z1, 1], [x, y + h, z, 1]].map(([a, b, d, l], i) => { const k = m.v(a + nx * g * l, b, d + nz * g * l); m.a(i === 1 || i === 2 ? L : 0, h, L, h).nn(0, 1, 0).t(est, col, 0, 0); return k; }); m.quad(f[0], f[1], f[2], f[3]); m.quad(f[0], f[3], f[2], f[1]); }
}

function cables(m, a, b, tx, tz, l) {
  for (const [h, d, sag] of [[8.6, .55, .5], [8.6, -.55, .55], [8.2, 0, .6], [6.7, .12, .75], [6.4, .05, .95], [6.2, -.05, .8]]) {
    let p = null; for (let i = 0; i <= 7; i++) { const t = i / 7, x = a[0] + (b[0] - a[0]) * t - tz * d * l, z = a[2] + (b[2] - a[2]) * t + tx * d * l, y = a[1] + (b[1] - a[1]) * t + h - sag * 4 * t * (1 - t); const k = [m.v(x, y, z)]; m.a(tx, tz, -1, 0); k.push(m.v(x, y, z)); m.a(tx, tz, 1, 0); if (p) m.quad(p[0], p[1], k[1], k[0]); p = k; }
  }
}

/** Grilla de 16 m con edificios y cercos, para choques. ids: [0,nr) rectos, [nr,N) polígonos, [N,..) segmentos. */
function colisiones(ed, c, seg) {
  const G = 32, N = c.N, nr = c.nr, nS = seg.length / 6, lista = Array.from({ length: G * G }, () => []);
  const pon = (id, x0, z0, x1, z1) => { for (let b = Math.max(0, z0 >> 4); b <= Math.min(G - 1, z1 >> 4); b++) for (let a = Math.max(0, x0 >> 4); a <= Math.min(G - 1, x1 >> 4); a++) lista[b * G + a].push(id); };
  const R = new Float32Array(nr * 8); let k = 0;
  // Los rectos vienen en orden, con casetas de azotea intercaladas (tipo 13)
  for (let i = 0; i < ed.n && k < nr; i++) { if (ed.T[i * 4] === 13) continue; const [x, y, z, h] = ed.P.subarray(i * 4, i * 4 + 4), [w, d, ca, sa] = ed.D.subarray(i * 4, i * 4 + 4); R.set([x, z, w / 2, d / 2, ca, sa, y, ed.T[i * 4] === TIPO.TECHO ? -1 : h], k * 8); const ex = (Math.abs(w * ca) + Math.abs(d * sa)) / 2, ez = (Math.abs(w * sa) + Math.abs(d * ca)) / 2; if (ed.T[i * 4] !== TIPO.TECHO) pon(k, x - ex, z - ez, x + ex, z + ez); k++; }
  const V = [], O = new Uint32Array(N - nr + 1), Q = new Float32Array((N - nr) * 2);
  ed.anillos.forEach((r, i) => { let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (let j = 0; j < r.length; j += 2) { V.push(r[j], r[j + 1]); a0 = Math.min(a0, r[j]); a1 = Math.max(a1, r[j]); b0 = Math.min(b0, r[j + 1]); b1 = Math.max(b1, r[j + 1]); } O[i + 1] = V.length / 2; Q[i * 2] = ed.cp[(nr + i) * 3 + 1]; Q[i * 2 + 1] = altoEdificio(c.h[nr + i]); if ((c.ts[nr + i] & 15) !== TIPO.TECHO) pon(nr + i, a0, b0, a1, b1); });
  for (let i = 0; i < nS; i++) pon(N + i, Math.min(seg[i * 6], seg[i * 6 + 2]) - .5, Math.min(seg[i * 6 + 1], seg[i * 6 + 3]) - .5, Math.max(seg[i * 6], seg[i * 6 + 2]) + .5, Math.max(seg[i * 6 + 1], seg[i * 6 + 3]) + .5);
  const gi = new Uint32Array(G * G + 1); lista.forEach((l, i) => { gi[i + 1] = gi[i] + l.length; }); const gl = new Uint32Array(gi[G * G]); lista.forEach((l, i) => gl.set(l, gi[i]));
  return { R, V: new Float32Array(V), O, Q, S: new Float32Array(seg), gi, gl, m: new Uint32Array([nr, N]) };
}

/** Tramos de calle para el tránsito, los peatones y los pisos elevados. R: [clase, banderas, ancho, inicio, n] y P: [x, y, z]. */
function red(propias, alt) {
  const P = [], R = [], nom = [];
  for (const v of propias) { if (v.c > 9 && v.c !== 14) continue; R.push(v.c, v.f, v.w, P.length / 3, v.n); nom.push(v.nom); for (let i = 0; i < v.n; i++) P.push(v.P[i * 2], alt(v.P[i * 2], v.P[i * 2 + 1]) + (v.E ? v.E[i] : 0), v.P[i * 2 + 1]); }
  return { P: new Float32Array(P), R: new Float32Array(R), nom };
}

if (typeof self !== 'undefined' && typeof WorkerGlobalScope !== 'undefined') self.onmessage = async ({ data: d }) => {
  if (d.t === 'ini') { ({ meta, rel, conf, base } = d); return; }
  try {
    const px = Math.floor(d.cx / PAQ), pz = Math.floor(d.cz / PAQ), p = await paquete(px, pz), t = performance.now(), [o, tr] = construir(p, d.cx, d.cz, d.nivel);
    o.id = d.id; o.ms = performance.now() - t; self.postMessage(o, tr);
  } catch (e) { self.postMessage({ id: d.id, cx: d.cx, cz: d.cz, nivel: d.nivel, error: String(e?.stack || e) }); }
};
