// Red de calles: la "viva" (celdas cercanas, para tránsito y peatones) y el GPS de toda la ciudad.
import { F, VIA, X0, X1, Z0, Z1, abrir, leerGps } from '../mundo/formato.js';
import { grupoSemaforo, luzSemaforo } from '../mundo/ciudad.js';

/** Velocidad de crucero por clase de vía, en m/s. */
export const VEL = [25, 19, 14.5, 13, 11.5, 9.5, 6, 4.5, 3, 3];
const llave = (x, z) => Math.round(x) * 100003 + Math.round(z);

export class Red {
  constructor(ciudad) {
    this.ciudad = ciudad; this.nodos = new Map(); this.tramos = []; this.porCelda = new Map(); this.version = 0;
  }

  agregar(c) {
    if (this.porCelda.has(c)) return; const { R, P, nom } = c.red, l = [];
    for (let r = 0; r < R.length; r += 5) {
      const cl = R[r], n = R[r + 4], o = R[r + 3] * 3; if (cl > 9 || n < 2) continue;
      const q = new Float32Array(n * 3), s = new Float32Array(n);
      for (let i = 0; i < n; i++) { q[i * 3] = P[o + i * 3] + c.x0; q[i * 3 + 1] = P[o + i * 3 + 1]; q[i * 3 + 2] = P[o + i * 3 + 2] + c.z0; if (i) s[i] = s[i - 1] + Math.hypot(q[i * 3] - q[i * 3 - 3], q[i * 3 + 2] - q[i * 3 - 1]); }
      if (s[n - 1] < .4) continue; const f = R[r + 1], una = !!(f & F.UNA), w = R[r + 2], t = { cl, f, w, nom: nom[r / 5], P: q, s, n, L: s[n - 1], una, alto: !!(f & F.ALTO), carr: una ? Math.max(1, Math.min(4, Math.round(w / 3.4))) : Math.max(1, Math.min(4, Math.round(w / 6.8))), a: null, b: null };
      t.a = this.#nodo(q[0], q[1], q[2], t, 1); t.b = this.#nodo(q[n * 3 - 3], q[n * 3 - 2], q[n * 3 - 1], t, -1); l.push(t); this.tramos.push(t);
    }
    this.porCelda.set(c, l); this.version++;
  }

  quitar(c) {
    const l = this.porCelda.get(c); if (!l) return; this.porCelda.delete(c); const fuera = new Set(l);
    for (const t of l) { t.muerto = true; for (const nd of [t.a, t.b]) { nd.l = nd.l.filter((e) => e.t !== t); if (!nd.l.length) this.nodos.delete(nd.k); } } this.tramos = this.tramos.filter((t) => !fuera.has(t)); this.version++;
  }

  #nodo(x, y, z, t, d) {
    let nd = null; for (let j = -1; j <= 1 && !nd; j++) for (let i = -1; i <= 1; i++) { const k = llave(x + i, z + j); for (let e = 0; e < 4 && !nd; e++) { const q = this.nodos.get(k + e * .125); if (q && Math.abs(q.x - x) < .5 && Math.abs(q.z - z) < .5 && Math.abs(q.y - y) < 2.5) nd = q; } if (nd) break; } // puede haber dos cruces en el mismo punto: uno sobre el puente y otro debajo
    if (!nd) { let k = llave(x, z); while (this.nodos.has(k)) k += .125; nd = { x, y, z, k, l: [], hw: 0 }; this.nodos.set(k, nd); }
    nd.l.push({ t, d }); if (t.cl <= 7) nd.hw = Math.max(nd.hw, t.w / 2); return nd;
  }

  /** Punto a distancia s; llena sal {x,y,z,tx,tz} con la tangente en el sentido del trazado. */
  punto(t, s, sal) {
    const S = t.s, P = t.P; let i = 1; while (i < t.n - 1 && S[i] < s) i++; const a = i * 3 - 3, b = i * 3, L = S[i] - S[i - 1] || 1, u = Math.max(-.02, Math.min(1.02, (s - S[i - 1]) / L));
    sal.x = P[a] + (P[b] - P[a]) * u; sal.y = P[a + 1] + (P[b + 1] - P[a + 1]) * u; sal.z = P[a + 2] + (P[b + 2] - P[a + 2]) * u; sal.tx = (P[b] - P[a]) / L; sal.tz = (P[b + 2] - P[a + 2]) / L; return sal;
  }

  /** Distancia lateral del carril (positiva a la derecha del avance). carril 0 = el más a la derecha. */
  carril(t, k) {
    if (t.una) { const n = t.carr, a = t.w / n; return t.w / 2 - (Math.min(k, n - 1) + .5) * a; }
    const m = t.w / 2, n = t.carr, a = m / n; return m - (Math.min(k, n - 1) + .5) * a - (t.w < 6.4 ? 0 : t.cl >= 4 ? .35 : 0);
  }

  /** ¿Hasta dónde llega el cruce al final del tramo? Metros antes del nodo donde se detiene un auto. */
  margen(t, d) { const nd = d > 0 ? t.b : t.a; let h = 0, n = 0; for (const e of nd.l) if (e.t !== t && e.t.cl <= 7) { n++; if (Math.abs(this.#angulo(t, d, e)) > .55) h = Math.max(h, e.t.w / 2); } return n < 2 && !h ? 0 : Math.min(t.L * .45, h + 3.6); }

  #angulo(t, d, e) { const a = this.rumboFin(t, d), b = this.rumboIni(e.t, e.d); let q = b - a; while (q > Math.PI) q -= 6.283185; while (q < -Math.PI) q += 6.283185; return q; }
  /** Giro (0 = +z) al llegar al final del tramo recorrido en sentido d. */
  rumboFin(t, d) { const P = t.P, n = t.n * 3; return d > 0 ? Math.atan2(P[n - 3] - P[n - 6], P[n - 1] - P[n - 4]) : Math.atan2(P[0] - P[3], P[2] - P[5]); }
  rumboIni(t, d) { const P = t.P, n = t.n * 3; return d > 0 ? Math.atan2(P[3] - P[0], P[5] - P[2]) : Math.atan2(P[n - 6] - P[n - 3], P[n - 4] - P[n - 1]); }

  /** Salidas posibles al terminar el tramo: [{t, d, ang}] con ang>0 a la izquierda. */
  salidas(t, d, tope = 7) {
    const nd = d > 0 ? t.b : t.a, r = []; for (const e of nd.l) { if (e.t === t && nd.l.length > 1) continue; if (e.t.cl > tope || (e.t.una && e.d < 0)) continue; if (e.t === t) continue; r.push({ t: e.t, d: e.d, ang: this.#angulo(t, d, e) }); } return r;
  }

  /** Estado del semáforo al final del tramo: 2 verde, 1 amarillo, 0 rojo, -1 sin semáforo. */
  luz(t, d, tiempo) { return t.f & (d > 0 ? F.SEMAFORO_FIN : F.SEMAFORO_INI) ? luzSemaforo(tiempo, grupoSemaforo(this.rumboFin(t, d))) : -1; }

  /** Tramo más cercano a un punto. filtro(t) opcional. Devuelve {t, s, d, lado} */
  cercano(x, z, max = 60, filtro = null) {
    let m = null, md = max * max; for (const t of this.tramos) {
      if (filtro && !filtro(t)) continue; const P = t.P; if (Math.min(Math.abs(P[0] - x), Math.abs(P[t.n * 3 - 3] - x)) > max + t.L) continue;
      for (let i = 1; i < t.n; i++) { const ax = P[i * 3 - 3], az = P[i * 3 - 1], bx = P[i * 3] - ax, bz = P[i * 3 + 2] - az, L2 = bx * bx + bz * bz || 1, u = Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / L2)), dx = ax + bx * u - x, dz = az + bz * u - z, d = dx * dx + dz * dz; if (d < md) { md = d; m = { t, s: t.s[i - 1] + u * Math.sqrt(L2), x: ax + bx * u, z: az + bz * u, y: P[i * 3 - 2] + (P[i * 3 + 1] - P[i * 3 - 2]) * u, giro: Math.atan2(bx, bz) }; } }
    }
    if (m) m.dist = Math.sqrt(md); return m;
  }
}

// ---------------------------------------------------------------- GPS
const HB = 128;
export class Gps {
  constructor(base) { this.base = base; this.listo = false; }
  async cargar() {
    const g = (this.g = leerGps(await abrir(this.base + 'gps.json'))); this.nx = Math.ceil((X1 - X0) / HB); this.nz = Math.ceil((Z1 - Z0) / HB); this.cab = new Int32Array(this.nx * this.nz).fill(-1); this.sig = new Int32Array(g.n);
    for (let i = 0; i < g.n; i++) { const k = Math.min(this.nz - 1, Math.floor((g.z[i] - Z0) / HB)) * this.nx + Math.min(this.nx - 1, Math.floor((g.x[i] - X0) / HB)); this.sig[i] = this.cab[k]; this.cab[k] = i; }
    this.costo = new Float32Array(g.n); this.de = new Int32Array(g.n); this.marca = new Uint32Array(g.n); this.cerr = new Uint32Array(g.n); this.vez = 0; this.listo = true;
  }
  nodo(x, z) {
    const g = this.g, a = Math.floor((x - X0) / HB), b = Math.floor((z - Z0) / HB); let m = -1, md = 1e18; for (let r = 0; r < 14; r++) { for (let j = b - r; j <= b + r; j++) for (let i = a - r; i <= a + r; i++) { if (r && j !== b - r && j !== b + r && i !== a - r && i !== a + r) continue; if (i < 0 || j < 0 || i >= this.nx || j >= this.nz) continue; for (let k = this.cab[j * this.nx + i]; k >= 0; k = this.sig[k]) { if (g.ini[k + 1] === g.ini[k]) continue; const d = (g.x[k] - x) ** 2 + (g.z[k] - z) ** 2; if (d < md) { md = d; m = k; } } } if (m >= 0 && md < (r * HB) ** 2) break; } return m;
  }
  /** Arcos al revés, para caminar contra el sentido de los autos. */
  #inversa() { if (this.inv) return this.inv; const g = this.g, n = g.n, m = g.ini[n], ini = new Int32Array(n + 1), fin = new Int32Array(m), arco = new Int32Array(m); for (let k = 0; k < m; k++) ini[g.fin[k] + 1]++; for (let i = 0; i < n; i++) ini[i + 1] += ini[i]; const c = ini.slice(); for (let i = 0; i < n; i++) for (let k = g.ini[i]; k < g.ini[i + 1]; k++) { const q = c[g.fin[k]]++; fin[q] = i; arco[q] = k; } return (this.inv = { ini, fin, arco }); }
  /** Ruta más rápida en auto, o a pie si `pie`. Devuelve {p:[x,z,...], largo} o null. */
  ruta(x0, z0, x1, z1, desde, pie = false) {
    if (!this.listo) return null; const g = this.g, a = desde ?? this.nodo(x0, z0), b = this.nodo(x1, z1); if (a < 0 || b < 0) return null; const vez = ++this.vez, { costo, de, marca, cerr } = this, H = [], K = []; let n = 0;
    const meter = (i, k) => { let c = n++; while (c > 0) { const p = (c - 1) >> 1; if (K[p] <= k) break; H[c] = H[p]; K[c] = K[p]; c = p; } H[c] = i; K[c] = k; };
    const sacar = () => { const r = H[0], i = H[--n], k = K[n]; let c = 0; for (;;) { let q = c * 2 + 1; if (q >= n) break; if (q + 1 < n && K[q + 1] < K[q]) q++; if (K[q] >= k) break; H[c] = H[q]; K[c] = K[q]; c = q; } H[c] = i; K[c] = k; return r; };
    const v = pie ? this.#inversa() : null, h = (i) => Math.hypot(g.x[i] - g.x[b], g.z[i] - g.z[b]) / (pie ? 1.5 : 23), abre = (i, j, L, c) => { if (Math.hypot(g.x[i] - g.x[j], g.z[i] - g.z[j]) > L + 3) return; if (marca[j] !== vez || c < costo[j]) { costo[j] = c; marca[j] = vez; de[j] = i; meter(j, c + h(j)); } }, paso = (k) => (g.clase[k] < 1 ? 8 : g.clase[k] < 2 ? 1.5 : 1); costo[a] = 0; de[a] = -1; marca[a] = vez; meter(a, h(a)); let ok = false;
    while (n) {
      const i = sacar(); if (cerr[i] === vez) continue; cerr[i] = vez; if (i === b) { ok = true; break; }
      if (pie) { for (let k = g.ini[i]; k < g.ini[i + 1]; k++) { const j = g.fin[k], L = g.largo[k] / 4; if (cerr[j] !== vez) abre(i, j, L, costo[i] + (L / 1.5) * paso(k)); } for (let q = v.ini[i]; q < v.ini[i + 1]; q++) { const j = v.fin[q], k = v.arco[q], L = g.largo[k] / 4; if (cerr[j] !== vez) abre(i, j, L, costo[i] + (L / 1.5) * paso(k)); } continue; }
      const cruce = g.ini[i + 1] - g.ini[i] > 2 ? 1.1 : .25; for (let k = g.ini[i]; k < g.ini[i + 1]; k++) { const j = g.fin[k]; if (cerr[j] === vez) continue; const L = g.largo[k] / 4; if (Math.hypot(g.x[i] - g.x[j], g.z[i] - g.z[j]) > L + 3) continue; const c = costo[i] + L / (VEL[g.clase[k]] || 4) + (g.clase[k] > 1 ? cruce : 0); if (marca[j] !== vez || c < costo[j]) { costo[j] = c; marca[j] = vez; de[j] = i; meter(j, c + h(j)); } }
    }
    if (!ok) return null; const p = []; let L = 0; for (let i = b, u = -1; i >= 0; u = i, i = de[i]) { p.push(g.z[i], g.x[i]); if (u >= 0) L += Math.hypot(g.x[i] - g.x[u], g.z[i] - g.z[u]); } p.reverse(); return { p, largo: L, tiempo: costo[b] };
  }
}
export { VIA, F };
