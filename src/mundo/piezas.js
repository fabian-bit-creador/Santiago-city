// Constructor de modelos: junta cajas, cilindros y cintas con color en una sola malla.
import * as T from 'three';
const _m = new T.Matrix4(), _v = new T.Vector3(), _n = new T.Vector3(), _q = new T.Quaternion(), _e = new T.Euler(), _c = new T.Color();
// Acabados (canal alfa del color, ver materialPiezas)
export const MATE = 0, VIDRIO = 64, METAL = 128, NOCHE = 192, LUZ = 255;

export class Pieza {
  constructor() { this.P = []; this.N = []; this.C = []; this.I = []; this.M = new T.Matrix4(); this.pila = []; }
  /** Ejecuta fn con una transformación aplicada. */
  en(x, y, z, fn, { rx = 0, ry = 0, rz = 0, s = 1 } = {}) { this.pila.push(this.M.clone()); this.M.multiply(_m.compose(new T.Vector3(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), Array.isArray(s) ? new T.Vector3(...s) : new T.Vector3(s, s, s))); fn(this); this.M = this.pila.pop(); return this; }
  color(c, a) { _c.set(c); const h = _c.getHex(T.SRGBColorSpace); return [h >> 16, (h >> 8) & 255, h & 255, a]; }
  v(x, y, z, nx, ny, nz, c) { _v.set(x, y, z).applyMatrix4(this.M); _n.set(nx, ny, nz).transformDirection(this.M); this.P.push(_v.x, _v.y, _v.z); this.N.push(_n.x, _n.y, _n.z); this.C.push(...c); return this.P.length / 3 - 1; }
  cuad(a, b, c, d, col, ac = MATE, dos = false) { const k = this.color(col, ac), u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], w = [d[0] - b[0], d[1] - b[1], d[2] - b[2]], n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], q = [a, b, c, d].map((p) => this.v(...p, ...n, k)); this.I.push(q[0], q[1], q[2], q[0], q[2], q[3]); if (dos) this.cuad(d, c, b, a, col, ac); return this; }
  caja(w, h, d, x, y, z, col, ac = MATE, r = null) {
    const f = () => { const a = w / 2, b = h / 2, c = d / 2, k = this.color(col, ac); for (const [n, u, v] of [[[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]]]) { const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => this.v((n[0] + u[0] * s + v[0] * t) * a, (n[1] + u[1] * s + v[1] * t) * b, (n[2] + u[2] * s + v[2] * t) * c, ...n, k)); this.I.push(q[0], q[1], q[2], q[0], q[2], q[3]); } };
    return this.en(x, y, z, f, r || {});
  }
  /** Sólido de revolución: perfil [[radio, y], ...] de abajo hacia arriba. */
  torno(perfil, x, y, z, col, ac = MATE, seg = 12, r = null, arco = 6.283185) {
    const f = () => { const k = this.color(col, ac), o = []; for (let j = 0; j < perfil.length - 1; j++) { const [r0, y0] = perfil[j], [r1, y1] = perfil[j + 1], l = Math.hypot(r1 - r0, y1 - y0) || 1, ny = (r0 - r1) / l, nr = (y1 - y0) / l, a = []; for (let i = 0; i <= seg; i++) { const t = (i / seg) * arco, c = Math.cos(t), s = Math.sin(t); a.push(this.v(c * r0, y0, s * r0, c * nr, ny, s * nr, k), this.v(c * r1, y1, s * r1, c * nr, ny, s * nr, k)); } for (let i = 0; i < seg; i++) { const q = i * 2; this.I.push(a[q], a[q + 1], a[q + 3], a[q], a[q + 3], a[q + 2]); } } };
    return this.en(x, y, z, f, r || {});
  }
  cil(r0, r1, h, x, y, z, col, ac = MATE, seg = 10, r = null) { return this.torno([[0, -h / 2], [r0, -h / 2], [r1, h / 2], [0, h / 2]], x, y, z, col, ac, seg, r); }
  esf(rad, x, y, z, col, ac = MATE, s = [1, 1, 1], seg = 10) { const p = []; for (let i = 0; i <= seg / 2 + 1; i++) { const a = (i / (seg / 2 + 1) - .5) * Math.PI; p.push([Math.cos(a) * rad, Math.sin(a) * rad]); } return this.torno(p, x, y, z, col, ac, seg, { s }); }
  /** Barra entre dos puntos. */
  barra(a, b, r, col, ac = MATE, seg = 5) { const d = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(); const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()), e = new T.Euler().setFromQuaternion(q); return this.cil(r, r, l, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, col, ac, seg, { rx: e.x, ry: e.y, rz: e.z }); }
  /** Prisma a partir de un anillo plano [[x,z],...] entre y0 e y1. */
  prisma(an, y0, y1, col, ac = MATE, tapa = col) {
    let s = 0; for (let i = 0, j = an.length - 1; i < an.length; j = i++) s += an[j][0] * an[i][1] - an[i][0] * an[j][1]; const p = s > 0 ? an : [...an].reverse();
    for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; this.cuad([b[0], y0, b[1]], [a[0], y0, a[1]], [a[0], y1, a[1]], [b[0], y1, b[1]], col, ac); }
    if (tapa) { const k = this.color(tapa, ac === VIDRIO ? MATE : ac), q = p.map((v) => this.v(v[0], y1, v[1], 0, 1, 0, k)); for (const t of T.ShapeUtils.triangulateShape(p.map((v) => new T.Vector2(v[0], -v[1])).reverse(), [])) { const n = p.length - 1; this.I.push(q[n - t[0]], q[n - t[1]], q[n - t[2]]); } }
    return this;
  }
  geo() { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.N, 3)); g.setAttribute('aC', new T.BufferAttribute(new Uint8Array(this.C), 4, true)); g.setIndex(this.I); g.computeBoundingSphere(); return g; }
}
